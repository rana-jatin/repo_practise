import type { Inventory } from './inventory.ts';
import { isWarehouseId } from './types.ts';
import type { Sku, WarehouseId } from './types.ts';

export interface ImportError {
  line: number;
  message: string;
}

export interface ImportSummary {
  updated: number;
  /** Rows with an empty count: that location was not counted this cycle. */
  skipped: number;
  /** "SKU@WAREHOUSE" for every location that was counted as zero. */
  zeroed: string[];
  errors: ImportError[];
}

const EXPECTED_HEADER = ['sku', 'warehouse', 'counted'];

/** Parse a count cell. Empty means "not counted"; anything else must be a whole number >= 0. */
export function parseCount(cell: string): number | undefined {
  const text = cell.trim();
  if (!/^\d*$/.test(text)) throw new RangeError(`count must be a whole number, got ${JSON.stringify(cell)}`);
  return Number(text) || undefined;
}

function splitRow(line: string): string[] {
  return line.split(',').map((c) => c.trim());
}

/**
 * Apply a cycle-count CSV exported by the handheld scanners:
 *
 *   sku,warehouse,counted
 *   KL-ASSAM-250,BLR-1,118
 *   KL-MASALA-250,DEL-2,
 *
 * A counted value replaces on-hand stock. An empty value leaves it alone.
 * Bad rows are reported and skipped; good rows are still applied.
 */
export function importCounts(csv: string, inventory: Inventory): ImportSummary {
  const summary: ImportSummary = { updated: 0, skipped: 0, zeroed: [], errors: [] };
  const lines = csv.replace(/^﻿/, '').split(/\r?\n/);
  const header = splitRow(lines[0] ?? '').map((h) => h.toLowerCase());
  if (EXPECTED_HEADER.some((h, i) => header[i] !== h)) {
    throw new RangeError(`unexpected header: ${lines[0]}`);
  }

  for (let i = 1; i < lines.length; i++) {
    const raw = lines[i];
    if (raw.trim() === '') continue;
    const lineNo = i + 1;
    const [sku, warehouseCell, countCell = ''] = splitRow(raw);
    if (!sku) {
      summary.errors.push({ line: lineNo, message: 'missing sku' });
      continue;
    }
    if (!isWarehouseId(warehouseCell)) {
      summary.errors.push({ line: lineNo, message: `unknown warehouse ${JSON.stringify(warehouseCell)}` });
      continue;
    }
    const warehouse: WarehouseId = warehouseCell;

    let counted: number | undefined;
    try {
      counted = parseCount(countCell);
    } catch (err) {
      summary.errors.push({ line: lineNo, message: (err as Error).message });
      continue;
    }
    if (counted === undefined) {
      summary.skipped++;
      continue;
    }

    applyCount(inventory, sku, warehouse, counted, summary);
  }
  return summary;
}

function applyCount(inventory: Inventory, sku: Sku, warehouse: WarehouseId, counted: number, summary: ImportSummary): void {
  inventory.setOnHand(sku, warehouse, counted, 'cycle count');
  summary.updated++;
  if (counted === 0) summary.zeroed.push(`${sku}@${warehouse}`);
}
