<template>
  <div class="checkout-page">
    <van-nav-bar title="确认下单" left-arrow fixed placeholder @click-left="router.back()" />

    <van-loading v-if="loading" vertical style="padding: 60px 0">正在计算运费与优惠...</van-loading>

    <template v-else-if="preview">
      <!-- 非营业时间「次日处理」提示 -->
      <div v-if="preview.isNextDay" class="next-day-banner">
        <van-icon name="clock-o" size="16" />
        <span>
          当前非营业时间（{{ preview.openTime }}–{{ preview.closeTime }}），本单将自动标记为<strong>「次日处理」</strong>（预计 {{ preview.scheduledDate }} 优先处理）
        </span>
      </div>

      <!-- 配送方式切换 -->
      <div class="section-pad">
        <div class="fresh-card fulfill-card">
          <div class="fulfill-tabs">
            <button
              type="button"
              class="fulfill-tab"
              :class="{ active: fulfillmentType === 'DELIVERY' }"
              @click="switchFulfillment('DELIVERY')"
            >
              <van-icon name="logistics" /> 本地配送
            </button>
            <button
              type="button"
              class="fulfill-tab"
              :class="{ active: fulfillmentType === 'PICKUP' }"
              @click="switchFulfillment('PICKUP')"
            >
              <van-icon name="shop-o" /> 到店自提（0运费）
            </button>
          </div>

          <!-- 本地配送信息 -->
          <div v-if="fulfillmentType === 'DELIVERY'" class="fulfill-body">
            <div v-if="savedAddresses.length > 0" class="saved-addr-row">
              <span class="mini-label">常用地址快速填入：</span>
              <div class="addr-chips">
                <van-tag
                  v-for="addr in savedAddresses"
                  :key="addr.id"
                  plain
                  type="primary"
                  style="cursor: pointer; padding: 3px 8px"
                  @click="applyAddress(addr)"
                >
                  {{ addr.communityName }} {{ addr.detailAddress }}
                </van-tag>
              </div>
            </div>
            <van-field v-model="contactName" label="收货人" placeholder="请输入您的姓名" required />
            <van-field v-model="contactPhone" label="手机号" type="tel" placeholder="请输入联系手机号" required />
            <van-field
              v-model="deliveryAddress"
              label="收货地址"
              placeholder="如：阳光花园 3 栋 2 单元 502"
              required
            />
          </div>

          <!-- 到店自提信息 -->
          <div v-else class="fulfill-body">
            <div class="pickup-store-box">
              <div class="pickup-title"><van-icon name="location-o" color="#0071e3" /> 自提门店地址</div>
              <div class="pickup-addr">{{ preview.storeAddress }}</div>
              <div class="pickup-sub">
                营业时间 {{ preview.openTime }}–{{ preview.closeTime }} · 门店电话 {{ preview.storePhone }}
              </div>
              <div class="pickup-tip">下单成功后将自动生成 6 位自提码，凭码到店取货！</div>
            </div>
            <van-field v-model="contactName" label="取货人" placeholder="请输入取货人姓名" required />
            <van-field v-model="contactPhone" label="手机号" type="tel" placeholder="用于接收自提码与找回订单" required />
          </div>
        </div>
      </div>

      <!-- 商品清单 -->
      <div class="section-pad">
        <div class="fresh-card card-pad">
          <div class="card-title">商品明细（共 {{ totalQty }} 件）</div>
          <div v-for="item in preview.items" :key="item.skuId" class="line-item">
            <img :src="item.coverImage" :alt="item.productName" class="line-thumb" />
            <div class="line-info">
              <div class="line-name">{{ item.productName }}</div>
              <div class="line-spec">{{ item.specName }} × {{ item.quantity }}</div>
            </div>
            <div class="price-text">${{ formatYuan(item.subtotalCents) }}</div>
          </div>
        </div>
      </div>

      <!-- 优惠券与下单备注 -->
      <div class="section-pad">
        <div class="fresh-card">
          <van-cell
            title="优惠券"
            is-link
            :value="couponCellValue"
            @click="couponPopupVisible = true"
          />
          <van-field
            v-model="buyerRemark"
            label="下单备注"
            type="textarea"
            rows="2"
            maxlength="200"
            show-word-limit
            placeholder="例如：挑嫩一点的青菜、配送放门口即可..."
          />
        </div>
      </div>

      <!-- 费用明细 -->
      <div class="section-pad">
        <div class="fresh-card card-pad fee-box">
          <div class="fee-row">
            <span>商品总额</span>
            <span>${{ formatYuan(preview.itemsTotalCents) }}</span>
          </div>
          <div class="fee-row">
            <span>
              {{ fulfillmentType === 'PICKUP' ? '到店自提运费' : '本地配送费' }}
              <small v-if="fulfillmentType === 'DELIVERY' && preview.deliveryFeeCents === 0 && preview.freeDeliveryEnabled" style="color: #0071e3">
                （已满额免运）
              </small>
            </span>
            <span>${{ formatYuan(preview.deliveryFeeCents) }}</span>
          </div>
          <div v-if="preview.discountCents > 0" class="fee-row">
            <span>优惠券抵扣</span>
            <span style="color: #dc2626">-${{ formatYuan(preview.discountCents) }}</span>
          </div>
          <div class="fee-row">
            <span>本单预计赠送积分</span>
            <span style="color: #0071e3">+{{ preview.estimatedEarnedPoints }} 积分</span>
          </div>
          <div class="fee-total">
            <span>应付金额</span>
            <span class="price-text" style="font-size: 20px">
              <span class="price-yuan">$</span>{{ formatYuan(preview.payableCents) }}
            </span>
          </div>
        </div>
      </div>

      <!-- 底部提交栏 -->
      <div class="checkout-bar">
        <div>
          <div style="font-size: 11px; color: #64748b">实付金额</div>
          <div class="price-text" style="font-size: 22px">
            <span class="price-yuan">$</span>{{ formatYuan(preview.payableCents) }}
          </div>
        </div>
        <van-button
          round
          type="primary"
          size="normal"
          :loading="submitting"
          style="padding: 0 24px"
          @click="openMockPayDialog"
        >
          提交订单并支付
        </van-button>
      </div>

      <!-- 选择优惠券弹窗 -->
      <van-popup
        v-model:show="couponPopupVisible"
        position="bottom"
        round
        closeable
        :style="{ maxWidth: '480px', margin: '0 auto', left: 0, right: 0, maxHeight: '70vh' }"
      >
        <div class="coupon-popup">
          <div class="popup-title">选择优惠券</div>
          <van-empty
            v-if="preview.availableCoupons.length === 0"
            description="暂无已领取的可用优惠券"
          >
            <van-button size="small" round type="primary" @click="router.push('/coupons')">
              去领券中心
            </van-button>
          </van-empty>
          <div v-else class="coupon-list">
            <div
              class="coupon-opt"
              :class="{ active: selectedCustomerCouponId === null }"
              @click="pickCoupon(null)"
            >
              <span>不使用优惠券</span>
              <van-icon v-if="selectedCustomerCouponId === null" name="success" color="#0071e3" />
            </div>
            <div
              v-for="c in preview.availableCoupons"
              :key="c.customerCouponId"
              class="coupon-opt"
              :class="{
                active: selectedCustomerCouponId === c.customerCouponId,
                disabled: !c.usable,
              }"
              @click="c.usable && pickCoupon(c.customerCouponId)"
            >
              <div>
                <div class="coupon-opt-name">{{ c.couponName }}</div>
                <div class="coupon-opt-sub">
                  <template v-if="c.usable">本单立省 ${{ formatYuan(c.discountCents) }}</template>
                  <template v-else>{{ c.unusableReason }}</template>
                </div>
              </div>
              <van-icon
                v-if="selectedCustomerCouponId === c.customerCouponId"
                name="success"
                color="#0071e3"
              />
            </div>
          </div>
        </div>
      </van-popup>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { showConfirmDialog, showFailToast, showSuccessToast } from 'vant';
import {
  formatYuan,
  type CheckoutPreviewResponse,
  type CustomerAddressDto,
  type FulfillmentType,
  type OrderDetailDto,
} from '@fresh/shared';
import { apiRequest } from '../api/client';
import { useGuestStore } from '../stores/guest';

const route = useRoute();
const router = useRouter();
const guestStore = useGuestStore();

const loading = ref(true);
const submitting = ref(false);
const fulfillmentType = ref<FulfillmentType>('DELIVERY');
const selectedCustomerCouponId = ref<number | null>(null);
const preview = ref<CheckoutPreviewResponse | null>(null);
const savedAddresses = ref<CustomerAddressDto[]>([]);
const couponPopupVisible = ref(false);

const contactName = ref('');
const contactPhone = ref('');
const deliveryAddress = ref('');
const buyerRemark = ref('');

const buyNowItems = computed(() => {
  if (route.query.mode === 'buyNow' && route.query.skuId) {
    return [
      {
        skuId: Number(route.query.skuId),
        quantity: Math.max(1, Number(route.query.qty || 1)),
      },
    ];
  }
  return undefined;
});

const totalQty = computed(() =>
  (preview.value?.items ?? []).reduce((sum, i) => sum + i.quantity, 0),
);

const couponCellValue = computed(() => {
  if (!preview.value) return '';
  if (preview.value.discountCents > 0) {
    return `-$${formatYuan(preview.value.discountCents)}`;
  }
  const usableCount = preview.value.availableCoupons.filter((c) => c.usable).length;
  return usableCount > 0 ? `${usableCount} 张可用` : '无可用优惠券';
});

async function loadPreview() {
  loading.value = true;
  try {
    const { data } = await apiRequest<CheckoutPreviewResponse>('/api/v1/checkout/preview', {
      method: 'POST',
      body: {
        fulfillmentType: fulfillmentType.value,
        items: buyNowItems.value,
        customerCouponId: selectedCustomerCouponId.value,
      },
    });
    preview.value = data;
    selectedCustomerCouponId.value = data.selectedCustomerCouponId;
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '结算试算失败');
    if (!preview.value) {
      router.replace('/cart');
    }
  } finally {
    loading.value = false;
  }
}

async function switchFulfillment(type: FulfillmentType) {
  if (fulfillmentType.value === type) return;
  fulfillmentType.value = type;
  await loadPreview();
}

async function pickCoupon(id: number | null) {
  selectedCustomerCouponId.value = id;
  couponPopupVisible.value = false;
  await loadPreview();
}

function applyAddress(addr: CustomerAddressDto) {
  contactName.value = addr.contactName;
  contactPhone.value = addr.contactPhone;
  deliveryAddress.value = `${addr.communityName} ${addr.detailAddress}`;
}

async function openMockPayDialog() {
  if (!contactName.value.trim()) {
    showFailToast('请填写联系人姓名');
    return;
  }
  if (!contactPhone.value.trim() || contactPhone.value.trim().length < 6) {
    showFailToast('请填写正确的联系手机号');
    return;
  }
  if (fulfillmentType.value === 'DELIVERY' && !deliveryAddress.value.trim()) {
    showFailToast('请填写社区详细收货地址');
    return;
  }
  if (!preview.value) return;

  try {
    await showConfirmDialog({
      title: '模拟支付确认',
      message:
        `本系统使用模拟支付（预留真实支付对接位）。\n` +
        `履约方式：${fulfillmentType.value === 'PICKUP' ? '到店自提' : '本地配送'}\n` +
        `实付金额：$${formatYuan(preview.value.payableCents)}` +
        (preview.value.isNextDay ? '\n（非营业时间，订单将标记为「次日处理」）' : ''),
      confirmButtonText: '确认模拟支付',
      cancelButtonText: '再检查一下',
    });
  } catch {
    return;
  }

  submitting.value = true;
  try {
    const { data } = await apiRequest<OrderDetailDto>('/api/v1/orders', {
      method: 'POST',
      body: {
        fulfillmentType: fulfillmentType.value,
        items: buyNowItems.value,
        customerCouponId: selectedCustomerCouponId.value,
        contactName: contactName.value.trim(),
        contactPhone: contactPhone.value.trim(),
        deliveryAddress: fulfillmentType.value === 'DELIVERY' ? deliveryAddress.value.trim() : undefined,
        buyerRemark: buyerRemark.value.trim() || undefined,
      },
    });
    await Promise.all([guestStore.fetchCart(), guestStore.refreshProfile()]);
    showSuccessToast('下单并模拟支付成功！');
    router.replace(`/orders/${data.id}`);
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '下单失败');
  } finally {
    submitting.value = false;
  }
}

onMounted(async () => {
  if (!guestStore.initialized) {
    await guestStore.initGuest();
  }
  if (guestStore.profile?.nickname) contactName.value = guestStore.profile.nickname;
  if (guestStore.profile?.phone) contactPhone.value = guestStore.profile.phone;

  try {
    const { data: addrs } = await apiRequest<CustomerAddressDto[]>('/api/v1/guest/addresses');
    savedAddresses.value = addrs;
    const def = addrs.find((a) => a.isDefault) ?? addrs[0];
    if (def) {
      applyAddress(def);
    }
  } catch {
    // ignore
  }

  await loadPreview();
});
</script>

<style scoped>
.checkout-page {
  padding-bottom: 84px;
}

.next-day-banner {
  background: #fffbeb;
  color: #92400e;
  border-bottom: 1px solid #fde68a;
  padding: 10px 14px;
  font-size: 12px;
  display: flex;
  gap: 8px;
  align-items: flex-start;
  line-height: 1.5;
}

.section-pad {
  padding: 10px 12px 0;
}

.fulfill-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  background: #f1f5f2;
  padding: 4px;
  gap: 4px;
}

.fulfill-tab {
  border: none;
  background: transparent;
  padding: 10px 8px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 700;
  color: #64748b;
  cursor: pointer;
}

.fulfill-tab.active {
  background: #ffffff;
  color: #0071e3;
  box-shadow: 0 2px 6px rgba(22, 101, 52, 0.1);
}

.fulfill-body {
  padding: 6px 0;
}

.saved-addr-row {
  padding: 8px 14px 4px;
}

.mini-label {
  font-size: 11px;
  color: #64748b;
}

.addr-chips {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.pickup-store-box {
  margin: 8px 14px;
  padding: 12px;
  border-radius: 10px;
  background: rgba(0, 113, 227, 0.07);
  border: 1px solid rgba(0, 113, 227, 0.18);
}

.pickup-title {
  font-size: 12px;
  font-weight: 700;
  color: #0066cc;
}

.pickup-addr {
  font-size: 14px;
  font-weight: 700;
  margin-top: 4px;
}

.pickup-sub {
  font-size: 11px;
  color: #475569;
  margin-top: 4px;
}

.pickup-tip {
  font-size: 11px;
  color: #0071e3;
  margin-top: 6px;
  font-weight: 600;
}

.card-pad {
  padding: 14px;
}

.card-title {
  font-size: 14px;
  font-weight: 700;
  margin-bottom: 10px;
}

.line-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 0;
}

.line-thumb {
  width: 52px;
  height: 52px;
  border-radius: 8px;
  object-fit: cover;
}

.line-info {
  flex: 1;
  min-width: 0;
}

.line-name {
  font-size: 13px;
  font-weight: 700;
}

.line-spec {
  font-size: 11px;
  color: #64748b;
  margin-top: 3px;
}

.fee-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 13px;
}

.fee-row {
  display: flex;
  justify-content: space-between;
  color: #475569;
}

.fee-total {
  margin-top: 6px;
  padding-top: 10px;
  border-top: 1px dashed #e2e8f0;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-weight: 700;
}

.checkout-bar {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  margin: 0 auto;
  width: 100%;
  max-width: 480px;
  background: #ffffff;
  border-top: 1px solid #e5ece6;
  padding: 10px 14px calc(10px + env(safe-area-inset-bottom, 0px));
  display: flex;
  align-items: center;
  justify-content: space-between;
  z-index: 20;
}

.coupon-popup {
  padding: 16px;
}

.popup-title {
  font-size: 16px;
  font-weight: 700;
  margin-bottom: 12px;
}

.coupon-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.coupon-opt {
  padding: 12px;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
}

.coupon-opt.active {
  border-color: #0071e3;
  background: rgba(0, 113, 227, 0.07);
}

.coupon-opt.disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.coupon-opt-name {
  font-size: 14px;
  font-weight: 700;
}

.coupon-opt-sub {
  font-size: 12px;
  color: #64748b;
  margin-top: 2px;
}
</style>
