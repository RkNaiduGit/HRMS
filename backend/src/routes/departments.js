const express = require('express');
const pool = require('../db/connection');
const auth = require('../middleware/auth');
const authorizeRoles = require('../middleware/authorize');
const validate = require('../middleware/validate');
const auditLog = require('../middleware/audit');
const { createDepartmentSchema, updateDepartmentSchema } = require('../validators/misc');

const router = express.Router();
const ADMIN_ROLES = ['super_admin', 'hr_manager'];

// ─── GET departments (public — for registration form) ────────────────────────
router.get('/public', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT id, name FROM departments ORDER BY name');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ─── GET all departments ──────────────────────────────────────────────────────
router.get('/', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT d.*, COUNT(e.id) as employee_count
      FROM departments d
      LEFT JOIN employees e ON e.department_id = d.id AND e.status = 'Active'
      GROUP BY d.id
      ORDER BY d.name
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ─── GET single department ────────────────────────────────────────────────────
router.get('/:id', auth, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM departments WHERE id = ?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ message: 'Department not found.' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ─── POST create department ───────────────────────────────────────────────────
router.post(
  '/',
  auth, authorizeRoles(...ADMIN_ROLES),
  validate(createDepartmentSchema),
  auditLog('CREATE', 'department'),
  async (req, res) => {
    const { name, description, manager_name } = req.body;
    try {
      const [result] = await pool.query(
        'INSERT INTO departments (name, description, manager_name) VALUES (?, ?, ?)',
        [name, description || null, manager_name || null]
      );
      res.status(201).json({ id: result.insertId, name, description, manager_name });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  }
);

// ─── PUT update department ────────────────────────────────────────────────────
router.put(
  '/:id',
  auth, authorizeRoles(...ADMIN_ROLES),
  validate(updateDepartmentSchema),
  auditLog('UPDATE', 'department'),
  async (req, res) => {
    const { name, description, manager_name } = req.body;
    try {
      await pool.query(
        'UPDATE departments SET name=?, description=?, manager_name=? WHERE id=?',
        [name, description || null, manager_name || null, req.params.id]
      );
      res.json({ message: 'Department updated.' });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  }
);

// ─── DELETE department ────────────────────────────────────────────────────────
router.delete(
  '/:id',
  auth, authorizeRoles('super_admin'),
  auditLog('DELETE', 'department'),
  async (req, res) => {
    try {
      // Guard: cannot delete dept with active employees
      const [[{ count }]] = await pool.query(
        "SELECT COUNT(*) as count FROM employees WHERE department_id = ? AND status = 'Active'",
        [req.params.id]
      );
      if (count > 0) {
        return res.status(409).json({
          message: `Cannot delete department: ${count} active employee(s) assigned. Reassign them first.`,
        });
      }
      await pool.query('DELETE FROM departments WHERE id = ?', [req.params.id]);
      res.json({ message: 'Department deleted.' });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  }
);

module.exports = router;
