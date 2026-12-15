<template>
  <div class="addr-page">
    <van-nav-bar title="常用社区地址" left-arrow fixed placeholder @click-left="router.back()" />

    <div class="list-pad">
      <van-loading v-if="loading" vertical style="padding: 40px 0">加载地址...</van-loading>
      <van-empty v-else-if="addresses.length === 0" description="还没有保存常用收货地址" />

      <div v-for="a in addresses" :key="a.id" class="addr-card fresh-card">
        <div class="addr-top">
          <strong>{{ a.contactName }}</strong>
          <span>{{ a.contactPhone }}</span>
          <van-tag v-if="a.isDefault" type="primary">默认</van-tag>
        </div>
        <div class="addr-text">{{ a.communityName }} {{ a.detailAddress }}</div>
        <div class="addr-ops">
          <van-button v-if="!a.isDefault" size="mini" plain type="primary" @click="setDefault(a.id)">
            设为默认
          </van-button>
          <van-button size="mini" plain type="danger" @click="deleteAddr(a.id)">删除</van-button>
        </div>
      </div>

      <van-button block round type="primary" style="margin-top: 14px" @click="showAdd = true">
        + 新增社区收货地址
      </van-button>
    </div>

    <van-popup
      v-model:show="showAdd"
      position="bottom"
      round
      closeable
      :style="{ maxWidth: '480px', margin: '0 auto', left: 0, right: 0 }"
    >
      <div style="padding: 18px 14px 24px">
        <h3 style="margin: 0 0 12px; font-size: 16px">新增社区地址</h3>
        <van-field v-model="form.contactName" label="收货人" placeholder="请输入姓名" required />
        <van-field v-model="form.contactPhone" label="手机号" type="tel" placeholder="请输入手机号" required />
        <van-field v-model="form.communityName" label="社区小区" placeholder="如：阳光花园" required />
        <van-field v-model="form.detailAddress" label="门牌号" placeholder="如：3 栋 2 单元 502" required />
        <van-cell title="设为默认地址">
          <template #right-icon>
            <van-switch v-model="form.isDefault" size="20px" />
          </template>
        </van-cell>
        <van-button
          block
          round
          type="primary"
          :loading="saving"
          style="margin-top: 14px"
          @click="saveAddress"
        >
          保存地址
        </van-button>
      </div>
    </van-popup>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { showFailToast, showSuccessToast } from 'vant';
import type { CustomerAddressDto } from '@fresh/shared';
import { apiRequest } from '../api/client';
import { useGuestStore } from '../stores/guest';

const router = useRouter();
const guestStore = useGuestStore();

const loading = ref(true);
const saving = ref(false);
const showAdd = ref(false);
const addresses = ref<CustomerAddressDto[]>([]);

const form = reactive({
  contactName: '',
  contactPhone: '',
  communityName: '阳光花园',
  detailAddress: '',
  isDefault: true,
});

async function loadAddresses() {
  loading.value = true;
  try {
    const { data } = await apiRequest<CustomerAddressDto[]>('/api/v1/guest/addresses');
    addresses.value = data;
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '加载地址失败');
  } finally {
    loading.value = false;
  }
}

async function saveAddress() {
  saving.value = true;
  try {
    await apiRequest('/api/v1/guest/addresses', {
      method: 'POST',
      body: { ...form },
    });
    showAdd.value = false;
    form.detailAddress = '';
    showSuccessToast('地址已保存');
    await loadAddresses();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '保存失败');
  } finally {
    saving.value = false;
  }
}

async function setDefault(id: number) {
  try {
    await apiRequest(`/api/v1/guest/addresses/${id}`, {
      method: 'PATCH',
      body: { isDefault: true },
    });
    await loadAddresses();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '操作失败');
  }
}

async function deleteAddr(id: number) {
  try {
    await apiRequest(`/api/v1/guest/addresses/${id}`, { method: 'DELETE' });
    showSuccessToast('已删除');
    await loadAddresses();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '删除失败');
  }
}

onMounted(async () => {
  if (!guestStore.initialized) {
    await guestStore.initGuest();
  }
  await loadAddresses();
});
</script>

<style scoped>
.list-pad {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.addr-card {
  padding: 14px;
}

.addr-top {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
}

.addr-text {
  font-size: 13px;
  color: #475569;
  margin-top: 6px;
}

.addr-ops {
  margin-top: 10px;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
