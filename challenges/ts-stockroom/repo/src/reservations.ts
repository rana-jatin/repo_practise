import type { Catalog } from './catalog.ts';
import { DiscontinuedSkuError, InsufficientStockError } from './errors.ts';
import type { Inventory } from './inventory.ts';
import { addMinutes, hasExpired } from './time.ts';
import type { Reservation, Sku, WarehouseId } from './types.ts';

export interface ReservationOptions {
  /** How long a checkout may hold stock before it is released. */
  holdMinutes?: number;
}

export interface ReserveRequest {
  orderId: string;
  sku: Sku;
  warehouse: WarehouseId;
  qty: number;
}

const DEFAULT_HOLD_MINUTES = 30;

/**
 * Soft holds placed on stock while a customer pays.
 * available = on hand - units held by active reservations.
 */
export class ReservationBook {
  private readonly holds: Reservation[] = [];
  private readonly holdMinutes: number;
  private seq = 0;
  private readonly inventory: Inventory;
  private readonly catalog: Catalog;

  constructor(inventory: Inventory, catalog: Catalog, options: ReservationOptions = {}) {
    this.inventory = inventory;
    this.catalog = catalog;
    this.holdMinutes = options.holdMinutes ?? DEFAULT_HOLD_MINUTES;
  }

  reserved(sku: Sku, warehouse: WarehouseId): number {
    let total = 0;
    for (const r of this.holds) {
      if (r.state === 'held' && r.sku === sku && r.warehouse === warehouse) total += r.qty;
    }
    return total;
  }

  available(sku: Sku, warehouse: WarehouseId): number {
    return this.inventory.onHand(sku, warehouse) - this.reserved(sku, warehouse);
  }

  reserve(request: ReserveRequest, now: Date): Reservation {
    const { orderId, sku, warehouse, qty } = request;
    if (!Number.isInteger(qty) || qty <= 0) throw new RangeError(`qty must be a positive integer, got ${qty}`);
    const product = this.catalog.get(sku);
    if (product.status === 'discontinued') throw new DiscontinuedSkuError(sku);

    this.expire(now);
    const free = this.available(sku, warehouse);
    if (qty > free) throw new InsufficientStockError(sku, warehouse, qty, free);

    const reservation: Reservation = {
      id: `RSV-${String(++this.seq).padStart(5, '0')}`,
      orderId,
      sku,
      warehouse,
      qty,
      createdAt: new Date(now.getTime()),
      expiresAt: addMinutes(now, this.holdMinutes),
      state: 'held',
    };
    this.holds.push(reservation);
    return { ...reservation };
  }

  /** Reserve every line of an order, all or nothing. */
  reserveOrder(orderId: string, warehouse: WarehouseId, lines: readonly { sku: Sku; qty: number }[], now: Date): Reservation[] {
    const made: Reservation[] = [];
    try {
      for (const line of lines) {
        made.push(this.reserve({ orderId, sku: line.sku, warehouse, qty: line.qty }, now));
      }
    } catch (err) {
      for (const r of made) this.release(r.id);
      throw err;
    }
    return made;
  }

  /** Customer abandoned checkout: free the stock. */
  release(reservationId: string): boolean {
    const r = this.holds.find((h) => h.id === reservationId);
    if (!r || r.state !== 'held') return false;
    r.state = 'released';
    return true;
  }

  /** Payment captured: pick the units from the shelf and close the hold. */
  commit(reservationId: string, now: Date): void {
    const r = this.holds.find((h) => h.id === reservationId);
    if (!r) throw new RangeError(`no reservation ${reservationId}`);
    if (r.state === 'held' && hasExpired(r.expiresAt, now)) r.state = 'expired';
    if (r.state !== 'held') throw new RangeError(`reservation ${reservationId} is ${r.state}`);
    this.inventory.adjust(r.sku, r.warehouse, -r.qty, `order ${r.orderId}`);
    r.state = 'committed';
  }

  /** Mark holds whose time is up as expired. Returns how many expired. */
  expire(now: Date): number {
    let count = 0;
    for (const r of this.holds) {
      if (r.state === 'held' && hasExpired(r.expiresAt, now)) {
        r.state = 'expired';
        count++;
      }
    }
    return count;
  }

  get(reservationId: string): Reservation | undefined {
    const r = this.holds.find((h) => h.id === reservationId);
    return r ? { ...r } : undefined;
  }

  active(): Reservation[] {
    return this.holds.filter((r) => r.state === 'held').map((r) => ({ ...r }));
  }
}
