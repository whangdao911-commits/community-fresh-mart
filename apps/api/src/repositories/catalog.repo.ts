import type { ProductStatus } from '@fresh/shared';

export interface CategoryRow {
  id: number;
  name: string;
  icon_url: string | null;
  sort_order: number;
  is_active: number;
  show_on_home: number;
}

export interface ProductRow {
  id: number;
  category_id: number;
  category_name: string;
  name: string;
  subtitle: string | null;
  cover_image: string;
  gallery_images: string;
  description: string | null;
  status: ProductStatus;
  sales_count: number;
  sort_order: number;
}

export interface ProductSkuRow {
  id: number;
  product_id: number;
  sku_code: string | null;
  spec_name: string;
  price_cents: number;
  original_price_cents: number | null;
  stock: number;
  low_stock_threshold: number;
  is_active: number;
}

export interface SkuWithProductRow extends ProductSkuRow {
  product_name: string;
  product_status: ProductStatus;
  product_deleted_at: string | null;
  cover_image: string;
}

export class CatalogRepository {
  constructor(private readonly db: D1Database) {}

  async listActiveCategories(): Promise<CategoryRow[]> {
    const res = await this.db
      .prepare(
        'SELECT id, name, icon_url, sort_order, is_active, show_on_home FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC',
      )
      .all<CategoryRow>();
    return res.results;
  }

  async listHomeCategories(limit = 10): Promise<CategoryRow[]> {
    const res = await this.db
      .prepare(
        'SELECT id, name, icon_url, sort_order, is_active, show_on_home FROM categories WHERE is_active = 1 AND show_on_home = 1 ORDER BY sort_order ASC, id ASC LIMIT ?',
      )
      .bind(limit)
      .all<CategoryRow>();
    return res.results;
  }

  async listOnSaleProducts(params: {
    categoryId?: number;
    keyword?: string;
    sort?: 'default' | 'sales' | 'price_asc' | 'price_desc';
    limit: number;
    offset: number;
  }): Promise<{ products: ProductRow[]; skus: ProductSkuRow[]; total: number }> {
    const conditions: string[] = ["p.status = 'ON_SALE'", 'p.deleted_at IS NULL', 'c.is_active = 1'];
    const bindings: unknown[] = [];

    if (params.categoryId) {
      conditions.push('p.category_id = ?');
      bindings.push(params.categoryId);
    }

    if (params.keyword && params.keyword.trim()) {
      const like = `%${params.keyword.trim()}%`;
      conditions.push('(p.name LIKE ? OR p.subtitle LIKE ?)');
      bindings.push(like, like);
    }

    const whereSql = conditions.join(' AND ');

    let orderBySql = 'p.sort_order ASC, p.sales_count DESC, p.id ASC';
    if (params.sort === 'sales') {
      orderBySql = 'p.sales_count DESC, p.id ASC';
    } else if (params.sort === 'price_asc') {
      orderBySql =
        '(SELECT MIN(s.price_cents) FROM product_skus s WHERE s.product_id = p.id AND s.is_active = 1) ASC, p.id ASC';
    } else if (params.sort === 'price_desc') {
      orderBySql =
        '(SELECT MIN(s.price_cents) FROM product_skus s WHERE s.product_id = p.id AND s.is_active = 1) DESC, p.id ASC';
    }

    const countRow = await this.db
      .prepare(
        `SELECT COUNT(*) as total FROM products p INNER JOIN categories c ON c.id = p.category_id WHERE ${whereSql}`,
      )
      .bind(...bindings)
      .first<{ total: number }>();

    const prodRes = await this.db
      .prepare(
        `SELECT p.id, p.category_id, c.name as category_name, p.name, p.subtitle, p.cover_image,
                p.gallery_images, p.description, p.status, p.sales_count, p.sort_order
         FROM products p
         INNER JOIN categories c ON c.id = p.category_id
         WHERE ${whereSql}
         ORDER BY ${orderBySql}
         LIMIT ? OFFSET ?`,
      )
      .bind(...bindings, params.limit, params.offset)
      .all<ProductRow>();

    const products = prodRes.results;
    if (products.length === 0) {
      return { products: [], skus: [], total: countRow?.total ?? 0 };
    }

    const ids = products.map((p) => p.id);
    const placeholders = ids.map(() => '?').join(',');
    const skuRes = await this.db
      .prepare(
        `SELECT id, product_id, sku_code, spec_name, price_cents, original_price_cents, stock, low_stock_threshold, is_active
         FROM product_skus
         WHERE is_active = 1 AND product_id IN (${placeholders})
         ORDER BY price_cents ASC, id ASC`,
      )
      .bind(...ids)
      .all<ProductSkuRow>();

    return {
      products,
      skus: skuRes.results,
      total: countRow?.total ?? 0,
    };
  }

  async findProductDetail(productId: number): Promise<{ product: ProductRow; skus: ProductSkuRow[] } | null> {
    const product = await this.db
      .prepare(
        `SELECT p.id, p.category_id, c.name as category_name, p.name, p.subtitle, p.cover_image,
                p.gallery_images, p.description, p.status, p.sales_count, p.sort_order
         FROM products p
         INNER JOIN categories c ON c.id = p.category_id
         WHERE p.id = ? AND p.deleted_at IS NULL`,
      )
      .bind(productId)
      .first<ProductRow>();

    if (!product) return null;

    const skuRes = await this.db
      .prepare(
        `SELECT id, product_id, sku_code, spec_name, price_cents, original_price_cents, stock, low_stock_threshold, is_active
         FROM product_skus
         WHERE product_id = ? AND is_active = 1
         ORDER BY price_cents ASC, id ASC`,
      )
      .bind(productId)
      .all<ProductSkuRow>();

    return { product, skus: skuRes.results };
  }

  async findSkusWithProductByIds(skuIds: number[]): Promise<SkuWithProductRow[]> {
    if (skuIds.length === 0) return [];
    const placeholders = skuIds.map(() => '?').join(',');
    const res = await this.db
      .prepare(
        `SELECT s.id, s.product_id, s.sku_code, s.spec_name, s.price_cents, s.original_price_cents,
                s.stock, s.low_stock_threshold, s.is_active,
                p.name as product_name, p.status as product_status, p.deleted_at as product_deleted_at, p.cover_image
         FROM product_skus s
         INNER JOIN products p ON p.id = s.product_id
         WHERE s.id IN (${placeholders})`,
      )
      .bind(...skuIds)
      .all<SkuWithProductRow>();
    return res.results;
  }
}
