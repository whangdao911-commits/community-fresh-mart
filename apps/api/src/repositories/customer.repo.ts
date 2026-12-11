export interface CustomerRow {
  id: number;
  guest_token: string;
  phone: string | null;
  nickname: string | null;
  points_balance: number;
  created_at: string;
  updated_at: string;
}

export interface CustomerAddressRow {
  id: number;
  customer_id: number;
  contact_name: string;
  contact_phone: string;
  community_name: string;
  detail_address: string;
  is_default: number;
  created_at: string;
  updated_at: string;
}

export interface PointLogRow {
  id: number;
  customer_id: number;
  change_type: 'ORDER_REWARD' | 'REFUND_DEDUCT' | 'SYSTEM_GIFT';
  delta: number;
  balance_after: number;
  order_id: number | null;
  remark: string | null;
  created_at: string;
}

export class CustomerRepository {
  constructor(private readonly db: D1Database) {}

  async findByToken(token: string): Promise<CustomerRow | null> {
    return this.db
      .prepare('SELECT * FROM customers WHERE guest_token = ?')
      .bind(token)
      .first<CustomerRow>();
  }

  async findById(id: number): Promise<CustomerRow | null> {
    return this.db
      .prepare('SELECT * FROM customers WHERE id = ?')
      .bind(id)
      .first<CustomerRow>();
  }

  async findByPhone(phone: string): Promise<CustomerRow | null> {
    return this.db
      .prepare('SELECT * FROM customers WHERE phone = ?')
      .bind(phone)
      .first<CustomerRow>();
  }

  async createGuest(token: string, now: string): Promise<CustomerRow> {
    const inserted = await this.db
      .prepare(
        'INSERT INTO customers (guest_token, points_balance, created_at, updated_at) VALUES (?, 0, ?, ?) RETURNING *',
      )
      .bind(token, now, now)
      .first<CustomerRow>();
    if (!inserted) {
      throw new Error('Failed to create guest customer');
    }
    return inserted;
  }

  async updateContactInfo(
    customerId: number,
    phone: string,
    nickname: string | null,
    now: string,
  ): Promise<void> {
    // 若該手機號未被其他訪客佔用，則自動綁定
    const existing = await this.findByPhone(phone);
    if (!existing || existing.id === customerId) {
      await this.db
        .prepare(
          'UPDATE customers SET phone = ?, nickname = COALESCE(?, nickname), updated_at = ? WHERE id = ?',
        )
        .bind(phone, nickname, now, customerId)
        .run();
    } else if (nickname) {
      await this.db
        .prepare('UPDATE customers SET nickname = COALESCE(nickname, ?), updated_at = ? WHERE id = ?')
        .bind(nickname, now, customerId)
        .run();
    }
  }

  async addPoints(
    customerId: number,
    delta: number,
    changeType: 'ORDER_REWARD' | 'REFUND_DEDUCT' | 'SYSTEM_GIFT',
    orderId: number | null,
    remark: string,
    now: string,
  ): Promise<number> {
    const updated = await this.db
      .prepare(
        'UPDATE customers SET points_balance = MAX(0, points_balance + ?), updated_at = ? WHERE id = ? RETURNING points_balance',
      )
      .bind(delta, now, customerId)
      .first<{ points_balance: number }>();
    const balanceAfter = updated?.points_balance ?? 0;
    await this.db
      .prepare(
        'INSERT INTO point_logs (customer_id, change_type, delta, balance_after, order_id, remark, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(customerId, changeType, delta, balanceAfter, orderId, remark, now)
      .run();
    return balanceAfter;
  }

  async listPointLogs(customerId: number, limit: number, offset: number): Promise<{ items: PointLogRow[]; total: number }> {
    const [rows, countRow] = await Promise.all([
      this.db
        .prepare(
          'SELECT * FROM point_logs WHERE customer_id = ? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?',
        )
        .bind(customerId, limit, offset)
        .all<PointLogRow>(),
      this.db
        .prepare('SELECT COUNT(*) as total FROM point_logs WHERE customer_id = ?')
        .bind(customerId)
        .first<{ total: number }>(),
    ]);
    return { items: rows.results, total: countRow?.total ?? 0 };
  }

  async listAddresses(customerId: number): Promise<CustomerAddressRow[]> {
    const res = await this.db
      .prepare(
        'SELECT * FROM customer_addresses WHERE customer_id = ? ORDER BY is_default DESC, updated_at DESC',
      )
      .bind(customerId)
      .all<CustomerAddressRow>();
    return res.results;
  }

  async createAddress(
    customerId: number,
    input: {
      contactName: string;
      contactPhone: string;
      communityName: string;
      detailAddress: string;
      isDefault: boolean;
    },
    now: string,
  ): Promise<CustomerAddressRow> {
    if (input.isDefault) {
      await this.db
        .prepare('UPDATE customer_addresses SET is_default = 0 WHERE customer_id = ?')
        .bind(customerId)
        .run();
    }
    const row = await this.db
      .prepare(
        `INSERT INTO customer_addresses
         (customer_id, contact_name, contact_phone, community_name, detail_address, is_default, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      )
      .bind(
        customerId,
        input.contactName,
        input.contactPhone,
        input.communityName,
        input.detailAddress,
        input.isDefault ? 1 : 0,
        now,
        now,
      )
      .first<CustomerAddressRow>();
    if (!row) throw new Error('Failed to create address');
    return row;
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
    now: string,
  ): Promise<CustomerAddressRow | null> {
    const existing = await this.db
      .prepare('SELECT * FROM customer_addresses WHERE id = ? AND customer_id = ?')
      .bind(addressId, customerId)
      .first<CustomerAddressRow>();
    if (!existing) return null;

    if (input.isDefault) {
      await this.db
        .prepare('UPDATE customer_addresses SET is_default = 0 WHERE customer_id = ?')
        .bind(customerId)
        .run();
    }

    return this.db
      .prepare(
        `UPDATE customer_addresses
         SET contact_name = ?, contact_phone = ?, community_name = ?, detail_address = ?, is_default = ?, updated_at = ?
         WHERE id = ? AND customer_id = ? RETURNING *`,
      )
      .bind(
        input.contactName ?? existing.contact_name,
        input.contactPhone ?? existing.contact_phone,
        input.communityName ?? existing.community_name,
        input.detailAddress ?? existing.detail_address,
        input.isDefault === undefined ? existing.is_default : input.isDefault ? 1 : 0,
        now,
        addressId,
        customerId,
      )
      .first<CustomerAddressRow>();
  }

  async deleteAddress(customerId: number, addressId: number): Promise<boolean> {
    const res = await this.db
      .prepare('DELETE FROM customer_addresses WHERE id = ? AND customer_id = ?')
      .bind(addressId, customerId)
      .run();
    return (res.meta.changes ?? 0) > 0;
  }

  async getOrderStatusCounts(customerId: number) {
    const res = await this.db
      .prepare('SELECT status, COUNT(*) as cnt FROM orders WHERE customer_id = ? GROUP BY status')
      .bind(customerId)
      .all<{ status: string; cnt: number }>();
    const map = new Map<string, number>();
    for (const r of res.results) {
      map.set(r.status, r.cnt);
    }
    return {
      pendingConfirm: map.get('PENDING_CONFIRM') ?? 0,
      preparing: map.get('PREPARING') ?? 0,
      inFulfillment: (map.get('DELIVERING') ?? 0) + (map.get('READY_FOR_PICKUP') ?? 0),
      completed: map.get('COMPLETED') ?? 0,
      refundOrCancelled:
        (map.get('CANCELLED') ?? 0) +
        (map.get('REFUND_REQUESTED') ?? 0) +
        (map.get('REFUNDED') ?? 0),
    };
  }
}
