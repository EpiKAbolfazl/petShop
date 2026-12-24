'use client';

import { useQuery } from '@tanstack/react-query';
import { ButtonLink } from '../../components/ui/button';
import { Card } from '../../components/ui/surfaces';
import { adminCopy, reviewCopy } from '../../content/fa';
import {
  CustomerError,
  CustomerLoading,
  DashboardTitle,
} from '../customer/dashboard-feedback';
import { feedbackDate, feedbackNumber } from '../feedback/feedback-message';
import { overviewKey } from './admin-api';
import { useAdmin } from './admin-shell';

export function AdminOverviewPanel() {
  const { api, userId } = useAdmin();
  const result = useQuery({
    queryKey: overviewKey(userId),
    queryFn: ({ signal }) => api.overview(signal),
  });
  const overview = result.data;
  if (result.isError || !overview) {
    return (
      <div className="space-y-5">
        <DashboardTitle>{adminCopy.overview}</DashboardTitle>
        {result.isError ? (
          <CustomerError
            error={result.error}
            retry={() => void result.refetch()}
          />
        ) : (
          <CustomerLoading />
        )}
      </div>
    );
  }
  const metrics = [
    { label: adminCopy.productCount, count: overview.productCount },
    {
      label: adminCopy.lowStockProductCount,
      count: overview.lowStockProductCount,
    },
    { label: adminCopy.pendingOrderCount, count: overview.pendingOrderCount },
    {
      label: adminCopy.pendingCommentCount,
      count: overview.pendingCommentCount,
    },
  ];

  return (
    <div className="space-y-5">
      <DashboardTitle>{adminCopy.overview}</DashboardTitle>
      <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {metrics.map(({ label, count }) => (
          <Card key={label} className="flex min-w-0 flex-col gap-2 p-3 sm:p-5">
            <dt className="text-sm font-bold text-text-secondary">{label}</dt>
            <dd className="text-2xl font-extrabold">
              {feedbackNumber.format(count)}
            </dd>
          </Card>
        ))}
      </dl>
      <Card className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold">
            {adminCopy.recentModeration}
          </h2>
          <ButtonLink href="/admin/comments" variant="secondary">
            {adminCopy.comments}
          </ButtonLink>
        </div>
        {overview.recentModeration.length ? (
          <ul className="divide-y divide-border-muted">
            {overview.recentModeration.map(
              ({ id, productTitle, status, createdAt }) => (
                <li
                  key={id}
                  className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-3"
                >
                  <p className="min-w-0 [overflow-wrap:anywhere]">
                    <bdi>{productTitle}</bdi>
                    <span className="ms-2 text-sm text-text-secondary">
                      {reviewCopy.commentStatus[status]}
                    </span>
                  </p>
                  <time
                    dateTime={createdAt}
                    className="text-sm text-text-secondary"
                  >
                    {feedbackDate.format(new Date(createdAt))}
                  </time>
                </li>
              ),
            )}
          </ul>
        ) : (
          <p className="text-text-secondary">{adminCopy.noRecentModeration}</p>
        )}
      </Card>
    </div>
  );
}
