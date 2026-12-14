'use strict';

/** In-memory note storage. Note ids are numbers. */
class NoteStore {
  constructor() {
    this.notes = new Map();
    this.nextId = 1;
  }

  create({ title, body = '', tags = [], owner }) {
    const now = new Date().toISOString();
    const note = { id: this.nextId++, title, body, tags, owner, createdAt: now, updatedAt: now };
    this.notes.set(note.id, note);
    return note;
  }

  get(id) {
    return this.notes.get(id);
  }

  save(note) {
    this.notes.set(note.id, note);
    return note;
  }

  delete(id) {
    return this.notes.delete(id);
  }

  listByOwner(owner) {
    return [...this.notes.values()]
      .filter((n) => n.owner === owner)
      .sort((a, b) => a.id - b.id);
  }
}

module.exports = { NoteStore };
