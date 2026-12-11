<template>
  <div class="admin-desk">
    <!-- 桌面端左側琺瑯導覽欄 / 手機端頂部招牌 -->
    <aside class="admin-aside">
      <div class="aside-brand">
        <BrandMark :size="38" />
        <div class="brand-text">
          <div class="brand-title brand-serif">金铲铲雜貨鋪</div>
          <div class="brand-sub" v-if="adminStore.user">
            <span>{{ adminStore.user.displayName }}</span>
            <span class="role-chip" :class="adminStore.isOwner ? 'owner' : 'staff'">
              {{ adminStore.isOwner ? '老闆' : '店員' }}
            </span>
          </div>
        </div>
        <div class="mobile-actions">
          <button type="button" class="ghost-btn" @click="router.push('/')">買家端</button>
          <button type="button" class="ghost-btn danger" @click="handleLogout">登出</button>
        </div>
      </div>

      <nav class="aside-nav" aria-label="後台導覽">
        <router-link to="/admin/dashboard" class="nav-link" active-class="active">
          <van-icon name="chart-trending-o" size="17" />
          <span>數據看板</span>
        </router-link>
        <router-link to="/admin/orders" class="nav-link" active-class="active">
          <van-icon name="orders-o" size="17" />
          <span>訂單管理</span>
        </router-link>
        <router-link to="/admin/deliveries" class="nav-link" active-class="active">
          <van-icon name="logistics" size="17" />
          <span>配送與自提</span>
        </router-link>
        <router-link to="/admin/products" class="nav-link" active-class="active">
          <van-icon name="bag-o" size="17" />
          <span>商品與庫存</span>
        </router-link>
        <router-link v-if="adminStore.isOwner" to="/admin/marketing" class="nav-link" active-class="active">
          <van-icon name="coupon-o" size="17" />
          <span>營銷與運費</span>
        </router-link>
        <router-link v-if="adminStore.isOwner" to="/admin/staff" class="nav-link" active-class="active">
          <van-icon name="friends-o" size="17" />
          <span>賬號與權限</span>
        </router-link>
      </nav>

      <div class="aside-footer">
        <button type="button" class="footer-btn" @click="router.push('/')">前往買家商城</button>
        <button type="button" class="footer-btn danger" @click="handleLogout">登出後台</button>
      </div>
    </aside>

    <!-- 主內容區 -->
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
  background: var(--jcc-canvas);
  display: flex;
  flex-direction: column;
}

.admin-aside {
  background: var(--jcc-green);
  color: #ffffff;
  border-bottom: 2px solid var(--jcc-gold);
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
  font-size: 17px;
  font-weight: 900;
  color: #faf8f2;
  line-height: 1.2;
}

.brand-sub {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #c9ddd1;
  margin-top: 3px;
}

.role-chip {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 3px;
}

.role-chip.owner {
  background: rgba(224, 178, 76, 0.24);
  color: #f3cf78;
  border: 1px solid rgba(224, 178, 76, 0.45);
}

.role-chip.staff {
  background: rgba(255, 255, 255, 0.14);
  color: #e2eee7;
}

.mobile-actions {
  display: flex;
  gap: 6px;
}

.ghost-btn {
  border: 1px solid rgba(255, 255, 255, 0.35);
  background: transparent;
  color: #faf8f2;
  font-size: 12px;
  padding: 4px 10px;
  border-radius: 5px;
  cursor: pointer;
}

.ghost-btn.danger {
  border-color: rgba(248, 180, 180, 0.5);
  color: #fecaca;
}

.aside-nav {
  background: #ffffff;
  display: flex;
  overflow-x: auto;
  padding: 0 8px;
  gap: 4px;
  border-top: 1px solid var(--jcc-line);
}

.nav-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 11px 12px;
  font-size: 13px;
  font-weight: 600;
  color: var(--jcc-muted);
  text-decoration: none;
  white-space: nowrap;
  border-bottom: 2.5px solid transparent;
}

.nav-link.active {
  color: var(--jcc-green);
  border-bottom-color: var(--jcc-gold);
}

.aside-footer {
  display: none;
}

.admin-content {
  flex: 1;
  padding: 16px;
  padding-bottom: 44px;
}

.admin-inner {
  max-width: 1080px;
  margin: 0 auto;
}

/* 桌面端切換為左側固定招牌欄 + 右側寬敞工作檯 */
@media (min-width: 860px) {
  .admin-desk {
    flex-direction: row;
  }

  .admin-aside {
    width: 236px;
    flex-shrink: 0;
    position: sticky;
    top: 0;
    height: 100vh;
    display: flex;
    flex-direction: column;
    border-bottom: none;
    border-right: 3px solid var(--jcc-gold);
  }

  .aside-brand {
    padding: 20px 18px 18px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.12);
  }

  .mobile-actions {
    display: none;
  }

  .aside-nav {
    flex: 1;
    background: transparent;
    border-top: none;
    flex-direction: column;
    padding: 14px 10px;
    gap: 4px;
    overflow-x: visible;
  }

  .nav-link {
    padding: 11px 14px;
    border-radius: 8px;
    border-bottom: none;
    border-left: 3px solid transparent;
    color: #cde0d5;
    font-size: 14px;
  }

  .nav-link:hover {
    background: rgba(255, 255, 255, 0.08);
    color: #ffffff;
  }

  .nav-link.active {
    background: rgba(224, 178, 76, 0.16);
    color: #f7dc96;
    border-left-color: var(--jcc-gold-bright);
  }

  .aside-footer {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 14px 14px 18px;
    border-top: 1px solid rgba(255, 255, 255, 0.12);
  }

  .footer-btn {
    width: 100%;
    padding: 9px 12px;
    border-radius: 7px;
    border: 1px solid rgba(255, 255, 255, 0.25);
    background: rgba(255, 255, 255, 0.06);
    color: #f4f7f5;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    text-align: center;
  }

  .footer-btn:hover {
    background: rgba(255, 255, 255, 0.14);
  }

  .footer-btn.danger {
    border-color: rgba(248, 180, 180, 0.35);
    color: #fecaca;
  }

  .admin-content {
    padding: 24px 28px 48px;
  }
}
</style>
