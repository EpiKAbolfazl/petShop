'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, ButtonLink } from '../../components/ui/button';
import { customerCopy, feedbackCopy, productCopy } from '../../content/fa';
import { authHref } from '../auth/auth-form-data';
import { useSession } from '../auth/auth-session';
import { productPath } from '../storefront/catalog-paths';
import { StorefrontIcon } from '../storefront/storefront-icon';
import { customerApi, favoriteKey, favoritePagesKey } from './customer-api';
import { customerErrorMessage } from './dashboard-feedback';

function FavoriteHeart({ isFavorite = false }: { isFavorite?: boolean }) {
  return (
    <StorefrontIcon
      name="heart"
      className={`stroke-current stroke-2 [stroke-linejoin:round] ${isFavorite ? 'text-danger' : 'fill-none'}`}
    />
  );
}

export function ProductFavorite({
  productId,
  slug,
}: {
  productId: string;
  slug: string;
}) {
  const session = useSession();
  if (session.isError) {
    return (
      <Button
        variant="secondary"
        aria-label={feedbackCopy.error.retry}
        title={feedbackCopy.error.retry}
        onClick={() => void session.refetch()}
      >
        <FavoriteHeart />
      </Button>
    );
  }
  if (session.isPending)
    return (
      <Button
        variant="secondary"
        aria-label={productCopy.favorite}
        disabled
        aria-busy
      >
        <FavoriteHeart />
      </Button>
    );
  if (session.data === null) {
    return (
      <ButtonLink
        variant="secondary"
        aria-label={productCopy.favorite}
        title={productCopy.favorite}
        href={authHref('/login', productPath(slug))}
      >
        <FavoriteHeart />
      </ButtonLink>
    );
  }
  if (session.data.user.role !== 'customer') return null;
  return (
    <FavoriteControl
      key={session.data.user.id}
      userId={session.data.user.id}
      productId={productId}
    />
  );
}

function FavoriteControl({
  productId,
  userId,
}: {
  productId: string;
  userId: string;
}) {
  const client = useQueryClient();
  const api = customerApi(client, userId);
  const key = favoriteKey(userId, productId);
  const favorite = useQuery({
    queryKey: key,
    queryFn: () => api.getFavorite(productId),
  });
  const change = useMutation({
    mutationFn: (isFavorite: boolean) => api.setFavorite(productId, isFavorite),
    async onSuccess(state) {
      client.setQueryData(key, state);
      await client.invalidateQueries({
        queryKey: favoritePagesKey(userId),
      });
    },
  });

  const isFavorite = favorite.data?.isFavorite ?? false;
  const error = change.error ?? favorite.error;
  const isPending = favorite.isPending || change.isPending;
  const action = favorite.isError
    ? feedbackCopy.error.retry
    : isFavorite
      ? customerCopy.favorites.remove
      : productCopy.favorite;
  return (
    <>
      <Button
        variant="secondary"
        aria-label={favorite.isError ? action : customerCopy.favorites.title}
        aria-pressed={favorite.isError ? undefined : isFavorite}
        aria-busy={isPending}
        title={action}
        disabled={isPending}
        onClick={() => {
          if (favorite.isError) void favorite.refetch();
          else change.mutate(!isFavorite);
        }}
      >
        <FavoriteHeart isFavorite={isFavorite} />
      </Button>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {customerErrorMessage(error)}
        </p>
      )}
      {change.isSuccess && (
        <p role="status" className="sr-only">
          {change.data.isFavorite
            ? customerCopy.favorites.added
            : customerCopy.favorites.removed}
        </p>
      )}
    </>
  );
}
