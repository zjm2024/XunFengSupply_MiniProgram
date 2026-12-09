<template>
  <AppPageShell>
    <template #header>
      <view class="after-sale-header">
        <AppHeader :title="t('order.titles.afterSale')" :show-back="true" />
          <view class="filter-panel">
            <StatusTabBar :items="statusTabs" :model-value="currentStatus" :max-width="700" @change="switchStatus" />
          </view>
      </view>
    </template>

    <template #content>
      <AppContent
        width-mode="standard"
        padding="8px var(--page-padding-x, 16px) 28px"
        :refresher-enabled="true"
        :refresher-triggered="isRefreshing"
        @refresherrefresh="handleRefresh"
        @refresherrestore="handleRefresherRestore"
        @refresherabort="handleRefresherRestore"
        @scrolltolower="loadMore"
      >
        <view
          class="after-sale-page"
        >
          <AppPageState v-if="loading && afterSaleList.length === 0" state="loading" />

          <AppPageState
            v-else-if="loadError && afterSaleList.length === 0"
            state="error"
            :title="t('order.afterSaleList.loadFailed')"
            :description="loadErrorText"
            :action-text="t('common.retry')"
            compact
            @retry="resetAndLoad"
          />

          <template v-else-if="afterSaleList.length">
            <view class="after-sale-grid">
              <view v-for="item in afterSaleList" :key="item.afterSaleId" class="after-sale-card" @tap.stop="viewAfterSale(item)">
                <view class="card-header">
                  <text class="type-tag">{{ getTypeLabel(item.afterSaleType) }}</text>
                  <StatusTag variant="dot" class="sale-status" :type="getStatusType(item.status)" :text="getStatusLabel(item)" />
                </view>
                <view class="goods-row">
                  <AppProductImage class="goods-image" :src="item.firstItemImageUrl" mode="aspectFit" />
                  <view class="goods-copy">
                    <text class="goods-name">{{ item.firstItemProductName || t('order.afterSaleList.productFallback') }}</text>
                    <text class="goods-count">{{ t('order.afterSaleList.goodsCount', { count: item.itemCount || 1, date: formatDate(item.createdAt) }) }}</text>
                  </view>
                </view>
                <text class="after-sale-no">{{ t('order.afterSaleDetail.numberLabel') }} {{ item.afterSaleNo }}</text>
                <view class="card-footer">
                  <text class="amount-label">{{ t('order.afterSaleList.refundRequested') }}</text>
                  <text v-if="isClosedUnpricedAmount(item)" class="awaiting-price">—</text>
                  <text v-else-if="isAwaitingPrice(item)" class="awaiting-price">{{ t('order.afterSaleList.awaitingPrice') }}</text>
                  <AmountText v-else class="refund-amount" :text="'¥' + formatMoney(item.refundAmount)" />
                </view>
              </view>
            </view>
            <AppLoadMore :status="loadMoreStatus" @retry="loadMore" />
          </template>

          <AppPageState
            v-else
            state="empty"
            :title="t('order.afterSaleList.emptyTitle')"
            :description="t('order.afterSaleList.emptyDescription')"
            icon-type="order"
            compact
          >
          </AppPageState>

        </view>
      </AppContent>
    </template>
  </AppPageShell>
</template>

<script setup>
import { waitForPaginationResult } from '@/shared/utils/refreshAnimation.js'

import { t, getLocale } from '@/shared/i18n/index.js'
import '@/subPackages/order/i18n/register.js'
import AmountText from '@/shared/ui/AmountText/AmountText.vue'
import { computed, reactive, ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import { navigator } from '@/app/navigation/navigator.js'
import { routes } from '@/app/config/routes.js'
import { getAfterSaleList } from '@/subPackages/order/api/afterSaleApi.js'
import AppPageShell from '@/shared/ui/AppPageShell/AppPageShell.vue'
import AppHeader from '@/shared/ui/AppHeader/AppHeader.vue'
import AppContent from '@/shared/ui/AppContent/AppContent.vue'
import AppPageState from '@/shared/ui/AppPageState/AppPageState.vue'
import AppProductImage from '@/shared/ui/AppProductImage/AppProductImage.vue'
import StatusTag from '@/shared/ui/StatusTag/StatusTag.vue'
import StatusTabBar from '@/shared/ui/StatusTabBar.vue'
import AppLoadMore from '@/shared/ui/AppLoadMore/AppLoadMore.vue'
import { formatDate } from '../../../../shared/utils/format.js'
import { waitForRefreshAnimation } from '../../../../shared/utils/refreshAnimation.js'

const STATUS = Object.freeze({ APPLIED: 0, PENDING_REVIEW: 1, PENDING_RETURN: 2, RETURNING: 3, RECEIVED: 4, REFUNDING: 5, COMPLETED: 6, REJECTED: 7, FAILED: 8, CLOSED: 9 })
const statusTabs = computed(() => [
  { value: null, label: t('order.afterSaleList.all') },
  { value: STATUS.PENDING_REVIEW, label: t('order.afterSaleList.filters.pendingReview') },
  { value: STATUS.PENDING_RETURN, label: t('order.afterSaleList.filters.pendingReturn') },
  { value: STATUS.RETURNING, label: t('order.afterSaleList.filters.returning') },
  { value: STATUS.REFUNDING, label: t('order.afterSaleList.filters.refunding') },
  { value: STATUS.COMPLETED, label: t('order.afterSaleList.filters.completed') },
])
const currentStatus = ref(null)
let redirectedToDetail = false
let listRevision = 0
const afterSaleList = ref([])
const loading = ref(false)
const isRefreshing = ref(false)
const loadError = ref('')
const loadErrorText = computed(() => loadError.value?.message
  || (loadError.value?.key ? t(loadError.value.key) : ''))
const hasMore = ref(true)
const totalCount = ref(0)
const loadMoreError = ref(false)
const page = reactive({ current: 1, pageSize: 10 })
const loadMoreStatus = computed(() => {
  if (loading.value) return 'loading'
  if (loadMoreError.value) return 'error'
  if (!hasMore.value) return 'no-more'
  return 'idle'
})

onLoad(async options => {
  const id = Number(options?.afterSaleId)
  if (Number.isSafeInteger(id) && id > 0) {
    redirectedToDetail = true
    const result = await navigator.redirectTo(routes.order.afterSaleDetail(id))
    if (result === false) { redirectedToDetail = false; await resetAndLoad() }
  }
})
onShow(() => { if (!redirectedToDetail) return resetAndLoad() })

function switchStatus(status) {
  if (currentStatus.value === status) return
  currentStatus.value = status
  resetAndLoad()
}

async function resetAndLoad() {
  const revision = ++listRevision
  loading.value = false
  page.current = 1
  afterSaleList.value = []
  totalCount.value = 0
  hasMore.value = true
  loadError.value = ''
  loadMoreError.value = false
  await loadRecords(revision)
}

async function handleRefresh() {
  if (isRefreshing.value) return
  const startedAt = Date.now()
  isRefreshing.value = true
  try {
    await resetAndLoad()
  } finally {
    await waitForRefreshAnimation(startedAt)
    isRefreshing.value = false
  }
}

function handleRefresherRestore() {
  if (!loading.value) isRefreshing.value = false
}

/** 读取售后列表，保留错误对象让已有页面按当前语言显示。 */
async function loadRecords(revision = listRevision) {
  if (loading.value || !hasMore.value) return
  loading.value = true
  loadError.value = ''
  if (page.current > 1) loadMoreError.value = false
  try {
    const result = await waitForPaginationResult(getAfterSaleList({ status: currentStatus.value, pageNum: page.current, pageSize: page.pageSize }), page.current > 1)
    if (revision !== listRevision) return
    afterSaleList.value = page.current === 1 ? result.items : [...afterSaleList.value, ...result.items]
    totalCount.value = Number(result.totalCount || afterSaleList.value.length)
    hasMore.value = afterSaleList.value.length < totalCount.value
    loadMoreError.value = false
  } catch (error) {
    if (revision !== listRevision) return
    loadError.value = error?.message ? error : { key: 'order.afterSaleList.networkFailed' }
    if (page.current > 1) page.current--
    if (page.current > 1 || afterSaleList.value.length) loadMoreError.value = true
  } finally {
    if (revision === listRevision) loading.value = false
  }
}

function loadMore() {
  if (!hasMore.value || loading.value) return
  page.current++
  loadRecords()
}

/** 仅格式化售后申请类型名称，状态投影仍沿用原显示来源。 */
function getTypeLabel(type) { return ({ 1: t('order.afterSale.onlyRefund'), 2: t('order.afterSale.returnRefund') })[type] || t('order.afterSaleList.request') }
function getStatusLabel(item) {
  return (getLocale() === 'en-US' ? item.statusNameEn || item.statusName : item.statusName) || t('order.afterSaleDetail.statusUpdating')
}
function getStatusType(status) {
  if (status === STATUS.COMPLETED) return 'success'
  if ([STATUS.REJECTED, STATUS.FAILED].includes(status)) return 'error'
  if ([STATUS.PENDING_RETURN, STATUS.RETURNING, STATUS.RECEIVED, STATUS.REFUNDING].includes(status)) return 'info'
  if ([STATUS.APPLIED, STATUS.PENDING_REVIEW].includes(status)) return 'warning'
  return 'default'
}
function isTerminal(status) { return [STATUS.COMPLETED, STATUS.REJECTED, STATUS.FAILED, STATUS.CLOSED].includes(status) }
function formatMoney(value) {
  const number = Number(value)
  return (Number.isFinite(number) ? number : 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
/** 列表详情使用独立路由，返回后由onShow重新读取状态。 */
function viewAfterSale(item) { navigator.navigateTo(routes.order.afterSaleDetail(item.afterSaleId)) }
/** 进行中的库存售后尚无确认金额时，不把零价占位显示为退款金额。 */
function isAwaitingPrice(item) { return item.workflowVersion === 2 && item.sourceType === 2 && item.pricingStatus === 0 && !isTerminal(item.status) }
/** 已结束且未确认金额的申请显示空值，不继续提示客户等待确认或误写成零元退款。 */
function isClosedUnpricedAmount(item) { return item.workflowVersion === 2 && item.sourceType === 2 && item.pricingStatus === 0 && isTerminal(item.status) }
</script>

<style lang="scss" scoped>
.after-sale-header { background: var(--surface-page, #F4F5F8); }
.after-sale-page { width: 100%; margin: 0 auto; }
.filter-panel { padding: 7px var(--page-padding-x, 16px) 12px; }
.after-sale-grid { display: grid; grid-template-columns: minmax(0,1fr); row-gap: 14px; margin-top: 8px; }
.after-sale-card { padding: 18px 16px; border: 0; border-radius: var(--radius-feature, 20px); background: var(--glass-card-background, rgba(255,255,255,.78)); box-shadow: var(--glass-card-shadow, 0 6px 18px rgba(55,65,80,.06)); -webkit-backdrop-filter: var(--glass-card-blur, blur(16px)); backdrop-filter: var(--glass-card-blur, blur(16px)); }
.after-sale-card:active { background: var(--surface-card, #fff); }
.card-header { display: flex; align-items: center; justify-content: space-between; }
.type-tag, .goods-count, .after-sale-no, .amount-label { color: var(--text-secondary, #87909F); font-size: var(--type-caption-size, 12px); line-height: 1.6; }
.sale-status { margin-left: 12px; flex-shrink: 0; }
.goods-row { display: flex; align-items: center; margin-top: 12px; }
.goods-image { flex-shrink: 0; width: 52px; height: 52px; overflow: hidden; border-radius: 12px; background: rgba(255,255,255,.8); }
.goods-copy { min-width: 0; margin-left: 12px; }
.goods-name { display: -webkit-box; overflow: hidden; color: var(--text-primary, #22262C); font-size: var(--type-body-size, 14px); line-height: 1.5; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.goods-count { display: block; margin-top: 3px; }
.after-sale-no { display: block; margin-top: 15px; overflow-wrap: anywhere; }
.card-footer { display: flex; align-items: center; justify-content: space-between; margin-top: 14px; min-width: 0; }
.amount-label { margin-right: 12px; flex-shrink: 0; }
.refund-amount { min-width: 0; max-width: 65%; font-size: var(--type-money-size, 18px); font-weight: var(--font-weight-bold, 700); color: var(--text-primary, #22262C);  font-variant-numeric: tabular-nums; }
.awaiting-price { color: #A36A20; font-size: var(--type-caption-size, 12px); }
</style>
