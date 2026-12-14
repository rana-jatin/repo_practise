/**
 * Memoised selectors. A selector built with createSelector recomputes only when
 * one of its input selectors returns a different value (compared with ===).
 */
export function createSelector(inputSelectors, combiner) {
  let lastInputs = null;
  let lastResult;
  let recomputations = 0;

  function selector(state) {
    const inputs = inputSelectors.map((select) => select(state));
    if (lastInputs && inputs.every((value, i) => value === lastInputs[i])) {
      return lastResult;
    }
    lastInputs = inputs;
    recomputations += 1;
    lastResult = combiner(...inputs);
    return lastResult;
  }
  selector.recomputations = () => recomputations;
  selector.resetRecomputations = () => { recomputations = 0; };
  return selector;
}

export const FREE_DELIVERY_ABOVE_PAISE = 49900; // ₹499
export const DELIVERY_FEE_PAISE = 3900; // ₹39
export const PACKING_FEE_PER_ITEM_PAISE = 500; // ₹5

const selectCart = (state) => state.cart;
export const selectItems = (state) => state.cart.items;
const selectCoupon = (state) => state.cart.coupon;

export const selectItemCount = createSelector(
  [selectItems],
  (items) => items.reduce((n, line) => n + line.qty, 0),
);

export const selectSubtotal = createSelector(
  [selectItems],
  (items) => items.reduce((sum, line) => sum + line.pricePaise * line.qty, 0),
);

export const selectDiscount = createSelector(
  [selectSubtotal, selectCoupon],
  (subtotal, coupon) => {
    if (!coupon) return 0;
    const off = Math.round((subtotal * coupon.percentOff) / 100);
    return coupon.maxOffPaise ? Math.min(off, coupon.maxOffPaise) : off;
  },
);

export const selectDeliveryFee = createSelector(
  [selectSubtotal],
  (subtotal) => (subtotal === 0 || subtotal >= FREE_DELIVERY_ABOVE_PAISE ? 0 : DELIVERY_FEE_PAISE),
);

export const selectPackingFee = createSelector(
  [selectItemCount],
  (count) => count * PACKING_FEE_PER_ITEM_PAISE,
);

export const selectTotal = createSelector(
  [selectSubtotal, selectDiscount, selectDeliveryFee, selectPackingFee],
  (subtotal, discount, delivery, packing) => subtotal - discount + delivery + packing,
);

/** Everything the bill summary card needs, in one object. */
export const selectBill = createSelector(
  [selectSubtotal, selectDiscount, selectDeliveryFee, selectPackingFee, selectTotal],
  (subtotal, discount, delivery, packing, total) => ({ subtotal, discount, delivery, packing, total }),
);

export const selectIsEmpty = (state) => selectCart(state).items.length === 0;
