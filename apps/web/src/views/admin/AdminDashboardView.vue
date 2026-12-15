<template>
  <AdminLayout>
    <div class="dash-wrap">
      <!-- Apple Large Title 标题列 -->
      <header class="dash-header">
        <div>
          <h1>今日营业概览</h1>
          <p class="dash-date tabular-num">{{ summary?.todayDate || '-' }} · 依门店当地时间统计</p>
        </div>
        <button type="button" class="refresh-pill" @click="loadAll">重新整理</button>
      </header>

      <!-- 核心数据面板（主焦点 Apple 渐层卡片 + 静谧纯白卡片） -->
      <section class="kpi-grid">
        <div class="kpi-card revenue-hero">
          <div class="kpi-label">今日营业额</div>
          <div class="kpi-value tabular-num">
            <template v-if="adminStore.isOwner && summary?.todayRevenueCents !== null">
              ${{ formatYuan(summary?.todayRevenueCents ?? 0) }}
            </template>
            <template v-else>仅老板可见</template>
          </div>
          <div class="kpi-foot">扣除已取消与已退款订单</div>
        </div>

        <div class="apple-panel kpi-card">
          <div class="kpi-label">今日有效订单</div>
          <div class="kpi-value tabular-num">{{ summary?.todayOrderCount ?? 0 }}</div>
          <div class="kpi-foot">笔有效交易</div>
        </div>

        <div class="apple-panel kpi-card">
          <div class="kpi-label">今日客单价</div>
          <div class="kpi-value tabular-num">
            <template v-if="adminStore.isOwner && summary?.todayAvgOrderCents !== null">
              ${{ formatYuan(summary?.todayAvgOrderCents ?? 0) }}
            </template>
            <template v-else>仅老板可见</template>
          </div>
          <div class="kpi-foot">营业额 ÷ 有效订单数</div>
        </div>

        <button
          type="button"
          class="apple-panel kpi-card alert-card"
          :class="{ active: (summary?.lowStockSkuCount ?? 0) > 0 }"
          @click="router.push({ path: '/admin/products', query: { lowStock: '1' } })"
        >
          <div class="kpi-label">低库存预警</div>
          <div class="kpi-value tabular-num">{{ summary?.lowStockSkuCount ?? 0 }}</div>
          <div class="kpi-foot">点击前往补货与调整</div>
        </button>
      </section>

      <!-- 单一白色面板：门店实时待办队列（Hairline 分隔） -->
      <section class="apple-panel panel">
        <div class="panel-head">
          <h2>门店待处理队列</h2>
        </div>
        <div class="queue-strip">
          <button
            type="button"
            class="queue-cell"
            @click="router.push({ path: '/admin/orders', query: { status: 'PENDING_CONFIRM' } })"
          >
            <span class="queue-num tabular-num">{{ summary?.pendingConfirmCount ?? 0 }}</span>
            <span class="queue-label">待确认接单</span>
          </button>
          <button
            type="button"
            class="queue-cell"
            @click="router.push({ path: '/admin/orders', query: { status: 'PREPARING' } })"
          >
            <span class="queue-num tabular-num">{{ summary?.preparingCount ?? 0 }}</span>
            <span class="queue-label">备货中</span>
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
            <span class="queue-label">待自提核销</span>
          </button>
          <div class="queue-cell danger-cell">
            <span class="queue-num tabular-num">{{ summary?.pendingRefundCount ?? 0 }}</span>
            <span class="queue-label">待审核退款</span>
          </div>
        </div>
      </section>

      <!-- 用户订单统计速览 -->
      <section class="apple-panel panel">
        <div class="panel-head">
          <div>
            <h2>用户订单统计</h2>
            <span class="head-note tabular-num">
              累计下单 {{ customerStats?.summary.orderedCustomers ?? 0 }} 人 · 复购老客
              {{ customerStats?.summary.repeatCustomers ?? 0 }} 人
            </span>
          </div>
          <button type="button" class="link-pill" @click="router.push('/admin/customers')">查看全部统计 →</button>
        </div>
        <van-empty v-if="!customerStats || customerStats.items.length === 0" description="暂无用户下单统计" />
        <div v-else class="top-list">
          <div v-for="(u, idx) in customerStats.items" :key="u.customerId" class="top-row">
            <span class="rank-num tabular-num" :class="{ top3: idx < 3 }">{{ idx + 1 }}</span>
            <div class="top-info">
              <div class="top-name">
                {{ u.latestContactName || u.nickname }}
                <span v-if="u.latestContactPhone || u.phone" class="head-note tabular-num" style="margin-left: 6px">
                  {{ u.latestContactPhone || u.phone }}
                </span>
              </div>
              <div class="top-sub tabular-num">
                有效订单 {{ u.validOrders }} 笔 · 已完成 {{ u.completedOrders }} 笔 · 积分 {{ u.pointsBalance }}
              </div>
            </div>
            <div v-if="adminStore.isOwner && u.totalSpentCents !== null" class="price-text">
              ${{ formatYuan(u.totalSpentCents) }}
            </div>
          </div>
        </div>
      </section>

      <!-- 双栏 Apple 面板：热销 Top 10 与退款记录 -->
      <div v-if="adminStore.isOwner" class="split-grid">
        <section class="apple-panel panel">
          <div class="panel-head">
            <h2>热销商品 Top 10</h2>
            <div class="ios-segment">
              <button
                v-for="r in ranges"
                :key="r.val"
                type="button"
                class="seg-btn"
                :class="{ active: topRange === r.val }"
                @click="changeRange(r.val)"
              >
                {{ r.label }}
              </button>
            </div>
          </div>
          <van-empty v-if="topProducts.length === 0" description="尚未产生有效销售记录" />
          <div v-else class="top-list">
            <div v-for="(item, idx) in topProducts" :key="item.productId" class="top-row">
              <span class="rank-num tabular-num" :class="{ top3: idx < 3 }">{{ idx + 1 }}</span>
              <img :src="item.coverImage" :alt="item.productName" class="top-thumb" />
              <div class="top-info">
                <div class="top-name">{{ item.productName }}</div>
                <div class="top-sub tabular-num">销量 {{ item.totalQuantity }} 份</div>
              </div>
              <div class="price-text">${{ formatYuan(item.totalRevenueCents) }}</div>
            </div>
          </div>
        </section>

        <section class="apple-panel panel">
          <div class="panel-head">
            <h2>退款记录与审批</h2>
            <span class="head-note">通过自动回补库存</span>
          </div>
          <van-empty v-if="refunds.length === 0" description="目前没有退款记录" />
          <div v-else class="refund-list">
            <div v-for="rf in refunds" :key="rf.id" class="rf-row">
              <div class="rf-main">
                <div class="rf-top">
                  <strong class="tabular-num">{{ rf.refundNo }}</strong>
                  <van-tag :type="rf.status === 'APPROVED' ? 'success' : rf.status === 'REJECTED' ? 'danger' : 'warning'">
                    {{ rf.status === 'APPROVED' ? '已退款' : rf.status === 'REJECTED' ? '已驳回' : '待审核' }}
                  </van-tag>
                  <span v-if="rf.stockRestored" class="stock-pill in">库存已回补</span>
                </div>
                <div class="rf-meta tabular-num">
                  订单 {{ rf.orderNo }}（{{ rf.contactName }} {{ rf.contactPhone }}）退款 ${{ formatYuan(rf.amountCents) }}
                </div>
                <div class="rf-reason">原因：{{ rf.reason }}</div>
                <div v-if="rf.handleRemark" class="rf-meta">
                  处理说明：{{ rf.handleRemark }}（{{ rf.handledByName }}）
                </div>
              </div>
              <div v-if="rf.status === 'PENDING'" class="rf-ops">
                <van-button size="mini" round type="primary" @click="approveRefund(rf.id)">同意退款</van-button>
                <van-button size="mini" round plain type="danger" @click="rejectRefund(rf.id)">驳回</van-button>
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
  type CustomerOrderStatsResponseDto,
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
const customerStats = ref<CustomerOrderStatsResponseDto | null>(null);

const ranges: Array<{ label: string; val: 'today' | '7d' | 'all' }> = [
  { label: '今日', val: 'today' },
  { label: '近7日', val: '7d' },
  { label: '累计', val: 'all' },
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
    const [summaryRes, custRes] = await Promise.all([
      adminRequest<DashboardSummaryDto>('/api/v1/admin/dashboard/summary'),
      adminRequest<CustomerOrderStatsResponseDto>('/api/v1/admin/dashboard/customer-stats', {
        query: { range: 'all', sort: 'spent', limit: 5 },
      }),
    ]);
    summary.value = summaryRes.data;
    customerStats.value = custRes.data;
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
    showFailToast(err instanceof Error ? err.message : '数据看板加载失败');
  }
}

async function changeRange(val: 'today' | '7d' | 'all') {
  topRange.value = val;
  await loadTop();
}

async function approveRefund(refundId: number) {
  try {
    await showConfirmDialog({
      title: '确认同意退款',
      message: '同意退款后将模拟退还实付金额、自动恢复订单对应 SKU 库存并扣回赠送积分，确定执行吗？',
    });
    await adminRequest(`/api/v1/admin/refunds/${refundId}/approve`, { method: 'POST', body: {} });
    showSuccessToast('已同意退款，库存已自动恢复');
    await loadAll();
  } catch (err) {
    if (err instanceof Error) showFailToast(err.message);
  }
}

async function rejectRefund(refundId: number) {
  const remark = window.prompt('请输入驳回退款原因：', '商品已送达且无品质问题');
  if (!remark) return;
  try {
    await adminRequest(`/api/v1/admin/refunds/${refundId}/reject`, {
      method: 'POST',
      body: { handleRemark: remark },
    });
    showSuccessToast('已驳回退款申请并恢复订单状态');
    await loadAll();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '操作失败');
  }
}

onMounted(loadAll);
</script>

<style scoped>
.dash-wrap {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.dash-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
}

.dash-header h1 {
  margin: 0;
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.03em;
  color: var(--text);
  line-height: 1.15;
}

.dash-date {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--text-2);
}

.refresh-pill {
  border: none;
  background: var(--surface);
  color: var(--accent);
  font-size: 13px;
  font-weight: 600;
  padding: 8px 16px;
  border-radius: var(--r-pill);
  box-shadow: var(--sh-card);
  cursor: pointer;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 14px;
}

.kpi-card {
  padding: 20px;
  text-align: left;
  border: none;
  border-radius: var(--r-panel);
  transition: transform 0.2s var(--ease-out-quart), box-shadow 0.2s var(--ease-out-quart);
}

.revenue-hero {
  background: var(--grad-cta);
  color: #ffffff;
  box-shadow: var(--sh-cta);
}

.revenue-hero .kpi-label {
  color: rgba(255, 255, 255, 0.82);
}

.revenue-hero .kpi-value {
  color: #ffffff;
}

.revenue-hero .kpi-foot {
  color: rgba(255, 255, 255, 0.72);
}

.alert-card {
  cursor: pointer;
}

.alert-card:hover {
  transform: translateY(-2px);
  box-shadow: var(--sh-lift);
}

.alert-card.active .kpi-value {
  color: var(--heat);
}

.kpi-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-2);
}

.kpi-value {
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.025em;
  margin-top: 8px;
  color: var(--text);
}

.kpi-foot {
  font-size: 12px;
  color: var(--text-3);
  margin-top: 6px;
}

.panel {
  padding: 20px;
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 16px;
}

.panel-head h2 {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--text);
}

.head-note {
  font-size: 12px;
  color: var(--text-3);
}

.link-pill {
  border: none;
  background: var(--accent-tint);
  color: var(--accent);
  font-size: 12px;
  font-weight: 600;
  padding: 6px 12px;
  border-radius: var(--r-pill);
  cursor: pointer;
}

.queue-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  gap: 1px;
  background: var(--hairline);
  border-radius: var(--r-sheet);
  overflow: hidden;
  border: 1px solid var(--hairline);
}

.queue-cell {
  border: none;
  background: var(--surface);
  padding: 16px 10px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  transition: background 0.15s;
}

.queue-cell:hover {
  background: var(--hover);
}

.queue-num {
  font-size: 24px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--text);
}

.queue-label {
  font-size: 12px;
  color: var(--text-2);
}

.danger-cell {
  cursor: default;
}

.danger-cell .queue-num {
  color: var(--red);
}

.split-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 16px;
}

/* iOS Segmented Control */
.ios-segment {
  display: inline-flex;
  background: var(--fill-2);
  padding: 3px;
  border-radius: 10px;
  gap: 2px;
}

.seg-btn {
  border: none;
  background: transparent;
  color: var(--text-2);
  font-size: 12px;
  font-weight: 600;
  padding: 5px 11px;
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.18s var(--ease-out-quart), color 0.18s;
}

.seg-btn.active {
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
}

.top-list {
  display: flex;
  flex-direction: column;
}

.top-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 0;
  border-top: 1px solid var(--hairline);
}

.top-row:first-child {
  border-top: none;
}

.rank-num {
  width: 24px;
  height: 24px;
  border-radius: var(--r-pill);
  background: var(--bg);
  color: var(--text-3);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 700;
}

.rank-num.top3 {
  background: var(--accent-tint);
  color: var(--accent);
}

.top-thumb {
  width: 44px;
  height: 44px;
  border-radius: var(--r-thumb);
  object-fit: cover;
  background: var(--bg);
}

.top-info {
  flex: 1;
  min-width: 0;
}

.top-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}

.top-sub {
  font-size: 12px;
  color: var(--text-2);
}

.refund-list {
  display: flex;
  flex-direction: column;
}

.rf-row {
  padding: 12px 0;
  border-top: 1px solid var(--hairline);
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.rf-row:first-child {
  border-top: none;
}

.rf-top {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.rf-meta {
  font-size: 12px;
  color: var(--text-2);
  margin-top: 4px;
}

.rf-reason {
  font-size: 13px;
  color: var(--text);
  margin-top: 4px;
}

.rf-ops {
  display: flex;
  gap: 8px;
}
</style>
