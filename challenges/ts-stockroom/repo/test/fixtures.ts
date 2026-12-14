import { Catalog } from '../src/catalog.ts';
import { Inventory } from '../src/inventory.ts';
import type { Product, WarehouseId } from '../src/types.ts';

export const PRODUCTS: Product[] = [
  { sku: 'KL-ASSAM-250', name: 'Assam CTC 250 g', unitPricePaise: 24900, unitCostPaise: 11000, gstRatePct: 5, reorderPoint: 40, reorderTarget: 120, packSize: 24, status: 'active' },
  { sku: 'KL-MASALA-250', name: 'Masala Chai 250 g', unitPricePaise: 29900, unitCostPaise: 13500, gstRatePct: 5, reorderPoint: 30, reorderTarget: 90, packSize: 12, status: 'active' },
  { sku: 'KL-DARJ-100', name: 'Darjeeling First Flush 100 g', unitPricePaise: 64900, unitCostPaise: 31000, gstRatePct: 5, reorderPoint: 10, reorderTarget: 36, packSize: 6, status: 'active' },
  { sku: 'KL-GREEN-TB25', name: 'Green Tea 25 bags', unitPricePaise: 19900, unitCostPaise: 7200, gstRatePct: 5, reorderPoint: 20, reorderTarget: 60, packSize: 20, status: 'active' },
  { sku: 'KL-MUG-STEEL', name: 'Steel Tumbler Set', unitPricePaise: 39900, unitCostPaise: 18000, gstRatePct: 18, reorderPoint: 5, reorderTarget: 20, packSize: 10, status: 'active' },
  { sku: 'KL-GIFT-DIWALI', name: 'Diwali Gift Box 2025', unitPricePaise: 149900, unitCostPaise: 70000, gstRatePct: 12, reorderPoint: 0, reorderTarget: 0, packSize: 1, status: 'discontinued' },
];

export function makeCatalog(): Catalog {
  return new Catalog(PRODUCTS);
}

export function makeInventory(levels: [string, WarehouseId, number][]): Inventory {
  const inv = new Inventory();
  for (const [sku, wh, units] of levels) inv.setOnHand(sku, wh, units, 'opening');
  return inv;
}

/** A fresh Date at HH:MM UTC on 14 Dec 2026. */
export function at(hhmm: string): Date {
  return new Date(`2026-12-14T${hhmm}:00.000Z`);
}
