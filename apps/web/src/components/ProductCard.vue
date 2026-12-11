<template>
  <div class="product-card fresh-card" @click="goDetail">
    <div class="thumb-wrap">
      <img :src="product.coverImage" :alt="product.name" class="thumb-img" />
      <span v-if="product.stockBadge === 'OUT_OF_STOCK'" class="sold-out-mask">已售罄</span>
      <span v-else-if="product.stockBadge === 'LOW_STOCK'" class="low-tag">僅剩少量</span>
    </div>
    <div class="card-body">
      <div class="prod-name">{{ product.name }}</div>
      <div class="prod-sub">{{ product.subtitle || product.defaultSpecName }}</div>
      <div class="prod-meta">
        <span>已售 {{ product.salesCount }}</span>
        <span v-if="product.defaultSpecName">{{ product.defaultSpecName }}</span>
      </div>
      <div class="card-footer">
        <div>
          <span class="price-text"><span class="price-yuan">¥</span>{{ formatYuan(product.minPriceCents) }}</span>
          <span v-if="product.minOriginalPriceCents" class="orig-price">
            ¥{{ formatYuan(product.minOriginalPriceCents) }}
          </span>
        </div>
        <van-button
          round
          size="mini"
          type="primary"
          icon="plus"
          :disabled="product.totalStock <= 0"
          @click.stop="emit('quick-add', product)"
        />
      </div>
    </div>
  </div>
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
  transition: transform 0.12s ease;
}

.product-card:active {
  transform: scale(0.985);
}

.thumb-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  background: #f8faf8;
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
  background: rgba(15, 23, 42, 0.5);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: 700;
}

.low-tag {
  position: absolute;
  top: 8px;
  left: 8px;
  background: #f59e0b;
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 999px;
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
  color: #18221b;
  line-height: 1.3;
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.prod-sub {
  font-size: 11px;
  color: #64748b;
  margin-top: 3px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.prod-meta {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: #94a3b8;
  margin-top: 6px;
}

.card-footer {
  margin-top: auto;
  padding-top: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
</style>
