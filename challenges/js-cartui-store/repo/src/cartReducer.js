/**
 * Cart slice. All prices are integers in paise (₹1 = 100 paise).
 *
 * state = {
 *   restaurantId: string | null,
 *   items: [{ id, name, pricePaise, qty }],
 *   coupon: null | { code, percentOff, maxOffPaise }
 * }
 */
export const ADD_ITEM = 'cart/add';
export const REMOVE_ITEM = 'cart/remove';
export const SET_QTY = 'cart/setQty';
export const APPLY_COUPON = 'cart/applyCoupon';
export const CLEAR = 'cart/clear';

export const MAX_QTY_PER_ITEM = 20;

export const initialCart = Object.freeze({
  restaurantId: null,
  items: [],
  coupon: null,
});

export const addItem = (restaurantId, item, qty = 1) => ({ type: ADD_ITEM, restaurantId, item, qty });
export const removeItem = (id) => ({ type: REMOVE_ITEM, id });
export const setQty = (id, qty) => ({ type: SET_QTY, id, qty });
export const applyCoupon = (coupon) => ({ type: APPLY_COUPON, coupon });
export const clearCart = () => ({ type: CLEAR });

function clampQty(qty) {
  return Math.max(0, Math.min(MAX_QTY_PER_ITEM, Math.floor(qty)));
}

export function cartReducer(state = initialCart, action) {
  switch (action.type) {
    case ADD_ITEM: {
      const { restaurantId, item } = action;
      const qty = clampQty(action.qty ?? 1);
      if (qty === 0) return state;
      // A cart holds dishes from one restaurant only; adding from another starts over.
      const base = state.restaurantId && state.restaurantId !== restaurantId
        ? { ...initialCart, items: [] }
        : state;
      const existing = base.items.find((line) => line.id === item.id);
      if (existing) {
        existing.qty = clampQty(existing.qty + qty);
        return { ...base, restaurantId };
      }
      const line = { id: item.id, name: item.name, pricePaise: item.pricePaise, qty };
      return { ...base, restaurantId, items: [...base.items, line] };
    }
    case REMOVE_ITEM: {
      if (!state.items.some((line) => line.id === action.id)) return state;
      const items = state.items.filter((line) => line.id !== action.id);
      return items.length ? { ...state, items } : { ...initialCart, items: [] };
    }
    case SET_QTY: {
      const qty = clampQty(action.qty);
      if (qty === 0) return cartReducer(state, removeItem(action.id));
      const line = state.items.find((l) => l.id === action.id);
      if (!line || line.qty === qty) return state;
      return {
        ...state,
        items: state.items.map((l) => (l.id === action.id ? { ...l, qty } : l)),
      };
    }
    case APPLY_COUPON:
      return { ...state, coupon: action.coupon ? { ...action.coupon } : null };
    case CLEAR:
      return state.items.length || state.coupon ? { ...initialCart, items: [] } : state;
    default:
      return state;
  }
}
