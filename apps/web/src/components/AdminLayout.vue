<template>
  <div class="admin-desk">
    <!-- macOS Liquid Glass 侧边导航栏 / 手机端毛玻璃顶栏 -->
    <aside class="admin-aside">
      <div class="aside-brand">
        <BrandMark :size="36" />
        <div class="brand-text">
          <div class="brand-title">金铲铲杂货铺</div>
          <div class="brand-sub" v-if="adminStore.user">
            <span>{{ adminStore.user.displayName }}</span>
            <span class="role-chip" :class="adminStore.isOwner ? 'owner' : 'staff'">
              {{ adminStore.isOwner ? '老板' : '店员' }}
            </span>
          </div>
        </div>
        <div class="mobile-actions">
          <button type="button" class="pill-btn" @click="router.push('/')">买家端</button>
          <button type="button" class="pill-btn danger" @click="handleLogout">退出登录</button>
        </div>
      </div>

      <nav class="aside-nav" aria-label="后台导航">
        <router-link to="/admin/dashboard" class="nav-link" active-class="active">
          <van-icon name="chart-trending-o" size="17" />
          <span>数据看板</span>
        </router-link>
        <router-link to="/admin/orders" class="nav-link" active-class="active">
          <van-icon name="orders-o" size="17" />
          <span>订单管理</span>
        </router-link>
        <router-link to="/admin/customers" class="nav-link" active-class="active">
          <van-icon name="contact-o" size="17" />
          <span>用户统计</span>
        </router-link>
        <router-link to="/admin/deliveries" class="nav-link" active-class="active">
          <van-icon name="logistics" size="17" />
          <span>配送与自提</span>
        </router-link>
        <router-link to="/admin/air" class="nav-link" active-class="active">
          <van-icon name="guide-o" size="17" />
          <span>空运管理</span>
        </router-link>
        <router-link to="/admin/products" class="nav-link" active-class="active">
          <van-icon name="bag-o" size="17" />
          <span>商品与库存</span>
        </router-link>
        <router-link v-if="adminStore.isOwner" to="/admin/marketing" class="nav-link" active-class="active">
          <van-icon name="coupon-o" size="17" />
          <span>营销与运费</span>
        </router-link>
        <router-link v-if="adminStore.isOwner" to="/admin/staff" class="nav-link" active-class="active">
          <van-icon name="friends-o" size="17" />
          <span>账号与权限</span>
        </router-link>
      </nav>

      <div class="aside-footer">
        <button type="button" class="footer-btn" @click="router.push('/')">前往买家商城</button>
        <button type="button" class="footer-btn danger" @click="handleLogout">退出登录后台</button>
      </div>
    </aside>

    <!-- 主工作区（苹果冷灰底 #f5f5f7） -->
    <main class="admin-content">
      <div class="admin-inner">
        <slot />
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router';
import { useAdminStore } from '../stores/admin';
import BrandMark from './BrandMark.vue';

const router = useRouter();
const adminStore = useAdminStore();

function handleLogout() {
  adminStore.logout();
  router.replace('/admin/login');
}
</script>

<style scoped>
.admin-desk {
  min-height: 100vh;
  background: var(--bg);
  display: flex;
  flex-direction: column;
}

.admin-aside {
  background: rgba(245, 245, 247, 0.82);
  backdrop-filter: saturate(180%) blur(20px);
  -webkit-backdrop-filter: saturate(180%) blur(20px);
  border-bottom: 1px solid var(--hairline);
  position: sticky;
  top: 0;
  z-index: 30;
}

.aside-brand {
  padding: 12px 16px;
  display: flex;
  align-items: center;
  gap: 10px;
}

.brand-text {
  flex: 1;
  min-width: 0;
}

.brand-title {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--text);
  line-height: 1.2;
}

.brand-sub {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-2);
  margin-top: 2px;
}

.role-chip {
  font-size: 10px;
  font-weight: 600;
  padding: 1px 7px;
  border-radius: var(--r-pill);
}

.role-chip.owner {
  background: var(--accent-tint);
  color: var(--accent);
}

.role-chip.staff {
  background: var(--fill-2);
  color: var(--text-2);
}

.mobile-actions {
  display: flex;
  gap: 6px;
}

.pill-btn {
  border: none;
  background: var(--fill-2);
  color: var(--text);
  font-size: 12px;
  font-weight: 600;
  padding: 5px 12px;
  border-radius: var(--r-pill);
  cursor: pointer;
}

.pill-btn.danger {
  background: var(--red-bg);
  color: var(--red);
}

.aside-nav {
  display: flex;
  overflow-x: auto;
  padding: 4px 12px 10px;
  gap: 6px;
}

.nav-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 13px;
  border-radius: var(--r-pill);
  font-size: 13px;
  font-weight: 500;
  color: var(--text-2);
  text-decoration: none;
  white-space: nowrap;
  transition: background 0.16s var(--ease-out-quart), color 0.16s;
}

.nav-link.active {
  background: var(--accent);
  color: #ffffff;
  font-weight: 600;
}

.aside-footer {
  display: none;
}

.admin-content {
  flex: 1;
  padding: 18px 16px 48px;
}

.admin-inner {
  max-width: 1080px;
  margin: 0 auto;
}

/* 桌面端：macOS 毛玻璃左侧栏 + 宽阔居中画布 */
@media (min-width: 860px) {
  .admin-desk {
    flex-direction: row;
  }

  .admin-aside {
    width: 244px;
    flex-shrink: 0;
    height: 100vh;
    display: flex;
    flex-direction: column;
    border-bottom: none;
    border-right: 1px solid var(--hairline);
    background: rgba(255, 255, 255, 0.72);
  }

  .aside-brand {
    padding: 22px 18px 18px;
    border-bottom: 1px solid var(--hairline);
  }

  .mobile-actions {
    display: none;
  }

  .aside-nav {
    flex: 1;
    flex-direction: column;
    padding: 14px 12px;
    gap: 4px;
    overflow-x: visible;
  }

  .nav-link {
    padding: 10px 14px;
    border-radius: 12px;
    font-size: 14px;
    color: var(--text-body);
  }

  .nav-link:hover {
    background: var(--fill-2);
    color: var(--text);
  }

  .nav-link.active {
    background: var(--accent-tint);
    color: var(--accent);
    font-weight: 600;
  }

  .aside-footer {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 14px 14px 20px;
    border-top: 1px solid var(--hairline);
  }

  .footer-btn {
    width: 100%;
    padding: 9px 12px;
    border-radius: 10px;
    border: none;
    background: var(--fill-2);
    color: var(--text);
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    text-align: center;
    transition: background 0.15s;
  }

  .footer-btn:hover {
    background: var(--fill);
  }

  .footer-btn.danger {
    background: var(--red-bg);
    color: var(--red);
  }

  .admin-content {
    padding: 28px 32px 56px;
  }
}
</style>
