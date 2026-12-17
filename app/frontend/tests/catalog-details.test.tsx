// @vitest-environment jsdom

import type {
  CatalogCategoryDetails,
  CatalogProductDetails,
  PaginationMeta,
} from '@petshop/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CategoryPage, {
  generateMetadata as categoryMetadata,
} from '../src/app/(storefront)/categories/[slug]/page';
import ProductPage, {
  generateMetadata as productMetadata,
} from '../src/app/(storefront)/products/[slug]/page';
import { generateMetadata as listingMetadata } from '../src/app/(storefront)/products/(listing)/page';
import { customerCopy, productCopy } from '../src/content/fa';
import { authHref } from '../src/features/auth/auth-form-data';
import { sessionQueryKey } from '../src/features/auth/auth-api';
import { favoriteKey } from '../src/features/customer/customer-api';
import { ProductFavorite } from '../src/features/customer/product-favorite';
import { ProductQuantity } from '../src/features/storefront/product-quantity';

const parent = { id: 'cats', slug: 'cats', name: 'Cats' };
const categoryRef = { id: 'cat-food', slug: 'cat-food', name: 'Cat food' };
const category: CatalogCategoryDetails = {
  ...categoryRef,
  categoryPath: [parent, categoryRef],
  description: 'Browse cat food.',
  parentId: parent.id,
  children: [{ id: 'dry-food', slug: 'dry-food', name: 'Dry food' }],
};
const product: CatalogProductDetails = {
  id: 'product-1',
  slug: 'dry-cat-food',
  title: 'Dry cat food',
  description: 'Food for cats < five years old.',
  priceToman: '485000',
  isInStock: true,
  purchaseLimit: 2,
  ratingAverage: 4.5,
  ratingCount: 2,
  ratingDistribution: [0, 0, 0, 1, 1],
  category: categoryRef,
  categoryPath: category.categoryPath,
  image: {
    storageKey: 'seed/products/adult-cat-dry-food.webp',
    altText: 'Front of pack',
  },
  images: [
    {
      storageKey: 'seed/products/adult-cat-dry-food.webp',
      altText: 'Front of pack',
    },
    { storageKey: 'products/details.webp', altText: 'Nutrition information' },
  ],
};

const meta: PaginationMeta = {
  page: 1,
  pageSize: 20,
  totalItems: 1,
  totalPages: 1,
};
const related = {
  ...product,
  id: 'product-2',
  slug: 'wet-cat-food',
  title: 'Wet cat food',
};

function props(slug: string, query: Record<string, string> = {}) {
  return {
    params: Promise.resolve({ slug }),
    searchParams: Promise.resolve(query),
  };
}

async function renderProduct(slug: string, query?: Record<string, string>) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  });
  client.setQueryData(sessionQueryKey, null);
  return render(
    <QueryClientProvider client={client}>
      {await ProductPage(props(slug, query))}
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.stubEnv('STOREFRONT_URL', 'https://pets.example.test');
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL) => {
      const path = url.pathname.replace('/api/v1', '');
      const success = (
        data: unknown,
        pagination: PaginationMeta | null = null,
      ) => Response.json({ success: true, data, meta: pagination });
      if (
        path === '/products/dry-cat-food' ||
        path === '/products/DRY-CAT-FOOD'
      )
        return success(product);
      if (path === '/products/dry-cat-food/related')
        return success([related], meta);
      if (path === '/products/dry-cat-food/comments') {
        return success(
          [
            {
              id: 'comment',
              content: 'Approved buyer feedback',
              createdAt: '2026-01-20T00:00:00Z',
              isVerifiedPurchase: true,
            },
          ],
          meta,
        );
      }
      if (path === '/categories/cat-food') return success(category);
      if (path === '/categories/cat-food/products') {
        return success([product], {
          ...meta,
          page: Number(url.searchParams.get('page') ?? '1'),
        });
      }
      return Response.json(
        {
          success: false,
          error: {
            code: 'NOT_FOUND',
            message: 'Not found.',
            requestId: 'test',
          },
        },
        { status: 404 },
      );
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('product and category pages', () => {
  it('hydrates product controls when the header has already cached a session', () => {
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity } },
    });
    const control = (
      <QueryClientProvider client={client}>
        <ProductFavorite productId={product.id} slug={product.slug} />
      </QueryClientProvider>
    );
    const container = document.body.appendChild(document.createElement('div'));
    container.innerHTML = renderToString(control);

    const userId = 'customer-fixture';
    client.setQueryData(sessionQueryKey, {
      user: { id: userId, role: 'customer' },
      accessToken: 'fixture-access-token',
    });
    client.setQueryData(favoriteKey(userId, product.id), { isFavorite: false });
    render(control, { container, hydrate: true });

    const button = screen.getByRole<HTMLButtonElement>('button', {
      name: customerCopy.favorites.title,
    });
    expect(button.disabled).toBe(false);
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });

  it('disables quantity selection for unavailable stock', () => {
    render(
      <ProductQuantity
        isInStock={false}
        quantity={1}
        maxQuantity={99}
        onChange={vi.fn()}
      />,
    );
    const quantity = screen.getByRole('group', { name: productCopy.quantity });
    for (const name of [
      productCopy.increaseQuantity,
      productCopy.decreaseQuantity,
    ]) {
      const control = within(quantity).getByRole<HTMLButtonElement>('button', {
        name,
      });
      expect(control.disabled).toBe(true);
    }
  });

  it('caps the first selection at the server limit and passes the guest quantity to login', async () => {
    await renderProduct(product.slug);
    const increase = screen.getByRole<HTMLButtonElement>('button', {
      name: productCopy.increaseQuantity,
    });
    fireEvent.click(increase);
    expect(increase.disabled).toBe(true);
    expect(
      screen.getByRole('status', { name: productCopy.quantity }).textContent,
    ).toBe('۲');
    expect(
      screen
        .getByRole('link', { name: productCopy.addToCart })
        .getAttribute('href'),
    ).toBe(authHref('/login', '/products/dry-cat-food?quantity=2'));
  });

  it('restores a return quantity within the current product limit', async () => {
    await renderProduct(product.slug, { quantity: '3' });
    expect(
      screen.getByRole('status', { name: productCopy.quantity }).textContent,
    ).toBe('۲');
    expect(
      screen.getByRole<HTMLButtonElement>('button', {
        name: productCopy.increaseQuantity,
      }).disabled,
    ).toBe(true);
  });

  it('renders product details, image gallery controls, approved feedback, and links', async () => {
    await renderProduct(product.slug);

    expect(
      screen.getByRole('heading', { level: 1, name: product.title }),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: category.name }).getAttribute('href'),
    ).toBe('/categories/cat-food');
    expect(
      screen.getByRole('link', { name: related.title }).getAttribute('href'),
    ).toBe('/products/wet-cat-food');
    expect(screen.getByText('Approved buyer feedback')).toBeTruthy();
    const reviews = screen.getByRole('region', { name: productCopy.reviews });
    expect(within(reviews).getAllByRole('meter')).toHaveLength(5);
    const gallery = screen.getByRole('region', { name: productCopy.gallery });
    const thumbnail = within(gallery).getAllByRole('button')[1]!;
    fireEvent.click(thumbnail);
    expect(thumbnail.getAttribute('aria-pressed')).toBe('true');
    expect(
      within(gallery).getByRole('img', { name: 'Nutrition information' }),
    ).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: productCopy.addToCart })
        .getAttribute('href'),
    ).toBe(authHref('/login', '/products/dry-cat-food'));
  });

  it('uses the published slug and authoritative price and rating in product SEO', async () => {
    const metadata = await productMetadata(props('DRY-CAT-FOOD'));
    expect(metadata.alternates?.canonical).toBe(
      'https://pets.example.test/products/dry-cat-food',
    );
    expect(metadata.description).toBe(product.description);

    const { container } = await renderProduct(product.slug);
    const script = container.querySelector(
      'script[type="application/ld+json"]',
    );
    expect(script?.textContent).not.toContain('<');
    expect(JSON.parse(script!.textContent!)).toMatchObject({
      '@type': 'Product',
      name: product.title,
      description: product.description,
      offers: {
        priceCurrency: 'IRR',
        price: '4850000',
        availability: 'https://schema.org/InStock',
      },
      aggregateRating: { ratingValue: 4.5, ratingCount: 2 },
    });
  });

  it('canonicalizes category aliases and publishes clean pagination with a product list', async () => {
    const alias = await listingMetadata({
      searchParams: Promise.resolve({ category: category.slug }),
    });
    expect(alias.alternates?.canonical).toBe(
      'https://pets.example.test/categories/cat-food',
    );
    const pageTwo = await categoryMetadata(props(category.slug, { page: '2' }));
    expect(pageTwo.alternates?.canonical).toBe(
      'https://pets.example.test/categories/cat-food?page=2',
    );
    const filtered = await categoryMetadata(
      props(category.slug, { availability: 'in-stock' }),
    );
    expect(filtered.alternates?.canonical).toBe(
      'https://pets.example.test/categories/cat-food',
    );
    expect(filtered.robots).toEqual({ index: false, follow: true });

    const { container } = render(await CategoryPage(props(category.slug)));
    expect(
      screen.getByRole('link', { name: 'Dry food' }).getAttribute('href'),
    ).toBe('/categories/dry-food');
    const collection = Array.from(
      container.querySelectorAll('script[type="application/ld+json"]'),
    )
      .map((script) => JSON.parse(script.textContent!))
      .find((value) => value['@type'] === 'CollectionPage');
    expect(collection.mainEntity.itemListElement[0].url).toBe(
      'https://pets.example.test/products/dry-cat-food',
    );
  });

  it('treats missing products and categories as not found before publishing metadata', async () => {
    await expect(productMetadata(props('unpublished'))).rejects.toMatchObject({
      digest: 'NEXT_HTTP_ERROR_FALLBACK;404',
    });
    await expect(categoryMetadata(props('unpublished'))).rejects.toMatchObject({
      digest: 'NEXT_HTTP_ERROR_FALLBACK;404',
    });
  });
});
