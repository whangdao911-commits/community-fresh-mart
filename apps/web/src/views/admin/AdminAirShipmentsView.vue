<template>
  <AdminLayout>
    <div class="air-admin">
      <header class="air-head">
        <div>
          <h1>空运管理</h1>
          <p class="air-sub">录入并管理客户空运包裹信息，买家可在前台「我的 → 空运查询」按手机号自助查询</p>
        </div>
        <van-button type="primary" size="small" round @click="openCreate">+ 录入空运信息</van-button>
      </header>

      <!-- 概览统计 -->
      <section class="air-kpi-grid">
        <div class="fresh-card air-kpi">
          <div class="k-label">空运总单数</div>
          <div class="k-val tabular-num">{{ shipments.length }}</div>
        </div>
        <div class="fresh-card air-kpi">
          <div class="k-label">已入仓 / 空运中</div>
          <div class="k-val tabular-num">{{ inProgressCount }}</div>
        </div>
        <div class="fresh-card air-kpi">
          <div class="k-label">已到货 / 签收</div>
          <div class="k-val tabular-num">{{ arrivedCount }}</div>
        </div>
        <div class="fresh-card air-kpi">
          <div class="k-label">当前列表总运费</div>
          <div class="k-val price-text tabular-num">${{ formatYuan(totalFreightCents) }}</div>
        </div>
      </section>

      <!-- 搜索与筛选 -->
      <div class="fresh-card filter-card">
        <van-search
          v-model="keyword"
          placeholder="搜索空运订单号或客户手机号"
          shape="round"
          @search="loadShipments"
          @clear="loadShipments"
        />
        <div class="filter-row">
          <van-button
            v-for="s in statusFilters"
            :key="s.val"
            size="mini"
            round
            :type="statusFilter === s.val ? 'primary' : 'default'"
            @click="statusFilter = s.val; loadShipments()"
          >
            {{ s.label }}
          </van-button>
        </div>
      </div>

      <!-- 列表 -->
      <van-loading v-if="loading" vertical style="padding: 40px 0">加载空运记录...</van-loading>
      <van-empty v-else-if="shipments.length === 0" description="暂无空运记录，点击右上角录入第一笔空运单" />

      <div v-else class="air-list">
        <div v-for="item in shipments" :key="item.id" class="fresh-card air-card">
          <div class="card-top">
            <div class="card-no">
              <strong class="tabular-num">{{ item.trackingNo }}</strong>
              <van-tag :type="statusTagType(item.status)">
                {{ AIR_SHIPMENT_STATUS_LABEL[item.status] }}
              </van-tag>
            </div>
            <div class="price-text tabular-num" style="font-size: 16px">
              ${{ formatYuan(item.freightCents) }}
            </div>
          </div>

          <div class="card-grid tabular-num">
            <div><span class="lbl">手机号：</span><strong>{{ item.phone }}</strong></div>
            <div><span class="lbl">重量：</span><strong>{{ formatWeight(item.weightKg) }}</strong></div>
            <div><span class="lbl">入仓时间：</span>{{ item.warehouseInAt }}</div>
            <div>
              <span class="lbl">到货时间：</span>
              <span :class="{ pending: !item.arrivalAt }">{{ item.arrivalAt || '尚未到货' }}</span>
            </div>
          </div>

          <div v-if="item.remark" class="card-remark">备注：{{ item.remark }}</div>

          <div class="card-ops">
            <span class="op-meta" v-if="item.createdBy">录入人：{{ item.createdBy }}</span>
            <div style="display: flex; gap: 6px; margin-left: auto">
              <van-button size="mini" plain type="primary" @click="openEdit(item)">编辑</van-button>
              <van-button
                v-if="adminStore.isOwner"
                size="mini"
                plain
                type="danger"
                @click="removeShipment(item)"
              >
                删除
              </van-button>
            </div>
          </div>
        </div>
      </div>

      <!-- 录入 / 编辑空运弹窗 -->
      <van-popup
        v-model:show="formVisible"
        position="bottom"
        round
        closeable
        :style="{ maxHeight: '88vh', maxWidth: '560px', margin: '0 auto', left: 0, right: 0 }"
      >
        <div class="form-drawer">
          <h3 style="margin: 0 0 12px">{{ editingId ? '编辑空运信息' : '录入空运信息' }}</h3>

          <van-field v-model="form.trackingNo" label="订单号" placeholder="如 AIR20261226001" required />
          <van-field v-model="form.phone" label="手机号" type="tel" placeholder="客户手机号（前台查询凭据）" required />
          <van-field
            v-model="form.warehouseInAt"
            label="入仓时间"
            placeholder="如 2026-12-26 14:30"
            required
          />
          <van-field
            v-model="form.weightKg"
            label="重量(kg)"
            placeholder="如 3.5"
            required
          />
          <van-field
            v-model.number="form.freightYuan"
            type="number"
            step="0.01"
            label="运费($)"
            placeholder="如 28.50"
            required
          />
          <van-field
            v-model="form.arrivalAt"
            label="到货时间"
            placeholder="选填，如 2026-12-30 16:00（未到货可留空）"
          />
          <van-cell title="空运状态">
            <template #value>
              <select v-model="form.status" class="select-box">
                <option value="IN_WAREHOUSE">已入仓</option>
                <option value="IN_TRANSIT">空运中</option>
                <option value="ARRIVED">已到货</option>
                <option value="DELIVERED">已签收</option>
              </select>
            </template>
          </van-cell>
          <van-field v-model="form.remark" label="备注" type="textarea" rows="2" placeholder="可选：货物品名、清关说明等" />

          <van-button
            block
            round
            type="primary"
            :loading="saving"
            style="margin-top: 14px"
            @click="submitForm"
          >
            {{ editingId ? '保存修改' : '确认录入' }}
          </van-button>
        </div>
      </van-popup>
    </div>
  </AdminLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { showConfirmDialog, showFailToast, showSuccessToast } from 'vant';
import {
  AIR_SHIPMENT_STATUS_LABEL,
  formatYuan,
  type AirShipmentDto,
  type AirShipmentStatus,
} from '@fresh/shared';
import AdminLayout from '../../components/AdminLayout.vue';
import { adminRequest, useAdminStore } from '../../stores/admin';

const adminStore = useAdminStore();

const loading = ref(true);
const shipments = ref<AirShipmentDto[]>([]);
const keyword = ref('');
const statusFilter = ref<'ALL' | AirShipmentStatus>('ALL');

const statusFilters: Array<{ label: string; val: 'ALL' | AirShipmentStatus }> = [
  { label: '全部', val: 'ALL' },
  { label: '已入仓', val: 'IN_WAREHOUSE' },
  { label: '空运中', val: 'IN_TRANSIT' },
  { label: '已到货', val: 'ARRIVED' },
  { label: '已签收', val: 'DELIVERED' },
];

const formVisible = ref(false);
const editingId = ref<number | null>(null);
const saving = ref(false);
const form = reactive<{
  trackingNo: string;
  phone: string;
  warehouseInAt: string;
  weightKg: string;
  freightYuan: number;
  arrivalAt: string;
  status: AirShipmentStatus;
  remark: string;
}>({
  trackingNo: '',
  phone: '',
  warehouseInAt: '',
  weightKg: '',
  freightYuan: 0,
  arrivalAt: '',
  status: 'IN_WAREHOUSE',
  remark: '',
});

const inProgressCount = computed(
  () => shipments.value.filter((s) => s.status === 'IN_WAREHOUSE' || s.status === 'IN_TRANSIT').length,
);
const arrivedCount = computed(
  () => shipments.value.filter((s) => s.status === 'ARRIVED' || s.status === 'DELIVERED').length,
);
const totalFreightCents = computed(() => shipments.value.reduce((sum, s) => sum + s.freightCents, 0));

function statusTagType(s: AirShipmentStatus) {
  if (s === 'DELIVERED' || s === 'ARRIVED') return 'success';
  if (s === 'IN_TRANSIT') return 'primary';
  return 'warning';
}

function formatWeight(w: string) {
  return /kg|克|斤/i.test(w) ? w : `${w} kg`;
}

function defaultNowText() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

async function loadShipments() {
  loading.value = true;
  try {
    const { data } = await adminRequest<AirShipmentDto[]>('/api/v1/admin/air-shipments', {
      query: {
        keyword: keyword.value.trim() || undefined,
        status: statusFilter.value,
      },
    });
    shipments.value = data;
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '加载空运记录失败');
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  editingId.value = null;
  form.trackingNo = '';
  form.phone = '';
  form.warehouseInAt = defaultNowText();
  form.weightKg = '';
  form.freightYuan = 0;
  form.arrivalAt = '';
  form.status = 'IN_WAREHOUSE';
  form.remark = '';
  formVisible.value = true;
}

function openEdit(item: AirShipmentDto) {
  editingId.value = item.id;
  form.trackingNo = item.trackingNo;
  form.phone = item.phone;
  form.warehouseInAt = item.warehouseInAt;
  form.weightKg = item.weightKg;
  form.freightYuan = Number((item.freightCents / 100).toFixed(2));
  form.arrivalAt = item.arrivalAt ?? '';
  form.status = item.status;
  form.remark = item.remark ?? '';
  formVisible.value = true;
}

async function submitForm() {
  if (!form.trackingNo.trim()) {
    showFailToast('请填写空运订单号');
    return;
  }
  if (!form.phone.trim() || form.phone.replace(/\D/g, '').length < 4) {
    showFailToast('请填写有效的客户手机号');
    return;
  }
  if (!form.warehouseInAt.trim()) {
    showFailToast('请填写入仓时间');
    return;
  }
  if (!String(form.weightKg).trim()) {
    showFailToast('请填写重量');
    return;
  }

  saving.value = true;
  try {
    const payload = {
      trackingNo: form.trackingNo.trim(),
      phone: form.phone.trim(),
      warehouseInAt: form.warehouseInAt.trim(),
      weightKg: String(form.weightKg).trim(),
      freightCents: Math.max(0, Math.round(Number(form.freightYuan || 0) * 100)),
      arrivalAt: form.arrivalAt.trim() || null,
      status: form.status,
      remark: form.remark.trim() || null,
    };

    if (editingId.value) {
      await adminRequest(`/api/v1/admin/air-shipments/${editingId.value}`, {
        method: 'PUT',
        body: payload,
      });
      showSuccessToast('空运信息已更新');
    } else {
      await adminRequest('/api/v1/admin/air-shipments', {
        method: 'POST',
        body: payload,
      });
      showSuccessToast('空运信息已录入');
    }
    formVisible.value = false;
    await loadShipments();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '保存失败');
  } finally {
    saving.value = false;
  }
}

async function removeShipment(item: AirShipmentDto) {
  try {
    await showConfirmDialog({
      title: '删除空运记录',
      message: `确定删除空运单 ${item.trackingNo}（手机号 ${item.phone}）吗？`,
    });
    await adminRequest(`/api/v1/admin/air-shipments/${item.id}`, { method: 'DELETE' });
    showSuccessToast('已删除');
    await loadShipments();
  } catch (err) {
    if (err instanceof Error) showFailToast(err.message);
  }
}

onMounted(loadShipments);
</script>

<style scoped>
.air-admin {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.air-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.air-head h1 {
  margin: 0;
  font-size: 26px;
  font-weight: 800;
  color: var(--ink);
}

.air-sub {
  margin: 4px 0 0;
  font-size: 12.5px;
  color: var(--muted);
}

.air-kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 10px;
}

.air-kpi {
  padding: 14px 16px;
}

.k-label {
  font-size: 12px;
  color: var(--muted);
}

.k-val {
  margin-top: 4px;
  font-size: 22px;
  font-weight: 800;
  color: var(--ink);
}

.filter-card {
  padding-bottom: 10px;
}

.filter-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 0 12px;
}

.air-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.air-card {
  padding: 14px 16px;
}

.card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--rule);
}

.card-no {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 15px;
  color: var(--ink);
}

.card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 6px 14px;
  margin-top: 10px;
  font-size: 13px;
  color: var(--ink);
}

.lbl {
  color: var(--muted);
}

.pending {
  color: var(--text-3);
}

.card-remark {
  margin-top: 8px;
  font-size: 12px;
  color: var(--muted);
  background: #fcfaf6;
  padding: 6px 10px;
  border-radius: 8px;
}

.card-ops {
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px dashed var(--rule);
  display: flex;
  align-items: center;
  gap: 8px;
}

.op-meta {
  font-size: 11px;
  color: var(--text-3);
}

.form-drawer {
  padding: 18px 16px calc(24px + env(safe-area-inset-bottom, 0px));
  overflow-y: auto;
  max-height: 84vh;
}

.select-box {
  height: 32px;
  border: 1px solid var(--faint);
  border-radius: 8px;
  padding: 0 10px;
  background: #ffffff;
  font-size: 13px;
  color: var(--ink);
}
</style>
