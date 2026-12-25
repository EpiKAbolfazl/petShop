import type { CatalogCategory } from '@petshop/contracts';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import faqImage from '../../../public/images/home/faq.webp';
import heroPets from '../../../public/images/home/hero-pets.webp';
import { Accordion } from '../../components/ui/accordion';
import { ButtonLink } from '../../components/ui/button';
import { catalogCopy, homeCopy } from '../../content/fa';
import { categoryPath } from './catalog-paths';
import { categoryImage, homeImage } from './home-media';
import { StorefrontIcon } from './storefront-icon';

export function StorefrontHero() {
  return (
    <section className="storefront-hero" aria-labelledby="home-title">
      <svg
        className="storefront-hero-wave"
        viewBox="0 0 1440 80"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <path
          fill="currentColor"
          d="M0 31C182 2 288 77 484 55s312-49 472-12 230 20 359-1c45-7 85-7 125 0v38H0Z"
        />
      </svg>
      <div className="page-container storefront-hero-inner">
        <div className="storefront-hero-copy">
          <StorefrontIcon name="spark" className="storefront-hero-spark" />
          <h1 id="home-title">
            {homeCopy.hero.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </h1>
          <ButtonLink
            href="/products"
            variant="secondary"
            className="storefront-hero-action"
          >
            {homeCopy.viewProducts} <StorefrontIcon name="left" />
          </ButtonLink>
        </div>
        <div className="storefront-hero-media">
          <Image
            src={heroPets}
            alt={homeCopy.heroImage}
            sizes="(min-width: 1440px) 794px, (min-width: 768px) 56vw, min(38rem, calc(100vw - clamp(2rem, 6.25vw, 3rem)))"
            fetchPriority="high"
            loading="eager"
          />
        </div>
      </div>
    </section>
  );
}

export function HomeSection({
  id,
  title,
  action,
  children,
}: {
  id: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`}>
      <div className="storefront-section-header">
        <h2 id={`${id}-title`} className="storefront-section-title">
          <StorefrontIcon name="spark" />
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function OffersSection() {
  return (
    <HomeSection id="offers" title={homeCopy.offers}>
      <p className="storefront-catalog-empty ui-card">
        {catalogCopy.emptyOffers}
      </p>
    </HomeSection>
  );
}

export function CategorySection({
  categories,
}: {
  categories: CatalogCategory[];
}) {
  return (
    <HomeSection id="categories" title={homeCopy.categories}>
      {categories.length > 0 ? (
        <ul className="storefront-category-grid">
          {categories.map((category) => {
            const image = categoryImage(category.slug);
            return (
              <li key={category.id}>
                <Link
                  href={categoryPath(category.slug)}
                  className="storefront-category"
                >
                  {image && (
                    <Image
                      src={image}
                      alt=""
                      fill
                      sizes="(min-width: 1320px) 228px, (min-width: 768px) 18vw, (min-width: 448px) 155px, 35vw"
                    />
                  )}
                  <span>{category.name}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="storefront-catalog-empty ui-card">
          {catalogCopy.emptyCategories}
        </p>
      )}
    </HomeSection>
  );
}

const serviceTiles = ['delivery', 'support', 'shopping', 'food'] as const;

export function ServicesSection() {
  return (
    <HomeSection id="services" title={homeCopy.services}>
      <ul className="storefront-service-grid">
        {serviceTiles.map((service) => (
          <li
            key={service}
            className={`storefront-service storefront-service--${service}`}
          >
            <div>
              <h3>{homeCopy.serviceTiles[service].title}</h3>
              <p>{homeCopy.serviceTiles[service].description}</p>
            </div>
            <div className="storefront-service-image">
              <Image
                src={homeImage(`service-${service}`)}
                alt=""
                fill
                sizes="(min-width: 1024px) 220px, 36vw"
              />
            </div>
          </li>
        ))}
      </ul>
    </HomeSection>
  );
}

export function FaqSection() {
  return (
    <HomeSection id="faq" title={homeCopy.faq}>
      <div className="storefront-faq">
        <Accordion
          items={homeCopy.faqItems}
          name="storefront-faq"
          idPrefix="faq"
        />
        <Image
          src={faqImage}
          alt=""
          width={840}
          height={822}
          sizes="clamp(6.5rem, 15vw, 13rem)"
          className="storefront-faq-image"
        />
      </div>
    </HomeSection>
  );
}
