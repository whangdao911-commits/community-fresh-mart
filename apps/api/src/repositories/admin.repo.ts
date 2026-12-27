import type {
  AdminRole,
  BannerLinkType,
  CouponType,
  DeliveryStatus,
  OrderStatus,
  ProductStatus,
  RefundStatus,
} from '@fresh/shared';
import type { OrderItemRow, OrderRow, RefundRow } from './order.repo';

export interface AdminUserRow {
  id: number;
  username: string;
  password_hash: string;
  display_name: string;
  phone: string | null;
  role: AdminRole;
  is_active: number;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export class AdminRepository {
  private static costPriceColumnReady = false;

  constructor(private readonly db: D1Database) {}

  private async ensureSkuCostPriceColumn(): Promise<void> {
    if (AdminRepository.costPriceColumnReady) return;
    const info = await this.db.prepare('PRAGMA table_info(product_skus)').all<{ name: string }>();
    const hasCol = info.results.some((col) => col.name === 'cost_price_cents');
    if (!hasCol) {
      await this.db
        .prepare(
          'ALTER TABLE product_skus ADD COLUMN cost_price_cents INTEGER CHECK (cost_price_cents IS NULL OR cost_price_cents >= 0)',
        )
        .run();
    }
    AdminRepository.costPriceColumnReady = true;
  }

  // ====== 账号与权限 ======
  async findAdminByUsername(username: string): Promise<AdminUserRow | null> {
    return this.db
      .prepare('SELECT * FROM admin_users WHERE username = ?')
      .bind(username)
      .first<AdminUserRow>();
  }

  async findAdminById(id: number): Promise<AdminUserRow | null> {
    return this.db
      .prepare('SELECT * FROM admin_users WHERE id = ?')
      .bind(id)
      .first<AdminUserRow>();
  }

  async updateLastLogin(id: number, now: string): Promise<void> {
    await this.db
      .prepare('UPDATE admin_users SET last_login_at = ?, updated_at = ? WHERE id = ?')
      .bind(now, now, id)
      .run();
  }

  async listStaff(): Promise<AdminUserRow[]> {
    const res = await this.db
      .prepare('SELECT * FROM admin_users ORDER BY role ASC, id ASC')
      .all<AdminUserRow>();
    return res.results;
  }

  async createStaff(input: {
    username: string;
    passwordHash: string;
    displayName: string;
    phone: string | null;
    role: AdminRole;
    now: string;
  }): Promise<AdminUserRow> {
    const row = await this.db
      .prepare(
        `INSERT INTO admin_users (username, password_hash, display_name, phone, role, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?) RETURNING *`,
      )
      .bind(input.username, input.passwordHash, input.displayName, input.phone, input.role, input.now, input.now)
      .first<AdminUserRow>();
    if (!row) throw new Error('Failed to create staff');
    return row;
  }

  async updateStaff(
    id: number,
    input: {
      displayName?: string;
      phone?: string | null;
      role?: AdminRole;
      isActive?: boolean;
      passwordHash?: string;
      now: string;
    },
  ): Promise<AdminUserRow | null> {
    const existing = await this.findAdminById(id);
    if (!existing) return null;
    return this.db
      .prepare(
        `UPDATE admin_users
         SET display_name = ?, phone = ?, role = ?, is_active = ?, password_hash = ?, updated_at = ?
         WHERE id = ? RETURNING *`,
      )
      .bind(
        input.displayName ?? existing.display_name,
        input.phone === undefined ? existing.phone : input.phone,
        input.role ?? existing.role,
        input.isActive === undefined ? existing.is_active : input.isActive ? 1 : 0,
        input.passwordHash ?? existing.password_hash,
        input.now,
        id,
      )
      .first<AdminUserRow>();
  }

  // ====== 分类管理 ======
  async listAllCategories() {
    const res = await this.db
      .prepare(
        `SELECT c.id, c.name, c.icon_url, c.sort_order, c.is_active, c.show_on_home,
                (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.deleted_at IS NULL) as product_count
         FROM categories c
         ORDER BY c.sort_order ASC, c.id ASC`,
      )
      .all<{
        id: number;
        name: string;
        icon_url: string | null;
        sort_order: number;
        is_active: number;
        show_on_home: number;
        product_count: number;
      }>();
    return res.results;
  }

  async createCategory(input: {
    name: string;
    iconUrl: string | null;
    sortOrder: number;
    isActive: boolean;
    showOnHome: boolean;
    now: string;
  }) {
    return this.db
      .prepare(
        `INSERT INTO categories (name, icon_url, sort_order, is_active, show_on_home, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      )
      .bind(
        input.name,
        input.iconUrl,
        input.sortOrder,
        input.isActive ? 1 : 0,
        input.showOnHome ? 1 : 0,
        input.now,
        input.now,
      )
      .first<{
        id: number;
        name: string;
        icon_url: string | null;
        sort_order: number;
        is_active: number;
        show_on_home: number;
      }>();
  }

  async updateCategory(
    id: number,
    input: {
      name?: string;
      iconUrl?: string | null;
      sortOrder?: number;
      isActive?: boolean;
      showOnHome?: boolean;
      now: string;
    },
  ) {
    const existing = await this.db
      .prepare('SELECT * FROM categories WHERE id = ?')
      .bind(id)
      .first<{
        id: number;
        name: string;
        icon_url: string | null;
        sort_order: number;
        is_active: number;
        show_on_home: number;
      }>();
    if (!existing) return null;
    return this.db
      .prepare(
        `UPDATE categories SET name = ?, icon_url = ?, sort_order = ?, is_active = ?, show_on_home = ?, updated_at = ?
         WHERE id = ? RETURNING *`,
      )
      .bind(
        input.name ?? existing.name,
        input.iconUrl === undefined ? existing.icon_url : input.iconUrl,
        input.sortOrder ?? existing.sort_order,
        input.isActive === undefined ? existing.is_active : input.isActive ? 1 : 0,
        input.showOnHome === undefined ? existing.show_on_home : input.showOnHome ? 1 : 0,
        input.now,
        id,
      )
      .first<{
        id: number;
        name: string;
        icon_url: string | null;
        sort_order: number;
        is_active: number;
        show_on_home: number;
      }>();
  }

  async countProductsInCategory(categoryId: number): Promise<number> {
    const row = await this.db
      .prepare('SELECT COUNT(*) as cnt FROM products WHERE category_id = ? AND deleted_at IS NULL')
      .bind(categoryId)
      .first<{ cnt: number }>();
    return row?.cnt ?? 0;
  }

  async deleteCategory(id: number): Promise<boolean> {
    const res = await this.db.prepare('DELETE FROM categories WHERE id = ?').bind(id).run();
    return (res.meta.changes ?? 0) > 0;
  }

  // ====== 商品与 SKU 管理 ======
  async listAdminProducts(params: {
    categoryId?: number;
    status?: ProductStatus;
    keyword?: string;
    lowStockOnly?: boolean;
    limit: number;
    offset: number;
  }) {
    await this.ensureSkuCostPriceColumn();
    const conditions: string[] = ['p.deleted_at IS NULL'];
    const bindings: unknown[] = [];

    if (params.categoryId) {
      conditions.push('p.category_id = ?');
      bindings.push(params.categoryId);
    }
    if (params.status) {
      conditions.push('p.status = ?');
      bindings.push(params.status);
    }
    if (params.keyword?.trim()) {
      const like = `%${params.keyword.trim()}%`;
      conditions.push('(p.name LIKE ? OR p.subtitle LIKE ?)');
      bindings.push(like, like);
    }
    if (params.lowStockOnly) {
      conditions.push(
        'EXISTS (SELECT 1 FROM product_skus s WHERE s.product_id = p.id AND s.is_active = 1 AND s.stock <= s.low_stock_threshold)',
      );
    }

    const whereSql = conditions.join(' AND ');
    const countRow = await this.db
      .prepare(`SELECT COUNT(*) as total FROM products p WHERE ${whereSql}`)
      .bind(...bindings)
      .first<{ total: number }>();

    const prodRes = await this.db
      .prepare(
        `SELECT p.id, p.category_id, c.name as category_name, p.name, p.subtitle, p.cover_image,
                p.gallery_images, p.description, p.status, p.sales_count, p.sort_order
         FROM products p
         INNER JOIN categories c ON c.id = p.category_id
         WHERE ${whereSql}
         ORDER BY p.sort_order ASC, p.id DESC
         LIMIT ? OFFSET ?`,
      )
      .bind(...bindings, params.limit, params.offset)
      .all<{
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
      }>();

    const products = prodRes.results;
    if (products.length === 0) {
      return { products: [], skus: [], total: countRow?.total ?? 0 };
    }

    const ids = products.map((p) => p.id);
    const skuRes = await this.db
      .prepare(
        `SELECT id, product_id, sku_code, spec_name, price_cents, original_price_cents, cost_price_cents, stock, low_stock_threshold, is_active
         FROM product_skus
         WHERE product_id IN (${ids.map(() => '?').join(',')})
         ORDER BY id ASC`,
      )
      .bind(...ids)
      .all<{
        id: number;
        product_id: number;
        sku_code: string | null;
        spec_name: string;
        price_cents: number;
        original_price_cents: number | null;
        cost_price_cents: number | null;
        stock: number;
        low_stock_threshold: number;
        is_active: number;
      }>();

    return { products, skus: skuRes.results, total: countRow?.total ?? 0 };
  }

  async findAdminProduct(id: number) {
    await this.ensureSkuCostPriceColumn();
    const product = await this.db
      .prepare(
        `SELECT p.id, p.category_id, c.name as category_name, p.name, p.subtitle, p.cover_image,
                p.gallery_images, p.description, p.status, p.sales_count, p.sort_order
         FROM products p
         INNER JOIN categories c ON c.id = p.category_id
         WHERE p.id = ? AND p.deleted_at IS NULL`,
      )
      .bind(id)
      .first<{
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
      }>();
    if (!product) return null;

    const skus = await this.db
      .prepare(
        `SELECT id, product_id, sku_code, spec_name, price_cents, original_price_cents, cost_price_cents, stock, low_stock_threshold, is_active
         FROM product_skus WHERE product_id = ? ORDER BY id ASC`,
      )
      .bind(id)
      .all<{
        id: number;
        product_id: number;
        sku_code: string | null;
        spec_name: string;
        price_cents: number;
        original_price_cents: number | null;
        cost_price_cents: number | null;
        stock: number;
        low_stock_threshold: number;
        is_active: number;
      }>();

    return { product, skus: skus.results };
  }

  async createProductWithSkus(input: {
    categoryId: number;
    name: string;
    subtitle: string | null;
    coverImage: string;
    galleryImages: string[];
    description: string | null;
    status: ProductStatus;
    sortOrder: number;
    skus: Array<{
      skuCode: string | null;
      specName: string;
      priceCents: number;
      originalPriceCents: number | null;
      costPriceCents: number | null;
      stock: number;
      lowStockThreshold: number;
      isActive: boolean;
    }>;
    now: string;
  }): Promise<number> {
    await this.ensureSkuCostPriceColumn();
    const inserted = await this.db
      .prepare(
        `INSERT INTO products
         (category_id, name, subtitle, cover_image, gallery_images, description, status, sales_count, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?) RETURNING id`,
      )
      .bind(
        input.categoryId,
        input.name,
        input.subtitle,
        input.coverImage,
        JSON.stringify(input.galleryImages),
        input.description,
        input.status,
        input.sortOrder,
        input.now,
        input.now,
      )
      .first<{ id: number }>();

    if (!inserted) throw new Error('Failed to create product');

    const skuStmts = input.skus.map((s) =>
      this.db
        .prepare(
          `INSERT INTO product_skus
           (product_id, sku_code, spec_name, price_cents, original_price_cents, cost_price_cents, stock, low_stock_threshold, is_active, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          inserted.id,
          s.skuCode,
          s.specName,
          s.priceCents,
          s.originalPriceCents,
          s.costPriceCents,
          s.stock,
          s.lowStockThreshold,
          s.isActive ? 1 : 0,
          input.now,
          input.now,
        ),
    );
    if (skuStmts.length > 0) {
      await this.db.batch(skuStmts);
    }
    return inserted.id;
  }

  async updateProductWithSkus(
    productId: number,
    input: {
      categoryId: number;
      name: string;
      subtitle: string | null;
      coverImage: string;
      galleryImages: string[];
      description: string | null;
      status: ProductStatus;
      sortOrder: number;
      skus: Array<{
        id?: number;
        skuCode: string | null;
        specName: string;
        priceCents: number;
        originalPriceCents: number | null;
        costPriceCents: number | null;
        stock: number;
        lowStockThreshold: number;
        isActive: boolean;
      }>;
      adminId: number;
      now: string;
    },
  ): Promise<void> {
    await this.ensureSkuCostPriceColumn();
    const stmts: D1PreparedStatement[] = [
      this.db
        .prepare(
          `UPDATE products
           SET category_id = ?, name = ?, subtitle = ?, cover_image = ?, gallery_images = ?,
               description = ?, status = ?, sort_order = ?, updated_at = ?
           WHERE id = ? AND deleted_at IS NULL`,
        )
        .bind(
          input.categoryId,
          input.name,
          input.subtitle,
          input.coverImage,
          JSON.stringify(input.galleryImages),
          input.description,
          input.status,
          input.sortOrder,
          input.now,
          productId,
        ),
    ];

    const existingSkusRes = await this.db
      .prepare('SELECT id, stock FROM product_skus WHERE product_id = ?')
      .bind(productId)
      .all<{ id: number; stock: number }>();
    const existingMap = new Map(existingSkusRes.results.map((s) => [s.id, s.stock]));
    const incomingIds = new Set<number>();

    for (const s of input.skus) {
      if (s.id && existingMap.has(s.id)) {
        incomingIds.add(s.id);
        const oldStock = existingMap.get(s.id)!;
        stmts.push(
          this.db
            .prepare(
              `UPDATE product_skus
               SET sku_code = ?, spec_name = ?, price_cents = ?, original_price_cents = ?, cost_price_cents = ?,
                   stock = ?, low_stock_threshold = ?, is_active = ?, updated_at = ?
               WHERE id = ? AND product_id = ?`,
            )
            .bind(
              s.skuCode,
              s.specName,
              s.priceCents,
              s.originalPriceCents,
              s.costPriceCents,
              s.stock,
              s.lowStockThreshold,
              s.isActive ? 1 : 0,
              input.now,
              s.id,
              productId,
            ),
        );
        const delta = s.stock - oldStock;
        if (delta !== 0) {
          stmts.push(
            this.db
              .prepare(
                `INSERT INTO inventory_logs (sku_id, change_type, delta, stock_after, operator_admin_id, remark, created_at)
                 VALUES (?, 'MANUAL_ADJUST', ?, ?, ?, '编辑商品调整库存', ?)`,
              )
              .bind(s.id, delta, s.stock, input.adminId, input.now),
          );
        }
      } else {
        stmts.push(
          this.db
            .prepare(
              `INSERT INTO product_skus
               (product_id, sku_code, spec_name, price_cents, original_price_cents, cost_price_cents, stock, low_stock_threshold, is_active, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              productId,
              s.skuCode,
              s.specName,
              s.priceCents,
              s.originalPriceCents,
              s.costPriceCents,
              s.stock,
              s.lowStockThreshold,
              s.isActive ? 1 : 0,
              input.now,
              input.now,
            ),
        );
      }
    }

    // 未在提交列表中的旧规格设为停用（保留历史订单外键）
    for (const oldId of existingMap.keys()) {
      if (!incomingIds.has(oldId)) {
        stmts.push(
          this.db
            .prepare('UPDATE product_skus SET is_active = 0, updated_at = ? WHERE id = ?')
            .bind(input.now, oldId),
        );
      }
    }

    await this.db.batch(stmts);
  }

  async updateProductStatus(id: number, status: ProductStatus, now: string): Promise<boolean> {
    const res = await this.db
      .prepare('UPDATE products SET status = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL')
      .bind(status, now, id)
      .run();
    return (res.meta.changes ?? 0) > 0;
  }

  async softDeleteProduct(id: number, now: string): Promise<boolean> {
    const res = await this.db
      .prepare("UPDATE products SET status = 'OFF_SALE', deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL")
      .bind(now, now, id)
      .run();
    return (res.meta.changes ?? 0) > 0;
  }

  async adjustSkuStock(
    skuId: number,
    stock: number,
    lowStockThreshold: number | undefined,
    adminId: number,
    remark: string,
    now: string,
  ): Promise<boolean> {
    const existing = await this.db
      .prepare('SELECT id, stock, low_stock_threshold FROM product_skus WHERE id = ?')
      .bind(skuId)
      .first<{ id: number; stock: number; low_stock_threshold: number }>();
    if (!existing) return false;

    const delta = stock - existing.stock;
    const nextThreshold = lowStockThreshold ?? existing.low_stock_threshold;
    const stmts: D1PreparedStatement[] = [
      this.db
        .prepare('UPDATE product_skus SET stock = ?, low_stock_threshold = ?, updated_at = ? WHERE id = ?')
        .bind(stock, nextThreshold, now, skuId),
    ];

    if (delta !== 0) {
      stmts.push(
        this.db
          .prepare(
            `INSERT INTO inventory_logs (sku_id, change_type, delta, stock_after, operator_admin_id, remark, created_at)
             VALUES (?, 'MANUAL_ADJUST', ?, ?, ?, ?, ?)`,
          )
          .bind(skuId, delta, stock, adminId, remark, now),
      );
    }

    await this.db.batch(stmts);
    return true;
  }

  async listLowStockSkus() {
    const res = await this.db
      .prepare(
        `SELECT s.id as sku_id, s.product_id, p.name as product_name, p.cover_image,
                s.spec_name, s.sku_code, s.stock, s.low_stock_threshold, s.price_cents
         FROM product_skus s
         INNER JOIN products p ON p.id = s.product_id
         WHERE p.deleted_at IS NULL AND s.is_active = 1 AND s.stock <= s.low_stock_threshold
         ORDER BY s.stock ASC, s.id ASC`,
      )
      .all<{
        sku_id: number;
        product_id: number;
        product_name: string;
        cover_image: string;
        spec_name: string;
        sku_code: string | null;
        stock: number;
        low_stock_threshold: number;
        price_cents: number;
      }>();
    return res.results;
  }

  async listInventoryLogs(limit: number, offset: number) {
    const [rows, countRow] = await Promise.all([
      this.db
        .prepare(
          `SELECT l.id, l.sku_id, p.name as product_name, s.spec_name, l.change_type, l.delta,
                  l.stock_after, l.order_id, a.display_name as operator_name, l.remark, l.created_at
           FROM inventory_logs l
           INNER JOIN product_skus s ON s.id = l.sku_id
           INNER JOIN products p ON p.id = s.product_id
           LEFT JOIN admin_users a ON a.id = l.operator_admin_id
           ORDER BY l.created_at DESC, l.id DESC
           LIMIT ? OFFSET ?`,
        )
        .bind(limit, offset)
        .all<{
          id: number;
          sku_id: number;
          product_name: string;
          spec_name: string;
          change_type: 'ORDER_DEDUCT' | 'ORDER_CANCEL' | 'REFUND_RESTORE' | 'MANUAL_ADJUST';
          delta: number;
          stock_after: number;
          order_id: number | null;
          operator_name: string | null;
          remark: string | null;
          created_at: string;
        }>(),
      this.db.prepare('SELECT COUNT(*) as total FROM inventory_logs').first<{ total: number }>(),
    ]);
    return { items: rows.results, total: countRow?.total ?? 0 };
  }

  // ====== 订单与配送管理 ======
  async listAdminOrders(params: {
    orderNo?: string;
    phone?: string;
    status?: string;
    fulfillmentType?: string;
    isNextDay?: boolean;
    dateFrom?: string;
    dateTo?: string;
    limit: number;
    offset: number;
  }) {
    const conditions: string[] = ['1 = 1'];
    const bindings: unknown[] = [];

    if (params.orderNo?.trim()) {
      conditions.push('order_no LIKE ?');
      bindings.push(`%${params.orderNo.trim()}%`);
    }
    if (params.phone?.trim()) {
      conditions.push('contact_phone LIKE ?');
      bindings.push(`%${params.phone.trim()}%`);
    }
    if (params.status && params.status !== 'ALL') {
      conditions.push('status = ?');
      bindings.push(params.status);
    }
    if (params.fulfillmentType && params.fulfillmentType !== 'ALL') {
      conditions.push('fulfillment_type = ?');
      bindings.push(params.fulfillmentType);
    }
    if (params.isNextDay !== undefined) {
      conditions.push('is_next_day = ?');
      bindings.push(params.isNextDay ? 1 : 0);
    }
    if (params.dateFrom) {
      conditions.push('scheduled_date >= ?');
      bindings.push(params.dateFrom);
    }
    if (params.dateTo) {
      conditions.push('scheduled_date <= ?');
      bindings.push(params.dateTo);
    }

    const whereSql = conditions.join(' AND ');
    const countRow = await this.db
      .prepare(`SELECT COUNT(*) as total FROM orders WHERE ${whereSql}`)
      .bind(...bindings)
      .first<{ total: number }>();

    const orderRes = await this.db
      .prepare(`SELECT * FROM orders WHERE ${whereSql} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`)
      .bind(...bindings, params.limit, params.offset)
      .all<OrderRow>();

    const orders = orderRes.results;
    if (orders.length === 0) {
      return { orders: [], items: [], total: countRow?.total ?? 0 };
    }

    const ids = orders.map((o) => o.id);
    const itemsRes = await this.db
      .prepare(`SELECT * FROM order_items WHERE order_id IN (${ids.map(() => '?').join(',')}) ORDER BY id ASC`)
      .bind(...ids)
      .all<OrderItemRow>();

    return { orders, items: itemsRes.results, total: countRow?.total ?? 0 };
  }

  async transitionOrderStatus(params: {
    orderId: number;
    fromStatus: OrderStatus;
    toStatus: OrderStatus;
    action: string;
    adminId: number;
    adminRole: AdminRole;
    adminName: string;
    remark: string;
    extraTimestampCol?: 'confirmed_at' | 'completed_at' | 'pickup_verified_at';
    now: string;
  }): Promise<void> {
    const extraSet = params.extraTimestampCol ? `, ${params.extraTimestampCol} = ?` : '';
    const updateBindings: unknown[] = [params.toStatus, params.now];
    if (params.extraTimestampCol) {
      updateBindings.push(params.now);
    }
    updateBindings.push(params.orderId);

    await this.db.batch([
      this.db
        .prepare(`UPDATE orders SET status = ?, updated_at = ?${extraSet} WHERE id = ?`)
        .bind(...updateBindings),
      this.db
        .prepare(
          `INSERT INTO order_logs (order_id, operator_role, operator_id, operator_name, action, from_status, to_status, remark, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          params.orderId,
          params.adminRole,
          params.adminId,
          params.adminName,
          params.action,
          params.fromStatus,
          params.toStatus,
          params.remark,
          params.now,
        ),
    ]);
  }

  async updateSellerRemark(params: {
    orderId: number;
    currentStatus: OrderStatus;
    sellerRemark: string;
    adminId: number;
    adminRole: AdminRole;
    adminName: string;
    now: string;
  }): Promise<void> {
    await this.db.batch([
      this.db
        .prepare('UPDATE orders SET seller_remark = ?, updated_at = ? WHERE id = ?')
        .bind(params.sellerRemark, params.now, params.orderId),
      this.db
        .prepare(
          `INSERT INTO order_logs (order_id, operator_role, operator_id, operator_name, action, from_status, to_status, remark, created_at)
           VALUES (?, ?, ?, ?, 'UPDATE_REMARK', ?, ?, ?, ?)`,
        )
        .bind(
          params.orderId,
          params.adminRole,
          params.adminId,
          params.adminName,
          params.currentStatus,
          params.currentStatus,
          `更新商家备注：${params.sellerRemark}`,
          params.now,
        ),
    ]);
  }

  async listDeliveries(status?: string, keyword?: string) {
    const conditions: string[] = ["o.fulfillment_type = 'DELIVERY'", "o.status NOT IN ('CANCELLED', 'REFUNDED')"];
    const bindings: unknown[] = [];
    if (status && status !== 'ALL') {
      conditions.push('d.status = ?');
      bindings.push(status);
    }
    if (keyword?.trim()) {
      const like = `%${keyword.trim()}%`;
      conditions.push('(o.order_no LIKE ? OR o.contact_phone LIKE ? OR o.contact_name LIKE ? OR d.courier_name LIKE ?)');
      bindings.push(like, like, like, like);
    }

    const res = await this.db
      .prepare(
        `SELECT d.id as delivery_id, d.order_id, o.order_no, o.status as order_status,
                o.is_next_day, o.scheduled_date, o.contact_name, o.contact_phone,
                o.delivery_address, o.payable_cents,
                d.courier_name, d.courier_phone, d.status, d.assigned_at, d.dispatched_at, d.delivered_at, d.sign_remark,
                o.created_at
         FROM deliveries d
         INNER JOIN orders o ON o.id = d.order_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY o.created_at DESC, d.id DESC
         LIMIT 100`,
      )
      .bind(...bindings)
      .all<{
        delivery_id: number;
        order_id: number;
        order_no: string;
        order_status: OrderStatus;
        is_next_day: number;
        scheduled_date: string;
        contact_name: string;
        contact_phone: string;
        delivery_address: string | null;
        payable_cents: number;
        courier_name: string | null;
        courier_phone: string | null;
        status: DeliveryStatus;
        assigned_at: string | null;
        dispatched_at: string | null;
        delivered_at: string | null;
        sign_remark: string | null;
        created_at: string;
      }>();
    return res.results;
  }

  async updateDeliveryAtomically(params: {
    order: OrderRow;
    courierName: string;
    courierPhone: string;
    deliveryStatus: DeliveryStatus;
    signRemark: string | null;
    adminId: number;
    adminRole: AdminRole;
    adminName: string;
    now: string;
  }): Promise<void> {
    const stmts: D1PreparedStatement[] = [];
    const nextOrderStatus: OrderStatus =
      params.deliveryStatus === 'DELIVERED'
        ? 'COMPLETED'
        : params.deliveryStatus === 'DELIVERING'
          ? 'DELIVERING'
          : params.order.status;

    stmts.push(
      this.db
        .prepare(
          `UPDATE deliveries
           SET courier_name = ?,
               courier_phone = ?,
               status = ?,
               assigned_at = COALESCE(assigned_at, ?),
               dispatched_at = CASE WHEN ? IN ('DELIVERING', 'DELIVERED') THEN COALESCE(dispatched_at, ?) ELSE dispatched_at END,
               delivered_at = CASE WHEN ? = 'DELIVERED' THEN COALESCE(delivered_at, ?) ELSE delivered_at END,
               sign_remark = COALESCE(?, sign_remark),
               updated_at = ?
           WHERE order_id = ?`,
        )
        .bind(
          params.courierName,
          params.courierPhone,
          params.deliveryStatus,
          params.now,
          params.deliveryStatus,
          params.now,
          params.deliveryStatus,
          params.now,
          params.signRemark,
          params.now,
          params.order.id,
        ),
    );

    if (nextOrderStatus !== params.order.status) {
      if (nextOrderStatus === 'COMPLETED') {
        stmts.push(
          this.db
            .prepare('UPDATE orders SET status = ?, completed_at = ?, updated_at = ? WHERE id = ?')
            .bind(nextOrderStatus, params.now, params.now, params.order.id),
        );
      } else {
        stmts.push(
          this.db
            .prepare('UPDATE orders SET status = ?, confirmed_at = COALESCE(confirmed_at, ?), updated_at = ? WHERE id = ?')
            .bind(nextOrderStatus, params.now, params.now, params.order.id),
        );
      }
    }

    const logAction = params.deliveryStatus === 'DELIVERED' ? 'DELIVERY_SIGNED' : 'UPDATE_DELIVERY';
    const logRemark =
      params.deliveryStatus === 'DELIVERED'
        ? `配送员 ${params.courierName}（${params.courierPhone}）已完成签收${params.signRemark ? `：${params.signRemark}` : ''}`
        : `指派配送员 ${params.courierName}（${params.courierPhone}），配送状态：${params.deliveryStatus}`;

    stmts.push(
      this.db
        .prepare(
          `INSERT INTO order_logs (order_id, operator_role, operator_id, operator_name, action, from_status, to_status, remark, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          params.order.id,
          params.adminRole,
          params.adminId,
          params.adminName,
          logAction,
          params.order.status,
          nextOrderStatus,
          logRemark,
          params.now,
        ),
    );

    await this.db.batch(stmts);
  }

  async findOrderByPickupCode(pickupCode: string): Promise<OrderRow | null> {
    return this.db
      .prepare(
        `SELECT * FROM orders
         WHERE pickup_code = ? AND fulfillment_type = 'PICKUP'
         ORDER BY created_at DESC LIMIT 1`,
      )
      .bind(pickupCode)
      .first<OrderRow>();
  }

  async deleteOrderAtomically(params: {
    orderId: number;
    orderNo: string;
    restoreStock: boolean;
    items: Array<{ skuId: number; quantity: number }>;
    operatorAdminId: number;
    now: string;
  }): Promise<void> {
    const stmts: D1PreparedStatement[] = [];

    if (params.restoreStock) {
      for (const item of params.items) {
        stmts.push(
          this.db
            .prepare('UPDATE product_skus SET stock = stock + ?, updated_at = ? WHERE id = ?')
            .bind(item.quantity, params.now, item.skuId),
        );
        stmts.push(
          this.db
            .prepare(
              `INSERT INTO inventory_logs (
                 sku_id, change_type, delta, stock_after, order_id, operator_admin_id, remark, created_at
               ) VALUES (
                 ?, 'ORDER_CANCEL', ?, COALESCE((SELECT stock FROM product_skus WHERE id = ?), 0),
                 NULL, ?, ?, ?
               )`,
            )
            .bind(
              item.skuId,
              item.quantity,
              item.skuId,
              params.operatorAdminId,
              `后台删除订单 ${params.orderNo} 自动回补库存`,
              params.now,
            ),
        );
      }
    }

    stmts.push(
      this.db.prepare('UPDATE customer_coupons SET used_order_id = NULL WHERE used_order_id = ?').bind(params.orderId),
      this.db.prepare('UPDATE inventory_logs SET order_id = NULL WHERE order_id = ?').bind(params.orderId),
      this.db.prepare('UPDATE point_logs SET order_id = NULL WHERE order_id = ?').bind(params.orderId),
      this.db.prepare('DELETE FROM order_logs WHERE order_id = ?').bind(params.orderId),
      this.db.prepare('DELETE FROM refunds WHERE order_id = ?').bind(params.orderId),
      this.db.prepare('DELETE FROM deliveries WHERE order_id = ?').bind(params.orderId),
      this.db.prepare('DELETE FROM order_items WHERE order_id = ?').bind(params.orderId),
      this.db.prepare('DELETE FROM orders WHERE id = ?').bind(params.orderId),
    );

    await this.db.batch(stmts);
  }

  // ====== 退款管理与原子恢复库存 ======
  async listRefunds(status?: string, limit = 50, offset = 0) {
    const conditions: string[] = ['1 = 1'];
    const bindings: unknown[] = [];
    if (status && status !== 'ALL') {
      conditions.push('r.status = ?');
      bindings.push(status);
    }
    const whereSql = conditions.join(' AND ');

    const [rows, countRow] = await Promise.all([
      this.db
        .prepare(
          `SELECT r.*, o.order_no, o.contact_name, o.contact_phone, a.display_name as handled_by_name
           FROM refunds r
           INNER JOIN orders o ON o.id = r.order_id
           LEFT JOIN admin_users a ON a.id = r.handled_by
           WHERE ${whereSql}
           ORDER BY r.requested_at DESC, r.id DESC
           LIMIT ? OFFSET ?`,
        )
        .bind(...bindings, limit, offset)
        .all<
          RefundRow & {
            order_no: string;
            contact_name: string;
            contact_phone: string;
            handled_by_name: string | null;
          }
        >(),
      this.db
        .prepare(`SELECT COUNT(*) as total FROM refunds r WHERE ${whereSql}`)
        .bind(...bindings)
        .first<{ total: number }>(),
    ]);
    return { items: rows.results, total: countRow?.total ?? 0 };
  }

  async findRefundById(refundId: number): Promise<RefundRow | null> {
    return this.db.prepare('SELECT * FROM refunds WHERE id = ?').bind(refundId).first<RefundRow>();
  }

  async approveRefundAtomically(params: {
    refund: RefundRow;
    order: OrderRow;
    items: OrderItemRow[];
    adminId: number;
    adminRole: AdminRole;
    adminName: string;
    handleRemark: string;
    now: string;
  }): Promise<void> {
    const stmts: D1PreparedStatement[] = [
      this.db
        .prepare(
          `UPDATE refunds
           SET status = 'APPROVED', stock_restored = 1, handled_by = ?, handle_remark = ?, handled_at = ?
           WHERE id = ? AND status = 'PENDING'`,
        )
        .bind(params.adminId, params.handleRemark, params.now, params.refund.id),
      this.db
        .prepare(
          `UPDATE orders
           SET status = 'REFUNDED', payment_status = 'MOCK_REFUNDED', updated_at = ?
           WHERE id = ?`,
        )
        .bind(params.now, params.order.id),
    ];

    // 恢复库存并记录流水（避免重复恢复）
    if (params.refund.stock_restored === 0) {
      for (const item of params.items) {
        stmts.push(
          this.db
            .prepare('UPDATE product_skus SET stock = stock + ?, updated_at = ? WHERE id = ?')
            .bind(item.quantity, params.now, item.sku_id),
        );
        stmts.push(
          this.db
            .prepare('UPDATE products SET sales_count = MAX(0, sales_count - ?), updated_at = ? WHERE id = ?')
            .bind(item.quantity, params.now, item.product_id),
        );
        stmts.push(
          this.db
            .prepare(
              `INSERT INTO inventory_logs (sku_id, change_type, delta, stock_after, order_id, operator_admin_id, remark, created_at)
               VALUES (?, 'REFUND_RESTORE', ?, (SELECT stock FROM product_skus WHERE id = ?), ?, ?, ?, ?)`,
            )
            .bind(
              item.sku_id,
              item.quantity,
              item.sku_id,
              params.order.id,
              params.adminId,
              `退款通过自动恢复库存 (${params.order.order_no})`,
              params.now,
            ),
        );
      }
    }

    // 扣回本单赠送积分
    if (params.order.earned_points > 0) {
      stmts.push(
        this.db
          .prepare('UPDATE customers SET points_balance = MAX(0, points_balance - ?), updated_at = ? WHERE id = ?')
          .bind(params.order.earned_points, params.now, params.order.customer_id),
      );
      stmts.push(
        this.db
          .prepare(
            `INSERT INTO point_logs (customer_id, change_type, delta, balance_after, order_id, remark, created_at)
             VALUES (?, 'REFUND_DEDUCT', ?, (SELECT points_balance FROM customers WHERE id = ?), ?, ?, ?)`,
          )
          .bind(
            params.order.customer_id,
            -params.order.earned_points,
            params.order.customer_id,
            params.order.id,
            `订单 ${params.order.order_no} 退款扣回积分`,
            params.now,
          ),
      );
    }

    stmts.push(
      this.db
        .prepare(
          `INSERT INTO order_logs (order_id, operator_role, operator_id, operator_name, action, from_status, to_status, remark, created_at)
           VALUES (?, ?, ?, ?, 'APPROVE_REFUND', ?, 'REFUNDED', ?, ?)`,
        )
        .bind(
          params.order.id,
          params.adminRole,
          params.adminId,
          params.adminName,
          params.order.status,
          `同意退款并回补库存：${params.handleRemark}`,
          params.now,
        ),
    );

    await this.db.batch(stmts);
  }

  async rejectRefundAtomically(params: {
    refund: RefundRow;
    order: OrderRow;
    restoreStatus: OrderStatus;
    adminId: number;
    adminRole: AdminRole;
    adminName: string;
    handleRemark: string;
    now: string;
  }): Promise<void> {
    await this.db.batch([
      this.db
        .prepare(
          `UPDATE refunds SET status = 'REJECTED', handled_by = ?, handle_remark = ?, handled_at = ?
           WHERE id = ? AND status = 'PENDING'`,
        )
        .bind(params.adminId, params.handleRemark, params.now, params.refund.id),
      this.db
        .prepare('UPDATE orders SET status = ?, previous_status = NULL, updated_at = ? WHERE id = ?')
        .bind(params.restoreStatus, params.now, params.order.id),
      this.db
        .prepare(
          `INSERT INTO order_logs (order_id, operator_role, operator_id, operator_name, action, from_status, to_status, remark, created_at)
           VALUES (?, ?, ?, ?, 'REJECT_REFUND', ?, ?, ?, ?)`,
        )
        .bind(
          params.order.id,
          params.adminRole,
          params.adminId,
          params.adminName,
          params.order.status,
          params.restoreStatus,
          `驳回退款申请：${params.handleRemark}`,
          params.now,
        ),
    ]);
  }

  async directRefundOrderAtomically(params: {
    refundNo: string;
    order: OrderRow;
    items: OrderItemRow[];
    reason: string;
    adminId: number;
    adminRole: AdminRole;
    adminName: string;
    now: string;
  }): Promise<void> {
    const stmts: D1PreparedStatement[] = [
      this.db
        .prepare(
          `INSERT INTO refunds (refund_no, order_id, amount_cents, reason, status, stock_restored, handled_by, handle_remark, requested_at, handled_at)
           VALUES (?, ?, ?, ?, 'APPROVED', 1, ?, '老板主动退款并恢复库存', ?, ?)`,
        )
        .bind(params.refundNo, params.order.id, params.order.payable_cents, params.reason, params.adminId, params.now, params.now),
      this.db
        .prepare("UPDATE orders SET status = 'REFUNDED', payment_status = 'MOCK_REFUNDED', updated_at = ? WHERE id = ?")
        .bind(params.now, params.order.id),
    ];

    for (const item of params.items) {
      stmts.push(
        this.db
          .prepare('UPDATE product_skus SET stock = stock + ?, updated_at = ? WHERE id = ?')
          .bind(item.quantity, params.now, item.sku_id),
      );
      stmts.push(
        this.db
          .prepare('UPDATE products SET sales_count = MAX(0, sales_count - ?), updated_at = ? WHERE id = ?')
          .bind(item.quantity, params.now, item.product_id),
      );
      stmts.push(
        this.db
          .prepare(
            `INSERT INTO inventory_logs (sku_id, change_type, delta, stock_after, order_id, operator_admin_id, remark, created_at)
             VALUES (?, 'REFUND_RESTORE', ?, (SELECT stock FROM product_skus WHERE id = ?), ?, ?, ?, ?)`,
          )
          .bind(
            item.sku_id,
            item.quantity,
            item.sku_id,
            params.order.id,
            params.adminId,
            `商家主动退款恢复库存 (${params.order.order_no})`,
            params.now,
          ),
      );
    }

    if (params.order.earned_points > 0) {
      stmts.push(
        this.db
          .prepare('UPDATE customers SET points_balance = MAX(0, points_balance - ?), updated_at = ? WHERE id = ?')
          .bind(params.order.earned_points, params.now, params.order.customer_id),
      );
      stmts.push(
        this.db
          .prepare(
            `INSERT INTO point_logs (customer_id, change_type, delta, balance_after, order_id, remark, created_at)
             VALUES (?, 'REFUND_DEDUCT', ?, (SELECT points_balance FROM customers WHERE id = ?), ?, ?, ?)`,
          )
          .bind(
            params.order.customer_id,
            -params.order.earned_points,
            params.order.customer_id,
            params.order.id,
            `订单 ${params.order.order_no} 退款扣回积分`,
            params.now,
          ),
      );
    }

    stmts.push(
      this.db
        .prepare(
          `INSERT INTO order_logs (order_id, operator_role, operator_id, operator_name, action, from_status, to_status, remark, created_at)
           VALUES (?, ?, ?, ?, 'DIRECT_REFUND', ?, 'REFUNDED', ?, ?)`,
        )
        .bind(params.order.id, params.adminRole, params.adminId, params.adminName, params.order.status, params.reason, params.now),
    );

    await this.db.batch(stmts);
  }

  // ====== 营销：优惠券、Banner、公告、运费与门店设定 ======
  async listAdminCoupons() {
    const res = await this.db
      .prepare(
        `SELECT c.*,
                (SELECT COUNT(*) FROM customer_coupons cc WHERE cc.coupon_id = c.id AND cc.status = 'USED') as used_quantity
         FROM coupons c
         ORDER BY c.id DESC`,
      )
      .all<{
        id: number;
        name: string;
        type: CouponType;
        min_order_cents: number;
        discount_cents: number | null;
        discount_rate: number | null;
        max_discount_cents: number | null;
        total_quantity: number;
        claimed_quantity: number;
        per_user_limit: number;
        start_at: string;
        end_at: string;
        is_active: number;
        used_quantity: number;
      }>();
    return res.results;
  }

  async createCoupon(input: {
    name: string;
    type: CouponType;
    minOrderCents: number;
    discountCents: number | null;
    discountRate: number | null;
    maxDiscountCents: number | null;
    totalQuantity: number;
    perUserLimit: number;
    startAt: string;
    endAt: string;
    isActive: boolean;
    now: string;
  }) {
    return this.db
      .prepare(
        `INSERT INTO coupons
         (name, type, min_order_cents, discount_cents, discount_rate, max_discount_cents, total_quantity, claimed_quantity, per_user_limit, start_at, end_at, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?) RETURNING *`,
      )
      .bind(
        input.name,
        input.type,
        input.minOrderCents,
        input.discountCents,
        input.discountRate,
        input.maxDiscountCents,
        input.totalQuantity,
        input.perUserLimit,
        input.startAt,
        input.endAt,
        input.isActive ? 1 : 0,
        input.now,
        input.now,
      )
      .first();
  }

  async updateCoupon(
    id: number,
    input: Partial<{
      name: string;
      minOrderCents: number;
      discountCents: number | null;
      discountRate: number | null;
      maxDiscountCents: number | null;
      totalQuantity: number;
      perUserLimit: number;
      endAt: string;
      isActive: boolean;
    }>,
    now: string,
  ) {
    const existing = await this.db
      .prepare('SELECT * FROM coupons WHERE id = ?')
      .bind(id)
      .first<{
        id: number;
        name: string;
        min_order_cents: number;
        discount_cents: number | null;
        discount_rate: number | null;
        max_discount_cents: number | null;
        total_quantity: number;
        per_user_limit: number;
        end_at: string;
        is_active: number;
      }>();
    if (!existing) return null;

    return this.db
      .prepare(
        `UPDATE coupons
         SET name = ?, min_order_cents = ?, discount_cents = ?, discount_rate = ?, max_discount_cents = ?,
             total_quantity = ?, per_user_limit = ?, end_at = ?, is_active = ?, updated_at = ?
         WHERE id = ? RETURNING *`,
      )
      .bind(
        input.name ?? existing.name,
        input.minOrderCents ?? existing.min_order_cents,
        input.discountCents === undefined ? existing.discount_cents : input.discountCents,
        input.discountRate === undefined ? existing.discount_rate : input.discountRate,
        input.maxDiscountCents === undefined ? existing.max_discount_cents : input.maxDiscountCents,
        input.totalQuantity ?? existing.total_quantity,
        input.perUserLimit ?? existing.per_user_limit,
        input.endAt ?? existing.end_at,
        input.isActive === undefined ? existing.is_active : input.isActive ? 1 : 0,
        now,
        id,
      )
      .first();
  }

  async listAllBanners() {
    const res = await this.db
      .prepare('SELECT * FROM banners ORDER BY sort_order ASC, id ASC')
      .all<{
        id: number;
        title: string;
        image_url: string;
        link_type: BannerLinkType;
        link_target_id: number | null;
        link_url: string | null;
        sort_order: number;
        is_active: number;
      }>();
    return res.results;
  }

  async createBanner(input: {
    title: string;
    imageUrl: string;
    linkType: BannerLinkType;
    linkTargetId: number | null;
    linkUrl: string | null;
    sortOrder: number;
    isActive: boolean;
    now: string;
  }) {
    return this.db
      .prepare(
        `INSERT INTO banners (title, image_url, link_type, link_target_id, link_url, sort_order, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      )
      .bind(
        input.title,
        input.imageUrl,
        input.linkType,
        input.linkTargetId,
        input.linkUrl,
        input.sortOrder,
        input.isActive ? 1 : 0,
        input.now,
        input.now,
      )
      .first();
  }

  async updateBanner(
    id: number,
    input: Partial<{
      title: string;
      imageUrl: string;
      linkType: BannerLinkType;
      linkTargetId: number | null;
      linkUrl: string | null;
      sortOrder: number;
      isActive: boolean;
    }>,
    now: string,
  ) {
    const existing = await this.db
      .prepare('SELECT * FROM banners WHERE id = ?')
      .bind(id)
      .first<{
        id: number;
        title: string;
        image_url: string;
        link_type: BannerLinkType;
        link_target_id: number | null;
        link_url: string | null;
        sort_order: number;
        is_active: number;
      }>();
    if (!existing) return null;
    return this.db
      .prepare(
        `UPDATE banners SET title = ?, image_url = ?, link_type = ?, link_target_id = ?, link_url = ?, sort_order = ?, is_active = ?, updated_at = ?
         WHERE id = ? RETURNING *`,
      )
      .bind(
        input.title ?? existing.title,
        input.imageUrl ?? existing.image_url,
        input.linkType ?? existing.link_type,
        input.linkTargetId === undefined ? existing.link_target_id : input.linkTargetId,
        input.linkUrl === undefined ? existing.link_url : input.linkUrl,
        input.sortOrder ?? existing.sort_order,
        input.isActive === undefined ? existing.is_active : input.isActive ? 1 : 0,
        now,
        id,
      )
      .first();
  }

  async deleteBanner(id: number): Promise<boolean> {
    const res = await this.db.prepare('DELETE FROM banners WHERE id = ?').bind(id).run();
    return (res.meta.changes ?? 0) > 0;
  }

  async listAllAnnouncements() {
    const res = await this.db
      .prepare('SELECT * FROM announcements ORDER BY sort_order ASC, id ASC')
      .all<{ id: number; content: string; sort_order: number; is_active: number }>();
    return res.results;
  }

  async createAnnouncement(input: { content: string; sortOrder: number; isActive: boolean; now: string }) {
    return this.db
      .prepare(
        `INSERT INTO announcements (content, sort_order, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?) RETURNING *`,
      )
      .bind(input.content, input.sortOrder, input.isActive ? 1 : 0, input.now, input.now)
      .first();
  }

  async updateAnnouncement(
    id: number,
    input: Partial<{ content: string; sortOrder: number; isActive: boolean }>,
    now: string,
  ) {
    const existing = await this.db
      .prepare('SELECT * FROM announcements WHERE id = ?')
      .bind(id)
      .first<{ id: number; content: string; sort_order: number; is_active: number }>();
    if (!existing) return null;
    return this.db
      .prepare('UPDATE announcements SET content = ?, sort_order = ?, is_active = ?, updated_at = ? WHERE id = ? RETURNING *')
      .bind(
        input.content ?? existing.content,
        input.sortOrder ?? existing.sort_order,
        input.isActive === undefined ? existing.is_active : input.isActive ? 1 : 0,
        now,
        id,
      )
      .first();
  }

  async deleteAnnouncement(id: number): Promise<boolean> {
    const res = await this.db.prepare('DELETE FROM announcements WHERE id = ?').bind(id).run();
    return (res.meta.changes ?? 0) > 0;
  }

  async updateStoreSettings(input: {
    storeName: string;
    storeAddress: string;
    storePhone: string;
    storeWhatsapp: string | null;
    openTime: string;
    closeTime: string;
    baseDeliveryFeeCents: number;
    freeDeliveryEnabled: boolean;
    freeDeliveryThresholdCents: number;
    deliveryScopeDesc: string | null;
    pointsPerYuan: number;
    now: string;
  }) {
    await this.db
      .prepare(
        `UPDATE store_settings
         SET store_name = ?, store_address = ?, store_phone = ?, store_whatsapp = ?, open_time = ?, close_time = ?,
             base_delivery_fee_cents = ?, free_delivery_enabled = ?, free_delivery_threshold_cents = ?,
             delivery_scope_desc = ?, points_per_yuan = ?, updated_at = ?
         WHERE id = 1`,
      )
      .bind(
        input.storeName,
        input.storeAddress,
        input.storePhone,
        input.storeWhatsapp,
        input.openTime,
        input.closeTime,
        input.baseDeliveryFeeCents,
        input.freeDeliveryEnabled ? 1 : 0,
        input.freeDeliveryThresholdCents,
        input.deliveryScopeDesc,
        input.pointsPerYuan,
        input.now,
      )
      .run();
  }

  // ====== 数据看板 ======
  async getDashboardMetrics(todayUtcStart: string, todayUtcEnd: string) {
    const [todayStats, statusCounts, pendingRefunds, lowStockCount] = await Promise.all([
      this.db
        .prepare(
          `SELECT COUNT(*) as order_count, COALESCE(SUM(payable_cents), 0) as revenue_cents
           FROM orders
           WHERE created_at >= ? AND created_at < ?
             AND status NOT IN ('CANCELLED', 'REFUNDED')`,
        )
        .bind(todayUtcStart, todayUtcEnd)
        .first<{ order_count: number; revenue_cents: number }>(),
      this.db
        .prepare('SELECT status, COUNT(*) as cnt FROM orders GROUP BY status')
        .all<{ status: string; cnt: number }>(),
      this.db
        .prepare("SELECT COUNT(*) as cnt FROM refunds WHERE status = 'PENDING'")
        .first<{ cnt: number }>(),
      this.db
        .prepare(
          `SELECT COUNT(*) as cnt FROM product_skus s
           INNER JOIN products p ON p.id = s.product_id
           WHERE p.deleted_at IS NULL AND s.is_active = 1 AND s.stock <= s.low_stock_threshold`,
        )
        .first<{ cnt: number }>(),
    ]);

    const statusMap = new Map<string, number>();
    for (const r of statusCounts.results) {
      statusMap.set(r.status, r.cnt);
    }

    return {
      todayOrderCount: todayStats?.order_count ?? 0,
      todayRevenueCents: todayStats?.revenue_cents ?? 0,
      pendingConfirmCount: statusMap.get('PENDING_CONFIRM') ?? 0,
      preparingCount: statusMap.get('PREPARING') ?? 0,
      deliveringCount: statusMap.get('DELIVERING') ?? 0,
      readyForPickupCount: statusMap.get('READY_FOR_PICKUP') ?? 0,
      pendingRefundCount: pendingRefunds?.cnt ?? 0,
      lowStockSkuCount: lowStockCount?.cnt ?? 0,
    };
  }

  async getTopProducts(sinceIso: string | null) {
    const whereTime = sinceIso ? 'AND o.created_at >= ?' : '';
    const bindings = sinceIso ? [sinceIso] : [];
    const res = await this.db
      .prepare(
        `SELECT oi.product_id,
                oi.product_name,
                oi.cover_image,
                SUM(oi.quantity) as total_quantity,
                SUM(oi.subtotal_cents) as total_revenue_cents
         FROM order_items oi
         INNER JOIN orders o ON o.id = oi.order_id
         WHERE o.status NOT IN ('CANCELLED', 'REFUNDED') ${whereTime}
         GROUP BY oi.product_id, oi.product_name, oi.cover_image
         ORDER BY total_quantity DESC, total_revenue_cents DESC
         LIMIT 10`,
      )
      .bind(...bindings)
      .all<{
        product_id: number;
        product_name: string;
        cover_image: string;
        total_quantity: number;
        total_revenue_cents: number;
      }>();
    return res.results;
  }

  async getInventoryStats() {
    await this.ensureSkuCostPriceColumn();
    const [prodSummary, skuSummary, byCategory] = await Promise.all([
      this.db
        .prepare(
          `SELECT
             COUNT(*) as total_products,
             COALESCE(SUM(CASE WHEN status = 'ON_SALE' THEN 1 ELSE 0 END), 0) as on_sale_products,
             COALESCE(SUM(CASE WHEN status = 'OFF_SALE' THEN 1 ELSE 0 END), 0) as off_sale_products
           FROM products
           WHERE deleted_at IS NULL`,
        )
        .first<{ total_products: number; on_sale_products: number; off_sale_products: number }>(),
      this.db
        .prepare(
          `SELECT
             COUNT(s.id) as total_skus,
             COALESCE(SUM(s.stock), 0) as total_stock,
             COALESCE(SUM(s.stock * s.price_cents), 0) as total_value_cents,
             COALESCE(SUM(CASE WHEN s.cost_price_cents IS NOT NULL THEN s.stock * s.cost_price_cents ELSE 0 END), 0) as total_cost_value_cents,
             COALESCE(SUM(CASE WHEN p.status = 'ON_SALE' THEN s.stock ELSE 0 END), 0) as on_sale_stock,
             COALESCE(SUM(CASE WHEN p.status = 'ON_SALE' THEN s.stock * s.price_cents ELSE 0 END), 0) as on_sale_value_cents,
             COALESCE(SUM(CASE WHEN s.stock > 0 AND s.stock <= s.low_stock_threshold THEN 1 ELSE 0 END), 0) as low_stock_sku_count,
             COALESCE(SUM(CASE WHEN s.stock <= 0 THEN 1 ELSE 0 END), 0) as out_of_stock_sku_count
           FROM product_skus s
           INNER JOIN products p ON p.id = s.product_id
           WHERE p.deleted_at IS NULL AND s.is_active = 1`,
        )
        .first<{
          total_skus: number;
          total_stock: number;
          total_value_cents: number;
          total_cost_value_cents: number;
          on_sale_stock: number;
          on_sale_value_cents: number;
          low_stock_sku_count: number;
          out_of_stock_sku_count: number;
        }>(),
      this.db
        .prepare(
          `SELECT
             c.id as category_id,
             c.name as category_name,
             COUNT(DISTINCT p.id) as product_count,
             COUNT(s.id) as sku_count,
             COALESCE(SUM(s.stock), 0) as total_stock,
             COALESCE(SUM(s.stock * s.price_cents), 0) as total_value_cents,
             COALESCE(SUM(CASE WHEN s.stock > 0 AND s.stock <= s.low_stock_threshold THEN 1 ELSE 0 END), 0) as low_stock_sku_count,
             COALESCE(SUM(CASE WHEN s.stock <= 0 THEN 1 ELSE 0 END), 0) as out_of_stock_sku_count
           FROM categories c
           INNER JOIN products p ON p.category_id = c.id AND p.deleted_at IS NULL
           INNER JOIN product_skus s ON s.product_id = p.id AND s.is_active = 1
           GROUP BY c.id, c.name
           ORDER BY total_value_cents DESC, total_stock DESC, c.sort_order ASC`,
        )
        .all<{
          category_id: number;
          category_name: string;
          product_count: number;
          sku_count: number;
          total_stock: number;
          total_value_cents: number;
          low_stock_sku_count: number;
          out_of_stock_sku_count: number;
        }>(),
    ]);

    return {
      prodSummary,
      skuSummary,
      byCategory: byCategory.results,
    };
  }

  async getCustomerOrderStats(params: {
    sinceIso: string | null;
    todayUtcStart: string;
    keyword?: string;
    sort: 'spent' | 'orders' | 'recent';
    limit: number;
  }) {
    const conditions: string[] = [];
    const bindings: unknown[] = [];

    if (params.sinceIso) {
      conditions.push('o.created_at >= ?');
      bindings.push(params.sinceIso);
    }
    if (params.keyword?.trim()) {
      const kw = `%${params.keyword.trim()}%`;
      conditions.push('(c.nickname LIKE ? OR c.phone LIKE ? OR o.contact_name LIKE ? OR o.contact_phone LIKE ?)');
      bindings.push(kw, kw, kw, kw);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const orderBy =
      params.sort === 'orders'
        ? 'valid_orders DESC, total_spent_cents DESC, last_order_at DESC'
        : params.sort === 'recent'
          ? 'last_order_at DESC, total_spent_cents DESC'
          : 'total_spent_cents DESC, valid_orders DESC, last_order_at DESC';

    const [totalCustomersRow, todayVisitorsRow, rowsRes] = await Promise.all([
      this.db.prepare('SELECT COUNT(*) as cnt FROM customers').first<{ cnt: number }>(),
      this.db
        .prepare('SELECT COUNT(*) as cnt FROM customers WHERE created_at >= ?')
        .bind(params.todayUtcStart)
        .first<{ cnt: number }>(),
      this.db
        .prepare(
          `SELECT
             c.id as customer_id,
             c.nickname,
             c.phone,
             c.points_balance,
             (SELECT o2.contact_name FROM orders o2 WHERE o2.customer_id = c.id ORDER BY o2.created_at DESC, o2.id DESC LIMIT 1) as latest_contact_name,
             (SELECT o2.contact_phone FROM orders o2 WHERE o2.customer_id = c.id ORDER BY o2.created_at DESC, o2.id DESC LIMIT 1) as latest_contact_phone,
             COUNT(o.id) as total_orders,
             SUM(CASE WHEN o.status NOT IN ('CANCELLED', 'REFUNDED') THEN 1 ELSE 0 END) as valid_orders,
             SUM(CASE WHEN o.status = 'COMPLETED' THEN 1 ELSE 0 END) as completed_orders,
             SUM(CASE WHEN o.status = 'CANCELLED' THEN 1 ELSE 0 END) as cancelled_orders,
             SUM(CASE WHEN o.status = 'REFUNDED' THEN 1 ELSE 0 END) as refunded_orders,
             COALESCE(SUM(CASE WHEN o.status NOT IN ('CANCELLED', 'REFUNDED') THEN o.payable_cents ELSE 0 END), 0) as total_spent_cents,
             MAX(o.created_at) as last_order_at
           FROM customers c
           INNER JOIN orders o ON o.customer_id = c.id
           ${whereSql}
           GROUP BY c.id
           ORDER BY ${orderBy}
           LIMIT ?`,
        )
        .bind(...bindings, params.limit)
        .all<{
          customer_id: number;
          nickname: string | null;
          phone: string | null;
          points_balance: number;
          latest_contact_name: string | null;
          latest_contact_phone: string | null;
          total_orders: number;
          valid_orders: number;
          completed_orders: number;
          cancelled_orders: number;
          refunded_orders: number;
          total_spent_cents: number;
          last_order_at: string | null;
        }>(),
    ]);

    return {
      totalCustomers: totalCustomersRow?.cnt ?? 0,
      todayVisitors: todayVisitorsRow?.cnt ?? 0,
      rows: rowsRes.results,
    };
  }
}
