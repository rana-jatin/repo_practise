import test from 'node:test';
import assert from 'node:assert/strict';
import { cartReducer, addItem, applyCoupon, setQty } from '../src/cartReducer.js';
import { selectBill, selectSubtotal } from '../src/selectors.js';
import { createStore, combineReducers } from '../src/store.js';

const PANEER_TIKKA = { id: 'd-101', name: 'Paneer Tikka', pricePaise: 24000 };
const DAL_MAKHANI = { id: 'd-102', name: 'Dal Makhani', pricePaise: 18000 };
const GARLIC_NAAN = { id: 'd-103', name: 'Garlic Naan', pricePaise: 6000 };

function uiReducer(state = { drawerOpen: false }, action) {
  if (action.type === 'ui/toggleDrawer') return { ...state, drawerOpen: !state.drawerOpen };
  return state;
}

function makeStore() {
  return createStore(combineReducers({ cart: cartReducer, ui: uiReducer }));
}

test('bill applies coupon cap and free delivery above 499', () => {
  const store = makeStore();
  store.dispatch(addItem('r-punjab-grill', PANEER_TIKKA));
  store.dispatch(addItem('r-punjab-grill', DAL_MAKHANI));
  store.dispatch(setQty(DAL_MAKHANI.id, 2));
  store.dispatch(applyCoupon({ code: 'TIFFIN20', percentOff: 20, maxOffPaise: 10000 }));
  // subtotal 240 + 2*180 = 600, 20% = 120 capped at 100, free delivery, 3 items packing
  assert.deepEqual(selectBill(store.getState()), {
    subtotal: 60000, discount: 10000, delivery: 0, packing: 1500, total: 51500,
  });
});

test('selectors do not recompute when an unrelated slice changes', () => {
  const store = makeStore();
  store.dispatch(addItem('r-punjab-grill', GARLIC_NAAN));
  selectSubtotal(store.getState());
  const before = selectSubtotal.recomputations();
  store.dispatch({ type: 'ui/toggleDrawer' });
  store.dispatch({ type: 'ui/toggleDrawer' });
  selectSubtotal(store.getState());
  assert.equal(selectSubtotal.recomputations(), before);
});
