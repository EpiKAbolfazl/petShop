import { Skeleton } from '../ui/surfaces';
import { feedbackCopy } from '../../content/fa';

export default function PageLoading() {
  return (
    <div className="page-container space-y-4 py-12" role="status">
      <span className="sr-only">{feedbackCopy.loading}</span>
      <Skeleton className="h-9 w-40" />
      <Skeleton className="h-5 w-full max-w-sm" />
    </div>
  );
}
