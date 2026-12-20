import { reviewCopy } from '../../../../content/fa';
import { dashboardPage } from '../../../../features/customer/dashboard-feedback';
import { FeedbackPanel } from '../../../../features/feedback/feedback-panel';

export const metadata = { title: reviewCopy.comments };

export default async function CommentsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const { page } = await searchParams;
  return <FeedbackPanel section="comments" page={dashboardPage(page)} />;
}
