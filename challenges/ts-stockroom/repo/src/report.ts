import type { Catalog } from './catalog.ts';
import type { Inventory } from './inventory.ts';
import { formatRupees } from './money.ts';
import { groupBy, sortBy, sum } from './util.ts';
import type { Sku, WarehouseId } from './types.ts';

export interface ValuationRow {
  sku: Sku;
  name: string;
  units: number;
  unitCostPaise: number;
  valuePaise: number;
  value: string;
}

export interface ValuationReport {
  warehouse: WarehouseId | 'ALL';
  rows: ValuationRow[];
  totalValuePaise: number;
  totalValue: string;
  /** SKUs that have stock but no catalog entry (cannot be valued). */
  unpriced: Sku[];
}

/**
 * Stock valuation at landed cost, highest value first (ties by SKU).
 * Finance uses the top of this list to plan cycle counts.
 */
export function stockValuation(catalog: Catalog, inventory: Inventory, warehouse?: WarehouseId): ValuationReport {
  const levels = inventory.levelsFor(warehouse);
  const bySku = groupBy(levels, (l) => l.sku);
  const rows: ValuationRow[] = [];
  const unpriced: Sku[] = [];

  for (const [sku, skuLevels] of bySku) {
    const units = sum(skuLevels.map((l) => l.onHand));
    if (units === 0) continue;
    const product = catalog.find(sku);
    if (!product) {
      unpriced.push(sku);
      continue;
    }
    const valuePaise = units * product.unitCostPaise;
    rows.push({
      sku,
      name: product.name,
      units,
      unitCostPaise: product.unitCostPaise,
      valuePaise,
      value: formatRupees(valuePaise),
    });
  }

  const ordered = sortBy(sortBy(rows, (r) => r.sku), (r) => r.valuePaise, 'desc');
  const totalValuePaise = sum(ordered.map((r) => r.valuePaise));
  return {
    warehouse: warehouse ?? 'ALL',
    rows: ordered,
    totalValuePaise,
    totalValue: formatRupees(totalValuePaise),
    unpriced: unpriced.sort(),
  };
}

/** The `n` most valuable SKUs. */
export function topByValue(catalog: Catalog, inventory: Inventory, n: number, warehouse?: WarehouseId): Sku[] {
  return stockValuation(catalog, inventory, warehouse).rows.slice(0, n).map((r) => r.sku);
}
