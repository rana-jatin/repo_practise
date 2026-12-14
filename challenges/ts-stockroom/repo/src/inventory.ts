import type { Sku, StockLevel, WarehouseId } from './types.ts';

type LevelKey = `${Sku}@${WarehouseId}`;

function levelKey(sku: Sku, warehouse: WarehouseId): LevelKey {
  return `${sku}@${warehouse}`;
}

export interface Adjustment {
  sku: Sku;
  warehouse: WarehouseId;
  delta: number;
  reason: string;
}

/** On-hand stock per SKU per warehouse. Reservations live in ReservationBook. */
export class Inventory {
  private readonly levels = new Map<LevelKey, StockLevel>();
  private readonly journal: Adjustment[] = [];

  onHand(sku: Sku, warehouse: WarehouseId): number {
    return this.levels.get(levelKey(sku, warehouse))?.onHand ?? 0;
  }

  setOnHand(sku: Sku, warehouse: WarehouseId, units: number, reason = 'set'): void {
    if (!Number.isInteger(units) || units < 0) {
      throw new RangeError(`on-hand for ${sku}@${warehouse} must be a non-negative integer, got ${units}`);
    }
    const before = this.onHand(sku, warehouse);
    this.levels.set(levelKey(sku, warehouse), { sku, warehouse, onHand: units });
    this.journal.push({ sku, warehouse, delta: units - before, reason });
  }

  /** Receive (+) or pick (-) units. Stock can never go below zero. */
  adjust(sku: Sku, warehouse: WarehouseId, delta: number, reason: string): number {
    if (!Number.isInteger(delta)) throw new RangeError(`delta must be an integer, got ${delta}`);
    const next = this.onHand(sku, warehouse) + delta;
    if (next < 0) {
      throw new RangeError(`cannot take ${-delta} of ${sku} at ${warehouse}: only ${this.onHand(sku, warehouse)} on hand`);
    }
    this.levels.set(levelKey(sku, warehouse), { sku, warehouse, onHand: next });
    this.journal.push({ sku, warehouse, delta, reason });
    return next;
  }

  /** Total on-hand across all warehouses. */
  totalOnHand(sku: Sku): number {
    let total = 0;
    for (const level of this.levels.values()) {
      if (level.sku === sku) total += level.onHand;
    }
    return total;
  }

  levelsFor(warehouse?: WarehouseId): StockLevel[] {
    const out: StockLevel[] = [];
    for (const level of this.levels.values()) {
      if (warehouse === undefined || level.warehouse === warehouse) out.push({ ...level });
    }
    return out;
  }

  history(): readonly Adjustment[] {
    return this.journal;
  }
}
