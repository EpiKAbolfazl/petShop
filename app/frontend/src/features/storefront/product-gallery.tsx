'use client';

import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { productCopy } from '../../content/fa';
import { ProductImage } from './product-image';

const pictureNumber = new Intl.NumberFormat('fa-IR', { useGrouping: false });

export function ProductGallery({
  images,
}: {
  images: readonly { src: string; alt: string }[];
}) {
  const [selected, setSelected] = useState(0);
  const image = images[selected];

  return (
    <section
      className="storefront-gallery ui-card"
      aria-label={productCopy.gallery}
    >
      <div className="storefront-gallery-image">
        <ProductImage
          src={image?.src ?? null}
          alt={image?.alt ?? ''}
          sizes="(min-width: 1280px) 600px, (min-width: 768px) 53vw, 92vw"
          isEager
        />
      </div>
      {!image && (
        <p className="storefront-product-meta">{productCopy.noImage}</p>
      )}
      {images.length > 1 && (
        <ul className="storefront-gallery-thumbnails">
          {images.map(({ src }, index) => (
            <li key={src}>
              <Button
                variant="quiet"
                className="storefront-gallery-thumbnail"
                aria-label={productCopy.galleryImage(
                  pictureNumber.format(index + 1),
                )}
                aria-pressed={selected === index}
                onClick={() => setSelected(index)}
              >
                <ProductImage src={src} alt="" sizes="64px" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
