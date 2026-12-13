<template>
  <div class="detail-page">
    <van-nav-bar title="訂單詳情" left-arrow fixed placeholder @click-left="router.back()" />

    <van-loading v-if="loading" vertical style="padding: 60px 0">載入訂單詳情...</van-loading>

    <template v-else-if="order">
      <!-- 頂部狀態橫幅 -->
      <div class="status-hero">
        <div class="hero-status">{{ ORDER_STATUS_LABEL[order.status] }}</div>
        <div class="hero-sub">
          {{ FULFILLMENT_LABEL[order.fulfillmentType] }} · 訂單號 {{ order.orderNo }}
        </div>
        <div v-if="order.isNextDay" class="hero-next-day">
          <van-icon name="clock-o" /> 非營業時間下單，已標記「次日處理」（預計 {{ order.scheduledDate }}）
        </div>
      </div>

      <!-- 到店自提碼卡片 -->
      <div v-if="order.fulfillmentType === 'PICKUP' && order.pickupCode" class="section-pad">
        <div class="fresh-card pickup-code-card">
          <div class="pickup-label">到店自提核銷碼</div>
          <div class="pickup-code">{{ order.pickupCode }}</div>
          <div class="pickup-hint">
            <template v-if="order.pickupVerifiedAt">
              已於 {{ formatTime(order.pickupVerifiedAt) }} 完成核銷取貨
            </template>
            <template v-else>
              請於備貨完成後，向店員出示此 6 位自提碼快速取貨
            </template>
          </div>
        </div>
      </div>

      <!-- 本地配送資訊卡片 -->
      <div v-if="order.fulfillmentType === 'DELIVERY'" class="section-pad">
        <div class="fresh-card card-pad">
          <div class="card-title">配送資訊</div>
          <div class="info-row"><span>收貨人：</span><strong>{{ order.contactName }}（{{ order.contactPhone }}）</strong></div>
          <div class="info-row"><span>收貨地址：</span><span>{{ order.deliveryAddress }}</span></div>
          <div v-if="order.delivery" class="delivery-box">
            <div>
              配送狀態：
              <van-tag type="primary" plain>
                {{
                  order.delivery.status === 'DELIVERED'
                    ? '已簽收'
                    : order.delivery.status === 'DELIVERING'
                      ? '配送中'
                      : '待指派配送員'
                }}
              </van-tag>
            </div>
            <div v-if="order.delivery.courierName">
              配送員：{{ order.delivery.courierName }}（{{ order.delivery.courierPhone }}）
            </div>
            <div v-if="order.delivery.signRemark">簽收備註：{{ order.delivery.signRemark }}</div>
          </div>
        </div>
      </div>

      <!-- 商品與費用明細 -->
      <div class="section-pad">
        <div class="fresh-card card-pad">
          <div class="card-title">商品與費用明細</div>
          <div v-for="item in order.items" :key="item.id" class="ord-item">
            <img :src="item.coverImage" :alt="item.productName" class="item-img" />
            <div class="item-info">
              <div class="item-name">{{ item.productName }}</div>
              <div class="item-spec">{{ item.specName }} · ${{ formatYuan(item.unitPriceCents) }} × {{ item.quantity }}</div>
            </div>
            <div class="item-sub">${{ formatYuan(item.subtotalCents) }}</div>
          </div>

          <div class="fee-lines">
            <div class="fee-line"><span>商品小計</span><span>${{ formatYuan(order.itemsTotalCents) }}</span></div>
            <div class="fee-line"><span>運費</span><span>${{ formatYuan(order.deliveryFeeCents) }}</span></div>
            <div v-if="order.discountCents > 0" class="fee-line">
              <span>優惠券抵扣</span>
              <span style="color: #dc2626">-${{ formatYuan(order.discountCents) }}</span>
            </div>
            <div class="fee-line"><span>贈送積分</span><span style="color: #16a34a">+{{ order.earnedPoints }} 分</span></div>
            <div class="fee-line total">
              <span>實付金額（模擬支付）</span>
              <span class="price-text" style="font-size: 18px">${{ formatYuan(order.payableCents) }}</span>
            </div>
          </div>

          <div v-if="order.buyerRemark" class="remark-box">買家備註：{{ order.buyerRemark }}</div>
          <div v-if="order.mockPaymentRef" class="meta-ref">支付流水號：{{ order.mockPaymentRef }}</div>
        </div>
      </div>

      <!-- 退款記錄（如有） -->
      <div v-if="order.refunds.length > 0" class="section-pad">
        <div class="fresh-card card-pad">
          <div class="card-title">退款申請記錄</div>
          <div v-for="r in order.refunds" :key="r.id" class="refund-row">
            <div><strong>{{ r.refundNo }}</strong> · ${{ formatYuan(r.amountCents) }}</div>
            <div style="font-size: 12px; color: #64748b">原因：{{ r.reason }}</div>
            <div style="font-size: 12px; margin-top: 4px">
              狀態：
              <van-tag :type="r.status === 'APPROVED' ? 'success' : r.status === 'REJECTED' ? 'danger' : 'warning'">
                {{ r.status === 'APPROVED' ? '已退款（庫存已回補）' : r.status === 'REJECTED' ? '已駁回' : '等待商家審核' }}
              </van-tag>
            </div>
            <div v-if="r.handleRemark" style="font-size: 12px; color: #475569; margin-top: 4px">
              商家回覆：{{ r.handleRemark }}
            </div>
          </div>
        </div>
      </div>

      <!-- 訂單操作時間軸 -->
      <div class="section-pad">
        <div class="fresh-card card-pad">
          <div class="card-title">訂單操作記錄</div>
          <van-steps direction="vertical" :active="order.logs.length - 1" active-color="#16a34a">
            <van-step v-for="log in order.logs" :key="log.id">
              <div class="log-title">
                {{ ORDER_STATUS_LABEL[log.toStatus] || log.toStatus }}
                <small style="color: #64748b; font-weight: 400">（{{ log.operatorName }}）</small>
              </div>
              <div v-if="log.remark" class="log-remark">{{ log.remark }}</div>
              <div class="log-time">{{ formatTime(log.createdAt) }}</div>
            </van-step>
          </van-steps>
        </div>
      </div>

      <!-- 底部操作按鈕欄 -->
      <div v-if="hasAnyAction" class="detail-actions">
        <van-button
          v-if="order.status === 'PENDING_CONFIRM'"
          round
          plain
          type="danger"
          size="small"
          :loading="acting"
          @click="handleCancel"
        >
          取消訂單（退庫存）
        </van-button>
        <van-button
          v-if="canRequestRefund"
          round
          plain
          type="warning"
          size="small"
          :loading="acting"
          @click="refundDialogVisible = true"
        >
          申請退款
        </van-button>
        <van-button
          v-if="order.status === 'DELIVERING' || order.status === 'READY_FOR_PICKUP'"
          round
          type="primary"
          size="small"
          :loading="acting"
          @click="handleConfirmReceipt"
        >
          確認收貨
        </van-button>
      </div>

      <!-- 退款原因彈窗 -->
      <van-dialog
        v-model:show="refundDialogVisible"
        title="申請退款"
        show-cancel-button
        @confirm="submitRefundRequest"
      >
        <van-field
          v-model="refundReason"
          type="textarea"
          rows="3"
          placeholder="請輸入退款原因（例如：商品缺貨/不想買了/品相問題）"
          style="padding: 12px 16px"
        />
      </van-dialog>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { showConfirmDialog, showFailToast, showSuccessToast } from 'vant';
import {
  FULFILLMENT_LABEL,
  ORDER_STATUS_LABEL,
  formatYuan,
  type OrderDetailDto,
} from '@fresh/shared';
import { apiRequest } from '../api/client';
import { useGuestStore } from '../stores/guest';

const route = useRoute();
const router = useRouter();
const guestStore = useGuestStore();

const loading = ref(true);
const acting = ref(false);
const order = ref<OrderDetailDto | null>(null);
const refundDialogVisible = ref(false);
const refundReason = ref('');

const canRequestRefund = computed(() =>
  Boolean(
    order.value &&
      ['PREPARING', 'DELIVERING', 'READY_FOR_PICKUP', 'COMPLETED'].includes(order.value.status),
  ),
);

const hasAnyAction = computed(() =>
  Boolean(
    order.value &&
      (order.value.status === 'PENDING_CONFIRM' ||
        canRequestRefund.value ||
        order.value.status === 'DELIVERING' ||
        order.value.status === 'READY_FOR_PICKUP'),
  ),
);

function formatTime(iso: string) {
  return new Date(iso).toLocaleString('zh-Hant', { hour12: false });
}

async function loadDetail() {
  loading.value = true;
  try {
    const { data } = await apiRequest<OrderDetailDto>(`/api/v1/orders/${route.params.id}`);
    order.value = data;
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '訂單詳情載入失敗');
  } finally {
    loading.value = false;
  }
}

async function handleCancel() {
  if (!order.value) return;
  try {
    await showConfirmDialog({
      title: '確認取消訂單',
      message: '取消後將自動退回商品庫存、已用優惠券並扣回贈送積分，確定取消嗎？',
    });
  } catch {
    return;
  }
  acting.value = true;
  try {
    const { data } = await apiRequest<OrderDetailDto>(`/api/v1/orders/${order.value.id}/cancel`, {
      method: 'POST',
      body: { reason: '買家主動取消訂單' },
    });
    order.value = data;
    await guestStore.refreshProfile();
    showSuccessToast('訂單已取消，庫存已自動恢復');
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '取消失敗');
  } finally {
    acting.value = false;
  }
}

async function submitRefundRequest() {
  if (!order.value) return;
  if (refundReason.value.trim().length < 2) {
    showFailToast('請簡要填寫退款原因');
    return;
  }
  acting.value = true;
  try {
    const { data } = await apiRequest<OrderDetailDto>(
      `/api/v1/orders/${order.value.id}/refund-request`,
      {
        method: 'POST',
        body: { reason: refundReason.value.trim() },
      },
    );
    order.value = data;
    refundReason.value = '';
    showSuccessToast('退款申請已提交，等待商家處理');
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '申請退款失敗');
  } finally {
    acting.value = false;
  }
}

async function handleConfirmReceipt() {
  if (!order.value) return;
  acting.value = true;
  try {
    const { data } = await apiRequest<OrderDetailDto>(
      `/api/v1/orders/${order.value.id}/confirm-receipt`,
      { method: 'POST' },
    );
    order.value = data;
    showSuccessToast('已確認收貨，感謝您的惠顧！');
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '操作失敗');
  } finally {
    acting.value = false;
  }
}

onMounted(loadDetail);
</script>

<style scoped>
.detail-page {
  padding-bottom: 80px;
}

.status-hero {
  background: var(--jcc-green);
  color: #ffffff;
  padding: 20px 16px;
  border-bottom: 3px solid var(--jcc-gold);
}

.hero-status {
  font-size: 22px;
  font-weight: 800;
}

.hero-sub {
  font-size: 12px;
  opacity: 0.9;
  margin-top: 4px;
}

.hero-next-day {
  margin-top: 10px;
  background: rgba(255, 251, 235, 0.95);
  color: #92400e;
  padding: 6px 10px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
}

.section-pad {
  padding: 10px 12px 0;
}

.pickup-code-card {
  padding: 18px 16px;
  text-align: center;
  border: 1.5px dashed var(--jcc-gold);
  background: var(--jcc-gold-soft);
}

.pickup-label {
  font-size: 12px;
  color: #7d560b;
  font-weight: 700;
}

.pickup-code {
  font-size: 36px;
  font-weight: 900;
  letter-spacing: 6px;
  color: var(--jcc-green);
  margin: 8px 0;
  font-variant-numeric: tabular-nums;
}

.pickup-hint {
  font-size: 12px;
  color: #475569;
}

.card-pad {
  padding: 14px;
}

.card-title {
  font-size: 14px;
  font-weight: 700;
  margin-bottom: 10px;
}

.info-row {
  font-size: 13px;
  color: #334155;
  margin-bottom: 6px;
}

.delivery-box {
  margin-top: 10px;
  padding: 10px;
  background: #f8faf8;
  border-radius: 10px;
  font-size: 12px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.ord-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 0;
}

.item-img {
  width: 52px;
  height: 52px;
  border-radius: 8px;
  object-fit: cover;
}

.item-info {
  flex: 1;
}

.item-name {
  font-size: 13px;
  font-weight: 700;
}

.item-spec {
  font-size: 11px;
  color: #64748b;
  margin-top: 3px;
}

.item-sub {
  font-size: 13px;
  font-weight: 700;
}

.fee-lines {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed #e2e8f0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.fee-line {
  display: flex;
  justify-content: space-between;
  font-size: 13px;
  color: #475569;
}

.fee-line.total {
  margin-top: 4px;
  font-weight: 700;
  color: #18221b;
}

.remark-box {
  margin-top: 10px;
  padding: 8px 10px;
  background: #f8fafc;
  border-radius: 8px;
  font-size: 12px;
  color: #475569;
}

.meta-ref {
  margin-top: 8px;
  font-size: 11px;
  color: #94a3b8;
}

.refund-row {
  padding: 8px 0;
  border-bottom: 1px solid #f1f5f9;
  font-size: 13px;
}

.log-title {
  font-size: 13px;
  font-weight: 700;
}

.log-remark {
  font-size: 12px;
  color: #475569;
  margin-top: 2px;
}

.log-time {
  font-size: 11px;
  color: #94a3b8;
  margin-top: 2px;
}

.detail-actions {
  position: fixed;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 100%;
  max-width: 480px;
  background: #ffffff;
  border-top: 1px solid #e5ece6;
  padding: 10px 14px;
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  z-index: 20;
}
</style>
