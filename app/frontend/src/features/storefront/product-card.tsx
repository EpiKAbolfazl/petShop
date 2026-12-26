import type { CatalogProduct } from '@petshop/contracts';
import Link from 'next/link';
import { Card } from '../../components/ui/surfaces';
import { catalogCopy, homeCopy } from '../../content/fa';
import { productPath } from './catalog-paths';
import { catalogImage } from './home-media';
import { ProductImage } from './product-image';
import { ProductPreview } from './product-preview';
import { StorefrontIcon } from './storefront-icon';

const moneyFormat = new Intl.NumberFormat('fa-IR');
const ratingFormat = new Intl.NumberFormat('fa-IR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const cardSizes =
  '(min-width: 768px) 240px, (min-width: 375px) min(46vw, 240px), 240px';

export function ProductSummary({ product }: { product: CatalogProduct }) {
  const rating =
    product.ratingAverage === null
      ? null
      : ratingFormat.format(product.ratingAverage);

  return (
    <>
      {rating !== null ? (
        <p className="storefront-rating">
          <span className="sr-only">{homeCopy.rating(rating)}</span>
          <span aria-hidden="true">
            <StorefrontIcon name="star" /> {rating}
          </span>
        </p>
      ) : (
        <p className="storefront-product-meta">{catalogCopy.noRating}</p>
      )}
      <p className="storefront-price">
        <bdi>{moneyFormat.format(BigInt(product.priceToman))}</bdi>{' '}
        <span>{homeCopy.toman}</span>
      </p>
      <p
        className={`storefront-stock${product.isInStock ? ' storefront-stock--available' : ''}`}
      >
        {product.isInStock ? catalogCopy.inStock : catalogCopy.outOfStock}
      </p>
    </>
  );
}

export function ProductCard({
  product,
  headingLevel = 3,
  isImageEager = false,
}: {
  product: CatalogProduct;
  headingLevel?: 2 | 3;
  isImageEager?: boolean;
}) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const imageSrc = product.image
    ? catalogImage(product.image.storageKey)
    : null;

  return (
    <Card className="storefront-product">
      <div className="storefront-product-image">
        <ProductImage
          src={imageSrc}
          alt=""
          sizes={cardSizes}
          isEager={isImageEager}
        />
      </div>
      <div className="storefront-product-content">
        <p className="storefront-product-meta">{product.category.name}</p>
        <Heading className="storefront-product-title">
          <Link
            className="storefront-product-link"
            href={productPath(product.slug)}
          >
            {product.title}
          </Link>
        </Heading>
        <ProductSummary product={product} />
        <ProductPreview name={product.title} href={productPath(product.slug)}>
          <div className="storefront-preview-image">
            <ProductImage
              src={imageSrc}
              alt={product.image?.altText || product.title}
              sizes="(min-width: 544px) 480px, 90vw"
            />
          </div>
          <ProductSummary product={product} />
        </ProductPreview>
      </div>
    </Card>
  );
}

export function ProductGrid({
  products,
  headingLevel = 3,
  shouldPrioritizeImage = false,
}: {
  products: readonly CatalogProduct[];
  headingLevel?: 2 | 3;
  shouldPrioritizeImage?: boolean;
}) {
  const priorityIndex = shouldPrioritizeImage
    ? products.findIndex(
        ({ image }, index) =>
          index < 4 && image && catalogImage(image.storageKey),
      )
    : -1;

  return (
    <ul className="storefront-product-grid">
      {products.map((product, index) => (
        <li key={product.id}>
          <ProductCard
            product={product}
            headingLevel={headingLevel}
            isImageEager={index === priorityIndex}
          />
        </li>
      ))}
    </ul>
  );
}
