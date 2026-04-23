const express = require('express');
const pool = require('../db/connection');
const auth = require('../middleware/auth');
const authorizeRoles = require('../middleware/authorize');
const validate = require('../middleware/validate');
const auditLog = require('../middleware/audit');
const { createAttendanceSchema, updateAttendanceSchema } = require('../validators/misc');
const fs = require('fs');
const path = require('path');

const router = express.Router();

function getEuclideanDistance(desc1, desc2) {
  if (!desc1 || !desc2 || desc1.length !== desc2.length) return 1.0;
  let sum = 0;
  for (let i = 0; i < desc1.length; i++) sum += Math.pow(desc1[i] - desc2[i], 2);
  return Math.sqrt(sum);
}
const ADMIN_ROLES = ['super_admin', 'hr_manager'];

// ─── GET attendance records (with pagination) ─────────────────────────────────
router.get('/', auth, async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(200, parseInt(req.query.limit) || 50);
    const offset = (page - 1) * limit;

    let baseQuery = `FROM attendance a JOIN employees e ON a.employee_id = e.id`;
    let params = [];

    if (req.user.role === 'employee') {
      baseQuery += ' WHERE a.employee_id = ?';
      params = [req.user.employee_id];
    }

    const [[{ total }]] = await pool.query(`SELECT COUNT(*) as total ${baseQuery}`, params);
    const [rows] = await pool.query(
      `SELECT a.*, e.first_name, e.last_name, e.emp_code
       ${baseQuery} ORDER BY a.date DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({
      data: rows,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ─── GET attendance by employee ───────────────────────────────────────────────
router.get('/employee/:empId', auth, async (req, res) => {
  try {
    if (req.user.role === 'employee' && req.user.employee_id !== parseInt(req.params.empId)) {
      return res.status(403).json({ message: 'Access denied.' });
    }
    const [rows] = await pool.query(
      'SELECT * FROM attendance WHERE employee_id = ? ORDER BY date DESC',
      [req.params.empId]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ─── POST mark attendance (Self Service for Employees) ────────────────────────
router.post('/mark', auth, async (req, res) => {
  if (req.user.role !== 'employee') {
    return res.status(403).json({ message: 'Only employees can use self-service attendance.' });
  }

  const { latitude, longitude, imageBase64, faceDescriptor, clientDate, clientTime } = req.body;
  const employee_id = req.user.employee_id;
  const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
  const ip_address = String(rawIp).split(',')[0].trim().substring(0, 45);
  const location = (latitude && longitude) ? `${latitude},${longitude}` : null;

  const d = new Date();
  const serverDateStr = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  const serverTimeStr = [String(d.getHours()).padStart(2, '0'), String(d.getMinutes()).padStart(2, '0'), String(d.getSeconds()).padStart(2, '0')].join(':');

  const dateStr = clientDate || serverDateStr;
  const timeStr = clientTime || serverTimeStr;

  try {
    const [[employee]] = await pool.query('SELECT face_descriptor FROM employees WHERE id = ?', [employee_id]);
    if (!employee) return res.status(404).json({ message: 'Employee not found.' });

    let parsedDescriptor = null;
    try {
      if (faceDescriptor) parsedDescriptor = typeof faceDescriptor === 'string' ? JSON.parse(faceDescriptor) : faceDescriptor;
    } catch (e) {
      return res.status(400).json({ message: 'Invalid face descriptor format.' });
    }

    if (!employee.face_descriptor) {
      if (!parsedDescriptor) return res.status(400).json({ message: 'Face descriptor is required for first-time setup. Please let the system scan your face.' });
      await pool.query('UPDATE employees SET face_descriptor = ? WHERE id = ?', [JSON.stringify(parsedDescriptor), employee_id]);
    } else {
      if (!parsedDescriptor) return res.status(400).json({ message: 'Face descriptor is required to verify identity.' });
      const storedDescriptor = JSON.parse(employee.face_descriptor);
      const distance = getEuclideanDistance(storedDescriptor, parsedDescriptor);

      if (distance > 0.5) {
        return res.status(400).json({ message: 'Face verification failed. Please try again or contact an administrator if you look different.' });
      }
    }

    let image_path = null;
    if (imageBase64 && !employee.face_descriptor) {
      try {
        const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, "");
        const filename = `attendance_${employee_id}_${Date.now()}.jpg`;
        const uploadDir = path.join(__dirname, '../../public/uploads/attendance');
        if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
        image_path = `/uploads/attendance/${filename}`;
        fs.writeFileSync(path.join(uploadDir, filename), base64Data, 'base64');
      } catch (fileErr) {
        console.error('File write error:', fileErr.message);
        // Continue even if server filesystem permissions reject the write
      }
    }

    const [[existing]] = await pool.query('SELECT id, check_out FROM attendance WHERE employee_id = ? AND date = ?', [employee_id, dateStr]);

    if (existing) {
      if (!existing.check_out) {
        await pool.query(
          'UPDATE attendance SET check_out = ?, location = ?, ip_address = ?, image_path = COALESCE(?, image_path) WHERE id = ?',
          [timeStr, location, ip_address, image_path, existing.id]
        );
        return res.json({ message: 'Check-out marked successfully.' });
      } else {
        return res.status(400).json({ message: 'Attendance already completed for today.' });
      }
    } else {
      await pool.query(
        'INSERT INTO attendance (employee_id, date, check_in, status, location, ip_address, image_path) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [employee_id, dateStr, timeStr, 'Present', location, ip_address, image_path]
      );
      return res.status(201).json({ message: employee.face_descriptor ? 'Check-in verified & marked successfully.' : 'Sample image saved & Check-in marked.' });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Error marking attendance: ' + err.message });
  }
});

// ─── POST mark attendance ─────────────────────────────────────────────────────
router.post(
  '/',
  auth, authorizeRoles(...ADMIN_ROLES),
  validate(createAttendanceSchema),
  auditLog('CREATE', 'attendance'),
  async (req, res) => {
    const { employee_id, date, check_in, check_out, status } = req.body;
    try {
      const [result] = await pool.query(
        'INSERT INTO attendance (employee_id, date, check_in, check_out, status) VALUES (?, ?, ?, ?, ?)',
        [employee_id, date, check_in || null, check_out || null, status]
      );
      res.status(201).json({ id: result.insertId, message: 'Attendance marked.' });
    } catch (err) {
      // Handle duplicate attendance key gracefully
      if (err.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ message: 'Attendance already recorded for this employee on this date.' });
      }
      res.status(500).json({ message: err.message });
    }
  }
);

// ─── PUT update attendance ────────────────────────────────────────────────────
router.put(
  '/:id',
  auth, authorizeRoles(...ADMIN_ROLES),
  validate(updateAttendanceSchema),
  auditLog('UPDATE', 'attendance'),
  async (req, res) => {
    const { check_in, check_out, status } = req.body;
    try {
      await pool.query(
        'UPDATE attendance SET check_in=?, check_out=?, status=? WHERE id=?',
        [check_in || null, check_out || null, status, req.params.id]
      );
      res.json({ message: 'Attendance updated.' });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  }
);

// ─── DELETE attendance record ─────────────────────────────────────────────────
router.delete(
  '/:id',
  auth, authorizeRoles('super_admin'),
  auditLog('DELETE', 'attendance'),
  async (req, res) => {
    try {
      await pool.query('DELETE FROM attendance WHERE id = ?', [req.params.id]);
      res.json({ message: 'Attendance record deleted.' });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  }
);

module.exports = router;
