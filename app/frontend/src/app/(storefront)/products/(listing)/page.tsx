import {
  catalogCopy,
  categoryCopy,
  homeCopy,
  storefrontCopy,
} from '../../../../content/fa';
import {
  getCatalogCategory,
  listCatalogCategories,
  listCatalogProducts,
} from '../../../../features/storefront/catalog-api';
import { CatalogListing } from '../../../../features/storefront/catalog-listing';
import { categoryPath } from '../../../../features/storefront/catalog-paths';
import {
  type CatalogSearchParams,
  hasCatalogFilters,
  readCatalogFilters,
} from '../../../../features/storefront/catalog-search';
import {
  catalogMetadata,
  paginatedPath,
} from '../../../../features/storefront/catalog-seo';
import { ApiError } from '../../../../lib/api/client';

type Props = { searchParams: Promise<CatalogSearchParams> };

export async function generateMetadata({ searchParams }: Props) {
  const params = await searchParams;
  const filters = readCatalogFilters(params);
  const category = filters.category
    ? await getCatalogCategory(filters.category)
    : null;
  const path = category ? categoryPath(category.slug) : '/products';
  const isFiltered = params.offer === '1' || hasCatalogFilters(filters);
  return catalogMetadata({
    title: category?.name ?? storefrontCopy.products,
    description: category
      ? category.description?.trim() || categoryCopy.description(category.name)
      : storefrontCopy.description,
    canonical: paginatedPath(
      path,
      isFiltered || (filters.category && !category) ? undefined : filters.page,
    ),
    isIndexable: !(isFiltered || (filters.category && !category)),
  });
}

export default async function ProductsPage({ searchParams }: Props) {
  const params = await searchParams;
  const filters = readCatalogFilters(params);
  const isOffersPage = params.offer === '1';
  const [categories, result] = await Promise.all([
    listCatalogCategories(),
    isOffersPage
      ? null
      : listCatalogProducts(filters).catch((error: unknown) => {
          if (error instanceof ApiError && error.status === 400) return null;
          throw error;
        }),
  ]);
  const category = categories.find(
    ({ slug }) => slug.toLowerCase() === filters.category?.toLowerCase(),
  );
  const title =
    category?.name ??
    (isOffersPage
      ? homeCopy.offers
      : filters.featured
        ? catalogCopy.featured
        : storefrontCopy.products);

  return (
    <main className="page-container storefront-catalog">
      <h1>{title}</h1>
      <CatalogListing
        title={title}
        filters={filters}
        result={result}
        categories={categories}
        isOffersPage={isOffersPage}
      />
    </main>
  );
}
