<template>
  <div class="page-body jcc-landing-bg">
    <!-- 金铲黄个人中心头部 -->
    <div class="profile-head">
      <div class="profile-row">
        <JccArt :id="18" :size="64" />
        <div class="profile-info">
          <h1>{{ guestStore.profile?.nickname || '金铲铲社区邻居' }}</h1>
          <small>
            <template v-if="guestStore.profile?.phone">已绑定手机 · {{ guestStore.profile.phone }}</template>
            <template v-else>免注册下单 · 绑定手机号可跨设备同步</template>
          </small>
        </div>
        <button type="button" class="profile-chip" @click="recoverVisible = true">
          {{ guestStore.profile?.phone ? '切换手机' : '绑定找回' }}
        </button>
      </div>

      <div class="scores-row">
        <button type="button" class="score-cell" @click="router.push('/mine/points')">
          <b class="tabular-num">{{ guestStore.profile?.pointsBalance ?? 0 }}</b>
          <span>我的积分</span>
        </button>
        <button type="button" class="score-cell" @click="router.push('/coupons')">
          <b class="tabular-num">{{ guestStore.profile?.unusedCouponCount ?? 0 }}</b>
          <span>可用优惠券</span>
        </button>
        <button type="button" class="score-cell" @click="router.push('/orders')">
          <b class="tabular-num">{{ totalActiveOrders }}</b>
          <span>进行中订单</span>
        </button>
      </div>
    </div>

    <main class="mine-pad">
      <!-- 我的订单状态卡 -->
      <section class="fresh-card status-card">
        <div class="sec-head">
          <h2>我的订单</h2>
          <button type="button" class="sec-more" @click="router.push('/orders')">
            <span>全部订单</span>
            <van-icon name="arrow" size="13" />
          </button>
        </div>
        <div class="statuses-grid">
          <button
            type="button"
            class="status-btn"
            @click="router.push({ path: '/orders', query: { status: 'PENDING_CONFIRM' } })"
          >
            <span class="st-ico">
              <van-icon name="clock-o" size="24" />
              <i v-if="guestStore.profile?.orderCounts.pendingConfirm" class="st-count">
                {{ guestStore.profile.orderCounts.pendingConfirm }}
              </i>
            </span>
            <span>待确认</span>
          </button>

          <button
            type="button"
            class="status-btn"
            @click="router.push({ path: '/orders', query: { status: 'PREPARING' } })"
          >
            <span class="st-ico">
              <van-icon name="bag-o" size="24" />
              <i v-if="guestStore.profile?.orderCounts.preparing" class="st-count">
                {{ guestStore.profile.orderCounts.preparing }}
              </i>
            </span>
            <span>备货中</span>
          </button>

          <button
            type="button"
            class="status-btn"
            @click="router.push({ path: '/orders', query: { status: 'IN_FULFILLMENT' } })"
          >
            <span class="st-ico">
              <van-icon name="logistics" size="24" />
              <i v-if="guestStore.profile?.orderCounts.inFulfillment" class="st-count">
                {{ guestStore.profile.orderCounts.inFulfillment }}
              </i>
            </span>
            <span>配送/自提</span>
          </button>

          <button
            type="button"
            class="status-btn"
            @click="router.push({ path: '/orders', query: { status: 'AFTER_SALES' } })"
          >
            <span class="st-ico">
              <van-icon name="after-sale" size="24" />
              <i v-if="guestStore.profile?.orderCounts.refundOrCancelled" class="st-count">
                {{ guestStore.profile.orderCounts.refundOrCancelled }}
              </i>
            </span>
            <span>售后/取消</span>
          </button>
        </div>
      </section>

      <!-- 常用工具入口 -->
      <section class="fresh-card opts-card">
        <button type="button" class="opt-item" @click="router.push('/coupons')">
          <van-icon name="coupon-o" size="19" color="#9a5a10" />
          <span class="opt-txt">领券中心 &amp; 我的优惠券</span>
          <van-icon name="arrow" size="14" color="#9d907f" />
        </button>
        <button type="button" class="opt-item" @click="router.push('/mine/points')">
          <van-icon name="gold-coin-o" size="19" color="#9a5a10" />
          <span class="opt-txt">我的积分明细</span>
          <van-icon name="arrow" size="14" color="#9d907f" />
        </button>
        <button type="button" class="opt-item" @click="router.push('/mine/addresses')">
          <van-icon name="location-o" size="19" color="#9a5a10" />
          <span class="opt-txt">常用社区收货地址</span>
          <van-icon name="arrow" size="14" color="#9d907f" />
        </button>
      </section>

      <!-- 门店联系方式（支持后台动态配置） -->
      <section class="fresh-card opts-card">
        <button type="button" class="opt-item" @click="router.push('/mine/air-track')">
          <van-icon name="guide-o" size="19" color="#9a5a10" />
          <span class="opt-txt">空运查询</span>
          <small class="opt-val">按手机号查包裹进度</small>
          <van-icon name="arrow" size="14" color="#9d907f" />
        </button>
        <button type="button" class="opt-item" @click="callStorePhone">
          <van-icon name="phone-o" size="19" color="#9a5a10" />
          <span class="opt-txt">门店联系电话</span>
          <small class="opt-val tabular-num">{{ storePhoneDisplay }}</small>
          <van-icon name="arrow" size="14" color="#9d907f" />
        </button>
        <button v-if="whatsappDigits" type="button" class="opt-item" @click="openWhatsappChat">
          <van-icon name="chat-o" size="19" color="#9a5a10" />
          <span class="opt-txt">WhatsApp 联系</span>
          <small class="opt-val tabular-num">{{ guestStore.storeSettings?.storeWhatsapp || '点击聊天' }}</small>
          <van-icon name="arrow" size="14" color="#9d907f" />
        </button>
      </section>

      <!-- 卖家后台入口 -->
      <section class="fresh-card opts-card">
        <button type="button" class="opt-item" @click="router.push('/admin/login')">
          <van-icon name="shop-o" size="19" color="#9a5a10" />
          <span class="opt-txt">卖家管理后台</span>
          <small class="opt-val">老板 / 店员登录</small>
          <van-icon name="arrow" size="14" color="#9d907f" />
        </button>
      </section>

      <div class="mine-end">{{ guestStore.storeSettings?.storeName || '金铲铲杂货铺' }}</div>
    </main>

    <!-- 手机号模拟验证找回弹窗 -->
    <van-dialog
      v-model:show="recoverVisible"
      title="免注册手机找回 / 绑定"
      show-cancel-button
      confirm-button-color="#b8710b"
      @confirm="handleRecover"
    >
      <div style="padding: 10px 14px">
        <p style="font-size: 12px; color: #796e60; margin: 0 0 10px">
          输入下单用手机号与验证码（演示码：<strong>123456</strong>），即可跨设备同步历史订单、积分与优惠券。
        </p>
        <van-field v-model="phoneInput" label="手机号" type="tel" placeholder="请输入手机号" />
        <van-field v-model="codeInput" label="验证码" placeholder="演示输入 123456">
          <template #button>
            <van-button size="mini" type="primary" plain @click="sendMockCode">发送验证码</van-button>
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
import JccArt from '../components/JccArt.vue';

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

const totalActiveOrders = computed(() => {
  const c = guestStore.profile?.orderCounts;
  if (!c) return 0;
  return (c.pendingConfirm || 0) + (c.preparing || 0) + (c.inFulfillment || 0);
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
    showSuccessToast(`验证码已填入：${data.previewCode}`);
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
.profile-head {
  padding: calc(18px + env(safe-area-inset-top, 0px)) 16px 0;
}

.profile-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.profile-info {
  flex: 1;
  min-width: 0;
}

.profile-info h1 {
  margin: 0 0 3px;
  font-size: 18px;
  font-weight: 800;
  color: var(--ink);
}

.profile-info small {
  display: block;
  font-size: 12px;
  color: var(--muted);
}

.profile-chip {
  border: none;
  background: rgba(255, 255, 255, 0.85);
  color: #884708;
  font-size: 12.5px;
  font-weight: 700;
  padding: 7px 14px;
  border-radius: 99px;
  cursor: pointer;
  flex-shrink: 0;
  white-space: nowrap;
  box-shadow: 0 1px 4px rgba(102, 54, 10, 0.06);
}

.scores-row {
  display: flex;
  align-items: center;
  padding: 18px 0 14px;
}

.score-cell {
  flex: 1;
  border: none;
  background: transparent;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  color: #725122;
  font-size: 12.5px;
  cursor: pointer;
}

.score-cell + .score-cell {
  border-left: 1px solid #e9d6a6;
}

.score-cell b {
  font-size: 21px;
  font-weight: 800;
  color: var(--ink);
}

.mine-pad {
  padding: 0 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.status-card {
  padding: 0 14px 16px;
}

.sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 48px;
}

.sec-head h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 750;
  color: var(--ink);
}

.sec-more {
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 13px;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  cursor: pointer;
}

.statuses-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 4px;
}

.status-btn {
  border: none;
  background: transparent;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  color: var(--ink);
  font-size: 12.5px;
  cursor: pointer;
  padding: 4px 0;
}

.st-ico {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 32px;
  color: #93520b;
}

.st-count {
  position: absolute;
  top: -4px;
  right: -4px;
  min-width: 17px;
  height: 17px;
  line-height: 17px;
  padding: 0 4px;
  border-radius: 99px;
  background: #c54713;
  color: #ffffff;
  font-size: 11px;
  font-style: normal;
  font-weight: 700;
  text-align: center;
}

.opts-card {
  padding: 0 15px;
}

.opt-item {
  width: 100%;
  min-height: 54px;
  border: none;
  background: transparent;
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  font-size: 15px;
  color: var(--ink);
  cursor: pointer;
  padding: 0;
}

.opt-item + .opt-item {
  border-top: 1px solid var(--rule);
}

.opt-txt {
  flex: 1;
  font-weight: 500;
}

.opt-val {
  font-size: 12.5px;
  color: var(--muted);
}

.mine-end {
  text-align: center;
  color: var(--muted);
  font-size: 12px;
  margin: 10px 0 6px;
}
</style>
