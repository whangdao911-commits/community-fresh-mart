import { createMiddleware } from 'hono/factory';
import type { CustomerRow } from '../repositories/customer.repo';
import { GuestService } from '../services/guest.service';
import type { AuthenticatedAdmin } from './admin-auth';

export interface AppVariables {
  customer: CustomerRow;
  admin: AuthenticatedAdmin;
}

export interface AppEnv {
  Bindings: Env;
  Variables: AppVariables;
}

export const guestAuthMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const token = c.req.header('X-Guest-Token') ?? c.req.query('guestToken');
  const service = new GuestService(c.env.DB);
  const customer = await service.initOrResolveGuest(token);
  c.set('customer', customer);
  c.header('X-Guest-Token', customer.guest_token);
  await next();
});
