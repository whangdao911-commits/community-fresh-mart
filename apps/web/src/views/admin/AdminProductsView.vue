<template>
  <AdminLayout>
    <div class="prod-admin">
      <!-- 商品与库存数量/金额统计面板 -->
      <section class="inv-stats-wrap">
        <div class="inv-kpi-grid">
          <div class="inv-kpi-card value-hero">
            <div class="inv-kpi-label">库存总金额（货值）</div>
            <div class="inv-kpi-val tabular-num">
              <template v-if="adminStore.isOwner && invStats?.summary.totalValueCents !== null">
                ${{ formatYuan(invStats?.summary.totalValueCents ?? 0) }}
              </template>
              <template v-else>仅老板可见</template>
            </div>
            <div class="inv-kpi-sub tabular-num">
              <template v-if="adminStore.isOwner && invStats?.summary.onSaleValueCents !== null">
                在售货值 ${{ formatYuan(invStats?.summary.onSaleValueCents ?? 0) }}
                <template v-if="invStats?.summary.totalCostValueCents">
                  · 进货成本 ${{ formatYuan(invStats.summary.totalCostValueCents) }}
                </template>
              </template>
              <template v-else>按当前售价 × 库存实时核算</template>
            </div>
          </div>

          <div class="fresh-card inv-kpi-card">
            <div class="inv-kpi-label">库存总数量</div>
            <div class="inv-kpi-val tabular-num">{{ invStats?.summary.totalStock ?? 0 }}</div>
            <div class="inv-kpi-sub tabular-num">
              在售库存 {{ invStats?.summary.onSaleStock ?? 0 }} 件
            </div>
          </div>

          <div class="fresh-card inv-kpi-card">
            <div class="inv-kpi-label">商品 / 规格总数</div>
            <div class="inv-kpi-val tabular-num">{{ invStats?.summary.totalProducts ?? 0 }}</div>
            <div class="inv-kpi-sub tabular-num">
              上架 {{ invStats?.summary.onSaleProducts ?? 0 }} · 下架 {{ invStats?.summary.offSaleProducts ?? 0 }} · {{ invStats?.summary.totalSkus ?? 0 }} SKU
            </div>
          </div>

          <button
            type="button"
            class="fresh-card inv-kpi-card warn-card"
            @click="toggleLowStockQuick"
          >
            <div class="inv-kpi-label">低库存 / 售罄</div>
            <div class="inv-kpi-val tabular-num">
              {{ (invStats?.summary.lowStockSkuCount ?? 0) + (invStats?.summary.outOfStockSkuCount ?? 0) }}
            </div>
            <div class="inv-kpi-sub tabular-num">
              低库存 {{ invStats?.summary.lowStockSkuCount ?? 0 }} · 售罄 {{ invStats?.summary.outOfStockSkuCount ?? 0 }}
            </div>
          </button>
        </div>

        <div v-if="invStats && invStats.byCategory.length > 0" class="fresh-card cat-stat-box">
          <button type="button" class="cat-stat-toggle" @click="showCatBreakdown = !showCatBreakdown">
            <span>按分类统计库存数量与金额（{{ invStats.byCategory.length }} 个分类有商品）</span>
            <span class="cat-stat-arrow">{{ showCatBreakdown ? '收起 ▲' : '展开明细 ▼' }}</span>
          </button>

          <div v-if="showCatBreakdown" class="cat-stat-list">
            <button
              v-for="row in invStats.byCategory"
              :key="row.categoryId"
              type="button"
              class="cat-stat-row"
              :class="{ active: categoryFilter === String(row.categoryId) }"
              @click="filterByCategoryStat(row.categoryId)"
            >
              <div class="cs-name">
                <strong>{{ row.categoryName }}</strong>
                <span class="cs-sub tabular-num">{{ row.productCount }} 款 / {{ row.skuCount }} SKU</span>
              </div>
              <div class="cs-nums tabular-num">
                <span class="cs-qty">库存 {{ row.totalStock }} 件</span>
                <strong v-if="adminStore.isOwner && row.totalValueCents !== null" class="price-text">
                  ${{ formatYuan(row.totalValueCents) }}
                </strong>
              </div>
            </button>
          </div>
        </div>
      </section>

      <!-- 顶部工具列 -->
      <div class="fresh-card toolbar">
        <van-search
          v-model="keyword"
          placeholder="搜索商品名称"
          shape="round"
          @search="loadProducts"
          @clear="loadProducts"
        />
        <div class="tool-row">
          <select v-model="categoryFilter" class="select-box" @change="loadProducts">
            <option value="">全部分类</option>
            <option v-for="c in categories" :key="c.id" :value="String(c.id)">{{ c.name }}</option>
          </select>

          <label class="chk-label">
            <input v-model="lowStockOnly" type="checkbox" @change="loadProducts" />
            <span>仅看低库存预警</span>
          </label>

          <div style="margin-left: auto; display: flex; gap: 6px">
            <van-button size="small" plain type="primary" @click="catPopupVisible = true">分类管理</van-button>
            <van-button size="small" type="primary" @click="openCreateProduct">+ 新增商品</van-button>
          </div>
        </div>
      </div>

      <!-- 商品列表 -->
      <van-loading v-if="loading" vertical style="padding: 40px 0">加载商品...</van-loading>
      <van-empty v-else-if="products.length === 0" description="暂无符合条件的商品" />

      <div v-else class="prod-list">
        <div v-for="p in products" :key="p.id" class="fresh-card prod-row">
          <div class="prod-top">
            <img :src="p.coverImage" :alt="p.name" class="p-thumb" />
            <div class="p-info">
              <div class="p-title">
                <strong>{{ p.name }}</strong>
                <van-tag :type="p.status === 'ON_SALE' ? 'success' : 'default'">
                  {{ p.status === 'ON_SALE' ? '上架中' : '已下架' }}
                </van-tag>
                <van-tag v-if="p.hasLowStock" type="warning">低库存预警</van-tag>
              </div>
              <div class="p-meta">分类：{{ p.categoryName }} · 总库存 {{ p.totalStock }} · 销量 {{ p.salesCount }}</div>
            </div>
          </div>

          <!-- SKU 列表与快捷调库存 -->
          <div class="sku-table">
            <div v-for="s in p.skus" :key="s.id" class="sku-line">
              <span class="sku-price-meta">
                <span>{{ s.specName }}</span>
                <span>·</span>
                <strong class="price-text">${{ formatYuan(s.priceCents) }}</strong>
                <span
                  v-if="s.costPriceCents !== null && s.costPriceCents !== undefined"
                  class="cost-pill tabular-num"
                >
                  进价 ${{ formatYuan(s.costPriceCents) }}
                </span>
              </span>
              <span class="sku-right">
                <span
                  class="stock-pill"
                  :class="{
                    in: s.stockBadge === 'IN_STOCK',
                    low: s.stockBadge === 'LOW_STOCK',
                    out: s.stockBadge === 'OUT_OF_STOCK',
                  }"
                >
                  库存 {{ s.stock }}（预警≤{{ s.lowStockThreshold }}）
                </span>
                <van-button size="mini" plain type="primary" @click="openStockModal(p.name, s)">
                  调库存
                </van-button>
              </span>
            </div>
          </div>

          <div class="p-ops">
            <van-button size="mini" plain type="primary" @click="openEditProduct(p)">编辑商品/SKU</van-button>
            <van-button
              size="mini"
              plain
              :type="p.status === 'ON_SALE' ? 'warning' : 'success'"
              @click="toggleStatus(p)"
            >
              {{ p.status === 'ON_SALE' ? '下架' : '上架' }}
            </van-button>
            <van-button
              v-if="adminStore.isOwner"
              size="mini"
              plain
              type="danger"
              @click="deleteProduct(p.id)"
            >
              删除
            </van-button>
          </div>
        </div>
      </div>

      <!-- 快捷调库存弹窗 -->
      <van-dialog v-model:show="stockModalVisible" title="调整库存与预警阈值" show-cancel-button @confirm="saveStock">
        <div style="padding: 12px 14px">
          <div style="font-size: 13px; font-weight: 700; margin-bottom: 8px">{{ stockTargetLabel }}</div>
          <van-field v-model.number="stockForm.stock" type="digit" label="新库存" />
          <van-field v-model.number="stockForm.lowStockThreshold" type="digit" label="预警阈值" />
          <van-field v-model="stockForm.remark" label="调整备注" placeholder="如：今晨补货入库" />
        </div>
      </van-dialog>

      <!-- 新增 / 编辑商品弹窗 -->
      <van-popup
        v-model:show="formVisible"
        position="bottom"
        round
        closeable
        :style="{ maxHeight: '90vh', maxWidth: '680px', margin: '0 auto', left: 0, right: 0 }"
      >
        <div class="form-drawer">
          <h3 style="margin: 0 0 12px">{{ editingId ? '编辑商品' : '新增商品' }}</h3>
          <van-field v-model="prodForm.name" label="商品名称" placeholder="如：本地有机空心菜" required />
          <van-field v-model="prodForm.subtitle" label="副标题" placeholder="简短卖点说明" />
          <van-cell title="所属分类">
            <template #value>
              <select v-model.number="prodForm.categoryId" class="select-box">
                <option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option>
              </select>
            </template>
          </van-cell>
          <ImageUploader
            v-model="prodForm.coverImage"
            label="商品封面图（本地上传）"
            hint="支援 JPG / PNG / WebP，自动压缩"
          />
          <ImageUploader
            v-model="prodForm.galleryImages"
            multiple
            :max-count="5"
            label="详情页轮播图（可选，最多 5 张）"
            hint="留空则自动使用封面图"
          />
          <van-field v-model="prodForm.description" label="商品介绍" type="textarea" rows="2" />

          <div class="sku-edit-head">
            <strong>规格 SKU 列表（至少 1 项）</strong>
            <van-button size="mini" plain type="primary" @click="addSkuRow">+ 新增规格</van-button>
          </div>
          <div v-for="(sku, idx) in prodForm.skus" :key="idx" class="sku-edit-card">
            <div class="sku-edit-grid">
              <label class="sku-field">
                <span>规格名</span>
                <input v-model="sku.specName" placeholder="如 500g/份" class="mini-input" />
              </label>
              <label class="sku-field">
                <span>售价 ($)</span>
                <input v-model.number="sku.priceYuan" type="number" step="0.01" min="0" placeholder="售价" class="mini-input" />
              </label>
              <label class="sku-field">
                <span>进货价 ($)</span>
                <input v-model="sku.costPriceYuan" type="number" step="0.01" min="0" placeholder="选填，如 5.50" class="mini-input" />
              </label>
              <label class="sku-field">
                <span>库存</span>
                <input v-model.number="sku.stock" type="number" min="0" placeholder="库存" class="mini-input" />
              </label>
              <label class="sku-field">
                <span>预警阈值</span>
                <input v-model.number="sku.lowStockThreshold" type="number" min="0" placeholder="预警值" class="mini-input" />
              </label>
            </div>
            <van-button
              v-if="prodForm.skus.length > 1"
              size="mini"
              plain
              type="danger"
              style="margin-top: 6px"
              @click="prodForm.skus.splice(idx, 1)"
            >
              移除该规格
            </van-button>
          </div>

          <van-button block round type="primary" :loading="savingProduct" style="margin-top: 14px" @click="submitProduct">
            保存商品
          </van-button>
        </div>
      </van-popup>

      <!-- 分类管理弹窗 -->
      <van-popup
        v-model:show="catPopupVisible"
        position="bottom"
        round
        closeable
        :style="{ maxHeight: '82vh', maxWidth: '560px', margin: '0 auto', left: 0, right: 0 }"
      >
        <div class="form-drawer">
          <h3 style="margin: 0 0 6px">商品分类管理</h3>
          <div class="cat-home-tip">
            首页分类栏最多展示 <strong>10</strong> 个（按排序值从小到大）；当前已开启首页展示
            <strong>{{ homeEnabledCount }}</strong> 个。关闭仅隐藏首页入口，分类页仍可正常查看。
          </div>

          <div style="display: flex; gap: 8px; margin-bottom: 12px; align-items: center">
            <van-field v-model="newCatName" placeholder="输入新分类名称（自动匹配图标）" style="border: 1px solid #dbe5dd; border-radius: 8px" />
            <van-button type="primary" size="small" style="flex-shrink: 0" @click="addCategory">新增</van-button>
          </div>

          <div v-for="c in categories" :key="c.id" class="cat-line">
            <div class="cat-left">
              <img :src="c.iconUrl || '/images/cat-veg.svg'" :alt="c.name" class="cat-mini-icon" />
              <div class="cat-meta">
                <div class="cat-name-row">
                  <strong>{{ c.name }}</strong>
                  <span class="cat-count">{{ c.productCount ?? 0 }} 款</span>
                  <van-tag v-if="homeDisplayRank(c.id) !== null" type="primary" plain>
                    首页第 {{ homeDisplayRank(c.id) }} 位
                  </van-tag>
                  <van-tag v-else-if="c.showOnHome" type="warning" plain>超出前10未展示</van-tag>
                </div>
                <div class="cat-sort-sub">排序值：{{ c.sortOrder }}</div>
              </div>
            </div>
            <div class="cat-ops">
              <label class="home-switch-wrap">
                <span>首页</span>
                <van-switch
                  :model-value="c.showOnHome"
                  size="18px"
                  @update:model-value="(val: boolean) => toggleCategoryHome(c, val)"
                />
              </label>
              <van-button size="mini" plain type="primary" @click="openEditCategory(c)">编辑</van-button>
              <van-button
                v-if="adminStore.isOwner"
                size="mini"
                plain
                type="danger"
                @click="removeCategory(c.id)"
              >
                删除
              </van-button>
            </div>
          </div>
        </div>
      </van-popup>

      <!-- 编辑单个分类弹窗 -->
      <van-popup
        v-model:show="catEditVisible"
        position="bottom"
        round
        closeable
        :style="{ maxHeight: '85vh', maxWidth: '520px', margin: '0 auto', left: 0, right: 0 }"
      >
        <div class="form-drawer">
          <h3 style="margin: 0 0 12px">编辑分类</h3>
          <van-field v-model="catEditForm.name" label="分类名称" placeholder="输入分类名称" required />
          <van-field v-model.number="catEditForm.sortOrder" type="digit" label="排序值" placeholder="数字越小越靠前" />
          <van-cell title="显示到首页分类栏" label="首页最多展示排序靠前的前 10 个分类">
            <template #right-icon>
              <van-switch v-model="catEditForm.showOnHome" size="22px" />
            </template>
          </van-cell>

          <div class="icon-picker-section">
            <div class="icon-picker-title">选择预设图标</div>
            <div class="icon-preset-grid">
              <button
                v-for="preset in CATEGORY_ICON_PRESETS"
                :key="preset.url"
                type="button"
                class="icon-preset-btn"
                :class="{ active: catEditForm.iconUrl === preset.url }"
                @click="catEditForm.iconUrl = preset.url"
              >
                <img :src="preset.url" :alt="preset.label" class="icon-preset-img" />
                <span>{{ preset.label }}</span>
              </button>
            </div>
          </div>

          <ImageUploader
            v-model="catEditForm.iconUrl"
            label="或上传自定义图标（可选）"
            hint="建议正方形图标，自动压缩"
          />

          <van-button block round type="primary" :loading="savingCategory" style="margin-top: 12px" @click="saveCategoryEdit">
            保存分类设置
          </van-button>
        </div>
      </van-popup>
    </div>
  </AdminLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { showConfirmDialog, showFailToast, showSuccessToast } from 'vant';
import {
  formatYuan,
  type AdminProductDto,
  type CategoryDto,
  type InventoryStatsResponseDto,
  type ProductSkuDto,
} from '@fresh/shared';
import AdminLayout from '../../components/AdminLayout.vue';
import ImageUploader from '../../components/ImageUploader.vue';
import { adminRequest, useAdminStore } from '../../stores/admin';

const route = useRoute();
const adminStore = useAdminStore();

const loading = ref(true);
const categories = ref<CategoryDto[]>([]);
const products = ref<AdminProductDto[]>([]);
const invStats = ref<InventoryStatsResponseDto | null>(null);
const showCatBreakdown = ref(false);
const keyword = ref('');
const categoryFilter = ref('');
const lowStockOnly = ref(route.query.lowStock === '1');

const stockModalVisible = ref(false);
const stockTargetSkuId = ref<number | null>(null);
const stockTargetLabel = ref('');
const stockForm = reactive({ stock: 0, lowStockThreshold: 10, remark: '补货入库' });

const formVisible = ref(false);
const editingId = ref<number | null>(null);
const savingProduct = ref(false);
const prodForm = reactive<{
  categoryId: number;
  name: string;
  subtitle: string;
  coverImage: string;
  galleryImages: string[];
  description: string;
  status: 'ON_SALE' | 'OFF_SALE';
  skus: Array<{
    id?: number;
    specName: string;
    priceYuan: number;
    costPriceYuan: string;
    stock: number;
    lowStockThreshold: number;
  }>;
}>({
  categoryId: 1,
  name: '',
  subtitle: '',
  coverImage: '/images/prod-bokchoy.svg',
  galleryImages: [],
  description: '',
  status: 'ON_SALE',
  skus: [{ specName: '500g / 份', priceYuan: 9.9, costPriceYuan: '', stock: 30, lowStockThreshold: 10 }],
});

const catPopupVisible = ref(false);
const newCatName = ref('');

const CATEGORY_ICON_PRESETS = [
  { label: '蔬菜', url: '/images/cat-veg.svg' },
  { label: '水果', url: '/images/cat-fruit.svg' },
  { label: '肉禽蛋', url: '/images/cat-meat.svg' },
  { label: '粮油', url: '/images/cat-grain.svg' },
  { label: '日用食品', url: '/images/cat-daily.svg' },
  { label: '中国药', url: '/images/cat-medicine.svg' },
  { label: '干货', url: '/images/cat-dried.svg' },
  { label: '白酒', url: '/images/cat-baijiu.svg' },
  { label: '茶叶', url: '/images/cat-tea.svg' },
  { label: '槟榔', url: '/images/cat-betel.svg' },
  { label: '零食', url: '/images/cat-snack.svg' },
  { label: '饮品', url: '/images/cat-drink.svg' },
  { label: '海鲜', url: '/images/cat-seafood.svg' },
  { label: '百货', url: '/images/cat-household.svg' },
];

const catEditVisible = ref(false);
const editingCatId = ref<number | null>(null);
const savingCategory = ref(false);
const catEditForm = reactive({
  name: '',
  iconUrl: '/images/cat-veg.svg',
  sortOrder: 10,
  showOnHome: true,
});

const homeEnabledCategories = computed(() =>
  categories.value.filter((c) => c.isActive && c.showOnHome),
);
const homeEnabledCount = computed(() => homeEnabledCategories.value.length);

function homeDisplayRank(categoryId: number): number | null {
  const idx = homeEnabledCategories.value.slice(0, 10).findIndex((c) => c.id === categoryId);
  return idx >= 0 ? idx + 1 : null;
}

async function loadCategories() {
  const { data } = await adminRequest<CategoryDto[]>('/api/v1/admin/categories');
  categories.value = data;
}

async function loadInventoryStats() {
  try {
    const { data } = await adminRequest<InventoryStatsResponseDto>('/api/v1/admin/products/inventory-stats');
    invStats.value = data;
  } catch {
    // 静默忽略统计加载失败，不阻塞列表
  }
}

async function toggleLowStockQuick() {
  lowStockOnly.value = !lowStockOnly.value;
  await loadProducts();
}

async function filterByCategoryStat(catId: number) {
  const strId = String(catId);
  categoryFilter.value = categoryFilter.value === strId ? '' : strId;
  await loadProducts();
}

async function loadProducts() {
  loading.value = true;
  try {
    const { data } = await adminRequest<AdminProductDto[]>('/api/v1/admin/products', {
      query: {
        categoryId: categoryFilter.value || undefined,
        keyword: keyword.value.trim() || undefined,
        lowStockOnly: lowStockOnly.value ? 'true' : undefined,
        pageSize: 50,
      },
    });
    products.value = data;
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '加载商品失败');
  } finally {
    loading.value = false;
  }
}

function openStockModal(prodName: string, sku: ProductSkuDto) {
  stockTargetSkuId.value = sku.id;
  stockTargetLabel.value = `${prodName} · ${sku.specName}`;
  stockForm.stock = sku.stock;
  stockForm.lowStockThreshold = sku.lowStockThreshold;
  stockForm.remark = '后台库存调整';
  stockModalVisible.value = true;
}

async function saveStock() {
  if (!stockTargetSkuId.value) return;
  try {
    await adminRequest(`/api/v1/admin/skus/${stockTargetSkuId.value}/stock`, {
      method: 'PATCH',
      body: { ...stockForm },
    });
    showSuccessToast('库存已更新并记录流水');
    await Promise.all([loadProducts(), loadInventoryStats()]);
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '调整库存失败');
  }
}

function openCreateProduct() {
  editingId.value = null;
  prodForm.categoryId = categories.value[0]?.id ?? 1;
  prodForm.name = '';
  prodForm.subtitle = '';
  prodForm.coverImage = '';
  prodForm.galleryImages = [];
  prodForm.description = '';
  prodForm.status = 'ON_SALE';
  prodForm.skus = [{ specName: '500g / 份', priceYuan: 9.9, costPriceYuan: '', stock: 30, lowStockThreshold: 10 }];
  formVisible.value = true;
}

function openEditProduct(p: AdminProductDto) {
  editingId.value = p.id;
  prodForm.categoryId = p.categoryId;
  prodForm.name = p.name;
  prodForm.subtitle = p.subtitle ?? '';
  prodForm.coverImage = p.coverImage;
  prodForm.galleryImages = p.galleryImages.filter((u) => u && u !== p.coverImage);
  prodForm.description = p.description ?? '';
  prodForm.status = p.status;
  prodForm.skus = p.skus
    .filter((s) => s.isActive)
    .map((s) => ({
      id: s.id,
      specName: s.specName,
      priceYuan: Number((s.priceCents / 100).toFixed(2)),
      costPriceYuan:
        s.costPriceCents !== null && s.costPriceCents !== undefined
          ? (s.costPriceCents / 100).toFixed(2)
          : '',
      stock: s.stock,
      lowStockThreshold: s.lowStockThreshold,
    }));
  if (prodForm.skus.length === 0) {
    prodForm.skus = [{ specName: '默认规格', priceYuan: 9.9, costPriceYuan: '', stock: 10, lowStockThreshold: 5 }];
  }
  formVisible.value = true;
}

function addSkuRow() {
  prodForm.skus.push({ specName: '', priceYuan: 9.9, costPriceYuan: '', stock: 20, lowStockThreshold: 10 });
}

function parseOptionalPriceCents(raw: string | number | null | undefined): number | null {
  const str = String(raw ?? '').trim();
  if (!str) return null;
  const num = Number(str);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100);
}

async function submitProduct() {
  if (!prodForm.name.trim()) {
    showFailToast('请填写商品名称');
    return;
  }
  const cover = prodForm.coverImage.trim() || prodForm.galleryImages[0] || '/images/prod-bokchoy.svg';
  const gallery = [cover, ...prodForm.galleryImages.filter((u) => u && u !== cover)];
  savingProduct.value = true;
  try {
    const payload = {
      categoryId: prodForm.categoryId,
      name: prodForm.name,
      subtitle: prodForm.subtitle || null,
      coverImage: cover,
      galleryImages: gallery,
      description: prodForm.description || null,
      status: prodForm.status,
      skus: prodForm.skus.map((s) => ({
        id: s.id,
        specName: s.specName || '标准份',
        priceCents: Math.round(Number(s.priceYuan || 0) * 100),
        costPriceCents: parseOptionalPriceCents(s.costPriceYuan),
        stock: Number(s.stock || 0),
        lowStockThreshold: Number(s.lowStockThreshold || 10),
        isActive: true,
      })),
    };
    if (editingId.value) {
      await adminRequest(`/api/v1/admin/products/${editingId.value}`, { method: 'PUT', body: payload });
    } else {
      await adminRequest('/api/v1/admin/products', { method: 'POST', body: payload });
    }
    formVisible.value = false;
    showSuccessToast(editingId.value ? '商品已更新' : '商品已新增');
    await Promise.all([loadProducts(), loadInventoryStats(), loadCategories()]);
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '保存商品失败');
  } finally {
    savingProduct.value = false;
  }
}

async function toggleStatus(p: AdminProductDto) {
  const next = p.status === 'ON_SALE' ? 'OFF_SALE' : 'ON_SALE';
  try {
    await adminRequest(`/api/v1/admin/products/${p.id}/status`, { method: 'PATCH', body: { status: next } });
    showSuccessToast(next === 'ON_SALE' ? '已上架' : '已下架');
    await Promise.all([loadProducts(), loadInventoryStats()]);
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '操作失败');
  }
}

async function deleteProduct(id: number) {
  try {
    await showConfirmDialog({ title: '删除商品', message: '确定要软删除该商品吗？（历史订单快照会保留）' });
    await adminRequest(`/api/v1/admin/products/${id}`, { method: 'DELETE' });
    showSuccessToast('商品已删除');
    await Promise.all([loadProducts(), loadInventoryStats(), loadCategories()]);
  } catch (err) {
    if (err instanceof Error) showFailToast(err.message);
  }
}

async function addCategory() {
  if (!newCatName.value.trim()) return;
  try {
    await adminRequest('/api/v1/admin/categories', { method: 'POST', body: { name: newCatName.value.trim() } });
    newCatName.value = '';
    showSuccessToast('分类已新增');
    await loadCategories();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '新增失败');
  }
}

async function toggleCategoryHome(c: CategoryDto, nextVal: boolean) {
  try {
    await adminRequest(`/api/v1/admin/categories/${c.id}`, {
      method: 'PATCH',
      body: { showOnHome: nextVal },
    });
    c.showOnHome = nextVal;
    showSuccessToast(nextVal ? '已开启首页展示' : '已从首页隐藏');
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '更新失败');
  }
}

function openEditCategory(c: CategoryDto) {
  editingCatId.value = c.id;
  catEditForm.name = c.name;
  catEditForm.iconUrl = c.iconUrl || '/images/cat-veg.svg';
  catEditForm.sortOrder = c.sortOrder;
  catEditForm.showOnHome = c.showOnHome;
  catEditVisible.value = true;
}

async function saveCategoryEdit() {
  if (!editingCatId.value) return;
  if (!catEditForm.name.trim()) {
    showFailToast('请输入分类名称');
    return;
  }
  savingCategory.value = true;
  try {
    await adminRequest(`/api/v1/admin/categories/${editingCatId.value}`, {
      method: 'PATCH',
      body: {
        name: catEditForm.name.trim(),
        iconUrl: catEditForm.iconUrl.trim() || '/images/cat-veg.svg',
        sortOrder: Number(catEditForm.sortOrder) || 0,
        showOnHome: catEditForm.showOnHome,
      },
    });
    catEditVisible.value = false;
    showSuccessToast('分类设置已保存');
    await loadCategories();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '保存分类失败');
  } finally {
    savingCategory.value = false;
  }
}

async function removeCategory(id: number) {
  try {
    await adminRequest(`/api/v1/admin/categories/${id}`, { method: 'DELETE' });
    showSuccessToast('分类已删除');
    await loadCategories();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '无法删除');
  }
}

onMounted(async () => {
  await Promise.all([loadCategories(), loadInventoryStats()]);
  await loadProducts();
});
</script>

<style scoped>
.prod-admin {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.inv-stats-wrap {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.inv-kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(155px, 1fr));
  gap: 10px;
}

.inv-kpi-card {
  padding: 14px 16px;
  border-radius: 16px;
  text-align: left;
  border: none;
}

.value-hero {
  background: linear-gradient(135deg, #0f3825 0%, #165035 100%);
  color: #ffffff;
  box-shadow: 0 10px 24px rgba(15, 56, 37, 0.2);
}

.value-hero .inv-kpi-label {
  color: rgba(255, 255, 255, 0.82);
}

.value-hero .inv-kpi-val {
  color: #ffffff;
}

.value-hero .inv-kpi-sub {
  color: rgba(255, 255, 255, 0.76);
}

.inv-kpi-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-2);
}

.inv-kpi-val {
  font-size: 24px;
  font-weight: 700;
  letter-spacing: -0.02em;
  margin-top: 5px;
  color: var(--text);
}

.inv-kpi-sub {
  font-size: 11px;
  color: var(--text-3);
  margin-top: 4px;
}

.warn-card {
  cursor: pointer;
}

.warn-card .inv-kpi-val {
  color: var(--heat);
}

.cat-stat-box {
  padding: 0;
}

.cat-stat-toggle {
  width: 100%;
  border: none;
  background: transparent;
  padding: 11px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
  cursor: pointer;
}

.cat-stat-arrow {
  font-size: 11px;
  color: var(--accent);
}

.cat-stat-list {
  border-top: 1px solid var(--hairline);
  padding: 4px 10px 8px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.cat-stat-row {
  width: 100%;
  border: none;
  background: transparent;
  border-radius: 10px;
  padding: 8px 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
  text-align: left;
}

.cat-stat-row:hover {
  background: #f5f5f7;
}

.cat-stat-row.active {
  background: rgba(0, 113, 227, 0.08);
}

.cs-name {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--text);
}

.cs-sub {
  font-size: 11px;
  color: var(--text-3);
}

.cs-nums {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 13px;
}

.cs-qty {
  font-size: 12px;
  color: var(--text-2);
}

.toolbar {
  padding-bottom: 12px;
}

.tool-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  padding: 0 12px;
}

.select-box {
  height: 32px;
  border: 1px solid #dbe5dd;
  border-radius: 8px;
  padding: 0 8px;
  background: #ffffff;
  font-size: 12px;
}

.chk-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
}

.prod-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.prod-row {
  padding: 14px;
}

.prod-top {
  display: flex;
  gap: 10px;
  align-items: center;
}

.p-thumb {
  width: 56px;
  height: 56px;
  border-radius: 10px;
  object-fit: cover;
}

.p-title {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 14px;
}

.p-meta {
  font-size: 12px;
  color: #64748b;
  margin-top: 4px;
}

.sku-table {
  margin-top: 10px;
  background: #f8faf8;
  border-radius: 10px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sku-line {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
}

.sku-price-meta {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.cost-pill {
  font-size: 11px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 99px;
  background: #eef2ff;
  color: #3b5bdb;
}

.sku-right {
  display: flex;
  align-items: center;
  gap: 6px;
}

.p-ops {
  margin-top: 10px;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.form-drawer {
  padding: 18px 16px 26px;
  overflow-y: auto;
  max-height: 86vh;
}

.sku-edit-head {
  margin: 14px 0 8px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
}

.sku-edit-card {
  background: #f8faf8;
  border-radius: 10px;
  padding: 10px;
  margin-bottom: 8px;
}

.sku-edit-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(112px, 1fr));
  gap: 8px;
}

.sku-field {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.sku-field span {
  font-size: 11px;
  font-weight: 600;
  color: #64748b;
}

.mini-input {
  width: 100%;
  box-sizing: border-box;
  height: 34px;
  border: 1px solid #dbe5dd;
  border-radius: 8px;
  padding: 0 8px;
  font-size: 12.5px;
  background: #ffffff;
}

.cat-home-tip {
  font-size: 12px;
  line-height: 1.5;
  color: #6e6e73;
  background: #f5f5f7;
  border-radius: 10px;
  padding: 8px 10px;
  margin-bottom: 12px;
}

.cat-line {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 10px 0;
  border-bottom: 1px solid #f1f5f9;
  font-size: 13px;
}

.cat-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}

.cat-mini-icon {
  width: 36px;
  height: 36px;
  border-radius: 9px;
  object-fit: cover;
  flex-shrink: 0;
  background: #f5f5f7;
}

.cat-meta {
  min-width: 0;
}

.cat-name-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.cat-count {
  font-size: 11px;
  color: #86868b;
}

.cat-sort-sub {
  font-size: 11px;
  color: #86868b;
  margin-top: 2px;
}

.cat-ops {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.home-switch-wrap {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: #6e6e73;
}

.icon-picker-section {
  padding: 12px 16px 4px;
}

.icon-picker-title {
  font-size: 13px;
  font-weight: 600;
  color: #1d1d1f;
  margin-bottom: 8px;
}

.icon-preset-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 6px;
}

.icon-preset-btn {
  border: 1.5px solid transparent;
  background: #f5f5f7;
  border-radius: 10px;
  padding: 5px 2px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  cursor: pointer;
  font-size: 10px;
  color: #424245;
}

.icon-preset-btn.active {
  border-color: #0071e3;
  background: rgba(0, 113, 227, 0.1);
  color: #0071e3;
  font-weight: 600;
}

.icon-preset-img {
  width: 30px;
  height: 30px;
  border-radius: 7px;
  object-fit: cover;
}
</style>
