<template>
  <div class="cart-page">
    <van-nav-bar title="购物车">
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

    <!-- 满额免运进度提示条 -->
    <div v-if="guestStore.cart.freeDeliveryEnabled && guestStore.cart.items.length > 0" class="free-bar">
      <van-icon name="logistics" color="#884708" />
      <span v-if="guestStore.cart.freeDeliveryRemainingCents > 0">
        选择本地配送，再买 <strong>${{ formatYuan(guestStore.cart.freeDeliveryRemainingCents) }}</strong> 即享满 ${{ formatYuan(guestStore.cart.freeDeliveryThresholdCents) }} 免运费（到店自提 0 运费）
      </span>
      <span v-else>
        已满足本地配送满 ${{ formatYuan(guestStore.cart.freeDeliveryThresholdCents) }} 免运费条件 🎉
      </span>
    </div>

    <div class="cart-list">
      <div v-if="guestStore.cart.items.length === 0" class="cart-empty">
        <JccArt :id="12" :size="104" />
        <h3>购物车还是空的</h3>
        <p>去挑几样喜欢的好物吧</p>
        <button type="button" class="jcc-primary-btn" style="margin-top: 14px" @click="router.push('/')">
          去首页逛逛
        </button>
      </div>

      <div
        v-for="item in guestStore.cart.items"
        :key="item.id"
        class="cart-item fresh-card"
        :class="{ unavailable: !item.isAvailable }"
      >
        <van-checkbox
          :model-value="item.isSelected"
          :disabled="!item.isAvailable"
          checked-color="#ffc23d"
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

    <!-- 底部结算栏（位于 Tabbar 上方） -->
    <div v-if="guestStore.cart.items.length > 0" class="cart-submit-bar">
      <div class="sum-left">
        <div class="sum-label">已选 {{ guestStore.cart.selectedCount }} 件，合计：</div>
        <div class="price-text" style="font-size: 20px">
          <span class="price-yuan">$</span>{{ formatYuan(guestStore.cart.selectedTotalCents) }}
        </div>
      </div>
      <button
        type="button"
        class="jcc-primary-btn"
        :disabled="guestStore.cart.selectedCount <= 0"
        style="padding: 0 22px"
        @click="router.push('/checkout')"
      >
        去结算 ({{ guestStore.cart.selectedCount }})
      </button>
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
import JccArt from '../components/JccArt.vue';

const router = useRouter();
const guestStore = useGuestStore();

async function toggleSelect(itemId: number, isSelected: boolean) {
  try {
    await guestStore.updateCartItem(itemId, { isSelected });
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '操作失败');
  }
}

async function changeQty(itemId: number, quantity: number) {
  try {
    await guestStore.updateCartItem(itemId, { quantity });
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '库存不足');
    await guestStore.fetchCart();
  }
}

async function removeItem(itemId: number) {
  try {
    await guestStore.removeCartItem(itemId);
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '删除失败');
  }
}

async function confirmClear() {
  try {
    await showConfirmDialog({ title: '清空购物车', message: '确定要清空所有购物车商品吗？' });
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
  background: rgba(0, 113, 227, 0.08);
  color: #0066cc;
  font-size: 12px;
  padding: 9px 12px;
  display: flex;
  align-items: center;
  gap: 6px;
  border-bottom: 1px solid rgba(0, 113, 227, 0.14);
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
  bottom: calc(64px + env(safe-area-inset-bottom, 0px));
  left: 0;
  right: 0;
  margin: 0 auto;
  width: 100%;
  max-width: 480px;
  background: #ffffff;
  border-top: 1px solid var(--rule);
  padding: 10px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  z-index: 20;
}

.cart-empty {
  padding: 50px 12px;
  text-align: center;
  color: var(--muted);
}

.cart-empty h3 {
  margin: 12px 0 4px;
  font-size: 16px;
  color: var(--ink);
}

.cart-empty p {
  margin: 0;
  font-size: 13px;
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
