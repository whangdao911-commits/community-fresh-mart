<template>
  <div class="points-page">
    <van-nav-bar title="我的积分" left-arrow fixed placeholder @click-left="router.back()" />

    <div class="list-pad">
      <div class="gold-points-card">
        <div class="gp-top">
          <div>
            <div class="hero-label">可用积分</div>
            <div class="hero-val tabular-num">{{ pointsBalance }}</div>
          </div>
          <JccArt :id="14" :size="82" />
        </div>
        <div class="hero-sub">订单完成后每满 $1 商品实付金额积 1 分，退款或取消同步扣回</div>
      </div>

      <div class="fresh-card" style="margin-top: 12px">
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
import JccArt from '../components/JccArt.vue';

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
.gold-points-card {
  background: linear-gradient(115deg, #ffe6a1, #fff4d2);
  color: var(--ink);
  border-radius: 18px;
  padding: 18px 20px;
  box-shadow: var(--sh-card);
}

.gp-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.hero-label {
  font-size: 13px;
  color: #76562d;
  font-weight: 600;
}

.hero-val {
  font-size: 38px;
  font-weight: 900;
  margin: 4px 0 6px;
  color: var(--ink);
}

.hero-sub {
  font-size: 12px;
  color: #76562d;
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
