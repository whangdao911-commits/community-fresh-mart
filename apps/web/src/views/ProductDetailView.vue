<template>
  <div class="detail-page">
    <van-nav-bar title="商品详情" left-arrow fixed placeholder @click-left="router.back()">
      <template #right>
        <button
          v-if="product"
          type="button"
          class="fav-btn"
          :class="{ liked: isFavorite }"
          :aria-label="isFavorite ? '取消收藏' : '收藏商品'"
          @click="toggleFavorite"
        >
          <van-icon :name="isFavorite ? 'like' : 'like-o'" size="21" />
        </button>
      </template>
    </van-nav-bar>

    <van-loading v-if="loading" vertical style="padding: 60px 0">加载中...</van-loading>
    <main v-else-if="product" class="detail-pad">
      <!-- 多图轮播（保留线上真实商品图） -->
      <van-swipe class="gallery-swipe" indicator-color="#ffc23d">
        <van-swipe-item v-for="(img, idx) in product.galleryImages" :key="idx">
          <img :src="img" :alt="product.name" class="gallery-img" />
        </van-swipe-item>
      </van-swipe>

      <!-- 价格与名称区 -->
      <section class="fresh-card detail-card">
        <div class="price-row">
          <div>
            <strong class="detail-price"><small>$</small>{{ formatYuan(activeSku?.priceCents ?? 0) }}</strong>
            <span v-if="activeSku?.originalPriceCents" class="orig-price" style="font-size: 13px">
              ${{ formatYuan(activeSku.originalPriceCents) }}
            </span>
          </div>
          <span
            class="stock-pill"
            :class="{
              in: activeSku?.stockBadge === 'IN_STOCK',
              low: activeSku?.stockBadge === 'LOW_STOCK',
              out: !activeSku || activeSku.stockBadge === 'OUT_OF_STOCK',
            }"
          >
            <template v-if="!activeSku || activeSku.stock <= 0">暂时缺货</template>
            <template v-else-if="activeSku.stockBadge === 'LOW_STOCK'">仅剩 {{ activeSku.stock }} 件</template>
            <template v-else>现货 {{ activeSku.stock }} 件</template>
          </span>
        </div>

        <h1 class="detail-title">{{ product.name }}</h1>
        <p v-if="product.subtitle" class="detail-sub">{{ product.subtitle }}</p>
        <div class="detail-meta">
          <span>{{ product.categoryName }}</span>
          <span>累计已售 {{ product.salesCount }} 份</span>
        </div>
      </section>

      <!-- 规格选择区 -->
      <section class="fresh-card detail-card">
        <div class="card-heading">规格选择</div>
        <div class="spec-chips">
          <button
            v-for="sku in product.skus"
            :key="sku.id"
            type="button"
            class="spec-chip"
            :class="{
              active: activeSku?.id === sku.id,
              soldout: sku.stock <= 0,
            }"
            @click="selectedSkuId = sku.id"
          >
            <span>{{ sku.specName }}</span>
            <span class="spec-price">${{ formatYuan(sku.priceCents) }}</span>
            <small v-if="sku.stock <= 0">缺货</small>
          </button>
        </div>
      </section>

      <!-- 服务与领券快捷栏 -->
      <section class="fresh-card opts-card">
        <div class="opt-row">
          <van-icon name="logistics" size="18" color="#9a5a10" />
          <span class="opt-label">配送与自提</span>
          <small class="opt-val">支持到店自提（0 运费）与社区配送</small>
        </div>
        <button type="button" class="opt-row opt-btn" @click="router.push('/coupons')">
          <van-icon name="coupon-o" size="18" color="#9a5a10" />
          <span class="opt-label">门店优惠券</span>
          <small class="opt-val">去看看</small>
          <van-icon name="arrow" size="14" color="#9d907f" />
        </button>
      </section>

      <!-- 商品详情介绍 -->
      <section class="fresh-card detail-card">
        <div class="card-heading">商品介绍</div>
        <p class="desc-text">{{ product.description || '本地社区精选好物，每日新鲜直达。' }}</p>
        <div class="service-notes">
          <div><van-icon name="passed" color="#884708" /> 支持「到店自提（0 运费）」与「社区本地配送」</div>
          <div><van-icon name="clock-o" color="#884708" /> 非营业时间下单自动标记「次日处理」</div>
          <div><van-icon name="shield-o" color="#884708" /> 下单即锁定库存不超卖，退款自动回补库存</div>
        </div>
      </section>
    </main>

    <!-- 底部操作栏（iOS Safari 安全全宽直铺） -->
    <div v-if="product" class="prod-foot">
      <button type="button" class="foot-icon-btn" @click="router.push('/')">
        <van-icon name="wap-home-o" size="20" />
        <span>首页</span>
      </button>
      <button type="button" class="foot-icon-btn" @click="router.push('/cart')">
        <span class="foot-cart-icon">
          <van-icon name="shopping-cart-o" size="20" />
          <i v-if="guestStore.totalCartQuantity > 0" class="foot-badge tabular-num">
            {{ guestStore.totalCartQuantity }}
          </i>
        </span>
        <span>购物车</span>
      </button>
      <button
        type="button"
        class="jcc-secondary-btn foot-action-btn"
        :disabled="!activeSku || activeSku.stock <= 0"
        @click="pickerVisible = true"
      >
        加入购物车
      </button>
      <button
        type="button"
        class="jcc-primary-btn foot-action-btn"
        :disabled="!activeSku || activeSku.stock <= 0"
        @click="pickerVisible = true"
      >
        立即购买
      </button>
    </div>

    <SkuPickerPopup
      v-if="product"
      v-model:show="pickerVisible"
      :product="product"
      :skus="product.skus"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { showFailToast, showSuccessToast } from 'vant';
import { formatYuan, type ProductDetailDto } from '@fresh/shared';
import { apiRequest } from '../api/client';
import { useGuestStore } from '../stores/guest';
import SkuPickerPopup from '../components/SkuPickerPopup.vue';

const FAV_KEY = 'jcc_favorites_v1';
const route = useRoute();
const router = useRouter();
const guestStore = useGuestStore();

const loading = ref(true);
const product = ref<ProductDetailDto | null>(null);
const selectedSkuId = ref<number | null>(null);
const pickerVisible = ref(false);
const favIds = ref<number[]>([]);

const activeSku = computed(
  () => product.value?.skus.find((s) => s.id === selectedSkuId.value) ?? product.value?.skus[0] ?? null,
);

const isFavorite = computed(() => Boolean(product.value && favIds.value.includes(product.value.id)));

function loadFavs() {
  try {
    const raw = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
    favIds.value = Array.isArray(raw) ? raw.filter((n) => typeof n === 'number') : [];
  } catch {
    favIds.value = [];
  }
}

function toggleFavorite() {
  if (!product.value) return;
  const id = product.value.id;
  if (favIds.value.includes(id)) {
    favIds.value = favIds.value.filter((x) => x !== id);
    showSuccessToast('已取消收藏');
  } else {
    favIds.value = [id, ...favIds.value];
    showSuccessToast('已收藏商品');
  }
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify(favIds.value));
  } catch {
    // ignore
  }
}

onMounted(async () => {
  loadFavs();
  loading.value = true;
  try {
    const { data } = await apiRequest<ProductDetailDto>(`/api/v1/products/${route.params.id}`);
    product.value = data;
    const defaultSku = data.skus.find((s) => s.stock > 0) ?? data.skus[0] ?? null;
    selectedSkuId.value = defaultSku?.id ?? null;
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '加载商品详情失败');
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
.detail-page {
  min-height: 100dvh;
  background: var(--paper);
  padding-bottom: calc(86px + env(safe-area-inset-bottom, 0px));
}

.fav-btn {
  border: none;
  background: transparent;
  color: var(--ink);
  width: 36px;
  height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.fav-btn.liked {
  color: #bc401b;
}

.detail-pad {
  padding: 12px 14px 0;
}

.gallery-swipe {
  background: #ffffff;
  border-radius: 18px;
  overflow: hidden;
  box-shadow: var(--sh-card);
}

.gallery-img {
  width: 100%;
  aspect-ratio: 1 / 1;
  object-fit: cover;
  display: block;
  background: #f3ebdf;
}

.detail-card {
  margin-top: 12px;
  padding: 16px;
}

.price-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.detail-price {
  color: var(--price);
  font-size: 26px;
  font-weight: 800;
  letter-spacing: -0.5px;
  font-variant-numeric: tabular-nums;
}

.detail-price small {
  font-size: 16px;
}

.detail-title {
  margin: 10px 0 4px;
  font-size: 19px;
  font-weight: 800;
  color: var(--ink);
}

.detail-sub {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
}

.detail-meta {
  margin-top: 10px;
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--text-3);
}

.card-heading {
  font-size: 15px;
  font-weight: 700;
  color: var(--ink);
  margin-bottom: 10px;
}

.spec-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.spec-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 13px;
  border-radius: 12px;
  border: 1.5px solid var(--rule);
  background: #fcfaf6;
  color: var(--ink);
  font-size: 13px;
  cursor: pointer;
}

.spec-chip.active {
  border-color: #f6b831;
  background: #fff0c4;
  color: #884708;
  font-weight: 700;
}

.spec-chip.soldout {
  opacity: 0.5;
  text-decoration: line-through;
}

.spec-price {
  color: var(--price);
  font-weight: 700;
}

.opts-card {
  margin-top: 12px;
  padding: 0 15px;
}

.opt-row {
  width: 100%;
  min-height: 52px;
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 14px;
  color: var(--ink);
}

.opt-row + .opt-row {
  border-top: 1px solid var(--rule);
}

.opt-btn {
  border: none;
  background: transparent;
  text-align: left;
  cursor: pointer;
  padding: 0;
}

.opt-label {
  flex: 1;
  font-weight: 500;
}

.opt-val {
  font-size: 12px;
  color: var(--muted);
}

.desc-text {
  margin: 0;
  font-size: 14px;
  line-height: 1.7;
  color: var(--muted);
}

.service-notes {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px dashed var(--rule);
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12.5px;
  color: #7c6036;
}

.prod-foot {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  margin: 0 auto;
  width: 100%;
  max-width: 480px;
  z-index: 30;
  background: #ffffff;
  border-top: 1px solid var(--rule);
  padding: 10px 14px calc(10px + env(safe-area-inset-bottom, 0px));
  display: flex;
  align-items: center;
  gap: 8px;
  box-shadow: 0 -5px 20px rgba(83, 48, 13, 0.05);
}

.foot-icon-btn {
  min-width: 46px;
  border: none;
  background: transparent;
  color: #786c5e;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  font-size: 11px;
  cursor: pointer;
  flex-shrink: 0;
}

.foot-cart-icon {
  position: relative;
  display: inline-flex;
}

.foot-badge {
  position: absolute;
  top: -5px;
  right: -9px;
  min-width: 16px;
  height: 16px;
  line-height: 16px;
  padding: 0 4px;
  border-radius: 99px;
  background: #c54713;
  color: #ffffff;
  font-size: 10px;
  font-style: normal;
  font-weight: 700;
  text-align: center;
}

.foot-action-btn {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  padding: 0 10px;
}
</style>
