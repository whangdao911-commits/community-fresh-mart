export type AdminRole = 'OWNER' | 'STAFF';
export type FulfillmentType = 'PICKUP' | 'DELIVERY';

export type OrderStatus =
  | 'PENDING_CONFIRM'
  | 'PREPARING'
  | 'DELIVERING'
  | 'READY_FOR_PICKUP'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REFUND_REQUESTED'
  | 'REFUNDED';

export type DeliveryStatus = 'UNASSIGNED' | 'DELIVERING' | 'DELIVERED';
export type RefundStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type CouponType = 'FULL_REDUCTION' | 'DIRECT' | 'DISCOUNT';
export type CustomerCouponStatus = 'UNUSED' | 'USED' | 'EXPIRED';
export type StockBadge = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
export type ProductStatus = 'ON_SALE' | 'OFF_SALE';
export type BannerLinkType = 'NONE' | 'PRODUCT' | 'CATEGORY' | 'COUPON' | 'WHATSAPP' | 'TELEGRAM' | 'URL';

export type ApiErrorCode =
  | 'OK'
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN_ROLE'
  | 'NOT_FOUND'
  | 'OUT_OF_STOCK'
  | 'INVALID_ORDER_STATE'
  | 'COUPON_UNAVAILABLE'
  | 'INVALID_PICKUP_CODE'
  | 'RISK_BLOCKED'
  | 'CONFLICT'
  | 'INTERNAL_ERROR';

export interface ApiResponse<T> {
  code: ApiErrorCode;
  message: string;
  data: T;
  meta?: {
    page: number;
    pageSize: number;
    total: number;
  };
}

export interface StoreSettingsDto {
  storeName: string;
  storeAddress: string;
  storePhone: string;
  storeWhatsapp: string | null;
  openTime: string;
  closeTime: string;
  baseDeliveryFeeCents: number;
  freeDeliveryEnabled: boolean;
  freeDeliveryThresholdCents: number;
  deliveryScopeDesc: string | null;
  pointsPerYuan: number;
  isWithinBusinessHours: boolean;
  currentLocalTime: string;
}

export interface BannerDto {
  id: number;
  title: string;
  imageUrl: string;
  linkType: BannerLinkType;
  linkTargetId: number | null;
  linkUrl: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface AnnouncementDto {
  id: number;
  content: string;
  sortOrder: number;
  isActive: boolean;
}

export interface CategoryDto {
  id: number;
  name: string;
  iconUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  showOnHome: boolean;
  productCount?: number;
}

export interface ProductSkuDto {
  id: number;
  productId: number;
  skuCode: string | null;
  specName: string;
  priceCents: number;
  originalPriceCents: number | null;
  costPriceCents?: number | null;
  stock: number;
  lowStockThreshold: number;
  stockBadge: StockBadge;
  isActive: boolean;
}

export interface ProductListItemDto {
  id: number;
  categoryId: number;
  categoryName: string;
  name: string;
  subtitle: string | null;
  coverImage: string;
  status: ProductStatus;
  salesCount: number;
  minPriceCents: number;
  minOriginalPriceCents: number | null;
  totalStock: number;
  defaultSkuId: number | null;
  defaultSpecName: string | null;
  stockBadge: StockBadge;
  skus?: ProductSkuDto[];
}

export interface ProductDetailDto {
  id: number;
  categoryId: number;
  categoryName: string;
  name: string;
  subtitle: string | null;
  coverImage: string;
  galleryImages: string[];
  description: string | null;
  status: ProductStatus;
  salesCount: number;
  skus: ProductSkuDto[];
}

export interface GuestProfileDto {
  id: number;
  guestToken: string;
  phone: string | null;
  nickname: string | null;
  pointsBalance: number;
  unusedCouponCount: number;
  orderCounts: {
    pendingConfirm: number;
    preparing: number;
    inFulfillment: number;
    completed: number;
    refundOrCancelled: number;
  };
}

export interface CustomerAddressDto {
  id: number;
  contactName: string;
  contactPhone: string;
  communityName: string;
  detailAddress: string;
  isDefault: boolean;
}

export interface CartItemDto {
  id: number;
  skuId: number;
  productId: number;
  productName: string;
  specName: string;
  coverImage: string;
  priceCents: number;
  originalPriceCents: number | null;
  quantity: number;
  isSelected: boolean;
  availableStock: number;
  isAvailable: boolean;
  unavailableReason: string | null;
  subtotalCents: number;
}

export interface CartSummaryDto {
  items: CartItemDto[];
  selectedCount: number;
  selectedTotalCents: number;
  baseDeliveryFeeCents: number;
  freeDeliveryEnabled: boolean;
  freeDeliveryThresholdCents: number;
  freeDeliveryRemainingCents: number;
}

export interface CouponDto {
  id: number;
  name: string;
  type: CouponType;
  minOrderCents: number;
  discountCents: number | null;
  discountRate: number | null;
  maxDiscountCents: number | null;
  totalQuantity: number;
  claimedQuantity: number;
  perUserLimit: number;
  startAt: string;
  endAt: string;
  isActive: boolean;
  userClaimedCount?: number;
  canClaim?: boolean;
}

export interface CustomerCouponDto {
  id: number;
  couponId: number;
  name: string;
  type: CouponType;
  minOrderCents: number;
  discountCents: number | null;
  discountRate: number | null;
  maxDiscountCents: number | null;
  status: CustomerCouponStatus;
  claimedAt: string;
  expiresAt: string;
  usedAt: string | null;
}

export interface PointLogDto {
  id: number;
  changeType: 'ORDER_REWARD' | 'REFUND_DEDUCT' | 'SYSTEM_GIFT';
  delta: number;
  balanceAfter: number;
  orderId: number | null;
  remark: string | null;
  createdAt: string;
}

export interface CheckoutPreviewRequest {
  fulfillmentType: FulfillmentType;
  items?: Array<{ skuId: number; quantity: number }>;
  customerCouponId?: number | null;
}

export interface CheckoutPreviewResponse {
  items: Array<{
    skuId: number;
    productId: number;
    productName: string;
    specName: string;
    coverImage: string;
    unitPriceCents: number;
    quantity: number;
    subtotalCents: number;
    availableStock: number;
  }>;
  itemsTotalCents: number;
  deliveryFeeCents: number;
  freeDeliveryEnabled: boolean;
  freeDeliveryThresholdCents: number;
  freeDeliveryRemainingCents: number;
  discountCents: number;
  payableCents: number;
  estimatedEarnedPoints: number;
  isWithinBusinessHours: boolean;
  isNextDay: boolean;
  scheduledDate: string;
  storeAddress: string;
  storePhone: string;
  openTime: string;
  closeTime: string;
  selectedCustomerCouponId: number | null;
  availableCoupons: Array<{
    customerCouponId: number;
    couponName: string;
    type: CouponType;
    minOrderCents: number;
    discountCents: number;
    expiresAt: string;
    usable: boolean;
    unusableReason?: string;
  }>;
}

export interface CreateOrderRequest {
  fulfillmentType: FulfillmentType;
  items?: Array<{ skuId: number; quantity: number }>;
  customerCouponId?: number | null;
  contactName: string;
  contactPhone: string;
  deliveryAddress?: string;
  buyerRemark?: string;
}

export interface OrderItemDto {
  id: number;
  productId: number;
  skuId: number;
  productName: string;
  specName: string;
  coverImage: string;
  unitPriceCents: number;
  quantity: number;
  subtotalCents: number;
}

export interface OrderListItemDto {
  id: number;
  orderNo: string;
  fulfillmentType: FulfillmentType;
  status: OrderStatus;
  isNextDay: boolean;
  scheduledDate: string;
  itemsTotalCents: number;
  deliveryFeeCents: number;
  discountCents: number;
  payableCents: number;
  pickupCode: string | null;
  contactName: string;
  contactPhone: string;
  createdAt: string;
  itemCount: number;
  itemsPreview: OrderItemDto[];
}

export interface OrderDetailDto {
  id: number;
  orderNo: string;
  fulfillmentType: FulfillmentType;
  status: OrderStatus;
  previousStatus: OrderStatus | null;
  isNextDay: boolean;
  scheduledDate: string;
  itemsTotalCents: number;
  deliveryFeeCents: number;
  discountCents: number;
  payableCents: number;
  earnedPoints: number;
  pickupCode: string | null;
  pickupVerifiedAt: string | null;
  contactName: string;
  contactPhone: string;
  deliveryAddress: string | null;
  buyerRemark: string | null;
  sellerRemark: string | null;
  paymentStatus: 'UNPAID' | 'MOCK_PAID' | 'MOCK_REFUNDED';
  mockPaymentRef: string | null;
  paidAt: string | null;
  confirmedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  items: OrderItemDto[];
  delivery: {
    id: number;
    courierName: string | null;
    courierPhone: string | null;
    status: DeliveryStatus;
    assignedAt: string | null;
    dispatchedAt: string | null;
    deliveredAt: string | null;
    signRemark: string | null;
  } | null;
  refunds: Array<{
    id: number;
    refundNo: string;
    amountCents: number;
    reason: string;
    status: RefundStatus;
    stockRestored: boolean;
    handleRemark: string | null;
    requestedAt: string;
    handledAt: string | null;
  }>;
  logs: Array<{
    id: number;
    operatorRole: 'CUSTOMER' | 'OWNER' | 'STAFF' | 'SYSTEM';
    operatorName: string;
    action: string;
    fromStatus: OrderStatus | null;
    toStatus: OrderStatus;
    remark: string | null;
    createdAt: string;
  }>;
}

export interface HomePayloadDto {
  store: StoreSettingsDto;
  banners: BannerDto[];
  announcements: AnnouncementDto[];
  categories: CategoryDto[];
  featuredProducts: ProductListItemDto[];
}

// ====== 卖家后台 DTO ======
export interface AdminUserDto {
  id: number;
  username: string;
  displayName: string;
  phone: string | null;
  role: AdminRole;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AdminLoginResponse {
  token: string;
  user: AdminUserDto;
}

export interface AdminProductDto {
  id: number;
  categoryId: number;
  categoryName: string;
  name: string;
  subtitle: string | null;
  coverImage: string;
  galleryImages: string[];
  description: string | null;
  status: ProductStatus;
  salesCount: number;
  sortOrder: number;
  hasLowStock: boolean;
  totalStock: number;
  skus: ProductSkuDto[];
}

export interface LowStockSkuDto {
  skuId: number;
  productId: number;
  productName: string;
  coverImage: string;
  specName: string;
  skuCode: string | null;
  stock: number;
  lowStockThreshold: number;
  priceCents: number;
}

export interface InventoryLogDto {
  id: number;
  skuId: number;
  productName: string;
  specName: string;
  changeType: 'ORDER_DEDUCT' | 'ORDER_CANCEL' | 'REFUND_RESTORE' | 'MANUAL_ADJUST';
  delta: number;
  stockAfter: number;
  orderId: number | null;
  operatorName: string | null;
  remark: string | null;
  createdAt: string;
}

export interface AdminDeliveryItemDto {
  deliveryId: number;
  orderId: number;
  orderNo: string;
  orderStatus: OrderStatus;
  isNextDay: boolean;
  scheduledDate: string;
  contactName: string;
  contactPhone: string;
  deliveryAddress: string | null;
  payableCents: number;
  courierName: string | null;
  courierPhone: string | null;
  status: DeliveryStatus;
  assignedAt: string | null;
  dispatchedAt: string | null;
  deliveredAt: string | null;
  signRemark: string | null;
  createdAt: string;
}

export interface AdminRefundItemDto {
  id: number;
  refundNo: string;
  orderId: number;
  orderNo: string;
  contactName: string;
  contactPhone: string;
  amountCents: number;
  reason: string;
  status: RefundStatus;
  stockRestored: boolean;
  handledByName: string | null;
  handleRemark: string | null;
  requestedAt: string;
  handledAt: string | null;
}

export interface AdminCouponStatsDto extends CouponDto {
  usedQuantity: number;
}

export interface DashboardSummaryDto {
  todayDate: string;
  todayRevenueCents: number | null;
  todayOrderCount: number;
  todayAvgOrderCents: number | null;
  pendingConfirmCount: number;
  preparingCount: number;
  deliveringCount: number;
  readyForPickupCount: number;
  pendingRefundCount: number;
  lowStockSkuCount: number;
}

export interface TopProductItemDto {
  productId: number;
  productName: string;
  coverImage: string;
  totalQuantity: number;
  totalRevenueCents: number;
}

export interface CustomerOrderStatDto {
  customerId: number;
  nickname: string;
  phone: string | null;
  latestContactName: string | null;
  latestContactPhone: string | null;
  pointsBalance: number;
  totalOrders: number;
  validOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  refundedOrders: number;
  totalSpentCents: number | null;
  avgOrderCents: number | null;
  lastOrderAt: string | null;
}

export interface CustomerOrderStatsResponseDto {
  summary: {
    totalCustomers: number;
    todayVisitors: number;
    orderedCustomers: number;
    repeatCustomers: number;
    totalValidOrders: number;
    totalSpentCents: number | null;
  };
  items: CustomerOrderStatDto[];
}

export interface CategoryInventoryStatDto {
  categoryId: number;
  categoryName: string;
  productCount: number;
  skuCount: number;
  totalStock: number;
  totalValueCents: number | null;
  lowStockSkuCount: number;
  outOfStockSkuCount: number;
}

export interface InventoryStatsResponseDto {
  summary: {
    totalProducts: number;
    onSaleProducts: number;
    offSaleProducts: number;
    totalSkus: number;
    totalStock: number;
    totalValueCents: number | null;
    totalCostValueCents?: number | null;
    onSaleStock: number;
    onSaleValueCents: number | null;
    lowStockSkuCount: number;
    outOfStockSkuCount: number;
  };
  byCategory: CategoryInventoryStatDto[];
}

export interface RiskSettingsDto {
  enabled: boolean;
  maxQtyPerSkuPerOrder: number;
  maxTotalQtyPerOrder: number;
  maxPendingOrdersPerUser: number;
  orderCooldownSeconds: number;
  maxOrdersPerHour: number;
  maxOrdersPerDay: number;
  maxCancelsPerDay: number;
  updatedAt: string;
}

export interface RiskBlacklistItemDto {
  id: number;
  targetType: 'IP' | 'PHONE';
  targetValue: string;
  reason: string | null;
  createdBy: string | null;
  createdAt: string;
}

export interface RiskEventDto {
  id: number;
  ruleCode: string;
  clientIp: string | null;
  contactPhone: string | null;
  customerId: number | null;
  reason: string;
  detail: string | null;
  createdAt: string;
}

export interface RiskOverviewDto {
  settings: RiskSettingsDto;
  blacklist: RiskBlacklistItemDto[];
  recentEvents: RiskEventDto[];
  blockedLast24h: number;
}

export type AirShipmentStatus = 'IN_WAREHOUSE' | 'IN_TRANSIT' | 'ARRIVED' | 'DELIVERED';

export const AIR_SHIPMENT_STATUS_LABEL: Record<AirShipmentStatus, string> = {
  IN_WAREHOUSE: '已入仓',
  IN_TRANSIT: '空运中',
  ARRIVED: '已到货',
  DELIVERED: '已签收',
};

export interface AirShipmentDto {
  id: number;
  trackingNo: string;
  phone: string;
  warehouseInAt: string;
  weightKg: string;
  freightCents: number;
  arrivalAt: string | null;
  status: AirShipmentStatus;
  remark: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING_CONFIRM: '待确认',
  PREPARING: '备货中',
  DELIVERING: '配送中',
  READY_FOR_PICKUP: '待自提',
  COMPLETED: '已完成',
  CANCELLED: '已取消',
  REFUND_REQUESTED: '退款审核中',
  REFUNDED: '已退款',
};

export const FULFILLMENT_LABEL: Record<FulfillmentType, string> = {
  PICKUP: '到店自提',
  DELIVERY: '本地配送',
};

export function formatYuan(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function computeStockBadge(stock: number, threshold: number): StockBadge {
  if (stock <= 0) return 'OUT_OF_STOCK';
  if (stock <= threshold) return 'LOW_STOCK';
  return 'IN_STOCK';
}
