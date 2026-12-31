<template>
  <AppPageShell>
    <template #header>
      <view class="records-header">
        <AppHeader :title="t('account.titles.rechargeRecords')" :show-back="true" />
      </view>
    </template>

    <template #content>
      <AppContent
        width-mode="standard"
        padding="12px var(--page-padding-x, 16px) 28px"
        :refresher-enabled="true"
        :refresher-triggered="isRefreshing"
        @refresherrefresh="handleRefresh"
        @refresherrestore="handleRefresherRestore"
        @refresherabort="handleRefresherRestore"
        @scrolltolower="loadMore"
      >
        <view class="records-page">
          <view class="record-summary">
            <text class="finance-title">{{ t('account.rechargeRecords.paidRecords') }}</text>
            <text class="finance-meta">{{ t('account.rechargeRecords.count', { count: totalCount }) }}</text>
          </view>

            <AppPageState
              :state="pageState"
              :description="pageState === PageStatus.ERROR ? loadError : t('account.rechargeRecords.emptyHint')"
              icon-type="default"
              @retry="reload"
              @action="reload"
            >
              <template #default>
                <view class="record-grid">
                  <view v-for="record in records" :key="record.rechargeId" class="record-card">
                    <button
                      class="record-trigger"
                      :aria-label="t('account.refundDetail.title') + ' ' + money(record.amount)"
                      @tap="openRecord(record)"
                    >
                      <view class="method-copy">
                        <AmountText
                          class="amount-value"
                          :class="{ 'is-received': record.status === 2 && record.refundState !== 3 }"
                          :text="(record.status === 2 && record.refundState !== 3 ? '+' : '') + money(record.amount)"
                        />
                        <text class="record-channel">{{ payMethodText(record.payMethod) }}</text>
                        <text class="finance-meta">
                          {{ record.createdAt ? formatDateTime(record.createdAt, 'YYYY-MM-DD HH:mm') : '—' }}
                        </text>
                      </view>
                      <view class="status-wrap">
                        <StatusTag
                          variant="dot"
                          :type="record.refundState ? 'info' : statusType(record.status)"
                          :text="recordStatus(record)"
                        />
                        <AppIcon name="chevron-right" :size="16" color="#727983" />
                      </view>
                    </button>
                  </view>
                </view>
              </template>
            </AppPageState>

            <AppLoadMore
              v-if="pageState === PageStatus.CONTENT"
              :status="loadMoreStatus"
              @retry="loadMore"
            />
        </view>
      </AppContent>
    </template>
  </AppPageShell>
</template>

<script setup>
import { navigator } from '@/app/navigation/navigator.js'
import { routes } from '@/app/config/routes.js'
import { waitForPaginationResult } from '@/shared/utils/refreshAnimation.js'

import StatusTag from '@/shared/ui/StatusTag/StatusTag.vue'
import { t } from '@/shared/i18n/index.js'
import { formatFinanceAmount as money } from '../../model/financeDisplay.js'
import '@/subPackages/account/i18n/register.js'
import AmountText from '@/shared/ui/AmountText/AmountText.vue'
import { computed, ref } from 'vue'
import { onShow, onHide, onUnload } from '@dcloudio/uni-app'
import AppHeader from '@/shared/ui/AppHeader/AppHeader.vue'
import AppPageShell from '@/shared/ui/AppPageShell/AppPageShell.vue'
import AppContent from '@/shared/ui/AppContent/AppContent.vue'
import AppPageState from '@/shared/ui/AppPageState/AppPageState.vue'
import AppIcon from '@/shared/ui/AppIcon/AppIcon.vue'
import AppLoadMore from '@/shared/ui/AppLoadMore/AppLoadMore.vue'
import { PageStatus } from '@/shared/model/pageState.js'
import { getRechargeList } from '../../api/settlement.js'
import { formatDateTime } from '../../../../shared/utils/format.js'
import { waitForRefreshAnimation } from '../../../../shared/utils/refreshAnimation.js'

let opening = false
let requestSequence = 0
const records = ref([])
const totalCount = ref(0)
const pageNum = ref(1)
const pageSize = 12
const hasMore = ref(false)
const loadingMore = ref(false)
const loadMoreError = ref(false)
const isRefreshing = ref(false)
const pageState = ref(PageStatus.LOADING)
const loadFailure = ref(null)
const loadError = computed(() => loadFailure.value?.message
  || (loadFailure.value?.messageKey ? t(loadFailure.value.messageKey) : ''))
const loadMoreStatus = computed(() => {
  if (loadingMore.value) return 'loading'
  if (loadMoreError.value) return 'error'
  if (!hasMore.value) return 'no-more'
  return 'idle'
})

function invalidateRecords() {
  requestSequence++
  records.value = []
  loadingMore.value = false
}
onHide(invalidateRecords)
onUnload(invalidateRecords)
onShow(() => { reload() })

async function openRecord(record) {
  if (opening || !record.rechargeNo) return
  opening = true
  try {
    await navigator.navigateTo(routes.account.rechargeDetail(record.rechargeNo))
  } finally {
    opening = false
  }
}

function recordStatus(record) {
  if (record.refundState) return t('account.refundDetail.state' + record.refundState)
  if (record.payMethod === 'offline' && record.status === 3) return t('account.recharge.rejectedTransfer')
  if (record.status === 4) return t('account.refundDetail.closed')
  if (isConfirming(record)) return t('account.rechargeRecords.creditProcessing')
  return statusText(record.status)
}

async function reload() {
  pageNum.value = 1
  opening = false
  loadingMore.value = false
  records.value = []
  pageState.value = PageStatus.LOADING
  loadMoreError.value = false
  await fetchPage(false)
}

async function handleRefresh() {
  if (isRefreshing.value) return
  const startedAt = Date.now()
  isRefreshing.value = true
  try {
    await reload()
  } finally {
    await waitForRefreshAnimation(startedAt)
    isRefreshing.value = false
  }
}

function handleRefresherRestore() {
  if (!loadingMore.value && pageState.value !== PageStatus.LOADING) isRefreshing.value = false
}

async function loadMore() {
  if (!hasMore.value || loadingMore.value || pageState.value !== PageStatus.CONTENT) return
  pageNum.value += 1
  await fetchPage(true)
}

/** 按原渠道状态和分页读取充值记录，保留错误对象。 */
async function fetchPage(append) {
  const sequence = ++requestSequence
  if (append) loadingMore.value = true
  loadFailure.value = null
  try {
    const result = await waitForPaginationResult(getRechargeList({ pageNum: pageNum.value, pageSize }), append)
    if (sequence !== requestSequence) return
    records.value = append ? [...records.value, ...result.items] : result.items
    totalCount.value = result.totalCount
    hasMore.value = records.value.length < result.totalCount
    pageState.value = records.value.length ? PageStatus.CONTENT : PageStatus.EMPTY
    loadMoreError.value = false
  } catch (error) {
    if (sequence !== requestSequence) return
    if (append) {
      pageNum.value = Math.max(1, pageNum.value - 1)
      loadMoreError.value = true
    }
    loadFailure.value = error?.message ? error : { messageKey: 'account.rechargeRecords.loadFailed' }
    if (!records.value.length) pageState.value = PageStatus.ERROR
    else uni.showToast({ title: loadError.value, icon: 'none' })
  } finally {
    if (sequence === requestSequence) loadingMore.value = false
  }
}

function statusType(status) { return ({ 0: 'default', 1: 'info', 2: 'success', 3: 'error', 4: 'error', 5: 'default' })[status] || 'default' }

function statusText(status) {
  if (Number(status) === 6) return t('account.recharge.pendingAudit')
  return t(Number(status) === 3 ? 'account.rechargeRecords.creditException'
    : Number(status) === 1 ? 'account.rechargeRecords.creditProcessing'
      : Number(status) === 2 ? 'account.fundCenter.rechargeStatus.2' : 'account.recharge.confirmingPayment')
}

function isConfirming(record) { return Number(record?.status) === 1 }

/** 仅翻译已存在的充值渠道显示名，未知渠道使用通用标题。 */
function payMethodText(method) {
  return ({
    sqb_wechat: t('account.refundDetail.wechat'),
    sqb_alipay: t('account.refundDetail.alipay'),
    sqb_h5: t('account.refundDetail.h5'),
    wechat_native: t('account.recharge.wechatNative'), offline: t('account.rechargeRecords.offline'), wechat: t('account.rechargeRecords.wechat'), alipay: t('account.rechargeRecords.alipay') })[String(method || '').toLowerCase()] || t('account.rechargeRecords.fallback')
}


</script>

<style lang="scss" scoped>
@import '../finance-ui.scss';
.records-header { background: var(--surface-page, #f4f5f8); }
.record-summary { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.record-summary > .status-tab-bar { flex: 1; min-width: 0; width: 0; }
.record-summary > .finance-meta { flex: none; }
.record-summary .finance-title { @include finance-heading; }
.record-summary .finance-meta { font-size: var(--type-body-small-size, 13px); line-height: 1.5; }
.record-grid { padding: 0 16px; border-radius: var(--radius-card, 16px); box-shadow: 0 4px 14px rgba(32, 53, 84, .035); background: var(--glass-card-background, #fff); }
.record-card + .record-card { border-top: 1px solid var(--border-color, #eceef1); }
.record-trigger { display: flex; align-items: center; justify-content: space-between; min-height: 72px; width: 100%; margin: 0; padding: 14px 0; gap: 8px; text-align: left; background: transparent; line-height: 1.45; }
.record-trigger::after { border: 0; }
.method-copy { display: grid; gap: 5px; min-width: 0; flex: 1; }
.record-channel { color: var(--type-secondary-color, #62666f); font-size: var(--type-body-small-size, 13px); line-height: 1.5; }
.amount-value { font-size: var(--type-money-size, 18px); font-weight: var(--font-weight-bold, 700); font-variant-numeric: tabular-nums; }
.amount-value.is-received { color: #087853; }
.status-wrap { display: flex; align-items: center; flex: 0 1 auto; gap: 6px; min-width: 0; }
</style>
