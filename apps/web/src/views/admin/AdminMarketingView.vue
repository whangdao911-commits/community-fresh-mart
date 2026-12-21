<template>
  <AdminLayout>
    <van-tabs v-model:active="activeTab" color="#b8710b" @change="loadCurrent">
      <van-tab title="优惠券管理" name="coupons" />
      <van-tab title="运费与门店规则" name="settings" />
      <van-tab title="Banner 与公告" name="content" />
      <van-tab title="防刷风控" name="risk" />
    </van-tabs>

    <!-- Tab 1: 优惠券管理 -->
    <div v-if="activeTab === 'coupons'" class="tab-body">
      <div style="display: flex; justify-content: flex-end">
        <van-button size="small" type="primary" @click="couponPopupVisible = true">+ 新增优惠券</van-button>
      </div>

      <div v-for="c in coupons" :key="c.id" class="fresh-card item-card">
        <div class="row-top">
          <strong>{{ c.name }}</strong>
          <van-tag :type="c.isActive ? 'success' : 'default'">{{ c.isActive ? '发放中' : '已停用' }}</van-tag>
        </div>
        <div class="row-meta">
          类型：{{ c.type }} · 门槛 ${{ formatYuan(c.minOrderCents) }} ·
          <template v-if="c.type === 'DISCOUNT'">{{ ((c.discountRate ?? 90) / 10).toFixed(1) }}折</template>
          <template v-else>减 ${{ formatYuan(c.discountCents ?? 0) }}</template>
        </div>
        <div class="row-meta">
          已领取 {{ c.claimedQuantity }} / {{ c.totalQuantity === -1 ? '不限量' : c.totalQuantity }} · 已核销 {{ c.usedQuantity }} · 每人限领 {{ c.perUserLimit }}
        </div>
        <div class="row-ops">
          <van-button size="mini" plain :type="c.isActive ? 'warning' : 'primary'" @click="toggleCoupon(c)">
            {{ c.isActive ? '停用发放' : '恢复发放' }}
          </van-button>
        </div>
      </div>

      <van-popup
        v-model:show="couponPopupVisible"
        position="bottom"
        round
        closeable
        :style="{ maxWidth: '520px', margin: '0 auto', left: 0, right: 0 }"
      >
        <div class="drawer">
          <h3 style="margin: 0 0 12px">新增优惠券</h3>
          <van-field v-model="couponForm.name" label="名称" placeholder="如：满 $50 减 $8 社区券" required />
          <van-cell title="类型">
            <template #value>
              <select v-model="couponForm.type" class="select-box">
                <option value="FULL_REDUCTION">满减券</option>
                <option value="DIRECT">无门槛立减券</option>
                <option value="DISCOUNT">折扣券</option>
              </select>
            </template>
          </van-cell>
          <van-field v-model.number="couponForm.minOrderYuan" type="number" label="满额门槛($)" />
          <van-field
            v-if="couponForm.type !== 'DISCOUNT'"
            v-model.number="couponForm.discountYuan"
            type="number"
            label="减免金额($)"
          />
          <van-field
            v-else
            v-model.number="couponForm.discountRate"
            type="digit"
            label="折扣(如85=85折)"
          />
          <van-field v-model.number="couponForm.totalQuantity" type="digit" label="总发放张数" />
          <van-field v-model.number="couponForm.perUserLimit" type="digit" label="每人限领" />
          <van-button block round type="primary" style="margin-top: 14px" @click="createCoupon">
            保存并上架发放
          </van-button>
        </div>
      </van-popup>
    </div>

    <!-- Tab 2: 运费、满额免运与门店营业时间配置 -->
    <div v-else-if="activeTab === 'settings'" class="tab-body">
      <div class="fresh-card" style="padding: 12px">
        <van-field v-model="settingsForm.storeName" label="门店名称" />
        <van-field v-model="settingsForm.storeAddress" label="自提地址" />
        <van-field v-model="settingsForm.storePhone" label="门店联系电话" placeholder="如：+1 415-555-1234" />
        <van-field
          v-model="settingsForm.storeWhatsapp"
          label="WhatsApp 号码"
          placeholder="含国际区号，如 +14155551234（留空则隐藏）"
        />
        <van-field v-model="settingsForm.openTime" label="开始营业" placeholder="08:00" />
        <van-field v-model="settingsForm.closeTime" label="结束营业" placeholder="20:00" />
        <van-field v-model.number="settingsForm.baseDeliveryFeeYuan" type="number" step="0.5" label="基础运费($)" />
        <van-cell title="开启满额免运">
          <template #right-icon>
            <van-switch v-model="settingsForm.freeDeliveryEnabled" size="20px" />
          </template>
        </van-cell>
        <van-field
          v-model.number="settingsForm.freeDeliveryThresholdYuan"
          type="number"
          step="1"
          label="免运门槛($)"
        />
        <van-field v-model="settingsForm.deliveryScopeDesc" label="配送说明" type="textarea" rows="2" />
        <van-field v-model.number="settingsForm.pointsPerYuan" type="digit" label="每 $1 赠送积分" />
        <div style="padding: 12px 16px 4px">
          <van-button block round type="primary" :loading="savingSettings" @click="saveSettings">
            保存运费与门店配置
          </van-button>
        </div>
      </div>
    </div>

    <!-- Tab 3: 首页 Banner 与公告设置 -->
    <div v-else-if="activeTab === 'content'" class="tab-body">
      <div class="fresh-card item-card">
        <div class="row-top">
          <strong>首页轮播 Banner（支持本地上传替换）</strong>
          <van-button size="mini" type="primary" @click="openCreateBanner">+ 新增 Banner</van-button>
        </div>
        <div v-for="b in banners" :key="b.id" class="sub-row">
          <img :src="b.imageUrl" :alt="b.title" class="b-thumb" />
          <div style="flex: 1; min-width: 0">
            <div style="font-size: 13px; font-weight: 700">{{ b.title }}</div>
            <div style="font-size: 11px; color: #64748b; word-break: break-all">
              排序 {{ b.sortOrder }} · {{ formatBannerLink(b) }}
            </div>
          </div>
          <label class="replace-upload-btn" :class="{ disabled: replacingBannerId === b.id }">
            <span>{{ replacingBannerId === b.id ? '上传中...' : '替换图片' }}</span>
            <input
              type="file"
              accept="image/*"
              style="display: none"
              :disabled="replacingBannerId === b.id"
              @change="(ev) => replaceBannerImage(b, ev)"
            />
          </label>
          <van-button size="mini" plain type="primary" @click="openEditBanner(b)">编辑</van-button>
          <van-button size="mini" plain @click="toggleBanner(b)">{{ b.isActive ? '隐藏' : '启用' }}</van-button>
          <van-button size="mini" plain type="danger" @click="deleteBanner(b.id)">删除</van-button>
        </div>
      </div>

      <div class="fresh-card item-card">
        <div class="row-top">
          <strong>首页滚动公告</strong>
        </div>
        <div style="display: flex; gap: 8px; margin: 10px 0">
          <van-field
            v-model="newAnnouncement"
            placeholder="输入新公告内容..."
            style="border: 1px solid #dbe5dd; border-radius: 8px"
          />
          <van-button type="primary" size="small" @click="addAnnouncement">发布</van-button>
        </div>
        <div v-for="a in announcements" :key="a.id" class="sub-row">
          <div style="flex: 1; font-size: 13px">{{ a.content }}</div>
          <van-button size="mini" plain @click="toggleAnnouncement(a)">{{ a.isActive ? '停用' : '启用' }}</van-button>
          <van-button size="mini" plain type="danger" @click="deleteAnnouncement(a.id)">删除</van-button>
        </div>
      </div>

      <van-popup
        v-model:show="bannerPopupVisible"
        position="bottom"
        round
        closeable
        :style="{ maxWidth: '520px', margin: '0 auto', left: 0, right: 0 }"
      >
        <div class="drawer">
          <h3 style="margin: 0 0 12px">{{ editingBannerId ? '编辑首页广告图' : '新增首页广告图 Banner' }}</h3>
          <van-field v-model="bannerForm.title" label="广告标题" placeholder="如：周末新鲜特惠" required />
          <ImageUploader
            v-model="bannerForm.imageUrl"
            aspect="banner"
            label="广告图（本地上传）"
            hint="建议横图比例 5:2，自动压缩"
          />
          <van-cell title="跳转类型">
            <template #value>
              <select v-model="bannerForm.linkType" class="select-box">
                <option value="NONE">不跳转</option>
                <option value="WHATSAPP">指定 WhatsApp</option>
                <option value="TELEGRAM">指定 Telegram</option>
                <option value="URL">指定网址 (URL)</option>
                <option value="COUPON">领券中心</option>
                <option value="CATEGORY">商品分类</option>
                <option value="PRODUCT">指定商品</option>
              </select>
            </template>
          </van-cell>
          <van-field
            v-if="bannerForm.linkType === 'WHATSAPP'"
            v-model="bannerForm.linkUrl"
            label="WhatsApp"
            placeholder="填国际区号手机号如 +14155551234 或 wa.me 链接"
            required
          />
          <van-field
            v-else-if="bannerForm.linkType === 'TELEGRAM'"
            v-model="bannerForm.linkUrl"
            label="Telegram"
            placeholder="填 @用户名、用户名或 https://t.me/xxx"
            required
          />
          <van-field
            v-else-if="bannerForm.linkType === 'URL'"
            v-model="bannerForm.linkUrl"
            label="目标网址"
            placeholder="如 https://example.com"
            required
          />
          <van-field
            v-else-if="bannerForm.linkType === 'CATEGORY' || bannerForm.linkType === 'PRODUCT'"
            v-model="bannerForm.linkTargetId"
            type="digit"
            :label="bannerForm.linkType === 'CATEGORY' ? '分类 ID' : '商品 ID'"
            placeholder="填写对应数字 ID"
          />
          <van-field v-model.number="bannerForm.sortOrder" type="digit" label="排序值" />
          <van-button block round type="primary" style="margin-top: 14px" @click="saveBanner">
            {{ editingBannerId ? '保存修改' : '保存并上架 Banner' }}
          </van-button>
        </div>
      </van-popup>
    </div>

    <!-- Tab 4: 防刷库存风控 -->
    <div v-else class="tab-body">
      <div class="fresh-card item-card">
        <div class="row-top">
          <strong>防刷库存风控规则</strong>
          <van-tag :type="riskForm.enabled ? 'success' : 'warning'">
            {{ riskForm.enabled ? '防护运行中' : '已暂停防护' }}
          </van-tag>
        </div>
        <div class="row-meta" style="margin-bottom: 10px">
          近 24 小时已拦截异常请求 <strong>{{ riskBlocked24h }}</strong> 次 · 当前黑名单 <strong>{{ riskBlacklist.length }}</strong> 条
        </div>

        <van-cell title="开启防刷库存风控" label="跨访客 / 手机号 / 客户端 IP 联合防护">
          <template #right-icon>
            <van-switch v-model="riskForm.enabled" size="20px" />
          </template>
        </van-cell>
        <van-field
          v-model.number="riskForm.maxQtyPerSkuPerOrder"
          type="digit"
          label="单品单单限购"
          placeholder="如 5（加购与下单同步限制）"
        />
        <van-field
          v-model.number="riskForm.maxTotalQtyPerOrder"
          type="digit"
          label="单笔总件数上限"
          placeholder="如 20"
        />
        <van-field
          v-model.number="riskForm.maxPendingOrdersPerUser"
          type="digit"
          label="待确认单上限"
          placeholder="同 IP/手机未确认订单并发上限，如 2"
        />
        <van-field
          v-model.number="riskForm.orderCooldownSeconds"
          type="digit"
          label="下单冷却(秒)"
          placeholder="如 20（防脚本连点）"
        />
        <van-field
          v-model.number="riskForm.maxOrdersPerHour"
          type="digit"
          label="每小时单数上限"
          placeholder="同 IP/手机 1 小时上限，如 15"
        />
        <van-field
          v-model.number="riskForm.maxOrdersPerDay"
          type="digit"
          label="每日单数上限"
          placeholder="同 IP/手机 24 小时上限，如 15"
        />
        <van-field
          v-model.number="riskForm.maxCancelsPerDay"
          type="digit"
          label="每日取消上限"
          placeholder="防反复下单取消锁库，如 3"
        />
        <div style="padding: 12px 16px 4px">
          <van-button block round type="primary" :loading="savingRisk" @click="saveRiskSettings">
            保存风控规则（实时生效）
          </van-button>
        </div>
      </div>

      <!-- 黑名单管理 -->
      <div class="fresh-card item-card">
        <div class="row-top">
          <strong>IP / 手机号黑名单</strong>
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0">
          <select v-model="blacklistForm.targetType" class="select-box">
            <option value="PHONE">拉黑手机号</option>
            <option value="IP">拉黑 IP</option>
          </select>
          <input
            v-model="blacklistForm.targetValue"
            :placeholder="blacklistForm.targetType === 'IP' ? '输入 IP 地址' : '输入手机号'"
            class="select-box"
            style="flex: 1; min-width: 140px"
          />
          <input
            v-model="blacklistForm.reason"
            placeholder="原因（可选）"
            class="select-box"
            style="flex: 1; min-width: 120px"
          />
          <van-button size="small" type="danger" @click="addRiskBlacklist">添加拉黑</van-button>
        </div>

        <van-empty v-if="riskBlacklist.length === 0" description="暂无黑名单记录" />
        <div v-for="bl in riskBlacklist" :key="bl.id" class="sub-row">
          <div style="flex: 1; min-width: 0">
            <div style="font-size: 13px; font-weight: 700">
              <van-tag :type="bl.targetType === 'IP' ? 'warning' : 'danger'" plain style="margin-right: 6px">
                {{ bl.targetType === 'IP' ? 'IP' : '手机号' }}
              </van-tag>
              <span>{{ bl.targetValue }}</span>
            </div>
            <div style="font-size: 11px; color: #796e60; margin-top: 2px">
              {{ bl.reason || '恶意刷单拉黑' }} · {{ formatRiskTime(bl.createdAt) }}
            </div>
          </div>
          <van-button size="mini" plain @click="removeRiskBlacklist(bl.id)">移除</van-button>
        </div>
      </div>

      <!-- 最近风控拦截日志 -->
      <div class="fresh-card item-card">
        <div class="row-top">
          <strong>最近风控拦截记录</strong>
          <van-button size="mini" plain type="primary" @click="loadRisk">刷新</van-button>
        </div>
        <van-empty v-if="riskEvents.length === 0" description="暂无风控拦截记录" />
        <div v-for="ev in riskEvents" :key="ev.id" class="sub-row" style="align-items: flex-start">
          <div style="flex: 1; min-width: 0">
            <div style="font-size: 12.5px; font-weight: 700">
              <van-tag type="danger" plain style="margin-right: 6px">{{ formatRuleCode(ev.ruleCode) }}</van-tag>
              <span>{{ ev.reason }}</span>
            </div>
            <div style="font-size: 11px; color: #796e60; margin-top: 3px">
              IP: {{ ev.clientIp || '-' }} · 手机: {{ ev.contactPhone || '-' }} · {{ formatRiskTime(ev.createdAt) }}
            </div>
          </div>
          <div style="display: flex; gap: 4px; flex-shrink: 0">
            <van-button
              v-if="ev.clientIp"
              size="mini"
              plain
              type="danger"
              @click="quickBlacklist('IP', ev.clientIp, ev.ruleCode)"
            >
              拉黑IP
            </van-button>
            <van-button
              v-if="ev.contactPhone"
              size="mini"
              plain
              type="warning"
              @click="quickBlacklist('PHONE', ev.contactPhone, ev.ruleCode)"
            >
              拉黑手机
            </van-button>
          </div>
        </div>
      </div>
    </div>
  </AdminLayout>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { showFailToast, showSuccessToast } from 'vant';
import {
  formatYuan,
  type AdminCouponStatsDto,
  type AnnouncementDto,
  type BannerDto,
  type BannerLinkType,
  type CouponType,
  type RiskBlacklistItemDto,
  type RiskEventDto,
  type RiskOverviewDto,
  type StoreSettingsDto,
} from '@fresh/shared';
import AdminLayout from '../../components/AdminLayout.vue';
import ImageUploader from '../../components/ImageUploader.vue';
import { adminRequest } from '../../stores/admin';
import { uploadLocalImage } from '../../utils/uploadImage';

const activeTab = ref<'coupons' | 'settings' | 'content' | 'risk'>('coupons');

const coupons = ref<AdminCouponStatsDto[]>([]);
const couponPopupVisible = ref(false);
const couponForm = reactive<{
  name: string;
  type: CouponType;
  minOrderYuan: number;
  discountYuan: number;
  discountRate: number;
  totalQuantity: number;
  perUserLimit: number;
}>({
  name: '',
  type: 'FULL_REDUCTION',
  minOrderYuan: 30,
  discountYuan: 5,
  discountRate: 85,
  totalQuantity: 200,
  perUserLimit: 1,
});

const savingSettings = ref(false);
const settingsForm = reactive({
  storeName: '',
  storeAddress: '',
  storePhone: '',
  storeWhatsapp: '',
  openTime: '08:00',
  closeTime: '20:00',
  baseDeliveryFeeYuan: 5,
  freeDeliveryEnabled: true,
  freeDeliveryThresholdYuan: 39,
  deliveryScopeDesc: '',
  pointsPerYuan: 1,
});

const banners = ref<BannerDto[]>([]);
const announcements = ref<AnnouncementDto[]>([]);
const bannerPopupVisible = ref(false);
const editingBannerId = ref<number | null>(null);
const replacingBannerId = ref<number | null>(null);
const bannerForm = reactive<{
  title: string;
  imageUrl: string;
  linkType: BannerLinkType;
  linkTargetId: string;
  linkUrl: string;
  sortOrder: number;
}>({
  title: '',
  imageUrl: '',
  linkType: 'COUPON',
  linkTargetId: '',
  linkUrl: '',
  sortOrder: 10,
});

function formatBannerLink(b: BannerDto): string {
  switch (b.linkType) {
    case 'WHATSAPP':
      return `跳转 WhatsApp${b.linkUrl ? `（${b.linkUrl}）` : ''}`;
    case 'TELEGRAM':
      return `跳转 Telegram${b.linkUrl ? `（${b.linkUrl}）` : ''}`;
    case 'URL':
      return `跳转网址${b.linkUrl ? `（${b.linkUrl}）` : ''}`;
    case 'COUPON':
      return '跳转领券中心';
    case 'CATEGORY':
      return `跳转分类${b.linkTargetId ? ` #${b.linkTargetId}` : ''}`;
    case 'PRODUCT':
      return `跳转商品${b.linkTargetId ? ` #${b.linkTargetId}` : ''}`;
    default:
      return '不跳转';
  }
}
const newAnnouncement = ref('');

const savingRisk = ref(false);
const riskBlocked24h = ref(0);
const riskBlacklist = ref<RiskBlacklistItemDto[]>([]);
const riskEvents = ref<RiskEventDto[]>([]);
const riskForm = reactive({
  enabled: true,
  maxQtyPerSkuPerOrder: 5,
  maxTotalQtyPerOrder: 20,
  maxPendingOrdersPerUser: 2,
  orderCooldownSeconds: 20,
  maxOrdersPerHour: 15,
  maxOrdersPerDay: 15,
  maxCancelsPerDay: 3,
});
const blacklistForm = reactive<{ targetType: 'IP' | 'PHONE'; targetValue: string; reason: string }>({
  targetType: 'PHONE',
  targetValue: '',
  reason: '',
});

function formatRiskTime(iso: string) {
  return new Date(iso).toLocaleString('zh-CN', { hour12: false });
}

function formatRuleCode(code: string) {
  const map: Record<string, string> = {
    BLACKLISTED: '黑名单',
    MAX_QTY_PER_SKU: '单品限购',
    MAX_TOTAL_QTY: '总件数超限',
    MAX_PENDING_ORDERS: '待确认单超限',
    ORDER_COOLDOWN: '下单冷却',
    MAX_HOURLY_ORDERS: '小时频控',
    MAX_DAILY_ORDERS: '日单上限',
    MAX_DAILY_CANCELS: '高频取消',
  };
  return map[code] || code;
}

async function loadRisk() {
  const { data } = await adminRequest<RiskOverviewDto>('/api/v1/admin/risk/overview');
  riskForm.enabled = data.settings.enabled;
  riskForm.maxQtyPerSkuPerOrder = data.settings.maxQtyPerSkuPerOrder;
  riskForm.maxTotalQtyPerOrder = data.settings.maxTotalQtyPerOrder;
  riskForm.maxPendingOrdersPerUser = data.settings.maxPendingOrdersPerUser;
  riskForm.orderCooldownSeconds = data.settings.orderCooldownSeconds;
  riskForm.maxOrdersPerHour = data.settings.maxOrdersPerHour;
  riskForm.maxOrdersPerDay = data.settings.maxOrdersPerDay;
  riskForm.maxCancelsPerDay = data.settings.maxCancelsPerDay;
  riskBlacklist.value = data.blacklist;
  riskEvents.value = data.recentEvents;
  riskBlocked24h.value = data.blockedLast24h;
}

async function saveRiskSettings() {
  savingRisk.value = true;
  try {
    await adminRequest('/api/v1/admin/risk/settings', {
      method: 'PUT',
      body: { ...riskForm },
    });
    showSuccessToast('风控规则已保存并实时生效');
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '保存失败');
  } finally {
    savingRisk.value = false;
  }
}

async function addRiskBlacklist() {
  if (!blacklistForm.targetValue.trim()) {
    showFailToast('请填写要拉黑的 IP 或手机号');
    return;
  }
  try {
    await adminRequest('/api/v1/admin/risk/blacklist', {
      method: 'POST',
      body: {
        targetType: blacklistForm.targetType,
        targetValue: blacklistForm.targetValue.trim(),
        reason: blacklistForm.reason.trim() || undefined,
      },
    });
    blacklistForm.targetValue = '';
    blacklistForm.reason = '';
    showSuccessToast('已加入风控黑名单');
    await loadRisk();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '添加失败');
  }
}

async function quickBlacklist(targetType: 'IP' | 'PHONE', targetValue: string, ruleCode: string) {
  try {
    await adminRequest('/api/v1/admin/risk/blacklist', {
      method: 'POST',
      body: { targetType, targetValue, reason: `触发风控(${formatRuleCode(ruleCode)})一键拉黑` },
    });
    showSuccessToast(`已拉黑 ${targetValue}`);
    await loadRisk();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '拉黑失败');
  }
}

async function removeRiskBlacklist(id: number) {
  await adminRequest(`/api/v1/admin/risk/blacklist/${id}`, { method: 'DELETE' });
  showSuccessToast('已移出黑名单');
  await loadRisk();
}

async function loadCoupons() {
  const { data } = await adminRequest<AdminCouponStatsDto[]>('/api/v1/admin/coupons');
  coupons.value = data;
}

async function loadSettings() {
  const { data } = await adminRequest<StoreSettingsDto>('/api/v1/admin/settings');
  settingsForm.storeName = data.storeName;
  settingsForm.storeAddress = data.storeAddress;
  settingsForm.storePhone = data.storePhone;
  settingsForm.storeWhatsapp = data.storeWhatsapp ?? '';
  settingsForm.openTime = data.openTime;
  settingsForm.closeTime = data.closeTime;
  settingsForm.baseDeliveryFeeYuan = Number((data.baseDeliveryFeeCents / 100).toFixed(2));
  settingsForm.freeDeliveryEnabled = data.freeDeliveryEnabled;
  settingsForm.freeDeliveryThresholdYuan = Number((data.freeDeliveryThresholdCents / 100).toFixed(2));
  settingsForm.deliveryScopeDesc = data.deliveryScopeDesc ?? '';
  settingsForm.pointsPerYuan = data.pointsPerYuan;
}

async function loadContent() {
  const [bRes, aRes] = await Promise.all([
    adminRequest<BannerDto[]>('/api/v1/admin/banners'),
    adminRequest<AnnouncementDto[]>('/api/v1/admin/announcements'),
  ]);
  banners.value = bRes.data;
  announcements.value = aRes.data;
}

async function loadCurrent() {
  try {
    if (activeTab.value === 'coupons') await loadCoupons();
    else if (activeTab.value === 'settings') await loadSettings();
    else if (activeTab.value === 'content') await loadContent();
    else await loadRisk();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '加载失败');
  }
}

async function createCoupon() {
  try {
    await adminRequest('/api/v1/admin/coupons', {
      method: 'POST',
      body: {
        name: couponForm.name,
        type: couponForm.type,
        minOrderCents: couponForm.type === 'DIRECT' ? 0 : Math.round(couponForm.minOrderYuan * 100),
        discountCents: couponForm.type === 'DISCOUNT' ? null : Math.round(couponForm.discountYuan * 100),
        discountRate: couponForm.type === 'DISCOUNT' ? couponForm.discountRate : null,
        totalQuantity: couponForm.totalQuantity,
        perUserLimit: couponForm.perUserLimit,
        startAt: new Date(Date.now() - 3600_000).toISOString(),
        endAt: '2027-12-31T23:59:59.000Z',
        isActive: true,
      },
    });
    couponPopupVisible.value = false;
    couponForm.name = '';
    showSuccessToast('优惠券已创建');
    await loadCoupons();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '创建失败');
  }
}

async function toggleCoupon(c: AdminCouponStatsDto) {
  await adminRequest(`/api/v1/admin/coupons/${c.id}`, {
    method: 'PATCH',
    body: { isActive: !c.isActive },
  });
  showSuccessToast('状态已更新');
  await loadCoupons();
}

async function saveSettings() {
  savingSettings.value = true;
  try {
    await adminRequest('/api/v1/admin/settings', {
      method: 'PUT',
      body: {
        storeName: settingsForm.storeName,
        storeAddress: settingsForm.storeAddress,
        storePhone: settingsForm.storePhone,
        storeWhatsapp: settingsForm.storeWhatsapp.trim() || null,
        openTime: settingsForm.openTime,
        closeTime: settingsForm.closeTime,
        baseDeliveryFeeCents: Math.round(settingsForm.baseDeliveryFeeYuan * 100),
        freeDeliveryEnabled: settingsForm.freeDeliveryEnabled,
        freeDeliveryThresholdCents: Math.round(settingsForm.freeDeliveryThresholdYuan * 100),
        deliveryScopeDesc: settingsForm.deliveryScopeDesc,
        pointsPerYuan: settingsForm.pointsPerYuan,
      },
    });
    showSuccessToast('门店与运费配置已即时生效');
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '保存失败');
  } finally {
    savingSettings.value = false;
  }
}

function openCreateBanner() {
  editingBannerId.value = null;
  bannerForm.title = '';
  bannerForm.imageUrl = '';
  bannerForm.linkType = 'WHATSAPP';
  bannerForm.linkTargetId = '';
  bannerForm.linkUrl = '';
  bannerForm.sortOrder = 10;
  bannerPopupVisible.value = true;
}

function openEditBanner(b: BannerDto) {
  editingBannerId.value = b.id;
  bannerForm.title = b.title;
  bannerForm.imageUrl = b.imageUrl;
  bannerForm.linkType = b.linkType;
  bannerForm.linkTargetId = b.linkTargetId ? String(b.linkTargetId) : '';
  bannerForm.linkUrl = b.linkUrl ?? '';
  bannerForm.sortOrder = b.sortOrder;
  bannerPopupVisible.value = true;
}

async function saveBanner() {
  if (!bannerForm.title.trim()) {
    showFailToast('请填写广告标题');
    return;
  }
  if (!bannerForm.imageUrl.trim()) {
    showFailToast('请先本地上传广告图');
    return;
  }
  const isExternal = ['WHATSAPP', 'TELEGRAM', 'URL'].includes(bannerForm.linkType);
  if (isExternal && !bannerForm.linkUrl.trim()) {
    showFailToast(
      bannerForm.linkType === 'WHATSAPP'
        ? '请填写 WhatsApp 号码或链接'
        : bannerForm.linkType === 'TELEGRAM'
          ? '请填写 Telegram 用户名或链接'
          : '请填写跳转网址',
    );
    return;
  }
  const payload = {
    title: bannerForm.title.trim(),
    imageUrl: bannerForm.imageUrl.trim(),
    linkType: bannerForm.linkType,
    linkTargetId:
      bannerForm.linkType === 'CATEGORY' || bannerForm.linkType === 'PRODUCT'
        ? Number(bannerForm.linkTargetId) || null
        : null,
    linkUrl: isExternal ? bannerForm.linkUrl.trim() : null,
    sortOrder: Number(bannerForm.sortOrder) || 0,
  };
  try {
    if (editingBannerId.value) {
      await adminRequest(`/api/v1/admin/banners/${editingBannerId.value}`, {
        method: 'PATCH',
        body: payload,
      });
      showSuccessToast('首页广告图已更新');
    } else {
      await adminRequest('/api/v1/admin/banners', { method: 'POST', body: payload });
      showSuccessToast('首页广告图已新增');
    }
    bannerPopupVisible.value = false;
    await loadContent();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '保存失败');
  }
}

async function replaceBannerImage(b: BannerDto, ev: Event) {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;

  replacingBannerId.value = b.id;
  try {
    const uploaded = await uploadLocalImage(file, { maxWidth: 1200, maxHeight: 600, quality: 0.85 });
    await adminRequest(`/api/v1/admin/banners/${b.id}`, {
      method: 'PATCH',
      body: { imageUrl: uploaded.url },
    });
    showSuccessToast('广告图已上传并即时替换');
    await loadContent();
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '替换广告图失败');
  } finally {
    replacingBannerId.value = null;
  }
}

async function toggleBanner(b: BannerDto) {
  await adminRequest(`/api/v1/admin/banners/${b.id}`, { method: 'PATCH', body: { isActive: !b.isActive } });
  await loadContent();
}

async function deleteBanner(id: number) {
  await adminRequest(`/api/v1/admin/banners/${id}`, { method: 'DELETE' });
  await loadContent();
}

async function addAnnouncement() {
  if (!newAnnouncement.value.trim()) return;
  await adminRequest('/api/v1/admin/announcements', {
    method: 'POST',
    body: { content: newAnnouncement.value.trim() },
  });
  newAnnouncement.value = '';
  showSuccessToast('公告已发布');
  await loadContent();
}

async function toggleAnnouncement(a: AnnouncementDto) {
  await adminRequest(`/api/v1/admin/announcements/${a.id}`, {
    method: 'PATCH',
    body: { isActive: !a.isActive },
  });
  await loadContent();
}

async function deleteAnnouncement(id: number) {
  await adminRequest(`/api/v1/admin/announcements/${id}`, { method: 'DELETE' });
  await loadContent();
}

onMounted(loadCurrent);
</script>

<style scoped>
.tab-body {
  padding-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.item-card {
  padding: 14px;
}

.row-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}

.row-meta {
  font-size: 12px;
  color: #64748b;
  margin-top: 3px;
}

.row-ops {
  margin-top: 8px;
  display: flex;
  justify-content: flex-end;
}

.sub-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 0;
  border-top: 1px solid #f1f5f9;
}

.b-thumb {
  width: 84px;
  height: 36px;
  border-radius: 6px;
  border: 1px solid var(--jcc-line);
  object-fit: cover;
  flex-shrink: 0;
}

.replace-upload-btn {
  display: inline-flex;
  align-items: center;
  padding: 4px 8px;
  border-radius: 4px;
  background: var(--jcc-gold-soft);
  border: 1px solid var(--jcc-gold-line);
  color: #7d560b;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.replace-upload-btn.disabled {
  opacity: 0.6;
  pointer-events: none;
}

.drawer {
  padding: 18px 16px 26px;
}

.select-box {
  height: 30px;
  border: 1px solid #dbe5dd;
  border-radius: 6px;
  padding: 0 8px;
}
</style>
