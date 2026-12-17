import type { CatalogProductQuery, CatalogSort } from '@petshop/contracts';
import { catalogSortOptions } from './catalog-filters';

export type CatalogSearchParams = Record<string, string | string[] | undefined>;

const legacyPets = new Map([
  ['dog', 'dogs'],
  ['cat', 'cats'],
  ['bird', 'birds'],
  ['rabbit', 'rabbits'],
]);

function localizedNumber(value: string) {
  return value
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (digit) =>
      String(digit.charCodeAt(0) & 0x0f),
    )
    .replaceAll('\u066b', '.');
}

export function readCatalogFilters(
  params: CatalogSearchParams,
): CatalogProductQuery {
  const read = (key: string) => {
    const value = params[key];
    return typeof value === 'string' ? value.trim() || undefined : undefined;
  };
  const page = catalogPageNumber(read('page'));
  const sort = read('sort');
  const availability = read('availability');
  const minRating = read('minRating');
  const minPrice = read('minPrice');
  const maxPrice = read('maxPrice');
  return {
    q: read('q'),
    category: read('category') ?? legacyPets.get(read('pet') ?? ''),
    availability:
      availability === 'in-stock' || availability === 'out-of-stock'
        ? availability
        : undefined,
    minPrice: minPrice && localizedNumber(minPrice),
    maxPrice: maxPrice && localizedNumber(maxPrice),
    minRating: minRating ? Number(localizedNumber(minRating)) : undefined,
    featured: read('featured') === '1' ? true : undefined,
    sort: Object.hasOwn(catalogSortOptions, sort ?? '')
      ? (sort as CatalogSort)
      : undefined,
    page: page > 1 ? page : undefined,
  };
}

export function catalogPageNumber(value: string | string[] | undefined) {
  const page = typeof value === 'string' ? Number(localizedNumber(value)) : 1;
  return Number.isSafeInteger(page) && page > 1 ? page : 1;
}

export function hasCatalogFilters(query: CatalogProductQuery) {
  return (
    query.q !== undefined ||
    query.availability !== undefined ||
    query.minPrice !== undefined ||
    query.maxPrice !== undefined ||
    query.minRating !== undefined ||
    query.featured === true ||
    (query.sort !== undefined && query.sort !== 'newest')
  );
}
