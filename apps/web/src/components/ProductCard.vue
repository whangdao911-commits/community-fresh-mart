<template>
  <article class="product-card fresh-card" @click="goDetail">
    <div class="thumb-wrap">
      <img :src="product.coverImage" :alt="product.name" class="thumb-img" />
      <span v-if="product.stockBadge === 'OUT_OF_STOCK'" class="sold-out-mask">已售罄</span>
      <span v-else-if="product.stockBadge === 'LOW_STOCK'" class="low-tag">仅剩少量</span>
    </div>
    <div class="card-body">
      <div class="prod-name">{{ product.name }}</div>
      <div class="prod-sub">{{ product.subtitle || product.defaultSpecName }}</div>
      <div class="prod-meta tabular-num">
        <span>已售 {{ product.salesCount }}</span>
        <span v-if="product.defaultSpecName">{{ product.defaultSpecName }}</span>
      </div>
      <div class="card-footer">
        <div class="price-wrap">
          <span class="price-text"><span class="price-yuan">$</span>{{ formatYuan(product.minPriceCents) }}</span>
          <span v-if="product.minOriginalPriceCents" class="orig-price">
            ${{ formatYuan(product.minOriginalPriceCents) }}
          </span>
        </div>
        <button
          type="button"
          class="add-btn"
          :disabled="product.totalStock <= 0"
          :aria-label="`加入 ${product.name} 到购物车`"
          @click.stop="emit('quick-add', product)"
        >
          <van-icon name="plus" size="14" />
        </button>
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router';
import { formatYuan, type ProductListItemDto } from '@fresh/shared';

const props = defineProps<{
  product: ProductListItemDto;
}>();

const emit = defineEmits<{
  (e: 'quick-add', product: ProductListItemDto): void;
}>();

const router = useRouter();
function goDetail() {
  router.push(`/products/${props.product.id}`);
}
</script>

<style scoped>
.product-card {
  display: flex;
  flex-direction: column;
  cursor: pointer;
  transition: transform 0.22s var(--ease-out-quart), box-shadow 0.22s var(--ease-out-quart);
}

.product-card:hover {
  transform: translateY(-2px);
  box-shadow: var(--sh-lift);
}

.thumb-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  background: var(--bg);
  overflow: hidden;
}

.thumb-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.sold-out-mask {
  position: absolute;
  inset: 0;
  background: rgba(29, 29, 31, 0.52);
  backdrop-filter: blur(4px);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 600;
}

.low-tag {
  position: absolute;
  top: 10px;
  left: 10px;
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: blur(8px);
  color: #c85200;
  font-size: 10px;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: var(--r-pill);
}

.card-body {
  padding: 12px;
  display: flex;
  flex-direction: column;
  flex: 1;
}

.prod-name {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--text);
  line-height: 1.3;
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.prod-sub {
  font-size: 12px;
  color: var(--text-2);
  margin-top: 3px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.prod-meta {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: var(--text-3);
  margin-top: 7px;
}

.card-footer {
  margin-top: auto;
  padding-top: 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.price-wrap {
  font-size: 16px;
}

.add-btn {
  width: 30px;
  height: 30px;
  border-radius: var(--r-pill);
  border: none;
  background: var(--accent);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  transition: transform 0.15s var(--ease-out-quart), opacity 0.15s;
}

.add-btn:disabled {
  background: var(--track);
  color: var(--text-4);
  cursor: not-allowed;
}
</style>
