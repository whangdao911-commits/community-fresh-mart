-- 0001_init.sql
-- Community Fresh Mart - Cloudflare D1 (SQLite) Schema (19 tables)
PRAGMA foreign_keys = ON;

-- 1. 门店与运营配置表（单店固定 id = 1）
CREATE TABLE IF NOT EXISTS store_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  store_name TEXT NOT NULL,
  store_address TEXT NOT NULL,
  store_phone TEXT NOT NULL,
  open_time TEXT NOT NULL DEFAULT '08:00',
  close_time TEXT NOT NULL DEFAULT '20:00',
  base_delivery_fee_cents INTEGER NOT NULL DEFAULT 500 CHECK (base_delivery_fee_cents >= 0),
  free_delivery_enabled INTEGER NOT NULL DEFAULT 1 CHECK (free_delivery_enabled IN (0, 1)),
  free_delivery_threshold_cents INTEGER NOT NULL DEFAULT 3900 CHECK (free_delivery_threshold_cents >= 0),
  delivery_scope_desc TEXT,
  points_per_yuan INTEGER NOT NULL DEFAULT 1 CHECK (points_per_yuan >= 0),
  updated_at TEXT NOT NULL
);

-- 2. 卖家后台账号表
CREATE TABLE IF NOT EXISTS admin_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL CHECK (role IN ('OWNER', 'STAFF')),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  last_login_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 3. 买家免注册访客表
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guest_token TEXT NOT NULL UNIQUE,
  phone TEXT UNIQUE,
  nickname TEXT,
  points_balance INTEGER NOT NULL DEFAULT 0 CHECK (points_balance >= 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 4. 买家常用收货地址表
CREATE TABLE IF NOT EXISTS customer_addresses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  contact_name TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  community_name TEXT NOT NULL,
  detail_address TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 5. 商品分类表
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  icon_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 6. 商品主表 SPU
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  name TEXT NOT NULL,
  subtitle TEXT,
  cover_image TEXT NOT NULL,
  gallery_images TEXT NOT NULL DEFAULT '[]',
  description TEXT,
  status TEXT NOT NULL DEFAULT 'ON_SALE' CHECK (status IN ('ON_SALE', 'OFF_SALE')),
  sales_count INTEGER NOT NULL DEFAULT 0 CHECK (sales_count >= 0),
  sort_order INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 7. 商品规格表 SKU
CREATE TABLE IF NOT EXISTS product_skus (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sku_code TEXT UNIQUE,
  spec_name TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  original_price_cents INTEGER CHECK (original_price_cents IS NULL OR original_price_cents >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 10 CHECK (low_stock_threshold >= 0),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 8. 优惠券模板表
CREATE TABLE IF NOT EXISTS coupons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('FULL_REDUCTION', 'DIRECT', 'DISCOUNT')),
  min_order_cents INTEGER NOT NULL DEFAULT 0 CHECK (min_order_cents >= 0),
  discount_cents INTEGER CHECK (discount_cents IS NULL OR discount_cents >= 0),
  discount_rate INTEGER CHECK (discount_rate IS NULL OR (discount_rate > 0 AND discount_rate < 100)),
  max_discount_cents INTEGER CHECK (max_discount_cents IS NULL OR max_discount_cents >= 0),
  total_quantity INTEGER NOT NULL DEFAULT -1,
  claimed_quantity INTEGER NOT NULL DEFAULT 0 CHECK (claimed_quantity >= 0),
  per_user_limit INTEGER NOT NULL DEFAULT 1 CHECK (per_user_limit > 0),
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 9. 购物车明细表
CREATE TABLE IF NOT EXISTS cart_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  sku_id INTEGER NOT NULL REFERENCES product_skus(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  is_selected INTEGER NOT NULL DEFAULT 1 CHECK (is_selected IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(customer_id, sku_id)
);

-- 10. 订单主表
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_no TEXT NOT NULL UNIQUE,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  fulfillment_type TEXT NOT NULL CHECK (fulfillment_type IN ('PICKUP', 'DELIVERY')),
  status TEXT NOT NULL CHECK (status IN (
    'PENDING_CONFIRM',
    'PREPARING',
    'DELIVERING',
    'READY_FOR_PICKUP',
    'COMPLETED',
    'CANCELLED',
    'REFUND_REQUESTED',
    'REFUNDED'
  )),
  previous_status TEXT,
  is_next_day INTEGER NOT NULL DEFAULT 0 CHECK (is_next_day IN (0, 1)),
  scheduled_date TEXT NOT NULL,
  items_total_cents INTEGER NOT NULL CHECK (items_total_cents >= 0),
  delivery_fee_cents INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee_cents >= 0),
  discount_cents INTEGER NOT NULL DEFAULT 0 CHECK (discount_cents >= 0),
  payable_cents INTEGER NOT NULL CHECK (payable_cents >= 0),
  customer_coupon_id INTEGER,
  earned_points INTEGER NOT NULL DEFAULT 0 CHECK (earned_points >= 0),
  pickup_code TEXT,
  pickup_verified_at TEXT,
  contact_name TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  delivery_address TEXT,
  buyer_remark TEXT,
  seller_remark TEXT,
  payment_status TEXT NOT NULL DEFAULT 'MOCK_PAID' CHECK (payment_status IN ('UNPAID', 'MOCK_PAID', 'MOCK_REFUNDED')),
  mock_payment_ref TEXT,
  paid_at TEXT,
  confirmed_at TEXT,
  completed_at TEXT,
  cancelled_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 11. 买家优惠券领取表
CREATE TABLE IF NOT EXISTS customer_coupons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  coupon_id INTEGER NOT NULL REFERENCES coupons(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'UNUSED' CHECK (status IN ('UNUSED', 'USED', 'EXPIRED')),
  used_order_id INTEGER REFERENCES orders(id),
  claimed_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);

-- 12. 订单商品明细表
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id),
  sku_id INTEGER NOT NULL REFERENCES product_skus(id),
  product_name TEXT NOT NULL,
  spec_name TEXT NOT NULL,
  cover_image TEXT NOT NULL,
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  subtotal_cents INTEGER NOT NULL CHECK (subtotal_cents >= 0)
);

-- 13. 库存变动流水表
CREATE TABLE IF NOT EXISTS inventory_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sku_id INTEGER NOT NULL REFERENCES product_skus(id),
  change_type TEXT NOT NULL CHECK (change_type IN ('ORDER_DEDUCT', 'ORDER_CANCEL', 'REFUND_RESTORE', 'MANUAL_ADJUST')),
  delta INTEGER NOT NULL,
  stock_after INTEGER NOT NULL CHECK (stock_after >= 0),
  order_id INTEGER REFERENCES orders(id),
  operator_admin_id INTEGER REFERENCES admin_users(id),
  remark TEXT,
  created_at TEXT NOT NULL
);

-- 14. 积分变动流水表
CREATE TABLE IF NOT EXISTS point_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  change_type TEXT NOT NULL CHECK (change_type IN ('ORDER_REWARD', 'REFUND_DEDUCT', 'SYSTEM_GIFT')),
  delta INTEGER NOT NULL,
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  order_id INTEGER REFERENCES orders(id),
  remark TEXT,
  created_at TEXT NOT NULL
);

-- 15. 本地配送记录表
CREATE TABLE IF NOT EXISTS deliveries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  courier_name TEXT,
  courier_phone TEXT,
  status TEXT NOT NULL DEFAULT 'UNASSIGNED' CHECK (status IN ('UNASSIGNED', 'DELIVERING', 'DELIVERED')),
  assigned_at TEXT,
  dispatched_at TEXT,
  delivered_at TEXT,
  sign_remark TEXT,
  updated_at TEXT NOT NULL
);

-- 16. 退款记录表
CREATE TABLE IF NOT EXISTS refunds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  refund_no TEXT NOT NULL UNIQUE,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  stock_restored INTEGER NOT NULL DEFAULT 0 CHECK (stock_restored IN (0, 1)),
  handled_by INTEGER REFERENCES admin_users(id),
  handle_remark TEXT,
  requested_at TEXT NOT NULL,
  handled_at TEXT
);

-- 17. 订单操作审计日志表
CREATE TABLE IF NOT EXISTS order_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  operator_role TEXT NOT NULL CHECK (operator_role IN ('CUSTOMER', 'OWNER', 'STAFF', 'SYSTEM')),
  operator_id INTEGER,
  operator_name TEXT NOT NULL,
  action TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT NOT NULL,
  remark TEXT,
  created_at TEXT NOT NULL
);

-- 18. 首页轮播图表
CREATE TABLE IF NOT EXISTS banners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  image_url TEXT NOT NULL,
  link_type TEXT NOT NULL DEFAULT 'NONE' CHECK (link_type IN ('NONE', 'PRODUCT', 'CATEGORY', 'COUPON')),
  link_target_id INTEGER,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 19. 首页公告表
CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  content TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 关键查询索引
CREATE INDEX IF NOT EXISTS idx_products_category_status ON products(category_id, status, sort_order);
CREATE INDEX IF NOT EXISTS idx_product_skus_product_active ON product_skus(product_id, is_active);
CREATE INDEX IF NOT EXISTS idx_product_skus_stock ON product_skus(stock, low_stock_threshold);
CREATE INDEX IF NOT EXISTS idx_customer_addresses_customer ON customer_addresses(customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_coupons_customer_status ON customer_coupons(customer_id, status);
CREATE INDEX IF NOT EXISTS idx_orders_customer_created ON orders(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_next_day ON orders(is_next_day, scheduled_date);
CREATE INDEX IF NOT EXISTS idx_orders_pickup_code ON orders(pickup_code) WHERE pickup_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product ON order_items(product_id);
CREATE INDEX IF NOT EXISTS idx_refunds_status_requested ON refunds(status, requested_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_logs_order_created ON order_logs(order_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_inventory_logs_sku_created ON inventory_logs(sku_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_point_logs_customer_created ON point_logs(customer_id, created_at DESC);
