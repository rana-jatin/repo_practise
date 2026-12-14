import test from 'node:test';
import assert from 'node:assert/strict';
import { cartReducer, addItem, removeItem, setQty, clearCart } from '../src/cartReducer.js';
import { selectTotal, selectItemCount, selectSubtotal } from '../src/selectors.js';
import { formatINR } from '../src/format.js';
import { createStore, combineReducers } from '../src/store.js';

const PANEER_TIKKA = { id: 'd-101', name: 'Paneer Tikka', pricePaise: 24000 };
const DAL_MAKHANI = { id: 'd-102', name: 'Dal Makhani', pricePaise: 18000 };
const MASALA_DOSA = { id: 'd-201', name: 'Masala Dosa', pricePaise: 11000 };

function uiReducer(state = { drawerOpen: false }, action) {
  if (action.type === 'ui/toggleDrawer') return { ...state, drawerOpen: !state.drawerOpen };
  return state;
}

function makeStore() {
  return createStore(combineReducers({ cart: cartReducer, ui: uiReducer }));
}

test('adding the same dish again updates the bill total', () => {
  const store = makeStore();
  store.dispatch(addItem('r-punjab-grill', PANEER_TIKKA));
  assert.equal(formatINR(selectSubtotal(store.getState())), '₹240.00');
  store.dispatch(addItem('r-punjab-grill', PANEER_TIKKA));
  const state = store.getState();
  assert.equal(state.cart.items.length, 1);
  assert.equal(state.cart.items[0].qty, 2);
  assert.equal(selectItemCount(state), 2, 'header badge should show 2 items');
  assert.equal(formatINR(selectSubtotal(state)), '₹480.00', 'bill subtotal should follow the quantity');
});

test('adding the same dish again does not change the previous state snapshot', () => {
  const store = makeStore();
  store.dispatch(addItem('r-punjab-grill', PANEER_TIKKA));
  const before = store.getState();
  store.dispatch(addItem('r-punjab-grill', PANEER_TIKKA));
  const after = store.getState();
  assert.equal(before.cart.items[0].qty, 1, 'the snapshot taken before the second add must still say qty 1');
  assert.notEqual(after.cart.items, before.cart.items, 'a changed cart needs a new items array');
});

test('removing a dish drops it from the cart and the total', () => {
  const store = makeStore();
  store.dispatch(addItem('r-punjab-grill', PANEER_TIKKA));
  store.dispatch(addItem('r-punjab-grill', DAL_MAKHANI));
  store.dispatch(removeItem(PANEER_TIKKA.id));
  const state = store.getState();
  assert.deepEqual(state.cart.items.map((l) => l.name), ['Dal Makhani']);
  // ₹180 + ₹39 delivery + ₹5 packing
  assert.equal(selectTotal(state), 18000 + 3900 + 500);
});

test('adding from another restaurant starts a new cart', () => {
  const store = makeStore();
  store.dispatch(addItem('r-punjab-grill', PANEER_TIKKA));
  store.dispatch(addItem('r-dosa-plaza', MASALA_DOSA));
  const { cart } = store.getState();
  assert.equal(cart.restaurantId, 'r-dosa-plaza');
  assert.deepEqual(cart.items.map((l) => l.id), [MASALA_DOSA.id]);
});

test('setting quantity to 0 removes the line and clear empties the cart', () => {
  const store = makeStore();
  store.dispatch(addItem('r-punjab-grill', PANEER_TIKKA));
  store.dispatch(addItem('r-punjab-grill', DAL_MAKHANI));
  store.dispatch(setQty(DAL_MAKHANI.id, 0));
  assert.equal(store.getState().cart.items.length, 1);
  store.dispatch(clearCart());
  assert.equal(store.getState().cart.items.length, 0);
  assert.equal(store.getState().cart.restaurantId, null);
});
