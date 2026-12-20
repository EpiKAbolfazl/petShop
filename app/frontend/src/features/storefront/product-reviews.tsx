import type {
  CatalogProductComment,
  CatalogProductDetails,
  PaginationMeta,
} from '@petshop/contracts';
import { Pagination } from '../../components/ui/pagination';
import { catalogCopy, homeCopy, productCopy } from '../../content/fa';
import { ProductFeedback } from '../feedback/product-feedback';
import { productPath } from './catalog-paths';

const numberFormat = new Intl.NumberFormat('fa-IR');
const scoreFormat = new Intl.NumberFormat('fa-IR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const dateFormat = new Intl.DateTimeFormat('fa-IR', {
  dateStyle: 'medium',
  timeZone: 'Asia/Tehran',
});

export function ProductReviews({
  product,
  comments,
  pagination,
}: {
  product: CatalogProductDetails;
  comments: CatalogProductComment[];
  pagination: PaginationMeta | null;
}) {
  const { ratingAverage, ratingCount, ratingDistribution } = product;

  return (
    <section
      id="reviews"
      className="storefront-detail-panel ui-card"
      aria-labelledby="product-reviews"
    >
      <h2 id="product-reviews">{productCopy.reviews}</h2>
      <div className="storefront-detail-feedback">
        <div>
          <h3>{productCopy.ratingBreakdown}</h3>
          {ratingAverage === null || ratingCount === 0 ? (
            <p>{catalogCopy.noRating}</p>
          ) : (
            <>
              <p>
                {homeCopy.rating(scoreFormat.format(ratingAverage))} (
                {productCopy.ratingCount(numberFormat.format(ratingCount))})
              </p>
              <ul className="storefront-rating-breakdown">
                {ratingDistribution
                  .map((count, index) => ({ count, score: index + 1 }))
                  .reverse()
                  .map(({ count, score }) => {
                    const label = productCopy.ratingStars(
                      numberFormat.format(score),
                    );
                    return (
                      <li key={score}>
                        <span>{label}</span>
                        <meter
                          aria-label={label}
                          min={0}
                          max={ratingCount}
                          value={count}
                        />
                        <span>{numberFormat.format(count)}</span>
                      </li>
                    );
                  })}
              </ul>
            </>
          )}
        </div>
        <div>
          <h3>{productCopy.comments}</h3>
          {comments.length > 0 ? (
            <ul className="storefront-comments">
              {comments.map((comment) => (
                <li key={comment.id}>
                  <div className="storefront-comment-meta">
                    <time dateTime={comment.createdAt}>
                      {dateFormat.format(new Date(comment.createdAt))}
                    </time>
                    {comment.isVerifiedPurchase && (
                      <span>{productCopy.verifiedPurchase}</span>
                    )}
                  </div>
                  <p dir="auto">{comment.content}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p>{productCopy.noComments}</p>
          )}
          {pagination && (
            <Pagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              getHref={(page) =>
                `${productPath(product.slug)}${page > 1 ? `?commentsPage=${page}` : ''}#reviews`
              }
            />
          )}
        </div>
      </div>
      <ProductFeedback productId={product.id} slug={product.slug} />
    </section>
  );
}
