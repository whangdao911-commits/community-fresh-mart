<template>
  <div class="login-shell">
    <div class="login-card fresh-card">
      <div class="login-head">
        <div class="logo">🥬</div>
        <h1>鄰里鮮生 · 賣家後台</h1>
        <p>社區蔬菜水果與日常食品單店管理系統</p>
      </div>

      <van-form @submit="onSubmit">
        <van-cell-group inset>
          <van-field
            v-model="username"
            label="賬號"
            placeholder="請輸入用戶名"
            :rules="[{ required: true, message: '請輸入用戶名' }]"
          />
          <van-field
            v-model="password"
            type="password"
            label="密碼"
            placeholder="請輸入密碼"
            :rules="[{ required: true, message: '請輸入密碼' }]"
          />
        </van-cell-group>

        <div style="margin: 18px 16px 8px">
          <van-button round block type="primary" native-type="submit" :loading="loading">
            登入管理後台
          </van-button>
        </div>
      </van-form>

      <div class="demo-box">
        <div class="demo-title">演示快捷填入：</div>
        <div class="demo-btns">
          <van-button size="mini" plain type="warning" @click="fillDemo('owner', 'owner123')">
            老闆賬號 (owner / owner123)
          </van-button>
          <van-button size="mini" plain type="primary" @click="fillDemo('staff', 'staff123')">
            店員賬號 (staff / staff123)
          </van-button>
        </div>
      </div>

      <div class="back-link">
        <span @click="router.push('/')">← 返回買家端商城</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { showFailToast, showSuccessToast } from 'vant';
import { useAdminStore } from '../../stores/admin';

const router = useRouter();
const adminStore = useAdminStore();

const username = ref('owner');
const password = ref('owner123');
const loading = ref(false);

function fillDemo(u: string, p: string) {
  username.value = u;
  password.value = p;
}

async function onSubmit() {
  loading.value = true;
  try {
    const user = await adminStore.login(username.value, password.value);
    showSuccessToast(`歡迎回來，${user.displayName}`);
    router.replace('/admin/dashboard');
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '登入失敗');
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.login-shell {
  min-height: 100vh;
  background: linear-gradient(135deg, #dcfce7 0%, #f1f5f2 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.login-card {
  width: 100%;
  max-width: 420px;
  padding: 24px 12px 20px;
}

.login-head {
  text-align: center;
  margin-bottom: 18px;
}

.logo {
  font-size: 42px;
}

.login-head h1 {
  margin: 6px 0 4px;
  font-size: 20px;
}

.login-head p {
  margin: 0;
  font-size: 12px;
  color: #64748b;
}

.demo-box {
  margin: 14px 16px 0;
  padding: 12px;
  background: #f8faf8;
  border-radius: 10px;
}

.demo-title {
  font-size: 12px;
  color: #64748b;
  margin-bottom: 8px;
}

.demo-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.back-link {
  text-align: center;
  margin-top: 16px;
  font-size: 13px;
  color: #16a34a;
  cursor: pointer;
}
</style>
