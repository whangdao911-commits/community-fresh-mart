import { Hono } from 'hono';
import { ok } from '../lib/response';
import type { AppEnv } from '../middleware/guest-auth';
import { AirShipmentService } from '../services/air-shipment.service';

export const airRoutes = new Hono<AppEnv>();

// 买家端公开查询：根据手机号查询后台录入的空运订单
airRoutes.get('/track', async (c) => {
  const phone = c.req.query('phone') || '';
  const service = new AirShipmentService(c.env.DB);
  return ok(c, await service.trackByPhone(phone));
});
