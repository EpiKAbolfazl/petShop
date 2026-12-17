// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type {
  CatalogCategory,
  CatalogProduct,
  PaginationMeta,
} from '@petshop/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ProductsPage from '../src/app/(storefront)/products/(listing)/page';
import { catalogCopy, homeCopy } from '../src/content/fa';
import {
  CategorySection,
  FaqSection,
} from '../src/features/storefront/home-sections';
import { ProductGrid } from '../src/features/storefront/product-card';

const category: CatalogCategory = {
  id: 'cats',
  parentId: null,
  slug: 'cats',
  name: 'گربه',
  description: null,
};

const product: CatalogProduct = {
  id: 'test-product',
  slug: 'test-product',
  title: 'Catalog product',
  category,
  priceToman: '380000',
  isInStock: true,
  ratingAverage: 4.8,
  ratingCount: 2,
  image: null,
};

function mockCatalog(products: CatalogProduct[], meta: PaginationMeta) {
  const fetchCatalog = vi.fn(async (url: URL) => {
    const isProducts = url.pathname.endsWith('/products');
    return Response.json({
      success: true,
      data: isProducts ? products : [category],
      meta: isProducts
        ? meta
        : { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
    });
  });
  vi.stubGlobal('fetch', fetchCatalog);
  return fetchCatalog;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('public storefront', () => {
  it('uses catalog cards and links, placing the product rating before the price', () => {
    render(
      <>
        <CategorySection categories={[category]} />
        <ProductGrid products={[product]} />
      </>,
    );

    const rating = screen.getByText(homeCopy.rating('۴٫۸'));
    const price = screen.getByText('۳۸۰٬۰۰۰');
    expect(
      rating.compareDocumentPosition(price) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByText(catalogCopy.inStock)).toBeTruthy();
    expect(
      screen.getByRole('link', { name: product.title }).getAttribute('href'),
    ).toBe('/products/test-product');
    expect(
      screen.getByRole('link', { name: category.name }).getAttribute('href'),
    ).toBe('/categories/cats');
  });

  it('connects each FAQ disclosure to its panel and reports its expanded state', async () => {
    render(<FaqSection />);

    const question = screen.getByText(homeCopy.faqItems[0].title);
    const panelId = question.getAttribute('aria-controls');

    expect(question.getAttribute('aria-expanded')).toBe('false');
    expect(panelId && document.getElementById(panelId)?.textContent).toBe(
      homeCopy.faqItems[0].content,
    );

    fireEvent.click(question);
    await waitFor(() =>
      expect(question.getAttribute('aria-expanded')).toBe('true'),
    );

    fireEvent.click(question);
    await waitFor(() =>
      expect(question.getAttribute('aria-expanded')).toBe('false'),
    );
  });

  it('forwards URL filters to the API and preserves them in pagination', async () => {
    const fetchCatalog = mockCatalog([product], {
      page: 2,
      pageSize: 20,
      totalItems: 55,
      totalPages: 3,
    });
    render(
      await ProductsPage({
        searchParams: Promise.resolve({
          q: 'cat',
          category: 'cats',
          sort: 'price-asc',
          minPrice: '۱۲۰',
          page: '2',
        }),
      }),
    );
    const call = fetchCatalog.mock.calls.find(([url]) =>
      url.pathname.endsWith('/products'),
    );
    expect(call?.[0].searchParams.get('minPrice')).toBe('120');
    expect(call?.[0].searchParams.get('page')).toBe('2');
    expect(screen.getByText(product.title)).toBeTruthy();
    const href = within(screen.getByRole('navigation'))
      .getAllByRole('link')
      .find((link) => link.getAttribute('rel') === 'next')
      ?.getAttribute('href');
    expect(href).toBe(
      '/products?q=cat&category=cats&minPrice=120&sort=price-asc&page=3',
    );
  });

  it('shows an empty catalog state and a link to clear the search', async () => {
    mockCatalog([], { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 });
    render(
      await ProductsPage({
        searchParams: Promise.resolve({ q: 'foo', pet: 'cat' }),
      }),
    );
    expect(screen.getByText(homeCopy.emptyResults)).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: homeCopy.resetSearch })
        .getAttribute('href'),
    ).toBe('/products');
  });
});
