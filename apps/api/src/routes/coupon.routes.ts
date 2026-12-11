import { Hono } from 'hono';
import type { CustomerCouponStatus } from '@fresh/shared';
import { AppError } from '../lib/errors';
import { ok } from '../lib/response';
import { guestAuthMiddleware, type AppEnv } from '../middleware/guest-auth';
import { CouponService } from '../services/coupon.service';

export const couponRoutes = new Hono<AppEnv>();

couponRoutes.use('*', guestAuthMiddleware);

couponRoutes.get('/', async (c) => {
  const service = new CouponService(c.env.DB);
  const list = await service.listClaimableCoupons(c.get('customer').id);
  return ok(c, list);
});

couponRoutes.post('/:id/claim', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', '優惠券 ID 無效');
  }
  const service = new CouponService(c.env.DB);
  await service.claimCoupon(c.get('customer').id, id);
  return ok(c, { claimed: true });
});

couponRoutes.get('/mine', async (c) => {
  const statusParam = c.req.query('status') as CustomerCouponStatus | undefined;
  const service = new CouponService(c.env.DB);
  const list = await service.listMyCoupons(c.get('customer').id, statusParam);
  return ok(c, list);
});
