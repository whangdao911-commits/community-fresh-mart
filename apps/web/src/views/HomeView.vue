<template>
  <div class="page-body">
    <!-- 金铲铲雜貨鋪 — 琺瑯深綠 × 黃銅金邊招牌頂欄 -->
    <header class="shop-signboard">
      <div class="signboard-row">
        <div class="brand-lockup">
          <BrandMark :size="38" />
          <div>
            <h1 class="shop-name brand-serif">{{ home?.store.storeName || '金铲铲雜貨鋪' }}</h1>
            <div class="shop-meta tabular-num">
              <span>營業 {{ home?.store.openTime || '08:00' }}–{{ home?.store.closeTime || '20:00' }}</span>
              <span v-if="home?.store.isWithinBusinessHours" class="hours-pill open">營業中</span>
              <span v-else class="hours-pill closed">次日處理時段</span>
            </div>
          </div>
        </div>
        <button type="button" class="coupon-pill-btn" @click="router.push('/coupons')">
          領優惠券
        </button>
      </div>

      <div class="search-trigger" role="button" tabindex="0" @click="router.push('/search')">
        <van-icon name="search" size="16" color="#5e6b62" />
        <span>搜尋今日鮮蔬、時令水果、雞蛋鮮奶…</span>
      </div>
    </header>

    <!-- 非營業時間提醒條 -->
    <div v-if="home && !home.store.isWithinBusinessHours" class="closed-alert">
      <van-icon name="clock-o" />
      <span>目前時間 {{ home.store.currentLocalTime }} 為非營業時間，現在下單將標記為「次日處理」，明早優先備貨。</span>
    </div>

    <!-- 門市公告 -->
    <van-notice-bar
      v-if="announcementText"
      left-icon="volume-o"
      color="#134e36"
      background="#f1efe6"
      class="jcc-notice"
      :text="announcementText"
    />

    <!-- 首頁主推輪播 -->
    <section class="section-pad">
      <van-swipe
        v-if="home?.banners.length"
        class="home-swipe"
        :autoplay="4500"
        indicator-color="#e0b24c"
      >
        <van-swipe-item v-for="b in home.banners" :key="b.id" @click="handleBannerClick(b)">
          <img :src="b.imageUrl" :alt="b.title" class="banner-img" />
        </van-swipe-item>
      </van-swipe>
    </section>

    <!-- 履約承諾條（極簡直述，無多餘裝飾） -->
    <div class="promise-row section-pad">
      <span>免註冊下單</span>
      <span class="sep" aria-hidden="true">/</span>
      <span>到店自提免運費</span>
      <span class="sep" aria-hidden="true">/</span>
      <span v-if="home?.store.freeDeliveryEnabled" class="tabular-num">
        滿 ${{ formatYuan(home.store.freeDeliveryThresholdCents) }} 免運配送
      </span>
      <span v-else>本地社區配送</span>
    </div>

    <!-- 分類陳列架 -->
    <section class="section-pad">
      <div class="fresh-card cat-shelf">
        <button
          v-for="cat in home?.categories || []"
          :key="cat.id"
          type="button"
          class="cat-tile"
          @click="router.push({ path: '/categories', query: { categoryId: String(cat.id) } })"
        >
          <img :src="cat.iconUrl || '/images/cat-veg.svg'" :alt="cat.name" class="cat-icon" />
          <span class="cat-name">{{ cat.name }}</span>
        </button>
      </div>
    </section>

    <!-- 禮券與積分雙欄條 -->
    <section class="section-pad promo-grid">
      <button type="button" class="promo-tile gold-tile" @click="router.push('/coupons')">
        <div class="promo-copy">
          <div class="promo-title">門市優惠券</div>
          <div class="promo-sub">滿減券與立減券免費領</div>
        </div>
        <van-icon name="coupon-o" size="24" color="#9a6b12" />
      </button>
      <button type="button" class="promo-tile green-tile" @click="router.push('/mine/points')">
        <div class="promo-copy">
          <div class="promo-title">我的消費積分</div>
          <div class="promo-sub tabular-num">目前餘額 {{ guestStore.profile?.pointsBalance ?? 0 }} 分</div>
        </div>
        <van-icon name="gold-coin-o" size="24" color="#134e36" />
      </button>
    </section>

    <!-- 今日貨架 -->
    <section class="section-pad">
      <div class="shelf-head">
        <h2 class="brand-serif">今日貨架鮮選</h2>
        <button type="button" class="all-link" @click="router.push('/categories')">查看全部分類</button>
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
    </section>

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
import BrandMark from '../components/BrandMark.vue';
import ProductCard from '../components/ProductCard.vue';
import SkuPickerPopup from '../components/SkuPickerPopup.vue';

const router = useRouter();
const guestStore = useGuestStore();

const loading = ref(true);
const home = ref<HomePayloadDto | null>(null);
const pickerVisible = ref(false);
const activeProduct = ref<ProductListItemDto | null>(null);

const announcementText = computed(() =>
  (home.value?.announcements ?? []).map((a) => a.content).join('    ｜    '),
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
.shop-signboard {
  background: var(--jcc-green);
  color: #ffffff;
  padding: 16px 14px 14px;
  border-bottom: 3px solid var(--jcc-gold);
}

.signboard-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.brand-lockup {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.shop-name {
  margin: 0;
  font-size: 20px;
  font-weight: 900;
  line-height: 1.2;
  color: #faf8f2;
}

.shop-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: #cde0d5;
  margin-top: 3px;
}

.hours-pill {
  padding: 1px 6px;
  border-radius: 3px;
  font-size: 10px;
  font-weight: 700;
}

.hours-pill.open {
  background: rgba(224, 178, 76, 0.22);
  color: #f3cf78;
  border: 1px solid rgba(224, 178, 76, 0.45);
}

.hours-pill.closed {
  background: #faf3e0;
  color: #8a5e0b;
}

.coupon-pill-btn {
  border: 1px solid var(--jcc-gold-bright);
  background: rgba(224, 178, 76, 0.14);
  color: #f7dc96;
  font-size: 12px;
  font-weight: 600;
  padding: 6px 11px;
  border-radius: 6px;
  cursor: pointer;
  white-space: nowrap;
}

.search-trigger {
  margin-top: 12px;
  background: #ffffff;
  color: var(--jcc-muted);
  border-radius: 8px;
  height: 38px;
  padding: 0 12px;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  cursor: pointer;
}

.closed-alert {
  background: var(--jcc-gold-soft);
  color: #7c5308;
  font-size: 12px;
  padding: 8px 14px;
  display: flex;
  align-items: center;
  gap: 6px;
  border-bottom: 1px solid var(--jcc-gold-line);
}

.jcc-notice {
  border-bottom: 1px solid var(--jcc-line);
}

.section-pad {
  padding: 12px 14px 0;
}

.home-swipe {
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--jcc-line);
}

.banner-img {
  width: 100%;
  display: block;
  aspect-ratio: 800 / 320;
  object-fit: cover;
}

.promise-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-size: 11px;
  color: var(--jcc-muted);
  padding-top: 10px;
}

.promise-row .sep {
  color: #c8c4b7;
}

.cat-shelf {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  padding: 12px 6px;
  gap: 4px;
}

.cat-tile {
  border: none;
  background: transparent;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  padding: 2px;
}

.cat-icon {
  width: 44px;
  height: 44px;
}

.cat-name {
  font-size: 11px;
  color: var(--jcc-ink);
  font-weight: 600;
}

.promo-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.promo-tile {
  border-radius: 10px;
  padding: 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  text-align: left;
  cursor: pointer;
}

.gold-tile {
  background: var(--jcc-gold-soft);
  border: 1px solid var(--jcc-gold-line);
}

.green-tile {
  background: var(--jcc-green-soft);
  border: 1px solid #c5dccb;
}

.promo-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--jcc-ink);
}

.promo-sub {
  font-size: 11px;
  color: var(--jcc-muted);
  margin-top: 2px;
}

.shelf-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin: 4px 0 10px;
}

.shelf-head h2 {
  margin: 0;
  font-size: 17px;
  font-weight: 900;
  color: var(--jcc-ink);
}

.all-link {
  border: none;
  background: transparent;
  font-size: 12px;
  font-weight: 600;
  color: var(--jcc-green);
  padding: 2px 0;
  cursor: pointer;
  border-bottom: 1px solid rgba(19, 78, 54, 0.35);
}

.prod-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}
</style>
