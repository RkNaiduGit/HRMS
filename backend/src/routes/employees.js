const express      = require('express');
const pool         = require('../db/connection');
const auth         = require('../middleware/auth');
const authorizeRoles = require('../middleware/authorize');
const validate     = require('../middleware/validate');
const auditLog     = require('../middleware/audit');
const { encrypt, decrypt } = require('../utils/encrypt');
const { createEmployeeSchema, updateEmployeeSchema } = require('../validators/employee');

const router     = express.Router();
const ADMIN_ROLES = ['super_admin', 'hr_manager'];

const decryptEmployee = (emp) => ({
  ...emp,
  phone:      decrypt(emp.phone),
  email:      decrypt(emp.email),
  national_id: decrypt(emp.national_id),
});

// ─── GET employee profile (attendance summary + leave breakdown) ───────────────
router.get('/:id/profile', auth, async (req, res) => {
  const id = req.params.id;
  if (req.user.role === 'employee' && req.user.employee_id !== parseInt(id)) {
    return res.status(403).json({ message: 'Access denied.' });
  }
  try {
    const [[emp]] = await pool.query(
      `SELECT e.*, d.name as department_name
       FROM employees e LEFT JOIN departments d ON e.department_id = d.id WHERE e.id = ?`, [id]
    );
    if (!emp) return res.status(404).json({ message: 'Employee not found.' });

    const [[attendanceSummary]] = await pool.query(`
      SELECT COUNT(*) as total_days,
        SUM(status='Present')  as present,
        SUM(status='Absent')   as absent,
        SUM(status='Late')     as late,
        SUM(status='Half Day') as half_day
      FROM attendance WHERE employee_id=? AND MONTH(date)=MONTH(CURDATE()) AND YEAR(date)=YEAR(CURDATE())
    `, [id]);

    const [leaveSummary] = await pool.query(`
      SELECT leave_type, status, COUNT(*) as count
      FROM leaves WHERE employee_id=? AND YEAR(from_date)=YEAR(CURDATE())
      GROUP BY leave_type, status
    `, [id]);

    const [recentAttendance] = await pool.query(
      'SELECT * FROM attendance WHERE employee_id=? ORDER BY date DESC LIMIT 30', [id]
    );

    res.json({ employee: decryptEmployee(emp), attendanceSummary, leaveSummary, recentAttendance });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ─── GET all employees (with pagination) ─────────────────────────────────────
router.get('/', auth, async (req, res) => {

  try {
    const page  = Math.max(1, parseInt(req.query.page)  || 1);
    const limit = Math.min(100, parseInt(req.query.limit) || 50);
    const offset = (page - 1) * limit;

    let baseQuery = `FROM employees e LEFT JOIN departments d ON e.department_id = d.id`;
    let params    = [];

    if (req.user.role === 'employee') {
      baseQuery += ' WHERE e.id = ?';
      params = [req.user.employee_id];
    }

    const [[{ total }]] = await pool.query(`SELECT COUNT(*) as total ${baseQuery}`, params);
    const [rows] = await pool.query(
      `SELECT e.*, d.name as department_name ${baseQuery} ORDER BY e.first_name LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({
      data:       rows.map(decryptEmployee),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    console.error('[EMPLOYEES GET]', err.message);
    res.status(500).json({ message: err.message });
  }
});

// ─── GET single employee ──────────────────────────────────────────────────────
router.get('/:id', auth, async (req, res) => {
  try {
    if (req.user.role === 'employee' && req.user.employee_id !== parseInt(req.params.id)) {
      return res.status(403).json({ message: 'Access denied.' });
    }
    const [rows] = await pool.query(
      `SELECT e.*, d.name as department_name
       FROM employees e LEFT JOIN departments d ON e.department_id = d.id WHERE e.id = ?`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ message: 'Employee not found.' });
    res.json(decryptEmployee(rows[0]));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ─── POST create employee ─────────────────────────────────────────────────────
router.post(
  '/',
  auth, authorizeRoles(...ADMIN_ROLES),
  validate(createEmployeeSchema),
  auditLog('CREATE', 'employee'),
  async (req, res) => {
    const { emp_code, first_name, last_name, email, phone, national_id, department_id, position, salary, join_date, status } = req.body;
    try {
      // Guard: unique emp_code
      const [[existing]] = await pool.query('SELECT id FROM employees WHERE emp_code = ?', [emp_code]);
      if (existing) return res.status(409).json({ message: `Employee code '${emp_code}' already exists.` });

      const [result] = await pool.query(
        `INSERT INTO employees (emp_code, first_name, last_name, email, phone, national_id, department_id, position, salary, join_date, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [emp_code, first_name, last_name, encrypt(email), encrypt(phone), encrypt(national_id),
         department_id || null, position, salary, join_date, status || 'Active']
      );
      res.status(201).json({ id: result.insertId, message: 'Employee created.' });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  }
);

// ─── PUT update employee ──────────────────────────────────────────────────────
router.put(
  '/:id',
  auth, authorizeRoles(...ADMIN_ROLES),
  validate(updateEmployeeSchema),
  auditLog('UPDATE', 'employee'),
  async (req, res) => {
    const { emp_code, first_name, last_name, email, phone, national_id, department_id, position, salary, join_date, status } = req.body;
    try {
      // Guard: emp_code belongs to another existing employee
      const [[conflict]] = await pool.query(
        'SELECT id FROM employees WHERE emp_code = ? AND id != ?',
        [emp_code, req.params.id]
      );
      if (conflict) return res.status(409).json({ message: `Employee code '${emp_code}' already in use by another employee.` });

      await pool.query(
        `UPDATE employees SET emp_code=?, first_name=?, last_name=?, email=?, phone=?,
         national_id=?, department_id=?, position=?, salary=?, join_date=?, status=? WHERE id=?`,
        [emp_code, first_name, last_name, encrypt(email), encrypt(phone), encrypt(national_id),
         department_id || null, position, salary, join_date, status, req.params.id]
      );
      res.json({ message: 'Employee updated.' });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  }
);

// ─── DELETE employee ──────────────────────────────────────────────────────────
router.delete(
  '/:id',
  auth, authorizeRoles('super_admin'),
  auditLog('DELETE', 'employee'),
  async (req, res) => {
    try {
      await pool.query('DELETE FROM employees WHERE id = ?', [req.params.id]);
      res.json({ message: 'Employee deleted.' });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  }
);

module.exports = router;
