<template>
  <AdminLayout>
    <van-tabs v-model:active="activeTab" color="#16a34a" @change="loadData">
      <van-tab title="本地配送管理" name="delivery" />
      <van-tab title="到店自提核銷" name="pickup" />
    </van-tabs>

    <!-- Tab 1: 本地配送管理 -->
    <div v-if="activeTab === 'delivery'" class="tab-body">
      <div class="filter-row">
        <van-button
          v-for="s in deliveryFilters"
          :key="s.val"
          size="mini"
          round
          :type="deliveryStatus === s.val ? 'primary' : 'default'"
          @click="deliveryStatus = s.val; loadDeliveries()"
        >
          {{ s.label }}
        </van-button>
      </div>

      <van-loading v-if="loading" vertical style="padding: 40px 0">載入配送單...</van-loading>
      <van-empty v-else-if="deliveries.length === 0" description="暫無本地配送訂單" />

      <div v-else class="card-list">
        <div v-for="d in deliveries" :key="d.deliveryId" class="fresh-card deliv-card">
          <div class="card-head">
            <div>
              <strong>{{ d.orderNo }}</strong>
              <span v-if="d.isNextDay" class="next-day-badge" style="margin-left: 6px">次日處理</span>
            </div>
            <van-tag :type="d.status === 'DELIVERED' ? 'success' : d.status === 'DELIVERING' ? 'primary' : 'warning'">
              {{ d.status === 'DELIVERED' ? '已簽收' : d.status === 'DELIVERING' ? '配送中' : '待指派配送員' }}
            </van-tag>
          </div>
          <div class="card-lines">
            <div>收貨人：{{ d.contactName }}（{{ d.contactPhone }}）</div>
            <div>地址：<strong>{{ d.deliveryAddress }}</strong></div>
            <div v-if="d.courierName">配送員：{{ d.courierName }}（{{ d.courierPhone }}）</div>
            <div v-if="d.signRemark">簽收備註：{{ d.signRemark }}</div>
          </div>
          <div v-if="d.status !== 'DELIVERED'" class="card-ops">
            <van-button size="mini" type="primary" @click="openAssign(d)">
              {{ d.courierName ? '更新配送 / 簽收' : '填寫配送員並發貨' }}
            </van-button>
          </div>
        </div>
      </div>
    </div>

    <!-- Tab 2: 到店自提核銷 -->
    <div v-else class="tab-body">
      <div class="fresh-card verify-box">
        <h3 style="margin: 0 0 8px">自提碼核銷取貨</h3>
        <p style="font-size: 12px; color: #64748b; margin: 0 0 12px">
          輸入顧客出示的 6 位自提碼，系統自動核銷並將訂單標記為「已完成」。
        </p>
        <div class="verify-row">
          <van-field
            v-model="pickupCodeInput"
            placeholder="請輸入 6 位自提碼"
            maxlength="8"
            style="border: 1px solid #dbe5dd; border-radius: 10px"
          />
          <van-button type="primary" :loading="verifying" @click="verifyPickup">立即核銷</van-button>
        </div>
      </div>

      <div class="sub-section-title">待自提 / 備貨中自提訂單</div>
      <van-empty v-if="pickupOrders.length === 0" description="目前沒有待自提訂單" />
      <div v-else class="card-list">
        <div v-for="ord in pickupOrders" :key="ord.id" class="fresh-card deliv-card">
          <div class="card-head">
            <strong>{{ ord.orderNo }}</strong>
            <van-tag :type="ord.status === 'READY_FOR_PICKUP' ? 'success' : 'warning'">
              {{ ORDER_STATUS_LABEL[ord.status] }}
            </van-tag>
          </div>
          <div class="card-lines">
            <div>取貨人：{{ ord.contactName }}（{{ ord.contactPhone }}）</div>
            <div>自提碼：<strong style="font-size: 16px; color: #15803d">{{ ord.pickupCode }}</strong></div>
          </div>
          <div class="card-ops">
            <van-button
              v-if="ord.status === 'PREPARING'"
              size="mini"
              plain
              type="primary"
              @click="markReadyForPickup(ord.id)"
            >
              標記待自提
            </van-button>
            <van-button
              v-if="ord.pickupCode && (ord.status === 'READY_FOR_PICKUP' || ord.status === 'PREPARING')"
              size="mini"
              type="primary"
              @click="pickupCodeInput = ord.pickupCode; verifyPickup()"
            >
              一鍵核銷
            </van-button>
          </div>
        </div>
      </div>
    </div>

    <!-- 指派配送員與簽收彈窗 -->
    <van-popup
      v-model:show="assignVisible"
      position="bottom"
      round
      closeable
      :style="{ maxWidth: '520px', margin: '0 auto', left: 0, right: 0 }"
    >
      <div style="padding: 18px 16px 24px">
        <h3 style="margin: 0 0 12px">配送員與狀態更新</h3>
        <van-field v-model="assignForm.courierName" label="配送員" placeholder="如：陳師傅" required />
        <van-field v-model="assignForm.courierPhone" label="電話" placeholder="如：13800138088" required />
        <van-cell title="配送狀態">
          <template #value>
            <select v-model="assignForm.status" class="select-box">
              <option value="DELIVERING">配送中（發貨）</option>
              <option value="DELIVERED">已簽收（自動結單）</option>
            </select>
          </template>
        </van-cell>
        <van-field v-model="assignForm.signRemark" label="簽收備註" placeholder="可選：已交本人 / 放物業前台" />
        <van-button block round type="primary" :loading="savingAssign" style="margin-top: 14px" @click="submitAssign">
          確認更新配送狀態
        </van-button>
      </div>
    </van-popup>
  </AdminLayout>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { showFailToast, showSuccessToast } from 'vant';
import {
  ORDER_STATUS_LABEL,
  type AdminDeliveryItemDto,
  type DeliveryStatus,
  type OrderDetailDto,
  type OrderListItemDto,
} from '@fresh/shared';
import AdminLayout from '../../components/AdminLayout.vue';
import { adminRequest } from '../../stores/admin';

const route = useRoute();
const activeTab = ref<'delivery' | 'pickup'>(route.query.tab === 'pickup' ? 'pickup' : 'delivery');
const loading = ref(false);
const deliveryStatus = ref<string>('ALL');
const deliveries = ref<AdminDeliveryItemDto[]>([]);
const pickupOrders = ref<OrderListItemDto[]>([]);

const pickupCodeInput = ref('');
const verifying = ref(false);

const assignVisible = ref(false);
const savingAssign = ref(false);
const activeOrderId = ref<number | null>(null);
const assignForm = reactive<{
  courierName: string;
  courierPhone: string;
  status: DeliveryStatus;
  signRemark: string;
}>({
  courierName: '張師傅（社區專送）',
  courierPhone: '13800138099',
  status: 'DELIVERING',
  signRemark: '',
});

const deliveryFilters = [
  { label: '全部', val: 'ALL' },
  { label: '待指派', val: 'UNASSIGNED' },
  { label: '配送中', val: 'DELIVERING' },
  { label: '已簽收', val: 'DELIVERED' },
];

async function loadDeliveries() {
  loading.value = true;
  try {
    const { data } = await adminRequest<AdminDeliveryItemDto[]>('/api/v1/admin/deliveries', {
      query: { status: deliveryStatus.value },
    });
    deliveries.value = data;
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '載入配送單失敗');
  } finally {
    loading.value = false;
  }
}

async function loadPickupOrders() {
  loading.value = true;
  try {
    const { data } = await adminRequest<OrderListItemDto[]>('/api/v1/admin/orders', {
      query: { fulfillmentType: 'PICKUP', pageSize: 50 },
    });
    pickupOrders.value = data.filter((o) => ['PENDING_CONFIRM', 'PREPARING', 'READY_FOR_PICKUP'].includes(o.status));
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '載入自提訂單失敗');
  } finally {
    loading.value = false;
  }
}

function loadData() {
  if (activeTab.value === 'delivery') {
    loadDeliveries();
  } else {
    loadPickupOrders();
  }
}

function openAssign(d: AdminDeliveryItemDto) {
  activeOrderId.value = d.orderId;
  assignForm.courierName = d.courierName || '張師傅（社區專送）';
  assignForm.courierPhone = d.courierPhone || '13800138099';
  assignForm.status = d.status === 'DELIVERING' ? 'DELIVERED' : 'DELIVERING';
  assignForm.signRemark = d.signRemark || '';
  assignVisible.value = true;
}

async function submitAssign() {
  if (!activeOrderId.value) return;
  savingAssign.value = true;
  try {
    await adminRequest(`/api/v1/admin/orders/${activeOrderId.value}/delivery`, {
      method: 'PATCH',
      body: { ...assignForm },
    });
    assignVisible.value = false;
    showSuccessToast('配送資訊已更新');
    await loadDeliveries();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '更新失敗');
  } finally {
    savingAssign.value = false;
  }
}

async function markReadyForPickup(orderId: number) {
  try {
    await adminRequest(`/api/v1/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      body: { action: 'READY_FOR_PICKUP' },
    });
    showSuccessToast('已標記為待自提');
    await loadPickupOrders();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '操作失敗');
  }
}

async function verifyPickup() {
  if (!pickupCodeInput.value.trim()) {
    showFailToast('請輸入自提碼');
    return;
  }
  verifying.value = true;
  try {
    const { data } = await adminRequest<OrderDetailDto>('/api/v1/admin/pickup/verify', {
      method: 'POST',
      body: { pickupCode: pickupCodeInput.value.trim() },
    });
    pickupCodeInput.value = '';
    showSuccessToast(`核銷成功！訂單 ${data.orderNo} 已完成`);
    await loadPickupOrders();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '核銷失敗');
  } finally {
    verifying.value = false;
  }
}

onMounted(loadData);
</script>

<style scoped>
.tab-body {
  padding-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.filter-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.card-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.deliv-card {
  padding: 14px;
}

.card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 8px;
  border-bottom: 1px solid #f1f5f9;
}

.card-lines {
  margin-top: 8px;
  font-size: 13px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.card-ops {
  margin-top: 10px;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.verify-box {
  padding: 16px;
}

.verify-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.sub-section-title {
  font-size: 14px;
  font-weight: 700;
  color: #334155;
}

.select-box {
  height: 30px;
  border: 1px solid #dbe5dd;
  border-radius: 6px;
  padding: 0 8px;
}
</style>
