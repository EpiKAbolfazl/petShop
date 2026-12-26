import type {
  CatalogCategory,
  CatalogProductQuery,
  CatalogSort,
} from '@petshop/contracts';
import { useId, type ComponentProps } from 'react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { catalogCopy, homeCopy } from '../../content/fa';
import { StorefrontIcon } from './storefront-icon';

const numberFormat = new Intl.NumberFormat('fa-IR');

export const catalogSortOptions = {
  newest: catalogCopy.newest,
  'price-asc': catalogCopy.priceAscending,
  'price-desc': catalogCopy.priceDescending,
  rating: catalogCopy.highestRated,
} satisfies Record<CatalogSort, string>;

function FilterSelect({
  label,
  ...props
}: ComponentProps<'select'> & { label: string }) {
  const id = useId();
  return (
    <div className="ui-field">
      <label htmlFor={id}>{label}</label>
      <select {...props} id={id} className="ui-input" />
    </div>
  );
}

function categoryOptions(categories: CatalogCategory[]) {
  const byParent = new Map<string | null, CatalogCategory[]>();
  for (const category of categories) {
    const siblings = byParent.get(category.parentId) ?? [];
    siblings.push(category);
    byParent.set(category.parentId, siblings);
  }

  function list(
    parentId: string | null,
    ancestors: string[],
  ): { slug: string; label: string }[] {
    return (byParent.get(parentId) ?? []).flatMap((category) => {
      const path = [...ancestors, category.name];
      return [
        { slug: category.slug, label: path.join(' / ') },
        ...list(category.id, path),
      ];
    });
  }

  return list(null, []);
}

export function CatalogFilters({
  filters,
  categories,
  action,
  hasInvalidFilters,
}: {
  filters: CatalogProductQuery;
  categories: CatalogCategory[] | undefined;
  action: string;
  hasInvalidFilters: boolean;
}) {
  const options = categoryOptions(categories ?? []);
  const selectedCategory = options.find(
    ({ slug }) => slug.toLowerCase() === filters.category?.toLowerCase(),
  );
  const rating = Number.isFinite(filters.minRating)
    ? filters.minRating
    : undefined;
  const activeCount = [
    filters.category,
    filters.availability,
    filters.minPrice,
    filters.maxPrice,
    filters.minRating,
  ].filter((value) => value !== undefined).length;

  return (
    <form
      className="storefront-catalog-filters ui-card"
      action={action}
      method="get"
      aria-label={catalogCopy.filters}
    >
      {filters.featured && <input type="hidden" name="featured" value="1" />}
      <div className="storefront-catalog-fields">
        <Input
          label={homeCopy.search}
          type="search"
          name="q"
          dir="auto"
          defaultValue={filters.q}
          maxLength={100}
          minLength={2}
        />
        <FilterSelect
          label={catalogCopy.sort}
          name="sort"
          defaultValue={filters.sort ?? 'newest'}
        >
          {Object.entries(catalogSortOptions).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </FilterSelect>
      </div>
      <details
        className="storefront-catalog-disclosure"
        open={hasInvalidFilters}
      >
        <summary>
          <StorefrontIcon name="filter" />
          {catalogCopy.advancedFilters}
          {activeCount > 0 && (
            <span className="ui-badge">
              {catalogCopy.activeFilters(numberFormat.format(activeCount))}
            </span>
          )}
          <StorefrontIcon name="down" />
        </summary>
        <div className="storefront-catalog-advanced-fields">
          {categories && (
            <FilterSelect
              label={catalogCopy.category}
              name="category"
              defaultValue={selectedCategory?.slug ?? filters.category ?? ''}
            >
              <option value="">{catalogCopy.allCategories}</option>
              {!selectedCategory && filters.category && (
                <option value={filters.category}>{filters.category}</option>
              )}
              {options.map(({ slug, label }) => (
                <option key={slug} value={slug}>
                  {label}
                </option>
              ))}
            </FilterSelect>
          )}
          <FilterSelect
            label={catalogCopy.availability}
            name="availability"
            defaultValue={filters.availability ?? ''}
          >
            <option value="">{catalogCopy.allAvailability}</option>
            <option value="in-stock">{catalogCopy.inStock}</option>
            <option value="out-of-stock">{catalogCopy.outOfStock}</option>
          </FilterSelect>
          <Input
            label={catalogCopy.minPrice}
            inputMode="numeric"
            name="minPrice"
            dir="ltr"
            defaultValue={filters.minPrice}
            maxLength={19}
          />
          <Input
            label={catalogCopy.maxPrice}
            inputMode="numeric"
            name="maxPrice"
            dir="ltr"
            defaultValue={filters.maxPrice}
            maxLength={19}
          />
          <Input
            label={catalogCopy.minRating}
            inputMode="decimal"
            name="minRating"
            dir="ltr"
            defaultValue={rating}
          />
        </div>
      </details>
      <Button className="storefront-catalog-apply" type="submit">
        {catalogCopy.applyFilters}
      </Button>
    </form>
  );
}
