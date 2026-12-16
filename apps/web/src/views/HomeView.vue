<template>
  <div class="page-body jcc-landing-bg">
    <!-- 金铲黄顶部品牌栏 + 搜索栏 + 营业状态 -->
    <header class="homehead">
      <div class="brand">
        <h1 class="brand-h1">
          <JccArt :id="8" :size="40" />
          <span>{{ home?.store.storeName || '金铲铲杂货铺' }}</span>
        </h1>
        <button type="button" class="take-pill" @click="router.push('/coupons')">
          <JccArt :id="11" :size="24" />
          <span>领券</span>
        </button>
      </div>

      <button type="button" class="jcc-searchbar" @click="router.push('/search')">
        <van-icon name="search" size="18" color="#7b7163" />
        <span class="search-ph">搜索水果、茶叶、白酒、零食、日用好物</span>
        <b class="search-btn">搜索</b>
      </button>

      <div class="availability">
        <span class="avail-left">
          <van-icon name="clock-o" size="15" />
          <template v-if="home?.store.isWithinBusinessHours">
            营业中 {{ home?.store.openTime }}–{{ home?.store.closeTime }} · 配送 / 自提
          </template>
          <template v-else>
            非营业时间（{{ home?.store.openTime || '08:00' }}–{{ home?.store.closeTime || '20:00' }}）· 订单次日处理
          </template>
        </span>
        <button type="button" class="avail-more" @click="showDeliveryTip">
          <span>
            <template v-if="home?.store.freeDeliveryEnabled">
              满 ${{ formatYuan(home.store.freeDeliveryThresholdCents) }} 免运
            </template>
            <template v-else>配送说明</template>
          </span>
          <van-icon name="arrow" size="13" />
        </button>
      </div>
    </header>

    <main class="jcc-pad">
      <!-- 门店公告 -->
      <div v-if="announcementText" class="notice-shell">
        <van-notice-bar
          left-icon="volume-o"
          color="#884708"
          background="transparent"
          :text="announcementText"
        />
      </div>

      <!-- 首页轮播 Banner（完整保留后台上传图片与 WhatsApp / Telegram / 网址跳转） -->
      <section v-if="home?.banners.length" class="banner-wrap">
        <van-swipe class="jcc-swipe" :autoplay="4500" indicator-color="#ffc23d">
          <van-swipe-item v-for="(b, idx) in home.banners" :key="b.id" @click="handleBannerClick(b)">
            <img
              :src="b.imageUrl"
              :alt="b.title"
              width="800"
              height="340"
              :loading="idx === 0 ? 'eager' : 'lazy'"
              :fetchpriority="idx === 0 ? 'high' : 'auto'"
              decoding="async"
              class="banner-img"
            />
          </van-swipe-item>
        </van-swipe>
      </section>

      <!-- 分类快捷入口（后台可勾选，首页最多展示 10 个，3D 金铲黄图集图标） -->
      <section v-if="homeCategories.length" class="jcc-cats">
        <button
          v-for="cat in homeCategories"
          :key="cat.id"
          type="button"
          class="cat-btn"
          @click="router.push({ path: '/categories', query: { categoryId: String(cat.id) } })"
        >
          <img
            v-if="isCustomUploadedIcon(cat.iconUrl)"
            :src="cat.iconUrl || ''"
            :alt="cat.name"
            class="cat-custom-img"
          />
          <JccArt v-else :id="getCategoryArtId(cat.name)" :size="44" />
          <span class="cat-label">{{ cat.name }}</span>
        </button>
      </section>

      <!-- 领券与积分双栏福利卡 -->
      <section class="jcc-benefits">
        <button type="button" class="benefit-btn" @click="router.push('/coupons')">
          <JccArt :id="11" :size="46" />
          <span>
            <b>门店优惠券</b>
            <small>满减券免费领</small>
          </span>
        </button>
        <button type="button" class="benefit-btn" @click="router.push('/mine/points')">
          <JccArt :id="14" :size="46" />
          <span>
            <b>我的积分</b>
            <small class="tabular-num">{{ guestStore.profile?.pointsBalance ?? 0 }} 分可用</small>
          </span>
        </button>
      </section>

      <!-- 小店精选商品网格（完整使用线上真实商品图） -->
      <div class="jcc-sec">
        <h2>小店精选</h2>
        <button type="button" class="sec-more" @click="router.push('/categories')">
          <span>查看全部</span>
          <van-icon name="arrow" size="14" />
        </button>
      </div>

      <van-skeleton v-if="loading && !home" title :row="6" />
      <div v-else-if="!(home?.featuredProducts?.length)" class="jcc-empty-box">
        <JccArt :id="18" :size="96" />
        <h3>暂时没有上架商品</h3>
        <p>请稍后再来看看</p>
      </div>
      <div v-else class="prod-grid">
        <ProductCard
          v-for="(prod, idx) in home?.featuredProducts || []"
          :key="prod.id"
          :product="prod"
          :eager="idx < 2"
          @quick-add="openQuickAdd"
        />
      </div>

      <div class="jcc-end">{{ home?.store.storeName || '金铲铲杂货铺' }} · 社区精选直达</div>
    </main>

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
import { showDialog, showFailToast } from 'vant';
import {
  formatYuan,
  type BannerDto,
  type HomePayloadDto,
  type ProductListItemDto,
} from '@fresh/shared';
import { apiRequest } from '../api/client';
import { useGuestStore } from '../stores/guest';
import { getCategoryArtId, isCustomUploadedIcon } from '../utils/jccArt';
import JccArt from '../components/JccArt.vue';
import ProductCard from '../components/ProductCard.vue';
import SkuPickerPopup from '../components/SkuPickerPopup.vue';

const HOME_CACHE_KEY = 'jcc_home_cache_v1';
const router = useRouter();
const guestStore = useGuestStore();

function readHomeCache(): HomePayloadDto | null {
  try {
    const raw = localStorage.getItem(HOME_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt: number; data: HomePayloadDto };
    // 24 小时内的缓存用于 0ms 首屏秒开，同时后台立即刷新最新实时数据
    if (parsed?.data && Date.now() - parsed.savedAt < 86_400_000) {
      return parsed.data;
    }
  } catch {
    // ignore
  }
  return null;
}

const cachedHome = readHomeCache();
const loading = ref(!cachedHome);
const home = ref<HomePayloadDto | null>(cachedHome);
if (cachedHome) {
  guestStore.storeSettings = cachedHome.store;
}
const pickerVisible = ref(false);
const activeProduct = ref<ProductListItemDto | null>(null);

const announcementText = computed(() =>
  (home.value?.announcements ?? []).map((a) => a.content).join('     '),
);

const homeCategories = computed(() =>
  (home.value?.categories ?? []).filter((c) => c.showOnHome !== false).slice(0, 10),
);

async function loadHome() {
  if (!home.value) loading.value = true;
  try {
    const { data } = await apiRequest<HomePayloadDto>('/api/v1/store/home');
    home.value = data;
    guestStore.storeSettings = data.store;
    try {
      localStorage.setItem(HOME_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data }));
    } catch {
      // ignore quota error
    }
  } catch (err) {
    if (!home.value) {
      showFailToast(err instanceof Error ? err.message : '首页加载失败');
    }
  } finally {
    loading.value = false;
  }
}

function showDeliveryTip() {
  const s = home.value?.store;
  if (!s) return;
  showDialog({
    title: '配送与自提说明',
    message:
      `营业时间：${s.openTime}–${s.closeTime}（非营业时间下单次日处理）\n` +
      `基础配送费：$${formatYuan(s.baseDeliveryFeeCents)}` +
      (s.freeDeliveryEnabled ? `（满 $${formatYuan(s.freeDeliveryThresholdCents)} 免运）` : '') +
      `\n到店自提：0 运费\n自提地址：${s.storeAddress}` +
      (s.deliveryScopeDesc ? `\n配送说明：${s.deliveryScopeDesc}` : ''),
    confirmButtonText: '我知道了',
    confirmButtonColor: '#b8710b',
  });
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
.homehead {
  padding: calc(10px + env(safe-area-inset-top, 0px)) 14px 0;
}

.brand {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 48px;
  margin-bottom: 8px;
}

.brand-h1 {
  margin: 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 21px;
  font-weight: 800;
  letter-spacing: -0.04em;
  color: var(--ink);
}

.take-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: none;
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.86);
  color: #914107;
  font-size: 13.5px;
  font-weight: 700;
  padding: 4px 13px 4px 8px;
  box-shadow: 0 2px 6px rgba(97, 52, 0, 0.06);
  cursor: pointer;
}

.jcc-searchbar {
  width: 100%;
  height: 46px;
  display: flex;
  align-items: center;
  gap: 8px;
  background: #ffffff;
  border: 1.6px solid #f6b831;
  border-radius: 25px;
  padding: 3px 3px 3px 13px;
  color: #7b7163;
  box-shadow: 0 2px 8px rgba(235, 175, 50, 0.1);
  cursor: pointer;
}

.search-ph {
  flex: 1;
  min-width: 0;
  text-align: left;
  font-size: 13.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.search-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 18px;
  height: 100%;
  border-radius: 99px;
  background: var(--gold);
  color: #422800;
  font-size: 14px;
  font-weight: 700;
  flex-shrink: 0;
}

.availability {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: #746346;
  min-height: 38px;
  font-size: 12.5px;
  padding: 2px 2px 0;
}

.avail-left {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.avail-more {
  border: none;
  background: transparent;
  color: #884708;
  font-size: 12.5px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  cursor: pointer;
  flex-shrink: 0;
}

.jcc-pad {
  padding: 0 14px;
}

.notice-shell {
  background: rgba(255, 240, 196, 0.72);
  border-radius: 14px;
  margin-bottom: 10px;
  overflow: hidden;
}

.banner-wrap {
  margin: 4px 0 12px;
}

.jcc-swipe {
  border-radius: 18px;
  overflow: hidden;
  box-shadow: var(--sh-card);
}

.banner-img {
  width: 100%;
  display: block;
  aspect-ratio: 800 / 340;
  object-fit: cover;
}

.jcc-cats {
  background: #ffffff;
  border-radius: 20px;
  box-shadow: var(--sh-card);
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  row-gap: 10px;
  column-gap: 2px;
  padding: 12px 6px 13px;
  margin-bottom: 12px;
}

.cat-btn {
  border: none;
  background: transparent;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  cursor: pointer;
  padding: 2px;
}

.cat-custom-img {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  object-fit: cover;
}

.cat-label {
  font-size: 12px;
  font-weight: 550;
  color: var(--ink);
  white-space: nowrap;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}

.jcc-benefits {
  background: #ffffff;
  border-radius: 18px;
  box-shadow: var(--sh-card);
  display: flex;
  align-items: center;
  padding: 12px 0;
  margin-bottom: 6px;
}

.benefit-btn {
  flex: 1;
  border: none;
  background: transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  text-align: left;
  cursor: pointer;
  padding: 0 10px;
}

.benefit-btn + .benefit-btn {
  border-left: 1px solid var(--rule);
}

.benefit-btn b {
  display: block;
  font-size: 14.5px;
  font-weight: 700;
  color: var(--ink);
}

.benefit-btn small {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  color: #7c6036;
}

.jcc-sec {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 50px;
}

.jcc-sec h2 {
  margin: 0;
  font-size: 19px;
  font-weight: 800;
  color: var(--ink);
  background: linear-gradient(transparent 68%, #ffe090 68%, #ffe090 96%, transparent 96%);
  padding: 0 2px;
}

.sec-more {
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 13.5px;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  cursor: pointer;
}

.prod-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 11px;
}

.jcc-empty-box {
  padding: 40px 0;
  text-align: center;
  color: var(--muted);
}

.jcc-empty-box h3 {
  margin: 10px 0 4px;
  color: var(--ink);
  font-size: 16px;
}

.jcc-empty-box p {
  margin: 0;
  font-size: 13px;
}

.jcc-end {
  text-align: center;
  color: var(--muted);
  font-size: 12px;
  margin: 22px 0 12px;
}
</style>
