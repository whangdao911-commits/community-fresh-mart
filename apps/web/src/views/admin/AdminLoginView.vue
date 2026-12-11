<template>
  <div class="login-shell">
    <div class="login-plaque fresh-card">
      <div class="plaque-top-bar" />
      <div class="login-head">
        <BrandMark :size="52" />
        <h1 class="brand-serif">金铲铲雜貨鋪</h1>
        <p>社區生鮮與日常好物 · 掌櫃管理後台</p>
      </div>

      <van-form @submit="onSubmit">
        <van-cell-group inset class="form-group">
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
          <van-button block type="primary" native-type="submit" :loading="loading" class="submit-btn">
            登入管理後台
          </van-button>
        </div>
      </van-form>

      <div class="demo-box">
        <div class="demo-title">演示快捷登入賬號</div>
        <div class="demo-btns">
          <button type="button" class="demo-chip owner" @click="fillDemo('owner', 'owner123')">
            老闆：owner / owner123
          </button>
          <button type="button" class="demo-chip staff" @click="fillDemo('staff', 'staff123')">
            店員：staff / staff123
          </button>
        </div>
      </div>

      <div class="back-link">
        <button type="button" class="text-btn" @click="router.push('/')">返回買家端商城</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { showFailToast, showSuccessToast } from 'vant';
import { useAdminStore } from '../../stores/admin';
import BrandMark from '../../components/BrandMark.vue';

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
  background: var(--jcc-canvas);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.login-plaque {
  width: 100%;
  max-width: 420px;
  padding-bottom: 22px;
}

.plaque-top-bar {
  height: 5px;
  background: linear-gradient(90deg, var(--jcc-green) 0%, var(--jcc-gold) 100%);
}

.login-head {
  text-align: center;
  padding: 26px 16px 18px;
}

.login-head h1 {
  margin: 12px 0 4px;
  font-size: 24px;
  color: var(--jcc-green);
}

.login-head p {
  margin: 0;
  font-size: 13px;
  color: var(--jcc-muted);
}

.form-group {
  border: 1px solid var(--jcc-line);
}

.submit-btn {
  border-radius: 8px;
  font-weight: 700;
}

.demo-box {
  margin: 16px 16px 0;
  padding: 12px;
  background: var(--jcc-canvas);
  border: 1px solid var(--jcc-line);
  border-radius: 8px;
}

.demo-title {
  font-size: 12px;
  color: var(--jcc-muted);
  margin-bottom: 8px;
}

.demo-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.demo-chip {
  border-radius: 6px;
  padding: 5px 10px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.demo-chip.owner {
  background: var(--jcc-gold-soft);
  border: 1px solid var(--jcc-gold-line);
  color: #7d560b;
}

.demo-chip.staff {
  background: var(--jcc-green-soft);
  border: 1px solid #c3dccb;
  color: var(--jcc-green);
}

.back-link {
  text-align: center;
  margin-top: 16px;
}

.text-btn {
  border: none;
  background: transparent;
  font-size: 13px;
  color: var(--jcc-green);
  font-weight: 600;
  cursor: pointer;
  border-bottom: 1px solid rgba(19, 78, 54, 0.35);
}
</style>
