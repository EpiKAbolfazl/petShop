import Link from 'next/link';
import { notFound } from 'next/navigation';
import { categoryCopy, storefrontCopy } from '../../../../content/fa';
import { listCategoryProducts } from '../../../../features/storefront/catalog-api';
import { CatalogListing } from '../../../../features/storefront/catalog-listing';
import {
  categoryPath,
  productPath,
} from '../../../../features/storefront/catalog-paths';
import { requireCatalogCategory } from '../../../../features/storefront/catalog-resource';
import {
  type CatalogSearchParams,
  hasCatalogFilters,
  readCatalogFilters,
} from '../../../../features/storefront/catalog-search';
import {
  Breadcrumbs,
  breadcrumbData,
  catalogMetadata,
  JsonLd,
  paginatedPath,
  storefrontUrl,
} from '../../../../features/storefront/catalog-seo';
import { ApiError } from '../../../../lib/api/client';

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<CatalogSearchParams>;
};

const numberFormat = new Intl.NumberFormat('fa-IR');

async function loadCategory({ params, searchParams }: Props) {
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  const category = await requireCatalogCategory(slug);

  const filters = { ...readCatalogFilters(search), category: undefined };
  return { category, filters, path: categoryPath(category.slug) };
}

async function loadProducts(
  slug: string,
  filters: ReturnType<typeof readCatalogFilters>,
) {
  return listCategoryProducts(slug, filters).catch((error: unknown) => {
    if (error instanceof ApiError) {
      if (error.status === 404) notFound();
      if (error.status === 400) return null;
    }
    throw error;
  });
}

export async function generateMetadata(props: Props) {
  const { category, filters, path } = await loadCategory(props);
  const page = filters.page;
  const isFiltered = hasCatalogFilters(filters);
  const result =
    !isFiltered && page ? await loadProducts(category.slug, filters) : null;
  const isExistingPage = !page || !!result?.data.length;

  return catalogMetadata({
    title:
      page && !isFiltered
        ? categoryCopy.pageTitle(category.name, numberFormat.format(page))
        : category.name,
    description:
      category.description?.trim() || categoryCopy.description(category.name),
    canonical: paginatedPath(
      path,
      isFiltered || !isExistingPage ? undefined : page,
    ),
    isIndexable: !isFiltered && isExistingPage,
  });
}

export default async function CategoryPage(props: Props) {
  const { category, filters, path } = await loadCategory(props);
  const result = await loadProducts(category.slug, filters);
  const isIndexable =
    !hasCatalogFilters(filters) && (!filters.page || !!result?.data.length);
  const breadcrumbs = [
    { name: storefrontCopy.home, href: '/' },
    ...category.categoryPath.map(({ name, slug }) => ({
      name,
      href: categoryPath(slug),
    })),
  ];
  const description = category.description?.trim();
  const positionOffset = result?.meta
    ? (result.meta.page - 1) * result.meta.pageSize
    : 0;

  return (
    <main className="page-container storefront-catalog">
      {isIndexable && (
        <>
          <JsonLd value={breadcrumbData(breadcrumbs)} />
          <JsonLd
            value={{
              '@context': 'https://schema.org',
              '@type': 'CollectionPage',
              name: category.name,
              url: storefrontUrl(paginatedPath(path, filters.page)),
              description:
                description || categoryCopy.description(category.name),
              ...(result?.data.length && {
                mainEntity: {
                  '@type': 'ItemList',
                  itemListElement: result.data.map(
                    ({ title, slug }, index) => ({
                      '@type': 'ListItem',
                      position: positionOffset + index + 1,
                      name: title,
                      url: storefrontUrl(productPath(slug)),
                    }),
                  ),
                },
              }),
            }}
          />
        </>
      )}
      <Breadcrumbs items={breadcrumbs} />
      <h1>{category.name}</h1>
      {description && (
        <p className="storefront-category-description">{description}</p>
      )}
      {category.children.length > 0 && (
        <nav
          aria-label={categoryCopy.children}
          className="storefront-subcategories"
        >
          <ul>
            {category.children.map(({ id, slug, name }) => (
              <li key={id}>
                <Link href={categoryPath(slug)}>{name}</Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <CatalogListing
        title={category.name}
        filters={filters}
        result={result}
        path={path}
      />
    </main>
  );
}
