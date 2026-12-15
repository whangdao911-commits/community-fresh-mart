<template>
  <van-popup
    :show="show"
    position="bottom"
    round
    closeable
    :style="{ maxWidth: '480px', margin: '0 auto', left: 0, right: 0 }"
    @update:show="(v) => emit('update:show', v)"
  >
    <div v-if="product" class="sku-popup">
      <div class="sku-header">
        <img :src="product.coverImage" :alt="product.name" class="sku-thumb" />
        <div class="sku-info">
          <div class="sku-price">
            <span class="price-text" style="font-size: 20px">
              <span class="price-yuan">$</span>{{ formatYuan(selectedSku?.priceCents ?? 0) }}
            </span>
            <span v-if="selectedSku?.originalPriceCents" class="orig-price">
              ${{ formatYuan(selectedSku.originalPriceCents) }}
            </span>
          </div>
          <div class="sku-stock">
            <span
              class="stock-pill"
              :class="{
                in: selectedSku?.stockBadge === 'IN_STOCK',
                low: selectedSku?.stockBadge === 'LOW_STOCK',
                out: !selectedSku || selectedSku.stockBadge === 'OUT_OF_STOCK',
              }"
            >
              <template v-if="!selectedSku || selectedSku.stock <= 0">已售罄</template>
              <template v-else-if="selectedSku.stockBadge === 'LOW_STOCK'">仅剩 {{ selectedSku.stock }} 件</template>
              <template v-else>现货充足（库存 {{ selectedSku.stock }}）</template>
            </span>
          </div>
          <div class="sku-chosen">已选：{{ selectedSku?.specName || '请选择规格' }}</div>
        </div>
      </div>

      <div class="sku-section">
        <div class="section-label">选择规格</div>
        <div class="sku-chips">
          <button
            v-for="sku in skus"
            :key="sku.id"
            type="button"
            class="sku-chip"
            :class="{
              active: selectedSku?.id === sku.id,
              disabled: sku.stock <= 0,
            }"
            @click="selectSku(sku)"
          >
            <span>{{ sku.specName }}</span>
            <small v-if="sku.stock <= 0">（售罄）</small>
          </button>
        </div>
      </div>

      <div class="sku-qty-row">
        <span class="section-label">购买数量</span>
        <van-stepper
          v-model="quantity"
          min="1"
          :max="Math.max(1, selectedSku?.stock ?? 1)"
          :disabled="!selectedSku || selectedSku.stock <= 0"
        />
      </div>

      <div class="sku-actions">
        <van-button
          block
          round
          type="warning"
          :disabled="!canSubmit"
          :loading="submitting"
          @click="handleAddCart"
        >
          加入购物车
        </van-button>
        <van-button
          block
          round
          type="primary"
          :disabled="!canSubmit"
          :loading="submitting"
          @click="handleBuyNow"
        >
          立即购买
        </van-button>
      </div>
    </div>
  </van-popup>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { showFailToast, showSuccessToast } from 'vant';
import { formatYuan, type ProductSkuDto } from '@fresh/shared';
import { useGuestStore } from '../stores/guest';

const props = defineProps<{
  show: boolean;
  product: { id: number; name: string; coverImage: string } | null;
  skus: ProductSkuDto[];
}>();

const emit = defineEmits<{
  (e: 'update:show', val: boolean): void;
  (e: 'added'): void;
}>();

const router = useRouter();
const guestStore = useGuestStore();

const selectedSkuId = ref<number | null>(null);
const quantity = ref(1);
const submitting = ref(false);

watch(
  () => [props.show, props.skus] as const,
  ([visible, skuList]) => {
    if (visible && skuList.length > 0) {
      const firstInStock = skuList.find((s) => s.stock > 0) ?? skuList[0];
      selectedSkuId.value = firstInStock.id;
      quantity.value = 1;
    }
  },
  { immediate: true },
);

const selectedSku = computed(() => props.skus.find((s) => s.id === selectedSkuId.value) ?? null);
const canSubmit = computed(() => Boolean(selectedSku.value && selectedSku.value.stock > 0));

function selectSku(sku: ProductSkuDto) {
  selectedSkuId.value = sku.id;
  if (sku.stock > 0 && quantity.value > sku.stock) {
    quantity.value = sku.stock;
  }
}

async function handleAddCart() {
  if (!selectedSku.value || selectedSku.value.stock <= 0) return;
  submitting.value = true;
  try {
    await guestStore.addToCart(selectedSku.value.id, quantity.value);
    showSuccessToast('已加入购物车');
    emit('added');
    emit('update:show', false);
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '加入购物车失败');
  } finally {
    submitting.value = false;
  }
}

function handleBuyNow() {
  if (!selectedSku.value || selectedSku.value.stock <= 0) return;
  emit('update:show', false);
  router.push({
    path: '/checkout',
    query: {
      mode: 'buyNow',
      skuId: String(selectedSku.value.id),
      qty: String(quantity.value),
    },
  });
}
</script>

<style scoped>
.sku-popup {
  padding: 20px 16px calc(24px + env(safe-area-inset-bottom, 0px));
}

.sku-header {
  display: flex;
  gap: 12px;
  padding-right: 24px;
}

.sku-thumb {
  width: 84px;
  height: 84px;
  border-radius: 12px;
  object-fit: cover;
  background: #f8faf8;
}

.sku-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 6px;
}

.sku-chosen {
  font-size: 12px;
  color: #64748b;
}

.sku-section {
  margin-top: 18px;
}

.section-label {
  font-size: 13px;
  font-weight: 700;
  color: #18221b;
}

.sku-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}

.sku-chip {
  padding: 7px 12px;
  border-radius: 10px;
  border: 1px solid #dbe5dd;
  background: #f8faf8;
  color: #18221b;
  font-size: 13px;
  cursor: pointer;
}

.sku-chip.active {
  border-color: #0071e3;
  background: rgba(0, 113, 227, 0.1);
  color: #0071e3;
  font-weight: 700;
}

.sku-chip.disabled {
  opacity: 0.55;
  text-decoration: line-through;
}

.sku-qty-row {
  margin-top: 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.sku-actions {
  margin-top: 22px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
</style>
