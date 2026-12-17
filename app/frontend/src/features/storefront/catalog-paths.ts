export function productPath(slug: string, quantity = 1): `/products/${string}` {
  const product = encodeURIComponent(slug);
  return quantity > 1
    ? `/products/${product}?quantity=${quantity}`
    : `/products/${product}`;
}

export function categoryPath(slug: string): `/categories/${string}` {
  return `/categories/${encodeURIComponent(slug)}`;
}

export function parsePurchaseQuantity(value: string | string[] | undefined) {
  if (typeof value !== 'string' || !/^[1-9]\d{0,15}$/.test(value)) return;
  const quantity = Number(value);
  return Number.isSafeInteger(quantity) ? quantity : undefined;
}
