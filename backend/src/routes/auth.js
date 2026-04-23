const express = require('express');
const bcrypt  = require('bcryptjs');
const jwt     = require('jsonwebtoken');
const pool    = require('../db/connection');
const authenticateToken = require('../middleware/auth');
const validate = require('../middleware/validate');
const { loginSchema } = require('../validators/auth');
const { encrypt } = require('../utils/encrypt');

const router = express.Router();

// POST /api/auth/login
router.post('/login', validate(loginSchema), async (req, res) => {
  const { email, password } = req.body;

  try {
    const [rows] = await pool.query(
      `SELECT u.*, r.name as role FROM users u
       JOIN roles r ON u.role_id = r.id
       WHERE u.email = ? AND u.is_active = 1`,
      [email]
    );
    if (rows.length === 0)
      return res.status(401).json({ message: 'Invalid email or password.' });

    const user  = rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid)
      return res.status(401).json({ message: 'Invalid email or password.' });

    const token = jwt.sign(
      { id: user.id, name: user.name, email: user.email, role: user.role, employee_id: user.employee_id },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
    );

    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, employee_id: user.employee_id },
    });
  } catch (err) {
    console.error('[LOGIN ERROR]', err.message);
    res.status(500).json({ message: 'Authentication service error.' });
  }
});

// GET /api/auth/me
router.get('/me', authenticateToken, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.name, u.email, u.employee_id, r.name as role
       FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = ?`,
      [req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ message: 'User not found.' });
    res.json(rows[0]);
  } catch (err) {
    console.error('[ME ERROR]', err.message);
    res.status(500).json({ message: 'Server error.' });
  }
});

// POST /api/auth/logout (stateless — client drops token)
router.post('/logout', (req, res) => {
  res.json({ message: 'Logged out successfully.' });
});

// PUT /api/auth/password — authenticated user changes own password
router.put('/password', authenticateToken, async (req, res) => {
  const { old_password, new_password } = req.body;
  if (!old_password || !new_password) {
    return res.status(422).json({ message: 'old_password and new_password are required.' });
  }
  if (new_password.length < 6) {
    return res.status(422).json({ message: 'New password must be at least 6 characters.' });
  }
  try {
    const [[user]] = await pool.query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
    if (!user) return res.status(404).json({ message: 'User not found.' });
    const match = await bcrypt.compare(old_password, user.password_hash);
    if (!match) return res.status(401).json({ message: 'Current password is incorrect.' });
    const hash = await bcrypt.hash(new_password, 10);
    await pool.query('UPDATE users SET password_hash=? WHERE id=?', [hash, req.user.id]);
    res.json({ message: 'Password changed successfully.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/auth/register — public self-registration
// Creates BOTH the employee record and the user account in one atomic transaction.
router.post('/register', async (req, res) => {
  const {
    // User credentials
    password,
    // Employee fields
    emp_code, first_name, last_name, email,
    phone, national_id, department_id,
    position, salary, join_date, status,
  } = req.body;

  // ── Basic validation ────────────────────────────────────────────────────────
  if (!first_name || !first_name.trim())
    return res.status(422).json({ message: 'First name is required.' });
  if (!last_name || !last_name.trim())
    return res.status(422).json({ message: 'Last name is required.' });
  if (!email || !email.trim())
    return res.status(422).json({ message: 'Email is required.' });
  if (!emp_code || !emp_code.trim())
    return res.status(422).json({ message: 'Employee code is required.' });
  if (!password || password.length < 6)
    return res.status(422).json({ message: 'Password must be at least 6 characters.' });

  const cleanEmail = email.toLowerCase().trim();
  const cleanName  = `${first_name.trim()} ${last_name.trim()}`;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Guard: unique emp_code
    const [[empExisting]] = await conn.query('SELECT id FROM employees WHERE emp_code = ?', [emp_code.trim()]);
    if (empExisting) {
      await conn.rollback();
      return res.status(409).json({ message: `Employee code '${emp_code.trim()}' is already in use.` });
    }

    // Guard: unique email in users table
    const [[userExisting]] = await conn.query('SELECT id FROM users WHERE email = ?', [cleanEmail]);
    if (userExisting) {
      await conn.rollback();
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    // 1️⃣ Create the employee record (mirrors employees POST handler exactly)
    const [empResult] = await conn.query(
      `INSERT INTO employees
         (emp_code, first_name, last_name, email, phone, national_id,
          department_id, position, salary, join_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        emp_code.trim(),
        first_name.trim(),
        last_name.trim(),
        encrypt(cleanEmail),
        encrypt(phone   || ''),
        encrypt(national_id || ''),
        department_id || null,
        position    || null,
        salary      || null,
        join_date   || null,
        status      || 'Active',
      ]
    );
    const employee_id = empResult.insertId;

    // 2️⃣ Resolve role_id for 'employee'
    const [[roleRow]] = await conn.query("SELECT id FROM roles WHERE name = 'employee'");
    if (!roleRow) {
      await conn.rollback();
      return res.status(500).json({ message: 'Default role not configured on server.' });
    }

    // 3️⃣ Create the user account, linked to the new employee
    const hash = await bcrypt.hash(password, 10);
    const [userResult] = await conn.query(
      'INSERT INTO users (name, email, password_hash, role_id, employee_id, is_active) VALUES (?, ?, ?, ?, ?, 1)',
      [cleanName, cleanEmail, hash, roleRow.id, employee_id]
    );

    await conn.commit();

    // 4️⃣ Return JWT so the user is immediately logged in
    const token = jwt.sign(
      { id: userResult.insertId, name: cleanName, email: cleanEmail, role: 'employee', employee_id },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
    );

    res.status(201).json({
      message: 'Account created successfully.',
      token,
      user: { id: userResult.insertId, name: cleanName, email: cleanEmail, role: 'employee', employee_id },
    });
  } catch (err) {
    await conn.rollback();
    console.error('[REGISTER ERROR]', err.message);
    res.status(500).json({ message: 'Registration service error.' });
  } finally {
    conn.release();
  }
});

module.exports = router;


