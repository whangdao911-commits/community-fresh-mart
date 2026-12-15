<template>
  <div class="points-page">
    <van-nav-bar title="我的积分" left-arrow fixed placeholder @click-left="router.back()" />

    <div class="points-hero">
      <div class="hero-label">当前可用积分</div>
      <div class="hero-val">{{ pointsBalance }}</div>
      <div class="hero-sub">每笔订单消费满 $1 自动累积积分，退款或取消将同步扣回</div>
    </div>

    <div class="list-pad">
      <div class="fresh-card">
        <van-cell title="积分变动明细" />
        <van-loading v-if="loading" vertical style="padding: 30px 0">加载中...</van-loading>
        <van-empty v-else-if="logs.length === 0" description="暂无积分记录，快去下单累积吧" />
        <div v-else class="log-list">
          <div v-for="item in logs" :key="item.id" class="log-row">
            <div>
              <div class="log-title">{{ item.remark || item.changeType }}</div>
              <div class="log-time">{{ formatTime(item.createdAt) }} · 余额 {{ item.balanceAfter }}</div>
            </div>
            <div class="log-delta" :class="{ pos: item.delta > 0, neg: item.delta < 0 }">
              {{ item.delta > 0 ? `+${item.delta}` : item.delta }}
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { showFailToast } from 'vant';
import type { PointLogDto } from '@fresh/shared';
import { apiRequest } from '../api/client';
import { useGuestStore } from '../stores/guest';

const router = useRouter();
const guestStore = useGuestStore();

const loading = ref(true);
const pointsBalance = ref(0);
const logs = ref<PointLogDto[]>([]);

function formatTime(iso: string) {
  return new Date(iso).toLocaleString('zh-CN', { hour12: false });
}

onMounted(async () => {
  if (!guestStore.initialized) {
    await guestStore.initGuest();
  }
  try {
    const { data } = await apiRequest<{ pointsBalance: number; items: PointLogDto[] }>('/api/v1/guest/points');
    pointsBalance.value = data.pointsBalance;
    logs.value = data.items;
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '加载积分明细失败');
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
.points-hero {
  background: var(--grad-cta);
  color: #ffffff;
  padding: 28px 18px;
  text-align: center;
}

.hero-label {
  font-size: 13px;
  opacity: 0.9;
}

.hero-val {
  font-size: 40px;
  font-weight: 900;
  margin: 6px 0;
}

.hero-sub {
  font-size: 11px;
  opacity: 0.88;
}

.list-pad {
  padding: 12px;
}

.log-list {
  padding: 0 14px;
}

.log-row {
  padding: 12px 0;
  border-top: 1px solid #f1f5f9;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.log-title {
  font-size: 13px;
  font-weight: 600;
}

.log-time {
  font-size: 11px;
  color: #94a3b8;
  margin-top: 3px;
}

.log-delta {
  font-size: 16px;
  font-weight: 800;
}

.log-delta.pos {
  color: #30d158;
}

.log-delta.neg {
  color: #dc2626;
}
</style>
