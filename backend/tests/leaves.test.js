/**
 * Leaves Route Integration Tests
 * Tests apply, validate dates, approve/reject, and RBAC.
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

describe('POST /api/leaves (apply leave)', () => {
  beforeEach(() => jest.clearAllMocks());

  test('✅ Employee can apply for leave', async () => {
    pool.query.mockResolvedValueOnce([{ insertId: 10 }]);

    const res = await request(app)
      .post('/api/leaves')
      .set('Authorization', `Bearer ${tokens.employee}`)
      .send({
        leave_type: 'Annual',
        from_date: '2026-04-01',
        to_date: '2026-04-05',
        reason: 'Vacation',
      });

    expect(res.status).toBe(201);
  });

  test('❌ Returns 422 when to_date is before from_date', async () => {
    const res = await request(app)
      .post('/api/leaves')
      .set('Authorization', `Bearer ${tokens.employee}`)
      .send({
        leave_type: 'Annual',
        from_date: '2026-04-10',
        to_date: '2026-04-05',   // BEFORE from_date
        reason: 'Test',
      });

    expect(res.status).toBe(422);
    expect(res.body.errors[0].message).toMatch(/after start date/i);
  });

  test('❌ Returns 422 on invalid leave_type', async () => {
    const res = await request(app)
      .post('/api/leaves')
      .set('Authorization', `Bearer ${tokens.employee}`)
      .send({
        leave_type: 'InvalidType',
        from_date: '2026-04-01',
        to_date: '2026-04-05',
      });

    expect(res.status).toBe(422);
  });

  test('❌ Returns 422 on missing from_date', async () => {
    const res = await request(app)
      .post('/api/leaves')
      .set('Authorization', `Bearer ${tokens.employee}`)
      .send({ leave_type: 'Sick', to_date: '2026-04-05' });

    expect(res.status).toBe(422);
  });

  test('❌ Returns 401 with no token', async () => {
    const res = await request(app).post('/api/leaves').send({
      leave_type: 'Annual',
      from_date: '2026-04-01',
      to_date: '2026-04-05',
    });
    expect(res.status).toBe(401);
  });
});

describe('PATCH /api/leaves/:id/status (approve/reject)', () => {
  beforeEach(() => jest.clearAllMocks());

  test('✅ HR manager can approve a leave', async () => {
    pool.query
      .mockResolvedValueOnce([[{ id: 1 }]])  // leave exists check
      .mockResolvedValueOnce([[]])            // UPDATE
      .mockResolvedValueOnce([[]])            // audit log

    const res = await request(app)
      .patch('/api/leaves/1/status')
      .set('Authorization', `Bearer ${tokens.hrManager}`)
      .send({ status: 'Approved' });

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/approved/i);
  });

  test('✅ HR manager can reject a leave', async () => {
    pool.query
      .mockResolvedValueOnce([[{ id: 1 }]])
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([[]])

    const res = await request(app)
      .patch('/api/leaves/1/status')
      .set('Authorization', `Bearer ${tokens.hrManager}`)
      .send({ status: 'Rejected' });

    expect(res.status).toBe(200);
  });

  test('❌ Employee cannot approve/reject (403)', async () => {
    const res = await request(app)
      .patch('/api/leaves/1/status')
      .set('Authorization', `Bearer ${tokens.employee}`)
      .send({ status: 'Approved' });

    expect(res.status).toBe(403);
  });

  test('❌ Returns 422 on invalid status value', async () => {
    const res = await request(app)
      .patch('/api/leaves/1/status')
      .set('Authorization', `Bearer ${tokens.hrManager}`)
      .send({ status: 'Pending' });  // Only Approved/Rejected allowed

    expect(res.status).toBe(422);
  });
});
