'use strict';

const MAX_TITLE = 120;

/** Returns a list of error strings (empty when valid). */
function validateNote(note) {
  const errors = [];
  if (typeof note.title !== 'string' || note.title.trim() === '') errors.push('title is required');
  else if (note.title.length > MAX_TITLE) errors.push(`title must be at most ${MAX_TITLE} characters`);
  if (note.body !== undefined && typeof note.body !== 'string') errors.push('body must be a string');
  if (note.tags !== undefined && (!Array.isArray(note.tags) || note.tags.some((t) => typeof t !== 'string'))) {
    errors.push('tags must be a list of strings');
  }
  return errors;
}

module.exports = { validateNote };
