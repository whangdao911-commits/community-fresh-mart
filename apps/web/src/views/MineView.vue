<template>
  <div class="page-body">
    <div class="mine-hero">
      <BrandMark :size="48" />
      <div class="mine-info">
        <div class="mine-name brand-serif">{{ guestStore.profile?.nickname || '金铲铲社區鄰居' }}</div>
        <div class="mine-phone">
          <template v-if="guestStore.profile?.phone">已關聯手機：{{ guestStore.profile.phone }}</template>
          <template v-else>免註冊即可下單，綁定手機號可跨設備同步訂單與積分</template>
        </div>
      </div>
      <van-button size="mini" round plain color="#f3cf78" @click="recoverVisible = true">
        {{ guestStore.profile?.phone ? '切換手機' : '綁定找回' }}
      </van-button>
    </div>

    <!-- 積分與優惠券概覽 -->
    <div class="section-pad">
      <div class="fresh-card stat-grid">
        <div class="stat-item" @click="router.push('/mine/points')">
          <div class="stat-num">{{ guestStore.profile?.pointsBalance ?? 0 }}</div>
          <div class="stat-label">我的積分</div>
        </div>
        <div class="stat-divider" />
        <div class="stat-item" @click="router.push('/coupons')">
          <div class="stat-num">{{ guestStore.profile?.unusedCouponCount ?? 0 }}</div>
          <div class="stat-label">可用優惠券</div>
        </div>
      </div>
    </div>

    <!-- 我的訂單快捷 -->
    <div class="section-pad">
      <div class="fresh-card">
        <van-cell title="我的訂單" is-link value="全部訂單" @click="router.push('/orders')" />
        <van-grid :column-num="4" :border="false">
          <van-grid-item
            icon="clock-o"
            text="待確認"
            :badge="guestStore.profile?.orderCounts.pendingConfirm || undefined"
            @click="router.push({ path: '/orders', query: { status: 'PENDING_CONFIRM' } })"
          />
          <van-grid-item
            icon="bag-o"
            text="備貨中"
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
            text="售後/取消"
            :badge="guestStore.profile?.orderCounts.refundOrCancelled || undefined"
            @click="router.push({ path: '/orders', query: { status: 'AFTER_SALES' } })"
          />
        </van-grid>
      </div>
    </div>

    <!-- 常用工具入口 -->
    <div class="section-pad">
      <div class="fresh-card">
        <van-cell title="領券中心 & 我的優惠券" icon="coupon-o" is-link @click="router.push('/coupons')" />
        <van-cell title="我的積分明細" icon="gold-coin-o" is-link @click="router.push('/mine/points')" />
        <van-cell title="常用社區收貨地址" icon="location-o" is-link @click="router.push('/mine/addresses')" />
        <van-cell
          title="門店聯繫電話"
          icon="phone-o"
          :value="guestStore.storeSettings?.storePhone || '138-0013-8000'"
        />
        <van-cell
          title="賣家管理後台"
          icon="manager-o"
          value="老闆 / 店員登入"
          is-link
          @click="router.push('/admin/login')"
        />
      </div>
    </div>

    <!-- 手機號模擬驗證找回彈窗 -->
    <van-dialog
      v-model:show="recoverVisible"
      title="免注冊手機找回 / 綁定"
      show-cancel-button
      @confirm="handleRecover"
    >
      <div style="padding: 10px 14px">
        <p style="font-size: 12px; color: #64748b; margin: 0 0 10px">
          輸入下單用手機號與模擬驗證碼（演示碼：<strong>123456</strong>），即可跨設備同步歷史訂單、積分與優惠券。
        </p>
        <van-field v-model="phoneInput" label="手機號" type="tel" placeholder="請輸入手機號" />
        <van-field v-model="codeInput" label="驗證碼" placeholder="演示輸入 123456">
          <template #button>
            <van-button size="mini" type="primary" plain @click="sendMockCode">發送模擬碼</van-button>
          </template>
        </van-field>
      </div>
    </van-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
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

async function sendMockCode() {
  if (!phoneInput.value.trim() || phoneInput.value.trim().length < 6) {
    showFailToast('請先輸入手機號');
    return;
  }
  try {
    const { data } = await apiRequest<{ mocked: true; previewCode: string }>('/api/v1/guest/sms-code', {
      method: 'POST',
      body: { phone: phoneInput.value.trim() },
    });
    codeInput.value = data.previewCode;
    showSuccessToast(`模擬驗證碼已填入：${data.previewCode}`);
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '發送失敗');
  }
}

async function handleRecover() {
  try {
    await guestStore.recoverAccount(phoneInput.value.trim(), codeInput.value.trim());
    showSuccessToast('已同步該手機號的訂單與積分！');
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '驗證失敗');
  }
}

onMounted(async () => {
  if (!guestStore.initialized) {
    await guestStore.initGuest();
  } else {
    await guestStore.refreshProfile();
  }
  if (!guestStore.storeSettings) {
    await guestStore.fetchStoreSettings().catch(() => {});
  }
});
</script>

<style scoped>
.mine-hero {
  background: var(--jcc-green);
  color: #ffffff;
  padding: 22px 16px 24px;
  display: flex;
  align-items: center;
  gap: 12px;
  border-bottom: 3px solid var(--jcc-gold);
}

.avatar {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.24);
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
  font-size: 17px;
  font-weight: 800;
}

.mine-phone {
  font-size: 12px;
  opacity: 0.9;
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
  font-size: 22px;
  font-weight: 800;
  color: #15803d;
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
