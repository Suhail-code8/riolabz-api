'use strict';

const request = require('supertest');
const app = require('../../src/app');
const { connectTestDB, disconnectTestDB, clearTestDB } = require('./setup/dbHelper');
const User = require('../../src/models/User');

// ── DB lifecycle ──────────────────────────────────────────────────────────────
beforeAll(async () => {
  await connectTestDB();
});

afterEach(async () => {
  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

// ── Helper ────────────────────────────────────────────────────────────────────
const validRegisterData = {
  name: 'Test User',
  email: 'test@example.com',
  password: 'Password123!',
};

const registerUser = () => request(app).post('/api/v1/auth/register').send(validRegisterData);

describe('Auth Integration Tests', () => {
  describe('POST /api/v1/auth/register', () => {
    test('1. Successful registration', async () => {
      const res = await registerUser();

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe(validRegisterData.email);
      expect(res.body.data.token).toBeDefined();
    });

    test('2. Password is not returned in response', async () => {
      const res = await registerUser();
      expect(res.body.data.user.password).toBeUndefined();
    });

    test('3. Role is forced to customer', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          ...validRegisterData,
          role: 'admin', // Attempt role escalation
        });

      expect(res.status).toBe(201);
      expect(res.body.data.user.role).toBe('customer'); // Must still be customer
    });

    test('4. Duplicate email returns 409', async () => {
      await registerUser();
      const res = await registerUser();

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('DUPLICATE_RESOURCE');
    });

    test('5. Invalid input returns 400', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        name: 'A', // Too short
        email: 'invalid-email',
        password: 'short', // < 8
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details.length).toBeGreaterThan(0);
    });
  });

  describe('POST /api/v1/auth/login', () => {
    beforeEach(async () => {
      await registerUser();
    });

    test('1. Successful login returns JWT', async () => {
      const res = await request(app).post('/api/v1/auth/login').send({
        email: validRegisterData.email,
        password: validRegisterData.password,
      });

      expect(res.status).toBe(200);
      expect(res.body.data.token).toBeDefined();
      expect(res.body.data.user.password).toBeUndefined();
    });

    test('2. Wrong password rejected (generic auth error)', async () => {
      const res = await request(app).post('/api/v1/auth/login').send({
        email: validRegisterData.email,
        password: 'WrongPassword',
      });

      expect(res.status).toBe(401);
      expect(res.body.error.message).toBe('Invalid credentials');
    });

    test('3. Unknown email rejected (generic auth error)', async () => {
      const res = await request(app).post('/api/v1/auth/login').send({
        email: 'unknown@example.com',
        password: 'Password123!',
      });

      expect(res.status).toBe(401);
      expect(res.body.error.message).toBe('Invalid credentials');
    });

    test('4. Deactivated user rejected with 403', async () => {
      // Deactivate user in DB directly
      await User.updateOne({ email: validRegisterData.email }, { isActive: false });

      const res = await request(app).post('/api/v1/auth/login').send({
        email: validRegisterData.email,
        password: validRegisterData.password,
      });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('ACCOUNT_DEACTIVATED');
    });
  });

  describe('GET /api/v1/auth/me (Authentication)', () => {
    let token;

    beforeEach(async () => {
      const res = await registerUser();
      token = res.body.data.token;
    });

    test('1. Valid token returns profile', async () => {
      const res = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.user.email).toBe(validRegisterData.email);
    });

    test('2. Missing token returns 401', async () => {
      const res = await request(app).get('/api/v1/auth/me');
      expect(res.status).toBe(401);
    });

    test('3. Invalid token returns 401', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer invalid.token.string`);

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_TOKEN');
    });

    test('4. Non-existent user token returns 401', async () => {
      await User.deleteMany({}); // Delete the user from DB

      const res = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(401); // User associated with token no longer exists
    });
  });

  describe('PUT /api/v1/auth/me (Profile update)', () => {
    let token;

    beforeEach(async () => {
      const res = await registerUser();
      token = res.body.data.token;
    });

    test('1. Successfully updates name and avatar', async () => {
      const res = await request(app)
        .put('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Updated Name',
          avatar: 'http://example.com/avatar.jpg',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.user.name).toBe('Updated Name');
      expect(res.body.data.user.avatar).toBe('http://example.com/avatar.jpg');
    });

    test('2. Rejects attempt to modify role', async () => {
      const res = await request(app)
        .put('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .send({ role: 'admin' });

      expect(res.status).toBe(400); // Caught by express-validator
    });
  });

  describe('PUT /api/v1/auth/me/password', () => {
    let token;

    beforeEach(async () => {
      const res = await registerUser();
      token = res.body.data.token;
    });

    test('1. Successful password change', async () => {
      const res = await request(app)
        .put('/api/v1/auth/me/password')
        .set('Authorization', `Bearer ${token}`)
        .send({
          currentPassword: validRegisterData.password,
          newPassword: 'NewPassword123!',
        });

      expect(res.status).toBe(200);

      // Verify new password works
      const loginRes = await request(app).post('/api/v1/auth/login').send({
        email: validRegisterData.email,
        password: 'NewPassword123!',
      });
      expect(loginRes.status).toBe(200);
    });

    test('2. Wrong current password rejected', async () => {
      const res = await request(app)
        .put('/api/v1/auth/me/password')
        .set('Authorization', `Bearer ${token}`)
        .send({
          currentPassword: 'WrongPassword!',
          newPassword: 'NewPassword123!',
        });

      expect(res.status).toBe(401);
    });

    test('3. Rejects identical new password', async () => {
      const res = await request(app)
        .put('/api/v1/auth/me/password')
        .set('Authorization', `Bearer ${token}`)
        .send({
          currentPassword: validRegisterData.password,
          newPassword: validRegisterData.password,
        });

      expect(res.status).toBe(400);
    });
  });

  describe('authorize Middleware test route', () => {
    test('Customer role gets 403 on admin route', async () => {
      const res = await registerUser();
      const token = res.body.data.token;

      const adminRes = await request(app)
        .get('/api/v1/auth/test-admin-only')
        .set('Authorization', `Bearer ${token}`);

      expect(adminRes.status).toBe(403);
      expect(adminRes.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');
    });

    test('Admin role gets 200 on admin route', async () => {
      // Directly create an admin user in the DB (since registration forbids it)
      const admin = await User.create({
        name: 'Admin',
        email: 'admin@example.com',
        password: 'hash', // mock hash is fine since we won't login via HTTP
        role: 'admin',
      });

      const { generateToken } = require('../../src/utils/jwt');
      const token = generateToken(admin._id);

      const adminRes = await request(app)
        .get('/api/v1/auth/test-admin-only')
        .set('Authorization', `Bearer ${token}`);

      expect(adminRes.status).toBe(200);
    });
  });
});
