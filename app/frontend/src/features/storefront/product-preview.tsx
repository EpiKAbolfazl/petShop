'use client';

import { useState, type ReactNode } from 'react';
import { Button, ButtonLink } from '../../components/ui/button';
import { Dialog } from '../../components/ui/modal';
import { homeCopy } from '../../content/fa';

export function ProductPreview({
  name,
  href,
  children,
}: {
  name: string;
  href: string;
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        variant="quiet"
        className="storefront-product-action"
        aria-label={homeCopy.previewLabel(name)}
        aria-haspopup="dialog"
        onClick={() => setIsOpen(true)}
      >
        {homeCopy.preview}
      </Button>
      {isOpen && (
        <Dialog
          title={name}
          description={homeCopy.quickPreview}
          isOpen={isOpen}
          onClose={() => setIsOpen(false)}
        >
          {children}
          <ButtonLink href={href} className="storefront-preview-action">
            {homeCopy.productDetails}
          </ButtonLink>
        </Dialog>
      )}
    </>
  );
}
