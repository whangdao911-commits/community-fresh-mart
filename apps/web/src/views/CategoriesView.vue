<template>
  <div class="cat-page">
    <van-search
      shape="round"
      readonly
      placeholder="搜索蔬菜、水果、日用食品..."
      @click="router.push('/search')"
    />

    <div class="cat-layout">
      <van-sidebar v-model="activeIdx" class="cat-sidebar" @change="onCategoryChange">
        <van-sidebar-item title="全部商品" />
        <van-sidebar-item v-for="c in categories" :key="c.id" :title="c.name" />
      </van-sidebar>

      <div class="cat-content">
        <van-loading v-if="loading" vertical style="padding: 40px 0">加载商品中...</van-loading>
        <van-empty v-else-if="products.length === 0" description="该分类暂无上架商品" />
        <div v-else class="list-wrap">
          <div
            v-for="prod in products"
            :key="prod.id"
            class="cat-prod-row fresh-card"
            @click="router.push(`/products/${prod.id}`)"
          >
            <img :src="prod.coverImage" :alt="prod.name" class="row-thumb" />
            <div class="row-info">
              <div class="row-title">{{ prod.name }}</div>
              <div class="row-sub">{{ prod.subtitle || prod.defaultSpecName }}</div>
              <div class="row-tags">
                <span
                  class="stock-pill"
                  :class="{
                    in: prod.stockBadge === 'IN_STOCK',
                    low: prod.stockBadge === 'LOW_STOCK',
                    out: prod.stockBadge === 'OUT_OF_STOCK',
                  }"
                >
                  {{ prod.stockBadge === 'OUT_OF_STOCK' ? '已售罄' : prod.stockBadge === 'LOW_STOCK' ? '仅剩少量' : '现货' }}
                </span>
                <span class="sales-txt">已售 {{ prod.salesCount }}</span>
              </div>
              <div class="row-bottom">
                <div>
                  <span class="price-text"><span class="price-yuan">$</span>{{ formatYuan(prod.minPriceCents) }}</span>
                  <span v-if="prod.minOriginalPriceCents" class="orig-price">
                    ${{ formatYuan(prod.minOriginalPriceCents) }}
                  </span>
                </div>
                <van-button
                  round
                  size="mini"
                  type="primary"
                  icon="plus"
                  :disabled="prod.totalStock <= 0"
                  @click.stop="openQuickAdd(prod)"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <SkuPickerPopup
      v-model:show="pickerVisible"
      :product="activeProduct"
      :skus="activeProduct?.skus || []"
    />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { showFailToast } from 'vant';
import { formatYuan, type CategoryDto, type ProductListItemDto } from '@fresh/shared';
import { apiRequest } from '../api/client';
import SkuPickerPopup from '../components/SkuPickerPopup.vue';

const route = useRoute();
const router = useRouter();

const categories = ref<CategoryDto[]>([]);
const activeIdx = ref(0);
const products = ref<ProductListItemDto[]>([]);
const loading = ref(true);
const pickerVisible = ref(false);
const activeProduct = ref<ProductListItemDto | null>(null);

async function loadProducts(categoryId?: number) {
  loading.value = true;
  try {
    const { data } = await apiRequest<ProductListItemDto[]>('/api/v1/products', {
      query: { categoryId, pageSize: 50 },
    });
    products.value = data;
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '商品加载失败');
  } finally {
    loading.value = false;
  }
}

function onCategoryChange(index: number) {
  if (index === 0) {
    loadProducts(undefined);
  } else {
    const cat = categories.value[index - 1];
    loadProducts(cat?.id);
  }
}

function openQuickAdd(prod: ProductListItemDto) {
  activeProduct.value = prod;
  pickerVisible.value = true;
}

onMounted(async () => {
  try {
    const { data } = await apiRequest<CategoryDto[]>('/api/v1/categories');
    categories.value = data;
    const qCatId = Number(route.query.categoryId || 0);
    if (qCatId > 0) {
      const foundIndex = data.findIndex((c) => c.id === qCatId);
      if (foundIndex >= 0) {
        activeIdx.value = foundIndex + 1;
        await loadProducts(qCatId);
        return;
      }
    }
    await loadProducts(undefined);
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '分类加载失败');
  }
});
</script>

<style scoped>
.cat-page {
  height: calc(100vh - 50px);
  display: flex;
  flex-direction: column;
}

.cat-layout {
  flex: 1;
  display: flex;
  overflow: hidden;
}

.cat-sidebar {
  width: 92px;
  height: 100%;
  overflow-y: auto;
  background: #f1f5f2;
}

.cat-content {
  flex: 1;
  height: 100%;
  overflow-y: auto;
  padding: 10px;
  background: #ffffff;
}

.list-wrap {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.cat-prod-row {
  display: flex;
  gap: 10px;
  padding: 10px;
  border: 1px solid #eef2ef;
  cursor: pointer;
}

.row-thumb {
  width: 82px;
  height: 82px;
  border-radius: 10px;
  object-fit: cover;
  flex-shrink: 0;
}

.row-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.row-title {
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.row-sub {
  font-size: 11px;
  color: #64748b;
  margin-top: 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.row-tags {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 5px;
}

.sales-txt {
  font-size: 11px;
  color: #94a3b8;
}

.row-bottom {
  margin-top: auto;
  padding-top: 6px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
</style>
