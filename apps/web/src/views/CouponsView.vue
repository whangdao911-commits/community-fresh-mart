<template>
  <div class="coupons-page">
    <van-nav-bar title="优惠券" left-arrow fixed placeholder @click-left="router.back()" />
    <van-tabs v-model:active="activeTab" sticky color="#ffc23d" @change="loadData">
      <van-tab title="领券中心" name="CENTER" />
      <van-tab title="未使用" name="UNUSED" />
      <van-tab title="已使用" name="USED" />
      <van-tab title="已过期" name="EXPIRED" />
    </van-tabs>

    <div class="list-pad">
      <van-loading v-if="loading" vertical style="padding: 40px 0">加载优惠券...</van-loading>

      <!-- 领券中心 -->
      <template v-else-if="activeTab === 'CENTER'">
        <van-empty v-if="claimable.length === 0" description="暂无可领取优惠券" />
        <div v-for="c in claimable" :key="c.id" class="coupon-ticket fresh-card">
          <div class="ticket-left">
            <div class="ticket-val">{{ formatCouponValue(c) }}</div>
            <div class="ticket-cond">
              {{ c.minOrderCents > 0 ? `满 $${formatYuan(c.minOrderCents)} 可用` : '无门槛使用' }}
            </div>
          </div>
          <div class="ticket-right">
            <div class="ticket-name">{{ c.name }}</div>
            <div class="ticket-meta">
              每人限领 {{ c.perUserLimit }} 张（已领 {{ c.userClaimedCount ?? 0 }} 张）
            </div>
            <div class="ticket-meta">有效期至 {{ c.endAt.slice(0, 10) }}</div>
            <div class="ticket-act">
              <button
                type="button"
                class="jcc-coupon-chip"
                :disabled="!c.canClaim || claimingId === c.id"
                @click="claim(c.id)"
              >
                {{ c.canClaim ? '领取' : '已领完' }}
              </button>
            </div>
          </div>
        </div>
      </template>

      <!-- 我的优惠券 -->
      <template v-else>
        <van-empty v-if="myCoupons.length === 0" description="暂无该状态的优惠券">
          <van-button round size="small" type="primary" @click="activeTab = 'CENTER'; loadData()">
            去领券中心
          </van-button>
        </van-empty>
        <div
          v-for="mc in myCoupons"
          :key="mc.id"
          class="coupon-ticket fresh-card"
          :class="{ muted: mc.status !== 'UNUSED' }"
        >
          <div class="ticket-left">
            <div class="ticket-val">{{ formatCouponValue(mc) }}</div>
            <div class="ticket-cond">
              {{ mc.minOrderCents > 0 ? `满 $${formatYuan(mc.minOrderCents)} 可用` : '无门槛使用' }}
            </div>
          </div>
          <div class="ticket-right">
            <div class="ticket-name">{{ mc.name }}</div>
            <div class="ticket-meta">有效期至 {{ mc.expiresAt.slice(0, 10) }}</div>
            <div class="ticket-act">
              <button
                v-if="mc.status === 'UNUSED'"
                type="button"
                class="jcc-coupon-chip"
                @click="router.push('/')"
              >
                去使用
              </button>
              <van-tag v-else plain>{{ mc.status === 'USED' ? '已使用' : '已过期' }}</van-tag>
            </div>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { showFailToast, showSuccessToast } from 'vant';
import {
  formatYuan,
  type CouponDto,
  type CustomerCouponDto,
  type CustomerCouponStatus,
} from '@fresh/shared';
import { apiRequest } from '../api/client';
import { useGuestStore } from '../stores/guest';

const router = useRouter();
const guestStore = useGuestStore();

const activeTab = ref<'CENTER' | CustomerCouponStatus>('CENTER');
const loading = ref(true);
const claimingId = ref<number | null>(null);
const claimable = ref<CouponDto[]>([]);
const myCoupons = ref<CustomerCouponDto[]>([]);

function formatCouponValue(c: { type: string; discountCents: number | null; discountRate: number | null }) {
  if (c.type === 'DISCOUNT' && c.discountRate) {
    return `${(c.discountRate / 10).toFixed(1)}折`;
  }
  return `$${formatYuan(c.discountCents ?? 0)}`;
}

async function loadData() {
  loading.value = true;
  try {
    if (activeTab.value === 'CENTER') {
      const { data } = await apiRequest<CouponDto[]>('/api/v1/coupons');
      claimable.value = data;
    } else {
      const { data } = await apiRequest<CustomerCouponDto[]>('/api/v1/coupons/mine', {
        query: { status: activeTab.value },
      });
      myCoupons.value = data;
    }
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '加载优惠券失败');
  } finally {
    loading.value = false;
  }
}

async function claim(couponId: number) {
  claimingId.value = couponId;
  try {
    await apiRequest(`/api/v1/coupons/${couponId}/claim`, { method: 'POST' });
    showSuccessToast('领取成功！结算时可直接使用');
    await Promise.all([loadData(), guestStore.refreshProfile()]);
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '领取失败');
  } finally {
    claimingId.value = null;
  }
}

onMounted(async () => {
  if (!guestStore.initialized) {
    await guestStore.initGuest();
  }
  await loadData();
});
</script>

<style scoped>
.list-pad {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.coupon-ticket {
  display: flex;
  overflow: hidden;
}

.coupon-ticket.muted {
  opacity: 0.6;
}

.ticket-left {
  width: 104px;
  background: #fff9ec;
  color: var(--price);
  border-right: 1px dashed #eed2a3;
  padding: 16px 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  flex-shrink: 0;
}

.ticket-val {
  font-size: 24px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.ticket-cond {
  font-size: 11px;
  margin-top: 4px;
  color: var(--muted);
}

.ticket-right {
  flex: 1;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ticket-name {
  font-size: 14px;
  font-weight: 700;
  color: var(--ink);
}

.ticket-meta {
  font-size: 11px;
  color: var(--muted);
}

.ticket-act {
  margin-top: 6px;
  display: flex;
  justify-content: flex-end;
}

.jcc-coupon-chip {
  border: none;
  border-radius: 99px;
  padding: 6px 14px;
  background: var(--gold);
  color: var(--ink);
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.jcc-coupon-chip:disabled {
  background: #fff0cd;
  color: var(--muted);
  opacity: 0.65;
  cursor: not-allowed;
}
</style>
