export function adminPageNumber(value: unknown) {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return;
  const page = Number(value);
  if (Number.isSafeInteger(page) && page > 0) return page;
}

export function adminListSearch(
  value: string,
  pathname: string,
  keys: readonly string[],
) {
  if (!value.startsWith(`${pathname}?`) || value.includes('#')) return;
  const params = new URLSearchParams(value.slice(pathname.length + 1));
  const allowed = new Set(keys);
  for (const name of params.keys()) {
    if (!allowed.delete(name)) return;
  }
  return params;
}
