import { Hono } from 'hono';
import { z } from 'zod';
import { AppError } from '../lib/errors';
import { ok } from '../lib/response';
import { guestAuthMiddleware, type AppEnv } from '../middleware/guest-auth';
import { CartService } from '../services/cart.service';

export const cartRoutes = new Hono<AppEnv>();

cartRoutes.use('*', guestAuthMiddleware);

const addCartSchema = z.object({
  skuId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().min(1).max(99).default(1),
});

const updateCartSchema = z.object({
  quantity: z.coerce.number().int().min(0).max(99).optional(),
  isSelected: z.boolean().optional(),
});

cartRoutes.get('/', async (c) => {
  const service = new CartService(c.env.DB);
  const summary = await service.getCartSummary(c.get('customer').id);
  return ok(c, summary);
});

cartRoutes.post('/items', async (c) => {
  const parsed = addCartSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', '加購參數無效');
  }
  const service = new CartService(c.env.DB);
  const summary = await service.addItem(c.get('customer').id, parsed.data.skuId, parsed.data.quantity);
  return ok(c, summary);
});

cartRoutes.patch('/items/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', '購物車項 ID 無效');
  }
  const parsed = updateCartSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', '更新參數無效');
  }
  const service = new CartService(c.env.DB);
  const summary = await service.updateItem(c.get('customer').id, id, parsed.data);
  return ok(c, summary);
});

cartRoutes.delete('/items/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', '購物車項 ID 無效');
  }
  const service = new CartService(c.env.DB);
  const summary = await service.deleteItem(c.get('customer').id, id);
  return ok(c, summary);
});

cartRoutes.delete('/clear', async (c) => {
  const service = new CartService(c.env.DB);
  const summary = await service.clearCart(c.get('customer').id);
  return ok(c, summary);
});
