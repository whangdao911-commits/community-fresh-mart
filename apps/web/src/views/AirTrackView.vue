<template>
  <div class="air-track-page">
    <van-nav-bar title="空运查询" left-arrow fixed placeholder @click-left="router.back()" />

    <main class="track-pad">
      <!-- 金铲黄空运横幅卡片 -->
      <section class="gold-air-card">
        <div class="ga-text">
          <h1>空运包裹查询</h1>
          <p>输入预留手机号，实时查询入仓时间、重量、运费与到货进度</p>
        </div>
        <JccArt :id="10" :size="80" />
      </section>

      <!-- 手机号查询栏 -->
      <form class="track-form" @submit.prevent="doSearch">
        <van-icon name="phone-o" size="18" color="#884708" />
        <input
          v-model="phoneInput"
          type="tel"
          maxlength="30"
          placeholder="请输入下单/寄件手机号"
          class="track-input"
        />
        <button type="submit" class="track-btn" :disabled="loading">
          {{ loading ? '查询中' : '查询' }}
        </button>
      </form>

      <!-- 查询结果 -->
      <van-loading v-if="loading" vertical style="padding: 40px 0">正在查询空运订单...</van-loading>

      <div v-else-if="searched && results.length === 0" class="track-empty">
        <JccArt :id="10" :size="96" />
        <h3>暂未查到该手机号的空运记录</h3>
        <p>请确认手机号是否正确，或联系门店客服核实入仓信息</p>
      </div>

      <div v-else-if="results.length > 0" class="result-list">
        <div class="res-head">共查到 {{ results.length }} 笔空运记录</div>
        <article v-for="item in results" :key="item.id" class="fresh-card ship-card">
          <div class="ship-top">
            <div>
              <div class="ship-lbl">空运订单号</div>
              <strong class="ship-no tabular-num">{{ item.trackingNo }}</strong>
            </div>
            <span class="ship-status" :class="item.status.toLowerCase()">
              {{ AIR_SHIPMENT_STATUS_LABEL[item.status] }}
            </span>
          </div>

          <div class="ship-rows tabular-num">
            <div class="s-row">
              <span>手机号</span>
              <b>{{ item.phone }}</b>
            </div>
            <div class="s-row">
              <span>入仓时间</span>
              <b>{{ item.warehouseInAt }}</b>
            </div>
            <div class="s-row">
              <span>包裹重量</span>
              <b>{{ formatWeight(item.weightKg) }}</b>
            </div>
            <div class="s-row">
              <span>空运运费</span>
              <strong class="price-text" style="font-size: 17px">${{ formatYuan(item.freightCents) }}</strong>
            </div>
            <div class="s-row">
              <span>到货时间</span>
              <b :class="{ pending: !item.arrivalAt }">{{ item.arrivalAt || '运输中 / 待到货' }}</b>
            </div>
          </div>

          <div v-if="item.remark" class="ship-remark">
            备注说明：{{ item.remark }}
          </div>
        </article>
      </div>

      <!-- 底部客服联系入口 -->
      <section class="fresh-card contact-card">
        <button type="button" class="c-row" @click="callStorePhone">
          <van-icon name="phone-o" size="18" color="#9a5a10" />
          <span class="c-txt">咨询门店电话</span>
          <small class="c-val tabular-num">{{ storePhoneDisplay }}</small>
          <van-icon name="arrow" size="14" color="#9d907f" />
        </button>
        <button v-if="whatsappDigits" type="button" class="c-row" @click="openWhatsapp">
          <van-icon name="chat-o" size="18" color="#9a5a10" />
          <span class="c-txt">WhatsApp 空运客服</span>
          <small class="c-val tabular-num">{{ guestStore.storeSettings?.storeWhatsapp || '联系客服' }}</small>
          <van-icon name="arrow" size="14" color="#9d907f" />
        </button>
      </section>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { showFailToast } from 'vant';
import {
  AIR_SHIPMENT_STATUS_LABEL,
  formatYuan,
  type AirShipmentDto,
} from '@fresh/shared';
import { apiRequest } from '../api/client';
import { useGuestStore } from '../stores/guest';
import JccArt from '../components/JccArt.vue';

const LAST_PHONE_KEY = 'jcc_air_track_phone_v1';
const router = useRouter();
const guestStore = useGuestStore();

const phoneInput = ref('');
const loading = ref(false);
const searched = ref(false);
const results = ref<AirShipmentDto[]>([]);

const storePhoneDisplay = computed(() => guestStore.storeSettings?.storePhone || '138-0013-8000');
const whatsappDigits = computed(() => (guestStore.storeSettings?.storeWhatsapp ?? '').replace(/\D/g, ''));

function formatWeight(w: string) {
  return /kg|克|斤/i.test(w) ? w : `${w} kg`;
}

async function doSearch() {
  const raw = phoneInput.value.trim();
  if (raw.replace(/\D/g, '').length < 4) {
    showFailToast('请输入至少 4 位手机号');
    return;
  }
  loading.value = true;
  searched.value = true;
  try {
    try {
      localStorage.setItem(LAST_PHONE_KEY, raw);
    } catch {
      // ignore
    }
    const { data } = await apiRequest<AirShipmentDto[]>('/api/v1/air-shipments/track', {
      query: { phone: raw },
    });
    results.value = data;
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '查询失败');
  } finally {
    loading.value = false;
  }
}

function callStorePhone() {
  const raw = storePhoneDisplay.value.trim();
  if (!raw) return;
  window.location.href = `tel:${raw.replace(/\s+/g, '')}`;
}

function openWhatsapp() {
  if (!whatsappDigits.value) return;
  const text = encodeURIComponent(`你好，我想咨询空运包裹进度${phoneInput.value ? `（手机号：${phoneInput.value}）` : ''}`);
  window.open(`https://wa.me/${whatsappDigits.value}?text=${text}`, '_blank', 'noopener,noreferrer');
}

onMounted(async () => {
  guestStore.fetchStoreSettings().catch(() => {});
  const saved = localStorage.getItem(LAST_PHONE_KEY) || guestStore.profile?.phone || '';
  if (saved) {
    phoneInput.value = saved;
    await doSearch();
  }
});
</script>

<style scoped>
.air-track-page {
  min-height: 100dvh;
  background: var(--paper);
  padding-bottom: calc(28px + env(safe-area-inset-bottom, 0px));
}

.track-pad {
  padding: 12px 14px 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.gold-air-card {
  background: linear-gradient(115deg, #ffe6a1, #fff4d2);
  border-radius: 18px;
  padding: 16px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  box-shadow: var(--sh-card);
}

.ga-text h1 {
  margin: 0 0 6px;
  font-size: 20px;
  font-weight: 800;
  color: var(--ink);
}

.ga-text p {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: #76562d;
}

.track-form {
  height: 48px;
  display: flex;
  align-items: center;
  gap: 8px;
  background: #ffffff;
  border: 1.6px solid #f6b831;
  border-radius: 25px;
  padding: 3px 3px 3px 14px;
  box-shadow: 0 2px 8px rgba(235, 175, 50, 0.1);
}

.track-input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  font-size: 14.5px;
  color: var(--ink);
  outline: none;
}

.track-btn {
  height: 100%;
  border: none;
  border-radius: 99px;
  background: var(--gold);
  color: #422800;
  padding: 0 20px;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  flex-shrink: 0;
}

.track-empty {
  padding: 34px 12px;
  text-align: center;
  color: var(--muted);
}

.track-empty h3 {
  margin: 10px 0 4px;
  font-size: 15.5px;
  color: var(--ink);
}

.track-empty p {
  margin: 0;
  font-size: 12.5px;
}

.result-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.res-head {
  font-size: 12.5px;
  color: var(--muted);
  padding: 0 4px;
}

.ship-card {
  padding: 15px 16px;
}

.ship-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 11px;
  border-bottom: 1px solid var(--rule);
}

.ship-lbl {
  font-size: 11px;
  color: var(--muted);
}

.ship-no {
  font-size: 16px;
  color: var(--ink);
}

.ship-status {
  padding: 4px 11px;
  border-radius: 99px;
  font-size: 12px;
  font-weight: 700;
  background: #fff0c8;
  color: #884708;
}

.ship-status.arrived,
.ship-status.delivered {
  background: rgba(47, 168, 79, 0.14);
  color: #1f7a38;
}

.ship-rows {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
}

.s-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 36px;
  font-size: 13.5px;
}

.s-row + .s-row {
  border-top: 1px dashed var(--rule);
}

.s-row span {
  color: var(--muted);
}

.s-row b {
  color: var(--ink);
  font-weight: 600;
}

.s-row b.pending {
  color: #9a5a10;
}

.ship-remark {
  margin-top: 8px;
  padding: 8px 10px;
  background: #fcfaf6;
  border-radius: 10px;
  font-size: 12px;
  color: var(--muted);
}

.contact-card {
  padding: 0 15px;
  margin-top: 4px;
}

.c-row {
  width: 100%;
  min-height: 52px;
  border: none;
  background: transparent;
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 14.5px;
  color: var(--ink);
  cursor: pointer;
  padding: 0;
}

.c-row + .c-row {
  border-top: 1px solid var(--rule);
}

.c-txt {
  flex: 1;
  text-align: left;
  font-weight: 500;
}

.c-val {
  font-size: 12.5px;
  color: var(--muted);
}
</style>
