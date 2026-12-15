import type {
  RiskBlacklistItemDto,
  RiskEventDto,
  RiskOverviewDto,
  RiskSettingsDto,
} from '@fresh/shared';
import { AppError } from '../lib/errors';
import { nowIso } from '../lib/time';
import type { AuthenticatedAdmin } from '../middleware/admin-auth';
import {
  RiskRepository,
  type RiskBlacklistRow,
  type RiskEventRow,
  type RiskSettingsRow,
} from '../repositories/risk.repo';

function mapSettings(r: RiskSettingsRow): RiskSettingsDto {
  return {
    enabled: r.enabled === 1,
    maxQtyPerSkuPerOrder: r.max_qty_per_sku_per_order,
    maxTotalQtyPerOrder: r.max_total_qty_per_order,
    maxPendingOrdersPerUser: r.max_pending_orders_per_user,
    orderCooldownSeconds: r.order_cooldown_seconds,
    maxOrdersPerHour: r.max_orders_per_hour,
    maxOrdersPerDay: r.max_orders_per_day,
    maxCancelsPerDay: r.max_cancels_per_day,
    updatedAt: r.updated_at,
  };
}

function mapBlacklist(r: RiskBlacklistRow): RiskBlacklistItemDto {
  return {
    id: r.id,
    targetType: r.target_type,
    targetValue: r.target_value,
    reason: r.reason,
    createdBy: r.created_by,
    createdAt: r.created_at,
  };
}

function mapEvent(r: RiskEventRow): RiskEventDto {
  return {
    id: r.id,
    ruleCode: r.rule_code,
    clientIp: r.client_ip,
    contactPhone: r.contact_phone,
    customerId: r.customer_id,
    reason: r.reason,
    detail: r.detail,
    createdAt: r.created_at,
  };
}

export class RiskService {
  private readonly repo: RiskRepository;

  constructor(db: D1Database) {
    this.repo = new RiskRepository(db);
  }

  async getSettings(): Promise<RiskSettingsDto> {
    return mapSettings(await this.repo.getSettings());
  }

  async assertCartQuantityAllowed(skuQuantity: number, productName?: string): Promise<void> {
    const cfg = await this.repo.getSettings();
    if (cfg.enabled !== 1) return;
    if (skuQuantity > cfg.max_qty_per_sku_per_order) {
      throw new AppError(
        429,
        'RISK_BLOCKED',
        `为防止恶意刷库存，单品${productName ? `【${productName}】` : ''}单笔最多限购 ${cfg.max_qty_per_sku_per_order} 件，如需大宗采购请联系客服`,
        { maxQtyPerSkuPerOrder: cfg.max_qty_per_sku_per_order },
      );
    }
  }

  async assertOrderAllowed(input: {
    customerId: number;
    contactPhone: string;
    clientIp: string | null;
    items: Array<{ skuId: number; productName: string; specName: string; quantity: number }>;
  }): Promise<void> {
    const cfg = await this.repo.getSettings();
    if (cfg.enabled !== 1) return;

    const now = nowIso();
    const nowMs = Date.now();
    const cleanPhone = input.contactPhone.trim();
    const cleanIp = input.clientIp && input.clientIp !== 'unknown' ? input.clientIp : null;

    const block = async (ruleCode: string, message: string, detail?: string, status: 403 | 429 = 429) => {
      await this.repo.recordEvent({
        ruleCode,
        clientIp: cleanIp,
        contactPhone: cleanPhone,
        customerId: input.customerId,
        reason: message,
        detail: detail ?? null,
        now,
      });
      throw new AppError(status, 'RISK_BLOCKED', message, { ruleCode });
    };

    // 1. 黑名单拦截（IP / 手机号）
    const blacklisted = await this.repo.findBlacklistMatch(cleanIp, cleanPhone);
    if (blacklisted) {
      await block(
        'BLACKLISTED',
        '当前账号或网络环境已被门店风控限制下单，如有疑问请联系门店客服',
        `命中黑名单 ${blacklisted.target_type}:${blacklisted.target_value}`,
        403,
      );
    }

    // 2. 单品单单限购
    for (const item of input.items) {
      if (item.quantity > cfg.max_qty_per_sku_per_order) {
        await block(
          'MAX_QTY_PER_SKU',
          `为防刷库存，单品【${item.productName} ${item.specName}】单笔限购 ${cfg.max_qty_per_sku_per_order} 件（如需批量采购请联系客服）`,
          `skuId=${item.skuId}, qty=${item.quantity} > limit=${cfg.max_qty_per_sku_per_order}`,
        );
      }
    }

    // 3. 单笔订单总件数上限
    const totalQty = input.items.reduce((sum, i) => sum + i.quantity, 0);
    if (totalQty > cfg.max_total_qty_per_order) {
      await block(
        'MAX_TOTAL_QTY',
        `单笔订单商品总数不能超过 ${cfg.max_total_qty_per_order} 件（当前 ${totalQty} 件），如需大宗团购请联系客服`,
        `totalQty=${totalQty} > limit=${cfg.max_total_qty_per_order}`,
      );
    }

    // 4. 同访客 / 同手机号 / 同 IP 并发锁库与频次校验
    const cooldownSinceIso = new Date(nowMs - cfg.order_cooldown_seconds * 1000).toISOString();
    const hourSinceIso = new Date(nowMs - 3_600_000).toISOString();
    const daySinceIso = new Date(nowMs - 86_400_000).toISOString();

    const metrics = await this.repo.getOrderActivityMetrics({
      customerId: input.customerId,
      contactPhone: cleanPhone,
      clientIp: cleanIp,
      cooldownSinceIso,
      hourSinceIso,
      daySinceIso,
    });

    if (metrics.pendingCount >= cfg.max_pending_orders_per_user) {
      await block(
        'MAX_PENDING_ORDERS',
        `您当前已有 ${metrics.pendingCount} 笔待门店确认的订单，为防占用库存，请待门店确认后再继续下单`,
        `pendingCount=${metrics.pendingCount} >= limit=${cfg.max_pending_orders_per_user}`,
      );
    }

    if (cfg.order_cooldown_seconds > 0 && metrics.cooldownCount > 0) {
      await block(
        'ORDER_COOLDOWN',
        `下单操作过于频繁，请在 ${cfg.order_cooldown_seconds} 秒后再试`,
        `cooldownSeconds=${cfg.order_cooldown_seconds}`,
      );
    }

    if (metrics.dayCancelCount >= cfg.max_cancels_per_day) {
      await block(
        'MAX_DAILY_CANCELS',
        `您 24 小时内取消订单已达 ${metrics.dayCancelCount} 次，系统已暂时限制下单，如有需要请联系客服`,
        `dayCancelCount=${metrics.dayCancelCount} >= limit=${cfg.max_cancels_per_day}`,
      );
    }

    if (metrics.hourCount >= cfg.max_orders_per_hour) {
      await block(
        'MAX_HOURLY_ORDERS',
        `1 小时内下单次数已达上限（${cfg.max_orders_per_hour} 笔），请稍后再试`,
        `hourCount=${metrics.hourCount} >= limit=${cfg.max_orders_per_hour}`,
      );
    }

    if (metrics.dayCount >= cfg.max_orders_per_day) {
      await block(
        'MAX_DAILY_ORDERS',
        `24 小时内下单次数已达上限（${cfg.max_orders_per_day} 笔），如需加单请联系客服`,
        `dayCount=${metrics.dayCount} >= limit=${cfg.max_orders_per_day}`,
      );
    }
  }

  async getOverview(): Promise<RiskOverviewDto> {
    const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
    const [settings, blacklist, recentEvents, blockedLast24h] = await Promise.all([
      this.repo.getSettings(),
      this.repo.listBlacklist(),
      this.repo.listRecentEvents(30),
      this.repo.countBlockedSince(dayAgo),
    ]);
    return {
      settings: mapSettings(settings),
      blacklist: blacklist.map(mapBlacklist),
      recentEvents: recentEvents.map(mapEvent),
      blockedLast24h,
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
  }): Promise<RiskSettingsDto> {
    const row = await this.repo.updateSettings({ ...input, now: nowIso() });
    return mapSettings(row);
  }

  async addBlacklist(
    admin: AuthenticatedAdmin,
    input: { targetType: 'IP' | 'PHONE'; targetValue: string; reason?: string | null },
  ): Promise<RiskBlacklistItemDto> {
    const cleanVal = input.targetValue.trim();
    if (!cleanVal) {
      throw new AppError(400, 'VALIDATION_ERROR', '请填写需要拉黑的 IP 或手机号');
    }
    const row = await this.repo.addBlacklist({
      targetType: input.targetType,
      targetValue: cleanVal,
      reason: input.reason?.trim() || '后台手动拉黑防刷单',
      createdBy: admin.displayName,
      now: nowIso(),
    });
    if (!row) throw new AppError(500, 'INTERNAL_ERROR', '添加黑名单失败');
    return mapBlacklist(row);
  }

  async removeBlacklist(id: number): Promise<void> {
    const ok = await this.repo.deleteBlacklist(id);
    if (!ok) throw new AppError(404, 'NOT_FOUND', '黑名单记录不存在');
  }
}
