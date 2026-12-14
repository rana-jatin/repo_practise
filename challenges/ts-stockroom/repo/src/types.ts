/** Shared domain types for the stockroom service. */

export type Sku = string;

/** Fulfilment centres we ship from. */
export type WarehouseId = 'BLR-1' | 'DEL-2' | 'MUM-3';

export const WAREHOUSES: readonly WarehouseId[] = ['BLR-1', 'DEL-2', 'MUM-3'];

export type ProductStatus = 'active' | 'discontinued';

export interface Product {
  sku: Sku;
  name: string;
  /** Selling price per unit, in paise (₹1 = 100 paise). */
  unitPricePaise: number;
  /** Landed cost per unit, in paise. Used for stock valuation. */
  unitCostPaise: number;
  /** GST rate in percent, e.g. 5 or 18. */
  gstRatePct: number;
  /** Reorder when available stock falls to this level or below. */
  reorderPoint: number;
  /** After a reorder we want this many units available. */
  reorderTarget: number;
  /** Supplier ships in cartons of this many units. */
  packSize: number;
  status: ProductStatus;
}

export interface StockLevel {
  sku: Sku;
  warehouse: WarehouseId;
  onHand: number;
}

export type ReservationState = 'held' | 'released' | 'expired' | 'committed';

export interface Reservation {
  id: string;
  orderId: string;
  sku: Sku;
  warehouse: WarehouseId;
  qty: number;
  createdAt: Date;
  expiresAt: Date;
  state: ReservationState;
}

export interface OrderLine {
  sku: Sku;
  qty: number;
  /** Promotional discount for this line, in percent (0-100). */
  discountPct?: number;
}

export interface PricedLine {
  sku: Sku;
  name: string;
  qty: number;
  grossPaise: number;
  discountPaise: number;
  netPaise: number;
  gstPaise: number;
}

export interface Invoice {
  lines: PricedLine[];
  subtotalPaise: number;
  gstPaise: number;
  totalPaise: number;
}

export function isWarehouseId(value: string): value is WarehouseId {
  return (WAREHOUSES as readonly string[]).includes(value);
}
