# 金铲铲杂货铺 · 社区生鲜电商系统

面向当地社区的单店生鲜（蔬菜、水果、日常食品）线上电商与商家管理后台，支持「到店自提（6 位自提码核销）」与「本地配送（配送员指派与签收）」，全站采用美金（`$`）计价。

## 一、技术架构

- **前端**：Vue 3 + TypeScript + Vant 4 + Pinia + Vue Router（Apple Design HIG & Liquid Glass 视觉风格）
- **后端**：Hono on Cloudflare Pages Functions（`routes/` 路由校验 → `services/` 业务逻辑与状态机 → `repositories/` 数据访问 → `providers/` 第三方模拟预留层）
- **数据库**：Cloudflare D1（SQLite，含图片上传表与防超卖约束）

## 二、安全与账号说明

- 商家后台登录入口：`/admin/login`（支持 `OWNER` 老板与 `STAFF` 店员两种角色权限隔离）。
- 生产环境管理员密码请通过数据库或老板后台「账号与权限」页面修改，请勿将真实密码提交到代码仓库。
- 买家端免注册即可下单、领券、累计积分，支持通过手机号找回历史订单。

## 三、本地开发与测试

```bash
npm install
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run db:seed:local
npm run build:web
npm run dev:api
```
