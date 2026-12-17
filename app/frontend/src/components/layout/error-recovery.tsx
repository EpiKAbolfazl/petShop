'use client';

import { feedbackCopy, storefrontCopy } from '../../content/fa';
import { ApiError } from '../../lib/api/client';
import { Button, ButtonLink } from '../ui/button';
import { StatusPage } from './status-page';

export type ErrorRecoveryProps = { error: unknown; retry: () => void };

export function ErrorRecovery({ error, retry }: ErrorRecoveryProps) {
  const { title, description, requestId, reference } = feedbackCopy.error;
  const apiRequestId = error instanceof ApiError ? error.requestId : null;
  const digest =
    typeof error === 'object' &&
    error !== null &&
    'digest' in error &&
    typeof error.digest === 'string'
      ? error.digest
      : null;
  const trackingId = apiRequestId || digest;

  return (
    <StatusPage
      title={title}
      description={description}
      actions={
        <>
          <Button onClick={retry}>{feedbackCopy.error.retry}</Button>
          <ButtonLink href="/" variant="secondary">
            {storefrontCopy.home}
          </ButtonLink>
        </>
      }
    >
      {trackingId && (
        <p className="text-sm wrap-anywhere text-text-secondary">
          {apiRequestId ? requestId : reference}{' '}
          <bdi dir="ltr">{trackingId}</bdi>
        </p>
      )}
    </StatusPage>
  );
}
