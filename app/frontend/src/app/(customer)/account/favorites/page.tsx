import { customerCopy } from '../../../../content/fa';
import { FavoritesPanel } from '../../../../features/customer/favorites-panel';
import { dashboardPage } from '../../../../features/customer/dashboard-feedback';

export const metadata = { title: customerCopy.favorites.title };

export default async function FavoritesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const { page } = await searchParams;
  return <FavoritesPanel page={dashboardPage(page)} />;
}
