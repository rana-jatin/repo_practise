/**
 * debounce(fn, wait): returns a function that delays calling fn until `wait` ms
 * have passed since the last call. fn gets the arguments and `this` of the LAST call.
 * The returned function has .cancel() and .flush().
 */
export function debounce(fn, wait = 300) {
  let timer = null;
  let lastArgs = null;
  let lastThis = null;

  function invoke() {
    timer = null;
    const args = lastArgs;
    const ctx = lastThis;
    lastArgs = null;
    lastThis = null;
    return fn.apply(ctx, args);
  }

  function debounced(...args) {
    lastArgs = args;
    lastThis = this;
    timer = setTimeout(invoke, wait);
  }

  debounced.cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    lastArgs = null;
    lastThis = null;
  };

  debounced.flush = () => {
    if (timer === null) return undefined;
    clearTimeout(timer);
    return invoke();
  };

  debounced.pending = () => timer !== null;

  return debounced;
}

/**
 * throttle(fn, wait): calls fn at most once per `wait` ms. The first call runs
 * immediately; calls during the window are collapsed into one trailing call
 * with the latest arguments.
 */
export function throttle(fn, wait = 100, { now = () => Date.now() } = {}) {
  let lastRun = -Infinity;
  let timer = null;
  let trailingArgs = null;
  let trailingThis = null;

  function run(ctx, args) {
    lastRun = now();
    fn.apply(ctx, args);
  }

  function throttled(...args) {
    const elapsed = now() - lastRun;
    if (elapsed >= wait && timer === null) {
      run(this, args);
      return;
    }
    trailingArgs = args;
    trailingThis = this;
    if (timer === null) {
      timer = setTimeout(() => {
        timer = null;
        if (trailingArgs) {
          const a = trailingArgs;
          const c = trailingThis;
          trailingArgs = null;
          trailingThis = null;
          run(c, a);
        }
      }, Math.max(0, wait - elapsed));
    }
  }

  throttled.cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    trailingArgs = null;
    trailingThis = null;
  };

  return throttled;
}
