<template>
  <div class="cat-page">
    <header class="cathd">
      <button type="button" class="jcc-searchbar" @click="router.push('/search')">
        <van-icon name="search" size="18" color="#7b7163" />
        <span class="search-ph">搜索商品、分类</span>
        <b class="search-btn">搜索</b>
      </button>
    </header>

    <div class="cat-layout">
      <aside class="cat-sidebar">
        <button
          type="button"
          class="side-btn"
          :class="{ active: activeIdx === 0 }"
          @click="onCategoryChange(0)"
        >
          <JccArt :id="9" :size="32" />
          <span>全部商品</span>
        </button>
        <button
          v-for="(c, idx) in categories"
          :key="c.id"
          type="button"
          class="side-btn"
          :class="{ active: activeIdx === idx + 1 }"
          @click="onCategoryChange(idx + 1)"
        >
          <img v-if="isCustomUploadedIcon(c.iconUrl)" :src="c.iconUrl || ''" :alt="c.name" class="side-custom-img" />
          <JccArt v-else :id="getCategoryArtId(c.name)" :size="32" />
          <span>{{ c.name }}</span>
        </button>
      </aside>

      <div class="cat-content">
        <div class="sel-head">
          <h2>{{ currentCategoryTitle }}</h2>
          <div class="sort-tools">
            <select v-model="sortMode" class="sort-sel">
              <option value="default">综合排序</option>
              <option value="price_asc">价格从低到高</option>
              <option value="price_desc">价格从高到低</option>
            </select>
            <button
              type="button"
              class="layout-btn"
              :aria-label="showGrid ? '切换列表布局' : '切换网格布局'"
              @click="showGrid = !showGrid"
            >
              <van-icon :name="showGrid ? 'bars' : 'apps-o'" size="18" />
            </button>
          </div>
        </div>

        <van-loading v-if="loading" vertical style="padding: 40px 0">加载商品中...</van-loading>
        <div v-else-if="sortedProducts.length === 0" class="cat-empty">
          <JccArt :id="currentCategoryArtId" :size="88" />
          <h3>该分类暂未上架</h3>
          <p>可以先看看其他分类好物</p>
          <button type="button" class="jcc-primary-btn" style="margin-top: 14px" @click="onCategoryChange(0)">
            全部商品
          </button>
        </div>

        <!-- 网格模式 -->
        <div v-else-if="showGrid" class="cat-grid">
          <ProductCard
            v-for="prod in sortedProducts"
            :key="prod.id"
            :product="prod"
            @quick-add="openQuickAdd"
          />
        </div>

        <!-- 列表模式 -->
        <div v-else class="list-wrap">
          <article
            v-for="prod in sortedProducts"
            :key="prod.id"
            class="cat-prod-row"
            @click="router.push(`/products/${prod.id}`)"
          >
            <img :src="prod.coverImage" :alt="prod.name" class="row-thumb" loading="lazy" />
            <div class="row-info">
              <div class="row-title">{{ prod.name }}</div>
              <div class="row-sub">{{ prod.defaultSpecName || prod.subtitle }}</div>
              <div class="row-tags">
                <span
                  class="stock-pill"
                  :class="{
                    in: prod.stockBadge === 'IN_STOCK',
                    low: prod.stockBadge === 'LOW_STOCK',
                    out: prod.stockBadge === 'OUT_OF_STOCK',
                  }"
                >
                  {{ prod.stockBadge === 'OUT_OF_STOCK' ? '暂时缺货' : prod.stockBadge === 'LOW_STOCK' ? '仅剩少量' : '现货' }}
                </span>
                <span class="sales-txt">已售 {{ prod.salesCount }}</span>
              </div>
              <div class="row-bottom">
                <div class="price-wrap">
                  <strong class="row-price"><small>$</small>{{ formatYuan(prod.minPriceCents) }}</strong>
                  <span v-if="prod.minOriginalPriceCents" class="orig-price">
                    ${{ formatYuan(prod.minOriginalPriceCents) }}
                  </span>
                </div>
                <button
                  v-if="prod.totalStock > 0"
                  type="button"
                  class="jcc-roundplus"
                  :aria-label="`加入 ${prod.name} 到购物车`"
                  @click.stop="openQuickAdd(prod)"
                >
                  <van-icon name="plus" size="15" />
                </button>
                <span v-else class="out-txt">缺货</span>
              </div>
            </div>
          </article>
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
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { showFailToast } from 'vant';
import { formatYuan, type CategoryDto, type ProductListItemDto } from '@fresh/shared';
import { apiRequest } from '../api/client';
import { getCategoryArtId, isCustomUploadedIcon } from '../utils/jccArt';
import JccArt from '../components/JccArt.vue';
import ProductCard from '../components/ProductCard.vue';
import SkuPickerPopup from '../components/SkuPickerPopup.vue';

const route = useRoute();
const router = useRouter();

const categories = ref<CategoryDto[]>([]);
const activeIdx = ref(0);
const products = ref<ProductListItemDto[]>([]);
const loading = ref(true);
const sortMode = ref<'default' | 'price_asc' | 'price_desc'>('default');
const showGrid = ref(false);
const pickerVisible = ref(false);
const activeProduct = ref<ProductListItemDto | null>(null);

const currentCategoryTitle = computed(() => {
  if (activeIdx.value === 0) return '全部商品';
  return categories.value[activeIdx.value - 1]?.name ?? '全部商品';
});

const currentCategoryArtId = computed(() => getCategoryArtId(currentCategoryTitle.value));

const sortedProducts = computed(() => {
  if (sortMode.value === 'default') return products.value;
  return [...products.value].sort((a, b) =>
    sortMode.value === 'price_asc' ? a.minPriceCents - b.minPriceCents : b.minPriceCents - a.minPriceCents,
  );
});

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
  activeIdx.value = index;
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
  height: calc(100dvh - 64px - env(safe-area-inset-bottom, 0px));
  display: flex;
  flex-direction: column;
  background: var(--paper);
}

.cathd {
  background: linear-gradient(145deg, #ffedb5, #fff6dd);
  padding: calc(10px + env(safe-area-inset-top, 0px)) 14px 10px;
}

.jcc-searchbar {
  width: 100%;
  height: 44px;
  display: flex;
  align-items: center;
  gap: 8px;
  background: #ffffff;
  border: 1.6px solid #f6b831;
  border-radius: 25px;
  padding: 3px 3px 3px 13px;
  color: #7b7163;
  cursor: pointer;
}

.search-ph {
  flex: 1;
  text-align: left;
  font-size: 13.5px;
}

.search-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 16px;
  height: 100%;
  border-radius: 99px;
  background: var(--gold);
  color: #422800;
  font-size: 13.5px;
  font-weight: 700;
}

.cat-layout {
  flex: 1;
  display: flex;
  overflow: hidden;
}

.cat-sidebar {
  width: 86px;
  height: 100%;
  overflow-y: auto;
  scrollbar-width: none;
  background: #f8f2e7;
  flex-shrink: 0;
}

.side-btn {
  position: relative;
  width: 100%;
  min-height: 70px;
  padding: 8px 4px;
  border: none;
  background: transparent;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 500;
  color: #615647;
  cursor: pointer;
}

.side-btn.active {
  background: var(--paper);
  color: #924708;
  font-weight: 700;
}

.side-btn.active::before {
  content: '';
  position: absolute;
  left: 0;
  top: 22%;
  bottom: 22%;
  width: 4px;
  background: var(--gold);
  border-radius: 0 5px 5px 0;
}

.side-custom-img {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  object-fit: cover;
}

.cat-content {
  flex: 1;
  height: 100%;
  overflow-y: auto;
  padding: 0 10px 18px;
  background: var(--paper);
}

.sel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 46px;
  gap: 6px;
}

.sel-head h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--ink);
  white-space: nowrap;
}

.sort-tools {
  display: flex;
  align-items: center;
  gap: 4px;
}

.sort-sel {
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 12px;
  padding: 4px;
  cursor: pointer;
}

.layout-btn {
  border: none;
  background: transparent;
  color: var(--muted);
  width: 30px;
  height: 30px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.cat-empty {
  padding: 46px 12px;
  text-align: center;
  color: var(--muted);
}

.cat-empty h3 {
  margin: 12px 0 4px;
  font-size: 15px;
  color: var(--ink);
}

.cat-empty p {
  margin: 0;
  font-size: 12.5px;
}

.cat-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.list-wrap {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.cat-prod-row {
  display: flex;
  gap: 10px;
  padding: 9px;
  background: #ffffff;
  border-radius: 15px;
  box-shadow: var(--sh-card);
  cursor: pointer;
}

.row-thumb {
  width: 78px;
  height: 78px;
  border-radius: 11px;
  object-fit: cover;
  background: #f3ebdf;
  flex-shrink: 0;
}

.row-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.row-title {
  font-size: 14.5px;
  font-weight: 700;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.row-sub {
  font-size: 12px;
  color: var(--muted);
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
  color: var(--text-3);
}

.row-bottom {
  margin-top: auto;
  padding-top: 6px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.row-price {
  color: var(--price);
  font-size: 17px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.row-price small {
  font-size: 12px;
}

.jcc-roundplus {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: none;
  background: var(--gold);
  color: #462a06;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.out-txt {
  font-size: 11px;
  color: var(--muted);
}
</style>
