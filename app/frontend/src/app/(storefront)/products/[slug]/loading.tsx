import { Skeleton } from '../../../../components/ui/surfaces';
import { feedbackCopy } from '../../../../content/fa';

export default function LoadingProduct() {
  return (
    <div className="page-container storefront-detail" role="status">
      <span className="sr-only">{feedbackCopy.loading}</span>
      <div className="storefront-detail-top" aria-hidden="true">
        <Skeleton className="aspect-square" />
        <div className="space-y-4">
          <Skeleton className="h-10 w-3/4" />
          <Skeleton className="h-8 w-1/2" />
          <Skeleton className="h-12 w-full" />
        </div>
      </div>
    </div>
  );
}
