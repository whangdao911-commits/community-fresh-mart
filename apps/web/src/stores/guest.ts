import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type { CartSummaryDto, GuestProfileDto, StoreSettingsDto } from '@fresh/shared';
import { apiRequest, getStoredGuestToken, setStoredGuestToken } from '../api/client';

export const useGuestStore = defineStore('guest', () => {
  const profile = ref<GuestProfileDto | null>(null);
  const storeSettings = ref<StoreSettingsDto | null>(null);
  const cart = ref<CartSummaryDto>({
    items: [],
    selectedCount: 0,
    selectedTotalCents: 0,
    baseDeliveryFeeCents: 500,
    freeDeliveryEnabled: true,
    freeDeliveryThresholdCents: 3900,
    freeDeliveryRemainingCents: 3900,
  });
  const initialized = ref(false);

  const totalCartQuantity = computed(() =>
    cart.value.items.reduce((sum, item) => sum + item.quantity, 0),
  );

  async function initGuest() {
    const existing = getStoredGuestToken();
    if (existing) {
      // 已有访客凭证时并行拉取资料与购物车，消除串行等待瀑布
      const [initRes] = await Promise.all([
        apiRequest<GuestProfileDto>('/api/v1/guest/init', {
          method: 'POST',
          body: { guestToken: existing },
        }),
        fetchCart().catch(() => null),
      ]);
      setStoredGuestToken(initRes.data.guestToken);
      profile.value = initRes.data;
      initialized.value = true;
      return;
    }
    const { data } = await apiRequest<GuestProfileDto>('/api/v1/guest/init', {
      method: 'POST',
      body: {},
    });
    setStoredGuestToken(data.guestToken);
    profile.value = data;
    initialized.value = true;
    await fetchCart();
  }

  async function refreshProfile() {
    const { data } = await apiRequest<GuestProfileDto>('/api/v1/guest/profile');
    profile.value = data;
  }

  async function fetchStoreSettings() {
    const { data } = await apiRequest<StoreSettingsDto>('/api/v1/store/settings');
    storeSettings.value = data;
    return data;
  }

  async function fetchCart() {
    const { data } = await apiRequest<CartSummaryDto>('/api/v1/cart');
    cart.value = data;
    return data;
  }

  async function addToCart(skuId: number, quantity = 1) {
    const { data } = await apiRequest<CartSummaryDto>('/api/v1/cart/items', {
      method: 'POST',
      body: { skuId, quantity },
    });
    cart.value = data;
    return data;
  }

  async function updateCartItem(itemId: number, payload: { quantity?: number; isSelected?: boolean }) {
    const { data } = await apiRequest<CartSummaryDto>(`/api/v1/cart/items/${itemId}`, {
      method: 'PATCH',
      body: payload,
    });
    cart.value = data;
    return data;
  }

  async function removeCartItem(itemId: number) {
    const { data } = await apiRequest<CartSummaryDto>(`/api/v1/cart/items/${itemId}`, {
      method: 'DELETE',
    });
    cart.value = data;
    return data;
  }

  async function recoverAccount(phone: string, code: string) {
    const { data } = await apiRequest<GuestProfileDto>('/api/v1/guest/recover', {
      method: 'POST',
      body: { phone, code },
    });
    setStoredGuestToken(data.guestToken);
    profile.value = data;
    await fetchCart();
    return data;
  }

  return {
    profile,
    storeSettings,
    cart,
    initialized,
    totalCartQuantity,
    initGuest,
    refreshProfile,
    fetchStoreSettings,
    fetchCart,
    addToCart,
    updateCartItem,
    removeCartItem,
    recoverAccount,
  };
});
