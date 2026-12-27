-- 为商品 SKU 增加进货价（单位：美分，选填，仅卖家后台可见）
ALTER TABLE product_skus ADD COLUMN cost_price_cents INTEGER CHECK (cost_price_cents IS NULL OR cost_price_cents >= 0);
