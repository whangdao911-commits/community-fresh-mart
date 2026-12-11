import type { ProductStatus } from '@fresh/shared';

export interface CartJoinRow {
  id: number;
  customer_id: number;
  sku_id: number;
  quantity: number;
  is_selected: number;
  product_id: number;
  product_name: string;
  product_status: ProductStatus;
  product_deleted_at: string | null;
  cover_image: string;
  spec_name: string;
  price_cents: number;
  original_price_cents: number | null;
  stock: number;
  sku_is_active: number;
}

export class CartRepository {
  constructor(private readonly db: D1Database) {}

  async listCartItems(customerId: number): Promise<CartJoinRow[]> {
    const res = await this.db
      .prepare(
        `SELECT ci.id, ci.customer_id, ci.sku_id, ci.quantity, ci.is_selected,
                s.product_id, s.spec_name, s.price_cents, s.original_price_cents, s.stock, s.is_active as sku_is_active,
                p.name as product_name, p.status as product_status, p.deleted_at as product_deleted_at, p.cover_image
         FROM cart_items ci
         INNER JOIN product_skus s ON s.id = ci.sku_id
         INNER JOIN products p ON p.id = s.product_id
         WHERE ci.customer_id = ?
         ORDER BY ci.updated_at DESC, ci.id DESC`,
      )
      .bind(customerId)
      .all<CartJoinRow>();
    return res.results;
  }

  async findByCustomerAndSku(customerId: number, skuId: number): Promise<{ id: number; quantity: number } | null> {
    return this.db
      .prepare('SELECT id, quantity FROM cart_items WHERE customer_id = ? AND sku_id = ?')
      .bind(customerId, skuId)
      .first<{ id: number; quantity: number }>();
  }

  async upsertItem(customerId: number, skuId: number, quantity: number, now: string): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO cart_items (customer_id, sku_id, quantity, is_selected, created_at, updated_at)
         VALUES (?, ?, ?, 1, ?, ?)
         ON CONFLICT(customer_id, sku_id) DO UPDATE SET
           quantity = excluded.quantity,
           is_selected = 1,
           updated_at = excluded.updated_at`,
      )
      .bind(customerId, skuId, quantity, now, now)
      .run();
  }

  async updateItem(
    customerId: number,
    itemId: number,
    fields: { quantity?: number; isSelected?: boolean },
    now: string,
  ): Promise<boolean> {
    const existing = await this.db
      .prepare('SELECT id, quantity, is_selected FROM cart_items WHERE id = ? AND customer_id = ?')
      .bind(itemId, customerId)
      .first<{ id: number; quantity: number; is_selected: number }>();
    if (!existing) return false;

    const nextQty = fields.quantity ?? existing.quantity;
    const nextSel = fields.isSelected === undefined ? existing.is_selected : fields.isSelected ? 1 : 0;

    await this.db
      .prepare('UPDATE cart_items SET quantity = ?, is_selected = ?, updated_at = ? WHERE id = ? AND customer_id = ?')
      .bind(nextQty, nextSel, now, itemId, customerId)
      .run();
    return true;
  }

  async deleteItem(customerId: number, itemId: number): Promise<boolean> {
    const res = await this.db
      .prepare('DELETE FROM cart_items WHERE id = ? AND customer_id = ?')
      .bind(itemId, customerId)
      .run();
    return (res.meta.changes ?? 0) > 0;
  }

  async deleteBySkuIds(customerId: number, skuIds: number[]): Promise<void> {
    if (skuIds.length === 0) return;
    const placeholders = skuIds.map(() => '?').join(',');
    await this.db
      .prepare(`DELETE FROM cart_items WHERE customer_id = ? AND sku_id IN (${placeholders})`)
      .bind(customerId, ...skuIds)
      .run();
  }

  async clearAll(customerId: number): Promise<void> {
    await this.db.prepare('DELETE FROM cart_items WHERE customer_id = ?').bind(customerId).run();
  }
}
