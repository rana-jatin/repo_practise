import test from 'node:test';
import assert from 'node:assert/strict';
import { cartReducer, addItem } from '../src/cartReducer.js';
import { createStore, combineReducers } from '../src/store.js';

const GARLIC_NAAN = { id: 'd-103', name: 'Garlic Naan', pricePaise: 6000 };

function uiReducer(state = { drawerOpen: false }, action) {
  if (action.type === 'ui/toggleDrawer') return { ...state, drawerOpen: !state.drawerOpen };
  return state;
}

function makeStore() {
  return createStore(combineReducers({ cart: cartReducer, ui: uiReducer }));
}

test('subscribers get notified and can unsubscribe', () => {
  const store = makeStore();
  const seen = [];
  const unsubscribe = store.subscribe((state) => seen.push(state.ui.drawerOpen));
  store.dispatch({ type: 'ui/toggleDrawer' });
  unsubscribe();
  unsubscribe();
  store.dispatch({ type: 'ui/toggleDrawer' });
  assert.deepEqual(seen, [true]);
});

test('unknown actions keep the same state object', () => {
  const store = makeStore();
  store.dispatch(addItem('r-punjab-grill', GARLIC_NAAN));
  const before = store.getState();
  let calls = 0;
  store.subscribe(() => calls++);
  store.dispatch({ type: 'analytics/pageView' });
  assert.equal(store.getState(), before);
  assert.equal(calls, 0);
});
