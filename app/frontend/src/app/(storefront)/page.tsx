import type { CatalogCategory } from '@petshop/contracts';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { catalogCopy, homeCopy } from '../../content/fa';
import {
  listCatalogCategories,
  listCatalogProducts,
} from '../../features/storefront/catalog-api';
import { CatalogLoading } from '../../features/storefront/catalog-loading';
import {
  CategorySection,
  FaqSection,
  HomeSection,
  OffersSection,
  ServicesSection,
  StorefrontHero,
} from '../../features/storefront/home-sections';
import { PopularShelf } from '../../features/storefront/popular-shelf';
import {
  ProductCard,
  ProductGrid,
} from '../../features/storefront/product-card';

const groupedShelves = [
  {
    id: 'food',
    slugs: ['food', 'cat-food', 'dog-food', 'bird-food', 'rabbit-food'],
  },
  { id: 'accessories', slugs: ['accessories'] },
  { id: 'apparel', slugs: ['apparel'] },
] as const;

async function getShelf(
  categories: CatalogCategory[],
  slugs: readonly string[],
) {
  const matches = categories.filter(({ slug }) =>
    slugs.includes(slug.toLowerCase()),
  );
  const results = await Promise.all(
    matches.map(({ slug }) =>
      listCatalogProducts({ category: slug, pageSize: 4 }),
    ),
  );
  const products = new Map(
    results.flatMap(({ data }) =>
      data.map((product) => [product.id, product] as const),
    ),
  );
  return [...products.values()].slice(0, 4);
}

async function HomeCatalog() {
  await connection();
  const [categories, popular] = await Promise.all([
    listCatalogCategories(),
    listCatalogProducts({ sort: 'rating', pageSize: 8 }),
  ]);
  const shelves = await Promise.all(
    groupedShelves.map(({ slugs }) => getShelf(categories, slugs)),
  );

  return (
    <>
      <CategorySection
        categories={categories.filter(({ parentId }) => parentId === null)}
      />
      {popular.data.length ? (
        <PopularShelf>
          {popular.data.map((product) => (
            <li key={product.id}>
              <ProductCard product={product} />
            </li>
          ))}
        </PopularShelf>
      ) : (
        <HomeSection id="popular" title={homeCopy.popular}>
          <p className="storefront-catalog-empty ui-card">
            {catalogCopy.emptyShelf}
          </p>
        </HomeSection>
      )}
      {groupedShelves.map(({ id }, index) => {
        const products = shelves[index] ?? [];
        return (
          <HomeSection key={id} id={id} title={homeCopy[id]}>
            {products.length ? (
              <ProductGrid products={products} />
            ) : (
              <p className="storefront-catalog-empty ui-card">
                {catalogCopy.emptyShelf}
              </p>
            )}
          </HomeSection>
        );
      })}
    </>
  );
}

export default function HomePage() {
  return (
    <main>
      <StorefrontHero />
      <div className="page-container storefront-home-content">
        <OffersSection />
        <Suspense fallback={<CatalogLoading />}>
          <HomeCatalog />
        </Suspense>
        <ServicesSection />
        <FaqSection />
      </div>
    </main>
  );
}
