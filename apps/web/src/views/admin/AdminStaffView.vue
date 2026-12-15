<template>
  <AdminLayout>
    <div class="staff-wrap">
      <div class="fresh-card panel-head-bar">
        <div>
          <h3 style="margin: 0; font-size: 15px">后台账号与权限管理</h3>
          <div style="font-size: 12px; color: #64748b; margin-top: 3px">
            老板（OWNER）拥有全部权限；店员（STAFF）负责商品、接单备货、配送与自提核销。
          </div>
        </div>
        <van-button size="small" type="primary" @click="addVisible = true">+ 新增店员</van-button>
      </div>

      <div v-for="u in staff" :key="u.id" class="fresh-card staff-card">
        <div class="s-top">
          <div>
            <strong>{{ u.displayName }}</strong>
            <span style="color: #64748b; font-size: 12px; margin-left: 6px">@{{ u.username }}</span>
          </div>
          <div style="display: flex; gap: 6px">
            <van-tag :type="u.role === 'OWNER' ? 'warning' : 'primary'">
              {{ u.role === 'OWNER' ? '老板' : '店员' }}
            </van-tag>
            <van-tag :type="u.isActive ? 'success' : 'danger'">
              {{ u.isActive ? '启用中' : '已停用' }}
            </van-tag>
          </div>
        </div>
        <div class="s-meta">
          手机：{{ u.phone || '未填写' }} · 最后登录：{{ u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('zh-CN') : '尚未登录' }}
        </div>
        <div class="s-ops">
          <van-button size="mini" plain type="primary" @click="resetPwd(u)">重置密码</van-button>
          <van-button
            v-if="u.id !== adminStore.user?.id"
            size="mini"
            plain
            :type="u.isActive ? 'danger' : 'success'"
            @click="toggleActive(u)"
          >
            {{ u.isActive ? '停用账号' : '启用账号' }}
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
          <h3 style="margin: 0 0 12px">新增后台员工账号</h3>
          <van-field v-model="form.username" label="登录账号" placeholder="如：staff2" required />
          <van-field v-model="form.password" label="初始密码" type="password" placeholder="至少 6 位" required />
          <van-field v-model="form.displayName" label="姓名" placeholder="如：陈小美" required />
          <van-field v-model="form.phone" label="联系手机" placeholder="可选" />
          <van-cell title="角色权限">
            <template #value>
              <select v-model="form.role" class="select-box">
                <option value="STAFF">店员 (STAFF)</option>
                <option value="OWNER">老板 (OWNER)</option>
              </select>
            </template>
          </van-cell>
          <van-button block round type="primary" style="margin-top: 14px" @click="createStaff">创建账号</van-button>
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
    showFailToast(err instanceof Error ? err.message : '加载员工列表失败');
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
    showSuccessToast('员工账号已建立');
    await loadStaff();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '建立失败');
  }
}

async function toggleActive(u: AdminUserDto) {
  try {
    await adminRequest(`/api/v1/admin/staff/${u.id}`, {
      method: 'PATCH',
      body: { isActive: !u.isActive },
    });
    showSuccessToast('状态已更新');
    await loadStaff();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '操作失败');
  }
}

async function resetPwd(u: AdminUserDto) {
  const newPassword = window.prompt(`请输入 ${u.displayName} 的新密码（至少 6 位）：`);
  if (!newPassword || newPassword.length < 6) return;
  try {
    await adminRequest(`/api/v1/admin/staff/${u.id}`, {
      method: 'PATCH',
      body: { newPassword },
    });
    showSuccessToast('密码已重置');
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '重置失败');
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
