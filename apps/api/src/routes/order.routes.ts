import { Hono } from 'hono';
import { z } from 'zod';
import { AppError } from '../lib/errors';
import { created, ok } from '../lib/response';
import { guestAuthMiddleware, type AppEnv } from '../middleware/guest-auth';
import { OrderService } from '../services/order.service';

export const orderRoutes = new Hono<AppEnv>();

orderRoutes.use('*', guestAuthMiddleware);

function getTzOffset(env: Env): number {
  const parsed = Number(env.STORE_TIMEZONE_OFFSET_MINUTES ?? 480);
  return Number.isFinite(parsed) ? parsed : 480;
}

const lineItemSchema = z.object({
  skuId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().min(1).max(99),
});

const previewSchema = z.object({
  fulfillmentType: z.enum(['PICKUP', 'DELIVERY']),
  items: z.array(lineItemSchema).optional(),
  customerCouponId: z.coerce.number().int().positive().nullable().optional(),
});

const createOrderSchema = z.object({
  fulfillmentType: z.enum(['PICKUP', 'DELIVERY']),
  items: z.array(lineItemSchema).optional(),
  customerCouponId: z.coerce.number().int().positive().nullable().optional(),
  contactName: z.string().trim().min(1, '請填寫聯繫人姓名').max(50),
  contactPhone: z.string().trim().min(6, '請填寫聯繫電話').max(30),
  deliveryAddress: z.string().trim().max(300).optional(),
  buyerRemark: z.string().trim().max(300).optional(),
});

const cancelSchema = z.object({
  reason: z.string().trim().max(200).optional(),
});

const refundRequestSchema = z.object({
  reason: z.string().trim().min(2, '請簡要填寫退款原因').max(255),
});

orderRoutes.post('/checkout/preview', async (c) => {
  const parsed = previewSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '結算試算參數無效');
  }
  const service = new OrderService(c.env.DB, getTzOffset(c.env));
  const preview = await service.previewCheckout(c.get('customer').id, parsed.data);
  return ok(c, preview);
});

orderRoutes.post('/orders', async (c) => {
  const parsed = createOrderSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '下單資訊填寫不完整');
  }
  const service = new OrderService(c.env.DB, getTzOffset(c.env));
  const detail = await service.createOrder(c.get('customer'), parsed.data);
  return created(c, detail);
});

orderRoutes.get('/orders', async (c) => {
  const status = c.req.query('status') || undefined;
  const page = Number(c.req.query('page') || 1);
  const pageSize = Number(c.req.query('pageSize') || 20);
  const service = new OrderService(c.env.DB, getTzOffset(c.env));
  const result = await service.listCustomerOrders(c.get('customer').id, status, page, pageSize);
  return ok(c, result.items, {
    page: result.page,
    pageSize: result.pageSize,
    total: result.total,
  });
});

orderRoutes.get('/orders/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', '訂單 ID 無效');
  }
  const service = new OrderService(c.env.DB, getTzOffset(c.env));
  const detail = await service.getCustomerOrderDetail(c.get('customer').id, id);
  return ok(c, detail);
});

orderRoutes.post('/orders/:id/cancel', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', '訂單 ID 無效');
  }
  const parsed = cancelSchema.safeParse(await c.req.json().catch(() => ({})));
  const service = new OrderService(c.env.DB, getTzOffset(c.env));
  const detail = await service.cancelOrderByCustomer(
    c.get('customer'),
    id,
    parsed.success ? parsed.data.reason : undefined,
  );
  return ok(c, detail);
});

orderRoutes.post('/orders/:id/refund-request', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', '訂單 ID 無效');
  }
  const parsed = refundRequestSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '請填寫退款原因');
  }
  const service = new OrderService(c.env.DB, getTzOffset(c.env));
  const detail = await service.requestRefundByCustomer(c.get('customer'), id, parsed.data.reason);
  return ok(c, detail);
});

orderRoutes.post('/orders/:id/confirm-receipt', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', '訂單 ID 無效');
  }
  const service = new OrderService(c.env.DB, getTzOffset(c.env));
  const detail = await service.confirmReceiptByCustomer(c.get('customer'), id);
  return ok(c, detail);
});
