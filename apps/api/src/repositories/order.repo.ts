import type { DeliveryStatus, FulfillmentType, OrderStatus, RefundStatus } from '@fresh/shared';

export interface OrderRow {
  id: number;
  order_no: string;
  customer_id: number;
  fulfillment_type: FulfillmentType;
  status: OrderStatus;
  previous_status: OrderStatus | null;
  is_next_day: number;
  scheduled_date: string;
  items_total_cents: number;
  delivery_fee_cents: number;
  discount_cents: number;
  payable_cents: number;
  customer_coupon_id: number | null;
  earned_points: number;
  pickup_code: string | null;
  pickup_verified_at: string | null;
  contact_name: string;
  contact_phone: string;
  delivery_address: string | null;
  buyer_remark: string | null;
  seller_remark: string | null;
  payment_status: 'UNPAID' | 'MOCK_PAID' | 'MOCK_REFUNDED';
  mock_payment_ref: string | null;
  paid_at: string | null;
  confirmed_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderItemRow {
  id: number;
  order_id: number;
  product_id: number;
  sku_id: number;
  product_name: string;
  spec_name: string;
  cover_image: string;
  unit_price_cents: number;
  quantity: number;
  subtotal_cents: number;
}

export interface DeliveryRow {
  id: number;
  order_id: number;
  courier_name: string | null;
  courier_phone: string | null;
  status: DeliveryStatus;
  assigned_at: string | null;
  dispatched_at: string | null;
  delivered_at: string | null;
  sign_remark: string | null;
  updated_at: string;
}

export interface RefundRow {
  id: number;
  refund_no: string;
  order_id: number;
  amount_cents: number;
  reason: string;
  status: RefundStatus;
  stock_restored: number;
  handled_by: number | null;
  handle_remark: string | null;
  requested_at: string;
  handled_at: string | null;
}

export interface OrderLogRow {
  id: number;
  order_id: number;
  operator_role: 'CUSTOMER' | 'OWNER' | 'STAFF' | 'SYSTEM';
  operator_id: number | null;
  operator_name: string;
  action: string;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  remark: string | null;
  created_at: string;
}

export interface CreateOrderAtomicParams {
  orderNo: string;
  customerId: number;
  fulfillmentType: FulfillmentType;
  isNextDay: boolean;
  scheduledDate: string;
  itemsTotalCents: number;
  deliveryFeeCents: number;
  discountCents: number;
  payableCents: number;
  customerCouponId: number | null;
  earnedPoints: number;
  pickupCode: string | null;
  contactName: string;
  contactPhone: string;
  clientIp: string | null;
  deliveryAddress: string | null;
  buyerRemark: string | null;
  mockPaymentRef: string;
  paidAt: string;
  now: string;
  clearCartSkuIds: number[];
  items: Array<{
    productId: number;
    skuId: number;
    productName: string;
    specName: string;
    coverImage: string;
    unitPriceCents: number;
    quantity: number;
    subtotalCents: number;
  }>;
}

export class OrderRepository {
  constructor(private readonly db: D1Database) {}

  async createOrderAtomically(params: CreateOrderAtomicParams): Promise<OrderRow> {
    const stmts: D1PreparedStatement[] = [];

    // 1. 原子扣减库存（配合 CHECK(stock >= 0) 防止任何并发超卖）
    for (const item of params.items) {
      stmts.push(
        this.db
          .prepare('UPDATE product_skus SET stock = stock - ?, updated_at = ? WHERE id = ? AND is_active = 1')
          .bind(item.quantity, params.now, item.skuId),
      );
    }

    // 2. 插入订单主表记录
    stmts.push(
      this.db
        .prepare(
          `INSERT INTO orders (
             order_no, customer_id, fulfillment_type, status, is_next_day, scheduled_date,
             items_total_cents, delivery_fee_cents, discount_cents, payable_cents,
             customer_coupon_id, earned_points, pickup_code, contact_name, contact_phone,
             client_ip, delivery_address, buyer_remark, payment_status, mock_payment_ref, paid_at,
             created_at, updated_at
           ) VALUES (?, ?, ?, 'PENDING_CONFIRM', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'MOCK_PAID', ?, ?, ?, ?)`,
        )
        .bind(
          params.orderNo,
          params.customerId,
          params.fulfillmentType,
          params.isNextDay ? 1 : 0,
          params.scheduledDate,
          params.itemsTotalCents,
          params.deliveryFeeCents,
          params.discountCents,
          params.payableCents,
          params.customerCouponId,
          params.earnedPoints,
          params.pickupCode,
          params.contactName,
          params.contactPhone,
          params.clientIp,
          params.deliveryAddress,
          params.buyerRemark,
          params.mockPaymentRef,
          params.paidAt,
          params.now,
          params.now,
        ),
    );

    // 3. 插入订单明细、库存流水、累计销量
    for (const item of params.items) {
      stmts.push(
        this.db
          .prepare(
            `INSERT INTO order_items (
               order_id, product_id, sku_id, product_name, spec_name, cover_image,
               unit_price_cents, quantity, subtotal_cents
             ) VALUES (
               (SELECT id FROM orders WHERE order_no = ?),
               ?, ?, ?, ?, ?, ?, ?, ?
             )`,
          )
          .bind(
            params.orderNo,
            item.productId,
            item.skuId,
            item.productName,
            item.specName,
            item.coverImage,
            item.unitPriceCents,
            item.quantity,
            item.subtotalCents,
          ),
      );

      stmts.push(
        this.db
          .prepare(
            `INSERT INTO inventory_logs (
               sku_id, change_type, delta, stock_after, order_id, remark, created_at
             ) VALUES (
               ?, 'ORDER_DEDUCT', ?,
               (SELECT stock FROM product_skus WHERE id = ?),
               (SELECT id FROM orders WHERE order_no = ?),
               ?, ?
             )`,
          )
          .bind(
            item.skuId,
            -item.quantity,
            item.skuId,
            params.orderNo,
            `下单扣减库存 (${params.orderNo})`,
            params.now,
          ),
      );

      stmts.push(
        this.db
          .prepare('UPDATE products SET sales_count = sales_count + ?, updated_at = ? WHERE id = ?')
          .bind(item.quantity, params.now, item.productId),
      );
    }

    // 4. 若为本地配送，建立配送记录
    if (params.fulfillmentType === 'DELIVERY') {
      stmts.push(
        this.db
          .prepare(
            `INSERT INTO deliveries (order_id, status, updated_at)
             VALUES ((SELECT id FROM orders WHERE order_no = ?), 'UNASSIGNED', ?)`,
          )
          .bind(params.orderNo, params.now),
      );
    }

    // 5. 若使用优惠券，标记已核销
    if (params.customerCouponId) {
      stmts.push(
        this.db
          .prepare(
            `UPDATE customer_coupons
             SET status = 'USED',
                 used_order_id = (SELECT id FROM orders WHERE order_no = ?),
                 used_at = ?
             WHERE id = ? AND customer_id = ? AND status = 'UNUSED'`,
          )
          .bind(params.orderNo, params.now, params.customerCouponId, params.customerId),
      );
    }

    // 6. 赠送消费积分
    if (params.earnedPoints > 0) {
      stmts.push(
        this.db
          .prepare('UPDATE customers SET points_balance = points_balance + ?, updated_at = ? WHERE id = ?')
          .bind(params.earnedPoints, params.now, params.customerId),
      );
      stmts.push(
        this.db
          .prepare(
            `INSERT INTO point_logs (
               customer_id, change_type, delta, balance_after, order_id, remark, created_at
             ) VALUES (
               ?, 'ORDER_REWARD', ?,
               (SELECT points_balance FROM customers WHERE id = ?),
               (SELECT id FROM orders WHERE order_no = ?),
               ?, ?
             )`,
          )
          .bind(
            params.customerId,
            params.earnedPoints,
            params.customerId,
            params.orderNo,
            `订单 ${params.orderNo} 消费获赠积分`,
            params.now,
          ),
      );
    }

    // 7. 写入订单操作日志
    const createRemark = params.isNextDay
      ? `模拟支付成功（非营业时间，已标记次日处理：${params.scheduledDate}）`
      : '模拟支付成功，等待门店确认';
    stmts.push(
      this.db
        .prepare(
          `INSERT INTO order_logs (
             order_id, operator_role, operator_id, operator_name, action, from_status, to_status, remark, created_at
           ) VALUES (
             (SELECT id FROM orders WHERE order_no = ?),
             'CUSTOMER', ?, ?, 'CREATE', NULL, 'PENDING_CONFIRM', ?, ?
           )`,
        )
        .bind(params.orderNo, params.customerId, params.contactName, createRemark, params.now),
    );

    // 8. 清理已下单购物车项
    if (params.clearCartSkuIds.length > 0) {
      const placeholders = params.clearCartSkuIds.map(() => '?').join(',');
      stmts.push(
        this.db
          .prepare(`DELETE FROM cart_items WHERE customer_id = ? AND sku_id IN (${placeholders})`)
          .bind(params.customerId, ...params.clearCartSkuIds),
      );
    }

    await this.db.batch(stmts);

    const created = await this.db
      .prepare('SELECT * FROM orders WHERE order_no = ?')
      .bind(params.orderNo)
      .first<OrderRow>();
    if (!created) throw new Error('Order creation verification failed');
    return created;
  }

  async listCustomerOrders(
    customerId: number,
    statusGroup: string | undefined,
    limit: number,
    offset: number,
  ): Promise<{ orders: OrderRow[]; items: OrderItemRow[]; total: number }> {
    const conditions: string[] = ['customer_id = ?'];
    const bindings: unknown[] = [customerId];

    if (statusGroup && statusGroup !== 'ALL') {
      if (statusGroup === 'IN_FULFILLMENT') {
        conditions.push("status IN ('DELIVERING', 'READY_FOR_PICKUP')");
      } else if (statusGroup === 'AFTER_SALES') {
        conditions.push("status IN ('CANCELLED', 'REFUND_REQUESTED', 'REFUNDED')");
      } else {
        conditions.push('status = ?');
        bindings.push(statusGroup);
      }
    }

    const whereSql = conditions.join(' AND ');
    const countRow = await this.db
      .prepare(`SELECT COUNT(*) as total FROM orders WHERE ${whereSql}`)
      .bind(...bindings)
      .first<{ total: number }>();

    const orderRes = await this.db
      .prepare(
        `SELECT * FROM orders WHERE ${whereSql} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
      )
      .bind(...bindings, limit, offset)
      .all<OrderRow>();

    const orders = orderRes.results;
    if (orders.length === 0) {
      return { orders: [], items: [], total: countRow?.total ?? 0 };
    }

    const ids = orders.map((o) => o.id);
    const placeholders = ids.map(() => '?').join(',');
    const itemRes = await this.db
      .prepare(`SELECT * FROM order_items WHERE order_id IN (${placeholders}) ORDER BY id ASC`)
      .bind(...ids)
      .all<OrderItemRow>();

    return {
      orders,
      items: itemRes.results,
      total: countRow?.total ?? 0,
    };
  }

  async findOrderWithDetails(orderId: number): Promise<{
    order: OrderRow;
    items: OrderItemRow[];
    delivery: DeliveryRow | null;
    refunds: RefundRow[];
    logs: OrderLogRow[];
  } | null> {
    const order = await this.db
      .prepare('SELECT * FROM orders WHERE id = ?')
      .bind(orderId)
      .first<OrderRow>();
    if (!order) return null;

    const [itemsRes, delivery, refundsRes, logsRes] = await Promise.all([
      this.db
        .prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC')
        .bind(orderId)
        .all<OrderItemRow>(),
      this.db.prepare('SELECT * FROM deliveries WHERE order_id = ?').bind(orderId).first<DeliveryRow>(),
      this.db
        .prepare('SELECT * FROM refunds WHERE order_id = ? ORDER BY requested_at DESC, id DESC')
        .bind(orderId)
        .all<RefundRow>(),
      this.db
        .prepare('SELECT * FROM order_logs WHERE order_id = ? ORDER BY created_at ASC, id ASC')
        .bind(orderId)
        .all<OrderLogRow>(),
    ]);

    return {
      order,
      items: itemsRes.results,
      delivery: delivery ?? null,
      refunds: refundsRes.results,
      logs: logsRes.results,
    };
  }

  async cancelOrderAtomically(
    order: OrderRow,
    items: OrderItemRow[],
    customerName: string,
    reason: string,
    now: string,
  ): Promise<void> {
    const stmts: D1PreparedStatement[] = [];

    // 1. 更新订单为已取消
    stmts.push(
      this.db
        .prepare(
          `UPDATE orders
           SET status = 'CANCELLED', payment_status = 'MOCK_REFUNDED', cancelled_at = ?, updated_at = ?
           WHERE id = ? AND status = 'PENDING_CONFIRM'`,
        )
        .bind(now, now, order.id),
    );

    // 2. 恢复每个 SKU 库存与销量并写入库存流水
    for (const item of items) {
      stmts.push(
        this.db
          .prepare('UPDATE product_skus SET stock = stock + ?, updated_at = ? WHERE id = ?')
          .bind(item.quantity, now, item.sku_id),
      );
      stmts.push(
        this.db
          .prepare('UPDATE products SET sales_count = MAX(0, sales_count - ?), updated_at = ? WHERE id = ?')
          .bind(item.quantity, now, item.product_id),
      );
      stmts.push(
        this.db
          .prepare(
            `INSERT INTO inventory_logs (sku_id, change_type, delta, stock_after, order_id, remark, created_at)
             VALUES (?, 'ORDER_CANCEL', ?, (SELECT stock FROM product_skus WHERE id = ?), ?, ?, ?)`,
          )
          .bind(item.sku_id, item.quantity, item.sku_id, order.id, `买家取消订单回补库存 (${order.order_no})`, now),
      );
    }

    // 3. 退回已使用的优惠券（如未过期）
    if (order.customer_coupon_id) {
      stmts.push(
        this.db
          .prepare(
            `UPDATE customer_coupons
             SET status = CASE WHEN expires_at >= ? THEN 'UNUSED' ELSE 'EXPIRED' END,
                 used_order_id = NULL,
                 used_at = NULL
             WHERE id = ? AND used_order_id = ?`,
          )
          .bind(now, order.customer_coupon_id, order.id),
      );
    }

    // 4. 扣回该笔订单赠送的积分
    if (order.earned_points > 0) {
      stmts.push(
        this.db
          .prepare('UPDATE customers SET points_balance = MAX(0, points_balance - ?), updated_at = ? WHERE id = ?')
          .bind(order.earned_points, now, order.customer_id),
      );
      stmts.push(
        this.db
          .prepare(
            `INSERT INTO point_logs (customer_id, change_type, delta, balance_after, order_id, remark, created_at)
             VALUES (?, 'REFUND_DEDUCT', ?, (SELECT points_balance FROM customers WHERE id = ?), ?, ?, ?)`,
          )
          .bind(
            order.customer_id,
            -order.earned_points,
            order.customer_id,
            order.id,
            `取消订单 ${order.order_no} 扣回赠送积分`,
            now,
          ),
      );
    }

    // 5. 写入订单操作记录
    stmts.push(
      this.db
        .prepare(
          `INSERT INTO order_logs (order_id, operator_role, operator_id, operator_name, action, from_status, to_status, remark, created_at)
           VALUES (?, 'CUSTOMER', ?, ?, 'CANCEL', ?, 'CANCELLED', ?, ?)`,
        )
        .bind(order.id, order.customer_id, customerName, order.status, reason, now),
    );

    await this.db.batch(stmts);
  }

  async requestRefundAtomically(
    order: OrderRow,
    refundNo: string,
    reason: string,
    customerName: string,
    now: string,
  ): Promise<void> {
    await this.db.batch([
      this.db
        .prepare(
          `UPDATE orders
           SET previous_status = status, status = 'REFUND_REQUESTED', updated_at = ?
           WHERE id = ?`,
        )
        .bind(now, order.id),
      this.db
        .prepare(
          `INSERT INTO refunds (refund_no, order_id, amount_cents, reason, status, stock_restored, requested_at)
           VALUES (?, ?, ?, ?, 'PENDING', 0, ?)`,
        )
        .bind(refundNo, order.id, order.payable_cents, reason, now),
      this.db
        .prepare(
          `INSERT INTO order_logs (order_id, operator_role, operator_id, operator_name, action, from_status, to_status, remark, created_at)
           VALUES (?, 'CUSTOMER', ?, ?, 'REQUEST_REFUND', ?, 'REFUND_REQUESTED', ?, ?)`,
        )
        .bind(order.id, order.customer_id, customerName, order.status, reason, now),
    ]);
  }

  async confirmReceiptAtomically(
    order: OrderRow,
    customerName: string,
    now: string,
  ): Promise<void> {
    const stmts: D1PreparedStatement[] = [
      this.db
        .prepare(
          `UPDATE orders SET status = 'COMPLETED', completed_at = ?, updated_at = ? WHERE id = ?`,
        )
        .bind(now, now, order.id),
      this.db
        .prepare(
          `INSERT INTO order_logs (order_id, operator_role, operator_id, operator_name, action, from_status, to_status, remark, created_at)
           VALUES (?, 'CUSTOMER', ?, ?, 'CONFIRM_RECEIPT', ?, 'COMPLETED', '买家确认收货', ?)`,
        )
        .bind(order.id, order.customer_id, customerName, order.status, now),
    ];

    if (order.fulfillment_type === 'DELIVERY') {
      stmts.push(
        this.db
          .prepare(
            `UPDATE deliveries SET status = 'DELIVERED', delivered_at = COALESCE(delivered_at, ?), updated_at = ? WHERE order_id = ?`,
          )
          .bind(now, now, order.id),
      );
    }

    await this.db.batch(stmts);
  }
}
