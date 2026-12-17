import type { CatalogProductDetails } from '@petshop/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { productCopy, storefrontCopy } from '../../content/fa';
import { productPath } from './catalog-paths';

const schema = 'https://schema.org';

export type Breadcrumb = { name: string; href: string };

export function storefrontUrl(path: string) {
  const base = new URL(process.env.STOREFRONT_URL ?? 'http://localhost:3000');
  if (
    !['http:', 'https:'].includes(base.protocol) ||
    base.username ||
    base.password ||
    base.pathname !== '/' ||
    base.search ||
    base.hash
  ) {
    throw new Error('STOREFRONT_URL must be an HTTP(S) origin.');
  }
  return new URL(path, base.origin).href;
}

export function catalogDescription(value: string) {
  const text = value.replace(/\s+/gu, ' ').trim();
  const characters = Array.from(text);
  return characters.length <= 160
    ? text
    : `${characters.slice(0, 159).join('').trimEnd()}…`;
}

export function catalogMetadata({
  title,
  description,
  canonical,
  isIndexable = true,
  image,
}: {
  title: string;
  description: string;
  canonical: string;
  isIndexable?: boolean;
  image?: { src: string; alt: string } | undefined;
}): Metadata {
  const url = storefrontUrl(canonical);
  const summary = catalogDescription(description);
  return {
    title,
    description: summary,
    alternates: { canonical: url },
    ...(!isIndexable && { robots: { index: false, follow: true } }),
    openGraph: {
      type: 'website',
      siteName: storefrontCopy.title,
      locale: 'fa_IR',
      title,
      description: summary,
      url,
      ...(image && {
        images: [{ url: storefrontUrl(image.src), alt: image.alt }],
      }),
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title,
      description: summary,
      ...(image && {
        images: [{ url: storefrontUrl(image.src), alt: image.alt }],
      }),
    },
  };
}

export function JsonLd({ value }: { value: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(value).replace(/</g, '\\u003c'),
      }}
    />
  );
}

export function breadcrumbData(items: readonly Breadcrumb[]) {
  return {
    '@context': schema,
    '@type': 'BreadcrumbList',
    itemListElement: items.map(({ name, href }, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name,
      item: storefrontUrl(href),
    })),
  };
}

export function Breadcrumbs({ items }: { items: readonly Breadcrumb[] }) {
  return (
    <nav aria-label={productCopy.breadcrumb} className="storefront-breadcrumbs">
      <ol>
        {items.map(({ name, href }, index) => (
          <li key={href}>
            {index === items.length - 1 ? (
              <span aria-current="page">{name}</span>
            ) : (
              <Link href={href}>{name}</Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function productData(
  product: CatalogProductDetails,
  images: readonly { src: string }[],
) {
  const url = storefrontUrl(productPath(product.slug));
  const description = product.description.trim();
  return {
    '@context': schema,
    '@type': 'Product',
    name: product.title,
    url,
    category: product.category.name,
    ...(description && { description }),
    ...(images.length && {
      image: images.map(({ src }) => storefrontUrl(src)),
    }),
    ...(product.ratingAverage !== null &&
      product.ratingCount > 0 && {
        aggregateRating: {
          '@type': 'AggregateRating',
          ratingValue: Number(product.ratingAverage.toFixed(1)),
          ratingCount: product.ratingCount,
        },
      }),
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: 'IRR',
      // The storefront displays toman, while ISO currency metadata uses rial.
      price: (BigInt(product.priceToman) * 10n).toString(),
      availability: `${schema}/${product.isInStock ? 'InStock' : 'OutOfStock'}`,
    },
  };
}

export function paginatedPath(path: string, page: number | undefined) {
  return page && page > 1 ? `${path}?page=${page}` : path;
}
