<template>
  <div class="detail-page">
    <van-nav-bar title="商品详情" left-arrow fixed placeholder @click-left="router.back()" />

    <van-loading v-if="loading" vertical style="padding: 60px 0">加载中...</van-loading>
    <template v-else-if="product">
      <!-- 多图轮播 -->
      <van-swipe class="gallery-swipe" indicator-color="#0071e3">
        <van-swipe-item v-for="(img, idx) in product.galleryImages" :key="idx">
          <img :src="img" :alt="product.name" class="gallery-img" />
        </van-swipe-item>
      </van-swipe>

      <!-- 价格与库存区 -->
      <div class="fresh-card detail-card">
        <div class="price-row">
          <div>
            <span class="price-text" style="font-size: 24px">
              <span class="price-yuan" style="font-size: 14px">$</span>{{ formatYuan(activeSku?.priceCents ?? 0) }}
            </span>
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
            <template v-if="!activeSku || activeSku.stock <= 0">已售罄</template>
            <template v-else-if="activeSku.stockBadge === 'LOW_STOCK'">仅剩 {{ activeSku.stock }} 件</template>
            <template v-else>现货 {{ activeSku.stock }} 件</template>
          </span>
        </div>

        <h1 class="detail-title">{{ product.name }}</h1>
        <p v-if="product.subtitle" class="detail-sub">{{ product.subtitle }}</p>
        <div class="detail-meta">
          <span>分类：{{ product.categoryName }}</span>
          <span>累计已售 {{ product.salesCount }} 份</span>
        </div>
      </div>

      <!-- 规格选择区 -->
      <div class="fresh-card detail-card">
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
            <small v-if="sku.stock <= 0">售罄</small>
          </button>
        </div>
      </div>

      <!-- 商品详情介绍 -->
      <div class="fresh-card detail-card">
        <div class="card-heading">商品介绍与履约说明</div>
        <p class="desc-text">{{ product.description || '本地社区精选新鲜食材，每日新鲜直达。' }}</p>
        <div class="service-notes">
          <div><van-icon name="passed" color="#0071e3" /> 支持「到店自提（0 运费）」与「社区本地配送」</div>
          <div><van-icon name="clock-o" color="#0071e3" /> 营业时间 08:00–20:00，非营业时间下单自动标记「次日处理」</div>
          <div><van-icon name="shield-o" color="#0071e3" /> 下单即锁定库存不超卖，退款自动回补库存</div>
        </div>
      </div>

      <!-- 底部操作栏 -->
      <van-action-bar class="detail-action-bar" safe-area-inset-bottom>
        <van-action-bar-icon icon="wap-home-o" text="首页" @click="router.push('/')" />
        <van-action-bar-icon
          icon="cart-o"
          text="购物车"
          :badge="guestStore.totalCartQuantity || undefined"
          @click="router.push('/cart')"
        />
        <van-action-bar-button
          type="warning"
          text="加入购物车"
          :disabled="!activeSku || activeSku.stock <= 0"
          @click="pickerVisible = true"
        />
        <van-action-bar-button
          type="primary"
          text="立即购买"
          :disabled="!activeSku || activeSku.stock <= 0"
          @click="pickerVisible = true"
        />
      </van-action-bar>

      <SkuPickerPopup
        v-model:show="pickerVisible"
        :product="product"
        :skus="product.skus"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { showFailToast } from 'vant';
import { formatYuan, type ProductDetailDto } from '@fresh/shared';
import { apiRequest } from '../api/client';
import { useGuestStore } from '../stores/guest';
import SkuPickerPopup from '../components/SkuPickerPopup.vue';

const route = useRoute();
const router = useRouter();
const guestStore = useGuestStore();

const loading = ref(true);
const product = ref<ProductDetailDto | null>(null);
const selectedSkuId = ref<number | null>(null);
const pickerVisible = ref(false);

const activeSku = computed(
  () => product.value?.skus.find((s) => s.id === selectedSkuId.value) ?? product.value?.skus[0] ?? null,
);

onMounted(async () => {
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
  padding-bottom: calc(80px + env(safe-area-inset-bottom, 0px));
}

.gallery-swipe {
  background: #ffffff;
}

.gallery-img {
  width: 100%;
  aspect-ratio: 1 / 1;
  object-fit: cover;
  display: block;
}

.detail-card {
  margin: 10px 12px 0;
  padding: 14px;
}

.price-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.detail-title {
  margin: 10px 0 4px;
  font-size: 18px;
  font-weight: 800;
  color: #18221b;
}

.detail-sub {
  margin: 0;
  font-size: 13px;
  color: #64748b;
}

.detail-meta {
  margin-top: 10px;
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: #94a3b8;
}

.card-heading {
  font-size: 14px;
  font-weight: 700;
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
  padding: 8px 12px;
  border-radius: 10px;
  border: 1px solid #dbe5dd;
  background: #f8faf8;
  font-size: 13px;
  cursor: pointer;
}

.spec-chip.active {
  border-color: #0071e3;
  background: rgba(0, 113, 227, 0.1);
  color: #0071e3;
  font-weight: 700;
}

.spec-chip.soldout {
  opacity: 0.55;
  text-decoration: line-through;
}

.spec-price {
  color: #dc2626;
  font-weight: 700;
}

.desc-text {
  margin: 0;
  font-size: 13px;
  line-height: 1.65;
  color: #334155;
}

.service-notes {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px dashed #e2e8f0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: #475569;
}

.detail-action-bar {
  left: 0;
  right: 0;
  margin: 0 auto;
  width: 100%;
  max-width: 480px;
  box-sizing: content-box;
  border-top: 1px solid var(--hairline);
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: saturate(180%) blur(20px);
  -webkit-backdrop-filter: saturate(180%) blur(20px);
  z-index: 30;
}

.detail-action-bar :deep(.van-action-bar-icon) {
  background: transparent;
  flex-shrink: 0;
}

.detail-action-bar :deep(.van-action-bar-button) {
  white-space: nowrap;
  font-size: 14px;
}

.detail-action-bar :deep(.van-action-bar-button--last) {
  margin-right: 10px;
}
</style>
