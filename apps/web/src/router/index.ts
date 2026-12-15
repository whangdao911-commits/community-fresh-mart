import { createRouter, createWebHistory } from 'vue-router';
import HomeView from '../views/HomeView.vue';
import CategoriesView from '../views/CategoriesView.vue';
import SearchView from '../views/SearchView.vue';
import ProductDetailView from '../views/ProductDetailView.vue';
import CartView from '../views/CartView.vue';
import CheckoutView from '../views/CheckoutView.vue';
import OrdersView from '../views/OrdersView.vue';
import OrderDetailView from '../views/OrderDetailView.vue';
import CouponsView from '../views/CouponsView.vue';
import MineView from '../views/MineView.vue';
import PointsView from '../views/PointsView.vue';
import AddressesView from '../views/AddressesView.vue';
import AdminLoginView from '../views/admin/AdminLoginView.vue';
import AdminDashboardView from '../views/admin/AdminDashboardView.vue';
import AdminOrdersView from '../views/admin/AdminOrdersView.vue';
import AdminDeliveriesView from '../views/admin/AdminDeliveriesView.vue';
import AdminProductsView from '../views/admin/AdminProductsView.vue';
import AdminMarketingView from '../views/admin/AdminMarketingView.vue';
import AdminCustomersView from '../views/admin/AdminCustomersView.vue';
import AdminStaffView from '../views/admin/AdminStaffView.vue';
import { useAdminStore } from '../stores/admin';

export const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    // 买家端
    { path: '/', name: 'home', component: HomeView, meta: { showTabbar: true } },
    { path: '/categories', name: 'categories', component: CategoriesView, meta: { showTabbar: true } },
    { path: '/search', name: 'search', component: SearchView },
    { path: '/products/:id', name: 'product-detail', component: ProductDetailView },
    { path: '/cart', name: 'cart', component: CartView, meta: { showTabbar: true } },
    { path: '/checkout', name: 'checkout', component: CheckoutView },
    { path: '/orders', name: 'orders', component: OrdersView, meta: { showTabbar: true } },
    { path: '/orders/:id', name: 'order-detail', component: OrderDetailView },
    { path: '/coupons', name: 'coupons', component: CouponsView },
    { path: '/mine', name: 'mine', component: MineView, meta: { showTabbar: true } },
    { path: '/mine/points', name: 'points', component: PointsView },
    { path: '/mine/addresses', name: 'addresses', component: AddressesView },

    // 卖家后台
    { path: '/admin', redirect: '/admin/dashboard' },
    { path: '/admin/login', name: 'admin-login', component: AdminLoginView, meta: { isAdmin: true } },
    { path: '/admin/dashboard', name: 'admin-dashboard', component: AdminDashboardView, meta: { isAdmin: true, requiresAdmin: true } },
    { path: '/admin/orders', name: 'admin-orders', component: AdminOrdersView, meta: { isAdmin: true, requiresAdmin: true } },
    { path: '/admin/customers', name: 'admin-customers', component: AdminCustomersView, meta: { isAdmin: true, requiresAdmin: true } },
    { path: '/admin/deliveries', name: 'admin-deliveries', component: AdminDeliveriesView, meta: { isAdmin: true, requiresAdmin: true } },
    { path: '/admin/products', name: 'admin-products', component: AdminProductsView, meta: { isAdmin: true, requiresAdmin: true } },
    { path: '/admin/marketing', name: 'admin-marketing', component: AdminMarketingView, meta: { isAdmin: true, requiresAdmin: true, requiresOwner: true } },
    { path: '/admin/staff', name: 'admin-staff', component: AdminStaffView, meta: { isAdmin: true, requiresAdmin: true, requiresOwner: true } },

    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
});

router.beforeEach(async (to) => {
  if (!to.meta.requiresAdmin) return true;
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
