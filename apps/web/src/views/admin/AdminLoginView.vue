<template>
  <div class="login-shell">
    <div class="login-plaque apple-panel">
      <div class="login-head">
        <BrandMark :size="56" />
        <h1>金铲铲杂货铺</h1>
        <p>登录商家管理后台</p>
      </div>

      <van-form @submit="onSubmit">
        <div class="field-group">
          <van-field
            v-model="username"
            label="账号"
            autocomplete="username"
            placeholder="请输入管理员账号"
            :rules="[{ required: true, message: '请输入管理员账号' }]"
          />
          <div class="field-sep" />
          <van-field
            v-model="password"
            type="password"
            label="密码"
            autocomplete="current-password"
            placeholder="请输入登录密码"
            :rules="[{ required: true, message: '请输入登录密码' }]"
          />
        </div>

        <div style="margin-top: 20px">
          <van-button block round type="primary" native-type="submit" :loading="loading" class="apple-cta">
            登录后台
          </van-button>
        </div>
      </van-form>

      <div class="back-link">
        <button type="button" class="text-btn" @click="router.push('/')">返回买家端商城</button>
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

const username = ref('');
const password = ref('');
const loading = ref(false);

async function onSubmit() {
  loading.value = true;
  try {
    const user = await adminStore.login(username.value, password.value);
    showSuccessToast(`欢迎回来，${user.displayName}`);
    router.replace('/admin/dashboard');
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '登录失败');
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.login-shell {
  min-height: 100vh;
  background: var(--bg);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.login-plaque {
  width: 100%;
  max-width: 400px;
  padding: 36px 26px 28px;
  border-radius: var(--r-hero);
  box-shadow: var(--sh-panel);
}

.login-head {
  text-align: center;
  margin-bottom: 24px;
}

.login-head h1 {
  margin: 14px 0 4px;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.03em;
  color: var(--text);
}

.login-head p {
  margin: 0;
  font-size: 14px;
  color: var(--text-2);
}

.field-group {
  border-radius: var(--r-sheet);
  background: var(--bg);
  overflow: hidden;
  border: 1px solid var(--hairline);
}

.field-group :deep(.van-cell) {
  background: transparent;
}

.field-sep {
  height: 1px;
  background: var(--hairline);
  margin: 0 16px;
}

.apple-cta {
  height: 46px;
  font-size: 15px;
  font-weight: 600;
  box-shadow: var(--sh-cta);
}

.back-link {
  text-align: center;
  margin-top: 20px;
}

.text-btn {
  border: none;
  background: transparent;
  font-size: 13px;
  color: var(--accent);
  font-weight: 500;
  cursor: pointer;
}
</style>
