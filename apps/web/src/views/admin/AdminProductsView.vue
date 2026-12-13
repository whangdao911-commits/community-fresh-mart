<template>
  <AdminLayout>
    <div class="prod-admin">
      <!-- 頂部工具列 -->
      <div class="fresh-card toolbar">
        <van-search
          v-model="keyword"
          placeholder="搜索商品名稱"
          shape="round"
          @search="loadProducts"
          @clear="loadProducts"
        />
        <div class="tool-row">
          <select v-model="categoryFilter" class="select-box" @change="loadProducts">
            <option value="">全部分類</option>
            <option v-for="c in categories" :key="c.id" :value="String(c.id)">{{ c.name }}</option>
          </select>

          <label class="chk-label">
            <input v-model="lowStockOnly" type="checkbox" @change="loadProducts" />
            <span>僅看低庫存預警</span>
          </label>

          <div style="margin-left: auto; display: flex; gap: 6px">
            <van-button size="small" plain type="primary" @click="catPopupVisible = true">分類管理</van-button>
            <van-button size="small" type="primary" @click="openCreateProduct">+ 新增商品</van-button>
          </div>
        </div>
      </div>

      <!-- 商品列表 -->
      <van-loading v-if="loading" vertical style="padding: 40px 0">載入商品...</van-loading>
      <van-empty v-else-if="products.length === 0" description="暫無符合條件的商品" />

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
                <van-tag v-if="p.hasLowStock" type="warning">低庫存預警</van-tag>
              </div>
              <div class="p-meta">分類：{{ p.categoryName }} · 總庫存 {{ p.totalStock }} · 銷量 {{ p.salesCount }}</div>
            </div>
          </div>

          <!-- SKU 列表與快捷調庫存 -->
          <div class="sku-table">
            <div v-for="s in p.skus" :key="s.id" class="sku-line">
              <span>{{ s.specName }} · <strong class="price-text">${{ formatYuan(s.priceCents) }}</strong></span>
              <span class="sku-right">
                <span
                  class="stock-pill"
                  :class="{
                    in: s.stockBadge === 'IN_STOCK',
                    low: s.stockBadge === 'LOW_STOCK',
                    out: s.stockBadge === 'OUT_OF_STOCK',
                  }"
                >
                  庫存 {{ s.stock }}（預警≤{{ s.lowStockThreshold }}）
                </span>
                <van-button size="mini" plain type="primary" @click="openStockModal(p.name, s)">
                  調庫存
                </van-button>
              </span>
            </div>
          </div>

          <div class="p-ops">
            <van-button size="mini" plain type="primary" @click="openEditProduct(p)">編輯商品/SKU</van-button>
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
              刪除
            </van-button>
          </div>
        </div>
      </div>

      <!-- 快捷調庫存彈窗 -->
      <van-dialog v-model:show="stockModalVisible" title="調整庫存與預警閾值" show-cancel-button @confirm="saveStock">
        <div style="padding: 12px 14px">
          <div style="font-size: 13px; font-weight: 700; margin-bottom: 8px">{{ stockTargetLabel }}</div>
          <van-field v-model.number="stockForm.stock" type="digit" label="新庫存" />
          <van-field v-model.number="stockForm.lowStockThreshold" type="digit" label="預警閾值" />
          <van-field v-model="stockForm.remark" label="調整備註" placeholder="如：今晨補貨入庫" />
        </div>
      </van-dialog>

      <!-- 新增 / 編輯商品彈窗 -->
      <van-popup
        v-model:show="formVisible"
        position="bottom"
        round
        closeable
        :style="{ maxHeight: '90vh', maxWidth: '680px', margin: '0 auto', left: 0, right: 0 }"
      >
        <div class="form-drawer">
          <h3 style="margin: 0 0 12px">{{ editingId ? '編輯商品' : '新增商品' }}</h3>
          <van-field v-model="prodForm.name" label="商品名稱" placeholder="如：本地有機空心菜" required />
          <van-field v-model="prodForm.subtitle" label="副標題" placeholder="簡短賣點說明" />
          <van-cell title="所屬分類">
            <template #value>
              <select v-model.number="prodForm.categoryId" class="select-box">
                <option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option>
              </select>
            </template>
          </van-cell>
          <ImageUploader
            v-model="prodForm.coverImage"
            label="商品封面圖（本地上傳）"
            hint="支援 JPG / PNG / WebP，自動壓縮"
          />
          <ImageUploader
            v-model="prodForm.galleryImages"
            multiple
            :max-count="5"
            label="詳情頁輪播圖（可選，最多 5 張）"
            hint="留空則自動使用封面圖"
          />
          <van-field v-model="prodForm.description" label="商品介紹" type="textarea" rows="2" />

          <div class="sku-edit-head">
            <strong>規格 SKU 列表（至少 1 項）</strong>
            <van-button size="mini" plain type="primary" @click="addSkuRow">+ 新增規格</van-button>
          </div>
          <div v-for="(sku, idx) in prodForm.skus" :key="idx" class="sku-edit-card">
            <div class="sku-edit-grid">
              <input v-model="sku.specName" placeholder="規格名（如 500g/份）" class="mini-input" />
              <input v-model.number="sku.priceYuan" type="number" step="0.1" placeholder="售價($)" class="mini-input" />
              <input v-model.number="sku.stock" type="number" placeholder="庫存" class="mini-input" />
              <input v-model.number="sku.lowStockThreshold" type="number" placeholder="預警閾值" class="mini-input" />
            </div>
            <van-button
              v-if="prodForm.skus.length > 1"
              size="mini"
              plain
              type="danger"
              style="margin-top: 6px"
              @click="prodForm.skus.splice(idx, 1)"
            >
              移除該規格
            </van-button>
          </div>

          <van-button block round type="primary" :loading="savingProduct" style="margin-top: 14px" @click="submitProduct">
            保存商品
          </van-button>
        </div>
      </van-popup>

      <!-- 分類管理彈窗 -->
      <van-popup
        v-model:show="catPopupVisible"
        position="bottom"
        round
        closeable
        :style="{ maxHeight: '75vh', maxWidth: '520px', margin: '0 auto', left: 0, right: 0 }"
      >
        <div class="form-drawer">
          <h3 style="margin: 0 0 10px">商品分類管理</h3>
          <div style="display: flex; gap: 8px; margin-bottom: 12px">
            <van-field v-model="newCatName" placeholder="輸入新分類名稱" style="border: 1px solid #dbe5dd; border-radius: 8px" />
            <van-button type="primary" size="small" @click="addCategory">新增</van-button>
          </div>
          <div v-for="c in categories" :key="c.id" class="cat-line">
            <span>{{ c.name }}（{{ c.productCount ?? 0 }} 款商品）</span>
            <van-button
              v-if="adminStore.isOwner"
              size="mini"
              plain
              type="danger"
              @click="removeCategory(c.id)"
            >
              刪除
            </van-button>
          </div>
        </div>
      </van-popup>
    </div>
  </AdminLayout>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { showConfirmDialog, showFailToast, showSuccessToast } from 'vant';
import { formatYuan, type AdminProductDto, type CategoryDto, type ProductSkuDto } from '@fresh/shared';
import AdminLayout from '../../components/AdminLayout.vue';
import ImageUploader from '../../components/ImageUploader.vue';
import { adminRequest, useAdminStore } from '../../stores/admin';

const route = useRoute();
const adminStore = useAdminStore();

const loading = ref(true);
const categories = ref<CategoryDto[]>([]);
const products = ref<AdminProductDto[]>([]);
const keyword = ref('');
const categoryFilter = ref('');
const lowStockOnly = ref(route.query.lowStock === '1');

const stockModalVisible = ref(false);
const stockTargetSkuId = ref<number | null>(null);
const stockTargetLabel = ref('');
const stockForm = reactive({ stock: 0, lowStockThreshold: 10, remark: '補貨入庫' });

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
  skus: Array<{ id?: number; specName: string; priceYuan: number; stock: number; lowStockThreshold: number }>;
}>({
  categoryId: 1,
  name: '',
  subtitle: '',
  coverImage: '/images/prod-bokchoy.svg',
  galleryImages: [],
  description: '',
  status: 'ON_SALE',
  skus: [{ specName: '500g / 份', priceYuan: 9.9, stock: 30, lowStockThreshold: 10 }],
});

const catPopupVisible = ref(false);
const newCatName = ref('');

async function loadCategories() {
  const { data } = await adminRequest<CategoryDto[]>('/api/v1/admin/categories');
  categories.value = data;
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
    showFailToast(err instanceof Error ? err.message : '載入商品失敗');
  } finally {
    loading.value = false;
  }
}

function openStockModal(prodName: string, sku: ProductSkuDto) {
  stockTargetSkuId.value = sku.id;
  stockTargetLabel.value = `${prodName} · ${sku.specName}`;
  stockForm.stock = sku.stock;
  stockForm.lowStockThreshold = sku.lowStockThreshold;
  stockForm.remark = '後台庫存調整';
  stockModalVisible.value = true;
}

async function saveStock() {
  if (!stockTargetSkuId.value) return;
  try {
    await adminRequest(`/api/v1/admin/skus/${stockTargetSkuId.value}/stock`, {
      method: 'PATCH',
      body: { ...stockForm },
    });
    showSuccessToast('庫存已更新並記錄流水');
    await loadProducts();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '調整庫存失敗');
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
  prodForm.skus = [{ specName: '500g / 份', priceYuan: 9.9, stock: 30, lowStockThreshold: 10 }];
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
      stock: s.stock,
      lowStockThreshold: s.lowStockThreshold,
    }));
  if (prodForm.skus.length === 0) {
    prodForm.skus = [{ specName: '默認規格', priceYuan: 9.9, stock: 10, lowStockThreshold: 5 }];
  }
  formVisible.value = true;
}

function addSkuRow() {
  prodForm.skus.push({ specName: '', priceYuan: 9.9, stock: 20, lowStockThreshold: 10 });
}

async function submitProduct() {
  if (!prodForm.name.trim()) {
    showFailToast('請填寫商品名稱');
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
        specName: s.specName || '標準份',
        priceCents: Math.round(Number(s.priceYuan || 0) * 100),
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
    await loadProducts();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '保存商品失敗');
  } finally {
    savingProduct.value = false;
  }
}

async function toggleStatus(p: AdminProductDto) {
  const next = p.status === 'ON_SALE' ? 'OFF_SALE' : 'ON_SALE';
  try {
    await adminRequest(`/api/v1/admin/products/${p.id}/status`, { method: 'PATCH', body: { status: next } });
    showSuccessToast(next === 'ON_SALE' ? '已上架' : '已下架');
    await loadProducts();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '操作失敗');
  }
}

async function deleteProduct(id: number) {
  try {
    await showConfirmDialog({ title: '刪除商品', message: '確定要軟刪除該商品嗎？（歷史訂單快照會保留）' });
    await adminRequest(`/api/v1/admin/products/${id}`, { method: 'DELETE' });
    showSuccessToast('商品已刪除');
    await loadProducts();
  } catch (err) {
    if (err instanceof Error) showFailToast(err.message);
  }
}

async function addCategory() {
  if (!newCatName.value.trim()) return;
  try {
    await adminRequest('/api/v1/admin/categories', { method: 'POST', body: { name: newCatName.value.trim() } });
    newCatName.value = '';
    showSuccessToast('分類已新增');
    await loadCategories();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '新增失敗');
  }
}

async function removeCategory(id: number) {
  try {
    await adminRequest(`/api/v1/admin/categories/${id}`, { method: 'DELETE' });
    showSuccessToast('分類已刪除');
    await loadCategories();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '無法刪除');
  }
}

onMounted(async () => {
  await loadCategories();
  await loadProducts();
});
</script>

<style scoped>
.prod-admin {
  display: flex;
  flex-direction: column;
  gap: 12px;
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
  grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  gap: 6px;
}

.mini-input {
  height: 32px;
  border: 1px solid #dbe5dd;
  border-radius: 6px;
  padding: 0 8px;
  font-size: 12px;
  background: #ffffff;
}

.cat-line {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 0;
  border-bottom: 1px solid #f1f5f9;
  font-size: 13px;
}
</style>
