-- 0007_risk_daily_limit_15.sql
-- 将单用户 24 小时及单小时下单上限均调整为 15 单
UPDATE risk_settings
SET max_orders_per_day = 15,
    max_orders_per_hour = 15,
    updated_at = '2026-12-21T15:05:00.000Z'
WHERE id = 1;
