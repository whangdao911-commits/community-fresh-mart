-- 0002_uploaded_images.sql
-- 存儲賣家後台本地上傳的商品圖與首頁廣告圖（免費 D1 方案）
CREATE TABLE IF NOT EXISTS uploaded_images (
  id TEXT PRIMARY KEY,
  mime_type TEXT NOT NULL,
  data_base64 TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  uploaded_by INTEGER REFERENCES admin_users(id),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_uploaded_images_created ON uploaded_images(created_at DESC);
