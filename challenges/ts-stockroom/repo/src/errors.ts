import type { Sku, WarehouseId } from './types.ts';

export class UnknownSkuError extends Error {
  readonly sku: Sku;

  constructor(sku: Sku) {
    super(`Unknown SKU: ${sku}`);
    this.name = 'UnknownSkuError';
    this.sku = sku;
  }
}

export class InsufficientStockError extends Error {
  readonly sku: Sku;
  readonly warehouse: WarehouseId;
  readonly requested: number;
  readonly available: number;

  constructor(sku: Sku, warehouse: WarehouseId, requested: number, available: number) {
    super(`Not enough ${sku} at ${warehouse}: requested ${requested}, available ${available}`);
    this.name = 'InsufficientStockError';
    this.sku = sku;
    this.warehouse = warehouse;
    this.requested = requested;
    this.available = available;
  }
}

export class DiscontinuedSkuError extends Error {
  readonly sku: Sku;

  constructor(sku: Sku) {
    super(`SKU is discontinued: ${sku}`);
    this.name = 'DiscontinuedSkuError';
    this.sku = sku;
  }
}
