import type { ReactNode } from 'react';
import {
  StorefrontFooter,
  StorefrontHeader,
} from '../../features/storefront/storefront-shell';
import '../../styles/storefront.css';

export default function StorefrontLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="storefront">
      <StorefrontHeader />
      <div id="storefront-main" tabIndex={-1}>
        {children}
      </div>
      <StorefrontFooter />
    </div>
  );
}
