const express = require('express');
const pool = require('../db/connection');
const auth = require('../middleware/auth');
const authorizeRoles = require('../middleware/authorize');

const router = express.Router();

// GET /api/dashboard - summary stats for HR admins
router.get('/', auth, authorizeRoles('super_admin', 'hr_manager'), async (req, res) => {
  try {
    const [[empCount]]  = await pool.query("SELECT COUNT(*) as total FROM employees WHERE status='Active'");
    const [[deptCount]] = await pool.query('SELECT COUNT(*) as total FROM departments');
    const [[pendingLeaves]] = await pool.query("SELECT COUNT(*) as total FROM leaves WHERE status='Pending'");
    const [[todayPresent]] = await pool.query(
      "SELECT COUNT(*) as total FROM attendance WHERE date = CURDATE() AND status = 'Present'"
    );
    const [[todayAbsent]] = await pool.query(
      "SELECT COUNT(*) as total FROM attendance WHERE date = CURDATE() AND status = 'Absent'"
    );

    // Monthly attendance summary (last 6 months)
    const [monthlySummary] = await pool.query(`
      SELECT DATE_FORMAT(date,'%b %Y') as month,
             SUM(CASE WHEN status='Present'  THEN 1 ELSE 0 END) as present,
             SUM(CASE WHEN status='Absent'   THEN 1 ELSE 0 END) as absent,
             SUM(CASE WHEN status='Late'     THEN 1 ELSE 0 END) as late
      FROM attendance
      WHERE date >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
      GROUP BY YEAR(date), MONTH(date), DATE_FORMAT(date,'%b %Y')
      ORDER BY MIN(date)
    `);

    // Leave type distribution
    const [leaveTypes] = await pool.query(
      'SELECT leave_type, COUNT(*) as count FROM leaves GROUP BY leave_type'
    );

    // Employees by department
    const [empByDept] = await pool.query(`
      SELECT d.name as department, COUNT(e.id) as count
      FROM departments d LEFT JOIN employees e ON e.department_id = d.id
      GROUP BY d.id, d.name
    `);

    res.json({
      stats: {
        totalEmployees:  empCount.total,
        totalDepartments: deptCount.total,
        pendingLeaves:   pendingLeaves.total,
        todayPresent:    todayPresent.total,
        todayAbsent:     todayAbsent.total,
      },
      monthlySummary,
      leaveTypes,
      empByDept,
    });
  } catch (err) {
    console.error('Dashboard error:', err.message);
    res.status(500).json({ message: err.message });
  }
});

// GET /api/dashboard/payroll — monthly payroll trend (last 6 months)
router.get('/payroll', auth, authorizeRoles('super_admin', 'hr_manager'), async (req, res) => {
  try {
    // NOTE: net_salary is AES-encrypted TEXT — we decode in JS instead of SQL SUM
    const [rows] = await pool.query(`
      SELECT month, year,
        basic, net_salary
      FROM salary
      WHERE STR_TO_DATE(CONCAT(year,'-',LPAD(month,2,'0'),'-01'),'%Y-%m-%d')
            >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
      ORDER BY year ASC, month ASC
    `);
    const { decrypt } = require('../utils/encrypt');
    // Group by month/year and sum decrypted values
    const grouped = {};
    for (const r of rows) {
      const key = `${r.year}-${String(r.month).padStart(2,'0')}`;
      if (!grouped[key]) grouped[key] = { period: key, month: r.month, year: r.year, total: 0, count: 0 };
      grouped[key].total += parseFloat(decrypt(r.net_salary) || 0);
      grouped[key].count++;
    }
    res.json(Object.values(grouped));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/dashboard/absentees — top absent employees this month
router.get('/absentees', auth, authorizeRoles('super_admin', 'hr_manager'), async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT e.id, e.first_name, e.last_name, e.emp_code, d.name as department,
             COUNT(*) as absent_count
      FROM attendance a
      JOIN employees e ON a.employee_id = e.id
      LEFT JOIN departments d ON e.department_id = d.id
      WHERE a.status IN ('Absent') AND MONTH(a.date)=MONTH(CURDATE()) AND YEAR(a.date)=YEAR(CURDATE())
      GROUP BY e.id ORDER BY absent_count DESC LIMIT 5
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;

