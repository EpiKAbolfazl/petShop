import type { ReactNode } from 'react';
import { StorefrontIcon } from '../../features/storefront/storefront-icon';
import { Card } from '../ui/surfaces';

export function StatusPage({
  title,
  description,
  children,
  actions,
}: {
  title: string;
  description: string;
  children?: ReactNode;
  actions: ReactNode;
}) {
  return (
    <main className="page-container grid min-h-svh place-items-center py-8">
      <Card className="w-full max-w-lg space-y-4 px-4 py-8 text-center sm:px-8">
        <div
          aria-hidden="true"
          className="mx-auto grid size-14 place-items-center rounded-full bg-brand-secondary text-2xl"
        >
          <StorefrontIcon name="paw" className="size-7" />
        </div>
        <h1 className="text-2xl font-extrabold">{title}</h1>
        <p className="text-text-secondary">{description}</p>
        {children}
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          {actions}
        </div>
      </Card>
    </main>
  );
}
