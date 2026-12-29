<template>
  <AppPageShell>
    <template #header>
      <view class="fee-header">
        <AppHeader :title="t('expressFee.title')" :show-back="true" />
        <view class="filter-panel">
          <view class="filter-frame">
            <view class="fee-filter-content">
              <StatusTabBar :items="tabs" :model-value="status" max-width="100%" :item-width="72" @change="changeStatus" />
            </view>
          </view>
        </view>
      </view>
    </template>
    <template #content>
      <AppContent :no-max-width="true" padding="8px var(--page-padding-x, 16px) 28px"
        :refresher-enabled="true" :refresher-triggered="refreshing"
        @refresherrefresh="refresh" @refresherrestore="restore" @refresherabort="restore" @scrolltolower="more">
        <view class="fees">
          <AppPageState :state="pageState" :title="pageState === PageStatus.EMPTY ? emptyTitle : ''"
            :description="pageState === PageStatus.ERROR ? error : ''" :show-description="pageState === PageStatus.ERROR"
            :action-text="pageState === PageStatus.ERROR ? t('common.retry') : ''"
            icon-type="order" @retry="reload" @action="reload">
            <view class="fee-list">
              <view v-for="fee in items" :key="fee.id" class="fee">
                <view class="fee-heading">
                  <view class="fee-reference">
                    <text class="carrier-badge" :class="'carrier-badge--' + expressFeeCarrier(fee, t('expressFee.carrier')).tone">{{ expressFeeCarrier(fee, t('expressFee.carrier')).label }}</text>
                    <text class="tracking">{{ fee.trackingNo }}</text>
                  </view>
                  <StatusTag variant="dot" class="fee-status" :type="fee.status === 2 ? 'success' : fee.status === 1 && !fee.cancelPending ? 'warning' : 'info'" :text="statusText(fee)" />
                </view>
                <view class="fee-dates">
                  <text v-if="fee.paidAt" class="date">{{ t('expressFee.paidAt') }}: {{ formatDate(fee.paidAt) }}</text>
                  <text v-if="fee.createdAt" class="date">{{ t('expressFee.createdAt') }}: {{ formatDate(fee.createdAt) }}</text>
                </view>
                <text v-if="fee.reason && getLocale() !== 'en-US'" class="date fee-reason">{{ fee.reason }}</text>
                <view class="fee-footer">
                  <view class="fee-amount">
                    <text class="fee-label">{{ t('expressFee.amount') }}</text>
                    <AmountText class="amount" :text="'¥' + Number(fee.amount).toFixed(2)" />
                  </view>
                  <view v-if="user.hasPermission('EXPRESS_FEE_PAY') && fee.status === 1 && !fee.cancelPending" class="fee-actions" @tap.stop>
                    <ActionRow compact :actions="paymentActions" :more-text="t('expressFee.more')" @select="pay(fee)" />
                  </view>
                </view>
                <view v-if="relatedOrders(fee).length" class="fee-order-heading" :class="{ 'fee-order-heading--interactive': canOpenOrder(fee) }"
                  :hover-class="canOpenOrder(fee) ? 'fee-order-heading--pressed' : 'none'" @tap.stop="openOrder(fee)">
                  <text class="order-label">{{ t('expressFee.relatedOrderNo') }}</text>
                  <text class="order-number">{{ relatedOrders(fee).length === 1 ? relatedOrders(fee)[0].orderNo : t('expressFee.orderCount', { count: relatedOrders(fee).length }) }}</text>
                  <AppIcon v-if="canOpenOrder(fee)" name="chevron-right" :size="16" class="order-chevron" />
                </view>
                <view v-if="expandedFeeId === fee.id && canOpenOrder(fee)" class="related-orders" @tap.stop>
                  <button v-for="order in relatedOrders(fee)" :key="order.orderId" class="order-option" @tap.stop="goToOrder(order)">
                    <text>{{ order.orderNo }}</text>
                    <AppIcon name="chevron-right" :size="16" />
                  </button>
                </view>
              </view>
            </view>
            <AppLoadMore :status="loadMoreStatus" :has-more="hasMore" @retry="more" />
          </AppPageState>
        </view>
      </AppContent>
    </template>
  </AppPageShell>
</template>
<script setup>
import { ref, computed, onUnmounted, watch } from 'vue'
import { onLoad, onShow, onHide } from '@dcloudio/uni-app'
import '@/shared/i18n/expressFee.js'
import { t, getLocale } from '@/shared/i18n/index.js'
import { useUserStore } from '@/shared/session/userStore.js'
import { expressFeeCarrier } from '../../model/expressFeeCarrier.js'
import { queryExpressFees } from '@/shared/api/expressFee.js'
import { waitForPaginationResult, waitForRefreshAnimation } from '@/shared/utils/refreshAnimation.js'
import { formatDate } from '@/shared/utils/format.js'
import { navigator } from '@/app/navigation/navigator.js'
import { routes } from '@/app/config/routes.js'
import { PageStatus } from '@/shared/model/pageState.js'
import AppPageShell from '@/shared/ui/AppPageShell/AppPageShell.vue'
import AppHeader from '@/shared/ui/AppHeader/AppHeader.vue'
import AppContent from '@/shared/ui/AppContent/AppContent.vue'
import AppPageState from '@/shared/ui/AppPageState/AppPageState.vue'
import AppLoadMore from '@/shared/ui/AppLoadMore/AppLoadMore.vue'
import AmountText from '@/shared/ui/AmountText/AmountText.vue'
import StatusTabBar from '@/shared/ui/StatusTabBar.vue'
import StatusTag from '@/shared/ui/StatusTag/StatusTag.vue'
import ActionRow from '@/shared/ui/ActionRow.vue'
import AppIcon from '@/shared/ui/AppIcon/AppIcon.vue'

const user = useUserStore()
const items = ref([])
const expandedFeeId = ref(null)
const status = ref(null)
const pageState = ref(PageStatus.LOADING)
const loading = ref(false)
const loadingMore = ref(false)
const refreshing = ref(false)
const error = ref('')
const loadMoreError = ref(false)
const hasMore = ref(true)
let page = 0
let generation = 0
let disposed = false
let visible = true

const tabs = computed(() => [
  { value: null, label: t('expressFee.all') },
  { value: 1, label: t('expressFee.unpaid') },
  { value: 2, label: t('expressFee.paid') },
])
const emptyTitle = computed(() => t(status.value === 1 ? 'expressFee.emptyUnpaid' : status.value === 2 ? 'expressFee.emptyPaid' : 'expressFee.empty'))
const paymentActions = computed(() => [{ key: 'pay', label: t('expressFee.pay'), type: 'primary', disabled: loading.value }])
const loadMoreStatus = computed(() => loadingMore.value ? 'loading' : loadMoreError.value ? 'error' : hasMore.value ? 'idle' : 'no-more')

function statusText(fee) {
  if (fee.cancelPending) return t('expressFee.cancelling')
  return (getLocale() === 'en-US' ? fee.statusLabelEn || fee.statusLabel : fee.statusLabel) || t('expressFee.statusUnavailable')
}

function relatedOrders(fee) {
  return Array.isArray(fee.orders) ? fee.orders.filter(order => Number(order.orderId) > 0 && order.orderNo) : []
}
function canOpenOrder(fee) {
  return user.hasPermission('ORDER_VIEW') && relatedOrders(fee).length > 0
}
function openOrder(fee) {
  if (loading.value || !canOpenOrder(fee)) return
  const orders = relatedOrders(fee)
  if (orders.length === 1) return goToOrder(orders[0])
  expandedFeeId.value = expandedFeeId.value === fee.id ? null : fee.id
}
function goToOrder(order) {
  if (loading.value || !user.hasPermission('ORDER_VIEW')) return
  return navigator.navigateTo(routes.order.detail(order.orderId))
}

async function load(append = false) {
  if (append && (loading.value || !hasMore.value || pageState.value !== PageStatus.CONTENT)) return
  if (!append) expandedFeeId.value = null
  const own = ++generation
  const token = user.token
  const next = append ? page + 1 : 1
  loading.value = true
  loadingMore.value = append
  loadMoreError.value = false
  error.value = ''
  if (!append && !items.value.length) pageState.value = PageStatus.LOADING
  try {
    const rows = await waitForPaginationResult(queryExpressFees({ page: next, status: status.value }), append)
    if (disposed || own !== generation || token !== user.token) return
    items.value = append ? [...items.value, ...rows] : rows
    page = next
    hasMore.value = rows.length === 20
    pageState.value = items.value.length ? PageStatus.CONTENT : PageStatus.EMPTY
  } catch (failure) {
    if (disposed || own !== generation || token !== user.token) return
    if (append) loadMoreError.value = true
    else {
      error.value = failure.message || t('expressFee.loadFailed')
      pageState.value = PageStatus.ERROR
    }
  } finally {
    if (own === generation) {
      loading.value = false
      loadingMore.value = false
    }
  }
}
function reload() { return load() }
async function refresh() {
  if (refreshing.value) return
  const started = Date.now()
  refreshing.value = true
  try { await reload() }
  finally {
    await waitForRefreshAnimation(started)
    if (!disposed) refreshing.value = false
  }
}
function restore() { if (!loading.value) refreshing.value = false }
function more() { return load(true) }
function changeStatus(value) {
  if (status.value === value) return
  status.value = value
  items.value = []
  page = 0
  hasMore.value = true
  return reload()
}
function pay(fee) {
  if (!user.hasPermission('EXPRESS_FEE_PAY')) return
  if (fee.cancelPending || fee.status !== 1 || loading.value) return
  return navigator.navigateTo(routes.account.expressFeePay(fee.id))
}
function invalidate() {
  expandedFeeId.value = null
  generation++
  loading.value = false
  loadingMore.value = false
  refreshing.value = false
}
watch(() => user.token, () => {
  invalidate()
  items.value = []
  pageState.value = PageStatus.LOADING
})
watch(() => getLocale(), () => { if (visible) reload() })
onLoad((options = {}) => { if (['1', '2'].includes(String(options.status))) status.value = Number(options.status) })
onShow(() => { visible = true; return reload() })
onHide(() => { visible = false; invalidate() })
onUnmounted(() => { disposed = true; invalidate() })
</script>
<style scoped>
.fee-header, .filter-panel { background: var(--surface-page, #F4F5F8); }
.filter-frame { width: 100%; box-sizing: border-box; padding: 7px var(--page-padding-x, 16px) 12px; }
.fee-filter-content { width: 100%; max-width: var(--page-content-max-width, 820px); margin: 0 auto; box-sizing: border-box; }
.fees { width: 100%; max-width: var(--page-content-max-width, 820px); margin: 0 auto; padding-bottom: env(safe-area-inset-bottom); }
.fee-list { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--module-gap, 12px); margin-top: var(--spacing-md, 12px); }
.fee {
  min-width: 0;
  overflow: hidden;
  padding: var(--spacing-base, 16px) var(--module-padding, 16px);
  border: 0;
  border-radius: var(--radius-card, 16px);
  background: var(--surface-card, #fff);
  box-shadow: 0 4px 14px rgba(32, 53, 84, .035);

}
.fee-order-heading--interactive { cursor: pointer; }
.fee-order-heading--pressed { opacity: .75; }
.fee-order-heading { display: flex; align-items: center; min-width: 0; min-height: 44px; margin-top: 10px; padding: 8px 10px; box-sizing: border-box; border-radius: var(--radius-control, 8px); background: var(--surface-page, #F4F5F8); color: #8B93A3; }
.order-chevron { flex-shrink: 0; margin-left: 8px; color: inherit; }
.order-label { flex-shrink: 0; color: inherit; font-size: var(--type-caption-size); margin-right: 6px; }
.order-number { flex: 1; min-width: 0; color: inherit; font-size: var(--type-caption-size, 12px); font-weight: 400; line-height: 20px; overflow-wrap: anywhere; word-break: break-all; }
.related-orders { margin-top: 12px; border-radius: var(--radius-control, 10px); background: var(--surface-page); overflow: hidden; }
.order-option { display: flex; min-height: 44px; align-items: center; justify-content: space-between; margin: 0; padding: 10px 12px; border: 0; background: transparent; color: var(--text-primary); font-size: var(--type-body-size); line-height: var(--type-body-line-height); text-align: left; }
.order-option > text { min-width: 0; overflow-wrap: anywhere; word-break: break-all; }
.order-option::after { border: 0; }
.fee-dates { display: flex; flex-wrap: wrap; margin-top: 8px; }
.fee-dates > .date { margin-right: 12px; }
.fee-heading { display: flex; align-items: flex-start; justify-content: space-between; min-height: 24px; margin-bottom: 8px; }
.fee-status { margin-left: auto; max-width: 34%; }
.fee-heading > * + * { flex-shrink: 0; margin-left: 12px; }

.fee-reference { display: flex; align-items: baseline; min-width: 0; flex: 1; }
.carrier-badge { flex-shrink: 0; max-width: 8em; margin-right: 6px; padding: 1px 4px; border-radius: 3px; font-size: var(--type-caption-size, 12px); line-height: 16px; font-weight: 600; color: #fff; background: #626974; overflow-wrap: anywhere; }
.carrier-badge--sf { background: #246BCE; }
.carrier-badge--zto { background: #A65C00; }
.tracking { min-width: 0; color: var(--text-primary, #1b1c20); font-weight: 700; font-size: var(--type-body-small-size); line-height: var(--type-body-small-line-height); overflow-wrap: anywhere; word-break: break-all; }
.fee-label, .date { color: var(--text-secondary); font-size: var(--type-caption-size); line-height: var(--type-caption-line-height); }
.date { display: block; margin-top: 2px; overflow-wrap: anywhere; }
.fee-reason { margin-top: 12px; }
.fee-footer { display: flex; align-items: center; justify-content: space-between; min-height: 44px; margin-top: 12px;
  border-top: 1px solid #eceef1; padding-top: 10px;  }
.fee-amount { display: flex; flex: 1; min-width: 0; align-items: baseline; }
.fee-amount > * + * { margin-left: 4px; }
.fee-actions { flex: 0 0 96px; max-width: 45%; min-width: 0; margin-left: 12px; }
.fee-actions { --list-action-radius: 999px; --list-action-font-size: var(--type-body-small-size, 13px); }
.amount { min-width: 0; color: var(--color-brand); font-size: var(--type-money-size, 18px); font-weight: 700; font-variant-numeric: tabular-nums; }
@media (min-width: 720px) {
  .filter-frame { padding-top: 9px; padding-bottom: 14px; }
  .fee { padding: 16px 18px; }
}
@media (min-width: 1024px) { .fee-list { gap: 14px; } }
</style>
