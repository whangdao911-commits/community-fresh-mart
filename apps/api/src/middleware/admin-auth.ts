import { createMiddleware } from 'hono/factory';
import type { AdminRole } from '@fresh/shared';
import { AppError } from '../lib/errors';
import { verifyAdminJwt } from '../lib/jwt';
import type { AppEnv } from './guest-auth';

export interface AuthenticatedAdmin {
  id: number;
  username: string;
  displayName: string;
  role: AdminRole;
}

export const adminAuthMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const header = c.req.header('Authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    throw new AppError(401, 'UNAUTHORIZED', '請先登入賣家後台');
  }

  const secret = c.env.JWT_SECRET;
  if (!secret) {
    throw new AppError(500, 'INTERNAL_ERROR', '伺服器未配置 JWT_SECRET');
  }

  const payload = await verifyAdminJwt(token, secret);
  if (!payload) {
    throw new AppError(401, 'UNAUTHORIZED', '登入狀態已過期，請重新登入');
  }

  // 實時校驗賬號仍處於啟用狀態且角色一致
  const userRow = await c.env.DB.prepare(
    'SELECT id, username, display_name, role, is_active FROM admin_users WHERE id = ?',
  )
    .bind(payload.sub)
    .first<{ id: number; username: string; display_name: string; role: AdminRole; is_active: number }>();

  if (!userRow || userRow.is_active !== 1) {
    throw new AppError(401, 'UNAUTHORIZED', '該後台賬號已停用或不存在');
  }

  c.set('admin', {
    id: userRow.id,
    username: userRow.username,
    displayName: userRow.display_name,
    role: userRow.role,
  });

  await next();
});

export function requireRole(...roles: AdminRole[]) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const admin = c.get('admin');
    if (!admin || !roles.includes(admin.role)) {
      throw new AppError(403, 'FORBIDDEN_ROLE', '權限不足：該操作僅限老闆賬號執行');
    }
    await next();
  });
}
