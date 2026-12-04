<template>
  <AppPageShell>
    <template #header>
      <AppHeader :title="t('order.logistics.title')" :show-back="true" />
    </template>
    <template #content>
      <AppContent width-mode="standard" padding="16px var(--page-padding-x, 16px) 28px" :refresher-enabled="true"
        :refresher-triggered="refreshing" @refresherrefresh="refresh" @refresherrestore="refreshing = false" @refresherabort="refreshing = false">
        <AppPageState v-if="loading && !packages.length" page-loading state="loading" :title="t('common.loading')" />
        <AppPageState v-else-if="listError" state="error" :title="t('order.logistics.failed')" :show-description="false"
          :action-text="t('common.retry')" @retry="loadPackages" />
        <AppPageState v-else-if="!packages.length" state="empty" :title="t('order.logistics.noPackages')" :show-description="false" />
        <view v-else class="logistics-page">
          <view v-if="packages.length > 1" class="package-selector">
            <button v-for="(item, index) in packages" :key="keyOf(item)" class="package-button button-center" :disabled="loading"
              :class="{ selected: keyOf(item) === selectedKey }" @tap="selectPackage(item)">
              {{ t('order.logistics.package', { number: index + 1 }) }}
            </button>
          </view>
          <view class="tracking-card">
            <text class="carrier-name">{{ selected?.carrierName || t('order.logistics.carrier') }}</text>
            <button class="tracking-number" @tap="copyNumber">{{ selected?.trackingNo }}</button>
            <text v-if="result?.queriedAt" class="queried-time">{{ t('order.logistics.queriedAt') }} {{ formatDateTime(result.queriedAt) }}</text>
          </view>
          <AppPageState v-if="querying" state="loading" :title="t('order.logistics.querying')" compact />
          <AppPageState v-else-if="queryError" state="error" :title="t('order.logistics.failed')" :show-description="false"
            :action-text="t('common.retry')" compact @retry="loadTracking" />
          <view v-else-if="result?.state === 'Ready' && result.nodes?.length" class="timeline-card">
            <view v-for="(node, index) in result.nodes" :key="index" class="timeline-row" :class="{ latest: index === 0 }">
              <view class="timeline-mark">
                <view class="timeline-dot" />
                <view v-if="index !== result.nodes.length - 1" class="timeline-line" />
              </view>
              <view class="timeline-content">
                <text class="node-description">{{ node.description }}</text>
                <text v-if="node.location" class="node-location">{{ node.location }}</text>
                <text class="node-time">{{ node.time }}</text>
              </view>
            </view>
          </view>
          <AppPageState v-else-if="result" :state="result.state === 'Empty' ? 'empty' : 'error'"
            :title="stateText" :show-description="false" compact
            :action-text="result.state === 'Empty' ? '' : t('common.retry')" @retry="loadTracking" />
        </view>
      </AppContent>
    </template>
  </AppPageShell>
</template>

<script setup>
import { ref, computed, watch } from 'vue';
import { onLoad, onShow, onHide, onUnload } from '@dcloudio/uni-app';
import { useUserStore } from '@/shared/session/userStore.js';
import AppPageShell from '@/shared/ui/AppPageShell/AppPageShell.vue';
import AppHeader from '@/shared/ui/AppHeader/AppHeader.vue';
import AppContent from '@/shared/ui/AppContent/AppContent.vue';
import AppPageState from '@/shared/ui/AppPageState/AppPageState.vue';
import { t, locale } from '@/shared/i18n/index.js';
import '@/subPackages/order/i18n/register.js';
import { formatDateTime } from '@/shared/utils/format.js';
import { waitForRefreshAnimation } from '@/shared/utils/refreshAnimation.js';
import { getLogisticsPackages, queryLogistics } from '../../api/logisticsApi.js';
import { logisticsQueryCache } from '../../model/logisticsQueryCache.js';
const userStore = useUserStore();
const orderId = ref(0);
const packages = ref([]);
const selectedKey = ref('');
const result = ref(null);
const loading = ref(false);
const querying = ref(false);
const refreshing = ref(false);
const listError = ref('');
const queryError = ref('');
let revision = 0;
let visible = false;
const keyOf = item => String(item.shipmentId) + ':' + String(item.packageId || 0);
const selected = computed(() => packages.value.find(item => keyOf(item) === selectedKey.value));
watch(() => [userStore.userId, userStore.dealerId, userStore.isLoggedIn, userStore.accountStatus, userStore.dealerStatus, userStore.permissions.join(',')].join('|'), () => {
  logisticsQueryCache.clear();
  revision += 1;
  packages.value = [];
  result.value = null;
  loading.value = false;
  querying.value = false;
  if (visible && userStore.isLoggedIn && userStore.hasPermission('ORDER_VIEW')) loadPackages();
}, {
  flush: 'sync'
});
watch(locale, () => {
  logisticsQueryCache.clear();
  revision += 1;
  result.value = null;
  querying.value = false;
  if (visible) {
    loading.value = false;
    loadPackages();
  }
}, {
  flush: 'sync'
});
const stateText = computed(() => t('order.logistics.states.' + (result.value?.state || 'Failed')));
onLoad(query => {
  orderId.value = Number(query.orderId);
});
onShow(() => {
  visible = true;
  loadPackages();
});
function deactivate() {
  visible = false;
  revision += 1;
  loading.value = false;
  querying.value = false;
  refreshing.value = false;
}
onHide(deactivate);
onUnload(deactivate);
async function loadPackages() {
  if (!visible || loading.value) return;
  const current = ++revision;
  loading.value = true;
  listError.value = '';
  querying.value = false;
  try {
    if (!(orderId.value > 0)) throw new Error(t('order.logistics.invalidOrder'));
    const rows = await getLogisticsPackages(orderId.value);
    if (!visible || revision !== current) return;
    packages.value = Array.isArray(rows) ? rows : [];
    if (!packages.value.some(item => keyOf(item) === selectedKey.value)) selectedKey.value = packages.value.length ? keyOf(packages.value[0]) : '';
    result.value = null;
  } catch (error) {
    if (visible && revision === current) listError.value = error?.message || t('order.logistics.failed');
  } finally {
    if (visible && revision === current) loading.value = false;
  }
  if (visible && revision === current && selected.value) await loadTracking();
}
async function loadTracking() {
  if (!visible || !selected.value || querying.value) return;
  const item = selected.value,
    current = ++revision;
  querying.value = true;
  queryError.value = '';
  result.value = null;
  try {
    const scope = [userStore.userId, userStore.dealerId, userStore.isLoggedIn, userStore.accountStatus,
      userStore.dealerStatus, userStore.permissions.join(','), locale.value];
    const cacheKey = JSON.stringify([...scope, orderId.value, item.shipmentId, item.packageId || 0, item.trackingNo]);
    const value = await logisticsQueryCache.query(cacheKey, () => queryLogistics({
      orderId: orderId.value,
      shipmentId: item.shipmentId,
      packageId: item.packageId
    }));
    if (visible && revision === current && keyOf(item) === selectedKey.value) result.value = value;
  } catch (error) {
    if (visible && revision === current) queryError.value = error?.message || t('order.logistics.failed');
  } finally {
    if (visible && revision === current) querying.value = false;
  }
}
function selectPackage(item) {
  if (loading.value || keyOf(item) === selectedKey.value) return;
  revision += 1;
  selectedKey.value = keyOf(item);
  querying.value = false;
  loadTracking();
}
async function refresh() {
  if (refreshing.value || loading.value || querying.value) return;
  refreshing.value = true;
  const startedAt = Date.now();
  try {
    await loadPackages();
  } finally {
    await waitForRefreshAnimation(startedAt);
    refreshing.value = false;
  }
}
function copyNumber() {
  if (selected.value?.trackingNo) uni.setClipboardData({
    data: selected.value.trackingNo
  });
}
</script>

<style scoped>
.logistics-page {
  width: 100%;
}

.package-selector {
  display: flex;
  flex-wrap: wrap;
  margin: 0 -4px 12px;
}

.package-button {
  min-height: 44px;
  margin: 0 4px 8px;
  padding: 0 16px;
  border-radius: var(--radius-control, 10px);
  font-size: var(--type-body-size, 14px);
  line-height: 20px;
  background: var(--bg-subtle, #edf0f3);
  color: var(--type-body-color, #4b5563);
}

.package-button::after, .tracking-number::after {
  border: 0;
}

.package-button.selected {
  background: var(--color-brand, #D7192D);
  color: var(--text-inverse, #fff);
}

.tracking-card, .timeline-card {
  padding: 20px;
  border-radius: var(--radius-card, 14px);
  background: var(--surface-card, #fff);
  margin-bottom: 16px;
}

.carrier-name {
  display: block;
  font-size: var(--type-card-title-size, 16px);
  font-weight: 600;
  color: var(--type-title-color, #20242b);
}

.tracking-number {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  min-height: 44px;
  margin: 4px 0;
  padding: 0;
  line-height: var(--type-body-line-height, 20px);
  text-align: left;
  font-size: var(--type-body-size, 14px);
  color: var(--type-body-color, #303844);
  background: transparent;
  word-break: break-all;
}

.queried-time, .node-location, .node-time {
  display: block;
  font-size: var(--type-caption-size, 12px);
  line-height: 1.6;
  color: var(--type-secondary-color, #737d8a);
}

.timeline-row {
  display: flex;
  align-items: stretch;
}

.timeline-mark {
  position: relative;
  width: 20px;
  flex-shrink: 0;
}

.timeline-dot {
  position: relative;
  width: 8px;
  height: 8px;
  margin-top: 7px;
  border-radius: 50%;
  background: var(--text-tertiary, #c6cdd5);
  z-index: 1;
}

.timeline-line {
  position: absolute;
  top: 14px;
  bottom: -7px;
  left: 3px;
  width: 1px;
  background: var(--border-color, #e0e5eb);
}

.timeline-content {
  min-width: 0;
  padding-bottom: 24px;
}

.timeline-row:last-child .timeline-content {
  padding-bottom: 0;
}

.node-description {
  display: block;
  font-size: var(--type-body-size, 14px);
  line-height: 1.6;
  color: var(--type-body-color, #4b5563);
  word-break: break-word;
}

.latest .timeline-dot {
  background: var(--color-brand, #D7192D);
}

.latest .node-description {
  color: var(--type-title-color, #20242b);
  font-weight: 600;
}
</style>
