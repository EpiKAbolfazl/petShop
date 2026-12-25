import { CatalogLoading } from '../../../../features/storefront/catalog-loading';

export default function LoadingProducts() {
  return (
    <main className="page-container storefront-catalog storefront-route-loading">
      <CatalogLoading />
    </main>
  );
}
