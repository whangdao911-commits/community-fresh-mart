-- 0003_store_whatsapp.sql
-- 为门店配置表增加 WhatsApp 联系方式字段
ALTER TABLE store_settings ADD COLUMN store_whatsapp TEXT;
UPDATE store_settings SET store_whatsapp = '+13800138000' WHERE id = 1 AND store_whatsapp IS NULL;
