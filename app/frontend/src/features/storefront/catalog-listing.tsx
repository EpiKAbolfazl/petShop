import type {
  CatalogCategory,
  CatalogProduct,
  CatalogProductQuery,
  SuccessResponse,
} from '@petshop/contracts';
import { ButtonLink } from '../../components/ui/button';
import { Pagination } from '../../components/ui/pagination';
import { catalogCopy, homeCopy } from '../../content/fa';
import { toCatalogSearchParams } from './catalog-api';
import { CatalogFilters } from './catalog-filters';
import { hasCatalogFilters } from './catalog-search';
import { ProductGrid } from './product-card';

const numberFormat = new Intl.NumberFormat('fa-IR');

export function CatalogListing({
  result,
  filters,
  categories,
  path = '/products',
  title,
  isOffersPage = false,
}: {
  result: SuccessResponse<CatalogProduct[]> | null;
  filters: CatalogProductQuery;
  categories?: CatalogCategory[];
  path?: string;
  title: string;
  isOffersPage?: boolean;
}) {
  const pagination = result?.meta;
  const lastPage =
    pagination &&
    pagination.totalPages > 0 &&
    pagination.page > pagination.totalPages
      ? pagination.totalPages
      : null;
  const canClearFilters =
    hasCatalogFilters(filters) || filters.category !== undefined;

  function getPageHref(page: number) {
    const params = toCatalogSearchParams({
      ...filters,
      page: page > 1 ? page : undefined,
    });
    return params.size ? `${path}?${params}` : path;
  }

  return (
    <>
      {!isOffersPage && (
        <CatalogFilters
          filters={filters}
          categories={categories}
          action={path}
          hasInvalidFilters={!result}
        />
      )}
      <section aria-label={title} className="storefront-catalog-results">
        {filters.q && <h2>{homeCopy.searchResults(filters.q)}</h2>}
        {pagination && !lastPage && (
          <div className="storefront-catalog-result-bar">
            <p>
              {catalogCopy.resultCount(
                numberFormat.format(pagination.totalItems),
              )}
            </p>
            {canClearFilters && !!result?.data.length && (
              <ButtonLink href={path} variant="quiet">
                {catalogCopy.clearFilters}
              </ButtonLink>
            )}
          </div>
        )}
        {result?.data.length ? (
          <ProductGrid
            products={result.data}
            headingLevel={filters.q ? 3 : 2}
            shouldPrioritizeImage
          />
        ) : (
          <div className="ui-card storefront-catalog-empty">
            <p role={!result && !isOffersPage ? 'alert' : undefined}>
              {isOffersPage
                ? catalogCopy.emptyOffers
                : result
                  ? homeCopy.emptyResults
                  : catalogCopy.invalidFilters}
            </p>
            <ButtonLink
              href={lastPage ? getPageHref(lastPage) : path}
              variant="secondary"
            >
              {lastPage ? catalogCopy.lastPage : homeCopy.resetSearch}
            </ButtonLink>
          </div>
        )}
        {pagination && !lastPage && (
          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            getHref={getPageHref}
          />
        )}
      </section>
    </>
  );
}
