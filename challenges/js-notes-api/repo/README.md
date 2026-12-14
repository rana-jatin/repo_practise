# notes-api

REST API behind the Jotter notes app. Built on Node's `http` module, no dependencies.

## Run

Needs Node.js 18 or newer.

```bash
npm start        # listens on :3000
npm test         # same as: node --test
```

Demo tokens: `token-alice` (user 1) and `token-bob` (user 2), sent as `Authorization: Bearer <token>`.

## Endpoints

| Method | Path | Notes |
|---|---|---|
| GET | `/health` | no auth |
| GET | `/notes?offset=0&limit=10` | your notes, oldest first; `{ total, items }` |
| POST | `/notes` | `{ title, body?, tags? }` -> 201 |
| GET | `/notes/:id` | 404 if missing or not yours |
| PUT | `/notes/:id` | edit title, body, tags |
| DELETE | `/notes/:id` | 204; 404 if missing or not yours |

Errors are JSON: `{ "error": "..." }` or `{ "errors": [...] }` for validation.
