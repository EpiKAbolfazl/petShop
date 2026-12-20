import { reviewCopy } from '../../../../../content/fa';
import { dashboardPage } from '../../../../../features/customer/dashboard-feedback';
import { FeedbackPanel } from '../../../../../features/feedback/feedback-panel';

export const metadata = { title: reviewCopy.ratings };

export default async function RatingsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const { page } = await searchParams;
  return <FeedbackPanel section="ratings" page={dashboardPage(page)} />;
}
