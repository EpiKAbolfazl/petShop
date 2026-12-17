import type { CatalogProductDetails } from '@petshop/contracts';
import { notFound } from 'next/navigation';
import { productCopy, storefrontCopy } from '../../../../content/fa';
import { ProductFavorite } from '../../../../features/customer/product-favorite';
import {
  listProductComments,
  listRelatedProducts,
} from '../../../../features/storefront/catalog-api';
import {
  categoryPath,
  parsePurchaseQuantity,
  productPath,
} from '../../../../features/storefront/catalog-paths';
import { requireCatalogProduct } from '../../../../features/storefront/catalog-resource';
import {
  type CatalogSearchParams,
  catalogPageNumber,
} from '../../../../features/storefront/catalog-search';
import {
  Breadcrumbs,
  breadcrumbData,
  catalogMetadata,
  JsonLd,
  productData,
} from '../../../../features/storefront/catalog-seo';
import { catalogImage } from '../../../../features/storefront/home-media';
import {
  ProductGrid,
  ProductSummary,
} from '../../../../features/storefront/product-card';
import { ProductGallery } from '../../../../features/storefront/product-gallery';
import { ProductPurchase } from '../../../../features/commerce/product-purchase';
import { ProductReviews } from '../../../../features/storefront/product-reviews';
import { ApiError } from '../../../../lib/api/client';

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<CatalogSearchParams>;
};

async function loadProduct(params: Props['params']) {
  const { slug } = await params;
  return requireCatalogProduct(slug);
}

function imagesFor(product: CatalogProductDetails) {
  return product.images.flatMap(({ storageKey, altText }) => {
    const src = catalogImage(storageKey);
    return src ? [{ src, alt: altText.trim() || product.title }] : [];
  });
}

export async function generateMetadata({ params }: Props) {
  const product = await loadProduct(params);
  return catalogMetadata({
    title: product.title,
    description:
      product.description.trim() ||
      productCopy.metadataDescription(product.title, product.category.name),
    canonical: productPath(product.slug),
    image: imagesFor(product)[0],
  });
}

export default async function ProductPage({ params, searchParams }: Props) {
  const [product, query] = await Promise.all([
    loadProduct(params),
    searchParams,
  ]);
  const [related, comments] = await Promise.all([
    listRelatedProducts(product.slug),
    listProductComments(product.slug, catalogPageNumber(query.commentsPage)),
  ]).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  });

  const images = imagesFor(product);
  const initialQuantity = parsePurchaseQuantity(query.quantity) ?? 1;
  const breadcrumbs = [
    { name: storefrontCopy.home, href: '/' },
    ...product.categoryPath.map(({ name, slug }) => ({
      name,
      href: categoryPath(slug),
    })),
    { name: product.title, href: productPath(product.slug) },
  ];

  return (
    <main className="page-container storefront-detail">
      <JsonLd value={productData(product, images)} />
      <JsonLd value={breadcrumbData(breadcrumbs)} />
      <Breadcrumbs items={breadcrumbs} />
      <div className="storefront-detail-top">
        <ProductGallery key={product.id} images={images} />
        <section
          className="storefront-detail-summary ui-card"
          aria-labelledby="product-title"
        >
          <h1 id="product-title">{product.title}</h1>
          <ProductSummary product={product} />
          <div className="storefront-purchase-actions">
            <ProductPurchase
              key={`${product.id}:${initialQuantity}`}
              productId={product.id}
              slug={product.slug}
              purchaseLimit={product.purchaseLimit}
              initialQuantity={initialQuantity}
            >
              <ProductFavorite productId={product.id} slug={product.slug} />
            </ProductPurchase>
          </div>
        </section>
      </div>

      <section
        className="storefront-detail-panel ui-card"
        aria-labelledby="product-description"
      >
        <h2 id="product-description">{productCopy.description}</h2>
        <p className="storefront-product-description">
          {product.description.trim() || productCopy.noDescription}
        </p>
      </section>

      <ProductReviews
        product={product}
        comments={comments.data}
        pagination={comments.meta}
      />

      <section
        className="storefront-detail-related"
        aria-labelledby="related-products"
      >
        <h2 id="related-products">{productCopy.related}</h2>
        {related.data.length > 0 ? (
          <ProductGrid products={related.data} />
        ) : (
          <p className="ui-card storefront-catalog-empty">
            {productCopy.noRelated}
          </p>
        )}
      </section>
    </main>
  );
}
