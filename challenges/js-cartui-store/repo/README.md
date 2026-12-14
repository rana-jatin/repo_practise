# cartui

The framework-free logic layer behind the TiffinTap ordering web app: state store,
cart, selectors, search-box timing, event bus, formatters and the filter URL builder.
Plain ES modules with no DOM access, so everything runs under `node --test`.
The React/DOM views (not in this repo) only call these functions.

## Setup

Needs Node.js 18 or newer. No `npm install` needed.

```bash
npm test          # same as: node --test
```

## Layout

| File | What it does |
|---|---|
| `src/store.js` | `createStore(reducer, initialState)` - Redux-style store with `subscribe` |
| `src/cartReducer.js` | cart actions: add, remove, set quantity, coupon, clear |
| `src/selectors.js` | `createSelector` memoisation + cart selectors (subtotal, fees, total) |
| `src/debounce.js` | `debounce` and `throttle` used by the search box and scroll handlers |
| `src/searchBox.js` | search-box controller: debounced dish search with stale-result guard |
| `src/emitter.js` | small pub-sub `Emitter` (`on`, `once`, `off`, `emit`) used as the app event bus |
| `src/format.js` | `formatINR`, `formatRelative` (takes an injected `now`) |
| `src/query.js` | `buildQuery` / `parseQuery` for the restaurant filter URL |

Money is kept in **paise** (integers) everywhere; only `formatINR` converts to rupees.
