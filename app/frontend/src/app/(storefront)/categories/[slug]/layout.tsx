import type { ReactNode } from 'react';
import { requireCatalogCategory } from '../../../../features/storefront/catalog-resource';

export default async function CategoryLayout({
  params,
  children,
}: {
  params: Promise<{ slug: string }>;
  children: ReactNode;
}) {
  await requireCatalogCategory((await params).slug);
  return children;
}
