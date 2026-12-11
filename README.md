# 鄰里鮮生 · 當地社區生鮮電商系統

一套面向當地社區的單店生鮮（蔬菜、水果、日常食品）線上電商與賣家管理後台，手機端瀏覽優先適配，支援「到店自提（6 位自提碼核銷）」與「本地配送（配送員指派與簽收）」。

## 一、技術架構（方案 B：GitHub + Cloudflare 免費一站式）

- **前端**：Vue 3 + TypeScript + Vant 4 + Pinia + Vue Router（買家端 + 賣家後台整合於單一 SPA，由 Cloudflare Workers Static Assets 託管）
- **後端**：Hono on Cloudflare Workers（嚴格分層：`routes/` 路由校驗 → `services/` 業務與狀態機 → `repositories/` 數據訪問 → `providers/` 第三方模擬層）
- **數據庫**：Cloudflare D1（免費 SQLite 數據庫，完整 19 張表 + 主外鍵 + `CHECK(stock >= 0)` 原子防超賣約束）
- **第三方對接預留**：支付（`payment.provider.ts`）、短信（`sms.provider.ts`）、地圖（`map.provider.ts`）均採用 Provider 介面抽離，預設 Mock 實現。

## 二、演示賬號與核心業務規則

### 賣家後台登入入口：`/admin/login`
| 角色 | 用戶名 | 密碼 | 權限範圍 |
| :--- | :--- | :--- | :--- |
| **老闆 (`OWNER`)** | `owner` | `owner123` | 全部權限（數據看板/營業額、退款審批、商品與庫存、訂單與配送、優惠券/運費/Banner/公告、員工賬號） |
| **店員 (`STAFF`)** | `staff` | `staff123` | 日常營運權限（商品上下架/調庫存、接單備貨、配送管理與自提碼核銷；不可審批退款、查看營業額或管理營銷/員工） |

### 買家免注冊體驗：`/`
- 首次瀏覽靜默建立訪客檔案（免注冊加購、領券、下單、累積積分）。
- 支援在「我的」頁面透過「手機號 + 模擬驗證碼 `123456`」跨設備找回訂單與積分。
- **核心規則**：
  - 庫存於下單時在單一 D1 批次事務內原子扣減（配合 `CHECK (stock >= 0)` 嚴禁超賣）；取消訂單或退款審核通過後自動回補庫存並寫入 `inventory_logs`。
  - 營業時間預設 `08:00–20:00`（可於後台即時調整）；非營業時間下單自動標記為「次日處理」。
  - 每次訂單狀態變更、備註修改、配送指派、自提核銷與退款處理均保留完整 `order_logs` 審計記錄。

---

## 三、本地啟動與測試

```bash
# 1. 安裝依賴
npm install

# 2. 複製本地環境變量範本（JWT_SECRET）
cp .dev.vars.example .dev.vars

# 3. 執行本地 D1 遷移並導入演示種子數據
npm run db:migrate:local
npm run db:seed:local

# 4. 構建前端（產出 apps/web/dist）
npm run build:web

# 5. 啟動本地 Cloudflare Worker（同時服務前端頁面與 /api/v1 接口）
npm run dev:api
# 瀏覽器開啟：http://127.0.0.1:8787
# 賣家後台：http://127.0.0.1:8787/admin/login
```

### 執行全棧自動化測試
```bash
npm test
```

---

## 四、部署到 GitHub + Cloudflare（永久免費額度）

### 步驟 1：建立遠端 Cloudflare D1 數據庫
```bash
npx wrangler login
npx wrangler d1 create fresh_mart_db
```
將終端輸出的 `database_id` 填入 `wrangler.jsonc` 中的 `d1_databases[0].database_id`。

### 步驟 2：初始化遠端數據表、演示數據與生產密鑰
```bash
npm run db:migrate:remote
npm run db:seed:remote
npx wrangler secret put JWT_SECRET
# 建議輸入 32 位以上隨機字串
```

### 步驟 3：推送至 GitHub 並開啟自動部署（二選一）
- **方式 A（Cloudflare 控制台直連 GitHub）**：
  1. 將本倉庫推送至您的 GitHub 倉庫。
  2. 登入 Cloudflare Dashboard → **Workers & Pages** → **Create** → **Import a repository**，選擇該 GitHub 倉庫。
  3. 建置命令填寫：`npm run build:web`，部署命令填寫：`npx wrangler deploy`。
- **方式 B（使用內建 GitHub Actions）**：
  1. 本專案已內建 `.github/workflows/deploy-cloudflare.yml`。
  2. 在 GitHub 倉庫 **Settings → Secrets and variables → Actions** 新增 `CLOUDFLARE_API_TOKEN` 與 `CLOUDFLARE_ACCOUNT_ID`。
  3. 每次 `git push` 到 `main` 分支即自動構建、執行 D1 遷移並部署上線！
