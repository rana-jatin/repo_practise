export type SortKey = number | string;
export type SortDirection = 'asc' | 'desc';

function compareKeys(a: SortKey, b: SortKey): number {
  const sa = String(a);
  const sb = String(b);
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

/**
 * Return a sorted copy of `items` ordered by `key(item)`.
 * The sort is stable: items with equal keys keep their relative order.
 */
export function sortBy<T>(items: readonly T[], key: (item: T) => SortKey, direction: SortDirection = 'asc'): T[] {
  const sign = direction === 'desc' ? -1 : 1;
  return items.slice().sort((x, y) => sign * compareKeys(key(x), key(y)));
}

export function sum(values: readonly number[]): number {
  let total = 0;
  for (const v of values) total += v;
  return total;
}

export function groupBy<T, K extends string>(items: readonly T[], key: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const bucket = groups.get(k);
    if (bucket) bucket.push(item);
    else groups.set(k, [item]);
  }
  return groups;
}
