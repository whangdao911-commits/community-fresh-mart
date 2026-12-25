-- 0008_air_shipments.sql
-- 空运物流信息表（后台录入与前台按手机号查询）
CREATE TABLE IF NOT EXISTS air_shipments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tracking_no TEXT NOT NULL,
  phone TEXT NOT NULL,
  phone_normalized TEXT NOT NULL,
  warehouse_in_at TEXT NOT NULL,
  weight_kg TEXT NOT NULL,
  freight_cents INTEGER NOT NULL DEFAULT 0 CHECK (freight_cents >= 0),
  arrival_at TEXT,
  status TEXT NOT NULL DEFAULT 'IN_WAREHOUSE' CHECK (status IN ('IN_WAREHOUSE', 'IN_TRANSIT', 'ARRIVED', 'DELIVERED')),
  remark TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_air_shipments_phone ON air_shipments(phone_normalized, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_air_shipments_tracking ON air_shipments(tracking_no);
