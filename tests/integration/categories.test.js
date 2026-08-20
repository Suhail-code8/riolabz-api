'use strict';

const request = require('supertest');
const app = require('../../src/app');
const { connectTestDB, disconnectTestDB, clearTestDB } = require('./setup/dbHelper');
const Category = require('../../src/models/Category');
const User = require('../../src/models/User');
const { generateToken } = require('../../src/utils/jwt');

let adminToken;
let customerToken;
let adminId;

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
  // Create admin
  const admin = await User.create({
    name: 'Admin',
    email: 'admin@example.com',
    password: 'hash',
    role: 'admin',
  });
  adminId = admin._id;
  adminToken = generateToken(admin._id);

  // Create customer
  const customer = await User.create({
    name: 'Customer',
    email: 'customer@example.com',
    password: 'hash',
    role: 'customer',
  });
  customerToken = generateToken(customer._id);
});

describe('Category API Integration Tests', () => {
  describe('POST /api/v1/categories', () => {
    test('1. Admin creates a root category', async () => {
      const res = await request(app)
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Electronics' });

      expect(res.status).toBe(201);
      expect(res.body.data.name).toBe('Electronics');
      expect(res.body.data.parent).toBeNull();
      expect(res.body.data.ancestors).toEqual([]);
      expect(res.body.data.depth).toBe(0);
      expect(res.body.data.slug).toBe('electronics');
    });

    test('2. Admin creates a child category', async () => {
      const root = await Category.create({
        name: 'Electronics',
        slug: 'electronics',
        createdBy: adminId,
      });

      const res = await request(app)
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Mobiles', parent: root._id });

      expect(res.status).toBe(201);
      expect(res.body.data.parent).toBe(root._id.toString());
      expect(res.body.data.ancestors).toEqual([root._id.toString()]);
      expect(res.body.data.depth).toBe(1);
    });

    test('3. Duplicate category name under SAME parent rejected', async () => {
      const root = await Category.create({
        name: 'Electronics',
        slug: 'electronics',
        createdBy: adminId,
      });
      await Category.create({
        name: 'Mobiles',
        slug: 'mobiles',
        parent: root._id,
        ancestors: [root._id],
        depth: 1,
        createdBy: adminId,
      });

      const res = await request(app)
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Mobiles', parent: root._id }); // Same parent

      expect(res.status).toBe(409);
    });

    test('4. Duplicate category name under DIFFERENT parent allowed', async () => {
      const root1 = await Category.create({
        name: 'Electronics',
        slug: 'electronics',
        createdBy: adminId,
      });
      const root2 = await Category.create({
        name: 'Appliances',
        slug: 'appliances',
        createdBy: adminId,
      });
      await Category.create({
        name: 'Mobiles',
        slug: 'mobiles',
        parent: root1._id,
        ancestors: [root1._id],
        depth: 1,
        createdBy: adminId,
      });

      const res = await request(app)
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Mobiles', parent: root2._id }); // Different parent

      expect(res.status).toBe(201);
      // Auto-generated unique slug handles collisions
      expect(res.body.data.slug).toMatch(/^mobiles-1$/);
    });

    test('5. Customer cannot create category', async () => {
      const res = await request(app)
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ name: 'Electronics' });

      expect(res.status).toBe(403);
    });
  });

  describe('GET /api/v1/categories/tree', () => {
    test('1. Returns complete tree structure', async () => {
      // Build structure: Root -> Level 1 -> Level 2
      const root = await Category.create({ name: 'Root', slug: 'root', createdBy: adminId });
      const l1 = await Category.create({
        name: 'Level 1',
        slug: 'level-1',
        parent: root._id,
        ancestors: [root._id],
        depth: 1,
        createdBy: adminId,
      });
      await Category.create({
        name: 'Level 2',
        slug: 'level-2',
        parent: l1._id,
        ancestors: [root._id, l1._id],
        depth: 2,
        createdBy: adminId,
      });

      const res = await request(app).get('/api/v1/categories/tree');

      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(1); // One root
      expect(res.body.data[0].name).toBe('Root');
      expect(res.body.data[0].children.length).toBe(1);
      expect(res.body.data[0].children[0].name).toBe('Level 1');
      expect(res.body.data[0].children[0].children.length).toBe(1);
      expect(res.body.data[0].children[0].children[0].name).toBe('Level 2');
    });

    test('2. Creates a 6-level hierarchy and fetches correct tree', async () => {
      // Create 6-level deep hierarchy
      const l0 = await Category.create({
        name: 'Level 0',
        slug: 'l0',
        depth: 0,
        ancestors: [],
        createdBy: adminId,
      });
      const l1 = await Category.create({
        name: 'Level 1',
        slug: 'l1',
        parent: l0._id,
        depth: 1,
        ancestors: [l0._id],
        createdBy: adminId,
      });
      const l2 = await Category.create({
        name: 'Level 2',
        slug: 'l2',
        parent: l1._id,
        depth: 2,
        ancestors: [l0._id, l1._id],
        createdBy: adminId,
      });
      const l3 = await Category.create({
        name: 'Level 3',
        slug: 'l3',
        parent: l2._id,
        depth: 3,
        ancestors: [l0._id, l1._id, l2._id],
        createdBy: adminId,
      });
      const l4 = await Category.create({
        name: 'Level 4',
        slug: 'l4',
        parent: l3._id,
        depth: 4,
        ancestors: [l0._id, l1._id, l2._id, l3._id],
        createdBy: adminId,
      });
      await Category.create({
        name: 'Level 5',
        slug: 'l5',
        parent: l4._id,
        depth: 5,
        ancestors: [l0._id, l1._id, l2._id, l3._id, l4._id],
        createdBy: adminId,
      });

      const res = await request(app).get('/api/v1/categories/tree');

      expect(res.status).toBe(200);

      // Verify the tree hierarchy
      const rootNode = res.body.data.find((n) => n.name === 'Level 0');
      expect(rootNode).toBeDefined();
      expect(rootNode.children[0].name).toBe('Level 1');
      expect(rootNode.children[0].children[0].name).toBe('Level 2');
      expect(rootNode.children[0].children[0].children[0].name).toBe('Level 3');
      expect(rootNode.children[0].children[0].children[0].children[0].name).toBe('Level 4');
      expect(rootNode.children[0].children[0].children[0].children[0].children[0].name).toBe(
        'Level 5'
      );
    });
  });

  describe('PUT /api/v1/categories/:id (Re-parenting)', () => {
    let CatA, CatB, CatC, CatD, CatE;

    beforeEach(async () => {
      /*
       * CatA
       * └── CatB
       *     └── CatC
       *         └── CatD
       *             └── CatE
       * CatX
       */
      CatA = await Category.create({
        name: 'CatA',
        slug: 'a',
        depth: 0,
        ancestors: [],
        createdBy: adminId,
      });
      CatB = await Category.create({
        name: 'CatB',
        slug: 'b',
        parent: CatA._id,
        depth: 1,
        ancestors: [CatA._id],
        createdBy: adminId,
      });
      CatC = await Category.create({
        name: 'CatC',
        slug: 'c',
        parent: CatB._id,
        depth: 2,
        ancestors: [CatA._id, CatB._id],
        createdBy: adminId,
      });
      CatD = await Category.create({
        name: 'CatD',
        slug: 'd',
        parent: CatC._id,
        depth: 3,
        ancestors: [CatA._id, CatB._id, CatC._id],
        createdBy: adminId,
      });
      CatE = await Category.create({
        name: 'CatE',
        slug: 'e',
        parent: CatD._id,
        depth: 4,
        ancestors: [CatA._id, CatB._id, CatC._id, CatD._id],
        createdBy: adminId,
      });
    });

    test('1. Re-parenting subtree updates all descendants', async () => {
      const CatX = await Category.create({
        name: 'CatX',
        slug: 'x',
        depth: 0,
        ancestors: [],
        createdBy: adminId,
      });

      // Move CatB under CatX
      const res = await request(app)
        .put(`/api/v1/categories/${CatB._id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ parent: CatX._id });

      expect(res.status).toBe(200);

      // Fetch CatD and CatE to verify descendants were updated
      const updatedD = await Category.findById(CatD._id);
      const updatedE = await Category.findById(CatE._id);

      expect(updatedD.depth).toBe(3); // CatX -> CatB -> CatC -> CatD
      expect(updatedD.ancestors.map((id) => id.toString())).toEqual([
        CatX._id.toString(),
        CatB._id.toString(),
        CatC._id.toString(),
      ]);

      expect(updatedE.depth).toBe(4); // CatX -> CatB -> CatC -> CatD -> CatE
      expect(updatedE.ancestors.map((id) => id.toString())).toEqual([
        CatX._id.toString(),
        CatB._id.toString(),
        CatC._id.toString(),
        CatD._id.toString(),
      ]);
    });

    test('2. Self-parent rejected', async () => {
      const res = await request(app)
        .put(`/api/v1/categories/${CatB._id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ parent: CatB._id });

      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('CIRCULAR_CATEGORY_REFERENCE');
    });

    test('3. Parent is descendant rejected', async () => {
      // Move CatB under CatD (CatD is a descendant of CatB)
      const res = await request(app)
        .put(`/api/v1/categories/${CatB._id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ parent: CatD._id });

      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('CIRCULAR_CATEGORY_REFERENCE');
    });

    test('4. Promote to root', async () => {
      // Move CatC to root
      const res = await request(app)
        .put(`/api/v1/categories/${CatC._id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ parent: null });

      expect(res.status).toBe(200);

      const updatedD = await Category.findById(CatD._id);

      expect(updatedD.depth).toBe(1); // CatC -> CatD
      expect(updatedD.ancestors.map((id) => id.toString())).toEqual([CatC._id.toString()]);
    });

    test('5. Transaction rollback if descendant bulkWrite fails', async () => {
      // Mock bulkWrite to simulate a sudden failure during the transaction
      const bulkWriteSpy = jest.spyOn(Category, 'bulkWrite').mockImplementationOnce(() => {
        throw new Error('Simulated bulkWrite failure');
      });

      const CatX = await Category.create({
        name: 'CatX',
        slug: 'x',
        depth: 0,
        ancestors: [],
        createdBy: adminId,
      });

      // Move CatB under CatX
      const res = await request(app)
        .put(`/api/v1/categories/${CatB._id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ parent: CatX._id });

      expect(res.status).toBe(500); // the error shouldn't leak, gets caught by general error handler

      // Verify NO hierarchy changes were actually saved because the transaction aborted
      const abortedB = await Category.findById(CatB._id);
      const abortedC = await Category.findById(CatC._id);

      expect(abortedB.parent.toString()).toBe(CatA._id.toString()); // Still under CatA
      expect(abortedB.ancestors.map((id) => id.toString())).toEqual([CatA._id.toString()]);
      expect(abortedB.depth).toBe(1);

      expect(abortedC.ancestors.map((id) => id.toString())).toEqual([
        CatA._id.toString(),
        CatB._id.toString(),
      ]);
      expect(abortedC.depth).toBe(2);

      bulkWriteSpy.mockRestore();
    });
  });

  describe('DELETE /api/v1/categories/:id', () => {
    test('1. Can delete leaf category', async () => {
      const root = await Category.create({ name: 'Leaf', slug: 'leaf', createdBy: adminId });

      const res = await request(app)
        .delete(`/api/v1/categories/${root._id}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      const exists = await Category.findById(root._id);
      expect(exists).toBeNull();
    });

    test('2. Cannot delete category with children', async () => {
      const root = await Category.create({ name: 'Root', slug: 'root', createdBy: adminId });
      await Category.create({
        name: 'Child',
        slug: 'child',
        parent: root._id,
        ancestors: [root._id],
        depth: 1,
        createdBy: adminId,
      });

      const res = await request(app)
        .delete(`/api/v1/categories/${root._id}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CATEGORY_IN_USE');
    });
  });
});
