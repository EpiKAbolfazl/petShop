import { ApplicationError } from '../../shared/errors/application.error.ts';
import type { CatalogRepository } from './catalog.repository.ts';
import type { CategoryQuery, ProductQuery } from './catalog.validation.ts';

export class CatalogService {
  private readonly repository: CatalogRepository;

  constructor(repository: CatalogRepository) {
    this.repository = repository;
  }

  listCategories(query: CategoryQuery) {
    return this.repository.listCategories(query);
  }

  async getCategory(slug: string) {
    const category = await this.repository.findCategory(slug);
    if (!category)
      throw new ApplicationError(
        404,
        'CATEGORY_NOT_FOUND',
        'Category was not found.',
      );
    return category;
  }

  listProducts(query: ProductQuery) {
    return this.repository.listProducts(query);
  }

  async listCategoryProducts(
    slug: string,
    query: Omit<ProductQuery, 'category'>,
  ) {
    const category = await this.getCategory(slug);
    return this.repository.listProducts({ ...query, category: category.slug });
  }

  async getProduct(slug: string) {
    const product = await this.repository.findProduct(slug);
    if (!product)
      throw new ApplicationError(
        404,
        'PRODUCT_NOT_FOUND',
        'Product was not found.',
      );
    return product;
  }

  async listProductComments(slug: string, query: CategoryQuery) {
    const comments = await this.repository.listProductComments(slug, query);
    if (!comments)
      throw new ApplicationError(
        404,
        'PRODUCT_NOT_FOUND',
        'Product was not found.',
      );
    return comments;
  }

  async listRelatedProducts(slug: string, query: CategoryQuery) {
    const { id, category } = await this.getProduct(slug);
    return this.repository.listProducts(
      { ...query, sort: 'rating' },
      { productId: id, categoryId: category.id },
    );
  }
}
