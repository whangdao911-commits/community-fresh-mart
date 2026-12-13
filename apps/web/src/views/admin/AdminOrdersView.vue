<template>
  <AdminLayout>
    <div class="orders-admin">
      <!-- 篩選區 -->
      <div class="fresh-card filter-bar">
        <van-search
          v-model="keyword"
          placeholder="搜訂單號或買家手機號"
          shape="round"
          @search="loadOrders"
          @clear="loadOrders"
        />
        <div class="filter-controls">
          <select v-model="statusFilter" class="select-box" @change="loadOrders">
            <option value="ALL">全部狀態</option>
            <option value="PENDING_CONFIRM">待確認</option>
            <option value="PREPARING">備貨中</option>
            <option value="DELIVERING">配送中</option>
            <option value="READY_FOR_PICKUP">待自提</option>
            <option value="COMPLETED">已完成</option>
            <option value="REFUND_REQUESTED">退款審核中</option>
            <option value="REFUNDED">已退款</option>
            <option value="CANCELLED">已取消</option>
          </select>

          <select v-model="fulfillFilter" class="select-box" @change="loadOrders">
            <option value="ALL">全部履約方式</option>
            <option value="DELIVERY">本地配送</option>
            <option value="PICKUP">到店自提</option>
          </select>

          <label class="chk-label">
            <input v-model="onlyNextDay" type="checkbox" @change="loadOrders" />
            <span>僅看次日處理</span>
          </label>

          <van-button size="small" type="primary" @click="loadOrders">查詢</van-button>
        </div>
      </div>

      <!-- 訂單列表 -->
      <van-loading v-if="loading" vertical style="padding: 40px 0">載入訂單...</van-loading>
      <van-empty v-else-if="orders.length === 0" description="暫無符合條件的訂單" />

      <div v-else class="order-cards">
        <div v-for="ord in orders" :key="ord.id" class="fresh-card ord-card">
          <div class="ord-top">
            <div class="ord-left">
              <van-tag plain type="primary">{{ FULFILLMENT_LABEL[ord.fulfillmentType] }}</van-tag>
              <strong>{{ ord.orderNo }}</strong>
              <span v-if="ord.isNextDay" class="next-day-badge">次日處理 {{ ord.scheduledDate }}</span>
            </div>
            <van-tag :type="statusTagType(ord.status)">{{ ORDER_STATUS_LABEL[ord.status] }}</van-tag>
          </div>

          <div class="ord-mid">
            <div>顧客：{{ ord.contactName }}（{{ ord.contactPhone }}）</div>
            <div v-if="ord.pickupCode">自提碼：<strong style="color: #15803d">{{ ord.pickupCode }}</strong></div>
            <div>共 {{ ord.itemCount }} 件 · 實付 <strong class="price-text">¥{{ formatYuan(ord.payableCents) }}</strong></div>
            <div class="mini-items">
              <span v-for="it in ord.itemsPreview" :key="it.id">
                {{ it.productName }}({{ it.specName }})×{{ it.quantity }}
              </span>
            </div>
          </div>

          <div class="ord-actions">
            <van-button size="mini" plain type="default" @click="openDetail(ord.id)">詳情/日誌</van-button>
            <van-button
              v-if="ord.status === 'PENDING_CONFIRM'"
              size="mini"
              type="primary"
              @click="quickStatus(ord.id, 'CONFIRM')"
            >
              確認接單→備貨
            </van-button>
            <van-button
              v-if="ord.status === 'PREPARING' && ord.fulfillmentType === 'PICKUP'"
              size="mini"
              type="success"
              @click="quickStatus(ord.id, 'READY_FOR_PICKUP')"
            >
              備貨完成→待自提
            </van-button>
            <van-button
              v-if="ord.status === 'PREPARING' && ord.fulfillmentType === 'DELIVERY'"
              size="mini"
              type="warning"
              @click="router.push('/admin/deliveries')"
            >
              前往指派配送
            </van-button>
            <van-button size="mini" plain type="danger" @click="openDeleteModal(ord.id, ord.orderNo)">
              刪除訂單
            </van-button>
          </div>
        </div>
      </div>

      <!-- 訂單詳情、備註、退款與操作記錄彈窗 -->
      <van-popup
        v-model:show="detailVisible"
        position="bottom"
        round
        closeable
        :style="{ maxHeight: '88vh', maxWidth: '720px', margin: '0 auto', left: 0, right: 0 }"
      >
        <div v-if="activeOrder" class="detail-drawer">
          <h3 style="margin: 0 0 8px">訂單詳情 · {{ activeOrder.orderNo }}</h3>
          <div class="detail-badges">
            <van-tag :type="statusTagType(activeOrder.status)">{{ ORDER_STATUS_LABEL[activeOrder.status] }}</van-tag>
            <van-tag plain type="primary">{{ FULFILLMENT_LABEL[activeOrder.fulfillmentType] }}</van-tag>
            <span v-if="activeOrder.isNextDay" class="next-day-badge">
              次日處理（{{ activeOrder.scheduledDate }}）
            </span>
          </div>

          <div class="info-block">
            <div>顧客：{{ activeOrder.contactName }}（{{ activeOrder.contactPhone }}）</div>
            <div v-if="activeOrder.deliveryAddress">地址：{{ activeOrder.deliveryAddress }}</div>
            <div v-if="activeOrder.pickupCode">自提碼：<strong>{{ activeOrder.pickupCode }}</strong></div>
            <div v-if="activeOrder.buyerRemark">買家備註：{{ activeOrder.buyerRemark }}</div>
            <div>
              商品 ¥{{ formatYuan(activeOrder.itemsTotalCents) }} + 運費 ¥{{ formatYuan(activeOrder.deliveryFeeCents) }} - 優惠 ¥{{ formatYuan(activeOrder.discountCents) }} =
              <strong class="price-text">實付 ¥{{ formatYuan(activeOrder.payableCents) }}</strong>
            </div>
          </div>

          <div class="info-block">
            <div class="sub-head">商品明細</div>
            <div v-for="i in activeOrder.items" :key="i.id" class="item-line">
              <span>{{ i.productName }}（{{ i.specName }}）× {{ i.quantity }}</span>
              <span>¥{{ formatYuan(i.subtotalCents) }}</span>
            </div>
          </div>

          <!-- 商家備註 -->
          <div class="info-block">
            <div class="sub-head">商家內部備註</div>
            <div style="display: flex; gap: 8px">
              <van-field v-model="sellerRemarkInput" placeholder="輸入商家備註..." style="padding: 6px 8px; background: #fff; border: 1px solid #e2e8f0; border-radius: 8px" />
              <van-button size="small" type="primary" @click="saveSellerRemark">保存</van-button>
            </div>
          </div>

          <!-- 老闆退款處理區 -->
          <div v-if="adminStore.isOwner" class="info-block">
            <div class="sub-head">退款處理（老闆權限，通過自動恢復庫存）</div>
            <div v-for="rf in activeOrder.refunds" :key="rf.id" class="rf-inline">
              <div>{{ rf.refundNo }} · {{ rf.reason }}（{{ rf.status }}）</div>
              <div v-if="rf.status === 'PENDING'" style="display: flex; gap: 8px; margin-top: 6px">
                <van-button size="mini" type="primary" @click="approveRefund(rf.id)">同意退款並回補庫存</van-button>
                <van-button size="mini" plain type="danger" @click="rejectRefund(rf.id)">駁回申請</van-button>
              </div>
            </div>
            <van-button
              v-if="!['CANCELLED', 'REFUNDED', 'REFUND_REQUESTED'].includes(activeOrder.status)"
              size="small"
              plain
              type="danger"
              style="margin-top: 8px"
              @click="directRefund(activeOrder.id)"
            >
              老闆主動發起全額退款（自動恢復庫存）
            </van-button>
          </div>

          <!-- 操作記錄 -->
          <div class="info-block">
            <div class="sub-head">完整操作審計記錄</div>
            <div v-for="log in activeOrder.logs" :key="log.id" class="log-item">
              <div>
                <strong>{{ ORDER_STATUS_LABEL[log.toStatus] || log.toStatus }}</strong>
                <small style="color: #64748b"> · {{ log.operatorName }}（{{ log.operatorRole }}）</small>
              </div>
              <div v-if="log.remark" style="font-size: 12px; color: #334155">{{ log.remark }}</div>
              <div style="font-size: 11px; color: #94a3b8">{{ formatTime(log.createdAt) }}</div>
            </div>
          </div>

          <div style="margin-top: 14px; display: flex; justify-content: flex-end">
            <van-button
              size="small"
              plain
              type="danger"
              @click="openDeleteModal(activeOrder.id, activeOrder.orderNo)"
            >
              刪除該筆訂單（需輸入驗證碼）
            </van-button>
          </div>
        </div>
      </van-popup>

      <!-- 刪除訂單驗證碼確認彈窗 -->
      <van-dialog
        v-model:show="deleteDialogVisible"
        title="刪除訂單安全驗證"
        show-cancel-button
        confirm-button-text="確認刪除"
        confirm-button-color="#c5362a"
        :before-close="handleDeleteBeforeClose"
      >
        <div style="padding: 12px 16px">
          <p style="margin: 0 0 10px; font-size: 13px; color: #475569; line-height: 1.5">
            即將永久刪除訂單 <strong>{{ deleteTargetOrderNo }}</strong>，刪除後無法復原。請輸入 4 位操作驗證碼以繼續：
          </p>
          <van-field
            v-model="deleteVerifyCode"
            type="digit"
            maxlength="4"
            placeholder="請輸入驗證碼"
            style="border: 1px solid #dbe5dd; border-radius: 8px"
          />
        </div>
      </van-dialog>
    </div>
  </AdminLayout>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { showConfirmDialog, showFailToast, showSuccessToast } from 'vant';
import {
  FULFILLMENT_LABEL,
  ORDER_STATUS_LABEL,
  formatYuan,
  type OrderDetailDto,
  type OrderListItemDto,
  type OrderStatus,
} from '@fresh/shared';
import AdminLayout from '../../components/AdminLayout.vue';
import { adminRequest, useAdminStore } from '../../stores/admin';

const route = useRoute();
const router = useRouter();
const adminStore = useAdminStore();

const loading = ref(true);
const orders = ref<OrderListItemDto[]>([]);
const keyword = ref('');
const statusFilter = ref<string>((route.query.status as string) || 'ALL');
const fulfillFilter = ref<string>('ALL');
const onlyNextDay = ref(false);

const detailVisible = ref(false);
const activeOrder = ref<OrderDetailDto | null>(null);
const sellerRemarkInput = ref('');

const deleteDialogVisible = ref(false);
const deleteTargetOrderId = ref<number | null>(null);
const deleteTargetOrderNo = ref('');
const deleteVerifyCode = ref('');

function statusTagType(s: OrderStatus) {
  if (s === 'COMPLETED') return 'success';
  if (s === 'PENDING_CONFIRM' || s === 'REFUND_REQUESTED') return 'warning';
  if (s === 'CANCELLED' || s === 'REFUNDED') return 'danger';
  return 'primary';
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleString('zh-Hant', { hour12: false });
}

async function loadOrders() {
  loading.value = true;
  try {
    const q = keyword.value.trim();
    const isPhone = /^\d{6,15}$/.test(q);
    const { data } = await adminRequest<OrderListItemDto[]>('/api/v1/admin/orders', {
      query: {
        orderNo: q && !isPhone ? q : undefined,
        phone: q && isPhone ? q : undefined,
        status: statusFilter.value,
        fulfillmentType: fulfillFilter.value,
        isNextDay: onlyNextDay.value ? 'true' : undefined,
        pageSize: 50,
      },
    });
    orders.value = data;
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '載入訂單失敗');
  } finally {
    loading.value = false;
  }
}

async function openDetail(id: number) {
  try {
    const { data } = await adminRequest<OrderDetailDto>(`/api/v1/admin/orders/${id}`);
    activeOrder.value = data;
    sellerRemarkInput.value = data.sellerRemark ?? '';
    detailVisible.value = true;
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '無法讀取訂單詳情');
  }
}

async function quickStatus(orderId: number, action: 'CONFIRM' | 'READY_FOR_PICKUP' | 'COMPLETE') {
  try {
    await adminRequest(`/api/v1/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      body: { action },
    });
    showSuccessToast('訂單狀態已更新');
    await loadOrders();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '操作失敗');
  }
}

async function saveSellerRemark() {
  if (!activeOrder.value) return;
  try {
    const { data } = await adminRequest<OrderDetailDto>(
      `/api/v1/admin/orders/${activeOrder.value.id}/remark`,
      {
        method: 'PATCH',
        body: { sellerRemark: sellerRemarkInput.value },
      },
    );
    activeOrder.value = data;
    showSuccessToast('商家備註已保存');
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '保存失敗');
  }
}

async function approveRefund(refundId: number) {
  try {
    await showConfirmDialog({ title: '同意退款', message: '確認退款並自動恢復對應商品庫存嗎？' });
    const { data } = await adminRequest<OrderDetailDto>(`/api/v1/admin/refunds/${refundId}/approve`, {
      method: 'POST',
      body: {},
    });
    activeOrder.value = data;
    showSuccessToast('已同意退款並恢復庫存');
    await loadOrders();
  } catch (err) {
    if (err instanceof Error) showFailToast(err.message);
  }
}

async function rejectRefund(refundId: number) {
  const remark = window.prompt('請輸入駁回說明：', '已確認無異常');
  if (!remark) return;
  try {
    const { data } = await adminRequest<OrderDetailDto>(`/api/v1/admin/refunds/${refundId}/reject`, {
      method: 'POST',
      body: { handleRemark: remark },
    });
    activeOrder.value = data;
    showSuccessToast('已駁回退款');
    await loadOrders();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '操作失敗');
  }
}

async function directRefund(orderId: number) {
  const reason = window.prompt('請輸入主動退款原因：', '協商退款');
  if (!reason) return;
  try {
    const { data } = await adminRequest<OrderDetailDto>(`/api/v1/admin/orders/${orderId}/refund`, {
      method: 'POST',
      body: { reason },
    });
    activeOrder.value = data;
    showSuccessToast('已完成退款並恢復庫存');
    await loadOrders();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '退款失敗');
  }
}

function openDeleteModal(orderId: number, orderNo: string) {
  deleteTargetOrderId.value = orderId;
  deleteTargetOrderNo.value = orderNo;
  deleteVerifyCode.value = '';
  deleteDialogVisible.value = true;
}

async function handleDeleteBeforeClose(action: string): Promise<boolean> {
  if (action !== 'confirm') return true;
  if (!deleteTargetOrderId.value) return true;
  const code = deleteVerifyCode.value.trim();
  if (!code) {
    showFailToast('請輸入刪除驗證碼');
    return false;
  }
  try {
    await adminRequest(`/api/v1/admin/orders/${deleteTargetOrderId.value}`, {
      method: 'DELETE',
      body: { verifyCode: code },
    });
    showSuccessToast(`訂單 ${deleteTargetOrderNo.value} 已刪除`);
    if (activeOrder.value?.id === deleteTargetOrderId.value) {
      detailVisible.value = false;
      activeOrder.value = null;
    }
    await loadOrders();
    return true;
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '刪除失敗');
    return false;
  }
}

onMounted(loadOrders);
</script>

<style scoped>
.orders-admin {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.filter-bar {
  padding-bottom: 12px;
}

.filter-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  padding: 0 12px;
}

.select-box {
  height: 32px;
  border: 1px solid #dbe5dd;
  border-radius: 8px;
  padding: 0 8px;
  background: #ffffff;
  font-size: 12px;
}

.chk-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
}

.order-cards {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ord-card {
  padding: 14px;
}

.ord-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding-bottom: 8px;
  border-bottom: 1px solid #f1f5f9;
}

.ord-left {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 13px;
}

.ord-mid {
  margin-top: 8px;
  font-size: 13px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.mini-items {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
  color: #64748b;
}

.ord-actions {
  margin-top: 10px;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}

.detail-drawer {
  padding: 18px 16px 28px;
  overflow-y: auto;
  max-height: 85vh;
}

.detail-badges {
  display: flex;
  gap: 6px;
  align-items: center;
  margin-bottom: 12px;
}

.info-block {
  background: #f8faf8;
  border-radius: 10px;
  padding: 12px;
  margin-bottom: 10px;
  font-size: 13px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.sub-head {
  font-weight: 700;
  color: #15803d;
  margin-bottom: 4px;
}

.item-line {
  display: flex;
  justify-content: space-between;
}

.rf-inline {
  padding: 6px 0;
  border-bottom: 1px dashed #e2e8f0;
}

.log-item {
  padding: 6px 0;
  border-bottom: 1px solid #eef2ef;
}
</style>
