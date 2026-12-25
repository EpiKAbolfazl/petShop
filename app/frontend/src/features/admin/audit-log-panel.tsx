'use client';
import { useQuery } from '@tanstack/react-query';
import { adminOperationsCopy as copy } from '../../content/fa';
import { DashboardTitle } from '../customer/dashboard-feedback';
import { adminKey } from './admin-api';
import { useAdmin } from './admin-shell';
import type { OperationsFilters } from './operations-filters';
import {
  formatDateTime,
  OperationFilters,
  OperationsResults,
  OperationsTable,
} from './operations-ui';

export function AuditLogPanel({ filters }: { filters: OperationsFilters }) {
  const { api, userId } = useAdmin();
  const query = useQuery({
    queryKey: [...adminKey(userId), 'audit-logs', filters],
    queryFn: ({ signal }) => api.auditLogs(filters, signal),
  });
  return (
    <div className="space-y-4">
      <DashboardTitle>{copy['audit-logs']}</DashboardTitle>
      <p className="text-text-secondary">{copy.auditReadOnly}</p>
      <OperationFilters section="audit-logs" filters={filters} />
      <OperationsResults
        section="audit-logs"
        filters={filters}
        isPending={query.isPending}
        error={query.error}
        retry={() => void query.refetch()}
        meta={query.data?.meta}
      >
        <OperationsTable
          title={copy['audit-logs']}
          items={query.data?.data ?? []}
          columns={[
            {
              label: copy.auditAction,
              render: (row) => (
                <>
                  <p className="font-semibold">
                    {copy.auditActions[
                      row.action as keyof typeof copy.auditActions
                    ] ?? row.action}
                  </p>
                  <bdi className="text-xs text-text-secondary">
                    {row.action}
                  </bdi>
                </>
              ),
            },
            {
              label: copy.actor,
              render: (row) => <bdi>{row.actorId ?? copy.noValue}</bdi>,
            },
            {
              label: copy.resource,
              render: (row) => (
                <>
                  <bdi>{row.resourceType}</bdi>
                  <p className="text-sm">
                    <bdi>{row.resourceId ?? copy.noValue}</bdi>
                  </p>
                </>
              ),
            },
            {
              label: copy.requestId,
              render: (row) => <bdi>{row.requestId ?? copy.noValue}</bdi>,
            },
            {
              label: copy.date,
              render: (row) => (
                <time dateTime={row.createdAt}>
                  {formatDateTime(row.createdAt)}
                </time>
              ),
            },
          ]}
        />
      </OperationsResults>
    </div>
  );
}
