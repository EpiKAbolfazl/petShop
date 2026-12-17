import { checkoutCopy } from '../../../content/fa';
import { CheckoutPanel } from '../../../features/commerce/checkout-panel';

export const metadata = { title: checkoutCopy.title, robots: { index: false } };

export default function CheckoutPage() {
  return (
    <main className="page-container space-y-5 py-5 sm:py-8">
      <h1 className="text-2xl font-extrabold sm:text-3xl">
        {checkoutCopy.title}
      </h1>
      <CheckoutPanel />
    </main>
  );
}
