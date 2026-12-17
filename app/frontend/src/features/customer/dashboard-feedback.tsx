import type { ReactNode } from 'react';
import { Button, ButtonLink } from '../../components/ui/button';
import { Pagination } from '../../components/ui/pagination';
import { Card, Skeleton } from '../../components/ui/surfaces';
import { customerCopy, feedbackCopy } from '../../content/fa';
import { ApiError } from '../../lib/api/client';

export function DashboardTitle({ children }: { children: ReactNode }) {
  return <h1 className="text-2xl font-extrabold sm:text-3xl">{children}</h1>;
}

export function customerErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'IDENTIFIER_CONFLICT')
      return customerCopy.errors.conflict;
    if (error.code === 'ADDRESS_NOT_FOUND')
      return customerCopy.errors.addressMissing;
    if (error.code === 'PRODUCT_NOT_FOUND')
      return customerCopy.favorites.unavailable;
    if (error.code === 'VALIDATION_ERROR') return customerCopy.errors.invalid;
  }
  return feedbackCopy.error.description;
}

export function CustomerError({
  error,
  retry,
}: {
  error: unknown;
  retry?: () => void;
}) {
  return (
    <div className="space-y-2">
      <p role="alert" className="rounded-xl bg-surface-muted p-3 text-danger">
        {customerErrorMessage(error)}
      </p>
      {retry && (
        <Button variant="secondary" onClick={retry}>
          {feedbackCopy.error.retry}
        </Button>
      )}
    </div>
  );
}

export function CustomerLoading() {
  return (
    <Card role="status" className="space-y-3 p-5">
      <span className="sr-only">{feedbackCopy.loading}</span>
      <Skeleton className="h-6 w-40" />
      <Skeleton className="h-11 w-full" />
    </Card>
  );
}

export function DashboardPagination({
  page,
  totalPages,
  path,
}: {
  page: number;
  totalPages: number;
  path: string;
}) {
  const pageHref = (value: number) => dashboardPageHref(path, value);
  if (page > Math.max(1, totalPages)) {
    return (
      <ButtonLink href={pageHref(Math.max(1, totalPages))} variant="secondary">
        {customerCopy.backToList}
      </ButtonLink>
    );
  }
  return <Pagination page={page} totalPages={totalPages} getHref={pageHref} />;
}

export function dashboardPageHref(path: string, page: number) {
  return page === 1 ? path : `${path}?page=${page}`;
}

export function dashboardPage(value: string | string[] | undefined) {
  const page =
    typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : 1;
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}
