<template>
  <article class="product-card fresh-card" @click="goDetail">
    <div class="thumb-wrap">
      <img :src="product.coverImage" :alt="product.name" class="thumb-img" />
      <span v-if="product.stockBadge === 'OUT_OF_STOCK'" class="sold-out-mask">已售罄</span>
      <span v-else-if="product.stockBadge === 'LOW_STOCK'" class="low-tag">僅剩少量</span>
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
          <span class="price-text"><span class="price-yuan">¥</span>{{ formatYuan(product.minPriceCents) }}</span>
          <span v-if="product.minOriginalPriceCents" class="orig-price">
            ¥{{ formatYuan(product.minOriginalPriceCents) }}
          </span>
        </div>
        <button
          type="button"
          class="add-btn"
          :disabled="product.totalStock <= 0"
          :aria-label="`加入 ${product.name} 到購物車`"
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
}

.product-card:active {
  border-color: var(--jcc-gold);
}

.thumb-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  background: #f5f4ee;
  border-bottom: 1px solid #efede5;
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
  background: rgba(27, 36, 30, 0.56);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.low-tag {
  position: absolute;
  top: 8px;
  left: 8px;
  background: var(--jcc-gold);
  color: #ffffff;
  font-size: 10px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 3px;
}

.card-body {
  padding: 10px;
  display: flex;
  flex-direction: column;
  flex: 1;
}

.prod-name {
  font-size: 14px;
  font-weight: 700;
  color: var(--jcc-ink);
  line-height: 1.3;
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.prod-sub {
  font-size: 11px;
  color: var(--jcc-muted);
  margin-top: 3px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.prod-meta {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: var(--jcc-subtle);
  margin-top: 6px;
}

.card-footer {
  margin-top: auto;
  padding-top: 9px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.price-wrap {
  font-size: 16px;
}

.add-btn {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  border: 1px solid var(--jcc-green);
  background: var(--jcc-green);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
}

.add-btn:active {
  background: var(--jcc-green-deep);
}

.add-btn:disabled {
  background: #e5e2d8;
  border-color: #d6d3c7;
  color: #9ca39e;
  cursor: not-allowed;
}
</style>
