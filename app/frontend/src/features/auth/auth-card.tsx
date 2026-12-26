import Link from 'next/link';
import type { ReactNode } from 'react';
import { SectionLayout } from '../../components/layout/section-layout';
import { Card } from '../../components/ui/surfaces';
import { storefrontCopy } from '../../content/fa';
import { StorefrontIcon } from '../storefront/storefront-icon';

export function AuthPageLayout({ children }: { children: ReactNode }) {
  return (
    <SectionLayout>
      <main className="grid min-h-svh content-start justify-items-center gap-5 py-6 sm:content-center sm:gap-7 sm:py-10">
        <Link
          href="/"
          aria-label={storefrontCopy.home}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand-secondary px-4 font-extrabold"
        >
          <StorefrontIcon name="paw" className="size-5" />
          {storefrontCopy.title}
        </Link>
        {children}
      </main>
    </SectionLayout>
  );
}

export function AuthCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string | undefined;
  children: ReactNode;
}) {
  return (
    <Card className="w-full max-w-lg space-y-5 border-t-4 border-t-brand-primary p-4 sm:space-y-6 sm:p-8">
      <header className="space-y-2">
        <h1 className="text-2xl leading-tight font-extrabold sm:text-3xl">
          {title}
        </h1>
        {description && <p className="text-text-secondary">{description}</p>}
      </header>
      {children}
    </Card>
  );
}
