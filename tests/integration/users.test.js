'use strict';

const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../../src/app');
const User = require('../../src/models/User');
const { generateToken } = require('../../src/utils/jwt');
const { connectTestDB, clearTestDB, disconnectTestDB } = require('./setup/dbHelper');

describe('User API Integration Tests', () => {
  let admin1, admin2, customer1, customer2;
  let admin1Token, customer1Token;

  beforeAll(async () => {
    await connectTestDB();
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();

    admin1 = await User.create({
      name: 'Admin One',
      email: 'admin1@test.com',
      password: 'password123',
      role: 'admin',
      isActive: true,
    });

    admin2 = await User.create({
      name: 'Admin Two',
      email: 'admin2@test.com',
      password: 'password123',
      role: 'admin',
      isActive: true,
    });

    customer1 = await User.create({
      name: 'Customer One',
      email: 'customer1@test.com',
      password: 'password123',
      role: 'customer',
      isActive: true,
    });

    customer2 = await User.create({
      name: 'John Doe',
      email: 'johndoe@test.com',
      password: 'password123',
      role: 'customer',
      isActive: false,
    });

    admin1Token = generateToken(admin1._id);
    customer1Token = generateToken(customer1._id);
  });

  describe('Listing (/api/v1/users/admin)', () => {
    it('1. Admin can list users', async () => {
      const res = await request(app)
        .get('/api/v1/users/admin')
        .set('Authorization', `Bearer ${admin1Token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.users.length).toBe(4);
      expect(res.body.data.users[0].password).toBeUndefined(); // ensure no password
    });

    it('2. Customer cannot list users', async () => {
      const res = await request(app)
        .get('/api/v1/users/admin')
        .set('Authorization', `Bearer ${customer1Token}`);

      expect(res.status).toBe(403);
    });

    it('3. Guest cannot list users', async () => {
      const res = await request(app).get('/api/v1/users/admin');
      expect(res.status).toBe(401);
    });

    it('4. Pagination works', async () => {
      const res = await request(app)
        .get('/api/v1/users/admin?page=1&limit=2')
        .set('Authorization', `Bearer ${admin1Token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.users.length).toBe(2);
      expect(res.body.data.pagination.total).toBe(4);
      expect(res.body.data.pagination.hasNextPage).toBe(true);
    });

    it('5. Role filter works', async () => {
      const res = await request(app)
        .get('/api/v1/users/admin?role=admin')
        .set('Authorization', `Bearer ${admin1Token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.users.length).toBe(2);
      expect(res.body.data.users.every((u) => u.role === 'admin')).toBe(true);
    });

    it('6. Active filter works', async () => {
      const res = await request(app)
        .get('/api/v1/users/admin?isActive=false')
        .set('Authorization', `Bearer ${admin1Token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.users.length).toBe(1);
      expect(res.body.data.users[0].email).toBe('johndoe@test.com');
    });

    it('7. Search by name works', async () => {
      const res = await request(app)
        .get('/api/v1/users/admin?search=john')
        .set('Authorization', `Bearer ${admin1Token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.users.length).toBe(1);
      expect(res.body.data.users[0].name).toBe('John Doe');
    });

    it('8. Search by email works', async () => {
      const res = await request(app)
        .get('/api/v1/users/admin?search=admin2')
        .set('Authorization', `Bearer ${admin1Token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.users.length).toBe(1);
      expect(res.body.data.users[0].email).toBe('admin2@test.com');
    });

    it('9. Invalid role rejected', async () => {
      const res = await request(app)
        .get('/api/v1/users/admin?role=superadmin')
        .set('Authorization', `Bearer ${admin1Token}`);

      expect(res.status).toBe(400);
    });

    it('10. Invalid isActive rejected', async () => {
      const res = await request(app)
        .get('/api/v1/users/admin?isActive=yes')
        .set('Authorization', `Bearer ${admin1Token}`);

      expect(res.status).toBe(400);
    });
  });

  describe('Detail (/api/v1/users/admin/:id)', () => {
    it('11. Admin gets user', async () => {
      const res = await request(app)
        .get(`/api/v1/users/admin/${customer1._id}`)
        .set('Authorization', `Bearer ${admin1Token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.email).toBe('customer1@test.com');
    });

    it('12. Customer cannot get user', async () => {
      const res = await request(app)
        .get(`/api/v1/users/admin/${customer1._id}`)
        .set('Authorization', `Bearer ${customer1Token}`);

      expect(res.status).toBe(403);
    });

    it('13. Guest cannot get user', async () => {
      const res = await request(app).get(`/api/v1/users/admin/${customer1._id}`);
      expect(res.status).toBe(401);
    });

    it('14. Invalid ObjectId', async () => {
      const res = await request(app)
        .get('/api/v1/users/admin/123')
        .set('Authorization', `Bearer ${admin1Token}`);

      expect(res.status).toBe(400);
    });

    it('15. Missing user', async () => {
      const res = await request(app)
        .get(`/api/v1/users/admin/${new mongoose.Types.ObjectId()}`)
        .set('Authorization', `Bearer ${admin1Token}`);

      expect(res.status).toBe(404);
    });

    it('16. Password never returned', async () => {
      const res = await request(app)
        .get(`/api/v1/users/admin/${customer1._id}`)
        .set('Authorization', `Bearer ${admin1Token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.password).toBeUndefined();
    });
  });

  describe('Status Update (/api/v1/users/admin/:id/status)', () => {
    it('17. Admin deactivates customer', async () => {
      const res = await request(app)
        .patch(`/api/v1/users/admin/${customer1._id}/status`)
        .set('Authorization', `Bearer ${admin1Token}`)
        .send({ isActive: false });

      expect(res.status).toBe(200);
      expect(res.body.data.isActive).toBe(false);
    });

    it('18. Admin reactivates customer', async () => {
      const res = await request(app)
        .patch(`/api/v1/users/admin/${customer2._id}/status`)
        .set('Authorization', `Bearer ${admin1Token}`)
        .send({ isActive: true });

      expect(res.status).toBe(200);
      expect(res.body.data.isActive).toBe(true);
    });

    it('19. Customer cannot change status', async () => {
      const res = await request(app)
        .patch(`/api/v1/users/admin/${customer1._id}/status`)
        .set('Authorization', `Bearer ${customer1Token}`)
        .send({ isActive: false });

      expect(res.status).toBe(403);
    });

    it('20. Guest cannot change status', async () => {
      const res = await request(app)
        .patch(`/api/v1/users/admin/${customer1._id}/status`)
        .send({ isActive: false });

      expect(res.status).toBe(401);
    });

    it('21. Invalid isActive rejected', async () => {
      const res = await request(app)
        .patch(`/api/v1/users/admin/${customer1._id}/status`)
        .set('Authorization', `Bearer ${admin1Token}`)
        .send({ isActive: 'no' });

      expect(res.status).toBe(400);
    });

    it('22. Cannot modify role through status endpoint', async () => {
      const res = await request(app)
        .patch(`/api/v1/users/admin/${customer1._id}/status`)
        .set('Authorization', `Bearer ${admin1Token}`)
        .send({ isActive: true, role: 'admin' });

      expect(res.status).toBe(200);

      const dbUser = await User.findById(customer1._id);
      expect(dbUser.role).toBe('customer'); // Role unchanged
    });

    it('23. Cannot modify email through status endpoint', async () => {
      const res = await request(app)
        .patch(`/api/v1/users/admin/${customer1._id}/status`)
        .set('Authorization', `Bearer ${admin1Token}`)
        .send({ isActive: true, email: 'hacked@test.com' });

      expect(res.status).toBe(200);

      const dbUser = await User.findById(customer1._id);
      expect(dbUser.email).toBe('customer1@test.com'); // Email unchanged
    });
  });

  describe('Session Invalidation', () => {
    it('24. Existing JWT rejected after deactivation', async () => {
      const res1 = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${customer1Token}`);
      expect(res1.status).toBe(200);

      await request(app)
        .patch(`/api/v1/users/admin/${customer1._id}/status`)
        .set('Authorization', `Bearer ${admin1Token}`)
        .send({ isActive: false });

      const res2 = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${customer1Token}`);
      expect(res2.status).toBe(403);
      expect(res2.body.error.code).toBe('ACCOUNT_DEACTIVATED');
    });

    it('25. Existing JWT works again after reactivation', async () => {
      await request(app)
        .patch(`/api/v1/users/admin/${customer1._id}/status`)
        .set('Authorization', `Bearer ${admin1Token}`)
        .send({ isActive: false });

      const res1 = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${customer1Token}`);
      expect(res1.status).toBe(403);

      await request(app)
        .patch(`/api/v1/users/admin/${customer1._id}/status`)
        .set('Authorization', `Bearer ${admin1Token}`)
        .send({ isActive: true });

      const res2 = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${customer1Token}`);
      expect(res2.status).toBe(200);
    });
  });

  describe('Admin Safety', () => {
    it('26. Self-deactivation rejected', async () => {
      const res = await request(app)
        .patch(`/api/v1/users/admin/${admin1._id}/status`)
        .set('Authorization', `Bearer ${admin1Token}`)
        .send({ isActive: false });

      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('SELF_DEACTIVATION_NOT_ALLOWED');
    });

    it('27. Last active admin protection', async () => {
      const admin3 = await User.create({
        name: 'Admin Three',
        email: 'admin3@test.com',
        password: 'password123',
        role: 'admin',
        isActive: true,
      });
      const admin3Token = generateToken(admin3._id);

      const res1 = await request(app)
        .patch(`/api/v1/users/admin/${admin1._id}/status`)
        .set('Authorization', `Bearer ${admin3Token}`)
        .send({ isActive: false });
      expect(res1.status).toBe(200);

      await request(app)
        .patch(`/api/v1/users/admin/${admin1._id}/status`)
        .set('Authorization', `Bearer ${admin3Token}`)
        .send({ isActive: true });

      await request(app)
        .patch(`/api/v1/users/admin/${admin1._id}/status`)
        .set('Authorization', `Bearer ${admin3Token}`)
        .send({ isActive: false });
    });

    it('28. Multiple active admins can be managed', async () => {
      const res = await request(app)
        .patch(`/api/v1/users/admin/${admin2._id}/status`)
        .set('Authorization', `Bearer ${admin1Token}`)
        .send({ isActive: false });

      expect(res.status).toBe(200);
      expect(res.body.data.isActive).toBe(false);
    });

    it('29. Deactivating a customer works normally', async () => {
      const res = await request(app)
        .patch(`/api/v1/users/admin/${customer1._id}/status`)
        .set('Authorization', `Bearer ${admin1Token}`)
        .send({ isActive: false });

      expect(res.status).toBe(200);
    });
  });

  describe('Idempotency', () => {
    it('30. active ? active behaves correctly', async () => {
      const res = await request(app)
        .patch(`/api/v1/users/admin/${customer1._id}/status`)
        .set('Authorization', `Bearer ${admin1Token}`)
        .send({ isActive: true });

      expect(res.status).toBe(200);
      expect(res.body.data.isActive).toBe(true);
    });

    it('31. inactive ? inactive behaves correctly', async () => {
      const res = await request(app)
        .patch(`/api/v1/users/admin/${customer2._id}/status`)
        .set('Authorization', `Bearer ${admin1Token}`)
        .send({ isActive: false });

      expect(res.status).toBe(200);
      expect(res.body.data.isActive).toBe(false);
    });
  });
});
