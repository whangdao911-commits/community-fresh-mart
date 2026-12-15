import { Hono } from 'hono';
import { z } from 'zod';
import { AppError } from '../lib/errors';
import { ok } from '../lib/response';
import type { AppEnv } from '../middleware/guest-auth';
import { CatalogService } from '../services/catalog.service';

export const catalogRoutes = new Hono<AppEnv>();

const productQuerySchema = z.object({
  categoryId: z.coerce.number().int().positive().optional(),
  keyword: z.string().max(60).optional(),
  sort: z.enum(['default', 'sales', 'price_asc', 'price_desc']).default('default'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

catalogRoutes.get('/categories', async (c) => {
  const service = new CatalogService(c.env.DB);
  const categories = await service.listCategories();
  return ok(c, categories);
});

catalogRoutes.get('/products', async (c) => {
  const parsed = productQuerySchema.safeParse({
    categoryId: c.req.query('categoryId') || undefined,
    keyword: c.req.query('keyword') || undefined,
    sort: c.req.query('sort') || 'default',
    page: c.req.query('page') || 1,
    pageSize: c.req.query('pageSize') || 20,
  });
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', '查询参数格式无效', parsed.error.flatten());
  }

  const service = new CatalogService(c.env.DB);
  const result = await service.listProducts(parsed.data);
  return ok(c, result.items, {
    page: result.page,
    pageSize: result.pageSize,
    total: result.total,
  });
});

catalogRoutes.get('/products/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', '商品 ID 无效');
  }
  const service = new CatalogService(c.env.DB);
  const detail = await service.getProductDetail(id);
  return ok(c, detail);
});
