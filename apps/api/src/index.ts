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

// 公开读取已上传的商品与广告图片（Cloudflare 本地边缘 Cache API + CDN 强缓存）
app.get('/api/v1/uploads/:id', async (c) => {
  const id = c.req.param('id');
  const etag = `"${id}"`;

  if (c.req.header('If-None-Match') === etag) {
    return new Response(null, {
      status: 304,
      headers: {
        ETag: etag,
        'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
        'CDN-Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  }

  // 使用规范化无参 URL 作为边缘缓存键，让同地区所有用户共享一份边缘缓存
  const url = new URL(c.req.url);
  const cacheKey = new Request(`${url.origin}/api/v1/uploads/${id}`, { method: 'GET' });
  const edgeCache = (caches as unknown as { default?: Cache }).default;

  if (edgeCache) {
    try {
      const cached = await edgeCache.match(cacheKey);
      if (cached) {
        return cached;
      }
    } catch {
      // 边缘缓存读取异常时回退到 D1
    }
  }

  const uploadService = new UploadService(c.env.DB);
  const { bytes, mimeType } = await uploadService.getImageBinary(id);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);

  const baseHeaders: Record<string, string> = {
    'Content-Type': mimeType,
    ETag: etag,
    'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
    'CDN-Cache-Control': 'public, max-age=31536000, immutable',
  };

  if (edgeCache) {
    const toStore = new Response(copy.buffer.slice(0), {
      status: 200,
      headers: {
        ...baseHeaders,
        'X-Edge-Cache': 'HIT',
      },
    });
    try {
      c.executionCtx.waitUntil(edgeCache.put(cacheKey, toStore));
    } catch {
      await edgeCache.put(cacheKey, toStore).catch(() => {});
    }
  }

  return new Response(copy.buffer, {
    status: 200,
    headers: {
      ...baseHeaders,
      'X-Edge-Cache': 'MISS',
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
