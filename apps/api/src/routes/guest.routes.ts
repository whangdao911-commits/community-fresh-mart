import { Hono } from 'hono';
import { z } from 'zod';
import { AppError } from '../lib/errors';
import { created, ok } from '../lib/response';
import { guestAuthMiddleware, type AppEnv } from '../middleware/guest-auth';
import { GuestService } from '../services/guest.service';

export const guestRoutes = new Hono<AppEnv>();

const initSchema = z.object({
  guestToken: z.string().min(16).max(64).optional(),
});

const smsSchema = z.object({
  phone: z.string().min(6).max(20),
});

const recoverSchema = z.object({
  phone: z.string().min(6).max(20),
  code: z.string().min(4).max(10),
});

const addressCreateSchema = z.object({
  contactName: z.string().trim().min(1, '請填寫收貨人姓名').max(50),
  contactPhone: z.string().trim().min(6, '請填寫正確的聯繫電話').max(30),
  communityName: z.string().trim().min(1, '請填寫社區/小區名稱').max(100),
  detailAddress: z.string().trim().min(1, '請填寫樓棟與門牌號').max(255),
  isDefault: z.boolean().optional(),
});

const addressUpdateSchema = addressCreateSchema.partial();

guestRoutes.post('/init', async (c) => {
  const raw = await c.req.json().catch(() => ({}));
  const parsed = initSchema.safeParse(raw);
  const token = parsed.success ? parsed.data.guestToken : c.req.header('X-Guest-Token');
  const service = new GuestService(c.env.DB);
  const customer = await service.initOrResolveGuest(token ?? c.req.header('X-Guest-Token'));
  const profile = await service.getProfile(customer);
  return ok(c, profile);
});

guestRoutes.post('/sms-code', async (c) => {
  const parsed = smsSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', '請輸入有效的手機號碼');
  }
  const service = new GuestService(c.env.DB);
  const res = await service.sendMockSmsCode(parsed.data.phone);
  return ok(c, res);
});

guestRoutes.use('/*', guestAuthMiddleware);

guestRoutes.get('/profile', async (c) => {
  const service = new GuestService(c.env.DB);
  const profile = await service.getProfile(c.get('customer'));
  return ok(c, profile);
});

guestRoutes.post('/recover', async (c) => {
  const parsed = recoverSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', '請填寫手機號與模擬驗證碼');
  }
  const service = new GuestService(c.env.DB);
  const profile = await service.recoverByPhone(c.get('customer'), parsed.data.phone, parsed.data.code);
  return ok(c, profile);
});

guestRoutes.get('/points', async (c) => {
  const page = Number(c.req.query('page') || 1);
  const pageSize = Number(c.req.query('pageSize') || 20);
  const service = new GuestService(c.env.DB);
  const res = await service.getPointsLedger(c.get('customer'), page, pageSize);
  return ok(
    c,
    { pointsBalance: res.pointsBalance, items: res.items },
    { page: Math.max(1, page), pageSize: Math.min(50, Math.max(1, pageSize)), total: res.total },
  );
});

guestRoutes.get('/addresses', async (c) => {
  const service = new GuestService(c.env.DB);
  const list = await service.listAddresses(c.get('customer').id);
  return ok(c, list);
});

guestRoutes.post('/addresses', async (c) => {
  const parsed = addressCreateSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? '地址格式無效');
  }
  const service = new GuestService(c.env.DB);
  const addr = await service.createAddress(c.get('customer').id, parsed.data);
  return created(c, addr);
});

guestRoutes.patch('/addresses/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', '地址 ID 無效');
  }
  const parsed = addressUpdateSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', '地址參數無效');
  }
  const service = new GuestService(c.env.DB);
  const addr = await service.updateAddress(c.get('customer').id, id, parsed.data);
  return ok(c, addr);
});

guestRoutes.delete('/addresses/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', '地址 ID 無效');
  }
  const service = new GuestService(c.env.DB);
  await service.deleteAddress(c.get('customer').id, id);
  return ok(c, { deleted: true });
});
