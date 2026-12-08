<template>
  <AppPageShell>
    <template #header>
      <view class="bill-header">
        <AppHeader :title="t('account.titles.bills')" :show-back="true" />
        <view class="bill-controls">
          <view class="bill-view-tabs"><StatusTabBar :items="viewTabs" :model-value="activeView" :swipeable="false" @change="changeView" /></view>
          <button v-if="activeView === 'all'" class="period-button" aria-haspopup="dialog" :aria-expanded="monthPickerVisible" @tap="monthPickerVisible = true">
            <text>{{ formatMonthDisplay(currentMonth, monthDisplayLabel) }}</text><AppIcon name="chevron-down" :size="14" />
          </button>
          <button v-else-if="canRepay && totalCount > 0" class="repay-entry" @tap="repayment && repayment.open()">{{ t('financeTodos.repay') }}</button>
        </view>
      </view>
    </template>
    <template #content>
      <AppContent padding="12px var(--page-padding-x, 16px) 28px" :refresher-enabled="true" :refresher-triggered="isRefreshing"
        @refresherrefresh="handleRefresh" @refresherrestore="handleRefresherRestore" @refresherabort="handleRefresherRestore" @scrolltolower="loadMore">
        <view class="bill-page">
          <AppPageState :state="pageState" :title="emptyTitle" :description="pageState === PageStatus.ERROR ? loadError : ''"
            :show-description="pageState === PageStatus.ERROR" :action-text="pageState === PageStatus.ERROR ? t('account.billing.reload') : ''"
            icon-type="order" @retry="loadBillList" @action="loadBillList">
            <view class="bill-list">
              <button v-for="bill in bills" :key="bill.billId" class="bill-card" hover-class="bill-card--pressed" @tap="goToDetail(bill.billId)">
                <view class="bill-card-head">
                  <text class="bill-period">{{ t('account.billing.periodStatement', { period: formatMonthDisplay(bill.billPeriod, monthDisplayLabel) }) }}</text>
                  <view class="bill-card-end"><StatusTag v-if="activeView === 'all'" variant="dot" :type="statusType(bill.status)" :text="statusText(bill.status)" /><AppIcon name="chevron-right" :size="16" /></view>
                </view>
                <view class="bill-amount-row">
                  <view class="bill-amount-copy">
                    <text class="amount-label">{{ t(bill.status === 0 ? 'account.billing.outstandingAmount' : 'account.billing.amount') }}</text>
                    <AmountText class="bill-amount" :class="{ 'bill-amount--open': bill.status === 0 && bill.outstandingAmount > 0 }" :text="'¥' + formatMoney(bill.status === 0 ? bill.outstandingAmount : bill.totalAmount)" />
                  </view>
                  <view v-if="bill.status === 0" class="bill-secondary"><text>{{ t('account.billing.amount') }}</text><AmountText :text="'¥' + formatMoney(bill.totalAmount)" /></view>
                </view>
              </button>
            </view>
            <AppLoadMore :status="loadMoreStatus" :has-more="hasMore" @retry="loadMore" />
          </AppPageState>
        </view>
      </AppContent>
    </template>
    <template #overlay>
      <AppMonthPicker v-model="monthPickerVisible" :value="currentMonth" @change="onMonthChange" />
      <CreditRepaymentSheet v-if="canRepay" ref="repayment" @success="onRepaid" />
    </template>
  </AppPageShell>
</template>
<script setup>
import { computed, ref, watch, onScopeDispose } from 'vue'
import { onLoad, onShow, onHide } from '@dcloudio/uni-app'
import { t, getLocale } from '@/shared/i18n/index.js'
import '@/subPackages/account/i18n/register.js'
import '@/shared/i18n/financeTodos.js'
import { useUserStore } from '@/shared/session/userStore.js'
import { getBillList } from '../../api/settlement.js'
import { waitForPaginationResult, waitForRefreshAnimation } from '@/shared/utils/refreshAnimation.js'
import { formatMonthDisplay } from '@/shared/utils/format.js'
import { navigator } from '@/app/navigation/navigator.js'
import { routes } from '@/app/config/routes.js'
import { PageStatus } from '@/shared/model/pageState.js'
import AppPageShell from '@/shared/ui/AppPageShell/AppPageShell.vue'
import AppHeader from '@/shared/ui/AppHeader/AppHeader.vue'
import AppContent from '@/shared/ui/AppContent/AppContent.vue'
import AppPageState from '@/shared/ui/AppPageState/AppPageState.vue'
import AppLoadMore from '@/shared/ui/AppLoadMore/AppLoadMore.vue'
import AppMonthPicker from '@/shared/ui/AppMonthPicker/AppMonthPicker.vue'
import AppIcon from '@/shared/ui/AppIcon/AppIcon.vue'
import AmountText from '@/shared/ui/AmountText/AmountText.vue'
import StatusTag from '@/shared/ui/StatusTag/StatusTag.vue'
import StatusTabBar from '@/shared/ui/StatusTabBar.vue'
import CreditRepaymentSheet from '../../components/CreditRepaymentSheet.vue'

const user = useUserStore()
const now = new Date()
const currentMonth = ref(now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0'))
const activeView = ref('open')
const monthPickerVisible = ref(false)
const repayment = ref(null)
const bills = ref([]), totalCount = ref(0), openCount = ref(null)
const pageState = ref(PageStatus.LOADING), loadFailure = ref(null)
const isRefreshing = ref(false), loadingMore = ref(false), loadMoreError = ref(false), hasMore = ref(true)
const canRepay = computed(() => user.hasPermission('BALANCE_VIEW') && user.hasPermission('COMBINATION_PAY_PARTICIPATE'))
const emptyTitle = computed(() => t(activeView.value === 'open' ? 'financeTodos.openEmpty' : 'account.billing.empty'))
const viewTabs = computed(() => [
  { key: 'open', label: t('account.billing.filters.open'), count: openCount.value },
  { key: 'all', label: t('financeTodos.allBills') },
])
const loadError = computed(() => loadFailure.value?.message || (loadFailure.value?.messageKey ? t(loadFailure.value.messageKey) : ''))
const loadMoreStatus = computed(() => loadingMore.value ? 'loading' : loadMoreError.value ? 'error' : !hasMore.value ? 'no-more' : 'idle')
const identityKey = () => JSON.stringify([user.token, user.userId, user.dealerId, user.hasPermission('BALANCE_VIEW'), getLocale()])
let visible = false, disposed = false, generation = 0, page = 0, busy = false, pendingReload = false, inFlight = null

onLoad((options = {}) => {
  const year = Number(options.year), month = Number(options.month)
  if (year > 2000 && month >= 1 && month <= 12) { currentMonth.value = year + '-' + String(month).padStart(2, '0'); activeView.value = 'all' }
  if (options.status === 'all' || options.status === 'settled' || options.status === 'closed') activeView.value = 'all'
  if (options.status === 'open' || String(options.allPeriods) === '1') activeView.value = 'open'
})
onShow(() => { visible = true; return loadBillList() })
onHide(() => { visible = false; generation++; pendingReload = false; monthPickerVisible.value = false })
onScopeDispose(() => { disposed = true; visible = false; generation++; pendingReload = false })
watch(identityKey, () => { generation++; bills.value = []; totalCount.value = 0; openCount.value = null; if (visible) loadBillList() })

/** 每次重载只保留最新筛选；已有请求结束后补取一次，避免快速切页签叠加并发。 */
function loadBillList() {
  generation++; page = 0; bills.value = []; totalCount.value = 0; hasMore.value = true
  if (activeView.value === 'open') openCount.value = null
  loadMoreError.value = false; pageState.value = PageStatus.LOADING; loadFailure.value = null
  if (busy) { pendingReload = true; return inFlight }
  return requestPage(false)
}
function requestPage(append) {
  const own = generation, identity = identityKey(), next = append ? page + 1 : 1
  const query = { pageNum: next, pageSize: 20, billPeriod: activeView.value === 'all' ? currentMonth.value : undefined, status: activeView.value === 'open' ? 0 : undefined }
  const isCurrent = () => !disposed && visible && own === generation && identity === identityKey()
  busy = true; loadingMore.value = append; loadMoreError.value = false
  inFlight = (async () => {
    try {
      const result = await waitForPaginationResult(getBillList(query), append)
      if (!isCurrent()) return
      bills.value = append ? [...bills.value, ...result.items] : result.items
      page = next; totalCount.value = result.totalCount; hasMore.value = bills.value.length < result.totalCount
      if (query.status === 0) openCount.value = result.totalCount
      pageState.value = bills.value.length ? PageStatus.CONTENT : PageStatus.EMPTY
    } catch (error) {
      if (!isCurrent()) return
      loadFailure.value = error?.message ? error : { messageKey: 'account.billing.loadFailed' }
      if (append) loadMoreError.value = true
      else pageState.value = PageStatus.ERROR
    } finally {
      busy = false; loadingMore.value = false
      if (pendingReload && visible && !disposed) { pendingReload = false; await requestPage(false) }
    }
  })()
  return inFlight
}
function loadMore() { if (!busy && hasMore.value && pageState.value === PageStatus.CONTENT) return requestPage(true) }
function changeView(value) {
  if (!['open', 'all'].includes(value) || activeView.value === value) return
  activeView.value = value; monthPickerVisible.value = false; return loadBillList()
}
function onMonthChange(event) {
  const value = String(event?.detail?.value || '')
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value) || activeView.value !== 'all' || value === currentMonth.value) return
  currentMonth.value = value; return loadBillList()
}
async function handleRefresh() {
  if (isRefreshing.value) return
  const started = Date.now(); isRefreshing.value = true
  try { await loadBillList() } finally { await waitForRefreshAnimation(started); isRefreshing.value = false }
}
function handleRefresherRestore() { if (!busy) isRefreshing.value = false }
function onRepaid() { openCount.value = null; return loadBillList() }
function goToDetail(id) { return navigator.navigateTo(routes.account.billDetail(id)) }
function monthDisplayLabel(year, month) { return t('account.billing.monthDisplay', { year, month }) }
function formatMoney(value) { return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
function statusText(value) { return t(({ 0: 'account.billing.statusLabels.unsettled', 1: 'account.billing.statusLabels.settled', 2: 'account.billing.statusLabels.closed' })[value] || 'account.billing.statusLabels.unknown') }
function statusType(value) { return ({ 0: 'warning', 1: 'success', 2: 'info' })[value] || 'default' }
</script>
<style scoped>
.bill-header { background: var(--surface-page, #F4F5F8); }
.bill-controls { display: flex; align-items: center; flex-wrap: wrap; padding: 6px var(--page-padding-x, 16px) 12px; gap: 8px; max-width: 1120px; margin: auto; box-sizing: border-box; }
.bill-view-tabs { flex: 1 1 180px; min-width: 0; }
.period-button, .repay-entry { display: flex; align-items: center; justify-content: center; min-height: 44px; gap: 6px; margin: 0; padding: 0 8px; border: 0; background: transparent; color: var(--text-primary, #252830); font-size: var(--type-body-small-size, 13px); line-height: 20px; }
.period-button::after, .repay-entry::after, .bill-card::after { border: 0; }
.repay-entry { color: var(--color-brand, #D7192D); font-weight: 600; }
.bill-page { max-width: 1120px; margin: auto; }
.bill-list { overflow: hidden; border-radius: var(--radius-card, 16px); background: var(--surface-card, #fff); }
.bill-card { display: block; width: 100%; margin: 0; padding: 20px var(--module-padding, 16px); border: 0; border-radius: 0; background: transparent; text-align: start; line-height: 1.5; color: var(--text-primary, #252830); }
.bill-card + .bill-card { border-top: 1px solid var(--border-color, #EFF0F2); }
.bill-card-head, .bill-card-end, .bill-amount-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-width: 0; }
.bill-period { font-size: var(--type-card-title-size, 16px); font-weight: 600; overflow-wrap: anywhere; }
.bill-card-end { flex: none; color: var(--text-secondary, #6C7078); }
.bill-amount-row { margin-top: 18px; align-items: flex-end; flex-wrap: wrap; }
.bill-amount-copy { min-width: 0; }
.amount-label { display: block; color: var(--text-secondary, #6C7078); font-size: var(--type-caption-size, 12px); }
.bill-amount { display: block; margin-top: 3px; font-size: var(--type-heading-size, 24px); font-weight: 700; line-height: 1.3; font-variant-numeric: tabular-nums; }
.bill-amount--open { color: var(--color-brand, #D7192D); }
.bill-secondary { display: flex; flex-wrap: wrap; gap: 4px 8px; color: var(--text-secondary, #6C7078); font-size: var(--type-body-small-size, 13px); }
.bill-card--pressed { background: var(--surface-page, #F4F5F8); }
@supports not (gap: 1px) { .bill-card-end > * + *, .period-button > * + * { margin-left: 6px; } .bill-secondary > * + * { margin-left: 8px; } }
</style>
