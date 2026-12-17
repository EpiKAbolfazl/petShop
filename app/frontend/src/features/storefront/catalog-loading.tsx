import { Skeleton } from '../../components/ui/surfaces';
import { feedbackCopy } from '../../content/fa';

export function CatalogLoading() {
  return (
    <div role="status">
      <span className="sr-only">{feedbackCopy.loading}</span>
      <div className="storefront-product-grid" aria-hidden="true">
        {[1, 2, 3, 4].map((item) => (
          <Skeleton className="h-52 rounded-[var(--radius-card)]" key={item} />
        ))}
      </div>
    </div>
  );
}
