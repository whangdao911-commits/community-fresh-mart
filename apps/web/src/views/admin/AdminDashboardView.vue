<template>
  <AdminLayout>
    <div class="dash-wrap">
      <!-- 頁面頂部帳本標題列 -->
      <header class="dash-header">
        <div>
          <h1 class="brand-serif">今日營業帳本</h1>
          <p class="dash-date tabular-num">統計日期：{{ summary?.todayDate || '-' }}（依門店本地時間）</p>
        </div>
        <van-button size="small" plain type="primary" @click="loadAll">刷新數據</van-button>
      </header>

      <!-- 核心指標列：主指標琺瑯金邊突出，其餘安靜對齊 -->
      <section class="kpi-grid">
        <div class="kpi-card revenue-hero">
          <div class="kpi-label">今日營業額</div>
          <div class="kpi-value tabular-num">
            <template v-if="adminStore.isOwner && summary?.todayRevenueCents !== null">
              ${{ formatYuan(summary?.todayRevenueCents ?? 0) }}
            </template>
            <template v-else>僅老闆可見</template>
          </div>
          <div class="kpi-foot">扣除已取消與已退款訂單</div>
        </div>

        <div class="fresh-card kpi-card">
          <div class="kpi-label">今日有效訂單</div>
          <div class="kpi-value tabular-num">{{ summary?.todayOrderCount ?? 0 }}</div>
          <div class="kpi-foot">筆有效交易</div>
        </div>

        <div class="fresh-card kpi-card">
          <div class="kpi-label">今日客單價</div>
          <div class="kpi-value tabular-num">
            <template v-if="adminStore.isOwner && summary?.todayAvgOrderCents !== null">
              ${{ formatYuan(summary?.todayAvgOrderCents ?? 0) }}
            </template>
            <template v-else>僅老闆可見</template>
          </div>
          <div class="kpi-foot">營業額 ÷ 有效訂單數</div>
        </div>

        <button
          type="button"
          class="fresh-card kpi-card alert-card"
          :class="{ active: (summary?.lowStockSkuCount ?? 0) > 0 }"
          @click="router.push({ path: '/admin/products', query: { lowStock: '1' } })"
        >
          <div class="kpi-label">低庫存預警規格</div>
          <div class="kpi-value tabular-num">{{ summary?.lowStockSkuCount ?? 0 }}</div>
          <div class="kpi-foot">點擊前往補貨與調整</div>
        </button>
      </section>

      <!-- 門市實時營運待辦列 -->
      <section class="fresh-card panel">
        <div class="panel-head">
          <h2>門市待辦佇列</h2>
        </div>
        <div class="queue-strip">
          <button
            type="button"
            class="queue-cell"
            @click="router.push({ path: '/admin/orders', query: { status: 'PENDING_CONFIRM' } })"
          >
            <span class="queue-num tabular-num">{{ summary?.pendingConfirmCount ?? 0 }}</span>
            <span class="queue-label">待確認接單</span>
          </button>
          <button
            type="button"
            class="queue-cell"
            @click="router.push({ path: '/admin/orders', query: { status: 'PREPARING' } })"
          >
            <span class="queue-num tabular-num">{{ summary?.preparingCount ?? 0 }}</span>
            <span class="queue-label">備貨中</span>
          </button>
          <button type="button" class="queue-cell" @click="router.push('/admin/deliveries')">
            <span class="queue-num tabular-num">{{ summary?.deliveringCount ?? 0 }}</span>
            <span class="queue-label">本地配送中</span>
          </button>
          <button
            type="button"
            class="queue-cell"
            @click="router.push({ path: '/admin/deliveries', query: { tab: 'pickup' } })"
          >
            <span class="queue-num tabular-num">{{ summary?.readyForPickupCount ?? 0 }}</span>
            <span class="queue-label">待自提核銷</span>
          </button>
          <div class="queue-cell danger-cell">
            <span class="queue-num tabular-num">{{ summary?.pendingRefundCount ?? 0 }}</span>
            <span class="queue-label">待審核退款</span>
          </div>
        </div>
      </section>

      <!-- 雙欄桌面佈局：熱銷 Top 10 與退款記錄 -->
      <div v-if="adminStore.isOwner" class="split-grid">
        <section class="fresh-card panel">
          <div class="panel-head">
            <h2>熱銷商品 Top 10</h2>
            <div class="range-group">
              <button
                v-for="r in ranges"
                :key="r.val"
                type="button"
                class="range-btn"
                :class="{ active: topRange === r.val }"
                @click="changeRange(r.val)"
              >
                {{ r.label }}
              </button>
            </div>
          </div>
          <van-empty v-if="topProducts.length === 0" description="尚未產生有效銷售記錄" />
          <div v-else class="top-list">
            <div v-for="(item, idx) in topProducts" :key="item.productId" class="top-row">
              <span class="rank-num tabular-num" :class="{ top3: idx < 3 }">{{ idx + 1 }}</span>
              <img :src="item.coverImage" :alt="item.productName" class="top-thumb" />
              <div class="top-info">
                <div class="top-name">{{ item.productName }}</div>
                <div class="top-sub tabular-num">銷量 {{ item.totalQuantity }} 份</div>
              </div>
              <div class="price-text">${{ formatYuan(item.totalRevenueCents) }}</div>
            </div>
          </div>
        </section>

        <section class="fresh-card panel">
          <div class="panel-head">
            <h2>退款記錄與審批</h2>
            <span class="head-note">退款通過自動回補庫存</span>
          </div>
          <van-empty v-if="refunds.length === 0" description="目前沒有退款記錄" />
          <div v-else class="refund-list">
            <div v-for="rf in refunds" :key="rf.id" class="rf-row">
              <div class="rf-main">
                <div class="rf-top">
                  <strong class="tabular-num">{{ rf.refundNo }}</strong>
                  <van-tag :type="rf.status === 'APPROVED' ? 'success' : rf.status === 'REJECTED' ? 'danger' : 'warning'">
                    {{ rf.status === 'APPROVED' ? '已退款' : rf.status === 'REJECTED' ? '已駁回' : '待審核' }}
                  </van-tag>
                  <span v-if="rf.stockRestored" class="stock-pill in">庫存已回補</span>
                </div>
                <div class="rf-meta tabular-num">
                  訂單 {{ rf.orderNo }}（{{ rf.contactName }} {{ rf.contactPhone }}）退款 ${{ formatYuan(rf.amountCents) }}
                </div>
                <div class="rf-reason">原因：{{ rf.reason }}</div>
                <div v-if="rf.handleRemark" class="rf-meta">
                  處理說明：{{ rf.handleRemark }}（{{ rf.handledByName }}）
                </div>
              </div>
              <div v-if="rf.status === 'PENDING'" class="rf-ops">
                <van-button size="mini" type="primary" @click="approveRefund(rf.id)">同意退款</van-button>
                <van-button size="mini" plain type="danger" @click="rejectRefund(rf.id)">駁回</van-button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  </AdminLayout>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { showConfirmDialog, showFailToast, showSuccessToast } from 'vant';
import {
  formatYuan,
  type AdminRefundItemDto,
  type DashboardSummaryDto,
  type TopProductItemDto,
} from '@fresh/shared';
import AdminLayout from '../../components/AdminLayout.vue';
import { adminRequest, useAdminStore } from '../../stores/admin';

const router = useRouter();
const adminStore = useAdminStore();

const summary = ref<DashboardSummaryDto | null>(null);
const topRange = ref<'today' | '7d' | 'all'>('all');
const topProducts = ref<TopProductItemDto[]>([]);
const refunds = ref<AdminRefundItemDto[]>([]);

const ranges: Array<{ label: string; val: 'today' | '7d' | 'all' }> = [
  { label: '今日', val: 'today' },
  { label: '近7日', val: '7d' },
  { label: '累計', val: 'all' },
];

async function loadTop() {
  if (!adminStore.isOwner) return;
  const { data } = await adminRequest<TopProductItemDto[]>('/api/v1/admin/dashboard/top-products', {
    query: { range: topRange.value },
  });
  topProducts.value = data;
}

async function loadAll() {
  try {
    const { data } = await adminRequest<DashboardSummaryDto>('/api/v1/admin/dashboard/summary');
    summary.value = data;
    if (adminStore.isOwner) {
      await Promise.all([
        loadTop(),
        adminRequest<AdminRefundItemDto[]>('/api/v1/admin/refunds', { query: { pageSize: 20 } }).then(
          (res) => {
            refunds.value = res.data;
          },
        ),
      ]);
    }
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '數據看板載入失敗');
  }
}

async function changeRange(val: 'today' | '7d' | 'all') {
  topRange.value = val;
  await loadTop();
}

async function approveRefund(refundId: number) {
  try {
    await showConfirmDialog({
      title: '確認同意退款',
      message: '同意退款後將模擬退還實付金額、自動恢復訂單對應 SKU 庫存並扣回贈送積分，確定執行嗎？',
    });
    await adminRequest(`/api/v1/admin/refunds/${refundId}/approve`, { method: 'POST', body: {} });
    showSuccessToast('已同意退款，庫存已自動恢復');
    await loadAll();
  } catch (err) {
    if (err instanceof Error) showFailToast(err.message);
  }
}

async function rejectRefund(refundId: number) {
  const remark = window.prompt('請輸入駁回退款原因：', '商品已送達且無品質問題');
  if (!remark) return;
  try {
    await adminRequest(`/api/v1/admin/refunds/${refundId}/reject`, {
      method: 'POST',
      body: { handleRemark: remark },
    });
    showSuccessToast('已駁回退款申請並恢復訂單狀態');
    await loadAll();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '操作失敗');
  }
}

onMounted(loadAll);
</script>

<style scoped>
.dash-wrap {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.dash-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--jcc-line);
}

.dash-header h1 {
  margin: 0;
  font-size: 22px;
  color: var(--jcc-ink);
}

.dash-date {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--jcc-muted);
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
}

.kpi-card {
  padding: 16px;
  text-align: left;
  border-radius: 12px;
}

.revenue-hero {
  background: var(--jcc-green);
  color: #ffffff;
  border: 1px solid var(--jcc-green-deep);
  border-top: 3px solid var(--jcc-gold-bright);
}

.revenue-hero .kpi-label {
  color: #cde0d5;
}

.revenue-hero .kpi-value {
  color: #f8dfa0;
}

.revenue-hero .kpi-foot {
  color: #b7d2c2;
}

.alert-card {
  cursor: pointer;
}

.alert-card.active {
  background: var(--jcc-gold-soft);
  border-color: var(--jcc-gold-line);
}

.alert-card.active .kpi-value {
  color: #9a6712;
}

.kpi-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--jcc-muted);
}

.kpi-value {
  font-size: 26px;
  font-weight: 800;
  margin-top: 6px;
  color: var(--jcc-ink);
}

.kpi-foot {
  font-size: 11px;
  color: var(--jcc-subtle);
  margin-top: 6px;
}

.panel {
  padding: 16px;
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 14px;
}

.panel-head h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--jcc-ink);
}

.head-note {
  font-size: 11px;
  color: var(--jcc-muted);
}

.queue-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  border: 1px solid var(--jcc-line);
  border-radius: 10px;
  overflow: hidden;
  background: var(--jcc-canvas);
  gap: 1px;
}

.queue-cell {
  border: none;
  background: #ffffff;
  padding: 14px 10px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}

.queue-cell:hover {
  background: #faf9f4;
}

.queue-num {
  font-size: 22px;
  font-weight: 800;
  color: var(--jcc-green);
}

.queue-label {
  font-size: 12px;
  color: var(--jcc-muted);
}

.danger-cell {
  cursor: default;
}

.danger-cell .queue-num {
  color: var(--jcc-price);
}

.split-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 14px;
}

.range-group {
  display: inline-flex;
  border: 1px solid var(--jcc-line);
  border-radius: 6px;
  overflow: hidden;
}

.range-btn {
  border: none;
  background: #ffffff;
  color: var(--jcc-muted);
  font-size: 12px;
  font-weight: 600;
  padding: 4px 10px;
  cursor: pointer;
}

.range-btn.active {
  background: var(--jcc-green);
  color: #ffffff;
}

.top-list {
  display: flex;
  flex-direction: column;
}

.top-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 0;
  border-top: 1px solid #f0eee6;
}

.top-row:first-child {
  border-top: none;
}

.rank-num {
  width: 24px;
  height: 24px;
  border-radius: 5px;
  background: #f0eee6;
  color: var(--jcc-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 800;
}

.rank-num.top3 {
  background: var(--jcc-gold);
  color: #ffffff;
}

.top-thumb {
  width: 42px;
  height: 42px;
  border-radius: 7px;
  border: 1px solid var(--jcc-line);
  object-fit: cover;
}

.top-info {
  flex: 1;
  min-width: 0;
}

.top-name {
  font-size: 13px;
  font-weight: 700;
}

.top-sub {
  font-size: 11px;
  color: var(--jcc-muted);
}

.refund-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.rf-row {
  padding: 12px;
  border: 1px solid var(--jcc-line);
  border-radius: 8px;
  background: #fdfcf9;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.rf-top {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.rf-meta {
  font-size: 12px;
  color: var(--jcc-muted);
  margin-top: 4px;
}

.rf-reason {
  font-size: 13px;
  margin-top: 4px;
}

.rf-ops {
  display: flex;
  gap: 8px;
}
</style>
