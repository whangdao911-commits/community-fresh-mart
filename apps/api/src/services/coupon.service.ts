import type { CouponDto, CustomerCouponDto, CustomerCouponStatus } from '@fresh/shared';
import { AppError } from '../lib/errors';
import { nowIso } from '../lib/time';
import { CouponRepository, type CustomerCouponJoinRow } from '../repositories/coupon.repo';

export function calculateCouponDiscount(
  coupon: Pick<
    CustomerCouponJoinRow,
    'type' | 'min_order_cents' | 'discount_cents' | 'discount_rate' | 'max_discount_cents'
  >,
  itemsTotalCents: number,
): { usable: boolean; discountCents: number; unusableReason?: string } {
  if (itemsTotalCents < coupon.min_order_cents) {
    const needYuan = ((coupon.min_order_cents - itemsTotalCents) / 100).toFixed(2);
    return { usable: false, discountCents: 0, unusableReason: `還差 ¥${needYuan} 可用` };
  }

  let discount = 0;
  if (coupon.type === 'FULL_REDUCTION' || coupon.type === 'DIRECT') {
    discount = coupon.discount_cents ?? 0;
  } else if (coupon.type === 'DISCOUNT' && coupon.discount_rate) {
    discount = Math.round((itemsTotalCents * (100 - coupon.discount_rate)) / 100);
    if (coupon.max_discount_cents != null) {
      discount = Math.min(discount, coupon.max_discount_cents);
    }
  }

  discount = Math.max(0, Math.min(discount, itemsTotalCents));
  return { usable: true, discountCents: discount };
}

export class CouponService {
  private readonly repo: CouponRepository;

  constructor(db: D1Database) {
    this.repo = new CouponRepository(db);
  }

  async listClaimableCoupons(customerId: number): Promise<CouponDto[]> {
    const now = nowIso();
    const coupons = await this.repo.listClaimableCoupons(now);
    const claimedMap = await this.repo.countUserClaims(
      customerId,
      coupons.map((c) => c.id),
    );

    return coupons.map((c) => {
      const userClaimedCount = claimedMap.get(c.id) ?? 0;
      const hasStock = c.total_quantity === -1 || c.claimed_quantity < c.total_quantity;
      const underLimit = userClaimedCount < c.per_user_limit;
      return {
        id: c.id,
        name: c.name,
        type: c.type,
        minOrderCents: c.min_order_cents,
        discountCents: c.discount_cents,
        discountRate: c.discount_rate,
        maxDiscountCents: c.max_discount_cents,
        totalQuantity: c.total_quantity,
        claimedQuantity: c.claimed_quantity,
        perUserLimit: c.per_user_limit,
        startAt: c.start_at,
        endAt: c.end_at,
        isActive: c.is_active === 1,
        userClaimedCount,
        canClaim: hasStock && underLimit,
      };
    });
  }

  async claimCoupon(customerId: number, couponId: number): Promise<void> {
    const now = nowIso();
    const coupon = await this.repo.findCouponById(couponId);
    if (!coupon || coupon.is_active !== 1) {
      throw new AppError(404, 'NOT_FOUND', '優惠券不存在或已停用');
    }
    if (now < coupon.start_at || now > coupon.end_at) {
      throw new AppError(409, 'COUPON_UNAVAILABLE', '該優惠券不在領取時間範圍內');
    }

    const claimedMap = await this.repo.countUserClaims(customerId, [couponId]);
    const userCount = claimedMap.get(couponId) ?? 0;
    if (userCount >= coupon.per_user_limit) {
      throw new AppError(409, 'COUPON_UNAVAILABLE', `您已達到每人限領 ${coupon.per_user_limit} 張上限`);
    }

    const ok = await this.repo.claimCouponAtomically(customerId, coupon, now);
    if (!ok) {
      throw new AppError(409, 'COUPON_UNAVAILABLE', '優惠券已被領完啦');
    }
  }

  async listMyCoupons(customerId: number, status?: CustomerCouponStatus): Promise<CustomerCouponDto[]> {
    const now = nowIso();
    const rows = await this.repo.listCustomerCoupons(customerId);

    const normalized: CustomerCouponDto[] = rows.map((r) => {
      const effectiveStatus: CustomerCouponStatus =
        r.status === 'UNUSED' && r.expires_at < now ? 'EXPIRED' : r.status;
      return {
        id: r.id,
        couponId: r.coupon_id,
        name: r.name,
        type: r.type,
        minOrderCents: r.min_order_cents,
        discountCents: r.discount_cents,
        discountRate: r.discount_rate,
        maxDiscountCents: r.max_discount_cents,
        status: effectiveStatus,
        claimedAt: r.claimed_at,
        expiresAt: r.expires_at,
        usedAt: r.used_at,
      };
    });

    if (status) {
      return normalized.filter((c) => c.status === status);
    }
    return normalized;
  }
}
