'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { homeCopy } from '../../content/fa';

const mainLinks = [
  { href: '/', label: homeCopy.home },
  { href: '/products', label: homeCopy.allProducts },
  { href: '/#food', label: homeCopy.food },
  { href: '/#accessories', label: homeCopy.accessories },
  { href: '/products?category=care', label: homeCopy.care },
  { href: '/#offers', label: homeCopy.offers },
  { href: '/#faq', label: homeCopy.guide },
];

export function StorefrontNavigation({
  onNavigate,
}: {
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <nav aria-label={homeCopy.primaryNavigation} className="storefront-nav">
      <ul>
        {mainLinks.map(({ href, label }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={href === pathname ? 'page' : undefined}
              {...(onNavigate && { onClick: onNavigate })}
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
