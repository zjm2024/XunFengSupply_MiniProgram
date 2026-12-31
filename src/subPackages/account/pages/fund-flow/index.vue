<template>
  <AppPageShell>
    <template #header>
      <view class="flow-header">
        <AppHeader :title="t('account.fundCenter.balanceDetails')" :show-back="true" />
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
        <view class="flow-page">
          <view class="filter-panel">
            <StatusTabBar :items="filters" :model-value="currentType" max-width="100%" @change="changeFilter" />
          </view>
          <AppPageState
            :state="pageState"
            :title="t('account.fundFlow.empty')"
            :description="loadError || t('account.fundFlow.emptyHint')"
            :action-text="pageState === PageStatus.ERROR ? t('account.fundFlow.reload') : ''"
            icon-type="default"
            compact
            @retry="resetAndLoad"
          >
            <template #illustration>
              <AppSvgIllustration name="no-revenue" size="md" />
            </template>

            <template #default>
              <view class="flow-list">
                <view v-for="item in flows" :key="item.transactionId" class="flow-card">
                  <button
                    class="flow-trigger"
                    :disabled="!hasDetails(item)"
                    :aria-expanded="expandedId === item.transactionId"
                    :hover-class="hasDetails(item) ? 'flow-pressed' : 'none'"
                    @tap="toggleFlow(item)"
                  >
                    <view class="flow-main">
                      <view class="flow-heading">
                        <text class="flow-title">{{ businessTitle(item.businessType) }}</text>
                        <AmountText class="flow-amount" :class="amountClass(item)" :text="formatChange(item)" />
                      </view>
                      <view class="flow-subline">
                        <text>{{ formatDateTime(item.createdAt, 'YYYY-MM-DD HH:mm') }}</text>
                        <AmountText class="flow-balance" :text="t('account.fundFlow.recordBalance', { amount: formatMoney(item.balanceAfter) })" />
                      </view>
                    </view>
                    <AppIcon v-if="hasDetails(item)" :name="expandedId === item.transactionId ? 'chevron-down' : 'chevron-right'" :size="16" color="#727983" />
                  </button>
                  <view v-if="expandedId === item.transactionId" class="flow-details">
                    <StatusTag
                      v-if="isFreezeEvent(item)" variant="dot"
                      :type="item.businessType === 'freeze' ? 'warning' : 'success'"
                      :text="businessDescription(item.businessType)"
                    />
                    <view v-for="row in detailAmounts(item)" :key="row.label" class="detail-line">
                      <text>{{ t(row.label) }}</text>
                      <AmountText class="detail-value" :text="row.value" />
                    </view>
                    <view v-if="item.businessNo" class="detail-line detail-copy">
                      <text>{{ t('account.fundFlow.reference') }}</text>
                      <text class="detail-value" selectable>{{ item.businessNo }}</text>
                    </view>
                    <view v-if="item.remark" class="detail-line detail-copy">
                      <text>{{ t('account.fundFlow.remark') }}</text>
                      <text class="detail-value">{{ item.remark }}</text>
                    </view>
                  </view>
                </view>
              </view>
              <AppLoadMore :status="loadMoreStatus" @retry="loadMore" />
            </template>
          </AppPageState>
        </view>
      </AppContent>
    </template>
  </AppPageShell>
</template>

<script setup>
import { computed, ref, onBeforeUnmount } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { waitForPaginationResult, waitForRefreshAnimation } from '@/shared/utils/refreshAnimation.js'
import AppIcon from '@/shared/ui/AppIcon/AppIcon.vue'
import StatusTag from '@/shared/ui/StatusTag/StatusTag.vue'
import { t } from '@/shared/i18n/index.js'
import '@/subPackages/account/i18n/register.js'
import AmountText from '@/shared/ui/AmountText/AmountText.vue'
import AppHeader from '@/shared/ui/AppHeader/AppHeader.vue'
import AppPageShell from '@/shared/ui/AppPageShell/AppPageShell.vue'
import AppContent from '@/shared/ui/AppContent/AppContent.vue'
import AppPageState from '@/shared/ui/AppPageState/AppPageState.vue'
import AppSvgIllustration from '@/shared/ui/AppSvgIllustration/AppSvgIllustration.vue'
import AppLoadMore from '@/shared/ui/AppLoadMore/AppLoadMore.vue'
import StatusTabBar from '@/shared/ui/StatusTabBar.vue'
import { PageStatus } from '@/shared/model/pageState.js'
import { getFundFlowList } from '../../api/settlement.js'
import { formatDateTime } from '../../../../shared/utils/format.js'

const filters = computed(() => [
  { label: t('account.fundFlow.all'), value: '' },
  { label: t('account.fundFlow.payments'), value: 'payment' },
  { label: t('account.fundFlow.topups'), value: 'recharge' },
  { label: t('account.fundFlow.refunds'), value: 'refund' },
  { label: t('account.fundFlow.transfers'), value: 'transfer' },
  { label: t('account.fundCenter.withdraw'), value: 'withdrawal' },
  { label: t('account.fundFlow.withdrawalReturn'), value: 'withdrawal_return' },
  { label: t('account.refundDetail.flow'), value: 'recharge_refund' },
  { label: t('account.fundFlow.repayment'), value: 'credit_repayment' },
])
const titleMap = computed(() => ({
  payment: t('account.fundFlow.orderPayment'),
  recharge: t('account.fundFlow.recharge'),
  refund: t('account.fundFlow.refund'),
  rebate: t('account.fundFlow.rebate'),
  transfer: t('account.fundFlow.transfers'),
  withdrawal: t('account.withdrawal.paidEntry'),
  withdrawal_return: t('account.fundFlow.withdrawalReturn'),
  recharge_refund: t('account.refundDetail.flow'),
  freeze: t('account.fundFlow.freeze'),
  unfreeze: t('account.fundFlow.unfreeze'),
  adjustment: t('account.fundFlow.adjustment'),
  credit_repayment: t('account.fundFlow.repayment'),
}))

const flows = ref([])
const expandedId = ref(null)
const currentType = ref('')
const pageState = ref(PageStatus.LOADING)
const loadFailure = ref(null)
const loadError = computed(() => loadFailure.value?.message
  || (loadFailure.value?.messageKey ? t(loadFailure.value.messageKey) : ''))
const pageNum = ref(1)
const pageSize = 20
const totalCount = ref(0)
const loadingMore = ref(false)
const isRefreshing = ref(false)
const loadMoreError = ref(false)
const hasMore = computed(() => flows.value.length < totalCount.value)
const loadMoreStatus = computed(() => {
  if (loadingMore.value) return 'loading'
  if (loadMoreError.value) return 'error'
  if (!hasMore.value) return 'no-more'
  return 'idle'
})

let paginationRequestId = 0
onLoad(resetAndLoad)
onBeforeUnmount(() => { paginationRequestId++ })

/** 重置原分页并读取资金流水，语言切换不调用本方法。 */
async function resetAndLoad() {
  expandedId.value = null
  loadingMore.value = false
  pageNum.value = 1
  flows.value = []
  pageState.value = PageStatus.LOADING
  loadFailure.value = null
  loadMoreError.value = false
  await fetchPage(false)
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
  if (!loadingMore.value && pageState.value !== PageStatus.LOADING) isRefreshing.value = false
}

/** 沿用原资金类型与页码，只本地化错误显示。 */
async function fetchPage(append) {
  const requestId = ++paginationRequestId
  try {
    const result = await waitForPaginationResult(getFundFlowList({
      pageNum: pageNum.value,
      pageSize,
      businessType: currentType.value,
    }), append)
    if (requestId !== paginationRequestId) return
    const items = result.items
    flows.value = append ? [...flows.value, ...items] : items
    totalCount.value = result.totalCount
    pageState.value = flows.value.length ? PageStatus.CONTENT : PageStatus.EMPTY
    loadMoreError.value = false
  } catch (error) {
    if (requestId !== paginationRequestId) return
    if (append) pageNum.value = Math.max(1, pageNum.value - 1)
    loadMoreError.value = Boolean(append)
    loadFailure.value = error?.message ? error : { messageKey: 'account.fundFlow.loadFailed' }
    pageState.value = flows.value.length ? PageStatus.CONTENT : PageStatus.ERROR
  }
}

async function loadMore() {
  if (!hasMore.value || loadingMore.value || pageState.value === PageStatus.LOADING) return
  loadingMore.value = true
  pageNum.value += 1
  const requestId = paginationRequestId + 1
  try { await fetchPage(true) } finally { if (requestId === paginationRequestId) loadingMore.value = false }
}

function changeFilter(value) {
  if (currentType.value === value) return
  currentType.value = value
  resetAndLoad()
}

/** 翻译既有资金业务类型标签，未知类型使用通用标题。 */
function businessTitle(type) { return titleMap.value[type] || t('account.fundFlow.change') }
/** 按原业务类型显示余额变动说明，不改变金额符号。 */
function businessDescription(type) {
  if (type === 'freeze') return t('account.fundFlow.freezeHint')
  if (type === 'unfreeze') return t('account.fundFlow.unfreezeHint')
  return t('account.fundFlow.changeHint')
}
function isFreezeEvent(item) {
  return item.businessType === 'freeze' || item.businessType === 'unfreeze'
}

/** 仅有补充信息的流水可以展开，使用服务端已有记录，不另发请求。 */
function hasDetails(item) {
  return Boolean(item.businessNo || item.remark || isFreezeEvent(item) ||
    item.cashBalanceDelta || item.promoPrincipalDelta || item.giftBalanceDelta ||
    item.debtDelta || item.debtAfter)
}

function toggleFlow(item) {
  if (!hasDetails(item)) return
  expandedId.value = expandedId.value === item.transactionId ? null : item.transactionId
}

/** 本金和赠送只列有变动的部分，欠款清零时仍保留还款后的零值。 */
function detailAmounts(item) {
  const rows = []
  function add(label, amount) {
    const sign = amount < 0 ? '−' : amount > 0 ? '+' : ''
    rows.push({ label, value: sign + '¥' + formatMoney(Math.abs(amount)) })
  }
  if (item.cashBalanceDelta) add('account.fundCenter.cash', item.cashBalanceDelta)
  if (item.promoPrincipalDelta) add('account.fundCenter.promo', item.promoPrincipalDelta)
  if (item.giftBalanceDelta) add('account.fundCenter.gift', item.giftBalanceDelta)
  if (item.debtDelta) add('account.fundFlow.debtDelta', item.debtDelta)
  if (item.debtDelta || item.debtAfter) {
    rows.push({ label: 'account.fundFlow.debtAfter', value: '¥' + formatMoney(item.debtAfter) })
  }
  return rows
}

function internalAmount(item) {
  if (item.businessType === 'credit_repayment') return Math.abs(item.debtDelta)
  if (isFreezeEvent(item)) return Math.abs(item.frozenDelta)
  return null
}
function amountClass(item) {
  if (internalAmount(item) !== null) return 'neutral'
  const value = item.balanceDelta - item.debtDelta
  return value > 0 ? 'positive' : value < 0 ? 'negative' : 'neutral'
}
function formatChange(item) {
  const amount = internalAmount(item)
  if (amount !== null) return '¥' + formatMoney(amount)
  const value = item.balanceDelta - item.debtDelta
  const prefix = value > 0 ? '+' : value < 0 ? '−' : ''
  return `${prefix}¥${formatMoney(Math.abs(value))}`
}
function formatMoney(value) {
  return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

</script>

<style lang="scss" scoped>
@use '@/shared/styles/disabledButton.scss' as disabled;
@import '../finance-flow.scss';

.flow-page { min-width: 0; }
.filter-panel {
  position: sticky;
  top: 0;
  z-index: 1;
  margin: -12px 0 0;
  padding: 8px 0 12px;
  background: var(--surface-page, #f4f5f8);
}
.filter-panel :deep(.status-tab-track) { padding: 0; }
.flow-card { padding: 0; }
.flow-trigger, .flow-trigger[disabled] {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 16px;
  align-items: center;
  column-gap: 8px;
  width: 100%;
  margin: 0;
  padding: 15px 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--type-body-color, #1b1c20);
  text-align: left;
  white-space: normal;
  line-height: 1.45;
  opacity: 1;
}
.flow-trigger::after { border: 0; }
.flow-pressed { opacity: .7; }
.flow-main { min-width: 0; }
.flow-heading, .flow-subline {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 2px 8px;
}
.flow-title, .flow-amount { line-height: 24px; }
.flow-title { flex: 1 1 96px; }
.flow-subline {
  margin-top: 4px;
  color: var(--type-secondary-color, #62666f);
  font-size: var(--type-body-small-size, 13px);
  line-height: var(--type-body-small-line-height, 20px);
}
.flow-amount, .flow-balance {
  flex: 0 0 auto;
  max-width: 100%;
  margin-left: auto;
}
.flow-balance { font-size: inherit; font-weight: 400; }
.flow-details {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 9px;
  margin-bottom: 14px;
  padding: 12px;
  border-radius: var(--radius-control, 10px);
  background: var(--surface-page, #f4f5f8);
}
.detail-line {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
  gap: 12px;
  color: var(--type-secondary-color, #62666f);
  font-size: var(--type-body-size, 14px);
  line-height: var(--type-body-line-height, 22px);
  overflow-wrap: anywhere;
}
.detail-value {
  min-width: 0;
  justify-self: end;
  text-align: right;
  color: var(--type-body-color, #1b1c20);
  font-size: inherit;
  font-weight: var(--font-weight-medium, 500);
  word-break: break-word;
}
@media (max-width: 420px) {
  .detail-copy { grid-template-columns: minmax(0, 1fr); gap: 2px; }
  .detail-copy .detail-value { justify-self: start; text-align: left; }
}
@media (max-width: 355px) {
  .flow-list { padding: 0 12px; }
  .flow-trigger { column-gap: 4px; }
}
@media (min-width: 700px) {
  .flow-list { padding: 0 22px; }
  .flow-trigger { padding: 18px 0; column-gap: 12px; }
  .flow-details { padding: 16px; }
}

// 流水卡片没有上下内边距。灰底上下各留 6px，保持原内容高度和金额列。
.flow-trigger[disabled] {
  @include disabled.inset-row;
  margin-top: 6px;
  margin-bottom: 6px;
  padding-top: 9px;
  padding-bottom: 9px;
}
@media (min-width: 700px) {
  .flow-trigger[disabled] { padding-top: 12px; padding-bottom: 12px; }
}
</style>
