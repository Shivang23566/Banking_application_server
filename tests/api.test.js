const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-key';

const app = require('../src/app');

describe('Banking Application Server API', () => {
  it('GET / serves the UI showcase dashboard', async () => {
    const res = await request(app).get('/');
    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], /text\/html/);
  });

  it('GET /health returns 200 ok', async () => {
    const res = await request(app).get('/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.status, 'ok');
  });

  it('GET /unknown-route returns 404 JSON', async () => {
    const res = await request(app).get('/api/unknown-route');
    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
  });

  it('GET /api/accounts without token returns 401', async () => {
    const res = await request(app).get('/api/accounts');
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  it('POST /api/auth/register validates request body', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'A', email: 'not-an-email', password: '123' });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.message, 'Validation failed');
    assert.ok(Array.isArray(res.body.details));
    assert.ok(res.body.details.length >= 2);
  });

  it('POST /api/accounts/:id/deposit rejects invalid amount even with valid JWT', async () => {
    const token = jwt.sign({ sub: 1, email: 'test@example.com' }, process.env.JWT_SECRET);

    const res = await request(app)
      .post('/api/accounts/1/deposit')
      .set('Authorization', `Bearer ${token}`)
      .send({ amount: -50 });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.message, 'Validation failed');
  });

  it('PATCH /api/accounts/:id rejects empty update body with valid JWT', async () => {
    const token = jwt.sign({ sub: 1, email: 'test@example.com' }, process.env.JWT_SECRET);

    const res = await request(app)
      .patch('/api/accounts/1')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });
});
