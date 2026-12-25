import { createRouter, createWebHistory } from 'vue-router';
import HomeView from '../views/HomeView.vue';

export const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    // 买家端（首页同步加载，其余路由按需懒加载）
    { path: '/', name: 'home', component: HomeView, meta: { showTabbar: true } },
    { path: '/categories', name: 'categories', component: () => import('../views/CategoriesView.vue'), meta: { showTabbar: true } },
    { path: '/search', name: 'search', component: () => import('../views/SearchView.vue') },
    { path: '/products/:id', name: 'product-detail', component: () => import('../views/ProductDetailView.vue') },
    { path: '/cart', name: 'cart', component: () => import('../views/CartView.vue'), meta: { showTabbar: true } },
    { path: '/checkout', name: 'checkout', component: () => import('../views/CheckoutView.vue') },
    { path: '/orders', name: 'orders', component: () => import('../views/OrdersView.vue'), meta: { showTabbar: true } },
    { path: '/orders/:id', name: 'order-detail', component: () => import('../views/OrderDetailView.vue') },
    { path: '/coupons', name: 'coupons', component: () => import('../views/CouponsView.vue') },
    { path: '/mine', name: 'mine', component: () => import('../views/MineView.vue'), meta: { showTabbar: true } },
    { path: '/mine/points', name: 'points', component: () => import('../views/PointsView.vue') },
    { path: '/mine/addresses', name: 'addresses', component: () => import('../views/AddressesView.vue') },
    { path: '/mine/air-track', name: 'air-track', component: () => import('../views/AirTrackView.vue') },

    // 卖家后台（独立分包懒加载，买家端完全不加载后台代码）
    { path: '/admin', redirect: '/admin/dashboard' },
    { path: '/admin/login', name: 'admin-login', component: () => import('../views/admin/AdminLoginView.vue'), meta: { isAdmin: true } },
    { path: '/admin/dashboard', name: 'admin-dashboard', component: () => import('../views/admin/AdminDashboardView.vue'), meta: { isAdmin: true, requiresAdmin: true } },
    { path: '/admin/orders', name: 'admin-orders', component: () => import('../views/admin/AdminOrdersView.vue'), meta: { isAdmin: true, requiresAdmin: true } },
    { path: '/admin/customers', name: 'admin-customers', component: () => import('../views/admin/AdminCustomersView.vue'), meta: { isAdmin: true, requiresAdmin: true } },
    { path: '/admin/deliveries', name: 'admin-deliveries', component: () => import('../views/admin/AdminDeliveriesView.vue'), meta: { isAdmin: true, requiresAdmin: true } },
    { path: '/admin/air', name: 'admin-air', component: () => import('../views/admin/AdminAirShipmentsView.vue'), meta: { isAdmin: true, requiresAdmin: true } },
    { path: '/admin/products', name: 'admin-products', component: () => import('../views/admin/AdminProductsView.vue'), meta: { isAdmin: true, requiresAdmin: true } },
    { path: '/admin/marketing', name: 'admin-marketing', component: () => import('../views/admin/AdminMarketingView.vue'), meta: { isAdmin: true, requiresAdmin: true, requiresOwner: true } },
    { path: '/admin/staff', name: 'admin-staff', component: () => import('../views/admin/AdminStaffView.vue'), meta: { isAdmin: true, requiresAdmin: true, requiresOwner: true } },

    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
});

router.beforeEach(async (to) => {
  if (!to.meta.requiresAdmin) return true;
  const { useAdminStore } = await import('../stores/admin');
  const adminStore = useAdminStore();
  if (!adminStore.user) {
    await adminStore.fetchMe();
  }
  if (!adminStore.isAuthenticated) {
    return '/admin/login';
  }
  if (to.meta.requiresOwner && !adminStore.isOwner) {
    return '/admin/dashboard';
  }
  return true;
});
