import type { Catalog } from './catalog.ts';
import type { ReservationBook } from './reservations.ts';
import { sortBy } from './util.ts';
import type { Sku, WarehouseId } from './types.ts';

export interface ReorderSuggestion {
  sku: Sku;
  warehouse: WarehouseId;
  available: number;
  reorderPoint: number;
  /** Units to order, always a whole number of cartons. */
  orderQty: number;
  cartons: number;
}

/** Round `units` up to a whole number of cartons. */
export function roundUpToPack(units: number, packSize: number): number {
  if (units <= 0) return 0;
  return Math.ceil(units / packSize) * packSize;
}

/**
 * Purchase suggestions for one warehouse: every active SKU whose available
 * stock is at or below its reorder point, topped up to the reorder target.
 * Sorted by SKU so the buying team can diff it against yesterday's sheet.
 */
export function reorderSuggestions(catalog: Catalog, book: ReservationBook, warehouse: WarehouseId): ReorderSuggestion[] {
  const out: ReorderSuggestion[] = [];
  for (const product of catalog.active()) {
    const available = book.available(product.sku, warehouse);
    if (available > product.reorderPoint) continue;
    const orderQty = roundUpToPack(product.reorderTarget - available, product.packSize);
    if (orderQty === 0) continue;
    out.push({
      sku: product.sku,
      warehouse,
      available,
      reorderPoint: product.reorderPoint,
      orderQty,
      cartons: orderQty / product.packSize,
    });
  }
  return sortBy(out, (s) => s.sku);
}
