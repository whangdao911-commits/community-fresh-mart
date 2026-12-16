<template>
  <article class="jcc-item" @click="goDetail">
    <div class="jcc-thumb-wrap">
      <img
        :src="product.coverImage"
        :alt="product.name"
        width="360"
        height="360"
        :loading="eager ? 'eager' : 'lazy'"
        :fetchpriority="eager ? 'high' : 'auto'"
        decoding="async"
        class="jcc-photo"
      />
      <span v-if="product.stockBadge === 'OUT_OF_STOCK'" class="sold-out-mask">暂时缺货</span>
      <span v-else-if="product.stockBadge === 'LOW_STOCK'" class="low-tag">仅剩少量</span>
    </div>
    <div class="jcc-item-name">{{ product.name }}</div>
    <div class="jcc-item-sub">{{ product.defaultSpecName || product.subtitle }}</div>
    <div class="jcc-buyline">
      <div class="jcc-price-wrap">
        <strong class="jcc-price"><small>$</small>{{ formatYuan(product.minPriceCents) }}</strong>
        <span v-if="product.minOriginalPriceCents" class="orig-price">
          ${{ formatYuan(product.minOriginalPriceCents) }}
        </span>
      </div>
      <button
        v-if="product.totalStock > 0"
        type="button"
        class="jcc-roundplus"
        :aria-label="`加入 ${product.name} 到购物车`"
        @click.stop="emit('quick-add', product)"
      >
        <van-icon name="plus" size="16" />
      </button>
      <span v-else class="out-txt">暂时缺货</span>
    </div>
  </article>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router';
import { formatYuan, type ProductListItemDto } from '@fresh/shared';

const props = defineProps<{
  product: ProductListItemDto;
  eager?: boolean;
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
.jcc-item {
  background: #ffffff;
  border-radius: 17px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  min-width: 0;
  cursor: pointer;
  box-shadow: var(--sh-card);
  transition: transform 0.16s;
}

.jcc-item:active {
  transform: scale(0.985);
}

.jcc-thumb-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  background: #f3ebdf;
  overflow: hidden;
  margin-bottom: 10px;
}

.jcc-photo {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.sold-out-mask {
  position: absolute;
  inset: 0;
  background: rgba(53, 41, 28, 0.52);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 700;
}

.low-tag {
  position: absolute;
  top: 8px;
  left: 8px;
  background: rgba(255, 240, 200, 0.94);
  color: #874308;
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 99px;
}

.jcc-item-name {
  margin: 0 12px;
  font-size: 15px;
  font-weight: 700;
  color: var(--ink);
  line-height: 1.35;
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.jcc-item-sub {
  margin: 3px 12px 0;
  font-size: 12.5px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.jcc-buyline {
  margin-top: auto;
  padding: 6px 10px 10px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.jcc-price-wrap {
  display: inline-flex;
  align-items: baseline;
  flex-wrap: wrap;
}

.jcc-price {
  display: inline-flex;
  align-items: baseline;
  gap: 1px;
  color: var(--price);
  font-size: 19px;
  font-weight: 800;
  letter-spacing: -0.5px;
  font-variant-numeric: tabular-nums;
}

.jcc-price small {
  font-size: 13px;
  font-weight: 700;
}

.jcc-roundplus {
  width: 31px;
  height: 31px;
  border-radius: 50%;
  border: none;
  background: var(--gold);
  color: #462a06;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  cursor: pointer;
}

.out-txt {
  font-size: 11.5px;
  color: var(--muted);
}
</style>
