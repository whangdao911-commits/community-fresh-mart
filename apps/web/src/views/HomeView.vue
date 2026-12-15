<template>
  <div class="page-body">
    <!-- 深绿色直铺顶部品牌与搜索区 -->
    <div class="home-green-top">
      <header class="apple-nav">
        <div class="nav-brand">
          <BrandMark :size="30" />
          <span class="nav-title">{{ home?.store.storeName || '金铲铲杂货铺' }}</span>
        </div>
        <div class="nav-right">
          <span v-if="home?.store.isWithinBusinessHours" class="status-chip open">
            <span class="live-dot" />
            <span>营业中</span>
          </span>
          <span v-else class="status-chip closed">次日处理</span>
          <button type="button" class="nav-cta" @click="router.push('/coupons')">领券</button>
        </div>
      </header>

      <!-- 门店大标题 + 营业信息 + 搜索框 -->
      <section class="hero-intro">
        <h1 class="large-title">{{ home?.store.storeName || '金铲铲杂货铺' }}</h1>
        <p class="hero-sub tabular-num">
          营业时间 {{ home?.store.openTime || '08:00' }}–{{ home?.store.closeTime || '20:00' }}
          ·
          <template v-if="home?.store.freeDeliveryEnabled">
            满 <span class="hero-sub-accent">${{ formatYuan(home.store.freeDeliveryThresholdCents) }}</span> 免运配送
          </template>
          <template v-else>社区本地配送与到店自提</template>
        </p>

        <button type="button" class="ios-search" @click="router.push('/search')">
          <van-icon name="search" size="17" color="#475569" />
          <span class="search-placeholder">搜索新鲜蔬果、时令水果、日常食品</span>
          <span class="search-go-pill">搜索</span>
        </button>
      </section>
    </div>

    <!-- 非营业时间精简提醒 -->
    <div v-if="home && !home.store.isWithinBusinessHours" class="section-pad">
      <div class="closed-pill">
        <van-icon name="clock-o" size="15" />
        <span>目前 {{ home.store.currentLocalTime }} 为非营业时间，下单将自动标记为「次日处理」。</span>
      </div>
    </div>

    <!-- 门店公告（静谧单行条） -->
    <div v-if="announcementText" class="section-pad">
      <div class="notice-shell">
        <van-notice-bar
          left-icon="volume-o"
          color="#1d1d1f"
          background="transparent"
          :text="announcementText"
        />
      </div>
    </div>

    <!-- Apple Store 风格焦点轮播 -->
    <section class="section-pad">
      <van-swipe
        v-if="home?.banners.length"
        class="apple-swipe"
        :autoplay="4500"
        indicator-color="#0071e3"
      >
        <van-swipe-item v-for="b in home.banners" :key="b.id" @click="handleBannerClick(b)">
          <img :src="b.imageUrl" :alt="b.title" class="banner-img" />
        </van-swipe-item>
      </van-swipe>
    </section>

    <!-- 统一白色面板：分类入口 + 优惠券/积分（单一面板 + Hairline，遵循 Apple Design Skill） -->
    <section class="section-pad">
      <div class="apple-panel">
        <div class="cat-row">
          <button
            v-for="cat in homeCategories"
            :key="cat.id"
            type="button"
            class="cat-btn"
            @click="router.push({ path: '/categories', query: { categoryId: String(cat.id) } })"
          >
            <img :src="cat.iconUrl || '/images/cat-veg.svg'" :alt="cat.name" class="cat-icon" />
            <span class="cat-label">{{ cat.name }}</span>
          </button>
        </div>

        <div class="hairline-sep" />

        <div class="utility-split">
          <button type="button" class="utility-cell" @click="router.push('/coupons')">
            <div>
              <div class="u-title">门店优惠券</div>
              <div class="u-sub">满减券免费领取</div>
            </div>
            <van-icon name="coupon-o" size="20" color="#0071e3" />
          </button>
          <div class="v-hairline" />
          <button type="button" class="utility-cell" @click="router.push('/mine/points')">
            <div>
              <div class="u-title">我的积分</div>
              <div class="u-sub tabular-num">{{ guestStore.profile?.pointsBalance ?? 0 }} 分可用</div>
            </div>
            <van-icon name="gold-coin-o" size="20" color="#0071e3" />
          </button>
        </div>
      </div>
    </section>

    <!-- 今日精选商品网格 -->
    <section class="section-pad prod-section">
      <div class="sec-head">
        <h2>今日鲜选</h2>
        <button type="button" class="see-all" @click="router.push('/categories')">查看全部</button>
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
  (home.value?.announcements ?? []).map((a) => a.content).join('     '),
);

const homeCategories = computed(() =>
  (home.value?.categories ?? []).filter((c) => c.showOnHome !== false).slice(0, 10),
);

async function loadHome() {
  loading.value = true;
  try {
    const { data } = await apiRequest<HomePayloadDto>('/api/v1/store/home');
    home.value = data;
    guestStore.storeSettings = data.store;
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '首页加载失败');
  } finally {
    loading.value = false;
  }
}

function openExternalLink(url: string) {
  const win = window.open(url, '_blank', 'noopener,noreferrer');
  if (!win) {
    window.location.href = url;
  }
}

function handleBannerClick(b: BannerDto) {
  if (b.linkType === 'PRODUCT' && b.linkTargetId) {
    router.push(`/products/${b.linkTargetId}`);
  } else if (b.linkType === 'CATEGORY' && b.linkTargetId) {
    router.push({ path: '/categories', query: { categoryId: String(b.linkTargetId) } });
  } else if (b.linkType === 'COUPON') {
    router.push('/coupons');
  } else if (b.linkType === 'WHATSAPP' && b.linkUrl) {
    const raw = b.linkUrl.trim();
    if (/^https?:\/\//i.test(raw)) {
      openExternalLink(raw);
    } else {
      const digits = raw.replace(/\D/g, '');
      if (digits) {
        const text = encodeURIComponent(`你好，我想咨询「${b.title}」相关服务`);
        openExternalLink(`https://wa.me/${digits}?text=${text}`);
      }
    }
  } else if (b.linkType === 'TELEGRAM' && b.linkUrl) {
    const raw = b.linkUrl.trim();
    if (/^(https?:\/\/|tg:\/\/)/i.test(raw)) {
      openExternalLink(raw);
    } else {
      const handle = raw.replace(/^@+/, '').replace(/^t\.me\//i, '');
      if (handle) {
        openExternalLink(`https://t.me/${handle}`);
      }
    }
  } else if (b.linkType === 'URL' && b.linkUrl) {
    const raw = b.linkUrl.trim();
    if (/^javascript:/i.test(raw)) return;
    const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    openExternalLink(url);
  }
}

function openQuickAdd(prod: ProductListItemDto) {
  activeProduct.value = prod;
  pickerVisible.value = true;
}

onMounted(loadHome);
</script>

<style scoped>
.home-green-top {
  background: linear-gradient(180deg, #0f3825 0%, #165035 100%);
  border-radius: 0;
  padding-bottom: 18px;
}

.apple-nav {
  position: sticky;
  top: 0;
  z-index: 30;
  height: 52px;
  padding: 0 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: rgba(15, 56, 37, 0.92);
  backdrop-filter: saturate(180%) blur(18px);
  -webkit-backdrop-filter: saturate(180%) blur(18px);
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.nav-brand {
  display: flex;
  align-items: center;
  gap: 9px;
}

.nav-title {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: #ffffff;
}

.nav-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.status-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: var(--r-pill);
}

.status-chip.open {
  background: rgba(48, 209, 88, 0.22);
  color: #86efac;
}

.status-chip.closed {
  background: rgba(255, 196, 86, 0.22);
  color: #fde68a;
}

.nav-cta {
  border: none;
  background: #ffffff;
  color: #12422c;
  font-size: 12px;
  font-weight: 700;
  padding: 6px 14px;
  border-radius: var(--r-pill);
  cursor: pointer;
  transition: transform 0.15s var(--ease-out-quart), opacity 0.15s;
}

.hero-intro {
  padding: 12px 18px 0;
}

.large-title {
  margin: 0;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.18;
  color: #ffffff;
}

.hero-sub {
  margin: 5px 0 13px;
  font-size: 12.5px;
  color: rgba(255, 255, 255, 0.82);
}

.hero-sub-accent {
  color: #ffffff;
  font-weight: 700;
}

.ios-search {
  width: 100%;
  height: 44px;
  border: none;
  border-radius: 999px;
  background: #ffffff;
  color: #64748b;
  padding: 3px 4px 3px 14px;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
  cursor: pointer;
  text-align: left;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.12);
}

.search-placeholder {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #64748b;
}

.search-go-pill {
  flex-shrink: 0;
  height: 36px;
  padding: 0 18px;
  border-radius: 999px;
  background: #165035;
  color: #ffffff;
  font-size: 13px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.section-pad {
  padding: 14px 18px 0;
}

.closed-pill {
  background: var(--heat-bg);
  color: #b54700;
  border-radius: var(--r-sheet);
  padding: 10px 14px;
  font-size: 12px;
  font-weight: 500;
  display: flex;
  align-items: center;
  gap: 8px;
}

.notice-shell {
  background: var(--surface);
  border-radius: var(--r-sheet);
  box-shadow: var(--sh-card);
  overflow: hidden;
}

.apple-swipe {
  border-radius: var(--r-panel);
  overflow: hidden;
  box-shadow: var(--sh-panel);
}

.banner-img {
  width: 100%;
  display: block;
  aspect-ratio: 800 / 340;
  object-fit: cover;
}

.cat-row {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  padding: 16px 8px 14px;
  row-gap: 12px;
  column-gap: 4px;
}

.cat-btn {
  border: none;
  background: transparent;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  padding: 4px 2px;
  transition: transform 0.18s var(--ease-out-quart);
}

.cat-icon {
  width: 46px;
  height: 46px;
  border-radius: var(--r-thumb);
  object-fit: cover;
}

.cat-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--text);
}

.hairline-sep {
  height: 1px;
  background: var(--hairline);
  margin: 0 16px;
}

.utility-split {
  display: flex;
  align-items: stretch;
}

.utility-cell {
  flex: 1;
  border: none;
  background: transparent;
  padding: 14px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s;
}

.utility-cell:hover {
  background: var(--hover);
}

.v-hairline {
  width: 1px;
  background: var(--hairline);
  margin: 12px 0;
}

.u-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}

.u-sub {
  font-size: 12px;
  color: var(--text-2);
  margin-top: 2px;
}

.prod-section {
  padding-top: 22px;
}

.sec-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 14px;
}

.sec-head h2 {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.025em;
  color: var(--text);
}

.see-all {
  border: none;
  background: transparent;
  color: var(--accent);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  padding: 4px 0;
}

.prod-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}
</style>
