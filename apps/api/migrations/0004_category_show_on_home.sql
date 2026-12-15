-- 新增分类首页展示开关字段（默认开启，首页最多展示排序靠前的前 10 个）
ALTER TABLE categories ADD COLUMN show_on_home INTEGER NOT NULL DEFAULT 1;
