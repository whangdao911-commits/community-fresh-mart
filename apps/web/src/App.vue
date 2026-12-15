<template>
  <div v-if="isAdminRoute">
    <router-view />
  </div>
  <div v-else class="mobile-viewport">
    <router-view />
    <nav v-if="showTabbar" class="jcc-dock" aria-label="主导航">
      <router-link to="/" class="dock-item" :class="{ active: route.path === '/' }">
        <span class="dock-pill">
          <van-icon name="wap-home-o" size="22" />
        </span>
        <span class="dock-txt">首页</span>
      </router-link>

      <router-link to="/categories" class="dock-item" :class="{ active: route.path.startsWith('/categories') }">
        <span class="dock-pill">
          <van-icon name="apps-o" size="22" />
        </span>
        <span class="dock-txt">分类</span>
      </router-link>

      <router-link to="/cart" class="dock-item" :class="{ active: route.path.startsWith('/cart') }">
        <span class="dock-pill">
          <van-icon name="shopping-cart-o" size="22" />
          <i v-if="guestStore.totalCartQuantity > 0" class="dock-count tabular-num">
            {{ guestStore.totalCartQuantity > 99 ? '99+' : guestStore.totalCartQuantity }}
          </i>
        </span>
        <span class="dock-txt">购物车</span>
      </router-link>

      <router-link to="/orders" class="dock-item" :class="{ active: route.path.startsWith('/orders') }">
        <span class="dock-pill">
          <van-icon name="orders-o" size="22" />
        </span>
        <span class="dock-txt">订单</span>
      </router-link>

      <router-link to="/mine" class="dock-item" :class="{ active: route.path.startsWith('/mine') }">
        <span class="dock-pill">
          <van-icon name="user-o" size="22" />
        </span>
        <span class="dock-txt">我的</span>
      </router-link>
    </nav>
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
.jcc-dock {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  margin: 0 auto;
  width: 100%;
  max-width: 480px;
  z-index: 30;
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  background: #ffffff;
  border-top: 1px solid var(--rule);
  padding: 5px 0 calc(6px + env(safe-area-inset-bottom, 0px));
  box-shadow: 0 -4px 25px rgba(111, 61, 12, 0.04);
}

.dock-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  text-decoration: none;
  color: #786c5e;
  font-size: 12px;
  font-weight: 500;
}

.dock-pill {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 28px;
  border-radius: 20px;
  transition: background 0.16s;
}

.dock-item.active {
  color: #6f3909;
  font-weight: 700;
}

.dock-item.active .dock-pill {
  background: #ffdf89;
  color: #6f3909;
}

.dock-count {
  position: absolute;
  left: 62%;
  top: -3px;
  padding: 0 5px;
  min-width: 18px;
  height: 18px;
  line-height: 18px;
  font-size: 11px;
  font-style: normal;
  font-weight: 700;
  background: #c54713;
  color: #ffffff;
  border-radius: 16px;
  text-align: center;
}
</style>
