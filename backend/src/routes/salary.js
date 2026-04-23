const express        = require('express');
const pool           = require('../db/connection');
const auth           = require('../middleware/auth');
const authorizeRoles = require('../middleware/authorize');
const validate       = require('../middleware/validate');
const auditLog       = require('../middleware/audit');
const { encrypt, decrypt } = require('../utils/encrypt');
const { createSalarySchema, updateSalarySchema } = require('../validators/salary');

const router     = express.Router();
const ADMIN_ROLES = ['super_admin', 'hr_manager'];

const decryptSalary = (s) => ({
  ...s,
  basic:       s.basic       ? parseFloat(decrypt(s.basic))       : 0,
  allowances:  s.allowances  ? parseFloat(decrypt(s.allowances))  : 0,
  deductions:  s.deductions  ? parseFloat(decrypt(s.deductions))  : 0,
  net_salary:  s.net_salary  ? parseFloat(decrypt(s.net_salary))  : 0,
});

// ─── GET salary records (with pagination) ────────────────────────────────────
router.get('/', auth, async (req, res) => {
  try {
    const page   = Math.max(1, parseInt(req.query.page)  || 1);
    const limit  = Math.min(100, parseInt(req.query.limit) || 50);
    const offset = (page - 1) * limit;

    let baseQuery = `FROM salary s
                     JOIN employees e ON s.employee_id = e.id
                     LEFT JOIN departments d ON e.department_id = d.id`;
    let params = [];

    if (req.user.role === 'employee') {
      baseQuery += ' WHERE s.employee_id = ?';
      params = [req.user.employee_id];
    }

    const [[{ total }]] = await pool.query(`SELECT COUNT(*) as total ${baseQuery}`, params);
    const [rows] = await pool.query(
      `SELECT s.*, e.first_name, e.last_name, e.emp_code, e.position, d.name as department_name
       ${baseQuery} ORDER BY s.year DESC, s.month DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({
      data:       rows.map(decryptSalary),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ─── GET salary by employee ───────────────────────────────────────────────────
router.get('/employee/:empId', auth, async (req, res) => {
  try {
    if (req.user.role === 'employee' && req.user.employee_id !== parseInt(req.params.empId)) {
      return res.status(403).json({ message: 'Access denied.' });
    }
    const [rows] = await pool.query(
      'SELECT * FROM salary WHERE employee_id = ? ORDER BY year DESC, month DESC',
      [req.params.empId]
    );
    res.json(rows.map(decryptSalary));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ─── POST create salary record ────────────────────────────────────────────────
router.post(
  '/',
  auth, authorizeRoles(...ADMIN_ROLES),
  validate(createSalarySchema),
  auditLog('CREATE', 'salary'),
  async (req, res) => {
    const { employee_id, month, year, basic, allowances = 0, deductions = 0, payment_status = 'Pending' } = req.body;
    const net = parseFloat(basic) + parseFloat(allowances) - parseFloat(deductions);

    try {
      // Guard: prevent duplicate salary record for same employee+month+year
      const [[duplicate]] = await pool.query(
        'SELECT id FROM salary WHERE employee_id = ? AND month = ? AND year = ?',
        [employee_id, month, year]
      );
      if (duplicate) {
        return res.status(409).json({
          message: `Salary record for month ${month}/${year} already exists for this employee.`,
        });
      }

      const [result] = await pool.query(
        `INSERT INTO salary (employee_id, month, year, basic, allowances, deductions, net_salary, paid_on, payment_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [employee_id, month, year,
          encrypt(String(basic)), encrypt(String(allowances)),
          encrypt(String(deductions)), encrypt(String(net)),
          payment_status === 'Paid' ? new Date() : null, payment_status]
      );
      res.status(201).json({ id: result.insertId, net_salary: net, message: 'Salary record created.' });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  }
);

// ─── PUT update salary record ─────────────────────────────────────────────────
router.put(
  '/:id',
  auth, authorizeRoles(...ADMIN_ROLES),
  validate(updateSalarySchema),
  auditLog('UPDATE', 'salary'),
  async (req, res) => {
    const { basic, allowances = 0, deductions = 0, payment_status } = req.body;
    const net = parseFloat(basic) + parseFloat(allowances) - parseFloat(deductions);
    try {
      await pool.query(
        `UPDATE salary SET basic=?, allowances=?, deductions=?, net_salary=?, payment_status=?, paid_on=? WHERE id=?`,
        [encrypt(String(basic)), encrypt(String(allowances)), encrypt(String(deductions)),
          encrypt(String(net)), payment_status,
          payment_status === 'Paid' ? new Date() : null, req.params.id]
      );
      res.json({ message: 'Salary updated.', net_salary: net });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  }
);

// ─── DELETE salary record ─────────────────────────────────────────────────────
router.delete(
  '/:id',
  auth, authorizeRoles('super_admin'),
  auditLog('DELETE', 'salary'),
  async (req, res) => {
    try {
      await pool.query('DELETE FROM salary WHERE id = ?', [req.params.id]);
      res.json({ message: 'Salary record deleted.' });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  }
);

module.exports = router;
