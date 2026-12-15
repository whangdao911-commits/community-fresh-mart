<template>
  <div class="page-body">
    <div class="mine-hero">
      <BrandMark :size="48" />
      <div class="mine-info">
        <div class="mine-name brand-serif">{{ guestStore.profile?.nickname || '金铲铲社区邻居' }}</div>
        <div class="mine-phone">
          <template v-if="guestStore.profile?.phone">已关联手机：{{ guestStore.profile.phone }}</template>
          <template v-else>免注册即可下单，绑定手机号可跨设备同步订单与积分</template>
        </div>
      </div>
      <button type="button" class="mine-bind-btn" @click="recoverVisible = true">
        {{ guestStore.profile?.phone ? '切换手机' : '绑定找回' }}
      </button>
    </div>

    <!-- 积分与优惠券概览 -->
    <div class="section-pad">
      <div class="fresh-card stat-grid">
        <div class="stat-item" @click="router.push('/mine/points')">
          <div class="stat-num">{{ guestStore.profile?.pointsBalance ?? 0 }}</div>
          <div class="stat-label">我的积分</div>
        </div>
        <div class="stat-divider" />
        <div class="stat-item" @click="router.push('/coupons')">
          <div class="stat-num">{{ guestStore.profile?.unusedCouponCount ?? 0 }}</div>
          <div class="stat-label">可用优惠券</div>
        </div>
      </div>
    </div>

    <!-- 我的订单快捷 -->
    <div class="section-pad">
      <div class="fresh-card">
        <van-cell title="我的订单" is-link value="全部订单" @click="router.push('/orders')" />
        <van-grid :column-num="4" :border="false">
          <van-grid-item
            icon="clock-o"
            text="待确认"
            :badge="guestStore.profile?.orderCounts.pendingConfirm || undefined"
            @click="router.push({ path: '/orders', query: { status: 'PENDING_CONFIRM' } })"
          />
          <van-grid-item
            icon="bag-o"
            text="备货中"
            :badge="guestStore.profile?.orderCounts.preparing || undefined"
            @click="router.push({ path: '/orders', query: { status: 'PREPARING' } })"
          />
          <van-grid-item
            icon="logistics"
            text="配送/自提"
            :badge="guestStore.profile?.orderCounts.inFulfillment || undefined"
            @click="router.push({ path: '/orders', query: { status: 'IN_FULFILLMENT' } })"
          />
          <van-grid-item
            icon="after-sale"
            text="售后/取消"
            :badge="guestStore.profile?.orderCounts.refundOrCancelled || undefined"
            @click="router.push({ path: '/orders', query: { status: 'AFTER_SALES' } })"
          />
        </van-grid>
      </div>
    </div>

    <!-- 常用工具入口 -->
    <div class="section-pad">
      <div class="fresh-card">
        <van-cell title="领券中心 & 我的优惠券" icon="coupon-o" is-link @click="router.push('/coupons')" />
        <van-cell title="我的积分明细" icon="gold-coin-o" is-link @click="router.push('/mine/points')" />
        <van-cell title="常用社区收货地址" icon="location-o" is-link @click="router.push('/mine/addresses')" />
        <van-cell
          title="门店联系电话"
          icon="phone-o"
          :value="storePhoneDisplay"
          is-link
          @click="callStorePhone"
        />
        <van-cell
          v-if="whatsappDigits"
          title="WhatsApp 联系"
          icon="chat-o"
          :value="guestStore.storeSettings?.storeWhatsapp || '点击聊天'"
          is-link
          @click="openWhatsappChat"
        />
        <van-cell
          title="卖家管理后台"
          icon="manager-o"
          value="老板 / 店员登录"
          is-link
          @click="router.push('/admin/login')"
        />
      </div>
    </div>

    <!-- 手机号模拟验证找回弹窗 -->
    <van-dialog
      v-model:show="recoverVisible"
      title="免注册手机找回 / 绑定"
      show-cancel-button
      @confirm="handleRecover"
    >
      <div style="padding: 10px 14px">
        <p style="font-size: 12px; color: #64748b; margin: 0 0 10px">
          输入下单用手机号与模拟验证码（演示码：<strong>123456</strong>），即可跨设备同步历史订单、积分与优惠券。
        </p>
        <van-field v-model="phoneInput" label="手机号" type="tel" placeholder="请输入手机号" />
        <van-field v-model="codeInput" label="验证码" placeholder="演示输入 123456">
          <template #button>
            <van-button size="mini" type="primary" plain @click="sendMockCode">发送模拟码</van-button>
          </template>
        </van-field>
      </div>
    </van-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { showFailToast, showSuccessToast } from 'vant';
import { apiRequest } from '../api/client';
import { useGuestStore } from '../stores/guest';
import BrandMark from '../components/BrandMark.vue';

const router = useRouter();
const guestStore = useGuestStore();

const recoverVisible = ref(false);
const phoneInput = ref('');
const codeInput = ref('');

const storePhoneDisplay = computed(
  () => guestStore.storeSettings?.storePhone || '138-0013-8000',
);

const whatsappDigits = computed(() => {
  const raw = guestStore.storeSettings?.storeWhatsapp ?? '';
  return raw.replace(/\D/g, '');
});

function callStorePhone() {
  const raw = storePhoneDisplay.value.trim();
  if (!raw) return;
  window.location.href = `tel:${raw.replace(/\s+/g, '')}`;
}

function openWhatsappChat() {
  if (!whatsappDigits.value) return;
  const storeName = guestStore.storeSettings?.storeName || '金铲铲杂货铺';
  const greeting = encodeURIComponent(`你好，我想咨询${storeName}的商品和配送信息`);
  window.open(`https://wa.me/${whatsappDigits.value}?text=${greeting}`, '_blank', 'noopener,noreferrer');
}

async function sendMockCode() {
  if (!phoneInput.value.trim() || phoneInput.value.trim().length < 6) {
    showFailToast('请先输入手机号');
    return;
  }
  try {
    const { data } = await apiRequest<{ mocked: true; previewCode: string }>('/api/v1/guest/sms-code', {
      method: 'POST',
      body: { phone: phoneInput.value.trim() },
    });
    codeInput.value = data.previewCode;
    showSuccessToast(`模拟验证码已填入：${data.previewCode}`);
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '发送失败');
  }
}

async function handleRecover() {
  try {
    await guestStore.recoverAccount(phoneInput.value.trim(), codeInput.value.trim());
    showSuccessToast('已同步该手机号的订单与积分！');
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '验证失败');
  }
}

onMounted(async () => {
  if (!guestStore.initialized) {
    await guestStore.initGuest();
  } else {
    await guestStore.refreshProfile();
  }
  await guestStore.fetchStoreSettings().catch(() => {});
});
</script>

<style scoped>
.mine-hero {
  background:
    radial-gradient(circle at 90% 10%, rgba(255, 134, 174, 0.36) 0%, rgba(255, 134, 174, 0) 48%),
    radial-gradient(circle at 10% 0%, rgba(255, 176, 198, 0.42) 0%, rgba(255, 176, 198, 0) 52%),
    linear-gradient(160deg, #ffd4e3 0%, #ffe6ef 56%, #fff5f8 100%);
  color: #1f161a;
  padding: 26px 18px 24px;
  display: flex;
  align-items: center;
  gap: 14px;
  border-radius: 0 0 22px 22px;
  border-bottom: 1px solid rgba(255, 77, 125, 0.12);
  box-shadow: 0 8px 22px rgba(255, 77, 125, 0.1);
}

.mine-bind-btn {
  border: none;
  background: linear-gradient(135deg, #ff645a 0%, #ff1a6b 100%);
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  padding: 7px 14px;
  border-radius: 999px;
  cursor: pointer;
  flex-shrink: 0;
  white-space: nowrap;
  box-shadow: 0 4px 12px rgba(255, 26, 107, 0.24);
}

.avatar {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28px;
  flex-shrink: 0;
}

.mine-info {
  flex: 1;
  min-width: 0;
}

.mine-name {
  font-size: 18px;
  font-weight: 800;
  color: #1f161a;
}

.mine-phone {
  font-size: 12px;
  color: #6b4b56;
  margin-top: 4px;
}

.section-pad {
  padding: 10px 12px 0;
}

.stat-grid {
  display: flex;
  align-items: center;
  padding: 14px 0;
}

.stat-item {
  flex: 1;
  text-align: center;
  cursor: pointer;
}

.stat-num {
  font-size: 24px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--text);
  font-variant-numeric: tabular-nums;
}

.stat-label {
  font-size: 12px;
  color: #64748b;
  margin-top: 3px;
}

.stat-divider {
  width: 1px;
  height: 30px;
  background: #e5ece6;
}
</style>
