/**
 * Shared test setup: starts the Express app, creates short-lived JWT tokens
 * for each role (super_admin, hr_manager, employee) without needing live DB auth.
 *
 * NOTE: Tests that hit actual DB endpoints require a running hrms_db.
 * Tests that purely test structure/validation can run without a DB.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET || 'hrms_super_secret_jwt_key_2024!@#$';

function makeToken(role, employeeId = null) {
  return jwt.sign(
    { id: 9999, name: 'Test User', email: `${role}@test.com`, role, employee_id: employeeId },
    SECRET,
    { expiresIn: '1h' }
  );
}

const tokens = {
  superAdmin:  makeToken('super_admin'),
  hrManager:   makeToken('hr_manager'),
  employee:    makeToken('employee', 1),
};

module.exports = { tokens, makeToken };
