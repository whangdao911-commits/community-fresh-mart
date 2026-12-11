<template>
  <AdminLayout>
    <div class="dash-wrap">
      <!-- 今日核心數據卡 -->
      <div class="kpi-grid">
        <div class="fresh-card kpi-card highlight">
          <div class="kpi-label">今日營業額（{{ summary?.todayDate || '-' }}）</div>
          <div class="kpi-value">
            <template v-if="adminStore.isOwner && summary?.todayRevenueCents !== null">
              ¥{{ formatYuan(summary?.todayRevenueCents ?? 0) }}
            </template>
            <template v-else>僅老闆可見</template>
          </div>
        </div>
        <div class="fresh-card kpi-card">
          <div class="kpi-label">今日有效訂單數</div>
          <div class="kpi-value">{{ summary?.todayOrderCount ?? 0 }}</div>
        </div>
        <div class="fresh-card kpi-card">
          <div class="kpi-label">今日客單價</div>
          <div class="kpi-value">
            <template v-if="adminStore.isOwner && summary?.todayAvgOrderCents !== null">
              ¥{{ formatYuan(summary?.todayAvgOrderCents ?? 0) }}
            </template>
            <template v-else>僅老闆可見</template>
          </div>
        </div>
        <div class="fresh-card kpi-card warn" @click="router.push({ path: '/admin/products', query: { lowStock: '1' } })">
          <div class="kpi-label">低庫存預警 SKU</div>
          <div class="kpi-value">{{ summary?.lowStockSkuCount ?? 0 }}</div>
        </div>
      </div>

      <!-- 營運待辦提醒 -->
      <div class="fresh-card panel">
        <div class="panel-head">
          <h3>實時待處理提醒</h3>
          <van-button size="mini" plain type="primary" @click="loadAll">刷新數據</van-button>
        </div>
        <div class="todo-grid">
          <div class="todo-item" @click="router.push({ path: '/admin/orders', query: { status: 'PENDING_CONFIRM' } })">
            <div class="todo-num">{{ summary?.pendingConfirmCount ?? 0 }}</div>
            <div class="todo-label">待確認接單</div>
          </div>
          <div class="todo-item" @click="router.push({ path: '/admin/orders', query: { status: 'PREPARING' } })">
            <div class="todo-num">{{ summary?.preparingCount ?? 0 }}</div>
            <div class="todo-label">備貨中</div>
          </div>
          <div class="todo-item" @click="router.push('/admin/deliveries')">
            <div class="todo-num">{{ summary?.deliveringCount ?? 0 }}</div>
            <div class="todo-label">配送中</div>
          </div>
          <div class="todo-item" @click="router.push({ path: '/admin/deliveries', query: { tab: 'pickup' } })">
            <div class="todo-num">{{ summary?.readyForPickupCount ?? 0 }}</div>
            <div class="todo-label">待自提核銷</div>
          </div>
          <div class="todo-item danger">
            <div class="todo-num">{{ summary?.pendingRefundCount ?? 0 }}</div>
            <div class="todo-label">待審退款</div>
          </div>
        </div>
      </div>

      <!-- 熱銷 Top 10（老闆專屬） -->
      <div v-if="adminStore.isOwner" class="fresh-card panel">
        <div class="panel-head">
          <h3>熱銷商品 Top 10</h3>
          <div class="range-btns">
            <van-button
              v-for="r in ranges"
              :key="r.val"
              size="mini"
              :type="topRange === r.val ? 'primary' : 'default'"
              @click="changeRange(r.val)"
            >
              {{ r.label }}
            </van-button>
          </div>
        </div>
        <van-empty v-if="topProducts.length === 0" description="暫無有效銷售數據" />
        <div v-else class="top-list">
          <div v-for="(item, idx) in topProducts" :key="item.productId" class="top-row">
            <span class="rank-badge" :class="{ gold: idx < 3 }">{{ idx + 1 }}</span>
            <img :src="item.coverImage" :alt="item.productName" class="top-thumb" />
            <div class="top-info">
              <div class="top-name">{{ item.productName }}</div>
              <div class="top-sub">銷量 {{ item.totalQuantity }} 份</div>
            </div>
            <div class="price-text">¥{{ formatYuan(item.totalRevenueCents) }}</div>
          </div>
        </div>
      </div>

      <!-- 退款記錄與快捷審批（老闆專屬） -->
      <div v-if="adminStore.isOwner" class="fresh-card panel">
        <div class="panel-head">
          <h3>退款記錄（退款通過自動恢復庫存）</h3>
        </div>
        <van-empty v-if="refunds.length === 0" description="暫無退款記錄" />
        <div v-else class="refund-list">
          <div v-for="rf in refunds" :key="rf.id" class="rf-row">
            <div class="rf-main">
              <div class="rf-top">
                <strong>{{ rf.refundNo }}</strong>
                <van-tag :type="rf.status === 'APPROVED' ? 'success' : rf.status === 'REJECTED' ? 'danger' : 'warning'">
                  {{ rf.status === 'APPROVED' ? '已退款' : rf.status === 'REJECTED' ? '已駁回' : '待審核' }}
                </van-tag>
                <span v-if="rf.stockRestored" class="stock-pill in">庫存已回補</span>
              </div>
              <div class="rf-meta">
                訂單 {{ rf.orderNo }} · {{ rf.contactName }}（{{ rf.contactPhone }}）· 退款 ¥{{ formatYuan(rf.amountCents) }}
              </div>
              <div class="rf-reason">原因：{{ rf.reason }}</div>
              <div v-if="rf.handleRemark" class="rf-meta">處理說明：{{ rf.handleRemark }}（{{ rf.handledByName }}）</div>
            </div>
            <div v-if="rf.status === 'PENDING'" class="rf-ops">
              <van-button size="mini" type="primary" @click="approveRefund(rf.id)">同意退款</van-button>
              <van-button size="mini" plain type="danger" @click="rejectRefund(rf.id)">駁回</van-button>
            </div>
          </div>
        </div>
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
  const remark = window.prompt('請輸入駁回退款原因：', '商品已送達且無質量問題');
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
  gap: 14px;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 10px;
}

.kpi-card {
  padding: 14px;
}

.kpi-card.highlight {
  background: linear-gradient(135deg, #15803d 0%, #22c55e 100%);
  color: #ffffff;
}

.kpi-card.warn {
  background: #fffbeb;
  border: 1px solid #fde68a;
  cursor: pointer;
}

.kpi-label {
  font-size: 12px;
  opacity: 0.85;
}

.kpi-value {
  font-size: 24px;
  font-weight: 800;
  margin-top: 6px;
}

.panel {
  padding: 14px;
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  gap: 8px;
}

.panel-head h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 800;
}

.range-btns {
  display: flex;
  gap: 6px;
}

.todo-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(96px, 1fr));
  gap: 8px;
}

.todo-item {
  background: #f8faf8;
  border-radius: 10px;
  padding: 12px 8px;
  text-align: center;
  cursor: pointer;
}

.todo-item.danger {
  background: #fef2f2;
  color: #b91c1c;
}

.todo-num {
  font-size: 20px;
  font-weight: 800;
}

.todo-label {
  font-size: 12px;
  color: #64748b;
  margin-top: 4px;
}

.top-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.top-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 0;
  border-bottom: 1px solid #f1f5f9;
}

.rank-badge {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #e2e8f0;
  color: #334155;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 800;
}

.rank-badge.gold {
  background: #f59e0b;
  color: #ffffff;
}

.top-thumb {
  width: 42px;
  height: 42px;
  border-radius: 8px;
  object-fit: cover;
}

.top-info {
  flex: 1;
}

.top-name {
  font-size: 13px;
  font-weight: 700;
}

.top-sub {
  font-size: 11px;
  color: #64748b;
}

.refund-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.rf-row {
  padding: 10px;
  border: 1px solid #f1f5f9;
  border-radius: 10px;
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
  color: #64748b;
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
