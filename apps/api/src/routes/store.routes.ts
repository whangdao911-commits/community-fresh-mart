import { Hono } from 'hono';
import { ok } from '../lib/response';
import type { AppEnv } from '../middleware/guest-auth';
import { StoreService } from '../services/store.service';

export const storeRoutes = new Hono<AppEnv>();

function getTzOffset(env: Env): number {
  const parsed = Number(env.STORE_TIMEZONE_OFFSET_MINUTES ?? 480);
  return Number.isFinite(parsed) ? parsed : 480;
}

storeRoutes.get('/home', async (c) => {
  const service = new StoreService(c.env.DB, getTzOffset(c.env));
  const data = await service.getHomePayload();
  return ok(c, data);
});

storeRoutes.get('/settings', async (c) => {
  const service = new StoreService(c.env.DB, getTzOffset(c.env));
  const data = await service.getPublicSettings();
  return ok(c, data);
});
