/**
 * Tiny pub-sub used as the app event bus ('order:placed', 'toast', 'cart:open', ...).
 */
export class Emitter {
  constructor() {
    this.handlers = new Map(); // event -> array of handlers
  }

  on(event, handler) {
    if (typeof handler !== 'function') throw new TypeError('handler must be a function');
    if (!this.handlers.has(event)) this.handlers.set(event, []);
    this.handlers.get(event).push(handler);
    return () => this.off(event, handler);
  }

  once(event, handler) {
    const wrapper = (...args) => {
      this.off(event, wrapper);
      handler(...args);
    };
    wrapper.original = handler;
    return this.on(event, wrapper);
  }

  off(event, handler) {
    const list = this.handlers.get(event);
    if (!list) return;
    const index = list.findIndex((h) => h === handler || h.original === handler);
    if (index !== -1) list.splice(index, 1);
    if (list.length === 0) this.handlers.delete(event);
  }

  emit(event, ...args) {
    const list = this.handlers.get(event);
    if (!list) return 0;
    let called = 0;
    for (const handler of list) {
      handler(...args);
      called += 1;
    }
    return called;
  }

  listenerCount(event) {
    return this.handlers.get(event)?.length ?? 0;
  }

  clear() {
    this.handlers.clear();
  }
}

export const bus = new Emitter();
