const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../../src/app');
const Product = require('../../src/models/Product');
const Category = require('../../src/models/Category');
const User = require('../../src/models/User');
const Order = require('../../src/models/Order');
const { generateToken } = require('../../src/utils/jwt');
const { connectTestDB, disconnectTestDB, clearTestDB } = require('./setup/dbHelper');

describe('Order API Integration Tests', () => {
  let adminToken, customerToken, customer2Token;
  let adminId, customerId;
  let catA;
  let productA, productB, productInactive, productArchived;

  beforeAll(async () => {
    await connectTestDB();
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();

    // 1. Setup Users
    const admin = await User.create({
      name: 'Admin',
      email: 'admin@example.com',
      password: 'password123',
      role: 'admin',
    });
    adminId = admin._id;
    adminToken = generateToken(admin._id);

    const customer = await User.create({
      name: 'Cust',
      email: 'cust@example.com',
      password: 'password123',
      role: 'customer',
    });
    customerId = customer._id;
    customerToken = generateToken(customer._id);

    const customer2 = await User.create({
      name: 'Cust2',
      email: 'cust2@example.com',
      password: 'password123',
      role: 'customer',
    });
    customer2._id;
    customer2Token = generateToken(customer2._id);

    // 2. Setup Categories
    catA = await Category.create({ name: 'Cat A', slug: 'cat-a', createdBy: adminId });
    await Category.create({
      name: 'Cat Inact',
      slug: 'cat-inact',
      isActive: false,
      createdBy: adminId,
    });

    // 3. Setup Products
    productA = await Product.create({
      name: 'Prod A',
      slug: 'prod-a',
      sku: 'PA1',
      price: 100,
      salePrice: 80,
      stock: 5,
      category: catA._id,
      createdBy: adminId,
    });
    productB = await Product.create({
      name: 'Prod B',
      slug: 'prod-b',
      sku: 'PB1',
      price: 200,
      stock: 10,
      category: catA._id,
      createdBy: adminId,
    });

    productInactive = await Product.create({
      name: 'Prod Inact',
      slug: 'prod-inact',
      sku: 'PI1',
      price: 50,
      stock: 10,
      status: 'inactive',
      category: catA._id,
      createdBy: adminId,
    });
    productArchived = await Product.create({
      name: 'Prod Arch',
      slug: 'prod-arch',
      sku: 'PAR1',
      price: 50,
      stock: 10,
      status: 'archived',
      category: catA._id,
      createdBy: adminId,
    });
  });

  describe('Creation', () => {
    test('1. Customer creates order', async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          items: [
            { product: productA._id, quantity: 2 },
            { product: productB._id, quantity: 1 },
          ],
        });

      expect(res.status).toBe(201);
      expect(res.body.data.subtotal).toBe(360); // 2 * 80 + 1 * 200
      expect(res.body.data.total).toBe(360);
      expect(res.body.data.items.length).toBe(2);
      expect(res.body.data.user).toBe(customerId.toString());

      // Stock decreases correctly
      const pA = await Product.findById(productA._id);
      expect(pA.stock).toBe(3);
    });

    test('2. Guest cannot create', async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .send({ items: [{ product: productA._id, quantity: 1 }] });
      expect(res.status).toBe(401);
    });

    test('3. Admin cannot use customer order endpoint unless intentionally supported', async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ items: [{ product: productA._id, quantity: 1 }] });
      expect(res.status).toBe(403);
    });

    test('4. Empty items rejected', async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ items: [] });
      expect(res.status).toBe(400);
    });

    test('5. Invalid product ID rejected', async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ items: [{ product: 'invalid-id', quantity: 1 }] });
      expect(res.status).toBe(400);
    });

    test('6. Missing product rejected', async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ items: [{ product: new mongoose.Types.ObjectId(), quantity: 1 }] });
      expect(res.status).toBe(404);
    });

    test('7. Inactive product rejected', async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ items: [{ product: productInactive._id, quantity: 1 }] });
      expect(res.status).toBe(422);
    });

    test('8. Archived product rejected', async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ items: [{ product: productArchived._id, quantity: 1 }] });
      expect(res.status).toBe(422);
    });

    test('9. Insufficient stock rejected', async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ items: [{ product: productA._id, quantity: 10 }] });
      expect(res.status).toBe(409); // INSUFFICIENT_STOCK
    });

    test('10. Duplicate product IDs merge quantities', async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          items: [
            { product: productA._id, quantity: 2 },
            { product: productA._id, quantity: 3 }, // total 5, stock is 5
          ],
        });
      expect(res.status).toBe(201);
      expect(res.body.data.items.length).toBe(1);
      expect(res.body.data.items[0].quantity).toBe(5);
    });

    test('11. Client-supplied prices/totals ignored', async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          items: [{ product: productA._id, quantity: 1 }],
          subtotal: 1,
          total: 1,
          user: adminId,
        });
      expect(res.status).toBe(201);
      expect(res.body.data.subtotal).toBe(80); // backend authoritative price
      expect(res.body.data.user).toBe(customerId.toString());
    });
  });

  describe('Transaction and Concurrency', () => {
    test('15 & 16. Product A decrement + Product B failure rolls everything back', async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          items: [
            { product: productB._id, quantity: 1 }, // Stock 10
            { product: productA._id, quantity: 10 }, // Fails! Stock 5
          ],
        });
      expect(res.status).toBe(409);

      // Verify rollback
      const pB = await Product.findById(productB._id);
      expect(pB.stock).toBe(10); // Not decremented

      const orders = await Order.countDocuments();
      expect(orders).toBe(0);
    });

    test('17. Concurrent competing orders cannot oversell', async () => {
      // Product A stock is 5. Two orders ask for 4.
      const orderA = request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          items: [{ product: productA._id, quantity: 4 }],
        });
      const orderB = request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${customer2Token}`)
        .send({
          items: [{ product: productA._id, quantity: 4 }],
        });

      const [resA, resB] = await Promise.allSettled([orderA, orderB]);

      const statusCodes = [resA.value.status, resB.value.status];
      expect(statusCodes).toContain(201);
      expect(statusCodes).toContain(409);

      const pA = await Product.findById(productA._id);
      expect(pA.stock).toBe(1);

      const orders = await Order.countDocuments();
      expect(orders).toBe(1);
    });
  });

  describe('Customer access', () => {
    let orderId;
    beforeEach(async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ items: [{ product: productA._id, quantity: 1 }] });
      orderId = res.body.data._id;
    });

    test('18. Customer lists own orders', async () => {
      const res = await request(app)
        .get('/api/v1/orders')
        .set('Authorization', `Bearer ${customerToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(1);
    });

    test("19. Customer cannot see another customer's orders", async () => {
      const res = await request(app)
        .get('/api/v1/orders')
        .set('Authorization', `Bearer ${customer2Token}`);
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(0);
    });

    test('20. Customer gets own order by ID', async () => {
      const res = await request(app)
        .get(`/api/v1/orders/${orderId}`)
        .set('Authorization', `Bearer ${customerToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data._id).toBe(orderId);
    });

    test("21. Another customer's order returns 404", async () => {
      const res = await request(app)
        .get(`/api/v1/orders/${orderId}`)
        .set('Authorization', `Bearer ${customer2Token}`);
      expect(res.status).toBe(404);
    });
  });

  describe('Admin', () => {
    let orderId;
    beforeEach(async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ items: [{ product: productA._id, quantity: 1 }] });
      orderId = res.body.data._id;
    });

    test('22. Admin lists all orders', async () => {
      const res = await request(app)
        .get('/api/v1/orders/admin')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(1);
    });

    test('23. Admin filters by status', async () => {
      const res = await request(app)
        .get('/api/v1/orders/admin?status=pending')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(1);
    });

    test('24. Admin gets arbitrary order', async () => {
      const res = await request(app)
        .get(`/api/v1/orders/admin/${orderId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data._id).toBe(orderId);
    });
  });

  describe('Status & Cancellation', () => {
    let orderId;
    beforeEach(async () => {
      const res = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ items: [{ product: productA._id, quantity: 1 }] });
      orderId = res.body.data._id;
    });

    test('26-29, 32. State transitions and history', async () => {
      // confirmed
      let res = await request(app)
        .patch(`/api/v1/orders/admin/${orderId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'confirmed' });
      if (res.status !== 200) console.log('PATCH STATUS FAILED DETAILS:', res.body.error.details);
      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('confirmed');

      // processing
      res = await request(app)
        .patch(`/api/v1/orders/admin/${orderId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'processing' });
      expect(res.status).toBe(200);

      // shipped
      res = await request(app)
        .patch(`/api/v1/orders/admin/${orderId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'shipped' });
      expect(res.status).toBe(200);

      // delivered
      res = await request(app)
        .patch(`/api/v1/orders/admin/${orderId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'delivered' });
      expect(res.status).toBe(200);
      expect(res.body.data.statusHistory.length).toBe(5); // pending, confirmed, processing, shipped, delivered
    });

    test('30. Skipped states rejected', async () => {
      const res = await request(app)
        .patch(`/api/v1/orders/admin/${orderId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'shipped' });
      expect(res.status).toBe(422);
    });

    test('34. Pending cancellation restores stock', async () => {
      const res = await request(app)
        .patch(`/api/v1/orders/admin/${orderId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'cancelled' });
      expect(res.status).toBe(200);

      const pA = await Product.findById(productA._id);
      expect(pA.stock).toBe(5); // Restored from 4 to 5
    });

    test('39. Snapshot integrity', async () => {
      // Modify product
      await Product.findByIdAndUpdate(productA._id, {
        name: 'New Name',
        price: 9999,
        salePrice: null,
      });

      const res = await request(app)
        .get(`/api/v1/orders/${orderId}`)
        .set('Authorization', `Bearer ${customerToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data.items[0].name).toBe('Prod A'); // Snapshot
      expect(res.body.data.items[0].unitPrice).toBe(80); // Snapshot
    });
  });
});
