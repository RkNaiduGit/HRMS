/**
 * Employees Route Integration Tests
 * Tests CRUD operations, RBAC enforcement, validation, and uniqueness guard.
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

// Encrypted fields must look like valid AES ciphertext OR be null/empty so decrypt() doesn't throw.
// We use empty strings which decrypt() handles gracefully (returns '').
const mockEmployee = {
  id: 1,
  emp_code: 'EMP001',
  first_name: 'Arjun',
  last_name: 'Sharma',
  email: '',           // empty string — decrypt returns ''
  phone: '',
  national_id: '',
  department_id: 1,
  department_name: 'Engineering',
  position: 'Senior Software Engineer',
  salary: 75000,
  join_date: '2021-03-15T00:00:00.000Z',
  status: 'Active',
};

describe('GET /api/employees', () => {
  beforeEach(() => jest.clearAllMocks());

  test('✅ Super admin can list all employees (paginated)', async () => {
    pool.query
      .mockResolvedValueOnce([[{ total: 1 }]])   // COUNT query
      .mockResolvedValueOnce([[mockEmployee]]);   // data query

    const res = await request(app)
      .get('/api/employees')
      .set('Authorization', `Bearer ${tokens.superAdmin}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('data');
    expect(res.body).toHaveProperty('pagination');
    expect(res.body.pagination).toHaveProperty('total', 1);
  });

  test('✅ Employee role gets only their own record', async () => {
    pool.query
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([[mockEmployee]]);

    const res = await request(app)
      .get('/api/employees')
      .set('Authorization', `Bearer ${tokens.employee}`);

    expect(res.status).toBe(200);
  });

  test('❌ Returns 401 with no token', async () => {
    const res = await request(app).get('/api/employees');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/employees', () => {
  const validPayload = {
    emp_code: 'EMP100',
    first_name: 'Test',
    last_name: 'User',
    email: 'test.user@company.com',
    phone: '9876543210',
    national_id: 'TEST1234X',
    department_id: 1,
    position: 'Tester',
    salary: 50000,
    join_date: '2024-01-01',
    status: 'Active',
  };

  beforeEach(() => jest.clearAllMocks());

  test('✅ Super admin can create employee', async () => {
    pool.query
      .mockResolvedValueOnce([[]])           // uniqueness check returns empty
      .mockResolvedValueOnce([{ insertId: 100 }]);  // insert

    const res = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${tokens.superAdmin}`)
      .send(validPayload);

    expect(res.status).toBe(201);
    expect(res.body.id).toBe(100);
  });

  test('❌ Employee role cannot create employee (403)', async () => {
    const res = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${tokens.employee}`)
      .send(validPayload);

    expect(res.status).toBe(403);
  });

  test('❌ Returns 422 on missing required fields', async () => {
    const res = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${tokens.superAdmin}`)
      .send({ first_name: 'Only' });

    expect(res.status).toBe(422);
    expect(res.body.errors.length).toBeGreaterThan(0);
  });

  test('❌ Returns 422 on invalid email', async () => {
    const res = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${tokens.superAdmin}`)
      .send({ ...validPayload, email: 'bad-email' });

    expect(res.status).toBe(422);
  });

  test('❌ Returns 409 on duplicate emp_code', async () => {
    pool.query.mockResolvedValueOnce([[{ id: 5 }]]); // uniqueness check finds existing

    const res = await request(app)
      .post('/api/employees')
      .set('Authorization', `Bearer ${tokens.superAdmin}`)
      .send(validPayload);

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already exists/i);
  });

  test('❌ Returns 403 without valid token', async () => {
    const res = await request(app)
      .post('/api/employees')
      .set('Authorization', 'Bearer invalid.token.here')
      .send(validPayload);

    expect(res.status).toBe(401);
  });
});

describe('DELETE /api/employees/:id', () => {
  beforeEach(() => jest.clearAllMocks());

  test('✅ Super admin can delete employee', async () => {
    // audit log mock
    pool.query
      .mockResolvedValueOnce([[]])  // DELETE
      .mockResolvedValueOnce([[]]); // audit log insert

    const res = await request(app)
      .delete('/api/employees/1')
      .set('Authorization', `Bearer ${tokens.superAdmin}`);

    expect(res.status).toBe(200);
  });

  test('❌ HR manager cannot delete employee (403)', async () => {
    const res = await request(app)
      .delete('/api/employees/1')
      .set('Authorization', `Bearer ${tokens.hrManager}`);

    expect(res.status).toBe(403);
  });
});
