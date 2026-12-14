import { UnknownSkuError } from './errors.ts';
import type { Product, Sku } from './types.ts';

function validate(p: Product): void {
  if (!/^[A-Z0-9-]+$/.test(p.sku)) throw new RangeError(`bad SKU code: ${p.sku}`);
  for (const field of ['unitPricePaise', 'unitCostPaise', 'reorderPoint', 'reorderTarget'] as const) {
    if (!Number.isInteger(p[field]) || p[field] < 0) {
      throw new RangeError(`${p.sku}: ${field} must be a non-negative integer`);
    }
  }
  if (!Number.isInteger(p.packSize) || p.packSize < 1) {
    throw new RangeError(`${p.sku}: packSize must be at least 1`);
  }
  if (p.reorderTarget < p.reorderPoint) {
    throw new RangeError(`${p.sku}: reorderTarget is below reorderPoint`);
  }
}

/** Product master data, keyed by SKU. */
export class Catalog {
  private readonly bySku = new Map<Sku, Product>();

  constructor(products: readonly Product[] = []) {
    for (const p of products) this.add(p);
  }

  add(product: Product): void {
    validate(product);
    if (this.bySku.has(product.sku)) throw new RangeError(`duplicate SKU: ${product.sku}`);
    this.bySku.set(product.sku, { ...product });
  }

  has(sku: Sku): boolean {
    return this.bySku.has(sku);
  }

  /** Look up a product, or undefined if the SKU is not in the catalog. */
  find(sku: Sku): Product | undefined {
    return this.bySku.get(sku);
  }

  /** Look up a product that must exist. Throws UnknownSkuError otherwise. */
  get(sku: Sku): Product {
    return this.bySku.get(sku) as Product;
  }

  list(): Product[] {
    return [...this.bySku.values()];
  }

  active(): Product[] {
    return this.list().filter((p) => p.status === 'active');
  }
}
