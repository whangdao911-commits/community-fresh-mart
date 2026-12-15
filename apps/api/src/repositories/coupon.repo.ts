import type { CouponType, CustomerCouponStatus } from '@fresh/shared';

export interface CouponRow {
  id: number;
  name: string;
  type: CouponType;
  min_order_cents: number;
  discount_cents: number | null;
  discount_rate: number | null;
  max_discount_cents: number | null;
  total_quantity: number;
  claimed_quantity: number;
  per_user_limit: number;
  start_at: string;
  end_at: string;
  is_active: number;
}

export interface CustomerCouponJoinRow {
  id: number;
  customer_id: number;
  coupon_id: number;
  status: CustomerCouponStatus;
  used_order_id: number | null;
  claimed_at: string;
  expires_at: string;
  used_at: string | null;
  name: string;
  type: CouponType;
  min_order_cents: number;
  discount_cents: number | null;
  discount_rate: number | null;
  max_discount_cents: number | null;
  start_at: string;
  end_at: string;
}

export class CouponRepository {
  constructor(private readonly db: D1Database) {}

  async listClaimableCoupons(now: string): Promise<CouponRow[]> {
    const res = await this.db
      .prepare(
        `SELECT * FROM coupons
         WHERE is_active = 1 AND start_at <= ? AND end_at >= ?
         ORDER BY min_order_cents ASC, id ASC`,
      )
      .bind(now, now)
      .all<CouponRow>();
    return res.results;
  }

  async findCouponById(id: number): Promise<CouponRow | null> {
    return this.db.prepare('SELECT * FROM coupons WHERE id = ?').bind(id).first<CouponRow>();
  }

  async countUserClaims(customerId: number, couponIds?: number[]): Promise<Map<number, number>> {
    const map = new Map<number, number>();
    let sql = 'SELECT coupon_id, COUNT(*) as cnt FROM customer_coupons WHERE customer_id = ?';
    const bindings: unknown[] = [customerId];
    if (couponIds && couponIds.length > 0) {
      sql += ` AND coupon_id IN (${couponIds.map(() => '?').join(',')})`;
      bindings.push(...couponIds);
    }
    sql += ' GROUP BY coupon_id';
    const res = await this.db
      .prepare(sql)
      .bind(...bindings)
      .all<{ coupon_id: number; cnt: number }>();
    for (const r of res.results) {
      map.set(r.coupon_id, r.cnt);
    }
    return map;
  }

  async claimCouponAtomically(
    customerId: number,
    coupon: CouponRow,
    now: string,
  ): Promise<boolean> {
    // 原子扣减剩余可领张数（total_quantity = -1 表示不限量）
    const upd = await this.db
      .prepare(
        `UPDATE coupons
         SET claimed_quantity = claimed_quantity + 1, updated_at = ?
         WHERE id = ? AND is_active = 1 AND (total_quantity = -1 OR claimed_quantity < total_quantity)`,
      )
      .bind(now, coupon.id)
      .run();
    if ((upd.meta.changes ?? 0) === 0) {
      return false;
    }

    await this.db
      .prepare(
        `INSERT INTO customer_coupons (customer_id, coupon_id, status, claimed_at, expires_at)
         VALUES (?, ?, 'UNUSED', ?, ?)`,
      )
      .bind(customerId, coupon.id, now, coupon.end_at)
      .run();
    return true;
  }

  async listCustomerCoupons(
    customerId: number,
    status?: CustomerCouponStatus,
  ): Promise<CustomerCouponJoinRow[]> {
    let sql = `
      SELECT cc.id, cc.customer_id, cc.coupon_id, cc.status, cc.used_order_id, cc.claimed_at, cc.expires_at, cc.used_at,
             c.name, c.type, c.min_order_cents, c.discount_cents, c.discount_rate, c.max_discount_cents, c.start_at, c.end_at
      FROM customer_coupons cc
      INNER JOIN coupons c ON c.id = cc.coupon_id
      WHERE cc.customer_id = ?
    `;
    const bindings: unknown[] = [customerId];
    if (status) {
      sql += ' AND cc.status = ?';
      bindings.push(status);
    }
    sql += ' ORDER BY cc.claimed_at DESC, cc.id DESC';
    const res = await this.db
      .prepare(sql)
      .bind(...bindings)
      .all<CustomerCouponJoinRow>();
    return res.results;
  }

  async findCustomerCouponById(
    customerId: number,
    customerCouponId: number,
  ): Promise<CustomerCouponJoinRow | null> {
    return this.db
      .prepare(
        `SELECT cc.id, cc.customer_id, cc.coupon_id, cc.status, cc.used_order_id, cc.claimed_at, cc.expires_at, cc.used_at,
                c.name, c.type, c.min_order_cents, c.discount_cents, c.discount_rate, c.max_discount_cents, c.start_at, c.end_at
         FROM customer_coupons cc
         INNER JOIN coupons c ON c.id = cc.coupon_id
         WHERE cc.id = ? AND cc.customer_id = ?`,
      )
      .bind(customerCouponId, customerId)
      .first<CustomerCouponJoinRow>();
  }

  async countUnusedValidCoupons(customerId: number, now: string): Promise<number> {
    const row = await this.db
      .prepare(
        `SELECT COUNT(*) as cnt FROM customer_coupons
         WHERE customer_id = ? AND status = 'UNUSED' AND expires_at >= ?`,
      )
      .bind(customerId, now)
      .first<{ cnt: number }>();
    return row?.cnt ?? 0;
  }
}
