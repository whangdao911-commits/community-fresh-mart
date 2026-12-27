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
          <button type="button" class="pill-btn danger" @click="handleLogout">退出</button>
        </div>
      </div>

      <!-- 一级功能栏：H5 端左侧常驻「功能列表」按钮 + 横向快捷栏，桌面端为左侧竖向菜单 -->
      <div class="nav-bar-shell">
        <button
          type="button"
          class="mobile-list-btn"
          :class="{ open: mobileMenuVisible }"
          aria-label="展开一级功能列表"
          @click="mobileMenuVisible = true"
        >
          <van-icon name="apps-o" size="16" />
          <span>功能列表</span>
        </button>

        <nav class="aside-nav" aria-label="后台导航">
          <router-link
            v-for="item in navItems"
            :key="item.to"
            :to="item.to"
            class="nav-link"
            active-class="active"
          >
            <van-icon :name="item.icon" size="17" />
            <span>{{ item.label }}</span>
          </router-link>
        </nav>
      </div>

      <div class="aside-footer">
        <button type="button" class="footer-btn" @click="router.push('/')">前往买家商城</button>
        <button type="button" class="footer-btn danger" @click="handleLogout">退出登录后台</button>
      </div>
    </aside>

    <!-- H5 手机端一级功能全列表抽屉（单手一键直达全部模块） -->
    <van-popup
      v-model:show="mobileMenuVisible"
      position="bottom"
      round
      closeable
      :style="{ maxHeight: '84vh' }"
    >
      <div class="mobile-menu-sheet">
        <div class="sheet-head">
          <div class="sheet-title">后台一级功能列表</div>
          <div class="sheet-sub" v-if="activeNavItem">
            当前页面：<strong>{{ activeNavItem.label }}</strong>
          </div>
        </div>

        <div class="sheet-list" role="menu">
          <button
            v-for="item in navItems"
            :key="item.to"
            type="button"
            role="menuitem"
            class="sheet-row"
            :class="{ active: isNavActive(item.to) }"
            @click="navigateMobile(item.to)"
          >
            <span class="sheet-icon-box" :class="{ active: isNavActive(item.to) }">
              <van-icon :name="item.icon" size="20" />
            </span>
            <span class="sheet-row-body">
              <strong>{{ item.label }}</strong>
              <small>{{ item.desc }}</small>
            </span>
            <span v-if="isNavActive(item.to)" class="sheet-current-tag">当前</span>
            <van-icon v-else name="arrow" size="14" color="#aeaeb2" />
          </button>
        </div>

        <div class="sheet-footer">
          <button type="button" class="sheet-foot-btn" @click="navigateMobile('/')">
            <van-icon name="shop-o" size="16" />
            <span>前往买家商城</span>
          </button>
          <button type="button" class="sheet-foot-btn danger" @click="handleLogout">
            <van-icon name="close" size="16" />
            <span>退出后台</span>
          </button>
        </div>
      </div>
    </van-popup>

    <!-- 主工作区（苹果冷灰底 #f5f5f7） -->
    <main class="admin-content">
      <div class="admin-inner">
        <slot />
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAdminStore } from '../stores/admin';
import BrandMark from './BrandMark.vue';

interface AdminNavItem {
  to: string;
  icon: string;
  label: string;
  desc: string;
  ownerOnly?: boolean;
}

const ALL_NAV_ITEMS: AdminNavItem[] = [
  { to: '/admin/dashboard', icon: 'chart-trending-o', label: '数据看板', desc: '营业额、订单概况与待办预警' },
  { to: '/admin/orders', icon: 'orders-o', label: '订单管理', desc: '接单备货、退款处理与删单' },
  { to: '/admin/customers', icon: 'contact-o', label: '用户统计', desc: '访客统计与顾客下单排行' },
  { to: '/admin/deliveries', icon: 'logistics', label: '配送与自提', desc: '派单配送与自提码核销' },
  { to: '/admin/air', icon: 'guide-o', label: '空运管理', desc: '空运单号、入仓、重量与运费' },
  { to: '/admin/products', icon: 'bag-o', label: '商品与库存', desc: '商品售价/进货价、分类与库存' },
  { to: '/admin/marketing', icon: 'coupon-o', label: '营销与运费', desc: '优惠券、Banner、运费与风控', ownerOnly: true },
  { to: '/admin/staff', icon: 'friends-o', label: '账号与权限', desc: '老板与店员账号管理', ownerOnly: true },
];

const route = useRoute();
const router = useRouter();
const adminStore = useAdminStore();
const mobileMenuVisible = ref(false);

const navItems = computed(() =>
  ALL_NAV_ITEMS.filter((item) => !item.ownerOnly || adminStore.isOwner),
);

function isNavActive(path: string): boolean {
  return route.path === path || route.path.startsWith(`${path}/`);
}

const activeNavItem = computed(() => navItems.value.find((item) => isNavActive(item.to)) ?? null);

function navigateMobile(to: string) {
  mobileMenuVisible.value = false;
  if (route.path !== to) {
    router.push(to);
  }
}

function handleLogout() {
  mobileMenuVisible.value = false;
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
  background: rgba(245, 245, 247, 0.88);
  backdrop-filter: saturate(180%) blur(20px);
  -webkit-backdrop-filter: saturate(180%) blur(20px);
  border-bottom: 1px solid var(--hairline);
  position: sticky;
  top: 0;
  z-index: 30;
}

.aside-brand {
  padding: 12px 14px 8px;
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
  flex-shrink: 0;
}

.pill-btn {
  border: none;
  background: var(--fill-2);
  color: var(--text);
  font-size: 12px;
  font-weight: 600;
  padding: 5px 11px;
  border-radius: var(--r-pill);
  cursor: pointer;
}

.pill-btn.danger {
  background: var(--red-bg);
  color: var(--red);
}

/* H5 一级功能栏容器：左侧常驻列表按钮 + 右侧可滑动标签 */
.nav-bar-shell {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 12px 10px;
}

.mobile-list-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
  border: 1px solid rgba(0, 113, 227, 0.22);
  background: #ffffff;
  color: var(--accent);
  font-size: 12.5px;
  font-weight: 700;
  padding: 6px 11px;
  border-radius: var(--r-pill);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.05);
  cursor: pointer;
}

.mobile-list-btn.open {
  background: var(--accent);
  color: #ffffff;
  border-color: var(--accent);
}

.aside-nav {
  flex: 1;
  min-width: 0;
  display: flex;
  overflow-x: auto;
  gap: 6px;
  scrollbar-width: none;
}

.aside-nav::-webkit-scrollbar {
  display: none;
}

.nav-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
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

/* H5 底部功能列表抽屉 */
.mobile-menu-sheet {
  padding: 18px 16px calc(18px + env(safe-area-inset-bottom, 0px));
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.sheet-head {
  padding-right: 28px;
}

.sheet-title {
  font-size: 17px;
  font-weight: 700;
  color: var(--text);
}

.sheet-sub {
  font-size: 12px;
  color: var(--text-2);
  margin-top: 3px;
}

.sheet-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sheet-row {
  width: 100%;
  border: 1px solid var(--hairline);
  background: #ffffff;
  border-radius: 14px;
  padding: 11px 12px;
  display: flex;
  align-items: center;
  gap: 12px;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}

.sheet-row.active {
  background: rgba(0, 113, 227, 0.08);
  border-color: rgba(0, 113, 227, 0.32);
}

.sheet-icon-box {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  background: #f5f5f7;
  color: var(--text);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.sheet-icon-box.active {
  background: var(--accent);
  color: #ffffff;
}

.sheet-row-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sheet-row-body strong {
  font-size: 14.5px;
  font-weight: 700;
  color: var(--text);
}

.sheet-row-body small {
  font-size: 12px;
  color: var(--text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sheet-current-tag {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 99px;
  background: var(--accent);
  color: #ffffff;
  flex-shrink: 0;
}

.sheet-footer {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  padding-top: 4px;
}

.sheet-foot-btn {
  border: none;
  border-radius: 12px;
  padding: 11px 12px;
  background: var(--fill-2);
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
}

.sheet-foot-btn.danger {
  background: var(--red-bg);
  color: var(--red);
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

  .mobile-actions,
  .mobile-list-btn {
    display: none;
  }

  .nav-bar-shell {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    padding: 0;
    gap: 0;
    overflow-y: auto;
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
