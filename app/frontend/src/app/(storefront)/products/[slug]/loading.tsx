import { Skeleton } from '../../../../components/ui/surfaces';
import { feedbackCopy } from '../../../../content/fa';

export default function LoadingProduct() {
  return (
    <main className="page-container storefront-detail storefront-route-loading">
      <p className="sr-only" role="status">
        {feedbackCopy.loading}
      </p>
      <div className="storefront-detail-top" aria-hidden="true">
        <Skeleton className="aspect-square" />
        <div className="space-y-4">
          <Skeleton className="h-10 w-3/4" />
          <Skeleton className="h-8 w-1/2" />
          <Skeleton className="h-12 w-full" />
        </div>
      </div>
    </main>
  );
}
