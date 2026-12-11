import type { Context } from 'hono';
import type { ApiResponse } from '@fresh/shared';

export function ok<T>(
  c: Context,
  data: T,
  meta?: { page: number; pageSize: number; total: number },
) {
  const body: ApiResponse<T> = {
    code: 'OK',
    message: 'success',
    data,
    ...(meta ? { meta } : {}),
  };
  return c.json(body, 200);
}

export function created<T>(c: Context, data: T) {
  const body: ApiResponse<T> = {
    code: 'OK',
    message: 'created',
    data,
  };
  return c.json(body, 201);
}
