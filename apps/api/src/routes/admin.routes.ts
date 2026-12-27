import { Hono } from 'hono';
import { z } from 'zod';
import { AppError } from '../lib/errors';
import { created, ok } from '../lib/response';
import { adminAuthMiddleware, requireRole } from '../middleware/admin-auth';
import type { AppEnv } from '../middleware/guest-auth';
import { AdminService } from '../services/admin.service';
import { AirShipmentService } from '../services/air-shipment.service';
import { RiskService } from '../services/risk.service';
import { UploadService } from '../services/upload.service';

export const adminRoutes = new Hono<AppEnv>();

function getTzOffset(env: Env): number {
  const parsed = Number(env.STORE_TIMEZONE_OFFSET_MINUTES ?? 480);
  return Number.isFinite(parsed) ? parsed : 480;
}

// 登录（无需 Token）
const loginSchema = z.object({
  username: z.string().trim().min(1, '请输入用户名'),
  password: z.string().min(1, '请输入密码'),
});

adminRoutes.post('/auth/login', async (c) => {
  const parsed = loginSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '请填写用户名与密码');
  }
  const secret = c.env.JWT_SECRET;
  if (!secret) throw new AppError(500, 'INTERNAL_ERROR', '服务器未配置 JWT_SECRET');
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  const data = await service.login(parsed.data.username, parsed.data.password, secret);
  return ok(c, data);
});

// 以下所有路由必须登录卖家后台
adminRoutes.use('*', adminAuthMiddleware);

adminRoutes.get('/auth/me', async (c) => {
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  const user = await service.getMe(c.get('admin').id);
  return ok(c, user);
});

// ====== 图片本地上传（支援商品图与首页广告图） ======
adminRoutes.post('/uploads/image', async (c) => {
  const uploadService = new UploadService(c.env.DB);
  const contentType = c.req.header('Content-Type') ?? '';

  if (contentType.includes('multipart/form-data')) {
    const form = await c.req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) {
      throw new AppError(400, 'VALIDATION_ERROR', '请选择要上传的图片文件');
    }
    const buf = await file.arrayBuffer();
    const result = await uploadService.uploadImageBytes(
      new Uint8Array(buf),
      file.type || 'image/jpeg',
      c.get('admin').id,
    );
    return created(c, result);
  }

  const parsed = z.object({ dataUrl: z.string().min(20) }).safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', '请上传有效的图片文件');
  }
  const result = await uploadService.uploadImageDataUrl(parsed.data.dataUrl, c.get('admin').id);
  return created(c, result);
});

// ====== 员工与权限管理（仅老板） ======
const createStaffSchema = z.object({
  username: z.string().trim().min(3, '用户名至少 3 字符').max(50),
  password: z.string().min(6, '密码至少 6 位').max(64),
  displayName: z.string().trim().min(1, '请填写姓名').max(50),
  phone: z.string().trim().max(30).nullable().optional(),
  role: z.enum(['OWNER', 'STAFF']).default('STAFF'),
});

const updateStaffSchema = z.object({
  displayName: z.string().trim().min(1).max(50).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  role: z.enum(['OWNER', 'STAFF']).optional(),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(6).max(64).optional(),
});

adminRoutes.get('/staff', requireRole('OWNER'), async (c) => {
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.listStaff());
});

adminRoutes.post('/staff', requireRole('OWNER'), async (c) => {
  const parsed = createStaffSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '员工资料格式无效');
  }
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return created(c, await service.createStaff(parsed.data));
});

adminRoutes.patch('/staff/:id', requireRole('OWNER'), async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'VALIDATION_ERROR', 'ID 无效');
  const parsed = updateStaffSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '更新参数无效');
  }
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.updateStaff(c.get('admin'), id, parsed.data));
});

// ====== 商品分类管理 ======
const categorySchema = z.object({
  name: z.string().trim().min(1, '请输入分类名称').max(50),
  iconUrl: z.string().trim().max(500).nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).default(10),
  isActive: z.boolean().default(true),
  showOnHome: z.boolean().default(true),
});

adminRoutes.get('/categories', async (c) => {
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.listCategories());
});

adminRoutes.post('/categories', async (c) => {
  const parsed = categorySchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '分类参数无效');
  }
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return created(c, await service.createCategory(parsed.data));
});

adminRoutes.patch('/categories/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'VALIDATION_ERROR', '分类 ID 无效');
  const parsed = categorySchema.partial().safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', '分类更新参数无效');
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.updateCategory(id, parsed.data));
});

adminRoutes.delete('/categories/:id', requireRole('OWNER'), async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'VALIDATION_ERROR', '分类 ID 无效');
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  await service.deleteCategory(id);
  return ok(c, { deleted: true });
});

// ====== 商品、SKU 与库存预警管理 ======
const skuInputSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  skuCode: z.string().trim().max(64).nullable().optional(),
  specName: z.string().trim().min(1, '请填写规格名称').max(80),
  priceCents: z.coerce.number().int().min(0),
  originalPriceCents: z.coerce.number().int().min(0).nullable().optional(),
  costPriceCents: z.coerce.number().int().min(0).nullable().optional(),
  stock: z.coerce.number().int().min(0),
  lowStockThreshold: z.coerce.number().int().min(0).default(10),
  isActive: z.boolean().default(true),
});

const productUpsertSchema = z.object({
  categoryId: z.coerce.number().int().positive(),
  name: z.string().trim().min(1, '请填写商品名称').max(120),
  subtitle: z.string().trim().max(255).nullable().optional(),
  coverImage: z.string().trim().min(1).max(500).default('/images/prod-bokchoy.svg'),
  galleryImages: z.array(z.string().trim().min(1)).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  status: z.enum(['ON_SALE', 'OFF_SALE']).default('ON_SALE'),
  sortOrder: z.coerce.number().int().min(0).default(10),
  skus: z.array(skuInputSchema).min(1, '商品至少需要 1 个规格 SKU'),
});

adminRoutes.get('/products', async (c) => {
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  const res = await service.listProducts({
    categoryId: c.req.query('categoryId') ? Number(c.req.query('categoryId')) : undefined,
    status: (c.req.query('status') as 'ON_SALE' | 'OFF_SALE' | undefined) || undefined,
    keyword: c.req.query('keyword') || undefined,
    lowStockOnly: c.req.query('lowStockOnly') === 'true',
    page: Number(c.req.query('page') || 1),
    pageSize: Number(c.req.query('pageSize') || 30),
  });
  return ok(c, res.items, { page: res.page, pageSize: res.pageSize, total: res.total });
});

adminRoutes.get('/products/inventory-stats', async (c) => {
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.getInventoryStats(c.get('admin')));
});

adminRoutes.get('/products/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'VALIDATION_ERROR', '商品 ID 无效');
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.getProduct(id));
});

adminRoutes.post('/products', async (c) => {
  const parsed = productUpsertSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '商品参数无效');
  }
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return created(c, await service.createProduct(parsed.data));
});

adminRoutes.put('/products/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'VALIDATION_ERROR', '商品 ID 无效');
  const parsed = productUpsertSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '商品更新参数无效');
  }
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.updateProduct(id, c.get('admin'), parsed.data));
});

adminRoutes.patch('/products/:id/status', async (c) => {
  const id = Number(c.req.param('id'));
  const parsed = z.object({ status: z.enum(['ON_SALE', 'OFF_SALE']) }).safeParse(await c.req.json().catch(() => ({})));
  if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', '上下架参数无效');
  }
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  await service.toggleProductStatus(id, parsed.data.status);
  return ok(c, { updated: true });
});

adminRoutes.delete('/products/:id', requireRole('OWNER'), async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'VALIDATION_ERROR', '商品 ID 无效');
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  await service.deleteProduct(id);
  return ok(c, { deleted: true });
});

adminRoutes.patch('/skus/:skuId/stock', async (c) => {
  const skuId = Number(c.req.param('skuId'));
  const parsed = z
    .object({
      stock: z.coerce.number().int().min(0),
      lowStockThreshold: z.coerce.number().int().min(0).optional(),
      remark: z.string().trim().max(200).optional(),
    })
    .safeParse(await c.req.json().catch(() => ({})));
  if (!Number.isInteger(skuId) || skuId <= 0 || !parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', '库存调整参数无效');
  }
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  await service.adjustSkuStock(skuId, c.get('admin'), parsed.data);
  return ok(c, { updated: true });
});

adminRoutes.get('/inventory/low-stock', async (c) => {
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.listLowStockSkus());
});

adminRoutes.get('/inventory/logs', async (c) => {
  const page = Number(c.req.query('page') || 1);
  const pageSize = Number(c.req.query('pageSize') || 30);
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  const res = await service.listInventoryLogs(page, pageSize);
  return ok(c, res.items, { page, pageSize, total: res.total });
});

// ====== 订单管理 ======
adminRoutes.get('/orders', async (c) => {
  const isNextDayParam = c.req.query('isNextDay');
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  const res = await service.listOrders({
    orderNo: c.req.query('orderNo') || undefined,
    phone: c.req.query('phone') || undefined,
    status: c.req.query('status') || undefined,
    fulfillmentType: c.req.query('fulfillmentType') || undefined,
    isNextDay: isNextDayParam === 'true' ? true : isNextDayParam === 'false' ? false : undefined,
    dateFrom: c.req.query('dateFrom') || undefined,
    dateTo: c.req.query('dateTo') || undefined,
    page: Number(c.req.query('page') || 1),
    pageSize: Number(c.req.query('pageSize') || 30),
  });
  return ok(c, res.items, { page: res.page, pageSize: res.pageSize, total: res.total });
});

adminRoutes.get('/orders/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'VALIDATION_ERROR', '订单 ID 无效');
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.getOrderDetail(id));
});

adminRoutes.patch('/orders/:id/status', async (c) => {
  const id = Number(c.req.param('id'));
  const parsed = z
    .object({
      action: z.enum(['CONFIRM', 'READY_FOR_PICKUP', 'COMPLETE']),
      remark: z.string().trim().max(200).optional(),
    })
    .safeParse(await c.req.json().catch(() => ({})));
  if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', '状态操作参数无效');
  }
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.advanceOrderStatus(id, c.get('admin'), parsed.data.action, parsed.data.remark));
});

adminRoutes.patch('/orders/:id/remark', async (c) => {
  const id = Number(c.req.param('id'));
  const parsed = z.object({ sellerRemark: z.string().trim().max(300) }).safeParse(await c.req.json().catch(() => ({})));
  if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', '备注格式无效');
  }
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.updateSellerRemark(id, c.get('admin'), parsed.data.sellerRemark));
});

adminRoutes.delete('/orders/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', '订单 ID 无效');
  }
  const body = await c.req.json().catch(() => ({}));
  const parsed = z
    .object({
      verifyCode: z.string().trim().min(1, '请输入删除验证码'),
    })
    .safeParse({
      verifyCode: (body as Record<string, unknown>)?.verifyCode ?? c.req.query('verifyCode') ?? '',
    });
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', '请输入删除验证码');
  }
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.deleteOrder(id, parsed.data.verifyCode, c.get('admin')));
});

// ====== 配送与自提核销 ======
adminRoutes.get('/deliveries', async (c) => {
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.listDeliveries(c.req.query('status') || undefined, c.req.query('keyword') || undefined));
});

adminRoutes.patch('/orders/:id/delivery', async (c) => {
  const id = Number(c.req.param('id'));
  const parsed = z
    .object({
      courierName: z.string().trim().min(1, '请填写配送员姓名').max(50),
      courierPhone: z.string().trim().min(6, '请填写配送员电话').max(30),
      status: z.enum(['UNASSIGNED', 'DELIVERING', 'DELIVERED']),
      signRemark: z.string().trim().max(255).nullable().optional(),
    })
    .safeParse(await c.req.json().catch(() => ({})));
  if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', parsed.success ? '订单 ID 无效' : parsed.error.issues[0]?.message ?? '配送参数无效');
  }
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.updateDelivery(id, c.get('admin'), parsed.data));
});

adminRoutes.post('/pickup/verify', async (c) => {
  const parsed = z.object({ pickupCode: z.string().trim().min(4, '请输入 6 位自提码').max(12) }).safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', '请输入有效的自提码');
  }
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.verifyPickupCode(parsed.data.pickupCode, c.get('admin')));
});

// ====== 退款管理（仅老板） ======
adminRoutes.get('/refunds', requireRole('OWNER'), async (c) => {
  const page = Number(c.req.query('page') || 1);
  const pageSize = Number(c.req.query('pageSize') || 30);
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  const res = await service.listRefunds(c.req.query('status') || undefined, page, pageSize);
  return ok(c, res.items, { page, pageSize, total: res.total });
});

adminRoutes.post('/orders/:id/refund', requireRole('OWNER'), async (c) => {
  const id = Number(c.req.param('id'));
  const parsed = z.object({ reason: z.string().trim().min(2, '请填写退款原因').max(255) }).safeParse(await c.req.json().catch(() => ({})));
  if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', '请填写退款原因');
  }
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.directRefundOrder(id, c.get('admin'), parsed.data.reason));
});

adminRoutes.post('/refunds/:refundId/approve', requireRole('OWNER'), async (c) => {
  const refundId = Number(c.req.param('refundId'));
  const parsed = z.object({ handleRemark: z.string().trim().max(255).optional() }).safeParse(await c.req.json().catch(() => ({})));
  if (!Number.isInteger(refundId) || refundId <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', '退款单 ID 无效');
  }
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.approveRefund(refundId, c.get('admin'), parsed.success ? parsed.data.handleRemark : undefined));
});

adminRoutes.post('/refunds/:refundId/reject', requireRole('OWNER'), async (c) => {
  const refundId = Number(c.req.param('refundId'));
  const parsed = z.object({ handleRemark: z.string().trim().min(2, '请填写驳回说明').max(255) }).safeParse(await c.req.json().catch(() => ({})));
  if (!Number.isInteger(refundId) || refundId <= 0 || !parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', '请填写驳回原因');
  }
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.rejectRefund(refundId, c.get('admin'), parsed.data.handleRemark));
});

// ====== 营销与门店配置（仅老板修改） ======
const createCouponSchema = z.object({
  name: z.string().trim().min(1, '请输入优惠券名称').max(80),
  type: z.enum(['FULL_REDUCTION', 'DIRECT', 'DISCOUNT']),
  minOrderCents: z.coerce.number().int().min(0).default(0),
  discountCents: z.coerce.number().int().min(0).nullable().optional(),
  discountRate: z.coerce.number().int().min(1).max(99).nullable().optional(),
  maxDiscountCents: z.coerce.number().int().min(0).nullable().optional(),
  totalQuantity: z.coerce.number().int().min(-1).default(100),
  perUserLimit: z.coerce.number().int().min(1).default(1),
  startAt: z.string().min(10),
  endAt: z.string().min(10),
  isActive: z.boolean().default(true),
});

adminRoutes.get('/coupons', requireRole('OWNER'), async (c) => {
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.listCoupons());
});

adminRoutes.post('/coupons', requireRole('OWNER'), async (c) => {
  const parsed = createCouponSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '优惠券参数无效');
  }
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return created(c, await service.createCoupon(parsed.data));
});

adminRoutes.patch('/coupons/:id', requireRole('OWNER'), async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'VALIDATION_ERROR', '优惠券 ID 无效');
  const parsed = createCouponSchema.partial().safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', '优惠券更新参数无效');
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.updateCoupon(id, parsed.data));
});

const bannerSchema = z.object({
  title: z.string().trim().min(1, '请填写 Banner 标题').max(100),
  imageUrl: z.string().trim().min(1, '请填写图片路径').max(500),
  linkType: z.enum(['NONE', 'PRODUCT', 'CATEGORY', 'COUPON', 'WHATSAPP', 'TELEGRAM', 'URL']).default('NONE'),
  linkTargetId: z.coerce.number().int().positive().nullable().optional(),
  linkUrl: z.string().trim().max(500).nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).default(10),
  isActive: z.boolean().default(true),
});

adminRoutes.get('/banners', requireRole('OWNER'), async (c) => {
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.listBanners());
});

adminRoutes.post('/banners', requireRole('OWNER'), async (c) => {
  const parsed = bannerSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Banner 参数无效');
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return created(c, await service.createBanner(parsed.data));
});

adminRoutes.patch('/banners/:id', requireRole('OWNER'), async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'VALIDATION_ERROR', 'Banner ID 无效');
  const parsed = bannerSchema.partial().safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Banner 更新参数无效');
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.updateBanner(id, parsed.data));
});

adminRoutes.delete('/banners/:id', requireRole('OWNER'), async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'VALIDATION_ERROR', 'Banner ID 无效');
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  await service.deleteBanner(id);
  return ok(c, { deleted: true });
});

const announcementSchema = z.object({
  content: z.string().trim().min(1, '请输入公告内容').max(255),
  sortOrder: z.coerce.number().int().min(0).default(10),
  isActive: z.boolean().default(true),
});

adminRoutes.get('/announcements', requireRole('OWNER'), async (c) => {
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.listAnnouncements());
});

adminRoutes.post('/announcements', requireRole('OWNER'), async (c) => {
  const parsed = announcementSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', '请填写公告内容');
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return created(c, await service.createAnnouncement(parsed.data));
});

adminRoutes.patch('/announcements/:id', requireRole('OWNER'), async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'VALIDATION_ERROR', '公告 ID 无效');
  const parsed = announcementSchema.partial().safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', '公告参数无效');
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.updateAnnouncement(id, parsed.data));
});

adminRoutes.delete('/announcements/:id', requireRole('OWNER'), async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'VALIDATION_ERROR', '公告 ID 无效');
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  await service.deleteAnnouncement(id);
  return ok(c, { deleted: true });
});

const storeSettingsSchema = z.object({
  storeName: z.string().trim().min(1).max(100),
  storeAddress: z.string().trim().min(1).max(255),
  storePhone: z.string().trim().min(4).max(30),
  storeWhatsapp: z.string().trim().max(40).nullable().optional(),
  openTime: z.string().regex(/^\d{2}:\d{2}$/, '开始营业时间格式为 HH:mm'),
  closeTime: z.string().regex(/^\d{2}:\d{2}$/, '结束营业时间格式为 HH:mm'),
  baseDeliveryFeeCents: z.coerce.number().int().min(0),
  freeDeliveryEnabled: z.boolean(),
  freeDeliveryThresholdCents: z.coerce.number().int().min(0),
  deliveryScopeDesc: z.string().trim().max(255).nullable().optional(),
  pointsPerYuan: z.coerce.number().int().min(0).max(100),
});

adminRoutes.get('/settings', async (c) => {
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.getStoreSettings());
});

adminRoutes.put('/settings', requireRole('OWNER'), async (c) => {
  const parsed = storeSettingsSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '门店配置格式无效');
  }
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.updateStoreSettings(parsed.data));
});

// ====== 数据看板 ======
adminRoutes.get('/dashboard/summary', async (c) => {
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.getDashboardSummary(c.get('admin')));
});

adminRoutes.get('/dashboard/top-products', requireRole('OWNER'), async (c) => {
  const rangeParam = c.req.query('range');
  const range =
    rangeParam === 'today' || rangeParam === '7d' || rangeParam === '30d' || rangeParam === 'all'
      ? rangeParam
      : 'all';
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(c, await service.getTopProducts(range));
});

adminRoutes.get('/dashboard/customer-stats', async (c) => {
  const rangeParam = c.req.query('range');
  const range =
    rangeParam === 'today' || rangeParam === '7d' || rangeParam === '30d' || rangeParam === 'all'
      ? rangeParam
      : 'all';
  const sortParam = c.req.query('sort');
  const sort = sortParam === 'orders' || sortParam === 'recent' || sortParam === 'spent' ? sortParam : 'spent';
  const keyword = c.req.query('keyword') || undefined;
  const limit = Number(c.req.query('limit') || 100);
  const service = new AdminService(c.env.DB, getTzOffset(c.env));
  return ok(
    c,
    await service.getCustomerOrderStats(c.get('admin'), {
      range,
      sort,
      keyword,
      limit: Number.isFinite(limit) ? limit : 100,
    }),
  );
});

// ====== 防刷库存风控管理（仅老板） ======
const riskSettingsSchema = z.object({
  enabled: z.boolean(),
  maxQtyPerSkuPerOrder: z.coerce.number().int().min(1).max(99),
  maxTotalQtyPerOrder: z.coerce.number().int().min(1).max(500),
  maxPendingOrdersPerUser: z.coerce.number().int().min(1).max(50),
  orderCooldownSeconds: z.coerce.number().int().min(0).max(3600),
  maxOrdersPerHour: z.coerce.number().int().min(1).max(200),
  maxOrdersPerDay: z.coerce.number().int().min(1).max(500),
  maxCancelsPerDay: z.coerce.number().int().min(1).max(50),
});

const riskBlacklistSchema = z.object({
  targetType: z.enum(['IP', 'PHONE']),
  targetValue: z.string().trim().min(2, '请填写有效的 IP 或手机号').max(80),
  reason: z.string().trim().max(200).nullable().optional(),
});

adminRoutes.get('/risk/overview', requireRole('OWNER'), async (c) => {
  const service = new RiskService(c.env.DB);
  return ok(c, await service.getOverview());
});

adminRoutes.put('/risk/settings', requireRole('OWNER'), async (c) => {
  const parsed = riskSettingsSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '风控参数无效');
  }
  const service = new RiskService(c.env.DB);
  return ok(c, await service.updateSettings(parsed.data));
});

adminRoutes.post('/risk/blacklist', requireRole('OWNER'), async (c) => {
  const parsed = riskBlacklistSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '黑名单参数无效');
  }
  const service = new RiskService(c.env.DB);
  return created(c, await service.addBlacklist(c.get('admin'), parsed.data));
});

adminRoutes.delete('/risk/blacklist/:id', requireRole('OWNER'), async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'VALIDATION_ERROR', '记录 ID 无效');
  const service = new RiskService(c.env.DB);
  await service.removeBlacklist(id);
  return ok(c, { deleted: true });
});

// ====== 空运物流管理（老板 / 店员均可录入编辑，老板可删除） ======
const airShipmentSchema = z.object({
  trackingNo: z.string().trim().min(1, '请输入空运订单号').max(80),
  phone: z.string().trim().min(4, '请输入客户手机号').max(40),
  warehouseInAt: z.string().trim().min(1, '请输入入仓时间').max(40),
  weightKg: z.string().trim().min(1, '请输入包裹重量').max(30),
  freightCents: z.coerce.number().int().min(0),
  arrivalAt: z.string().trim().max(40).nullable().optional(),
  status: z.enum(['IN_WAREHOUSE', 'IN_TRANSIT', 'ARRIVED', 'DELIVERED']).optional(),
  remark: z.string().trim().max(255).nullable().optional(),
});

adminRoutes.get('/air-shipments', async (c) => {
  const service = new AirShipmentService(c.env.DB);
  return ok(
    c,
    await service.listForAdmin({
      keyword: c.req.query('keyword') || undefined,
      status: c.req.query('status') || undefined,
    }),
  );
});

adminRoutes.post('/air-shipments', async (c) => {
  const parsed = airShipmentSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '空运信息参数无效');
  }
  const service = new AirShipmentService(c.env.DB);
  return created(c, await service.create(c.get('admin'), parsed.data));
});

adminRoutes.put('/air-shipments/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'VALIDATION_ERROR', '空运记录 ID 无效');
  const parsed = airShipmentSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '空运信息更新参数无效');
  }
  const service = new AirShipmentService(c.env.DB);
  return ok(c, await service.update(id, parsed.data));
});

adminRoutes.delete('/air-shipments/:id', requireRole('OWNER'), async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'VALIDATION_ERROR', '空运记录 ID 无效');
  const service = new AirShipmentService(c.env.DB);
  await service.delete(id);
  return ok(c, { deleted: true });
});
