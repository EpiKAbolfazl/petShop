import Link from 'next/link';
import { homeCopy, storefrontCopy } from '../../content/fa';
import { SkipLink } from '../../components/layout/skip-link';
import { CartAccess, MobileNavigation } from './header-controls';
import { StorefrontIcon } from './storefront-icon';
import { StorefrontNavigation } from './storefront-navigation';

function StorefrontBrand() {
  return (
    <Link href="/" className="storefront-brand">
      <StorefrontIcon name="paw" />
      {storefrontCopy.title}
    </Link>
  );
}

export function StorefrontHeader() {
  return (
    <header className="storefront-header">
      <SkipLink target="storefront-main" />
      <div className="page-container storefront-header-bar">
        <MobileNavigation />
        <StorefrontBrand />
        <form
          className="storefront-search"
          action="/products"
          role="search"
          aria-label={homeCopy.search}
        >
          <input
            type="search"
            name="q"
            aria-label={homeCopy.search}
            placeholder={homeCopy.search}
            dir="auto"
            minLength={2}
            maxLength={100}
          />
          <button type="submit" aria-label={homeCopy.searchSubmit}>
            <StorefrontIcon name="search" />
          </button>
        </form>
        <div className="storefront-header-actions">
          <Link
            href="/account"
            className="ui-button ui-button--quiet storefront-icon-button"
            aria-label={storefrontCopy.account}
          >
            <StorefrontIcon name="account" />
          </Link>
          <CartAccess />
        </div>
      </div>
      <div className="storefront-desktop-menu">
        <div className="page-container">
          <StorefrontNavigation />
        </div>
      </div>
    </header>
  );
}

const footerGroups = [
  {
    title: homeCopy.categoryLinks,
    links: [
      { href: '/products', label: homeCopy.allProducts },
      { href: '/#food', label: homeCopy.food },
      { href: '/#accessories', label: homeCopy.accessories },
      { href: '/#apparel', label: homeCopy.apparel },
    ],
  },
  {
    title: homeCopy.services,
    links: [
      { href: '/#services', label: homeCopy.serviceTiles.support.title },
      { href: '/#offers', label: homeCopy.offers },
    ],
  },
  {
    title: homeCopy.support,
    links: [
      { href: '/#faq', label: homeCopy.guide },
      { href: '/#faq-delivery', label: homeCopy.delivery },
      { href: '/#faq-guarantee', label: homeCopy.guarantee },
      { href: '/#faq-returns', label: homeCopy.returns },
    ],
  },
];

export function StorefrontFooter() {
  return (
    <footer className="storefront-footer">
      <div className="page-container storefront-footer-inner">
        <div>
          <StorefrontBrand />
          <p>{storefrontCopy.description}</p>
        </div>
        <nav aria-label={homeCopy.footerNavigation}>
          {footerGroups.map(({ title, links }) => (
            <div key={title}>
              <h2>{title}</h2>
              <ul>
                {links.map(({ href, label }) => (
                  <li key={href}>
                    {href.startsWith('/#faq-') ? (
                      <a href={href}>{label}</a>
                    ) : (
                      <Link href={href}>{label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
    </footer>
  );
}
