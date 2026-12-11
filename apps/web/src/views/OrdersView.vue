<template>
  <div class="page-body">
    <van-nav-bar title="我的訂單" />
    <van-tabs v-model:active="activeTab" sticky color="#16a34a" @change="loadOrders">
      <van-tab title="全部" name="ALL" />
      <van-tab title="待確認" name="PENDING_CONFIRM" />
      <van-tab title="備貨中" name="PREPARING" />
      <van-tab title="配送/待自提" name="IN_FULFILLMENT" />
      <van-tab title="已完成" name="COMPLETED" />
      <van-tab title="售後/取消" name="AFTER_SALES" />
    </van-tabs>

    <div class="orders-wrap">
      <van-loading v-if="loading" vertical style="padding: 40px 0">載入訂單中...</van-loading>
      <van-empty v-else-if="orders.length === 0" description="暫無相關訂單">
        <van-button round size="small" type="primary" @click="router.push('/')">去挑選新鮮食材</van-button>
      </van-empty>

      <div
        v-for="ord in orders"
        :key="ord.id"
        class="order-card fresh-card"
        @click="router.push(`/orders/${ord.id}`)"
      >
        <div class="ord-head">
          <div class="ord-no">
            <van-tag plain type="primary" style="margin-right: 6px">
              {{ FULFILLMENT_LABEL[ord.fulfillmentType] }}
            </van-tag>
            <span>{{ ord.orderNo }}</span>
          </div>
          <span class="ord-status" :class="ord.status.toLowerCase()">
            {{ ORDER_STATUS_LABEL[ord.status] }}
          </span>
        </div>

        <div v-if="ord.isNextDay" style="margin-bottom: 8px">
          <span class="next-day-badge">
            <van-icon name="clock-o" /> 次日處理（預計 {{ ord.scheduledDate }}）
          </span>
        </div>

        <div class="ord-items">
          <div v-for="item in ord.itemsPreview" :key="item.id" class="ord-item-row">
            <img :src="item.coverImage" :alt="item.productName" class="ord-thumb" />
            <div class="ord-item-info">
              <div class="ord-item-name">{{ item.productName }}</div>
              <div class="ord-item-spec">{{ item.specName }} × {{ item.quantity }}</div>
            </div>
            <div class="ord-item-price">¥{{ formatYuan(item.subtotalCents) }}</div>
          </div>
        </div>

        <div class="ord-foot">
          <div v-if="ord.pickupCode" class="pickup-mini">
            自提碼：<strong>{{ ord.pickupCode }}</strong>
          </div>
          <div v-else class="ord-time">{{ formatTime(ord.createdAt) }}</div>
          <div>
            <span style="font-size: 12px; color: #64748b">共 {{ ord.itemCount }} 件 實付 </span>
            <span class="price-text" style="font-size: 16px">¥{{ formatYuan(ord.payableCents) }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { showFailToast } from 'vant';
import {
  FULFILLMENT_LABEL,
  ORDER_STATUS_LABEL,
  formatYuan,
  type OrderListItemDto,
} from '@fresh/shared';
import { apiRequest } from '../api/client';
import { useGuestStore } from '../stores/guest';

const route = useRoute();
const router = useRouter();
const guestStore = useGuestStore();

const activeTab = ref<string>((route.query.status as string) || 'ALL');
const loading = ref(true);
const orders = ref<OrderListItemDto[]>([]);

function formatTime(iso: string) {
  return new Date(iso).toLocaleString('zh-Hant', { hour12: false });
}

async function loadOrders() {
  loading.value = true;
  try {
    const { data } = await apiRequest<OrderListItemDto[]>('/api/v1/orders', {
      query: { status: activeTab.value, pageSize: 50 },
    });
    orders.value = data;
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '載入訂單失敗');
  } finally {
    loading.value = false;
  }
}

onMounted(async () => {
  if (!guestStore.initialized) {
    await guestStore.initGuest();
  }
  await loadOrders();
});
</script>

<style scoped>
.orders-wrap {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.order-card {
  padding: 14px;
  cursor: pointer;
}

.ord-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 10px;
  border-bottom: 1px solid #f1f5f9;
  margin-bottom: 10px;
}

.ord-no {
  font-size: 12px;
  color: #475569;
  display: flex;
  align-items: center;
}

.ord-status {
  font-size: 13px;
  font-weight: 700;
  color: #16a34a;
}

.ord-status.cancelled,
.ord-status.refunded {
  color: #94a3b8;
}

.ord-status.refund_requested {
  color: #f59e0b;
}

.ord-items {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ord-item-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.ord-thumb {
  width: 52px;
  height: 52px;
  border-radius: 8px;
  object-fit: cover;
}

.ord-item-info {
  flex: 1;
  min-width: 0;
}

.ord-item-name {
  font-size: 13px;
  font-weight: 700;
}

.ord-item-spec {
  font-size: 11px;
  color: #64748b;
  margin-top: 2px;
}

.ord-item-price {
  font-size: 13px;
  font-weight: 600;
}

.ord-foot {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed #e2e8f0;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.pickup-mini {
  background: #ecfdf5;
  color: #15803d;
  padding: 3px 8px;
  border-radius: 6px;
  font-size: 12px;
}

.ord-time {
  font-size: 11px;
  color: #94a3b8;
}
</style>
