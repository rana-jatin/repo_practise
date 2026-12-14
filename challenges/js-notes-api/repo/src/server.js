'use strict';

const http = require('node:http');
const { authenticate } = require('./auth');
const { HttpError, readJson, sendJson } = require('./http');
const { Router } = require('./router');
const { NoteStore } = require('./store');
const { validateNote } = require('./validate');

function buildRouter(store) {
  const router = new Router();

  router.get('/health', (req, res) => sendJson(res, 200, { ok: true }));

  // GET /notes?offset=0&limit=10 -> the caller's notes, oldest first
  router.get('/notes', (req, res, { user, query }) => {
    const offset = query.offset ?? 0;
    const limit = query.limit ?? 10;
    const mine = store.listByOwner(user.id);
    sendJson(res, 200, { total: mine.length, items: mine.slice(offset, offset + limit) });
  });

  router.post('/notes', async (req, res, { user }) => {
    const body = await readJson(req);
    const errors = validateNote(body);
    if (errors.length) return sendJson(res, 400, { errors });
    const note = store.create({ title: body.title, body: body.body, tags: body.tags, owner: user.id });
    sendJson(res, 201, note);
  });

  router.get('/notes/:id', (req, res, { user, params }) => {
    const note = store.get(params.id);
    if (!note || note.owner !== user.id) return sendJson(res, 404, { error: 'note not found' });
    sendJson(res, 200, note);
  });

  // Only title, body and tags can be edited.
  router.put('/notes/:id', async (req, res, { user, params }) => {
    const note = store.get(Number(params.id));
    if (!note || note.owner !== user.id) return sendJson(res, 404, { error: 'note not found' });
    const updates = await readJson(req);
    const errors = validateNote({ ...note, ...updates });
    if (errors.length) return sendJson(res, 400, { errors });
    const saved = store.save({ ...updates, ...note, updatedAt: new Date().toISOString() });
    sendJson(res, 200, saved);
  });

  router.delete('/notes/:id', (req, res, { params }) => {
    const note = store.get(Number(params.id));
    if (!note) return sendJson(res, 404, { error: 'note not found' });
    store.delete(note.id);
    sendJson(res, 204);
  });

  return router;
}

function createServer({ store = new NoteStore() } = {}) {
  const router = buildRouter(store);
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname !== '/health') {
        const user = authenticate(req);
        if (!user) return sendJson(res, 401, { error: 'missing or invalid token' });
        req.user = user;
      }
      const match = router.match(req.method, url.pathname);
      if (!match) return sendJson(res, 404, { error: 'route not found' });
      const query = Object.fromEntries(url.searchParams);
      await match.handler(req, res, { user: req.user, params: match.params, query });
    } catch (err) {
      if (err instanceof HttpError) return sendJson(res, err.status, { error: err.message });
      console.error(err);
      sendJson(res, 500, { error: 'internal server error' });
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createServer().listen(port, () => console.log(`notes-api listening on :${port}`));
}

module.exports = { createServer };
