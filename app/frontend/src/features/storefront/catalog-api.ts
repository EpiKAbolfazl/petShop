import type {
  CatalogCategory,
  CatalogCategoryDetails,
  CatalogProduct,
  CatalogProductComment,
  CatalogProductDetails,
  CatalogProductQuery,
} from '@petshop/contracts';
import { cache } from 'react';
import { categoryPath, productPath } from './catalog-paths';
import { ApiError, apiRequest } from '../../lib/api/client';

export function toCatalogSearchParams(query: CatalogProductQuery) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) {
      params.set(
        key,
        typeof value === 'boolean' ? (value ? '1' : '0') : String(value),
      );
    }
  }
  return params;
}

export async function listCatalogProducts(query: CatalogProductQuery = {}) {
  const params = toCatalogSearchParams(query);
  return apiRequest<CatalogProduct[]>(`/products?${params}`, {
    cache: 'no-store',
  });
}

export async function listCatalogCategories() {
  const categories: CatalogCategory[] = [];
  let page = 1;
  let totalPages: number;

  do {
    const { data, meta, requestId } = await apiRequest<CatalogCategory[]>(
      `/categories?page=${page}&pageSize=100`,
      { cache: 'no-store' },
    );
    if (!meta) {
      throw new ApiError(null, {
        code: 'INVALID_API_RESPONSE',
        message: 'The catalog API returned no pagination metadata.',
        requestId,
      });
    }
    categories.push(...data);
    totalPages = meta.totalPages;
    page++;
  } while (page <= totalPages);

  return categories;
}

async function findResource<T>(path: `/${string}`) {
  try {
    return (await apiRequest<T>(path, { cache: 'no-store' })).data;
  } catch (error) {
    if (
      error instanceof ApiError &&
      (error.status === 404 || error.status === 400)
    )
      return null;
    throw error;
  }
}

export const getCatalogProduct = cache((slug: string) =>
  findResource<CatalogProductDetails>(productPath(slug)),
);

export const getCatalogCategory = cache((slug: string) =>
  findResource<CatalogCategoryDetails>(categoryPath(slug)),
);

export async function listCategoryProducts(
  slug: string,
  query: Omit<CatalogProductQuery, 'category'>,
) {
  return apiRequest<CatalogProduct[]>(
    `${categoryPath(slug)}/products?${toCatalogSearchParams(query)}`,
    { cache: 'no-store' },
  );
}

export async function listRelatedProducts(slug: string) {
  return apiRequest<CatalogProduct[]>(
    `${productPath(slug)}/related?pageSize=4`,
    { cache: 'no-store' },
  );
}

export async function listProductComments(slug: string, page: number) {
  return apiRequest<CatalogProductComment[]>(
    `${productPath(slug)}/comments?page=${page}&pageSize=8`,
    { cache: 'no-store' },
  );
}
