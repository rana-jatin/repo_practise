# stockroom

Inventory service for the Kesar Leaf Teas warehouses (BLR-1, DEL-2, MUM-3).
It tracks on-hand stock per SKU and warehouse, holds stock for orders while
customers pay, prices orders with GST, suggests purchase orders and values the
stock for finance. Written in TypeScript, no runtime dependencies.

## Setup

Needs Node.js 22.18 or newer. Node runs the `.ts` files directly (type
stripping), so there is nothing to install or build.

```bash
node --test          # runs test/*.test.ts  (same as: npm test)
```

Optional, for editor-grade type checking: `npm install` then `npx tsc --noEmit`.
The tests do not need it.

## Layout

| File | What it does |
|---|---|
| `src/types.ts` | domain types: `Product`, `StockLevel`, `Reservation`, `WarehouseId`, ... |
| `src/catalog.ts` | product master data, lookups by SKU |
| `src/inventory.ts` | on-hand stock per SKU and warehouse, adjustment journal |
| `src/reservations.ts` | `ReservationBook`: time-limited holds for checkouts, `available()` |
| `src/pricing.ts` | line discounts and GST, invoice totals in integer paise |
| `src/reorder.ts` | purchase suggestions rounded to supplier cartons |
| `src/report.ts` | stock valuation report, highest value first |
| `src/csv-import.ts` | applies the handheld scanners' cycle-count CSV |
| `src/money.ts`, `src/time.ts`, `src/util.ts` | helpers (rupee formatting, dates, sorting) |

## Conventions

- Money is always integer paise. A discounted line is rounded to the nearest
  paisa (half a paisa rounds up); GST is added per line.
- Times are passed in as `Date` arguments (`now`), never read from the clock.
- The project uses only erasable TypeScript syntax (no `enum`, `namespace` or
  constructor parameter properties) so Node can run it without a compiler.
  Local imports keep their `.ts` extension.
