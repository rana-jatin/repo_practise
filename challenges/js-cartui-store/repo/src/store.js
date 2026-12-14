/**
 * Minimal Redux-style store.
 *
 *   const store = createStore(reducer, initialState);
 *   const unsubscribe = store.subscribe(() => render(store.getState()));
 *   store.dispatch({ type: 'cart/add', item });
 *
 * Reducers must return a new object when something changes; listeners and
 * memoised selectors compare states by reference.
 */
export function createStore(reducer, initialState) {
  if (typeof reducer !== 'function') {
    throw new TypeError('createStore: reducer must be a function');
  }
  let state = reducer(initialState, { type: '@@init' });
  let listeners = [];
  let dispatching = false;

  function getState() {
    return state;
  }

  function dispatch(action) {
    if (!action || typeof action.type !== 'string') {
      throw new TypeError('dispatch: action must have a string type');
    }
    if (dispatching) {
      throw new Error('dispatch: reducers may not dispatch actions');
    }
    const prev = state;
    try {
      dispatching = true;
      state = reducer(state, action);
    } finally {
      dispatching = false;
    }
    if (state !== prev) {
      for (const listener of listeners.slice()) listener(state, prev);
    }
    return action;
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') {
      throw new TypeError('subscribe: listener must be a function');
    }
    listeners.push(listener);
    let active = true;
    return function unsubscribe() {
      if (!active) return;
      active = false;
      const index = listeners.indexOf(listener);
      if (index !== -1) listeners.splice(index, 1);
    };
  }

  return { getState, dispatch, subscribe };
}

/** Combine slice reducers into one root reducer, like Redux's combineReducers. */
export function combineReducers(slices) {
  const keys = Object.keys(slices);
  return function root(state = {}, action) {
    let changed = false;
    const next = {};
    for (const key of keys) {
      next[key] = slices[key](state[key], action);
      if (next[key] !== state[key]) changed = true;
    }
    return changed ? next : state;
  };
}
