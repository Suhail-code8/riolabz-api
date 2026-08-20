'use strict';

const request = require('supertest');
const app = require('../../src/app');
const { connectTestDB, disconnectTestDB } = require('./setup/dbHelper');

// ── DB lifecycle ──────────────────────────────────────────────────────────────
beforeAll(async () => {
  await connectTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

// ─────────────────────────────────────────────────────────────────────────────
describe('GET /api/v1/health', () => {
  test('returns 200 with success:true and status ok', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
  });

  test('reports database as connected when Mongoose is connected', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.data.database).toBe('connected');
  });

  test('includes environment and timestamp in response', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.body.data.environment).toBeDefined();
    expect(res.body.data.timestamp).toBeDefined();
    expect(() => new Date(res.body.data.timestamp)).not.toThrow();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('404 — unknown routes', () => {
  test('returns structured JSON 404 for an unknown route', async () => {
    const res = await request(app).get('/api/v1/this-does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(typeof res.body.error.message).toBe('string');
  });

  test('returns JSON (not HTML) for an unknown top-level path', async () => {
    const res = await request(app).get('/completely-unknown');

    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/json/);
    expect(res.body.success).toBe(false);
  });

  test('returns 404 for an unknown nested path', async () => {
    const res = await request(app).post('/api/v1/unknown-module/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('Error handler — centralized error response format', () => {
  test('returns structured JSON 500 for an unexpected server error', async () => {
    // The /health/test-error route triggers a raw Error → error handler
    const res = await request(app).get('/api/v1/health/test-error');

    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(typeof res.body.error.message).toBe('string');
  });

  test('error response never includes a stack trace field', async () => {
    const res = await request(app).get('/api/v1/health/test-error');

    expect(res.body.error.stack).toBeUndefined();
  });
});
