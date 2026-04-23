const express        = require('express');
const bcrypt         = require('bcryptjs');
const pool           = require('../db/connection');
const auth           = require('../middleware/auth');
const authorizeRoles = require('../middleware/authorize');
const auditLog       = require('../middleware/audit');
const Joi            = require('joi');
const validate       = require('../middleware/validate');

const router = express.Router();

const createUserSchema = Joi.object({
  name:        Joi.string().max(100).required(),
  email:       Joi.string().email().required(),
  password:    Joi.string().min(6).required(),
  role:        Joi.string().valid('super_admin', 'hr_manager', 'employee').required(),
  employee_id: Joi.number().integer().positive().allow(null),
});

const updateUserSchema = Joi.object({
  name:        Joi.string().max(100).required(),
  role:        Joi.string().valid('super_admin', 'hr_manager', 'employee').required(),
  employee_id: Joi.number().integer().positive().allow(null),
  is_active:   Joi.boolean().required(),
});

const resetPasswordSchema = Joi.object({
  password: Joi.string().min(6).required(),
});

// ─── GET all users ────────────────────────────────────────────────────────────
router.get('/', auth, authorizeRoles('super_admin'), async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT u.id, u.name, u.email, u.is_active, u.created_at,
             r.name as role, u.employee_id,
             CONCAT(e.first_name,' ',e.last_name) as employee_name, e.emp_code
      FROM users u
      JOIN roles r ON u.role_id = r.id
      LEFT JOIN employees e ON u.employee_id = e.id
      ORDER BY u.created_at DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ─── POST create user ─────────────────────────────────────────────────────────
router.post(
  '/',
  auth, authorizeRoles('super_admin'),
  validate(createUserSchema),
  auditLog('CREATE', 'user'),
  async (req, res) => {
    const { name, email, password, role, employee_id } = req.body;
    try {
      // Check email unique
      const [[existing]] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
      if (existing) return res.status(409).json({ message: 'Email already registered.' });

      const [[roleRow]] = await pool.query('SELECT id FROM roles WHERE name = ?', [role]);
      if (!roleRow) return res.status(400).json({ message: 'Invalid role.' });

      const hash = await bcrypt.hash(password, 10);
      const [result] = await pool.query(
        'INSERT INTO users (name, email, password_hash, role_id, employee_id, is_active) VALUES (?, ?, ?, ?, ?, 1)',
        [name, email, hash, roleRow.id, employee_id || null]
      );
      res.status(201).json({ id: result.insertId, message: 'User created.' });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  }
);

// ─── PUT update user (role, employee link, active status) ─────────────────────
router.put(
  '/:id',
  auth, authorizeRoles('super_admin'),
  validate(updateUserSchema),
  auditLog('UPDATE', 'user'),
  async (req, res) => {
    const { name, role, employee_id, is_active } = req.body;
    try {
      const [[roleRow]] = await pool.query('SELECT id FROM roles WHERE name = ?', [role]);
      if (!roleRow) return res.status(400).json({ message: 'Invalid role.' });

      await pool.query(
        'UPDATE users SET name=?, role_id=?, employee_id=?, is_active=? WHERE id=?',
        [name, roleRow.id, employee_id || null, is_active ? 1 : 0, req.params.id]
      );
      res.json({ message: 'User updated.' });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  }
);

// ─── PUT reset user password ──────────────────────────────────────────────────
router.put(
  '/:id/password',
  auth, authorizeRoles('super_admin'),
  validate(resetPasswordSchema),
  auditLog('RESET_PASSWORD', 'user'),
  async (req, res) => {
    try {
      const hash = await bcrypt.hash(req.body.password, 10);
      await pool.query('UPDATE users SET password_hash=? WHERE id=?', [hash, req.params.id]);
      res.json({ message: 'Password reset.' });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  }
);

module.exports = router;
