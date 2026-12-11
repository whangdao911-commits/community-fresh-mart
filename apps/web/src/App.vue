<template>
  <div v-if="isAdminRoute">
    <router-view />
  </div>
  <div v-else class="mobile-viewport">
    <router-view />
    <van-tabbar
      v-if="showTabbar"
      route
      fixed
      safe-area-inset-bottom
      class="buyer-tabbar"
      active-color="#134e36"
      inactive-color="#7c877f"
    >
      <van-tabbar-item replace to="/" icon="wap-home-o">首頁</van-tabbar-item>
      <van-tabbar-item replace to="/categories" icon="apps-o">分類</van-tabbar-item>
      <van-tabbar-item
        replace
        to="/cart"
        icon="shopping-cart-o"
        :badge="guestStore.totalCartQuantity || undefined"
      >
        購物車
      </van-tabbar-item>
      <van-tabbar-item replace to="/orders" icon="orders-o">訂單</van-tabbar-item>
      <van-tabbar-item replace to="/mine" icon="user-o">我的</van-tabbar-item>
    </van-tabbar>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { useGuestStore } from './stores/guest';

const route = useRoute();
const guestStore = useGuestStore();

const isAdminRoute = computed(() => Boolean(route.meta.isAdmin));
const showTabbar = computed(() => Boolean(route.meta.showTabbar));

onMounted(() => {
  if (!window.location.pathname.startsWith('/admin')) {
    guestStore.initGuest().catch(() => {});
  }
});
</script>

<style scoped>
.buyer-tabbar {
  max-width: 480px;
  left: 50%;
  transform: translateX(-50%);
  border-top: 1px solid var(--jcc-line);
  background: rgba(255, 255, 255, 0.96);
  backdrop-filter: blur(8px);
}
</style>
