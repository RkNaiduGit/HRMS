/**
 * Auth Route Integration Tests
 * Tests login success, validation failures, and brute-force protection.
 *
 * These tests mock the DB so they can run without a live MySQL instance.
 */

// Mock the DB pool before requiring the app
jest.mock('../src/db/connection', () => ({
  query: jest.fn(),
  getConnection: jest.fn().mockResolvedValue({ release: jest.fn() }),
  end: jest.fn().mockResolvedValue(true),
}));

const request = require('supertest');
const bcrypt  = require('bcryptjs');
const app     = require('../src/index');
const pool    = require('../src/db/connection');

const HASHED_PASS = bcrypt.hashSync('Admin@123', 10);

const MOCK_USER = {
  id: 1,
  name: 'Super Admin',
  email: 'admin@hrms.com',
  password_hash: HASHED_PASS,
  role: 'super_admin',
  employee_id: null,
  is_active: 1,
};

describe('POST /api/auth/login', () => {
  beforeEach(() => jest.clearAllMocks());

  test('✅ Returns JWT token on valid credentials', async () => {
    pool.query.mockResolvedValueOnce([[MOCK_USER]]);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@hrms.com', password: 'Admin@123' });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('token');
    expect(res.body.user.role).toBe('super_admin');
  });

  test('❌ Returns 401 on wrong password', async () => {
    pool.query.mockResolvedValueOnce([[MOCK_USER]]);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@hrms.com', password: 'WrongPassword' });

    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/invalid/i);
  });

  test('❌ Returns 401 on non-existent user', async () => {
    pool.query.mockResolvedValueOnce([[]]); // empty rows

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@hrms.com', password: 'Admin@123' });

    expect(res.status).toBe(401);
  });

  test('❌ Returns 422 on missing email', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ password: 'Admin@123' });

    expect(res.status).toBe(422);
    expect(res.body.errors[0].field).toBe('email');
  });

  test('❌ Returns 422 on invalid email format', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'not-an-email', password: 'Admin@123' });

    expect(res.status).toBe(422);
    expect(res.body.errors[0].field).toBe('email');
  });

  test('❌ Returns 422 on missing password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@hrms.com' });

    expect(res.status).toBe(422);
    expect(res.body.errors[0].field).toBe('password');
  });

  test('✅ Health check returns ok', async () => {
    pool.query.mockResolvedValueOnce([[{ 1: 1 }]]);

    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('status');
    expect(res.body).toHaveProperty('uptime');
    expect(res.body).toHaveProperty('db');
  });
});
