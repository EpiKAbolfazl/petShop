'use client';

import Image from 'next/image';
import { useState, type ReactNode } from 'react';
import { StorefrontIcon } from './storefront-icon';

export function ProductImage({
  src,
  alt,
  sizes,
  isEager = false,
  fallback,
}: {
  src: string | null;
  alt: string;
  sizes: string;
  isEager?: boolean;
  fallback?: ReactNode;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (!src || failedSrc === src) {
    return (
      fallback ?? (
        <StorefrontIcon name="spark" className="storefront-image-placeholder" />
      )
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      fetchPriority={isEager ? 'high' : undefined}
      loading={isEager ? 'eager' : undefined}
      onError={() => setFailedSrc(src)}
    />
  );
}
