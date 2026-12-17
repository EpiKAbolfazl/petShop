'use client';

import { useEffect, useState } from 'react';
import { Button, ButtonLink } from '../../components/ui/button';
import { Drawer } from '../../components/ui/modal';
import { homeCopy } from '../../content/fa';
import { useSession } from '../auth/auth-session';
import { useCart } from '../commerce/commerce-api';
import { commerceNumber } from '../commerce/commerce-feedback';
import { StorefrontIcon } from './storefront-icon';
import { StorefrontNavigation } from './storefront-navigation';

export function MobileNavigation() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    const desktop = window.matchMedia('(min-width: 1024px)');
    function handleViewportChange(event: MediaQueryListEvent) {
      if (event.matches) setIsOpen(false);
    }

    desktop.addEventListener('change', handleViewportChange);
    return () => desktop.removeEventListener('change', handleViewportChange);
  }, [isOpen]);

  function handleClose() {
    setIsOpen(false);
  }

  return (
    <div className="storefront-mobile-menu">
      <Button
        variant="quiet"
        className="storefront-icon-button"
        aria-label={homeCopy.mobileNavigation}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(true)}
      >
        <StorefrontIcon name="menu" />
      </Button>
      <Drawer
        title={homeCopy.mobileNavigation}
        isOpen={isOpen}
        onClose={handleClose}
      >
        <StorefrontNavigation onNavigate={handleClose} />
      </Drawer>
    </div>
  );
}

export function CartAccess() {
  const { data: session } = useSession();
  const cart = useCart(
    session?.user.role === 'customer' ? session.user.id : undefined,
  );
  const count = cart.data?.itemCount;
  return (
    <ButtonLink
      variant="quiet"
      className="storefront-icon-button storefront-cart"
      aria-label={
        count === undefined
          ? homeCopy.cart
          : homeCopy.cartCount(commerceNumber.format(count))
      }
      href="/cart"
    >
      <StorefrontIcon name="cart" />
      {count !== undefined && count > 0 && (
        <span className="storefront-cart-count" aria-hidden="true">
          {count > 99
            ? commerceNumber.format(99) + '+'
            : commerceNumber.format(count)}
        </span>
      )}
    </ButtonLink>
  );
}
