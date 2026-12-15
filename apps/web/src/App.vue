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
      class="buyer-tabbar glass-bar"
      active-color="#0071e3"
      inactive-color="#86868b"
    >
      <van-tabbar-item replace to="/" icon="wap-home-o">首页</van-tabbar-item>
      <van-tabbar-item replace to="/categories" icon="apps-o">分类</van-tabbar-item>
      <van-tabbar-item
        replace
        to="/cart"
        icon="shopping-cart-o"
        :badge="guestStore.totalCartQuantity || undefined"
      >
        购物车
      </van-tabbar-item>
      <van-tabbar-item replace to="/orders" icon="orders-o">订单</van-tabbar-item>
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
  left: 0;
  right: 0;
  margin: 0 auto;
  width: 100%;
  max-width: 480px;
  --van-tabbar-background: transparent;
}
</style>
