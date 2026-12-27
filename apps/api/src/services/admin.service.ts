import {
  computeStockBadge,
  type AdminCouponStatsDto,
  type AdminDeliveryItemDto,
  type AdminLoginResponse,
  type AdminProductDto,
  type AdminRefundItemDto,
  type AdminRole,
  type AdminUserDto,
  type AnnouncementDto,
  type BannerDto,
  type BannerLinkType,
  type CategoryDto,
  type CouponType,
  type CustomerOrderStatsResponseDto,
  type DashboardSummaryDto,
  type DeliveryStatus,
  type InventoryLogDto,
  type InventoryStatsResponseDto,
  type LowStockSkuDto,
  type OrderDetailDto,
  type OrderListItemDto,
  type OrderStatus,
  type ProductStatus,
  type TopProductItemDto,
} from '@fresh/shared';
import { constantTimeEqual, generateRefundNo, hashPassword, verifyPassword } from '../lib/crypto';
import { AppError } from '../lib/errors';
import { signAdminJwt } from '../lib/jwt';
import { getStoreTimeStatus, nowIso } from '../lib/time';
import type { AuthenticatedAdmin } from '../middleware/admin-auth';
import { paymentProvider } from '../providers/payment.provider';
import { AdminRepository, type AdminUserRow } from '../repositories/admin.repo';
import { OrderRepository } from '../repositories/order.repo';
import { StoreService } from './store.service';

function mapAdminUser(r: AdminUserRow): AdminUserDto {
  return {
    id: r.id,
    username: r.username,
    displayName: r.display_name,
    phone: r.phone,
    role: r.role,
    isActive: r.is_active === 1,
    lastLoginAt: r.last_login_at,
    createdAt: r.created_at,
  };
}

function parseGallery(raw: string, fallback: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
    }
  } catch {
    // ignore
  }
  return [fallback];
}

export class AdminService {
  private readonly adminRepo: AdminRepository;
  private readonly orderRepo: OrderRepository;
  private readonly storeService: StoreService;

  constructor(
    db: D1Database,
    private readonly timezoneOffsetMinutes: number,
  ) {
    this.adminRepo = new AdminRepository(db);
    this.orderRepo = new OrderRepository(db);
    this.storeService = new StoreService(db, timezoneOffsetMinutes);
  }

  // ====== 认证与账号权限 ======
  async login(username: string, password: string, jwtSecret: string): Promise<AdminLoginResponse> {
    const user = await this.adminRepo.findAdminByUsername(username.trim());
    if (!user || user.is_active !== 1) {
      throw new AppError(401, 'UNAUTHORIZED', '用户名或密码错误，或账号已停用');
    }
    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) {
      throw new AppError(401, 'UNAUTHORIZED', '用户名或密码错误');
    }

    const now = nowIso();
    await this.adminRepo.updateLastLogin(user.id, now);
    const token = await signAdminJwt(
      {
        sub: user.id,
        username: user.username,
        displayName: user.display_name,
        role: user.role,
      },
      jwtSecret,
    );

    return {
      token,
      user: mapAdminUser({ ...user, last_login_at: now }),
    };
  }

  async getMe(adminId: number): Promise<AdminUserDto> {
    const user = await this.adminRepo.findAdminById(adminId);
    if (!user) throw new AppError(401, 'UNAUTHORIZED', '账号不存在');
    return mapAdminUser(user);
  }

  async listStaff(): Promise<AdminUserDto[]> {
    const rows = await this.adminRepo.listStaff();
    return rows.map(mapAdminUser);
  }

  async createStaff(input: {
    username: string;
    password: string;
    displayName: string;
    phone?: string | null;
    role: AdminRole;
  }): Promise<AdminUserDto> {
    const existing = await this.adminRepo.findAdminByUsername(input.username.trim());
    if (existing) {
      throw new AppError(409, 'CONFLICT', '该用户名已存在');
    }
    const passwordHash = await hashPassword(input.password);
    const created = await this.adminRepo.createStaff({
      username: input.username.trim(),
      passwordHash,
      displayName: input.displayName.trim(),
      phone: input.phone?.trim() || null,
      role: input.role,
      now: nowIso(),
    });
    return mapAdminUser(created);
  }

  async updateStaff(
    currentAdmin: AuthenticatedAdmin,
    staffId: number,
    input: {
      displayName?: string;
      phone?: string | null;
      role?: AdminRole;
      isActive?: boolean;
      newPassword?: string;
    },
  ): Promise<AdminUserDto> {
    if (currentAdmin.id === staffId && input.isActive === false) {
      throw new AppError(400, 'VALIDATION_ERROR', '不能停用当前登录的老板账号');
    }
    const passwordHash = input.newPassword ? await hashPassword(input.newPassword) : undefined;
    const updated = await this.adminRepo.updateStaff(staffId, {
      displayName: input.displayName?.trim(),
      phone: input.phone === undefined ? undefined : input.phone?.trim() || null,
      role: input.role,
      isActive: input.isActive,
      passwordHash,
      now: nowIso(),
    });
    if (!updated) throw new AppError(404, 'NOT_FOUND', '员工账号不存在');
    return mapAdminUser(updated);
  }

  // ====== 分类管理 ======
  private inferCategoryIcon(name: string): string {
    if (/药|保健|医/.test(name)) return '/images/cat-medicine.svg';
    if (/干货|菌|菇|坚果|枣/.test(name)) return '/images/cat-dried.svg';
    if (/酒|茅台|汾酒|啤酒|红酒/.test(name)) return '/images/cat-baijiu.svg';
    if (/茶/.test(name)) return '/images/cat-tea.svg';
    if (/槟榔/.test(name)) return '/images/cat-betel.svg';
    if (/零食|小吃|糖|饼|薯/.test(name)) return '/images/cat-snack.svg';
    if (/饮|水|奶|果汁|可乐/.test(name)) return '/images/cat-drink.svg';
    if (/海鲜|水产|鱼|虾/.test(name)) return '/images/cat-seafood.svg';
    if (/日用|生活|百货|洗护|纸巾/.test(name)) return '/images/cat-household.svg';
    if (/果/.test(name)) return '/images/cat-fruit.svg';
    if (/肉|蛋|禽/.test(name)) return '/images/cat-meat.svg';
    if (/米|面|粮|油|调料/.test(name)) return '/images/cat-grain.svg';
    return '/images/cat-veg.svg';
  }

  async listCategories(): Promise<CategoryDto[]> {
    const rows = await this.adminRepo.listAllCategories();
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      iconUrl: r.icon_url,
      sortOrder: r.sort_order,
      isActive: r.is_active === 1,
      showOnHome: r.show_on_home === 1,
      productCount: r.product_count,
    }));
  }

  async createCategory(input: {
    name: string;
    iconUrl?: string | null;
    sortOrder?: number;
    isActive?: boolean;
    showOnHome?: boolean;
  }) {
    const cleanName = input.name.trim();
    const row = await this.adminRepo.createCategory({
      name: cleanName,
      iconUrl: input.iconUrl?.trim() || this.inferCategoryIcon(cleanName),
      sortOrder: input.sortOrder ?? 10,
      isActive: input.isActive ?? true,
      showOnHome: input.showOnHome ?? true,
      now: nowIso(),
    });
    if (!row) throw new AppError(500, 'INTERNAL_ERROR', '新增分类失败');
    return {
      id: row.id,
      name: row.name,
      iconUrl: row.icon_url,
      sortOrder: row.sort_order,
      isActive: row.is_active === 1,
      showOnHome: row.show_on_home === 1,
    };
  }

  async updateCategory(
    id: number,
    input: {
      name?: string;
      iconUrl?: string | null;
      sortOrder?: number;
      isActive?: boolean;
      showOnHome?: boolean;
    },
  ) {
    const row = await this.adminRepo.updateCategory(id, { ...input, now: nowIso() });
    if (!row) throw new AppError(404, 'NOT_FOUND', '分类不存在');
    return {
      id: row.id,
      name: row.name,
      iconUrl: row.icon_url,
      sortOrder: row.sort_order,
      isActive: row.is_active === 1,
      showOnHome: row.show_on_home === 1,
    };
  }

  async deleteCategory(id: number): Promise<void> {
    const cnt = await this.adminRepo.countProductsInCategory(id);
    if (cnt > 0) {
      throw new AppError(409, 'CONFLICT', `该分类下还有 ${cnt} 款商品，请先调整商品分类再删除`);
    }
    const ok = await this.adminRepo.deleteCategory(id);
    if (!ok) throw new AppError(404, 'NOT_FOUND', '分类不存在');
  }

  // ====== 商品与库存管理 ======
  async listProducts(query: {
    categoryId?: number;
    status?: ProductStatus;
    keyword?: string;
    lowStockOnly?: boolean;
    page: number;
    pageSize: number;
  }): Promise<{ items: AdminProductDto[]; total: number; page: number; pageSize: number }> {
    const page = Math.max(1, query.page);
    const pageSize = Math.min(50, Math.max(1, query.pageSize));
    const { products, skus, total } = await this.adminRepo.listAdminProducts({
      ...query,
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });

    const skusByProd = new Map<number, AdminProductDto['skus']>();
    for (const s of skus) {
      const list = skusByProd.get(s.product_id) ?? [];
      list.push({
        id: s.id,
        productId: s.product_id,
        skuCode: s.sku_code,
        specName: s.spec_name,
        priceCents: s.price_cents,
        originalPriceCents: s.original_price_cents,
        costPriceCents: s.cost_price_cents ?? null,
        stock: s.stock,
        lowStockThreshold: s.low_stock_threshold,
        stockBadge: computeStockBadge(s.stock, s.low_stock_threshold),
        isActive: s.is_active === 1,
      });
      skusByProd.set(s.product_id, list);
    }

    const items: AdminProductDto[] = products.map((p) => {
      const pSkus = skusByProd.get(p.id) ?? [];
      const activeSkus = pSkus.filter((s) => s.isActive);
      return {
        id: p.id,
        categoryId: p.category_id,
        categoryName: p.category_name,
        name: p.name,
        subtitle: p.subtitle,
        coverImage: p.cover_image,
        galleryImages: parseGallery(p.gallery_images, p.cover_image),
        description: p.description,
        status: p.status,
        salesCount: p.sales_count,
        sortOrder: p.sort_order,
        hasLowStock: activeSkus.some((s) => s.stock <= s.lowStockThreshold),
        totalStock: activeSkus.reduce((acc, s) => acc + s.stock, 0),
        skus: pSkus,
      };
    });

    return { items, total, page, pageSize };
  }

  async getProduct(id: number): Promise<AdminProductDto> {
    const found = await this.adminRepo.findAdminProduct(id);
    if (!found) throw new AppError(404, 'NOT_FOUND', '商品不存在');
    const mappedSkus = found.skus.map((s) => ({
      id: s.id,
      productId: s.product_id,
      skuCode: s.sku_code,
      specName: s.spec_name,
      priceCents: s.price_cents,
      originalPriceCents: s.original_price_cents,
      costPriceCents: s.cost_price_cents ?? null,
      stock: s.stock,
      lowStockThreshold: s.low_stock_threshold,
      stockBadge: computeStockBadge(s.stock, s.low_stock_threshold),
      isActive: s.is_active === 1,
    }));
    const activeSkus = mappedSkus.filter((s) => s.isActive);
    return {
      id: found.product.id,
      categoryId: found.product.category_id,
      categoryName: found.product.category_name,
      name: found.product.name,
      subtitle: found.product.subtitle,
      coverImage: found.product.cover_image,
      galleryImages: parseGallery(found.product.gallery_images, found.product.cover_image),
      description: found.product.description,
      status: found.product.status,
      salesCount: found.product.sales_count,
      sortOrder: found.product.sort_order,
      hasLowStock: activeSkus.some((s) => s.stock <= s.lowStockThreshold),
      totalStock: activeSkus.reduce((acc, s) => acc + s.stock, 0),
      skus: mappedSkus,
    };
  }

  async createProduct(input: {
    categoryId: number;
    name: string;
    subtitle?: string | null;
    coverImage: string;
    galleryImages?: string[];
    description?: string | null;
    status?: ProductStatus;
    sortOrder?: number;
    skus: Array<{
      skuCode?: string | null;
      specName: string;
      priceCents: number;
      originalPriceCents?: number | null;
      costPriceCents?: number | null;
      stock: number;
      lowStockThreshold?: number;
      isActive?: boolean;
    }>;
  }): Promise<AdminProductDto> {
    const gallery = input.galleryImages?.length ? input.galleryImages : [input.coverImage];
    const id = await this.adminRepo.createProductWithSkus({
      categoryId: input.categoryId,
      name: input.name.trim(),
      subtitle: input.subtitle?.trim() || null,
      coverImage: input.coverImage.trim(),
      galleryImages: gallery,
      description: input.description?.trim() || null,
      status: input.status ?? 'ON_SALE',
      sortOrder: input.sortOrder ?? 10,
      skus: input.skus.map((s) => ({
        skuCode: s.skuCode?.trim() || null,
        specName: s.specName.trim(),
        priceCents: s.priceCents,
        originalPriceCents: s.originalPriceCents ?? null,
        costPriceCents: s.costPriceCents ?? null,
        stock: s.stock,
        lowStockThreshold: s.lowStockThreshold ?? 10,
        isActive: s.isActive ?? true,
      })),
      now: nowIso(),
    });
    return this.getProduct(id);
  }

  async updateProduct(
    id: number,
    admin: AuthenticatedAdmin,
    input: {
      categoryId: number;
      name: string;
      subtitle?: string | null;
      coverImage: string;
      galleryImages?: string[];
      description?: string | null;
      status: ProductStatus;
      sortOrder?: number;
      skus: Array<{
        id?: number;
        skuCode?: string | null;
        specName: string;
        priceCents: number;
        originalPriceCents?: number | null;
        costPriceCents?: number | null;
        stock: number;
        lowStockThreshold?: number;
        isActive?: boolean;
      }>;
    },
  ): Promise<AdminProductDto> {
    const existing = await this.adminRepo.findAdminProduct(id);
    if (!existing) throw new AppError(404, 'NOT_FOUND', '商品不存在');

    const gallery = input.galleryImages?.length ? input.galleryImages : [input.coverImage];
    await this.adminRepo.updateProductWithSkus(id, {
      categoryId: input.categoryId,
      name: input.name.trim(),
      subtitle: input.subtitle?.trim() || null,
      coverImage: input.coverImage.trim(),
      galleryImages: gallery,
      description: input.description?.trim() || null,
      status: input.status,
      sortOrder: input.sortOrder ?? existing.product.sort_order,
      skus: input.skus.map((s) => ({
        id: s.id,
        skuCode: s.skuCode?.trim() || null,
        specName: s.specName.trim(),
        priceCents: s.priceCents,
        originalPriceCents: s.originalPriceCents ?? null,
        costPriceCents: s.costPriceCents ?? null,
        stock: s.stock,
        lowStockThreshold: s.lowStockThreshold ?? 10,
        isActive: s.isActive ?? true,
      })),
      adminId: admin.id,
      now: nowIso(),
    });
    return this.getProduct(id);
  }

  async toggleProductStatus(id: number, status: ProductStatus): Promise<void> {
    const ok = await this.adminRepo.updateProductStatus(id, status, nowIso());
    if (!ok) throw new AppError(404, 'NOT_FOUND', '商品不存在');
  }

  async deleteProduct(id: number): Promise<void> {
    const ok = await this.adminRepo.softDeleteProduct(id, nowIso());
    if (!ok) throw new AppError(404, 'NOT_FOUND', '商品不存在');
  }

  async adjustSkuStock(
    skuId: number,
    admin: AuthenticatedAdmin,
    input: { stock: number; lowStockThreshold?: number; remark?: string },
  ): Promise<void> {
    const ok = await this.adminRepo.adjustSkuStock(
      skuId,
      input.stock,
      input.lowStockThreshold,
      admin.id,
      input.remark?.trim() || '后台人工调整库存',
      nowIso(),
    );
    if (!ok) throw new AppError(404, 'NOT_FOUND', 'SKU 规格不存在');
  }

  async listLowStockSkus(): Promise<LowStockSkuDto[]> {
    const rows = await this.adminRepo.listLowStockSkus();
    return rows.map((r) => ({
      skuId: r.sku_id,
      productId: r.product_id,
      productName: r.product_name,
      coverImage: r.cover_image,
      specName: r.spec_name,
      skuCode: r.sku_code,
      stock: r.stock,
      lowStockThreshold: r.low_stock_threshold,
      priceCents: r.price_cents,
    }));
  }

  async listInventoryLogs(page: number, pageSize: number): Promise<{ items: InventoryLogDto[]; total: number }> {
    const safePage = Math.max(1, page);
    const safeSize = Math.min(50, Math.max(1, pageSize));
    const { items, total } = await this.adminRepo.listInventoryLogs(safeSize, (safePage - 1) * safeSize);
    return {
      total,
      items: items.map((r) => ({
        id: r.id,
        skuId: r.sku_id,
        productName: r.product_name,
        specName: r.spec_name,
        changeType: r.change_type,
        delta: r.delta,
        stockAfter: r.stock_after,
        orderId: r.order_id,
        operatorName: r.operator_name,
        remark: r.remark,
        createdAt: r.created_at,
      })),
    };
  }

  // ====== 订单管理 ======
  async listOrders(query: {
    orderNo?: string;
    phone?: string;
    status?: string;
    fulfillmentType?: string;
    isNextDay?: boolean;
    dateFrom?: string;
    dateTo?: string;
    page: number;
    pageSize: number;
  }): Promise<{ items: OrderListItemDto[]; total: number; page: number; pageSize: number }> {
    const page = Math.max(1, query.page);
    const pageSize = Math.min(50, Math.max(1, query.pageSize));
    const { orders, items, total } = await this.adminRepo.listAdminOrders({
      ...query,
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });

    const itemsByOrder = new Map<number, typeof items>();
    for (const i of items) {
      const list = itemsByOrder.get(i.order_id) ?? [];
      list.push(i);
      itemsByOrder.set(i.order_id, list);
    }

    return {
      total,
      page,
      pageSize,
      items: orders.map((o) => {
        const ordItems = itemsByOrder.get(o.id) ?? [];
        return {
          id: o.id,
          orderNo: o.order_no,
          fulfillmentType: o.fulfillment_type,
          status: o.status,
          isNextDay: o.is_next_day === 1,
          scheduledDate: o.scheduled_date,
          itemsTotalCents: o.items_total_cents,
          deliveryFeeCents: o.delivery_fee_cents,
          discountCents: o.discount_cents,
          payableCents: o.payable_cents,
          pickupCode: o.pickup_code,
          contactName: o.contact_name,
          contactPhone: o.contact_phone,
          createdAt: o.created_at,
          itemCount: ordItems.reduce((sum, x) => sum + x.quantity, 0),
          itemsPreview: ordItems.slice(0, 3).map((i) => ({
            id: i.id,
            productId: i.product_id,
            skuId: i.sku_id,
            productName: i.product_name,
            specName: i.spec_name,
            coverImage: i.cover_image,
            unitPriceCents: i.unit_price_cents,
            quantity: i.quantity,
            subtotalCents: i.subtotal_cents,
          })),
        };
      }),
    };
  }

  async getOrderDetail(orderId: number): Promise<OrderDetailDto> {
    const detail = await this.orderRepo.findOrderWithDetails(orderId);
    if (!detail) throw new AppError(404, 'NOT_FOUND', '订单不存在');
    const { order, items, delivery, refunds, logs } = detail;
    return {
      id: order.id,
      orderNo: order.order_no,
      fulfillmentType: order.fulfillment_type,
      status: order.status,
      previousStatus: order.previous_status,
      isNextDay: order.is_next_day === 1,
      scheduledDate: order.scheduled_date,
      itemsTotalCents: order.items_total_cents,
      deliveryFeeCents: order.delivery_fee_cents,
      discountCents: order.discount_cents,
      payableCents: order.payable_cents,
      earnedPoints: order.earned_points,
      pickupCode: order.pickup_code,
      pickupVerifiedAt: order.pickup_verified_at,
      contactName: order.contact_name,
      contactPhone: order.contact_phone,
      deliveryAddress: order.delivery_address,
      buyerRemark: order.buyer_remark,
      sellerRemark: order.seller_remark,
      paymentStatus: order.payment_status,
      mockPaymentRef: order.mock_payment_ref,
      paidAt: order.paid_at,
      confirmedAt: order.confirmed_at,
      completedAt: order.completed_at,
      cancelledAt: order.cancelled_at,
      createdAt: order.created_at,
      items: items.map((i) => ({
        id: i.id,
        productId: i.product_id,
        skuId: i.sku_id,
        productName: i.product_name,
        specName: i.spec_name,
        coverImage: i.cover_image,
        unitPriceCents: i.unit_price_cents,
        quantity: i.quantity,
        subtotalCents: i.subtotal_cents,
      })),
      delivery: delivery
        ? {
            id: delivery.id,
            courierName: delivery.courier_name,
            courierPhone: delivery.courier_phone,
            status: delivery.status,
            assignedAt: delivery.assigned_at,
            dispatchedAt: delivery.dispatched_at,
            deliveredAt: delivery.delivered_at,
            signRemark: delivery.sign_remark,
          }
        : null,
      refunds: refunds.map((r) => ({
        id: r.id,
        refundNo: r.refund_no,
        amountCents: r.amount_cents,
        reason: r.reason,
        status: r.status,
        stockRestored: r.stock_restored === 1,
        handleRemark: r.handle_remark,
        requestedAt: r.requested_at,
        handledAt: r.handled_at,
      })),
      logs: logs.map((l) => ({
        id: l.id,
        operatorRole: l.operator_role,
        operatorName: l.operator_name,
        action: l.action,
        fromStatus: l.from_status,
        toStatus: l.to_status,
        remark: l.remark,
        createdAt: l.created_at,
      })),
    };
  }

  async advanceOrderStatus(
    orderId: number,
    admin: AuthenticatedAdmin,
    action: 'CONFIRM' | 'READY_FOR_PICKUP' | 'COMPLETE',
    remark?: string,
  ): Promise<OrderDetailDto> {
    const detail = await this.orderRepo.findOrderWithDetails(orderId);
    if (!detail) throw new AppError(404, 'NOT_FOUND', '订单不存在');
    const order = detail.order;

    let toStatus: OrderStatus;
    let extraCol: 'confirmed_at' | 'completed_at' | undefined;
    let defaultRemark = '';

    if (action === 'CONFIRM') {
      if (order.status !== 'PENDING_CONFIRM') {
        throw new AppError(409, 'INVALID_ORDER_STATE', '仅「待确认」订单可确认接单并开始备货');
      }
      toStatus = 'PREPARING';
      extraCol = 'confirmed_at';
      defaultRemark = '门店确认接单，开始备货';
    } else if (action === 'READY_FOR_PICKUP') {
      if (order.fulfillment_type !== 'PICKUP') {
        throw new AppError(409, 'INVALID_ORDER_STATE', '仅到店自提订单可标记为「待自提」');
      }
      if (order.status !== 'PREPARING') {
        throw new AppError(409, 'INVALID_ORDER_STATE', '仅「备货中」的自提订单可标记为待自提');
      }
      toStatus = 'READY_FOR_PICKUP';
      defaultRemark = `备货完成，等待顾客凭自提码 ${order.pickup_code} 到店自提`;
    } else {
      if (order.status !== 'DELIVERING' && order.status !== 'READY_FOR_PICKUP') {
        throw new AppError(409, 'INVALID_ORDER_STATE', '仅「配送中」或「待自提」订单可直接标记完成');
      }
      toStatus = 'COMPLETED';
      extraCol = 'completed_at';
      defaultRemark = '门店确认订单完成';
    }

    await this.adminRepo.transitionOrderStatus({
      orderId: order.id,
      fromStatus: order.status,
      toStatus,
      action,
      adminId: admin.id,
      adminRole: admin.role,
      adminName: admin.displayName,
      remark: remark?.trim() || defaultRemark,
      extraTimestampCol: extraCol,
      now: nowIso(),
    });
    return this.getOrderDetail(order.id);
  }

  async updateSellerRemark(orderId: number, admin: AuthenticatedAdmin, sellerRemark: string): Promise<OrderDetailDto> {
    const detail = await this.orderRepo.findOrderWithDetails(orderId);
    if (!detail) throw new AppError(404, 'NOT_FOUND', '订单不存在');
    await this.adminRepo.updateSellerRemark({
      orderId,
      currentStatus: detail.order.status,
      sellerRemark: sellerRemark.trim(),
      adminId: admin.id,
      adminRole: admin.role,
      adminName: admin.displayName,
      now: nowIso(),
    });
    return this.getOrderDetail(orderId);
  }

  async deleteOrder(
    orderId: number,
    verifyCode: string,
    admin: AuthenticatedAdmin,
  ): Promise<{ deletedOrderNo: string; stockRestored: boolean; restoredQty: number }> {
    const ORDER_DELETE_CODE = '8899';
    if (!constantTimeEqual(verifyCode.trim(), ORDER_DELETE_CODE)) {
      throw new AppError(400, 'VALIDATION_ERROR', '删除验证码错误，请输入正确的 4 位验证码');
    }
    const detail = await this.orderRepo.findOrderWithDetails(orderId);
    if (!detail) {
      throw new AppError(404, 'NOT_FOUND', '订单不存在或已被删除');
    }
    // 若订单尚未取消或退款，删除时自动把商品库存回补到对应 SKU（避免重复回补）
    const restoreStock = detail.order.status !== 'CANCELLED' && detail.order.status !== 'REFUNDED';
    const items = detail.items.map((it) => ({ skuId: it.sku_id, quantity: it.quantity }));
    const restoredQty = restoreStock ? items.reduce((sum, i) => sum + i.quantity, 0) : 0;

    await this.adminRepo.deleteOrderAtomically({
      orderId,
      orderNo: detail.order.order_no,
      restoreStock,
      items,
      operatorAdminId: admin.id,
      now: nowIso(),
    });
    console.log(
      JSON.stringify({
        event: 'order_deleted',
        orderId,
        orderNo: detail.order.order_no,
        stockRestored: restoreStock,
        restoredQty,
        operatorId: admin.id,
        operatorRole: admin.role,
        operatorName: admin.displayName,
      }),
    );
    return { deletedOrderNo: detail.order.order_no, stockRestored: restoreStock, restoredQty };
  }

  // ====== 配送与自提核销 ======
  async listDeliveries(status?: string, keyword?: string): Promise<AdminDeliveryItemDto[]> {
    const rows = await this.adminRepo.listDeliveries(status, keyword);
    return rows.map((r) => ({
      deliveryId: r.delivery_id,
      orderId: r.order_id,
      orderNo: r.order_no,
      orderStatus: r.order_status,
      isNextDay: r.is_next_day === 1,
      scheduledDate: r.scheduled_date,
      contactName: r.contact_name,
      contactPhone: r.contact_phone,
      deliveryAddress: r.delivery_address,
      payableCents: r.payable_cents,
      courierName: r.courier_name,
      courierPhone: r.courier_phone,
      status: r.status,
      assignedAt: r.assigned_at,
      dispatchedAt: r.dispatched_at,
      deliveredAt: r.delivered_at,
      signRemark: r.sign_remark,
      createdAt: r.created_at,
    }));
  }

  async updateDelivery(
    orderId: number,
    admin: AuthenticatedAdmin,
    input: {
      courierName: string;
      courierPhone: string;
      status: DeliveryStatus;
      signRemark?: string | null;
    },
  ): Promise<OrderDetailDto> {
    const detail = await this.orderRepo.findOrderWithDetails(orderId);
    if (!detail) throw new AppError(404, 'NOT_FOUND', '订单不存在');
    const order = detail.order;
    if (order.fulfillment_type !== 'DELIVERY') {
      throw new AppError(409, 'INVALID_ORDER_STATE', '该订单为到店自提，无需配送单');
    }
    if (['CANCELLED', 'REFUNDED', 'REFUND_REQUESTED'].includes(order.status)) {
      throw new AppError(409, 'INVALID_ORDER_STATE', '已取消或退款中的订单不可变更配送状态');
    }

    await this.adminRepo.updateDeliveryAtomically({
      order,
      courierName: input.courierName.trim(),
      courierPhone: input.courierPhone.trim(),
      deliveryStatus: input.status,
      signRemark: input.signRemark?.trim() || null,
      adminId: admin.id,
      adminRole: admin.role,
      adminName: admin.displayName,
      now: nowIso(),
    });
    return this.getOrderDetail(orderId);
  }

  async verifyPickupCode(pickupCode: string, admin: AuthenticatedAdmin): Promise<OrderDetailDto> {
    const order = await this.adminRepo.findOrderByPickupCode(pickupCode.trim());
    if (!order) {
      throw new AppError(400, 'INVALID_PICKUP_CODE', '自提码不存在，请核对后重新输入');
    }
    if (order.status === 'COMPLETED') {
      throw new AppError(400, 'INVALID_PICKUP_CODE', '该自提码已核销取货完成');
    }
    if (order.status !== 'READY_FOR_PICKUP' && order.status !== 'PREPARING') {
      throw new AppError(400, 'INVALID_PICKUP_CODE', `该订单当前状态为【${order.status}】，不可核销自提`);
    }

    const now = nowIso();
    await this.adminRepo.transitionOrderStatus({
      orderId: order.id,
      fromStatus: order.status,
      toStatus: 'COMPLETED',
      action: 'VERIFY_PICKUP',
      adminId: admin.id,
      adminRole: admin.role,
      adminName: admin.displayName,
      remark: `核销自提码 ${pickupCode.trim()} 成功，顾客已取货`,
      extraTimestampCol: 'pickup_verified_at',
      now,
    });
    // 同步记录 completed_at
    await this.adminRepo.transitionOrderStatus({
      orderId: order.id,
      fromStatus: 'COMPLETED',
      toStatus: 'COMPLETED',
      action: 'COMPLETE',
      adminId: admin.id,
      adminRole: admin.role,
      adminName: admin.displayName,
      remark: '自提订单自动结单',
      extraTimestampCol: 'completed_at',
      now,
    });

    return this.getOrderDetail(order.id);
  }

  // ====== 退款审批与主动退款 ======
  async listRefunds(status?: string, page = 1, pageSize = 30): Promise<{ items: AdminRefundItemDto[]; total: number }> {
    const safePage = Math.max(1, page);
    const safeSize = Math.min(50, Math.max(1, pageSize));
    const { items, total } = await this.adminRepo.listRefunds(status, safeSize, (safePage - 1) * safeSize);
    return {
      total,
      items: items.map((r) => ({
        id: r.id,
        refundNo: r.refund_no,
        orderId: r.order_id,
        orderNo: r.order_no,
        contactName: r.contact_name,
        contactPhone: r.contact_phone,
        amountCents: r.amount_cents,
        reason: r.reason,
        status: r.status,
        stockRestored: r.stock_restored === 1,
        handledByName: r.handled_by_name,
        handleRemark: r.handle_remark,
        requestedAt: r.requested_at,
        handledAt: r.handled_at,
      })),
    };
  }

  async approveRefund(refundId: number, admin: AuthenticatedAdmin, handleRemark?: string): Promise<OrderDetailDto> {
    const refund = await this.adminRepo.findRefundById(refundId);
    if (!refund) throw new AppError(404, 'NOT_FOUND', '退款申请单不存在');
    if (refund.status !== 'PENDING') {
      throw new AppError(409, 'INVALID_ORDER_STATE', '该退款申请已处理完成');
    }
    const detail = await this.orderRepo.findOrderWithDetails(refund.order_id);
    if (!detail) throw new AppError(404, 'NOT_FOUND', '关联订单不存在');

    await paymentProvider.createMockRefund({
      orderNo: detail.order.order_no,
      refundNo: refund.refund_no,
      amountCents: refund.amount_cents,
    });

    await this.adminRepo.approveRefundAtomically({
      refund,
      order: detail.order,
      items: detail.items,
      adminId: admin.id,
      adminRole: admin.role,
      adminName: admin.displayName,
      handleRemark: handleRemark?.trim() || '同意退款，原路模拟退回并已恢复库存',
      now: nowIso(),
    });
    return this.getOrderDetail(detail.order.id);
  }

  async rejectRefund(refundId: number, admin: AuthenticatedAdmin, handleRemark: string): Promise<OrderDetailDto> {
    const refund = await this.adminRepo.findRefundById(refundId);
    if (!refund) throw new AppError(404, 'NOT_FOUND', '退款申请单不存在');
    if (refund.status !== 'PENDING') {
      throw new AppError(409, 'INVALID_ORDER_STATE', '该退款申请已处理完成');
    }
    const detail = await this.orderRepo.findOrderWithDetails(refund.order_id);
    if (!detail) throw new AppError(404, 'NOT_FOUND', '关联订单不存在');

    const restoreStatus: OrderStatus = detail.order.previous_status ?? 'PREPARING';
    await this.adminRepo.rejectRefundAtomically({
      refund,
      order: detail.order,
      restoreStatus,
      adminId: admin.id,
      adminRole: admin.role,
      adminName: admin.displayName,
      handleRemark: handleRemark.trim(),
      now: nowIso(),
    });
    return this.getOrderDetail(detail.order.id);
  }

  async directRefundOrder(orderId: number, admin: AuthenticatedAdmin, reason: string): Promise<OrderDetailDto> {
    const detail = await this.orderRepo.findOrderWithDetails(orderId);
    if (!detail) throw new AppError(404, 'NOT_FOUND', '订单不存在');
    if (['CANCELLED', 'REFUNDED'].includes(detail.order.status)) {
      throw new AppError(409, 'INVALID_ORDER_STATE', '该订单已取消或已退款');
    }

    const refundNo = generateRefundNo();
    await paymentProvider.createMockRefund({
      orderNo: detail.order.order_no,
      refundNo,
      amountCents: detail.order.payable_cents,
    });

    await this.adminRepo.directRefundOrderAtomically({
      refundNo,
      order: detail.order,
      items: detail.items,
      reason: reason.trim(),
      adminId: admin.id,
      adminRole: admin.role,
      adminName: admin.displayName,
      now: nowIso(),
    });
    return this.getOrderDetail(orderId);
  }

  // ====== 营销与门店设置 ======
  async listCoupons(): Promise<AdminCouponStatsDto[]> {
    const rows = await this.adminRepo.listAdminCoupons();
    return rows.map((c) => ({
      id: c.id,
      name: c.name,
      type: c.type,
      minOrderCents: c.min_order_cents,
      discountCents: c.discount_cents,
      discountRate: c.discount_rate,
      maxDiscountCents: c.max_discount_cents,
      totalQuantity: c.total_quantity,
      claimedQuantity: c.claimed_quantity,
      usedQuantity: c.used_quantity,
      perUserLimit: c.per_user_limit,
      startAt: c.start_at,
      endAt: c.end_at,
      isActive: c.is_active === 1,
    }));
  }

  async createCoupon(input: {
    name: string;
    type: CouponType;
    minOrderCents: number;
    discountCents?: number | null;
    discountRate?: number | null;
    maxDiscountCents?: number | null;
    totalQuantity: number;
    perUserLimit: number;
    startAt: string;
    endAt: string;
    isActive?: boolean;
  }) {
    return this.adminRepo.createCoupon({
      name: input.name.trim(),
      type: input.type,
      minOrderCents: input.minOrderCents,
      discountCents: input.type === 'DISCOUNT' ? null : (input.discountCents ?? 0),
      discountRate: input.type === 'DISCOUNT' ? (input.discountRate ?? 90) : null,
      maxDiscountCents: input.type === 'DISCOUNT' ? (input.maxDiscountCents ?? null) : null,
      totalQuantity: input.totalQuantity,
      perUserLimit: input.perUserLimit,
      startAt: input.startAt,
      endAt: input.endAt,
      isActive: input.isActive ?? true,
      now: nowIso(),
    });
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
  ) {
    const updated = await this.adminRepo.updateCoupon(id, input, nowIso());
    if (!updated) throw new AppError(404, 'NOT_FOUND', '优惠券不存在');
    return updated;
  }

  async listBanners(): Promise<BannerDto[]> {
    const rows = await this.adminRepo.listAllBanners();
    return rows.map((b) => ({
      id: b.id,
      title: b.title,
      imageUrl: b.image_url,
      linkType: b.link_type,
      linkTargetId: b.link_target_id,
      linkUrl: b.link_url ?? null,
      sortOrder: b.sort_order,
      isActive: b.is_active === 1,
    }));
  }

  async createBanner(input: {
    title: string;
    imageUrl: string;
    linkType: BannerLinkType;
    linkTargetId?: number | null;
    linkUrl?: string | null;
    sortOrder?: number;
    isActive?: boolean;
  }) {
    return this.adminRepo.createBanner({
      title: input.title.trim(),
      imageUrl: input.imageUrl.trim(),
      linkType: input.linkType,
      linkTargetId: input.linkTargetId ?? null,
      linkUrl: input.linkUrl?.trim() || null,
      sortOrder: input.sortOrder ?? 10,
      isActive: input.isActive ?? true,
      now: nowIso(),
    });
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
  ) {
    const cleanInput = {
      ...input,
      linkUrl: input.linkUrl === undefined ? undefined : input.linkUrl?.trim() || null,
    };
    const updated = await this.adminRepo.updateBanner(id, cleanInput, nowIso());
    if (!updated) throw new AppError(404, 'NOT_FOUND', 'Banner 不存在');
    return updated;
  }

  async deleteBanner(id: number): Promise<void> {
    const ok = await this.adminRepo.deleteBanner(id);
    if (!ok) throw new AppError(404, 'NOT_FOUND', 'Banner 不存在');
  }

  async listAnnouncements(): Promise<AnnouncementDto[]> {
    const rows = await this.adminRepo.listAllAnnouncements();
    return rows.map((a) => ({
      id: a.id,
      content: a.content,
      sortOrder: a.sort_order,
      isActive: a.is_active === 1,
    }));
  }

  async createAnnouncement(input: { content: string; sortOrder?: number; isActive?: boolean }) {
    return this.adminRepo.createAnnouncement({
      content: input.content.trim(),
      sortOrder: input.sortOrder ?? 10,
      isActive: input.isActive ?? true,
      now: nowIso(),
    });
  }

  async updateAnnouncement(
    id: number,
    input: Partial<{ content: string; sortOrder: number; isActive: boolean }>,
  ) {
    const updated = await this.adminRepo.updateAnnouncement(id, input, nowIso());
    if (!updated) throw new AppError(404, 'NOT_FOUND', '公告不存在');
    return updated;
  }

  async deleteAnnouncement(id: number): Promise<void> {
    const ok = await this.adminRepo.deleteAnnouncement(id);
    if (!ok) throw new AppError(404, 'NOT_FOUND', '公告不存在');
  }

  async getStoreSettings() {
    return this.storeService.getPublicSettings();
  }

  async updateStoreSettings(input: {
    storeName: string;
    storeAddress: string;
    storePhone: string;
    storeWhatsapp?: string | null;
    openTime: string;
    closeTime: string;
    baseDeliveryFeeCents: number;
    freeDeliveryEnabled: boolean;
    freeDeliveryThresholdCents: number;
    deliveryScopeDesc?: string | null;
    pointsPerYuan: number;
  }) {
    await this.adminRepo.updateStoreSettings({
      ...input,
      storeName: input.storeName.trim(),
      storeAddress: input.storeAddress.trim(),
      storePhone: input.storePhone.trim(),
      storeWhatsapp: input.storeWhatsapp?.trim() || null,
      deliveryScopeDesc: input.deliveryScopeDesc?.trim() || null,
      now: nowIso(),
    });
    return this.storeService.getPublicSettings();
  }

  // ====== 数据看板 ======
  async getDashboardSummary(admin: AuthenticatedAdmin): Promise<DashboardSummaryDto> {
    const timeStatus = getStoreTimeStatus('08:00', '20:00', this.timezoneOffsetMinutes);
    const localDayStartMs =
      Date.parse(`${timeStatus.todayLocalDate}T00:00:00.000Z`) - this.timezoneOffsetMinutes * 60_000;
    const todayUtcStart = new Date(localDayStartMs).toISOString();
    const todayUtcEnd = new Date(localDayStartMs + 86_400_000).toISOString();

    const m = await this.adminRepo.getDashboardMetrics(todayUtcStart, todayUtcEnd);
    const isOwner = admin.role === 'OWNER';
    const avg = m.todayOrderCount > 0 ? Math.round(m.todayRevenueCents / m.todayOrderCount) : 0;

    return {
      todayDate: timeStatus.todayLocalDate,
      todayRevenueCents: isOwner ? m.todayRevenueCents : null,
      todayOrderCount: m.todayOrderCount,
      todayAvgOrderCents: isOwner ? avg : null,
      pendingConfirmCount: m.pendingConfirmCount,
      preparingCount: m.preparingCount,
      deliveringCount: m.deliveringCount,
      readyForPickupCount: m.readyForPickupCount,
      pendingRefundCount: m.pendingRefundCount,
      lowStockSkuCount: m.lowStockSkuCount,
    };
  }

  async getTopProducts(range: 'today' | '7d' | '30d' | 'all'): Promise<TopProductItemDto[]> {
    let sinceIso: string | null = null;
    if (range === 'today') {
      const timeStatus = getStoreTimeStatus('08:00', '20:00', this.timezoneOffsetMinutes);
      const localDayStartMs =
        Date.parse(`${timeStatus.todayLocalDate}T00:00:00.000Z`) - this.timezoneOffsetMinutes * 60_000;
      sinceIso = new Date(localDayStartMs).toISOString();
    } else if (range === '7d') {
      sinceIso = new Date(Date.now() - 7 * 86_400_000).toISOString();
    } else if (range === '30d') {
      sinceIso = new Date(Date.now() - 30 * 86_400_000).toISOString();
    }

    const rows = await this.adminRepo.getTopProducts(sinceIso);
    return rows.map((r) => ({
      productId: r.product_id,
      productName: r.product_name,
      coverImage: r.cover_image,
      totalQuantity: r.total_quantity,
      totalRevenueCents: r.total_revenue_cents,
    }));
  }

  async getInventoryStats(admin: AuthenticatedAdmin): Promise<InventoryStatsResponseDto> {
    const isOwner = admin.role === 'OWNER';
    const { prodSummary, skuSummary, byCategory } = await this.adminRepo.getInventoryStats();

    return {
      summary: {
        totalProducts: Number(prodSummary?.total_products ?? 0),
        onSaleProducts: Number(prodSummary?.on_sale_products ?? 0),
        offSaleProducts: Number(prodSummary?.off_sale_products ?? 0),
        totalSkus: Number(skuSummary?.total_skus ?? 0),
        totalStock: Number(skuSummary?.total_stock ?? 0),
        totalValueCents: isOwner ? Number(skuSummary?.total_value_cents ?? 0) : null,
        totalCostValueCents: isOwner ? Number(skuSummary?.total_cost_value_cents ?? 0) : null,
        onSaleStock: Number(skuSummary?.on_sale_stock ?? 0),
        onSaleValueCents: isOwner ? Number(skuSummary?.on_sale_value_cents ?? 0) : null,
        lowStockSkuCount: Number(skuSummary?.low_stock_sku_count ?? 0),
        outOfStockSkuCount: Number(skuSummary?.out_of_stock_sku_count ?? 0),
      },
      byCategory: byCategory.map((c) => ({
        categoryId: c.category_id,
        categoryName: c.category_name,
        productCount: Number(c.product_count ?? 0),
        skuCount: Number(c.sku_count ?? 0),
        totalStock: Number(c.total_stock ?? 0),
        totalValueCents: isOwner ? Number(c.total_value_cents ?? 0) : null,
        lowStockSkuCount: Number(c.low_stock_sku_count ?? 0),
        outOfStockSkuCount: Number(c.out_of_stock_sku_count ?? 0),
      })),
    };
  }

  async getCustomerOrderStats(
    admin: AuthenticatedAdmin,
    query: {
      range: 'today' | '7d' | '30d' | 'all';
      keyword?: string;
      sort: 'spent' | 'orders' | 'recent';
      limit?: number;
    },
  ): Promise<CustomerOrderStatsResponseDto> {
    const timeStatus = getStoreTimeStatus('08:00', '20:00', this.timezoneOffsetMinutes);
    const localDayStartMs =
      Date.parse(`${timeStatus.todayLocalDate}T00:00:00.000Z`) - this.timezoneOffsetMinutes * 60_000;
    const todayUtcStart = new Date(localDayStartMs).toISOString();

    let sinceIso: string | null = null;
    if (query.range === 'today') {
      sinceIso = todayUtcStart;
    } else if (query.range === '7d') {
      sinceIso = new Date(Date.now() - 7 * 86_400_000).toISOString();
    } else if (query.range === '30d') {
      sinceIso = new Date(Date.now() - 30 * 86_400_000).toISOString();
    }

    const isOwner = admin.role === 'OWNER';
    const limit = Math.min(200, Math.max(1, query.limit ?? 100));
    const { totalCustomers, todayVisitors, rows } = await this.adminRepo.getCustomerOrderStats({
      sinceIso,
      todayUtcStart,
      keyword: query.keyword,
      sort: query.sort,
      limit,
    });

    let repeatCustomers = 0;
    let totalValidOrders = 0;
    let totalSpentCents = 0;

    const items = rows.map((r) => {
      const validOrders = Number(r.valid_orders || 0);
      const spent = Number(r.total_spent_cents || 0);
      if (validOrders >= 2) repeatCustomers += 1;
      totalValidOrders += validOrders;
      totalSpentCents += spent;

      return {
        customerId: r.customer_id,
        nickname: r.nickname || r.latest_contact_name || `访客 #${r.customer_id}`,
        phone: r.phone,
        latestContactName: r.latest_contact_name,
        latestContactPhone: r.latest_contact_phone,
        pointsBalance: r.points_balance,
        totalOrders: Number(r.total_orders || 0),
        validOrders,
        completedOrders: Number(r.completed_orders || 0),
        cancelledOrders: Number(r.cancelled_orders || 0),
        refundedOrders: Number(r.refunded_orders || 0),
        totalSpentCents: isOwner ? spent : null,
        avgOrderCents: isOwner ? (validOrders > 0 ? Math.round(spent / validOrders) : 0) : null,
        lastOrderAt: r.last_order_at,
      };
    });

    return {
      summary: {
        totalCustomers,
        todayVisitors,
        orderedCustomers: items.length,
        repeatCustomers,
        totalValidOrders,
        totalSpentCents: isOwner ? totalSpentCents : null,
      },
      items,
    };
  }
}
