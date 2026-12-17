'use client';

import type { CustomerAddress, CustomerAddressInput } from '@petshop/contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Dialog } from '../../components/ui/modal';
import { Badge, Card } from '../../components/ui/surfaces';
import { customerCopy } from '../../content/fa';
import { AddressForm } from './address-form';
import { addressesKey } from './customer-api';
import {
  CustomerError,
  CustomerLoading,
  DashboardPagination,
  DashboardTitle,
} from './dashboard-feedback';
import { useCustomer } from './dashboard-shell';

const path = '/account/addresses';
const copy = customerCopy.addresses;

export function AddressesPanel({ page }: { page: number }) {
  const { api, client, userId } = useCustomer();
  const router = useRouter();
  const key = addressesKey(userId);
  const query = useQuery({
    queryKey: [...key, page],
    queryFn: () => api.listAddresses(page),
  });
  const [editor, setEditor] = useState<{ address: CustomerAddress | null }>();
  const [deleteTarget, setDeleteTarget] = useState<CustomerAddress>();
  const [notice, setNotice] = useState('');
  const refresh = () => client.invalidateQueries({ queryKey: key });

  const save = useMutation({
    mutationFn: ({
      address,
      input,
    }: {
      address: CustomerAddress | null;
      input: CustomerAddressInput;
    }) =>
      address ? api.updateAddress(address.id, input) : api.createAddress(input),
    async onSuccess(_result, { address }) {
      await refresh();
      setEditor(undefined);
      setNotice(copy.saved);
      if (!address && page !== 1) router.replace(path);
    },
  });
  const makeDefault = useMutation({
    mutationFn: api.makeDefaultAddress,
    async onSuccess() {
      await refresh();
      setNotice(copy.defaultChanged);
    },
  });
  const remove = useMutation({
    mutationFn: api.deleteAddress,
    async onSuccess() {
      await refresh();
      setDeleteTarget(undefined);
      setNotice(copy.deleted);
    },
  });

  function handleOpenForm(address: CustomerAddress | null) {
    save.reset();
    setNotice('');
    setEditor({ address });
  }

  const isBusy = save.isPending || makeDefault.isPending || remove.isPending;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <DashboardTitle>{copy.title}</DashboardTitle>
        <Button
          onClick={() => handleOpenForm(null)}
          disabled={isBusy || Boolean(editor)}
        >
          {copy.add}
        </Button>
      </div>
      <p className="text-text-secondary">{copy.description}</p>
      {notice && (
        <p role="status" className="text-success">
          {notice}
        </p>
      )}
      {editor && (
        <AddressForm
          key={editor.address?.id ?? 'new'}
          address={editor.address}
          error={save.error}
          isPending={save.isPending}
          onCancel={() => setEditor(undefined)}
          onSave={(input) => save.mutate({ address: editor.address, input })}
        />
      )}
      {query.isPending ? (
        <CustomerLoading />
      ) : query.isError ? (
        <CustomerError error={query.error} retry={() => void query.refetch()} />
      ) : (
        <>
          {query.data.meta?.totalItems === 0 && (
            <Card className="p-5">{copy.empty}</Card>
          )}
          <ul className="grid gap-3 xl:grid-cols-2">
            {query.data.data.map((address) => (
              <li key={address.id}>
                <Card className="flex h-full flex-col gap-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-bold break-words">
                      {address.label ?? address.recipientName}
                    </h2>
                    {address.isDefault && (
                      <Badge tone="success">{copy.default}</Badge>
                    )}
                  </div>
                  <p className="break-words">
                    {address.province}، {address.city}، {address.postalAddress}
                  </p>
                  <p className="text-sm break-words text-text-secondary">
                    {address.recipientName} ·{' '}
                    <bdi dir="ltr">{address.mobile}</bdi> ·{' '}
                    <bdi dir="ltr">{address.postalCode}</bdi>
                  </p>
                  <div className="mt-auto flex flex-wrap gap-1">
                    <Button
                      variant="quiet"
                      disabled={isBusy}
                      onClick={() => handleOpenForm(address)}
                    >
                      {copy.edit}
                    </Button>
                    {!address.isDefault && (
                      <Button
                        variant="quiet"
                        disabled={isBusy}
                        onClick={() => {
                          setNotice('');
                          makeDefault.mutate(address.id);
                        }}
                      >
                        {copy.makeDefault}
                      </Button>
                    )}
                    <Button
                      variant="quiet"
                      className="text-danger"
                      disabled={isBusy}
                      onClick={() => {
                        remove.reset();
                        setNotice('');
                        setDeleteTarget(address);
                      }}
                    >
                      {copy.delete}
                    </Button>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
          <DashboardPagination
            page={page}
            totalPages={query.data.meta?.totalPages ?? 0}
            path={path}
          />
        </>
      )}
      {makeDefault.isError && <CustomerError error={makeDefault.error} />}
      <Dialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (!remove.isPending) setDeleteTarget(undefined);
        }}
        title={copy.delete}
        {...(deleteTarget
          ? {
              description: copy.deleteConfirm(
                deleteTarget.label ?? deleteTarget.recipientName,
              ),
            }
          : {})}
      >
        {remove.isError && <CustomerError error={remove.error} />}
        <Button
          className="mt-3"
          disabled={remove.isPending}
          onClick={() => {
            if (deleteTarget) remove.mutate(deleteTarget.id);
          }}
        >
          {remove.isPending ? copy.deleting : copy.delete}
        </Button>
      </Dialog>
    </div>
  );
}
