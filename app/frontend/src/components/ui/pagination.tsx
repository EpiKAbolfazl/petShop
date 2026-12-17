import { uiCopy } from '../../content/fa';
import { ButtonLink } from './button';

const pageNumber = new Intl.NumberFormat('fa-IR', { useGrouping: false });

export function Pagination({
  page,
  totalPages,
  getHref,
}: {
  page: number;
  totalPages: number;
  getHref: (page: number) => string;
}) {
  if (totalPages < 2) return null;

  const currentPage = Math.max(1, Math.min(totalPages, page));
  const pages = [
    ...new Set([1, currentPage - 1, currentPage, currentPage + 1, totalPages]),
  ]
    .filter((number) => number >= 1 && number <= totalPages)
    .sort((left, right) => left - right);

  return (
    <nav aria-label={uiCopy.pagination}>
      <ul className="ui-pagination">
        {currentPage > 1 && (
          <li>
            <ButtonLink
              href={getHref(currentPage - 1)}
              variant="quiet"
              rel="prev"
            >
              {uiCopy.previousPage}
            </ButtonLink>
          </li>
        )}
        {pages.map((number, index) => {
          const previous = pages[index - 1];
          const label = pageNumber.format(number);

          return (
            <li key={number}>
              {previous !== undefined && number - previous > 1 && (
                <span aria-hidden="true">…</span>
              )}
              <ButtonLink
                href={getHref(number)}
                variant={number === currentPage ? 'primary' : 'secondary'}
                aria-label={uiCopy.page(label)}
                aria-current={number === currentPage ? 'page' : undefined}
              >
                {label}
              </ButtonLink>
            </li>
          );
        })}
        {currentPage < totalPages && (
          <li>
            <ButtonLink
              href={getHref(currentPage + 1)}
              variant="quiet"
              rel="next"
            >
              {uiCopy.nextPage}
            </ButtonLink>
          </li>
        )}
      </ul>
    </nav>
  );
}
