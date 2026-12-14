'use strict';

// Demo users. In production these come from the sessions service.
const TOKENS = {
  'token-alice': { id: 1, name: 'alice' },
  'token-bob': { id: 2, name: 'bob' },
};

/** Returns the user for `Authorization: Bearer <token>`, or null. */
function authenticate(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return null;
  return TOKENS[token] || null;
}

module.exports = { authenticate, TOKENS };
