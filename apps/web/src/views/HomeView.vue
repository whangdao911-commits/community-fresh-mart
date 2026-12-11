<template>
  <div class="page-body">
    <!-- 頂部社區店招牌與營業狀態 -->
    <header class="home-header">
      <div class="store-top-row">
        <div>
          <div class="store-title">
            <van-icon name="shop-o" />
            <span>{{ home?.store.storeName || '鄰里鮮生社區店' }}</span>
          </div>
          <div class="store-hours">
            營業時間 {{ home?.store.openTime || '08:00' }}–{{ home?.store.closeTime || '20:00' }}
            ·
            <span v-if="home?.store.isWithinBusinessHours" class="status-open">營業中</span>
            <span v-else class="status-closed">非營業時間（下單次日處理）</span>
          </div>
        </div>
        <van-button size="mini" round plain color="#ffffff" @click="router.push('/coupons')">
          領優惠券
        </van-button>
      </div>

      <van-search
        shape="round"
        readonly
        background="transparent"
        placeholder="搜新鮮蔬菜、草莓、土雞蛋、鮮牛奶..."
        @click="router.push('/search')"
      />
    </header>

    <!-- 非營業時間提醒條 -->
    <div v-if="home && !home.store.isWithinBusinessHours" class="closed-alert">
      <van-icon name="clock-o" />
      <span>當前時間 {{ home.store.currentLocalTime }} 不在營業時間內，現在下單將自動標記為「次日處理」</span>
    </div>

    <!-- 首頁公告滾動欄 -->
    <van-notice-bar
      v-if="announcementText"
      left-icon="volume-o"
      color="#15803d"
      background="#ecfdf5"
      :text="announcementText"
    />

    <!-- 輪播 Banner -->
    <div class="section-pad">
      <van-swipe
        v-if="home?.banners.length"
        class="home-swipe"
        :autoplay="4000"
        indicator-color="#ffffff"
      >
        <van-swipe-item v-for="b in home.banners" :key="b.id" @click="handleBannerClick(b)">
          <img :src="b.imageUrl" :alt="b.title" class="banner-img" />
        </van-swipe-item>
      </van-swipe>
    </div>

    <!-- 快捷服務條 -->
    <div class="service-strip section-pad">
      <div class="strip-item">
        <van-icon name="passed" color="#16a34a" />
        <span>免注冊直接下單</span>
      </div>
      <div class="strip-item">
        <van-icon name="shop-collect-o" color="#16a34a" />
        <span>到店自提 0 運費</span>
      </div>
      <div class="strip-item">
        <van-icon name="logistics" color="#16a34a" />
        <span v-if="home?.store.freeDeliveryEnabled">
          滿 ¥{{ formatYuan(home.store.freeDeliveryThresholdCents) }} 免運
        </span>
        <span v-else>社區極速配送</span>
      </div>
    </div>

    <!-- 商品分類導航 -->
    <div class="section-pad">
      <div class="fresh-card cat-grid">
        <div
          v-for="cat in home?.categories || []"
          :key="cat.id"
          class="cat-item"
          @click="router.push({ path: '/categories', query: { categoryId: String(cat.id) } })"
        >
          <img :src="cat.iconUrl || '/images/cat-veg.svg'" :alt="cat.name" class="cat-icon" />
          <span class="cat-name">{{ cat.name }}</span>
        </div>
      </div>
    </div>

    <!-- 優惠券與積分快捷入口 -->
    <div class="section-pad promo-row">
      <div class="promo-card coupon-card" @click="router.push('/coupons')">
        <div>
          <div class="promo-title">鄰里領券中心</div>
          <div class="promo-sub">滿減券、立減券免費領</div>
        </div>
        <van-icon name="coupon-o" size="28" color="#d97706" />
      </div>
      <div class="promo-card points-card" @click="router.push('/mine/points')">
        <div>
          <div class="promo-title">我的積分</div>
          <div class="promo-sub">目前 {{ guestStore.profile?.pointsBalance ?? 0 }} 分</div>
        </div>
        <van-icon name="gold-coin-o" size="28" color="#16a34a" />
      </div>
    </div>

    <!-- 今日新鮮推薦 -->
    <div class="section-pad">
      <div class="section-head">
        <h3>今日社區鮮選</h3>
        <span class="more-link" @click="router.push('/categories')">全部商品 →</span>
      </div>

      <van-skeleton v-if="loading" title :row="6" />
      <div v-else class="prod-grid">
        <ProductCard
          v-for="prod in home?.featuredProducts || []"
          :key="prod.id"
          :product="prod"
          @quick-add="openQuickAdd"
        />
      </div>
    </div>

    <SkuPickerPopup
      v-model:show="pickerVisible"
      :product="activeProduct"
      :skus="activeProduct?.skus || []"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { showFailToast } from 'vant';
import {
  formatYuan,
  type BannerDto,
  type HomePayloadDto,
  type ProductListItemDto,
} from '@fresh/shared';
import { apiRequest } from '../api/client';
import { useGuestStore } from '../stores/guest';
import ProductCard from '../components/ProductCard.vue';
import SkuPickerPopup from '../components/SkuPickerPopup.vue';

const router = useRouter();
const guestStore = useGuestStore();

const loading = ref(true);
const home = ref<HomePayloadDto | null>(null);
const pickerVisible = ref(false);
const activeProduct = ref<ProductListItemDto | null>(null);

const announcementText = computed(() =>
  (home.value?.announcements ?? []).map((a) => a.content).join('   |   '),
);

async function loadHome() {
  loading.value = true;
  try {
    const { data } = await apiRequest<HomePayloadDto>('/api/v1/store/home');
    home.value = data;
    guestStore.storeSettings = data.store;
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '首頁載入失敗');
  } finally {
    loading.value = false;
  }
}

function handleBannerClick(b: BannerDto) {
  if (b.linkType === 'PRODUCT' && b.linkTargetId) {
    router.push(`/products/${b.linkTargetId}`);
  } else if (b.linkType === 'CATEGORY' && b.linkTargetId) {
    router.push({ path: '/categories', query: { categoryId: String(b.linkTargetId) } });
  } else if (b.linkType === 'COUPON') {
    router.push('/coupons');
  }
}

function openQuickAdd(prod: ProductListItemDto) {
  activeProduct.value = prod;
  pickerVisible.value = true;
}

onMounted(loadHome);
</script>

<style scoped>
.home-header {
  background: linear-gradient(135deg, #15803d 0%, #22c55e 100%);
  padding: 14px 12px 6px;
  color: #ffffff;
}

.store-top-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4px 6px;
}

.store-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 17px;
  font-weight: 800;
}

.store-hours {
  font-size: 11px;
  opacity: 0.92;
  margin-top: 3px;
}

.status-open {
  background: rgba(255, 255, 255, 0.25);
  padding: 1px 6px;
  border-radius: 999px;
  font-weight: 700;
}

.status-closed {
  background: #fef3c7;
  color: #92400e;
  padding: 1px 6px;
  border-radius: 999px;
  font-weight: 700;
}

.closed-alert {
  background: #fffbeb;
  color: #92400e;
  font-size: 12px;
  padding: 8px 12px;
  display: flex;
  align-items: center;
  gap: 6px;
  border-bottom: 1px solid #fde68a;
}

.section-pad {
  padding: 10px 12px 0;
}

.home-swipe {
  border-radius: 14px;
  overflow: hidden;
  box-shadow: 0 4px 16px rgba(22, 101, 52, 0.12);
}

.banner-img {
  width: 100%;
  display: block;
  aspect-ratio: 800 / 340;
  object-fit: cover;
}

.service-strip {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: #475569;
  padding-top: 10px;
}

.strip-item {
  display: flex;
  align-items: center;
  gap: 4px;
}

.cat-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  padding: 12px 6px;
  gap: 4px;
}

.cat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}

.cat-icon {
  width: 44px;
  height: 44px;
  border-radius: 12px;
}

.cat-name {
  font-size: 11px;
  color: #1e293b;
  font-weight: 600;
}

.promo-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.promo-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px;
  border-radius: 14px;
  cursor: pointer;
}

.coupon-card {
  background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%);
  border: 1px solid #fde68a;
}

.points-card {
  background: linear-gradient(135deg, #ecfdf5 0%, #dcfce7 100%);
  border: 1px solid #bbf7d0;
}

.promo-title {
  font-size: 14px;
  font-weight: 700;
  color: #18221b;
}

.promo-sub {
  font-size: 11px;
  color: #64748b;
  margin-top: 3px;
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 4px 0 10px;
}

.section-head h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
}

.more-link {
  font-size: 12px;
  color: #16a34a;
  cursor: pointer;
}

.prod-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}
</style>
