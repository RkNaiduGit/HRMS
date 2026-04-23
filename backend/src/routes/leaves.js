const express        = require('express');
const pool           = require('../db/connection');
const auth           = require('../middleware/auth');
const authorizeRoles = require('../middleware/authorize');
const validate       = require('../middleware/validate');
const auditLog       = require('../middleware/audit');
const { encrypt, decrypt } = require('../utils/encrypt');
const { applyLeaveSchema, updateLeaveSchema, patchLeaveStatusSchema } = require('../validators/leave');

const router     = express.Router();
const ADMIN_ROLES = ['super_admin', 'hr_manager'];

const decryptLeave = (l) => ({ ...l, reason: decrypt(l.reason) });

// ─── GET all leave requests (with pagination) ─────────────────────────────────
router.get('/', auth, async (req, res) => {
  try {
    const page   = Math.max(1, parseInt(req.query.page)  || 1);
    const limit  = Math.min(100, parseInt(req.query.limit) || 50);
    const offset = (page - 1) * limit;

    let baseQuery = `FROM leaves l JOIN employees e ON l.employee_id = e.id`;
    let params    = [];

    if (req.user.role === 'employee') {
      baseQuery += ' WHERE l.employee_id = ?';
      params = [req.user.employee_id];
    }

    const [[{ total }]] = await pool.query(`SELECT COUNT(*) as total ${baseQuery}`, params);
    const [rows] = await pool.query(
      `SELECT l.*, e.first_name, e.last_name, e.emp_code ${baseQuery}
       ORDER BY l.applied_on DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({
      data:       rows.map(decryptLeave),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ─── POST apply for leave ─────────────────────────────────────────────────────
router.post(
  '/',
  auth,
  validate(applyLeaveSchema),
  auditLog('CREATE', 'leave'),
  async (req, res) => {
    const { employee_id, leave_type, from_date, to_date, reason } = req.body;
    const empId = req.user.role === 'employee' ? req.user.employee_id : employee_id;

    if (!empId) return res.status(400).json({ message: 'employee_id is required.' });

    try {
      const [result] = await pool.query(
        `INSERT INTO leaves (employee_id, leave_type, from_date, to_date, reason, status, applied_on)
         VALUES (?, ?, ?, ?, ?, 'Pending', NOW())`,
        [empId, leave_type, from_date, to_date, encrypt(reason || '')]
      );
      res.status(201).json({ id: result.insertId, message: 'Leave applied.' });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  }
);

// ─── PATCH /:id/status — dedicated approve/reject endpoint ───────────────────
router.patch(
  '/:id/status',
  auth, authorizeRoles(...ADMIN_ROLES),
  validate(patchLeaveStatusSchema),
  auditLog('APPROVE_REJECT', 'leave'),
  async (req, res) => {
    const { status } = req.body;
    try {
      const [[leave]] = await pool.query('SELECT id FROM leaves WHERE id = ?', [req.params.id]);
      if (!leave) return res.status(404).json({ message: 'Leave request not found.' });

      await pool.query('UPDATE leaves SET status = ? WHERE id = ?', [status, req.params.id]);
      res.json({ message: `Leave ${status.toLowerCase()} successfully.` });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  }
);

// ─── PUT update leave (full update) ──────────────────────────────────────────
router.put(
  '/:id',
  auth,
  validate(updateLeaveSchema),
  auditLog('UPDATE', 'leave'),
  async (req, res) => {
    const { status, leave_type, from_date, to_date, reason } = req.body;
    try {
      if (['Approved', 'Rejected'].includes(status) && !ADMIN_ROLES.includes(req.user.role)) {
        return res.status(403).json({ message: 'Only HR can approve/reject leaves.' });
      }
      await pool.query(
        'UPDATE leaves SET status=?, leave_type=?, from_date=?, to_date=?, reason=? WHERE id=?',
        [status, leave_type, from_date, to_date, encrypt(reason || ''), req.params.id]
      );
      res.json({ message: 'Leave updated.' });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  }
);

// ─── DELETE leave ─────────────────────────────────────────────────────────────
router.delete(
  '/:id',
  auth, authorizeRoles(...ADMIN_ROLES),
  auditLog('DELETE', 'leave'),
  async (req, res) => {
    try {
      await pool.query('DELETE FROM leaves WHERE id = ?', [req.params.id]);
      res.json({ message: 'Leave deleted.' });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  }
);

module.exports = router;
