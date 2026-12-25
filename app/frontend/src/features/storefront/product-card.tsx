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
  '(min-width: 1320px) 222px, (min-width: 1280px) 18vw, (min-width: 1024px) 24vw, (min-width: 768px) 36vw, (min-width: 448px) 151px, (min-width: 375px) 35vw, 72vw';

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
        {moneyFormat.format(BigInt(product.priceToman))}{' '}
        <span>{homeCopy.toman}</span>
      </p>
      <p className="storefront-product-meta">
        {product.isInStock ? catalogCopy.inStock : catalogCopy.outOfStock}
      </p>
    </>
  );
}

export function ProductCard({
  product,
  headingLevel = 3,
}: {
  product: CatalogProduct;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const imageSrc = product.image
    ? catalogImage(product.image.storageKey)
    : null;

  return (
    <Card className="storefront-product">
      <div className="storefront-product-image">
        <ProductImage src={imageSrc} alt="" sizes={cardSizes} />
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
        <ProductPreview name={product.title}>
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
}: {
  products: readonly CatalogProduct[];
  headingLevel?: 2 | 3;
}) {
  return (
    <ul className="storefront-product-grid">
      {products.map((product) => (
        <li key={product.id}>
          <ProductCard product={product} headingLevel={headingLevel} />
        </li>
      ))}
    </ul>
  );
}
