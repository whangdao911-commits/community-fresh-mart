export interface RiskSettingsRow {
  id: number;
  enabled: number;
  max_qty_per_sku_per_order: number;
  max_total_qty_per_order: number;
  max_pending_orders_per_user: number;
  order_cooldown_seconds: number;
  max_orders_per_hour: number;
  max_orders_per_day: number;
  max_cancels_per_day: number;
  updated_at: string;
}

export interface RiskBlacklistRow {
  id: number;
  target_type: 'IP' | 'PHONE';
  target_value: string;
  reason: string | null;
  created_by: string | null;
  created_at: string;
}

export interface RiskEventRow {
  id: number;
  rule_code: string;
  client_ip: string | null;
  contact_phone: string | null;
  customer_id: number | null;
  reason: string;
  detail: string | null;
  created_at: string;
}

export class RiskRepository {
  constructor(private readonly db: D1Database) {}

  async getSettings(): Promise<RiskSettingsRow> {
    const row = await this.db
      .prepare('SELECT * FROM risk_settings WHERE id = 1')
      .first<RiskSettingsRow>();
    if (row) {
      // 一次性同步线上风控下单上限至 15 单/天（保留后续后台手动修改）
      if (row.updated_at < '2026-12-21T15:05:00.000Z' && (row.max_orders_per_day < 15 || row.max_orders_per_hour < 15)) {
        const nextDay = Math.max(15, row.max_orders_per_day);
        const nextHour = Math.max(15, row.max_orders_per_hour);
        const migratedAt = '2026-12-21T15:05:00.000Z';
        await this.db
          .prepare(
            `UPDATE risk_settings
             SET max_orders_per_day = ?, max_orders_per_hour = ?, updated_at = ?
             WHERE id = 1 AND updated_at < '2026-12-21T15:05:00.000Z'`,
          )
          .bind(nextDay, nextHour, migratedAt)
          .run();
        return {
          ...row,
          max_orders_per_day: nextDay,
          max_orders_per_hour: nextHour,
          updated_at: migratedAt,
        };
      }
      return row;
    }
    return {
      id: 1,
      enabled: 1,
      max_qty_per_sku_per_order: 5,
      max_total_qty_per_order: 20,
      max_pending_orders_per_user: 2,
      order_cooldown_seconds: 20,
      max_orders_per_hour: 15,
      max_orders_per_day: 15,
      max_cancels_per_day: 3,
      updated_at: new Date().toISOString(),
    };
  }

  async updateSettings(input: {
    enabled: boolean;
    maxQtyPerSkuPerOrder: number;
    maxTotalQtyPerOrder: number;
    maxPendingOrdersPerUser: number;
    orderCooldownSeconds: number;
    maxOrdersPerHour: number;
    maxOrdersPerDay: number;
    maxCancelsPerDay: number;
    now: string;
  }): Promise<RiskSettingsRow> {
    await this.db
      .prepare(
        `INSERT INTO risk_settings (
           id, enabled, max_qty_per_sku_per_order, max_total_qty_per_order,
           max_pending_orders_per_user, order_cooldown_seconds,
           max_orders_per_hour, max_orders_per_day, max_cancels_per_day, updated_at
         ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           enabled = excluded.enabled,
           max_qty_per_sku_per_order = excluded.max_qty_per_sku_per_order,
           max_total_qty_per_order = excluded.max_total_qty_per_order,
           max_pending_orders_per_user = excluded.max_pending_orders_per_user,
           order_cooldown_seconds = excluded.order_cooldown_seconds,
           max_orders_per_hour = excluded.max_orders_per_hour,
           max_orders_per_day = excluded.max_orders_per_day,
           max_cancels_per_day = excluded.max_cancels_per_day,
           updated_at = excluded.updated_at`,
      )
      .bind(
        input.enabled ? 1 : 0,
        input.maxQtyPerSkuPerOrder,
        input.maxTotalQtyPerOrder,
        input.maxPendingOrdersPerUser,
        input.orderCooldownSeconds,
        input.maxOrdersPerHour,
        input.maxOrdersPerDay,
        input.maxCancelsPerDay,
        input.now,
      )
      .run();
    return this.getSettings();
  }

  async findBlacklistMatch(clientIp: string | null, contactPhone: string): Promise<RiskBlacklistRow | null> {
    const cleanPhone = contactPhone.trim();
    const digitsOnly = cleanPhone.replace(/\D/g, '');
    if (clientIp) {
      return this.db
        .prepare(
          `SELECT * FROM risk_blacklist
           WHERE (target_type = 'IP' AND target_value = ?)
              OR (target_type = 'PHONE' AND (target_value = ? OR target_value = ?))
           LIMIT 1`,
        )
        .bind(clientIp, cleanPhone, digitsOnly || cleanPhone)
        .first<RiskBlacklistRow>();
    }
    return this.db
      .prepare(
        `SELECT * FROM risk_blacklist
         WHERE target_type = 'PHONE' AND (target_value = ? OR target_value = ?)
         LIMIT 1`,
      )
      .bind(cleanPhone, digitsOnly || cleanPhone)
      .first<RiskBlacklistRow>();
  }

  async listBlacklist(): Promise<RiskBlacklistRow[]> {
    const res = await this.db
      .prepare('SELECT * FROM risk_blacklist ORDER BY id DESC LIMIT 100')
      .all<RiskBlacklistRow>();
    return res.results;
  }

  async addBlacklist(input: {
    targetType: 'IP' | 'PHONE';
    targetValue: string;
    reason: string | null;
    createdBy: string;
    now: string;
  }): Promise<RiskBlacklistRow | null> {
    await this.db
      .prepare(
        `INSERT INTO risk_blacklist (target_type, target_value, reason, created_by, created_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(target_type, target_value) DO UPDATE SET
           reason = excluded.reason,
           created_by = excluded.created_by,
           created_at = excluded.created_at`,
      )
      .bind(input.targetType, input.targetValue, input.reason, input.createdBy, input.now)
      .run();
    return this.db
      .prepare('SELECT * FROM risk_blacklist WHERE target_type = ? AND target_value = ?')
      .bind(input.targetType, input.targetValue)
      .first<RiskBlacklistRow>();
  }

  async deleteBlacklist(id: number): Promise<boolean> {
    const res = await this.db.prepare('DELETE FROM risk_blacklist WHERE id = ?').bind(id).run();
    return (res.meta.changes ?? 0) > 0;
  }

  async recordEvent(input: {
    ruleCode: string;
    clientIp: string | null;
    contactPhone: string | null;
    customerId: number | null;
    reason: string;
    detail?: string | null;
    now: string;
  }): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO risk_events (rule_code, client_ip, contact_phone, customer_id, reason, detail, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        input.ruleCode,
        input.clientIp,
        input.contactPhone,
        input.customerId,
        input.reason,
        input.detail ?? null,
        input.now,
      )
      .run();
  }

  async listRecentEvents(limit = 30): Promise<RiskEventRow[]> {
    const res = await this.db
      .prepare('SELECT * FROM risk_events ORDER BY id DESC LIMIT ?')
      .bind(limit)
      .all<RiskEventRow>();
    return res.results;
  }

  async countBlockedSince(sinceIso: string): Promise<number> {
    const row = await this.db
      .prepare('SELECT COUNT(*) as cnt FROM risk_events WHERE created_at >= ?')
      .bind(sinceIso)
      .first<{ cnt: number }>();
    return Number(row?.cnt ?? 0);
  }

  async getOrderActivityMetrics(params: {
    customerId: number;
    contactPhone: string;
    clientIp: string | null;
    cooldownSinceIso: string;
    hourSinceIso: string;
    daySinceIso: string;
  }): Promise<{
    pendingCount: number;
    cooldownCount: number;
    hourCount: number;
    dayCount: number;
    dayCancelCount: number;
  }> {
    const matchSql = params.clientIp
      ? '(customer_id = ? OR contact_phone = ? OR client_ip = ?)'
      : '(customer_id = ? OR contact_phone = ?)';
    const matchBindings: unknown[] = params.clientIp
      ? [params.customerId, params.contactPhone, params.clientIp]
      : [params.customerId, params.contactPhone];

    const [pendingRow, windowRow] = await Promise.all([
      this.db
        .prepare(`SELECT COUNT(*) as cnt FROM orders WHERE status = 'PENDING_CONFIRM' AND ${matchSql}`)
        .bind(...matchBindings)
        .first<{ cnt: number }>(),
      this.db
        .prepare(
          `SELECT
             COALESCE(SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END), 0) as cooldown_cnt,
             COALESCE(SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END), 0) as hour_cnt,
             COUNT(*) as day_cnt,
             COALESCE(SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END), 0) as cancel_cnt
           FROM orders
           WHERE created_at >= ? AND ${matchSql}`,
        )
        .bind(params.cooldownSinceIso, params.hourSinceIso, params.daySinceIso, ...matchBindings)
        .first<{ cooldown_cnt: number; hour_cnt: number; day_cnt: number; cancel_cnt: number }>(),
    ]);

    return {
      pendingCount: Number(pendingRow?.cnt ?? 0),
      cooldownCount: Number(windowRow?.cooldown_cnt ?? 0),
      hourCount: Number(windowRow?.hour_cnt ?? 0),
      dayCount: Number(windowRow?.day_cnt ?? 0),
      dayCancelCount: Number(windowRow?.cancel_cnt ?? 0),
    };
  }
}
