<template>
  <div class="cart-page">
    <van-nav-bar title="購物車">
      <template #right>
        <span
          v-if="guestStore.cart.items.length > 0"
          style="color: #64748b; font-size: 13px; cursor: pointer"
          @click="confirmClear"
        >
          清空
        </span>
      </template>
    </van-nav-bar>

    <!-- 滿額免運進度提示條 -->
    <div v-if="guestStore.cart.freeDeliveryEnabled && guestStore.cart.items.length > 0" class="free-bar">
      <van-icon name="logistics" color="#16a34a" />
      <span v-if="guestStore.cart.freeDeliveryRemainingCents > 0">
        選擇本地配送，再買 <strong>${{ formatYuan(guestStore.cart.freeDeliveryRemainingCents) }}</strong> 即享滿 ${{ formatYuan(guestStore.cart.freeDeliveryThresholdCents) }} 免運費（到店自提 0 運費）
      </span>
      <span v-else>
        太棒了！已滿足本地配送滿 ${{ formatYuan(guestStore.cart.freeDeliveryThresholdCents) }} 免運費條件 🎉
      </span>
    </div>

    <div class="cart-list">
      <van-empty
        v-if="guestStore.cart.items.length === 0"
        description="購物車還是空的，去挑選今日新鮮蔬果吧"
      >
        <van-button round type="primary" @click="router.push('/')">去首頁逛逛</van-button>
      </van-empty>

      <div
        v-for="item in guestStore.cart.items"
        :key="item.id"
        class="cart-item fresh-card"
        :class="{ unavailable: !item.isAvailable }"
      >
        <van-checkbox
          :model-value="item.isSelected"
          :disabled="!item.isAvailable"
          checked-color="#16a34a"
          @update:model-value="(val) => toggleSelect(item.id, val)"
        />
        <img
          :src="item.coverImage"
          :alt="item.productName"
          class="cart-thumb"
          @click="router.push(`/products/${item.productId}`)"
        />
        <div class="cart-info">
          <div class="cart-title" @click="router.push(`/products/${item.productId}`)">
            {{ item.productName }}
          </div>
          <div class="cart-spec">
            <span>{{ item.specName }}</span>
            <van-tag v-if="item.unavailableReason" type="danger" plain>{{ item.unavailableReason }}</van-tag>
          </div>
          <div class="cart-bottom">
            <span class="price-text"><span class="price-yuan">$</span>{{ formatYuan(item.priceCents) }}</span>
            <div class="qty-ops">
              <van-stepper
                :model-value="item.quantity"
                min="1"
                :max="Math.max(1, item.availableStock)"
                button-size="24px"
                input-width="32px"
                :disabled="!item.isAvailable && item.availableStock <= 0"
                @change="(val) => changeQty(item.id, Number(val))"
              />
              <van-icon
                name="delete-o"
                color="#94a3b8"
                size="18"
                style="cursor: pointer; padding: 4px"
                @click="removeItem(item.id)"
              />
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 底部結算欄（位於 Tabbar 上方） -->
    <div v-if="guestStore.cart.items.length > 0" class="cart-submit-bar">
      <div class="sum-left">
        <div class="sum-label">已選 {{ guestStore.cart.selectedCount }} 件，合計：</div>
        <div class="price-text" style="font-size: 20px">
          <span class="price-yuan">$</span>{{ formatYuan(guestStore.cart.selectedTotalCents) }}
        </div>
      </div>
      <van-button
        round
        type="primary"
        :disabled="guestStore.cart.selectedCount <= 0"
        style="padding: 0 24px"
        @click="router.push('/checkout')"
      >
        去結算 ({{ guestStore.cart.selectedCount }})
      </van-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { showConfirmDialog, showFailToast } from 'vant';
import { formatYuan } from '@fresh/shared';
import { apiRequest } from '../api/client';
import { useGuestStore } from '../stores/guest';

const router = useRouter();
const guestStore = useGuestStore();

async function toggleSelect(itemId: number, isSelected: boolean) {
  try {
    await guestStore.updateCartItem(itemId, { isSelected });
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '操作失敗');
  }
}

async function changeQty(itemId: number, quantity: number) {
  try {
    await guestStore.updateCartItem(itemId, { quantity });
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '庫存不足');
    await guestStore.fetchCart();
  }
}

async function removeItem(itemId: number) {
  try {
    await guestStore.removeCartItem(itemId);
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '刪除失敗');
  }
}

async function confirmClear() {
  try {
    await showConfirmDialog({ title: '清空購物車', message: '確定要清空所有購物車商品嗎？' });
    await apiRequest('/api/v1/cart/clear', { method: 'DELETE' });
    await guestStore.fetchCart();
  } catch {
    // cancelled
  }
}

onMounted(() => {
  guestStore.fetchCart().catch(() => {});
});
</script>

<style scoped>
.cart-page {
  padding-bottom: 124px;
}

.free-bar {
  background: #ecfdf5;
  color: #166534;
  font-size: 12px;
  padding: 9px 12px;
  display: flex;
  align-items: center;
  gap: 6px;
  border-bottom: 1px solid #d1fae5;
}

.cart-list {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.cart-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px;
}

.cart-item.unavailable {
  opacity: 0.72;
}

.cart-thumb {
  width: 76px;
  height: 76px;
  border-radius: 10px;
  object-fit: cover;
  cursor: pointer;
}

.cart-info {
  flex: 1;
  min-width: 0;
}

.cart-title {
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}

.cart-spec {
  margin-top: 4px;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #64748b;
}

.cart-bottom {
  margin-top: 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.qty-ops {
  display: flex;
  align-items: center;
  gap: 6px;
}

.cart-submit-bar {
  position: fixed;
  bottom: 50px;
  left: 50%;
  transform: translateX(-50%);
  width: 100%;
  max-width: 480px;
  background: #ffffff;
  border-top: 1px solid #e5ece6;
  padding: 10px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  z-index: 20;
}

.sum-left {
  display: flex;
  flex-direction: column;
}

.sum-label {
  font-size: 11px;
  color: #64748b;
}
</style>
