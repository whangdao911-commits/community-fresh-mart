import {
  computeStockBadge,
  type CategoryDto,
  type ProductDetailDto,
  type ProductListItemDto,
  type ProductSkuDto,
} from '@fresh/shared';
import { AppError } from '../lib/errors';
import { CatalogRepository, type ProductSkuRow } from '../repositories/catalog.repo';

function mapSku(s: ProductSkuRow): ProductSkuDto {
  return {
    id: s.id,
    productId: s.product_id,
    skuCode: s.sku_code,
    specName: s.spec_name,
    priceCents: s.price_cents,
    originalPriceCents: s.original_price_cents,
    stock: s.stock,
    lowStockThreshold: s.low_stock_threshold,
    stockBadge: computeStockBadge(s.stock, s.low_stock_threshold),
    isActive: s.is_active === 1,
  };
}

export class CatalogService {
  private readonly repo: CatalogRepository;

  constructor(db: D1Database) {
    this.repo = new CatalogRepository(db);
  }

  async listCategories(): Promise<CategoryDto[]> {
    const rows = await this.repo.listActiveCategories();
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      iconUrl: r.icon_url,
      sortOrder: r.sort_order,
      isActive: r.is_active === 1,
      showOnHome: r.show_on_home === 1,
    }));
  }

  async listHomeCategories(limit = 10): Promise<CategoryDto[]> {
    const rows = await this.repo.listHomeCategories(limit);
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      iconUrl: r.icon_url,
      sortOrder: r.sort_order,
      isActive: r.is_active === 1,
      showOnHome: r.show_on_home === 1,
    }));
  }

  async listProducts(query: {
    categoryId?: number;
    keyword?: string;
    sort?: 'default' | 'sales' | 'price_asc' | 'price_desc';
    page: number;
    pageSize: number;
  }): Promise<{ items: ProductListItemDto[]; total: number; page: number; pageSize: number }> {
    const page = Math.max(1, query.page);
    const pageSize = Math.min(50, Math.max(1, query.pageSize));
    const offset = (page - 1) * pageSize;

    const { products, skus, total } = await this.repo.listOnSaleProducts({
      categoryId: query.categoryId,
      keyword: query.keyword,
      sort: query.sort,
      limit: pageSize,
      offset,
    });

    const skusByProduct = new Map<number, ProductSkuDto[]>();
    for (const s of skus) {
      const list = skusByProduct.get(s.product_id) ?? [];
      list.push(mapSku(s));
      skusByProduct.set(s.product_id, list);
    }

    const items: ProductListItemDto[] = products.map((p) => {
      const productSkus = skusByProduct.get(p.id) ?? [];
      const inStockSku = productSkus.find((s) => s.stock > 0) ?? productSkus[0] ?? null;
      const totalStock = productSkus.reduce((acc, s) => acc + s.stock, 0);
      const minThreshold = productSkus.reduce(
        (acc, s) => Math.min(acc, s.lowStockThreshold),
        productSkus[0]?.lowStockThreshold ?? 10,
      );

      return {
        id: p.id,
        categoryId: p.category_id,
        categoryName: p.category_name,
        name: p.name,
        subtitle: p.subtitle,
        coverImage: p.cover_image,
        status: p.status,
        salesCount: p.sales_count,
        minPriceCents: productSkus[0]?.priceCents ?? 0,
        minOriginalPriceCents: productSkus[0]?.originalPriceCents ?? null,
        totalStock,
        defaultSkuId: inStockSku?.id ?? null,
        defaultSpecName: inStockSku?.specName ?? null,
        stockBadge: computeStockBadge(totalStock, minThreshold),
        skus: productSkus,
      };
    });

    return { items, total, page, pageSize };
  }

  async getProductDetail(productId: number): Promise<ProductDetailDto> {
    const found = await this.repo.findProductDetail(productId);
    if (!found || found.product.status !== 'ON_SALE') {
      throw new AppError(404, 'NOT_FOUND', '商品不存在或已下架');
    }

    let galleryImages: string[] = [];
    try {
      const parsed = JSON.parse(found.product.gallery_images);
      if (Array.isArray(parsed)) {
        galleryImages = parsed.filter((x): x is string => typeof x === 'string');
      }
    } catch {
      galleryImages = [];
    }
    if (galleryImages.length === 0) {
      galleryImages = [found.product.cover_image];
    }

    return {
      id: found.product.id,
      categoryId: found.product.category_id,
      categoryName: found.product.category_name,
      name: found.product.name,
      subtitle: found.product.subtitle,
      coverImage: found.product.cover_image,
      galleryImages,
      description: found.product.description,
      status: found.product.status,
      salesCount: found.product.sales_count,
      skus: found.skus.map(mapSku),
    };
  }
}
