import type {
  CheckoutPreviewRequest,
  CheckoutPreviewResponse,
  CreateOrderRequest,
  OrderDetailDto,
  OrderListItemDto,
} from '@fresh/shared';
import { AppError } from '../lib/errors';
import { generateOrderNo, generatePickupCode, generateRefundNo } from '../lib/crypto';
import { getStoreTimeStatus, nowIso } from '../lib/time';
import { mapProvider } from '../providers/map.provider';
import { paymentProvider } from '../providers/payment.provider';
import { smsProvider } from '../providers/sms.provider';
import { CartRepository } from '../repositories/cart.repo';
import { CatalogRepository } from '../repositories/catalog.repo';
import { CouponRepository } from '../repositories/coupon.repo';
import { CustomerRepository, type CustomerRow } from '../repositories/customer.repo';
import { OrderRepository } from '../repositories/order.repo';
import { StoreRepository } from '../repositories/store.repo';
import { calculateCouponDiscount } from './coupon.service';
import { RiskService } from './risk.service';

export class OrderService {
  private readonly orderRepo: OrderRepository;
  private readonly cartRepo: CartRepository;
  private readonly catalogRepo: CatalogRepository;
  private readonly couponRepo: CouponRepository;
  private readonly customerRepo: CustomerRepository;
  private readonly storeRepo: StoreRepository;
  private readonly riskService: RiskService;

  constructor(
    db: D1Database,
    private readonly timezoneOffsetMinutes: number,
  ) {
    this.orderRepo = new OrderRepository(db);
    this.cartRepo = new CartRepository(db);
    this.catalogRepo = new CatalogRepository(db);
    this.couponRepo = new CouponRepository(db);
    this.customerRepo = new CustomerRepository(db);
    this.storeRepo = new StoreRepository(db);
    this.riskService = new RiskService(db);
  }

  private async resolveCheckoutLines(
    customerId: number,
    explicitItems?: Array<{ skuId: number; quantity: number }>,
  ) {
    let requestedLines: Array<{ skuId: number; quantity: number }> = [];
    let fromCart = false;

    if (explicitItems && explicitItems.length > 0) {
      // 合并重复 SKU
      const map = new Map<number, number>();
      for (const item of explicitItems) {
        if (item.quantity <= 0) {
          throw new AppError(400, 'VALIDATION_ERROR', '商品数量必须大于 0');
        }
        map.set(item.skuId, (map.get(item.skuId) ?? 0) + item.quantity);
      }
      requestedLines = Array.from(map.entries()).map(([skuId, quantity]) => ({ skuId, quantity }));
    } else {
      fromCart = true;
      const cartRows = await this.cartRepo.listCartItems(customerId);
      requestedLines = cartRows
        .filter((r) => r.is_selected === 1)
        .map((r) => ({ skuId: r.sku_id, quantity: r.quantity }));
    }

    if (requestedLines.length === 0) {
      throw new AppError(400, 'VALIDATION_ERROR', '请先选择要结算的商品');
    }

    const skus = await this.catalogRepo.findSkusWithProductByIds(requestedLines.map((l) => l.skuId));
    const skuMap = new Map(skus.map((s) => [s.id, s]));

    const resolvedItems = requestedLines.map((line) => {
      const sku = skuMap.get(line.skuId);
      if (!sku || sku.is_active !== 1 || sku.product_status !== 'ON_SALE' || sku.product_deleted_at) {
        throw new AppError(409, 'OUT_OF_STOCK', '部分商品已下架，请返回重新选购', {
          skuId: line.skuId,
        });
      }
      if (sku.stock < line.quantity) {
        throw new AppError(
          409,
          'OUT_OF_STOCK',
          `商品【${sku.product_name} ${sku.spec_name}】库存不足，仅剩 ${sku.stock} 件`,
          { skuId: sku.id, availableStock: sku.stock },
        );
      }
      return {
        skuId: sku.id,
        productId: sku.product_id,
        productName: sku.product_name,
        specName: sku.spec_name,
        coverImage: sku.cover_image,
        unitPriceCents: sku.price_cents,
        quantity: line.quantity,
        subtotalCents: sku.price_cents * line.quantity,
        availableStock: sku.stock,
      };
    });

    return { resolvedItems, fromCart };
  }

  async previewCheckout(
    customerId: number,
    req: CheckoutPreviewRequest,
  ): Promise<CheckoutPreviewResponse> {
    const now = nowIso();
    const [settings, { resolvedItems }, myUnusedCoupons] = await Promise.all([
      this.storeRepo.getSettings(),
      this.resolveCheckoutLines(customerId, req.items),
      this.couponRepo.listCustomerCoupons(customerId, 'UNUSED'),
    ]);

    if (!settings) {
      throw new AppError(500, 'INTERNAL_ERROR', '门店配置不存在');
    }

    const itemsTotalCents = resolvedItems.reduce((sum, i) => sum + i.subtotalCents, 0);
    const freeDeliveryEnabled = settings.free_delivery_enabled === 1;
    const freeThreshold = settings.free_delivery_threshold_cents;

    let deliveryFeeCents = 0;
    let freeDeliveryRemainingCents = 0;
    if (req.fulfillmentType === 'DELIVERY') {
      if (freeDeliveryEnabled && itemsTotalCents >= freeThreshold) {
        deliveryFeeCents = 0;
        freeDeliveryRemainingCents = 0;
      } else {
        deliveryFeeCents = settings.base_delivery_fee_cents;
        freeDeliveryRemainingCents = freeDeliveryEnabled
          ? Math.max(0, freeThreshold - itemsTotalCents)
          : 0;
      }
    }

    const validUnused = myUnusedCoupons.filter((c) => c.expires_at >= now);
    const evaluatedCoupons = validUnused.map((c) => {
      const calc = calculateCouponDiscount(c, itemsTotalCents);
      return {
        customerCouponId: c.id,
        couponName: c.name,
        type: c.type,
        minOrderCents: c.min_order_cents,
        discountCents: calc.discountCents,
        expiresAt: c.expires_at,
        usable: calc.usable,
        unusableReason: calc.unusableReason,
      };
    });

    let selectedCustomerCouponId: number | null = null;
    let discountCents = 0;

    if (req.customerCouponId) {
      const matched = evaluatedCoupons.find((c) => c.customerCouponId === req.customerCouponId);
      if (!matched || !matched.usable) {
        throw new AppError(
          409,
          'COUPON_UNAVAILABLE',
          matched?.unusableReason ? `所选优惠券不可用：${matched.unusableReason}` : '所选优惠券无效或已过期',
        );
      }
      selectedCustomerCouponId = matched.customerCouponId;
      discountCents = matched.discountCents;
    }

    const payableCents = Math.max(0, itemsTotalCents - discountCents) + deliveryFeeCents;
    const estimatedEarnedPoints = Math.floor(payableCents / 100) * settings.points_per_yuan;
    const timeStatus = getStoreTimeStatus(
      settings.open_time,
      settings.close_time,
      this.timezoneOffsetMinutes,
    );

    return {
      items: resolvedItems,
      itemsTotalCents,
      deliveryFeeCents,
      freeDeliveryEnabled,
      freeDeliveryThresholdCents: freeThreshold,
      freeDeliveryRemainingCents,
      discountCents,
      payableCents,
      estimatedEarnedPoints,
      isWithinBusinessHours: timeStatus.isWithinBusinessHours,
      isNextDay: timeStatus.isNextDay,
      scheduledDate: timeStatus.scheduledDate,
      storeAddress: settings.store_address,
      storePhone: settings.store_phone,
      openTime: settings.open_time,
      closeTime: settings.close_time,
      selectedCustomerCouponId,
      availableCoupons: evaluatedCoupons,
    };
  }

  async createOrder(
    customer: CustomerRow,
    req: CreateOrderRequest,
    clientIp: string | null = null,
  ): Promise<OrderDetailDto> {
    if (req.fulfillmentType === 'DELIVERY') {
      if (!req.deliveryAddress || !req.deliveryAddress.trim()) {
        throw new AppError(400, 'VALIDATION_ERROR', '选择本地配送时必须填写收货地址');
      }
      await mapProvider.validateCommunityAddress('本地社区', req.deliveryAddress.trim());
    }

    const preview = await this.previewCheckout(customer.id, {
      fulfillmentType: req.fulfillmentType,
      items: req.items,
      customerCouponId: req.customerCouponId,
    });

    // 防刷库存风控校验（黑名单、单品限购、总件数上限、未确认单上限、冷却与频次、高频取消）
    await this.riskService.assertOrderAllowed({
      customerId: customer.id,
      contactPhone: req.contactPhone.trim(),
      clientIp,
      items: preview.items.map((i) => ({
        skuId: i.skuId,
        productName: i.productName,
        specName: i.specName,
        quantity: i.quantity,
      })),
    });

    const fromCart = !req.items || req.items.length === 0;
    const orderNo = generateOrderNo();
    const pickupCode = req.fulfillmentType === 'PICKUP' ? generatePickupCode() : null;
    const now = nowIso();

    // 模拟支付接口（预留真实支付对接位置）
    const mockPayment = await paymentProvider.createMockPayment({
      orderNo,
      amountCents: preview.payableCents,
    });

    let createdOrder;
    try {
      createdOrder = await this.orderRepo.createOrderAtomically({
        orderNo,
        customerId: customer.id,
        fulfillmentType: req.fulfillmentType,
        isNextDay: preview.isNextDay,
        scheduledDate: preview.scheduledDate,
        itemsTotalCents: preview.itemsTotalCents,
        deliveryFeeCents: preview.deliveryFeeCents,
        discountCents: preview.discountCents,
        payableCents: preview.payableCents,
        customerCouponId: preview.selectedCustomerCouponId,
        earnedPoints: preview.estimatedEarnedPoints,
        pickupCode,
        contactName: req.contactName.trim(),
        contactPhone: req.contactPhone.trim(),
        clientIp,
        deliveryAddress: req.fulfillmentType === 'DELIVERY' ? req.deliveryAddress!.trim() : null,
        buyerRemark: req.buyerRemark?.trim() || null,
        mockPaymentRef: mockPayment.paymentRef,
        paidAt: mockPayment.paidAt,
        now,
        clearCartSkuIds: fromCart ? preview.items.map((i) => i.skuId) : [],
        items: preview.items,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('CHECK constraint failed') || msg.includes('stock')) {
        throw new AppError(409, 'OUT_OF_STOCK', '商品刚刚被抢光啦，库存不足，请重新确认购物车');
      }
      throw err;
    }

    // 静默将手机号和称呼关联到免注册访客文件，方便日后跨设备找回订单与积分
    await this.customerRepo.updateContactInfo(
      customer.id,
      req.contactPhone.trim(),
      req.contactName.trim(),
      now,
    );

    // 模拟发送下单通知短信
    const smsText =
      req.fulfillmentType === 'PICKUP'
        ? `您的订单 ${orderNo} 下单成功，自提码：${pickupCode}${preview.isNextDay ? '（次日处理）' : ''}`
        : `您的社区配送订单 ${orderNo} 已受理${preview.isNextDay ? '（次日处理）' : ''}`;
    await smsProvider.sendOrderNotification(req.contactPhone.trim(), smsText);

    return this.getCustomerOrderDetail(customer.id, createdOrder.id);
  }

  async listCustomerOrders(
    customerId: number,
    status: string | undefined,
    page: number,
    pageSize: number,
  ): Promise<{ items: OrderListItemDto[]; total: number; page: number; pageSize: number }> {
    const safePage = Math.max(1, page);
    const safeSize = Math.min(50, Math.max(1, pageSize));
    const { orders, items, total } = await this.orderRepo.listCustomerOrders(
      customerId,
      status,
      safeSize,
      (safePage - 1) * safeSize,
    );

    const itemsByOrder = new Map<number, typeof items>();
    for (const item of items) {
      const list = itemsByOrder.get(item.order_id) ?? [];
      list.push(item);
      itemsByOrder.set(item.order_id, list);
    }

    return {
      items: orders.map((o) => {
        const orderItems = itemsByOrder.get(o.id) ?? [];
        return {
          id: o.id,
          orderNo: o.order_no,
          fulfillmentType: o.fulfillment_type,
          status: o.status,
          isNextDay: o.is_next_day === 1,
          scheduledDate: o.scheduled_date,
          itemsTotalCents: o.items_total_cents,
          deliveryFeeCents: o.delivery_fee_cents,
          discountCents: o.discount_cents,
          payableCents: o.payable_cents,
          pickupCode: o.pickup_code,
          contactName: o.contact_name,
          contactPhone: o.contact_phone,
          createdAt: o.created_at,
          itemCount: orderItems.reduce((sum, i) => sum + i.quantity, 0),
          itemsPreview: orderItems.slice(0, 3).map((i) => ({
            id: i.id,
            productId: i.product_id,
            skuId: i.sku_id,
            productName: i.product_name,
            specName: i.spec_name,
            coverImage: i.cover_image,
            unitPriceCents: i.unit_price_cents,
            quantity: i.quantity,
            subtotalCents: i.subtotal_cents,
          })),
        };
      }),
      total,
      page: safePage,
      pageSize: safeSize,
    };
  }

  async getCustomerOrderDetail(customerId: number, orderId: number): Promise<OrderDetailDto> {
    const detail = await this.orderRepo.findOrderWithDetails(orderId);
    if (!detail || detail.order.customer_id !== customerId) {
      throw new AppError(404, 'NOT_FOUND', '订单不存在');
    }

    const { order, items, delivery, refunds, logs } = detail;
    return {
      id: order.id,
      orderNo: order.order_no,
      fulfillmentType: order.fulfillment_type,
      status: order.status,
      previousStatus: order.previous_status,
      isNextDay: order.is_next_day === 1,
      scheduledDate: order.scheduled_date,
      itemsTotalCents: order.items_total_cents,
      deliveryFeeCents: order.delivery_fee_cents,
      discountCents: order.discount_cents,
      payableCents: order.payable_cents,
      earnedPoints: order.earned_points,
      pickupCode: order.pickup_code,
      pickupVerifiedAt: order.pickup_verified_at,
      contactName: order.contact_name,
      contactPhone: order.contact_phone,
      deliveryAddress: order.delivery_address,
      buyerRemark: order.buyer_remark,
      sellerRemark: order.seller_remark,
      paymentStatus: order.payment_status,
      mockPaymentRef: order.mock_payment_ref,
      paidAt: order.paid_at,
      confirmedAt: order.confirmed_at,
      completedAt: order.completed_at,
      cancelledAt: order.cancelled_at,
      createdAt: order.created_at,
      items: items.map((i) => ({
        id: i.id,
        productId: i.product_id,
        skuId: i.sku_id,
        productName: i.product_name,
        specName: i.spec_name,
        coverImage: i.cover_image,
        unitPriceCents: i.unit_price_cents,
        quantity: i.quantity,
        subtotalCents: i.subtotal_cents,
      })),
      delivery: delivery
        ? {
            id: delivery.id,
            courierName: delivery.courier_name,
            courierPhone: delivery.courier_phone,
            status: delivery.status,
            assignedAt: delivery.assigned_at,
            dispatchedAt: delivery.dispatched_at,
            deliveredAt: delivery.delivered_at,
            signRemark: delivery.sign_remark,
          }
        : null,
      refunds: refunds.map((r) => ({
        id: r.id,
        refundNo: r.refund_no,
        amountCents: r.amount_cents,
        reason: r.reason,
        status: r.status,
        stockRestored: r.stock_restored === 1,
        handleRemark: r.handle_remark,
        requestedAt: r.requested_at,
        handledAt: r.handled_at,
      })),
      logs: logs.map((l) => ({
        id: l.id,
        operatorRole: l.operator_role,
        operatorName: l.operator_name,
        action: l.action,
        fromStatus: l.from_status,
        toStatus: l.to_status,
        remark: l.remark,
        createdAt: l.created_at,
      })),
    };
  }

  async cancelOrderByCustomer(customer: CustomerRow, orderId: number, reason?: string): Promise<OrderDetailDto> {
    const detail = await this.orderRepo.findOrderWithDetails(orderId);
    if (!detail || detail.order.customer_id !== customer.id) {
      throw new AppError(404, 'NOT_FOUND', '订单不存在');
    }
    if (detail.order.status !== 'PENDING_CONFIRM') {
      throw new AppError(409, 'INVALID_ORDER_STATE', '订单已确认备货，如需取消请申请退款');
    }

    const now = nowIso();
    await paymentProvider.createMockRefund({
      orderNo: detail.order.order_no,
      refundNo: `CANCEL-${detail.order.order_no}`,
      amountCents: detail.order.payable_cents,
    });
    await this.orderRepo.cancelOrderAtomically(
      detail.order,
      detail.items,
      detail.order.contact_name,
      reason?.trim() || '买家主动取消订单',
      now,
    );
    return this.getCustomerOrderDetail(customer.id, orderId);
  }

  async requestRefundByCustomer(
    customer: CustomerRow,
    orderId: number,
    reason: string,
  ): Promise<OrderDetailDto> {
    const detail = await this.orderRepo.findOrderWithDetails(orderId);
    if (!detail || detail.order.customer_id !== customer.id) {
      throw new AppError(404, 'NOT_FOUND', '订单不存在');
    }
    const allowed = new Set(['PREPARING', 'DELIVERING', 'READY_FOR_PICKUP', 'COMPLETED']);
    if (!allowed.has(detail.order.status)) {
      throw new AppError(409, 'INVALID_ORDER_STATE', '当前订单状态不可申请退款');
    }

    await this.orderRepo.requestRefundAtomically(
      detail.order,
      generateRefundNo(),
      reason.trim(),
      detail.order.contact_name,
      nowIso(),
    );
    return this.getCustomerOrderDetail(customer.id, orderId);
  }

  async confirmReceiptByCustomer(customer: CustomerRow, orderId: number): Promise<OrderDetailDto> {
    const detail = await this.orderRepo.findOrderWithDetails(orderId);
    if (!detail || detail.order.customer_id !== customer.id) {
      throw new AppError(404, 'NOT_FOUND', '订单不存在');
    }
    if (detail.order.status !== 'DELIVERING' && detail.order.status !== 'READY_FOR_PICKUP') {
      throw new AppError(409, 'INVALID_ORDER_STATE', '仅配送中或待自提订单可确认收货');
    }

    await this.orderRepo.confirmReceiptAtomically(
      detail.order,
      detail.order.contact_name,
      nowIso(),
    );
    return this.getCustomerOrderDetail(customer.id, orderId);
  }
}
