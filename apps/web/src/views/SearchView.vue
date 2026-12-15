<template>
  <div class="search-page">
    <header class="find-bar">
      <button type="button" class="back-btn" aria-label="返回" @click="router.back()">
        <van-icon name="arrow-left" size="21" />
      </button>
      <form class="find-form" @submit.prevent="doSearch">
        <van-icon name="search" size="17" color="#7b7163" />
        <input
          v-model="keyword"
          type="search"
          maxlength="40"
          placeholder="搜索商品、分类"
          class="find-input"
        />
        <button type="submit" class="find-submit">搜索</button>
      </form>
    </header>

    <main class="search-pad">
      <!-- 未搜索时：历史记录 + 大家都在搜 -->
      <template v-if="!searched">
        <div v-if="history.length > 0" class="sec-block">
          <div class="sec-row">
            <h2>最近搜索</h2>
            <button type="button" class="clear-btn" @click="clearHistory">清空</button>
          </div>
          <div class="pills">
            <button v-for="w in history" :key="w" type="button" class="pill-btn" @click="pickTag(w)">
              {{ w }}
            </button>
          </div>
        </div>

        <div class="sec-block">
          <div class="sec-row">
            <h2>大家都在搜</h2>
          </div>
          <div class="pills">
            <button v-for="tag in hotTags" :key="tag" type="button" class="pill-btn" @click="pickTag(tag)">
              {{ tag }}
            </button>
          </div>
        </div>
      </template>

      <!-- 搜索结果 -->
      <template v-else>
        <div class="sort-tabs">
          <button
            v-for="t in sortTabs"
            :key="t.val"
            type="button"
            class="sort-tab"
            :class="{ active: sort === t.val }"
            @click="changeSort(t.val)"
          >
            {{ t.label }}
          </button>
        </div>

        <van-loading v-if="loading" vertical style="padding: 40px 0">搜索中...</van-loading>
        <div v-else-if="results.length === 0" class="search-empty">
          <JccArt :id="9" :size="96" />
          <h3>没找到相关商品</h3>
          <p>换个关键词，或看看全部商品</p>
          <button type="button" class="jcc-primary-btn" style="margin-top: 14px" @click="router.push('/categories')">
            去逛逛
          </button>
        </div>
        <div v-else class="prod-grid">
          <ProductCard
            v-for="prod in results"
            :key="prod.id"
            :product="prod"
            @quick-add="openQuickAdd"
          />
        </div>
      </template>
    </main>

    <SkuPickerPopup
      v-model:show="pickerVisible"
      :product="activeProduct"
      :skus="activeProduct?.skus || []"
    />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { showFailToast } from 'vant';
import type { ProductListItemDto } from '@fresh/shared';
import { apiRequest } from '../api/client';
import JccArt from '../components/JccArt.vue';
import ProductCard from '../components/ProductCard.vue';
import SkuPickerPopup from '../components/SkuPickerPopup.vue';

const HISTORY_KEY = 'jcc_search_history_v1';
const router = useRouter();
const hotTags = ['茅台', '汾酒', '茶叶', '零食', '中国药', '干货', '槟榔', '生活用品'];
const sortTabs: Array<{ label: string; val: 'default' | 'sales' | 'price_asc' | 'price_desc' }> = [
  { label: '综合', val: 'default' },
  { label: '销量优先', val: 'sales' },
  { label: '价格从低到高', val: 'price_asc' },
  { label: '价格从高到低', val: 'price_desc' },
];

const keyword = ref('');
const sort = ref<'default' | 'sales' | 'price_asc' | 'price_desc'>('default');
const searched = ref(false);
const loading = ref(false);
const results = ref<ProductListItemDto[]>([]);
const pickerVisible = ref(false);
const activeProduct = ref<ProductListItemDto | null>(null);

function loadHistory(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    return Array.isArray(raw) ? raw.slice(0, 9) : [];
  } catch {
    return [];
  }
}

const history = ref<string[]>(loadHistory());

function pushHistory(w: string) {
  const clean = w.trim();
  if (!clean) return;
  history.value = [clean, ...history.value.filter((x) => x !== clean)].slice(0, 9);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history.value));
  } catch {
    // ignore
  }
}

function clearHistory() {
  history.value = [];
  localStorage.removeItem(HISTORY_KEY);
}

async function doSearch() {
  const q = keyword.value.trim();
  if (q) pushHistory(q);
  searched.value = true;
  loading.value = true;
  try {
    const { data } = await apiRequest<ProductListItemDto[]>('/api/v1/products', {
      query: { keyword: q, sort: sort.value, pageSize: 40 },
    });
    results.value = data;
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '搜索失败');
  } finally {
    loading.value = false;
  }
}

function pickTag(tag: string) {
  keyword.value = tag;
  doSearch();
}

function changeSort(val: 'default' | 'sales' | 'price_asc' | 'price_desc') {
  sort.value = val;
  doSearch();
}

function openQuickAdd(prod: ProductListItemDto) {
  activeProduct.value = prod;
  pickerVisible.value = true;
}
</script>

<style scoped>
.search-page {
  min-height: 100dvh;
  background: var(--paper);
}

.find-bar {
  position: sticky;
  top: 0;
  z-index: 20;
  background: linear-gradient(145deg, #ffedb5, #fff6dd);
  padding: calc(10px + env(safe-area-inset-top, 0px)) 14px 10px 6px;
  display: flex;
  align-items: center;
  gap: 6px;
}

.back-btn {
  width: 38px;
  height: 38px;
  border: none;
  background: transparent;
  color: var(--ink);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.find-form {
  flex: 1;
  min-width: 0;
  height: 44px;
  display: flex;
  align-items: center;
  gap: 8px;
  background: #ffffff;
  border: 1.6px solid #f6b831;
  border-radius: 25px;
  padding: 3px 3px 3px 12px;
}

.find-input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  font-size: 14px;
  color: var(--ink);
  outline: none;
}

.find-submit {
  height: 100%;
  border: none;
  border-radius: 99px;
  background: var(--gold);
  color: #422800;
  padding: 0 16px;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
}

.search-pad {
  padding: 12px 14px 28px;
}

.sec-block {
  margin-bottom: 18px;
}

.sec-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.sec-row h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--ink);
}

.clear-btn {
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 12.5px;
  cursor: pointer;
}

.pills {
  display: flex;
  flex-wrap: wrap;
  gap: 9px;
}

.pill-btn {
  border: none;
  background: #ffffff;
  color: var(--ink);
  font-size: 13.5px;
  padding: 8px 15px;
  border-radius: 24px;
  box-shadow: 0 1px 4px rgba(103, 68, 4, 0.06);
  cursor: pointer;
}

.sort-tabs {
  display: flex;
  gap: 6px;
  margin-bottom: 12px;
  overflow-x: auto;
}

.sort-tab {
  position: relative;
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 13.5px;
  padding: 6px 10px 10px;
  white-space: nowrap;
  cursor: pointer;
}

.sort-tab.active {
  color: var(--ink);
  font-weight: 700;
}

.sort-tab.active::after {
  content: '';
  position: absolute;
  left: 50%;
  bottom: 2px;
  transform: translateX(-50%);
  width: 24px;
  height: 4px;
  border-radius: 6px;
  background: var(--gold);
}

.search-empty {
  padding: 46px 0;
  text-align: center;
  color: var(--muted);
}

.search-empty h3 {
  margin: 10px 0 4px;
  color: var(--ink);
}

.prod-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 11px;
}
</style>
