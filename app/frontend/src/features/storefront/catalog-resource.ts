import { notFound } from 'next/navigation';
import { getCatalogCategory, getCatalogProduct } from './catalog-api';

export async function requireCatalogProduct(slug: string) {
  const product = await getCatalogProduct(slug);
  if (!product) notFound();
  return product;
}

export async function requireCatalogCategory(slug: string) {
  const category = await getCatalogCategory(slug);
  if (!category) notFound();
  return category;
}
