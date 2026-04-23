/**
 * Salary Route Integration Tests
 * Tests CRUD, 409 duplicate guard, RBAC.
 */

jest.mock('../src/db/connection', () => ({
  query: jest.fn(),
  getConnection: jest.fn().mockResolvedValue({ release: jest.fn() }),
  end: jest.fn().mockResolvedValue(true),
}));

const request = require('supertest');
const app     = require('../src/index');
const pool    = require('../src/db/connection');
const { tokens } = require('./setup');

const validSalaryPayload = {
  employee_id:    1,
  month:          3,
  year:           2026,
  basic:          60000,
  allowances:     12000,
  deductions:     7200,
  payment_status: 'Pending',
};

describe('POST /api/salary', () => {
  beforeEach(() => jest.clearAllMocks());

  test('✅ HR manager can create salary record', async () => {
    pool.query
      .mockResolvedValueOnce([[]])             // duplicate check: none
      .mockResolvedValueOnce([{ insertId: 50 }]); // insert

    const res = await request(app)
      .post('/api/salary')
      .set('Authorization', `Bearer ${tokens.hrManager}`)
      .send(validSalaryPayload);

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('net_salary');
    // Net = 60000 + 12000 - 7200 = 64800
    expect(res.body.net_salary).toBe(64800);
  });

  test('❌ Returns 409 when duplicate month/year exists', async () => {
    pool.query.mockResolvedValueOnce([[{ id: 5 }]]); // duplicate found

    const res = await request(app)
      .post('/api/salary')
      .set('Authorization', `Bearer ${tokens.hrManager}`)
      .send(validSalaryPayload);

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already exists/i);
  });

  test('❌ Employee role cannot create salary (403)', async () => {
    const res = await request(app)
      .post('/api/salary')
      .set('Authorization', `Bearer ${tokens.employee}`)
      .send(validSalaryPayload);

    expect(res.status).toBe(403);
  });

  test('❌ Returns 422 on missing required fields', async () => {
    const res = await request(app)
      .post('/api/salary')
      .set('Authorization', `Bearer ${tokens.hrManager}`)
      .send({ basic: 50000 }); // missing employee_id, month, year

    expect(res.status).toBe(422);
    expect(res.body.errors.length).toBeGreaterThan(0);
  });

  test('❌ Returns 422 on invalid month (>12)', async () => {
    const res = await request(app)
      .post('/api/salary')
      .set('Authorization', `Bearer ${tokens.hrManager}`)
      .send({ ...validSalaryPayload, month: 13 });

    expect(res.status).toBe(422);
  });

  test('❌ Returns 422 on negative basic salary', async () => {
    const res = await request(app)
      .post('/api/salary')
      .set('Authorization', `Bearer ${tokens.hrManager}`)
      .send({ ...validSalaryPayload, basic: -1000 });

    expect(res.status).toBe(422);
  });
});

describe('DELETE /api/salary/:id', () => {
  beforeEach(() => jest.clearAllMocks());

  test('✅ Super admin can delete salary record', async () => {
    pool.query
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([[]]); // audit log

    const res = await request(app)
      .delete('/api/salary/1')
      .set('Authorization', `Bearer ${tokens.superAdmin}`);

    expect(res.status).toBe(200);
  });

  test('❌ HR manager cannot delete salary (403)', async () => {
    const res = await request(app)
      .delete('/api/salary/1')
      .set('Authorization', `Bearer ${tokens.hrManager}`);

    expect(res.status).toBe(403);
  });
});
