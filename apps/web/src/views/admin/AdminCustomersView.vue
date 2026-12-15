<template>
  <AdminLayout>
    <div class="cust-wrap">
      <header class="cust-header">
        <div>
          <h1>用户订单统计</h1>
          <p class="cust-sub">按顾客维度统计下单频次、复购情况与累计消费金额</p>
        </div>
        <button type="button" class="refresh-pill" @click="loadStats">刷新统计</button>
      </header>

      <!-- 核心统计卡片 -->
      <section class="kpi-grid">
        <div class="kpi-card green-hero">
          <div class="kpi-label">已下单用户数</div>
          <div class="kpi-value tabular-num">{{ stats?.summary.orderedCustomers ?? 0 }}</div>
          <div class="kpi-foot tabular-num">
            真实累计访客 {{ stats?.summary.totalCustomers ?? 0 }} 人 · 今日访客 {{ stats?.summary.todayVisitors ?? 0 }} 人
          </div>
        </div>

        <div class="apple-panel kpi-card">
          <div class="kpi-label">复购老客（≥2单）</div>
          <div class="kpi-value tabular-num">{{ stats?.summary.repeatCustomers ?? 0 }}</div>
          <div class="kpi-foot">
            复购占比
            {{
              stats && stats.summary.orderedCustomers > 0
                ? Math.round((stats.summary.repeatCustomers / stats.summary.orderedCustomers) * 100)
                : 0
            }}%
          </div>
        </div>

        <div class="apple-panel kpi-card">
          <div class="kpi-label">有效订单总数</div>
          <div class="kpi-value tabular-num">{{ stats?.summary.totalValidOrders ?? 0 }}</div>
          <div class="kpi-foot">不含已取消与已退款订单</div>
        </div>

        <div class="apple-panel kpi-card">
          <div class="kpi-label">用户累计消费</div>
          <div class="kpi-value tabular-num">
            <template v-if="adminStore.isOwner && stats?.summary.totalSpentCents !== null">
              ${{ formatYuan(stats?.summary.totalSpentCents ?? 0) }}
            </template>
            <template v-else>仅老板可见</template>
          </div>
          <div class="kpi-foot">统计周期内实付总额</div>
        </div>
      </section>

      <!-- 筛选与搜索栏 -->
      <section class="apple-panel filter-panel">
        <div class="filter-top">
          <div class="ios-segment">
            <button
              v-for="r in ranges"
              :key="r.val"
              type="button"
              class="seg-btn"
              :class="{ active: range === r.val }"
              @click="changeRange(r.val)"
            >
              {{ r.label }}
            </button>
          </div>

          <select v-model="sort" class="sort-select" @change="loadStats">
            <option value="spent">按消费金额排序</option>
            <option value="orders">按有效单数排序</option>
            <option value="recent">按最近下单排序</option>
          </select>
        </div>

        <van-search
          v-model="keyword"
          placeholder="搜索买家昵称、联系人姓名或手机号"
          shape="round"
          @search="loadStats"
          @clear="loadStats"
        />
      </section>

      <!-- 用户订单明细列表 -->
      <section class="apple-panel list-panel">
        <div class="panel-head">
          <h2>用户下单明细（共 {{ stats?.items.length ?? 0 }} 位）</h2>
          <span class="head-note">点击右侧可筛选该用户的历史订单</span>
        </div>

        <van-loading v-if="loading" vertical style="padding: 40px 0">加载统计数据...</van-loading>
        <van-empty v-else-if="!stats || stats.items.length === 0" description="该条件下暂无用户下单记录" />

        <div v-else class="cust-list">
          <div v-for="(u, idx) in stats.items" :key="u.customerId" class="cust-row">
            <span class="rank-badge tabular-num" :class="{ top3: idx < 3 }">{{ idx + 1 }}</span>

            <div class="cust-main">
              <div class="cust-name-line">
                <strong>{{ u.latestContactName || u.nickname }}</strong>
                <span v-if="u.latestContactPhone || u.phone" class="phone-chip tabular-num">
                  {{ u.latestContactPhone || u.phone }}
                </span>
                <van-tag v-if="u.validOrders >= 2" type="success" plain>复购老客</van-tag>
                <span class="pts-chip tabular-num">积分 {{ u.pointsBalance }}</span>
              </div>

              <div class="cust-metrics tabular-num">
                <span>总下单 <strong>{{ u.totalOrders }}</strong> 笔</span>
                <span>有效 <strong>{{ u.validOrders }}</strong> 笔</span>
                <span>已完成 <strong>{{ u.completedOrders }}</strong> 笔</span>
                <span v-if="u.refundedOrders > 0" class="warn-txt">退款 {{ u.refundedOrders }}</span>
                <span v-if="u.cancelledOrders > 0" class="muted-txt">取消 {{ u.cancelledOrders }}</span>
              </div>

              <div class="cust-time tabular-num">
                最近下单：{{ formatTime(u.lastOrderAt) }}
              </div>
            </div>

            <div class="cust-right">
              <div v-if="adminStore.isOwner && u.totalSpentCents !== null" class="spend-col">
                <div class="price-text spend-amt">${{ formatYuan(u.totalSpentCents) }}</div>
                <div class="avg-sub tabular-num">客单 ${{ formatYuan(u.avgOrderCents ?? 0) }}</div>
              </div>
              <van-button
                size="mini"
                round
                plain
                type="primary"
                @click="viewUserOrders(u)"
              >
                查看订单
              </van-button>
            </div>
          </div>
        </div>
      </section>
    </div>
  </AdminLayout>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { showFailToast } from 'vant';
import {
  formatYuan,
  type CustomerOrderStatDto,
  type CustomerOrderStatsResponseDto,
} from '@fresh/shared';
import AdminLayout from '../../components/AdminLayout.vue';
import { adminRequest, useAdminStore } from '../../stores/admin';

const router = useRouter();
const adminStore = useAdminStore();

const loading = ref(true);
const range = ref<'all' | 'today' | '7d' | '30d'>('all');
const sort = ref<'spent' | 'orders' | 'recent'>('spent');
const keyword = ref('');
const stats = ref<CustomerOrderStatsResponseDto | null>(null);

const ranges: Array<{ label: string; val: 'all' | 'today' | '7d' | '30d' }> = [
  { label: '累计', val: 'all' },
  { label: '今日', val: 'today' },
  { label: '近7日', val: '7d' },
  { label: '近30日', val: '30d' },
];

function formatTime(iso: string | null) {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('zh-CN', { hour12: false });
}

async function loadStats() {
  loading.value = true;
  try {
    const { data } = await adminRequest<CustomerOrderStatsResponseDto>('/api/v1/admin/dashboard/customer-stats', {
      query: {
        range: range.value,
        sort: sort.value,
        keyword: keyword.value.trim() || undefined,
        limit: 100,
      },
    });
    stats.value = data;
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '加载用户订单统计失败');
  } finally {
    loading.value = false;
  }
}

async function changeRange(val: 'all' | 'today' | '7d' | '30d') {
  range.value = val;
  await loadStats();
}

function viewUserOrders(u: CustomerOrderStatDto) {
  const kw = u.latestContactPhone || u.phone || u.latestContactName || '';
  router.push({ path: '/admin/orders', query: kw ? { keyword: kw } : {} });
}

onMounted(loadStats);
</script>

<style scoped>
.cust-wrap {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.cust-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
}

.cust-header h1 {
  margin: 0;
  font-size: 28px;
  font-weight: 700;
  letter-spacing: -0.03em;
  color: var(--text);
  line-height: 1.15;
}

.cust-sub {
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
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 14px;
}

.kpi-card {
  padding: 18px 20px;
  border-radius: var(--r-panel);
}

.green-hero {
  background: linear-gradient(135deg, #0f3825 0%, #165035 100%);
  color: #ffffff;
  box-shadow: 0 12px 30px rgba(15, 56, 37, 0.22);
}

.green-hero .kpi-label {
  color: rgba(255, 255, 255, 0.82);
}

.green-hero .kpi-value {
  color: #ffffff;
}

.green-hero .kpi-foot {
  color: rgba(255, 255, 255, 0.74);
}

.kpi-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-2);
}

.kpi-value {
  font-size: 28px;
  font-weight: 700;
  letter-spacing: -0.025em;
  margin-top: 6px;
  color: var(--text);
}

.kpi-foot {
  font-size: 12px;
  color: var(--text-3);
  margin-top: 5px;
}

.filter-panel {
  padding: 14px 16px 6px;
}

.filter-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 6px;
}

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
}

.seg-btn.active {
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
}

.sort-select {
  height: 32px;
  border: 1px solid var(--faint);
  border-radius: 8px;
  padding: 0 10px;
  background: #ffffff;
  font-size: 12px;
  color: var(--text);
}

.list-panel {
  padding: 18px 20px;
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.panel-head h2 {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  color: var(--text);
}

.head-note {
  font-size: 12px;
  color: var(--text-3);
}

.cust-list {
  display: flex;
  flex-direction: column;
}

.cust-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px 0;
  border-top: 1px solid var(--hairline);
}

.cust-row:first-child {
  border-top: none;
}

.rank-badge {
  width: 26px;
  height: 26px;
  border-radius: 999px;
  background: var(--bg);
  color: var(--text-3);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 700;
  flex-shrink: 0;
}

.rank-badge.top3 {
  background: rgba(22, 80, 53, 0.12);
  color: #165035;
}

.cust-main {
  flex: 1;
  min-width: 0;
}

.cust-name-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 14px;
  color: var(--text);
}

.phone-chip {
  font-size: 12px;
  color: var(--text-2);
}

.pts-chip {
  font-size: 11px;
  color: #165035;
  background: rgba(22, 80, 53, 0.08);
  padding: 1px 7px;
  border-radius: 999px;
}

.cust-metrics {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 5px;
  font-size: 12px;
  color: var(--text-2);
}

.warn-txt {
  color: #c9251c;
}

.muted-txt {
  color: var(--text-3);
}

.cust-time {
  margin-top: 3px;
  font-size: 11px;
  color: var(--text-3);
}

.cust-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.spend-col {
  text-align: right;
}

.spend-amt {
  font-size: 15px;
}

.avg-sub {
  font-size: 11px;
  color: var(--text-3);
}
</style>
