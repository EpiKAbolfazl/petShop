import { homeCopy } from '../../../content/fa';
import { CartPanel } from '../../../features/commerce/cart-panel';

export const metadata = { title: homeCopy.cart, robots: { index: false } };

export default function CartPage() {
  return (
    <main className="page-container space-y-5 py-5 sm:py-8">
      <h1 className="text-2xl font-extrabold sm:text-3xl">{homeCopy.cart}</h1>
      <CartPanel />
    </main>
  );
}
