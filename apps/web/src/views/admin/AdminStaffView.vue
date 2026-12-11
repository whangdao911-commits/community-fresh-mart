<template>
  <AdminLayout>
    <div class="staff-wrap">
      <div class="fresh-card panel-head-bar">
        <div>
          <h3 style="margin: 0; font-size: 15px">後台賬號與權限管理</h3>
          <div style="font-size: 12px; color: #64748b; margin-top: 3px">
            老闆（OWNER）擁有全部權限；店員（STAFF）負責商品、接單備貨、配送與自提核銷。
          </div>
        </div>
        <van-button size="small" type="primary" @click="addVisible = true">+ 新增店員</van-button>
      </div>

      <div v-for="u in staff" :key="u.id" class="fresh-card staff-card">
        <div class="s-top">
          <div>
            <strong>{{ u.displayName }}</strong>
            <span style="color: #64748b; font-size: 12px; margin-left: 6px">@{{ u.username }}</span>
          </div>
          <div style="display: flex; gap: 6px">
            <van-tag :type="u.role === 'OWNER' ? 'warning' : 'primary'">
              {{ u.role === 'OWNER' ? '老闆' : '店員' }}
            </van-tag>
            <van-tag :type="u.isActive ? 'success' : 'danger'">
              {{ u.isActive ? '啟用中' : '已停用' }}
            </van-tag>
          </div>
        </div>
        <div class="s-meta">
          手機：{{ u.phone || '未填寫' }} · 最後登入：{{ u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('zh-Hant') : '尚未登入' }}
        </div>
        <div class="s-ops">
          <van-button size="mini" plain type="primary" @click="resetPwd(u)">重置密碼</van-button>
          <van-button
            v-if="u.id !== adminStore.user?.id"
            size="mini"
            plain
            :type="u.isActive ? 'danger' : 'success'"
            @click="toggleActive(u)"
          >
            {{ u.isActive ? '停用賬號' : '啟用賬號' }}
          </van-button>
        </div>
      </div>

      <van-popup
        v-model:show="addVisible"
        position="bottom"
        round
        closeable
        :style="{ maxWidth: '500px', margin: '0 auto', left: 0, right: 0 }"
      >
        <div style="padding: 18px 16px 26px">
          <h3 style="margin: 0 0 12px">新增後台員工賬號</h3>
          <van-field v-model="form.username" label="登入賬號" placeholder="如：staff2" required />
          <van-field v-model="form.password" label="初始密碼" type="password" placeholder="至少 6 位" required />
          <van-field v-model="form.displayName" label="姓名" placeholder="如：陳小美" required />
          <van-field v-model="form.phone" label="聯繫手機" placeholder="可選" />
          <van-cell title="角色權限">
            <template #value>
              <select v-model="form.role" class="select-box">
                <option value="STAFF">店員 (STAFF)</option>
                <option value="OWNER">老闆 (OWNER)</option>
              </select>
            </template>
          </van-cell>
          <van-button block round type="primary" style="margin-top: 14px" @click="createStaff">創建賬號</van-button>
        </div>
      </van-popup>
    </div>
  </AdminLayout>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { showFailToast, showSuccessToast } from 'vant';
import type { AdminRole, AdminUserDto } from '@fresh/shared';
import AdminLayout from '../../components/AdminLayout.vue';
import { adminRequest, useAdminStore } from '../../stores/admin';

const adminStore = useAdminStore();
const staff = ref<AdminUserDto[]>([]);
const addVisible = ref(false);
const form = reactive<{ username: string; password: string; displayName: string; phone: string; role: AdminRole }>({
  username: '',
  password: '',
  displayName: '',
  phone: '',
  role: 'STAFF',
});

async function loadStaff() {
  try {
    const { data } = await adminRequest<AdminUserDto[]>('/api/v1/admin/staff');
    staff.value = data;
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '載入員工列表失敗');
  }
}

async function createStaff() {
  try {
    await adminRequest('/api/v1/admin/staff', { method: 'POST', body: { ...form } });
    addVisible.value = false;
    form.username = '';
    form.password = '';
    form.displayName = '';
    form.phone = '';
    showSuccessToast('員工賬號已建立');
    await loadStaff();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '建立失敗');
  }
}

async function toggleActive(u: AdminUserDto) {
  try {
    await adminRequest(`/api/v1/admin/staff/${u.id}`, {
      method: 'PATCH',
      body: { isActive: !u.isActive },
    });
    showSuccessToast('狀態已更新');
    await loadStaff();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '操作失敗');
  }
}

async function resetPwd(u: AdminUserDto) {
  const newPassword = window.prompt(`請輸入 ${u.displayName} 的新密碼（至少 6 位）：`);
  if (!newPassword || newPassword.length < 6) return;
  try {
    await adminRequest(`/api/v1/admin/staff/${u.id}`, {
      method: 'PATCH',
      body: { newPassword },
    });
    showSuccessToast('密碼已重置');
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '重置失敗');
  }
}

onMounted(loadStaff);
</script>

<style scoped>
.staff-wrap {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.panel-head-bar {
  padding: 14px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.staff-card {
  padding: 14px;
}

.s-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.s-meta {
  font-size: 12px;
  color: #64748b;
  margin-top: 6px;
}

.s-ops {
  margin-top: 10px;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.select-box {
  height: 30px;
  border: 1px solid #dbe5dd;
  border-radius: 6px;
  padding: 0 8px;
}
</style>
