'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, ButtonLink } from '../../components/ui/button';
import { Card } from '../../components/ui/surfaces';
import { customerCopy, storefrontCopy } from '../../content/fa';
import { ProductCard } from '../storefront/product-card';
import { favoriteKey, favoritePagesKey } from './customer-api';
import {
  CustomerError,
  CustomerLoading,
  DashboardPagination,
  DashboardTitle,
} from './dashboard-feedback';
import { useCustomer } from './dashboard-shell';

const copy = customerCopy.favorites;

export function FavoritesPanel({ page }: { page: number }) {
  const { api, client, userId } = useCustomer();
  const key = favoritePagesKey(userId);
  const query = useQuery({
    queryKey: [...key, page],
    queryFn: () => api.listFavorites(page),
  });
  const [notice, setNotice] = useState('');
  const remove = useMutation({
    mutationFn: (id: string) => api.setFavorite(id, false),
    async onSuccess(state, id) {
      client.setQueryData(favoriteKey(userId, id), state);
      await client.invalidateQueries({ queryKey: key });
      setNotice(copy.removed);
    },
  });

  return (
    <div className="space-y-4">
      <DashboardTitle>{copy.title}</DashboardTitle>
      {notice && (
        <p role="status" className="text-success">
          {notice}
        </p>
      )}
      {remove.isError && <CustomerError error={remove.error} />}
      {query.isPending ? (
        <CustomerLoading />
      ) : query.isError ? (
        <CustomerError error={query.error} retry={() => void query.refetch()} />
      ) : (
        <>
          {query.data.meta?.totalItems === 0 && (
            <Card className="space-y-3 p-5">
              <p>{copy.empty}</p>
              <ButtonLink href="/products" variant="secondary">
                {storefrontCopy.products}
              </ButtonLink>
            </Card>
          )}
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {query.data.data.map(({ productId, product }) => (
              <li key={productId} className="flex min-w-0 flex-col gap-2">
                {product ? (
                  <ProductCard product={product} headingLevel={2} />
                ) : (
                  <Card className="grid min-h-32 flex-1 place-content-center p-4 text-text-secondary">
                    {copy.unavailable}
                  </Card>
                )}
                <Button
                  variant="secondary"
                  disabled={remove.isPending}
                  onClick={() => {
                    setNotice('');
                    remove.mutate(productId);
                  }}
                >
                  {remove.isPending && remove.variables === productId
                    ? customerCopy.saving
                    : copy.remove}
                </Button>
              </li>
            ))}
          </ul>
          <DashboardPagination
            page={page}
            totalPages={query.data.meta?.totalPages ?? 0}
            path="/account/favorites"
          />
        </>
      )}
    </div>
  );
}
