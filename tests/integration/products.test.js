'use strict';

const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../../src/app');
const User = require('../../src/models/User');
const Category = require('../../src/models/Category');
const Product = require('../../src/models/Product');
const { connectTestDB, disconnectTestDB, clearTestDB } = require('./setup/dbHelper');
const { generateToken } = require('../../src/utils/jwt');

describe('Product API Integration Tests', () => {
  let adminToken, customerToken, adminId;
  let catA, catB, catC, catD, catE, catInactive;

  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  beforeEach(async () => {
    // Note: clearTestDB handles deleting collections

    const admin = await User.create({
      name: 'Admin',
      email: 'admin@test.com',
      password: 'password123',
      role: 'admin',
    });
    adminId = admin._id;
    adminToken = generateToken(admin._id);

    const customer = await User.create({
      name: 'Customer',
      email: 'customer@test.com',
      password: 'password123',
      role: 'customer',
    });
    customerToken = generateToken(customer._id);

    /*
     * Hierarchy Setup:
     * catA (Active)
     * └── catB (Active)
     *     └── catC (Active)
     *         └── catD (Active)
     *             └── catE (Active)
     * catInactive (Inactive)
     */
    catA = await Category.create({
      name: 'catA',
      slug: 'a',
      depth: 0,
      ancestors: [],
      createdBy: adminId,
    });
    catB = await Category.create({
      name: 'catB',
      slug: 'b',
      parent: catA._id,
      depth: 1,
      ancestors: [catA._id],
      createdBy: adminId,
    });
    catC = await Category.create({
      name: 'catC',
      slug: 'c',
      parent: catB._id,
      depth: 2,
      ancestors: [catA._id, catB._id],
      createdBy: adminId,
    });
    catD = await Category.create({
      name: 'catD',
      slug: 'd',
      parent: catC._id,
      depth: 3,
      ancestors: [catA._id, catB._id, catC._id],
      createdBy: adminId,
    });
    catE = await Category.create({
      name: 'catE',
      slug: 'e',
      parent: catD._id,
      depth: 4,
      ancestors: [catA._id, catB._id, catC._id, catD._id],
      createdBy: adminId,
    });
    catInactive = await Category.create({
      name: 'Inactive',
      slug: 'inv',
      depth: 0,
      ancestors: [],
      isActive: false,
      createdBy: adminId,
    });
  });

  describe('Admin CRUD Operations', () => {
    test('1. Admin creates product successfully', async () => {
      const res = await request(app)
        .post('/api/v1/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Phone X',
          sku: 'PH-X',
          price: 1000,
          salePrice: 900,
          stock: 10,
          category: catA._id,
        });

      if (res.status !== 201) {
        console.error('Test 1 failed. Body:', res.body);
      }

      expect(res.status).toBe(201);
      expect(res.body.data.slug).toBe('phone-x');
      expect(res.body.data.effectivePrice).toBe(900); // 900 < 1000
    });

    test('2. Customer cannot create product', async () => {
      const res = await request(app)
        .post('/api/v1/products')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ name: 'Product X', sku: 'X', price: 10, stock: 1, category: catA._id });

      expect(res.status).toBe(403);
    });

    test('3. Missing category rejected', async () => {
      const fakeId = new mongoose.Types.ObjectId();
      const res = await request(app)
        .post('/api/v1/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Phone X', sku: 'X1', price: 10, stock: 1, category: fakeId });

      expect(res.status).toBe(404);
    });

    test('4. Inactive category rejected', async () => {
      const res = await request(app)
        .post('/api/v1/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Phone X', sku: 'X2', price: 10, stock: 1, category: catInactive._id });

      expect(res.status).toBe(422); // CATEGORY_INACTIVE
    });

    test('5. Duplicate SKU rejected', async () => {
      await Product.create({
        name: 'P1',
        slug: 'p1',
        sku: 'SKU1',
        price: 10,
        stock: 1,
        category: catA._id,
        createdBy: adminId,
      });

      const res = await request(app)
        .post('/api/v1/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Phone P2', sku: 'sku1', price: 10, stock: 1, category: catA._id }); // sku1 lowercase

      expect(res.status).toBe(409); // sku normalized to SKU1 and caught
    });

    test('8. Invalid sale price rejected', async () => {
      const res = await request(app)
        .post('/api/v1/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'X', sku: 'X', price: 1000, salePrice: 1200, stock: 1, category: catA._id });

      expect(res.status).toBe(400); // Validation error (salePrice must be < price)
    });

    test('10. Archive product via delete', async () => {
      const p = await Product.create({
        name: 'P1',
        slug: 'p1',
        sku: 'SKU1',
        price: 10,
        stock: 1,
        category: catA._id,
        createdBy: adminId,
      });

      const res = await request(app)
        .delete(`/api/v1/products/${p._id}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);

      const archived = await Product.findById(p._id);
      expect(archived.status).toBe('archived');
    });
  });

  describe('Customer Listing & Filtering', () => {
    let pA, pArchived;

    beforeEach(async () => {
      // Create products across the hierarchy
      pA = await Product.create({
        name: 'Prod A',
        slug: 'pa',
        sku: 'A1',
        price: 100,
        stock: 10,
        category: catA._id,
        createdBy: adminId,
      });
      await Product.create({
        name: 'Prod B',
        slug: 'pb',
        sku: 'B1',
        price: 200,
        salePrice: 150,
        stock: 10,
        category: catB._id,
        createdBy: adminId,
      }); // effective: 150
      await Product.create({
        name: 'Prod C Samsung',
        slug: 'pc',
        sku: 'C1',
        price: 300,
        stock: 10,
        category: catC._id,
        createdBy: adminId,
      });
      await Product.create({
        name: 'Prod D',
        slug: 'pd',
        sku: 'D1',
        price: 400,
        stock: 10,
        category: catD._id,
        createdBy: adminId,
      });
      await Product.create({
        name: 'Prod E',
        slug: 'pe',
        sku: 'E1',
        price: 500,
        stock: 10,
        category: catE._id,
        createdBy: adminId,
      });

      await Product.create({
        name: 'Inv Prod',
        slug: 'inv',
        sku: 'INV1',
        price: 50,
        stock: 10,
        category: catInactive._id,
        createdBy: adminId,
      });
      pArchived = await Product.create({
        name: 'Arch Prod',
        slug: 'arc',
        sku: 'ARC1',
        price: 50,
        stock: 10,
        status: 'archived',
        category: catA._id,
        createdBy: adminId,
      });
    });

    test('1. Only active products returned', async () => {
      const res = await request(app).get('/api/v1/products');
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(5); // A, B, C, D, E

      const skus = res.body.data.map((p) => p.sku);
      expect(skus).not.toContain('INV1');
      expect(skus).not.toContain('ARC1');
    });

    test('2. Search works', async () => {
      const res = await request(app).get('/api/v1/products?search=samsung');
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(1);
      expect(res.body.data[0].sku).toBe('C1');
    });

    test('3, 4, 5, 6. Price filtering works using effectivePrice', async () => {
      // minPrice=150 maxPrice=300
      // pB effective is 150. pC is 300. pA is 100.
      const res = await request(app).get(
        '/api/v1/products?minPrice=150&maxPrice=300&sort=price&order=asc'
      );
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(2);
      expect(res.body.data[0].sku).toBe('B1'); // 150
      expect(res.body.data[1].sku).toBe('C1'); // 300
    });

    test('7. Sorting works (by price desc)', async () => {
      const res = await request(app).get('/api/v1/products?sort=price&order=desc');
      expect(res.status).toBe(200);
      expect(res.body.data[0].sku).toBe('E1'); // 500
      expect(res.body.data[1].sku).toBe('D1'); // 400
    });

    test('8. Pagination works', async () => {
      const res = await request(app).get('/api/v1/products?limit=2&page=2&sort=price&order=asc');
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(2); // Should be C and D
      expect(res.body.data[0].sku).toBe('C1');
    });

    test('9 & 10. Parent category filter returns descendant products dynamically (Deep Filter Test)', async () => {
      // Searching under cat A should return A, B, C, D, E (5 items)
      const resA = await request(app).get(`/api/v1/products?category=${catA._id}`);
      expect(resA.status).toBe(200);
      expect(resA.body.data.length).toBe(5);

      // Searching under cat C should return C, D, E (3 items)
      const resC = await request(app).get(`/api/v1/products?category=${catC._id}`);
      expect(resC.status).toBe(200);
      expect(resC.body.data.length).toBe(3);

      // Searching under cat E should return E (1 item)
      const resE = await request(app).get(`/api/v1/products?category=${catE._id}`);
      expect(resE.status).toBe(200);
      expect(resE.body.data.length).toBe(1);
    });

    test('11. Inactive ancestor masking works', async () => {
      // Deactivate B
      await Category.findByIdAndUpdate(catB._id, { isActive: false });

      // A -> B(inactive) -> C -> D -> E
      // C, D, E are now hidden because of B. Product D is in D.
      // Search without category should not return B, C, D, E
      const resAll = await request(app).get('/api/v1/products');
      const skus = resAll.body.data.map((p) => p.sku);
      expect(skus).toContain('A1'); // A is root, active
      expect(skus).not.toContain('D1'); // D is hidden

      // Searching explicitly for C should return 404 because its ancestor is inactive
      const resC = await request(app).get(`/api/v1/products?category=${catC._id}`);
      expect(resC.status).toBe(404);

      // Reactivate B
      await Category.findByIdAndUpdate(catB._id, { isActive: true });
      const resAll2 = await request(app).get('/api/v1/products');
      const skus2 = resAll2.body.data.map((p) => p.sku);
      expect(skus2).toContain('D1'); // D is visible again
    });

    test('Single product fetch - Active product (Public)', async () => {
      const res = await request(app).get(`/api/v1/products/${pA._id}`);
      expect(res.status).toBe(200);
      expect(res.body.data.sku).toBe('A1');
    });

    test('Single product fetch - Inactive/Archived product hidden from Public', async () => {
      const res = await request(app).get(`/api/v1/products/${pArchived._id}`);
      expect(res.status).toBe(404);
    });

    test('Single product fetch - Inactive/Archived product visible to Admin', async () => {
      const res = await request(app)
        .get(`/api/v1/products/${pArchived._id}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.sku).toBe('ARC1');
    });
  });

  describe('Category Deletion Integration', () => {
    test('Cannot delete category with products', async () => {
      await Product.create({
        name: 'Prod A',
        slug: 'pa1',
        sku: 'A1',
        price: 100,
        stock: 10,
        category: catE._id,
        createdBy: adminId,
      });

      const res = await request(app)
        .delete(`/api/v1/categories/${catE._id}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(409); // CATEGORY_IN_USE
    });

    test('Can delete empty leaf category', async () => {
      const leaf = await Category.create({
        name: 'Empty',
        slug: 'emp',
        parent: catE._id,
        ancestors: [...catE.ancestors, catE._id],
        depth: 5,
        createdBy: adminId,
      });

      const res = await request(app)
        .delete(`/api/v1/categories/${leaf._id}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
    });
  });
});
