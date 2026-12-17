import type { ReactNode } from 'react';
import { requireCatalogProduct } from '../../../../features/storefront/catalog-resource';

export default async function ProductLayout({
  params,
  children,
}: {
  params: Promise<{ slug: string }>;
  children: ReactNode;
}) {
  // Resolve visibility before the segment's loading UI can start streaming.
  await requireCatalogProduct((await params).slug);
  return children;
}
