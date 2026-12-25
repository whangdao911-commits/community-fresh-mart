import { Hono } from 'hono';
import { AppError } from './lib/errors';
import type { AppEnv } from './middleware/guest-auth';
import { adminRoutes } from './routes/admin.routes';
import { airRoutes } from './routes/air.routes';
import { cartRoutes } from './routes/cart.routes';
import { catalogRoutes } from './routes/catalog.routes';
import { couponRoutes } from './routes/coupon.routes';
import { guestRoutes } from './routes/guest.routes';
import { orderRoutes } from './routes/order.routes';
import { storeRoutes } from './routes/store.routes';
import { UploadService } from './services/upload.service';

export const app = new Hono<AppEnv>();

// 结构化请求日志（适配 Cloudflare Workers Logs）
app.use('/api/*', async (c, next) => {
  const startedAt = Date.now();
  await next();
  console.log(
    JSON.stringify({
      event: 'http_request',
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      durationMs: Date.now() - startedAt,
    }),
  );
});

app.get('/api/v1/health', (c) => {
  return c.json({
    code: 'OK',
    message: 'healthy',
    data: { service: 'community-fresh-mart-api', timestamp: new Date().toISOString() },
  });
});

app.route('/api/v1/store', storeRoutes);
app.route('/api/v1/air-shipments', airRoutes);
app.route('/api/v1', catalogRoutes);
app.route('/api/v1/guest', guestRoutes);
app.route('/api/v1/cart', cartRoutes);
app.route('/api/v1/coupons', couponRoutes);
app.route('/api/v1', orderRoutes);
app.route('/api/v1/admin', adminRoutes);

// 公开读取已上传的商品与广告图片（含强快取标头）
app.get('/api/v1/uploads/:id', async (c) => {
  const uploadService = new UploadService(c.env.DB);
  const { bytes, mimeType } = await uploadService.getImageBinary(c.req.param('id'));
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Response(copy.buffer, {
    status: 200,
    headers: {
      'Content-Type': mimeType,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
});

// 兼容 GET /api/v1/guest/coupons 路由别名
app.get('/api/v1/guest/coupons', async (c) => {
  const url = new URL(c.req.url);
  url.pathname = '/api/v1/coupons/mine';
  const nextReq = new Request(url.toString(), c.req.raw);
  return app.fetch(nextReq, c.env, c.executionCtx);
});

app.notFound((c) => {
  if (c.req.path.startsWith('/api/')) {
    return c.json({ code: 'NOT_FOUND', message: '接口路径不存在', data: null }, 404);
  }
  return c.text('Not Found', 404);
});

app.onError((err, c) => {
  if (err instanceof AppError) {
    return c.json(
      {
        code: err.code,
        message: err.message,
        data: err.data,
      },
      err.status,
    );
  }
  console.error(
    JSON.stringify({
      event: 'unhandled_error',
      path: c.req.path,
      error: err instanceof Error ? err.message : String(err),
    }),
  );
  return c.json(
    {
      code: 'INTERNAL_ERROR',
      message: '服务器开小差了，请稍后再试',
      data: null,
    },
    500,
  );
});

export default {
  fetch: app.fetch,
} satisfies ExportedHandler<Env>;
