import type { CustomerAddressDto, GuestProfileDto, PointLogDto } from '@fresh/shared';
import { AppError } from '../lib/errors';
import { generateGuestToken } from '../lib/crypto';
import { nowIso } from '../lib/time';
import { smsProvider } from '../providers/sms.provider';
import { CouponRepository } from '../repositories/coupon.repo';
import { CustomerRepository, type CustomerRow } from '../repositories/customer.repo';

const MOCK_VERIFICATION_CODE = '123456';

export class GuestService {
  private readonly customerRepo: CustomerRepository;
  private readonly couponRepo: CouponRepository;

  constructor(db: D1Database) {
    this.customerRepo = new CustomerRepository(db);
    this.couponRepo = new CouponRepository(db);
  }

  async initOrResolveGuest(existingToken?: string | null): Promise<CustomerRow> {
    const trimmed = existingToken?.trim();
    if (trimmed && trimmed.length >= 16) {
      const found = await this.customerRepo.findByToken(trimmed);
      if (found) return found;
      return this.customerRepo.createGuest(trimmed, nowIso());
    }
    return this.customerRepo.createGuest(generateGuestToken(), nowIso());
  }

  async getProfile(customer: CustomerRow): Promise<GuestProfileDto> {
    const now = nowIso();
    const [unusedCouponCount, orderCounts] = await Promise.all([
      this.couponRepo.countUnusedValidCoupons(customer.id, now),
      this.customerRepo.getOrderStatusCounts(customer.id),
    ]);

    return {
      id: customer.id,
      guestToken: customer.guest_token,
      phone: customer.phone,
      nickname: customer.nickname,
      pointsBalance: customer.points_balance,
      unusedCouponCount,
      orderCounts,
    };
  }

  async sendMockSmsCode(phone: string) {
    return smsProvider.sendVerificationCode(phone, MOCK_VERIFICATION_CODE);
  }

  async recoverByPhone(currentCustomer: CustomerRow, phone: string, code: string): Promise<GuestProfileDto> {
    if (code.trim() !== MOCK_VERIFICATION_CODE) {
      throw new AppError(400, 'VALIDATION_ERROR', '模拟验证码错误（演示环境请输入 123456）');
    }

    const existing = await this.customerRepo.findByPhone(phone);
    if (existing) {
      return this.getProfile(existing);
    }

    // 该手机号尚未绑定任何访客，绑定到当前访客
    await this.customerRepo.updateContactInfo(currentCustomer.id, phone, null, nowIso());
    const refreshed = await this.customerRepo.findById(currentCustomer.id);
    return this.getProfile(refreshed ?? currentCustomer);
  }

  async getPointsLedger(customer: CustomerRow, page: number, pageSize: number): Promise<{
    pointsBalance: number;
    items: PointLogDto[];
    total: number;
  }> {
    const safePage = Math.max(1, page);
    const safeSize = Math.min(50, Math.max(1, pageSize));
    const { items, total } = await this.customerRepo.listPointLogs(
      customer.id,
      safeSize,
      (safePage - 1) * safeSize,
    );
    return {
      pointsBalance: customer.points_balance,
      items: items.map((r) => ({
        id: r.id,
        changeType: r.change_type,
        delta: r.delta,
        balanceAfter: r.balance_after,
        orderId: r.order_id,
        remark: r.remark,
        createdAt: r.created_at,
      })),
      total,
    };
  }

  async listAddresses(customerId: number): Promise<CustomerAddressDto[]> {
    const rows = await this.customerRepo.listAddresses(customerId);
    return rows.map((r) => ({
      id: r.id,
      contactName: r.contact_name,
      contactPhone: r.contact_phone,
      communityName: r.community_name,
      detailAddress: r.detail_address,
      isDefault: r.is_default === 1,
    }));
  }

  async createAddress(
    customerId: number,
    input: {
      contactName: string;
      contactPhone: string;
      communityName: string;
      detailAddress: string;
      isDefault?: boolean;
    },
  ): Promise<CustomerAddressDto> {
    const existing = await this.customerRepo.listAddresses(customerId);
    const isDefault = input.isDefault ?? existing.length === 0;
    const row = await this.customerRepo.createAddress(
      customerId,
      { ...input, isDefault },
      nowIso(),
    );
    return {
      id: row.id,
      contactName: row.contact_name,
      contactPhone: row.contact_phone,
      communityName: row.community_name,
      detailAddress: row.detail_address,
      isDefault: row.is_default === 1,
    };
  }

  async updateAddress(
    customerId: number,
    addressId: number,
    input: Partial<{
      contactName: string;
      contactPhone: string;
      communityName: string;
      detailAddress: string;
      isDefault: boolean;
    }>,
  ): Promise<CustomerAddressDto> {
    const row = await this.customerRepo.updateAddress(customerId, addressId, input, nowIso());
    if (!row) {
      throw new AppError(404, 'NOT_FOUND', '收货地址不存在');
    }
    return {
      id: row.id,
      contactName: row.contact_name,
      contactPhone: row.contact_phone,
      communityName: row.community_name,
      detailAddress: row.detail_address,
      isDefault: row.is_default === 1,
    };
  }

  async deleteAddress(customerId: number, addressId: number): Promise<void> {
    const ok = await this.customerRepo.deleteAddress(customerId, addressId);
    if (!ok) {
      throw new AppError(404, 'NOT_FOUND', '收货地址不存在');
    }
  }
}
