'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../src/server');

const ALICE = 'token-alice';
const BOB = 'token-bob';

async function startApi() {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, { token = ALICE, body, raw } = {}) => {
    const headers = {};
    if (token) headers.authorization = `Bearer ${token}`;
    if (body !== undefined || raw !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch(base + path, {
      method,
      headers,
      body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  };
  return {
    call,
    close: () => new Promise((r) => { server.close(r); server.closeAllConnections?.(); }),
  };
}

test('health check needs no token', async (t) => {
  const api = await startApi();
  t.after(() => api.close());
  const res = await api.call('GET', '/health', { token: null });
  assert.equal(res.status, 200);
});

test('requests without a token get 401', async (t) => {
  const api = await startApi();
  t.after(() => api.close());
  assert.equal((await api.call('GET', '/notes', { token: null })).status, 401);
});

test('create a note and list it', async (t) => {
  const api = await startApi();
  t.after(() => api.close());
  const created = await api.call('POST', '/notes', { body: { title: 'Groceries', tags: ['home'] } });
  assert.equal(created.status, 201);
  const list = await api.call('GET', '/notes');
  assert.equal(list.body.total, 1);
  assert.equal(list.body.items[0].title, 'Groceries');
});

test('GET /notes/:id returns the note', async (t) => {
  const api = await startApi();
  t.after(() => api.close());
  const created = await api.call('POST', '/notes', { body: { title: 'Read later' } });
  const res = await api.call('GET', `/notes/${created.body.id}`);
  assert.equal(res.status, 200);
  assert.equal(res.body.title, 'Read later');
});

test('second page of notes respects offset and limit', async (t) => {
  const api = await startApi();
  t.after(() => api.close());
  for (let i = 1; i <= 12; i++) await api.call('POST', '/notes', { body: { title: `note ${i}` } });
  const page = await api.call('GET', '/notes?offset=2&limit=3');
  assert.deepEqual(page.body.items.map((n) => n.title), ['note 3', 'note 4', 'note 5']);
  const first = await api.call('GET', '/notes?offset=0&limit=3');
  assert.equal(first.body.items.length, 3);
});

test('editing a note saves the new title', async (t) => {
  const api = await startApi();
  t.after(() => api.close());
  const created = await api.call('POST', '/notes', { body: { title: 'Draft' } });
  const res = await api.call('PUT', `/notes/${created.body.id}`, { body: { title: 'Final' } });
  assert.equal(res.status, 200);
  assert.equal(res.body.title, 'Final');
});

test('users cannot delete someone else\'s note', async (t) => {
  const api = await startApi();
  t.after(() => api.close());
  const created = await api.call('POST', '/notes', { token: ALICE, body: { title: 'Private' } });
  const res = await api.call('DELETE', `/notes/${created.body.id}`, { token: BOB });
  assert.equal(res.status, 404);
  const list = await api.call('GET', '/notes', { token: ALICE });
  assert.equal(list.body.total, 1);
});

test('malformed JSON gets a 400, not a 500', async (t) => {
  const api = await startApi();
  t.after(() => api.close());
  const res = await api.call('POST', '/notes', { raw: '{"title": "oops",' });
  assert.equal(res.status, 400);
});

test('validation errors are reported', async (t) => {
  const api = await startApi();
  t.after(() => api.close());
  const res = await api.call('POST', '/notes', { body: { title: '' } });
  assert.equal(res.status, 400);
  assert.match(res.body.errors[0], /title/);
});
