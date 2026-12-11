<template>
  <div class="search-page">
    <van-nav-bar title="商品搜索" left-arrow @click-left="router.back()" />
    <van-search
      v-model="keyword"
      show-action
      shape="round"
      placeholder="輸入商品名稱，如：上海青、草莓、土雞蛋"
      @search="doSearch"
      @clear="doSearch"
    >
      <template #action>
        <div style="color: #16a34a; font-weight: 600" @click="doSearch">搜索</div>
      </template>
    </van-search>

    <!-- 熱門搜索標籤 -->
    <div v-if="!searched" class="hot-box">
      <div class="hot-title">社區熱搜</div>
      <div class="hot-tags">
        <van-tag
          v-for="tag in hotTags"
          :key="tag"
          round
          size="medium"
          color="#ecfdf5"
          text-color="#15803d"
          style="padding: 6px 12px; cursor: pointer"
          @click="pickTag(tag)"
        >
          {{ tag }}
        </van-tag>
      </div>
    </div>

    <!-- 排序與搜索結果 -->
    <template v-else>
      <van-tabs v-model:active="sort" shrink @change="doSearch">
        <van-tab title="綜合" name="default" />
        <van-tab title="銷量優先" name="sales" />
        <van-tab title="價格由低到高" name="price_asc" />
        <van-tab title="價格由高到低" name="price_desc" />
      </van-tabs>

      <div class="result-pad">
        <van-loading v-if="loading" vertical style="padding: 40px 0">搜索中...</van-loading>
        <van-empty v-else-if="results.length === 0" description="沒有找到相關商品，換個關鍵詞試試" />
        <div v-else class="prod-grid">
          <ProductCard
            v-for="prod in results"
            :key="prod.id"
            :product="prod"
            @quick-add="openQuickAdd"
          />
        </div>
      </div>
    </template>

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
import ProductCard from '../components/ProductCard.vue';
import SkuPickerPopup from '../components/SkuPickerPopup.vue';

const router = useRouter();
const hotTags = ['上海青', '西紅柿', '草莓', '蘋果', '土雞蛋', '鮮牛奶', '五常', '豆腐'];

const keyword = ref('');
const sort = ref<'default' | 'sales' | 'price_asc' | 'price_desc'>('default');
const searched = ref(false);
const loading = ref(false);
const results = ref<ProductListItemDto[]>([]);
const pickerVisible = ref(false);
const activeProduct = ref<ProductListItemDto | null>(null);

async function doSearch() {
  searched.value = true;
  loading.value = true;
  try {
    const { data } = await apiRequest<ProductListItemDto[]>('/api/v1/products', {
      query: { keyword: keyword.value.trim(), sort: sort.value, pageSize: 40 },
    });
    results.value = data;
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '搜索失敗');
  } finally {
    loading.value = false;
  }
}

function pickTag(tag: string) {
  keyword.value = tag;
  doSearch();
}

function openQuickAdd(prod: ProductListItemDto) {
  activeProduct.value = prod;
  pickerVisible.value = true;
}
</script>

<style scoped>
.search-page {
  min-height: 100vh;
}

.hot-box {
  padding: 16px;
}

.hot-title {
  font-size: 13px;
  font-weight: 700;
  color: #475569;
  margin-bottom: 12px;
}

.hot-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.result-pad {
  padding: 12px;
}

.prod-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}
</style>
