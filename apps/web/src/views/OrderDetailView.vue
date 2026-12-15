<template>
  <div class="detail-page">
    <van-nav-bar title="订单详情" left-arrow fixed placeholder @click-left="router.back()" />

    <van-loading v-if="loading" vertical style="padding: 60px 0">加载订单详情...</van-loading>

    <template v-else-if="order">
      <!-- 顶部状态横幅 -->
      <div class="status-hero">
        <div class="hero-status">{{ ORDER_STATUS_LABEL[order.status] }}</div>
        <div class="hero-sub">
          {{ FULFILLMENT_LABEL[order.fulfillmentType] }} · 订单号 {{ order.orderNo }}
        </div>
        <div v-if="order.isNextDay" class="hero-next-day">
          <van-icon name="clock-o" /> 非营业时间下单，已标记「次日处理」（预计 {{ order.scheduledDate }}）
        </div>
      </div>

      <!-- 到店自提码卡片 -->
      <div v-if="order.fulfillmentType === 'PICKUP' && order.pickupCode" class="section-pad">
        <div class="fresh-card pickup-code-card">
          <div class="pickup-label">到店自提核销码</div>
          <div class="pickup-code">{{ order.pickupCode }}</div>
          <div class="pickup-hint">
            <template v-if="order.pickupVerifiedAt">
              已于 {{ formatTime(order.pickupVerifiedAt) }} 完成核销取货
            </template>
            <template v-else>
              请于备货完成后，向店员出示此 6 位自提码快速取货
            </template>
          </div>
        </div>
      </div>

      <!-- 本地配送信息卡片 -->
      <div v-if="order.fulfillmentType === 'DELIVERY'" class="section-pad">
        <div class="fresh-card card-pad">
          <div class="card-title">配送信息</div>
          <div class="info-row"><span>收货人：</span><strong>{{ order.contactName }}（{{ order.contactPhone }}）</strong></div>
          <div class="info-row"><span>收货地址：</span><span>{{ order.deliveryAddress }}</span></div>
          <div v-if="order.delivery" class="delivery-box">
            <div>
              配送状态：
              <van-tag type="primary" plain>
                {{
                  order.delivery.status === 'DELIVERED'
                    ? '已签收'
                    : order.delivery.status === 'DELIVERING'
                      ? '配送中'
                      : '待指派配送员'
                }}
              </van-tag>
            </div>
            <div v-if="order.delivery.courierName">
              配送员：{{ order.delivery.courierName }}（{{ order.delivery.courierPhone }}）
            </div>
            <div v-if="order.delivery.signRemark">签收备注：{{ order.delivery.signRemark }}</div>
          </div>
        </div>
      </div>

      <!-- 商品与费用明细 -->
      <div class="section-pad">
        <div class="fresh-card card-pad">
          <div class="card-title">商品与费用明细</div>
          <div v-for="item in order.items" :key="item.id" class="ord-item">
            <img :src="item.coverImage" :alt="item.productName" class="item-img" />
            <div class="item-info">
              <div class="item-name">{{ item.productName }}</div>
              <div class="item-spec">{{ item.specName }} · ${{ formatYuan(item.unitPriceCents) }} × {{ item.quantity }}</div>
            </div>
            <div class="item-sub">${{ formatYuan(item.subtotalCents) }}</div>
          </div>

          <div class="fee-lines">
            <div class="fee-line"><span>商品小计</span><span>${{ formatYuan(order.itemsTotalCents) }}</span></div>
            <div class="fee-line"><span>运费</span><span>${{ formatYuan(order.deliveryFeeCents) }}</span></div>
            <div v-if="order.discountCents > 0" class="fee-line">
              <span>优惠券抵扣</span>
              <span style="color: #dc2626">-${{ formatYuan(order.discountCents) }}</span>
            </div>
            <div class="fee-line"><span>赠送积分</span><span style="color: #0071e3">+{{ order.earnedPoints }} 分</span></div>
            <div class="fee-line total">
              <span>实付金额（模拟支付）</span>
              <span class="price-text" style="font-size: 18px">${{ formatYuan(order.payableCents) }}</span>
            </div>
          </div>

          <div v-if="order.buyerRemark" class="remark-box">买家备注：{{ order.buyerRemark }}</div>
          <div v-if="order.mockPaymentRef" class="meta-ref">支付流水号：{{ order.mockPaymentRef }}</div>
        </div>
      </div>

      <!-- 退款记录（如有） -->
      <div v-if="order.refunds.length > 0" class="section-pad">
        <div class="fresh-card card-pad">
          <div class="card-title">退款申请记录</div>
          <div v-for="r in order.refunds" :key="r.id" class="refund-row">
            <div><strong>{{ r.refundNo }}</strong> · ${{ formatYuan(r.amountCents) }}</div>
            <div style="font-size: 12px; color: #64748b">原因：{{ r.reason }}</div>
            <div style="font-size: 12px; margin-top: 4px">
              状态：
              <van-tag :type="r.status === 'APPROVED' ? 'success' : r.status === 'REJECTED' ? 'danger' : 'warning'">
                {{ r.status === 'APPROVED' ? '已退款（库存已回补）' : r.status === 'REJECTED' ? '已驳回' : '等待商家审核' }}
              </van-tag>
            </div>
            <div v-if="r.handleRemark" style="font-size: 12px; color: #475569; margin-top: 4px">
              商家回覆：{{ r.handleRemark }}
            </div>
          </div>
        </div>
      </div>

      <!-- 订单操作时间轴 -->
      <div class="section-pad">
        <div class="fresh-card card-pad">
          <div class="card-title">订单操作记录</div>
          <van-steps direction="vertical" :active="order.logs.length - 1" active-color="#0071e3">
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

      <!-- 底部操作按钮栏 -->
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
          取消订单（退库存）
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
          申请退款
        </van-button>
        <van-button
          v-if="order.status === 'DELIVERING' || order.status === 'READY_FOR_PICKUP'"
          round
          type="primary"
          size="small"
          :loading="acting"
          @click="handleConfirmReceipt"
        >
          确认收货
        </van-button>
      </div>

      <!-- 退款原因弹窗 -->
      <van-dialog
        v-model:show="refundDialogVisible"
        title="申请退款"
        show-cancel-button
        @confirm="submitRefundRequest"
      >
        <van-field
          v-model="refundReason"
          type="textarea"
          rows="3"
          placeholder="请输入退款原因（例如：商品缺货/不想买了/品相问题）"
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
  return new Date(iso).toLocaleString('zh-CN', { hour12: false });
}

async function loadDetail() {
  loading.value = true;
  try {
    const { data } = await apiRequest<OrderDetailDto>(`/api/v1/orders/${route.params.id}`);
    order.value = data;
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '订单详情加载失败');
  } finally {
    loading.value = false;
  }
}

async function handleCancel() {
  if (!order.value) return;
  try {
    await showConfirmDialog({
      title: '确认取消订单',
      message: '取消后将自动退回商品库存、已用优惠券并扣回赠送积分，确定取消吗？',
    });
  } catch {
    return;
  }
  acting.value = true;
  try {
    const { data } = await apiRequest<OrderDetailDto>(`/api/v1/orders/${order.value.id}/cancel`, {
      method: 'POST',
      body: { reason: '买家主动取消订单' },
    });
    order.value = data;
    await guestStore.refreshProfile();
    showSuccessToast('订单已取消，库存已自动恢复');
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '取消失败');
  } finally {
    acting.value = false;
  }
}

async function submitRefundRequest() {
  if (!order.value) return;
  if (refundReason.value.trim().length < 2) {
    showFailToast('请简要填写退款原因');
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
    showSuccessToast('退款申请已提交，等待商家处理');
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '申请退款失败');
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
    showSuccessToast('已确认收货，感谢您的惠顾！');
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '操作失败');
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
  background: var(--grad-dark);
  color: #ffffff;
  padding: 24px 18px;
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
  padding: 22px 18px;
  text-align: center;
  background: var(--surface);
  border-radius: var(--r-hero);
  box-shadow: var(--sh-panel);
}

.pickup-label {
  display: inline-block;
  font-size: 12px;
  color: var(--accent);
  background: var(--accent-tint);
  padding: 3px 12px;
  border-radius: var(--r-pill);
  font-weight: 600;
}

.pickup-code {
  font-size: 40px;
  font-weight: 700;
  letter-spacing: 8px;
  color: var(--text);
  margin: 12px 0 8px;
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
  left: 0;
  right: 0;
  margin: 0 auto;
  width: 100%;
  max-width: 480px;
  background: #ffffff;
  border-top: 1px solid #e5ece6;
  padding: 10px 14px calc(10px + env(safe-area-inset-bottom, 0px));
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  z-index: 20;
}
</style>
