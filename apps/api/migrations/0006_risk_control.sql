-- 0006_risk_control.sql
-- 防刷库存风控：订单记录客户端 IP + 风控规则配置表 + 黑名单表 + 拦截日志表

ALTER TABLE orders ADD COLUMN client_ip TEXT;

CREATE INDEX IF NOT EXISTS idx_orders_client_ip_created ON orders(client_ip, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_contact_phone_created ON orders(contact_phone, created_at DESC);

CREATE TABLE IF NOT EXISTS risk_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  max_qty_per_sku_per_order INTEGER NOT NULL DEFAULT 5 CHECK (max_qty_per_sku_per_order >= 1),
  max_total_qty_per_order INTEGER NOT NULL DEFAULT 20 CHECK (max_total_qty_per_order >= 1),
  max_pending_orders_per_user INTEGER NOT NULL DEFAULT 2 CHECK (max_pending_orders_per_user >= 1),
  order_cooldown_seconds INTEGER NOT NULL DEFAULT 20 CHECK (order_cooldown_seconds >= 0),
  max_orders_per_hour INTEGER NOT NULL DEFAULT 5 CHECK (max_orders_per_hour >= 1),
  max_orders_per_day INTEGER NOT NULL DEFAULT 10 CHECK (max_orders_per_day >= 1),
  max_cancels_per_day INTEGER NOT NULL DEFAULT 3 CHECK (max_cancels_per_day >= 1),
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO risk_settings (
  id, enabled, max_qty_per_sku_per_order, max_total_qty_per_order,
  max_pending_orders_per_user, order_cooldown_seconds,
  max_orders_per_hour, max_orders_per_day, max_cancels_per_day, updated_at
) VALUES (1, 1, 5, 20, 2, 20, 5, 10, 3, '2026-12-16T00:00:00.000Z');

CREATE TABLE IF NOT EXISTS risk_blacklist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target_type TEXT NOT NULL CHECK (target_type IN ('IP', 'PHONE')),
  target_value TEXT NOT NULL,
  reason TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(target_type, target_value)
);

CREATE TABLE IF NOT EXISTS risk_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rule_code TEXT NOT NULL,
  client_ip TEXT,
  contact_phone TEXT,
  customer_id INTEGER,
  reason TEXT NOT NULL,
  detail TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_risk_events_created ON risk_events(created_at DESC);
