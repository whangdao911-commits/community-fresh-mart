<template>
  <div class="admin-shell">
    <header class="admin-topbar">
      <div class="topbar-left">
        <span class="brand-badge">🥬</span>
        <div>
          <div class="brand-name">鄰里鮮生 · 賣家後台</div>
          <div class="brand-sub" v-if="adminStore.user">
            {{ adminStore.user.displayName }}
            <van-tag :type="adminStore.isOwner ? 'warning' : 'primary'" style="margin-left: 4px">
              {{ adminStore.isOwner ? '老闆' : '店員' }}
            </van-tag>
          </div>
        </div>
      </div>
      <div class="topbar-right">
        <van-button size="mini" round plain color="#ffffff" @click="router.push('/')">買家端</van-button>
        <van-button size="mini" round plain color="#fecaca" @click="handleLogout">登出</van-button>
      </div>
    </header>

    <nav class="admin-nav">
      <router-link to="/admin/dashboard" class="nav-item" active-class="active">數據看板</router-link>
      <router-link to="/admin/orders" class="nav-item" active-class="active">訂單管理</router-link>
      <router-link to="/admin/deliveries" class="nav-item" active-class="active">配送/自提</router-link>
      <router-link to="/admin/products" class="nav-item" active-class="active">商品庫存</router-link>
      <router-link v-if="adminStore.isOwner" to="/admin/marketing" class="nav-item" active-class="active">
        營銷運費
      </router-link>
      <router-link v-if="adminStore.isOwner" to="/admin/staff" class="nav-item" active-class="active">
        賬號權限
      </router-link>
    </nav>

    <main class="admin-main">
      <slot />
    </main>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router';
import { useAdminStore } from '../stores/admin';

const router = useRouter();
const adminStore = useAdminStore();

function handleLogout() {
  adminStore.logout();
  router.replace('/admin/login');
}
</script>

<style scoped>
.admin-shell {
  min-height: 100vh;
  background: #f1f5f2;
  max-width: 1120px;
  margin: 0 auto;
  box-shadow: 0 0 32px rgba(15, 23, 42, 0.08);
}

.admin-topbar {
  background: linear-gradient(135deg, #14532d 0%, #15803d 100%);
  color: #ffffff;
  padding: 12px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.brand-badge {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.18);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
}

.brand-name {
  font-size: 16px;
  font-weight: 800;
}

.brand-sub {
  font-size: 12px;
  opacity: 0.9;
  margin-top: 2px;
}

.topbar-right {
  display: flex;
  gap: 8px;
}

.admin-nav {
  background: #ffffff;
  border-bottom: 1px solid #e2e8f0;
  display: flex;
  overflow-x: auto;
  padding: 0 8px;
  gap: 4px;
  position: sticky;
  top: 0;
  z-index: 30;
}

.nav-item {
  padding: 12px 14px;
  font-size: 13px;
  font-weight: 600;
  color: #475569;
  text-decoration: none;
  white-space: nowrap;
  border-bottom: 2.5px solid transparent;
}

.nav-item.active {
  color: #15803d;
  border-bottom-color: #16a34a;
}

.admin-main {
  padding: 14px;
  padding-bottom: 40px;
}
</style>
