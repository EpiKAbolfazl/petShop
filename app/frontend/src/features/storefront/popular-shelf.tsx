'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from '../../components/ui/button';
import { homeCopy } from '../../content/fa';
import { StorefrontIcon } from './storefront-icon';

export function PopularShelf({ children }: { children: ReactNode }) {
  const rail = useRef<HTMLUListElement>(null);
  const railId = useId();
  const [canGoBack, setCanGoBack] = useState(false);
  const [canGoForward, setCanGoForward] = useState(true);

  function updateControls(list: HTMLUListElement) {
    const offset = Math.abs(list.scrollLeft);
    setCanGoBack(offset > 1);
    setCanGoForward(offset < list.scrollWidth - list.clientWidth - 1);
  }

  useEffect(() => {
    const list = rail.current;
    if (!list) return;

    const observer = new ResizeObserver(() => updateControls(list));
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  function handlePage(direction: -1 | 1) {
    const list = rail.current;
    if (!list) return;

    list.scrollBy({
      left: -direction * list.clientWidth,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  }

  return (
    <section id="popular" aria-labelledby="popular-title">
      <div className="storefront-section-header">
        <h2 id="popular-title" className="storefront-section-title">
          <StorefrontIcon name="spark" />
          {homeCopy.popular}
        </h2>
        <div className="storefront-shelf-controls">
          <Button
            variant="secondary"
            aria-label={homeCopy.previousProducts}
            aria-controls={railId}
            disabled={!canGoBack}
            onClick={() => handlePage(-1)}
          >
            <StorefrontIcon name="right" />
          </Button>
          <Button
            variant="secondary"
            aria-label={homeCopy.nextProducts}
            aria-controls={railId}
            disabled={!canGoForward}
            onClick={() => handlePage(1)}
          >
            <StorefrontIcon name="left" />
          </Button>
        </div>
      </div>
      <ul
        ref={rail}
        id={railId}
        className="storefront-product-grid storefront-shelf-rail"
        onScroll={(event) => updateControls(event.currentTarget)}
      >
        {children}
      </ul>
    </section>
  );
}
