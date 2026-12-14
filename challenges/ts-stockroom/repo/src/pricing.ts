import type { Catalog } from './catalog.ts';
import { assertPaise } from './money.ts';
import { sum } from './util.ts';
import type { Invoice, OrderLine, PricedLine } from './types.ts';

/**
 * Price after a percentage discount, rounded to the nearest paisa
 * (half a paisa rounds up). Finance reconciles every line to the paisa.
 */
export function applyDiscount(grossPaise: number, pct: number): number {
  assertPaise(grossPaise, 'gross');
  if (!(pct >= 0 && pct <= 100)) throw new RangeError(`discount must be 0-100%, got ${pct}`);
  const factor = 1 - pct / 100;
  return Math.floor(grossPaise * factor);
}

/** GST on a net amount, rounded to the nearest paisa. */
export function gstOn(netPaise: number, ratePct: number): number {
  return Math.round((netPaise * ratePct) / 100);
}

export function priceLine(catalog: Catalog, line: OrderLine): PricedLine {
  if (!Number.isInteger(line.qty) || line.qty <= 0) {
    throw new RangeError(`qty for ${line.sku} must be a positive integer, got ${line.qty}`);
  }
  const product = catalog.get(line.sku);
  const grossPaise = product.unitPricePaise * line.qty;
  const netPaise = applyDiscount(grossPaise, line.discountPct ?? 0);
  return {
    sku: product.sku,
    name: product.name,
    qty: line.qty,
    grossPaise,
    discountPaise: grossPaise - netPaise,
    netPaise,
    gstPaise: gstOn(netPaise, product.gstRatePct),
  };
}

/** Prices are GST-exclusive; the invoice adds GST per line. */
export function priceOrder(catalog: Catalog, lines: readonly OrderLine[]): Invoice {
  if (lines.length === 0) throw new RangeError('order has no lines');
  const priced = lines.map((line) => priceLine(catalog, line));
  const subtotalPaise = sum(priced.map((l) => l.netPaise));
  const gstPaise = sum(priced.map((l) => l.gstPaise));
  return { lines: priced, subtotalPaise, gstPaise, totalPaise: subtotalPaise + gstPaise };
}
