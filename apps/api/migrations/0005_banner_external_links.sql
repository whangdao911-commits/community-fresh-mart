-- 扩展首页轮播图 link_type，新增 WHATSAPP / TELEGRAM / URL 跳转类型及 link_url 字段
CREATE TABLE IF NOT EXISTS banners_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  image_url TEXT NOT NULL,
  link_type TEXT NOT NULL DEFAULT 'NONE' CHECK (link_type IN ('NONE', 'PRODUCT', 'CATEGORY', 'COUPON', 'WHATSAPP', 'TELEGRAM', 'URL')),
  link_target_id INTEGER,
  link_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

INSERT INTO banners_new (id, title, image_url, link_type, link_target_id, link_url, sort_order, is_active, created_at, updated_at)
SELECT id, title, image_url, link_type, link_target_id, NULL, sort_order, is_active, created_at, updated_at
FROM banners;

DROP TABLE banners;
ALTER TABLE banners_new RENAME TO banners;
