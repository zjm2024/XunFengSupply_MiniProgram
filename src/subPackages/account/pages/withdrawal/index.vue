<template>
  <AppPageShell>
    <template #header><AppHeader :title="t(applyMode ? 'account.withdrawal.apply' : 'account.withdrawal.records')" :show-back="true" /></template>
    <template #content>
      <AppContent width-mode="standard" padding="12px var(--page-padding-x, 16px) 24px"
        :refresher-enabled="!applyMode" :refresher-triggered="refreshing" @refresherrefresh="refreshList"
        @refresherrestore="restore" @refresherabort="restore" @scrolltolower="loadMore">
        <view v-if="applyMode" class="finance-panel apply-panel">
          <text class="finance-title">{{ t('account.fundCenter.withdrawTo') }}</text>
          <button class="input-surface payee-picker" :disabled="busy" @tap="chooseCard">
            <view class="bank-mark"><AppIcon name="finance-bank-card" :size="20" color="#000000" /></view>
            <view class="picker-copy">
              <text>{{ selectedCard?.bankName || t('account.withdrawal.selectCard') }}</text>
              <text v-if="selectedCard" class="finance-meta">{{ selectedCard.accountHolder }} · <text class="card-tail">•••• {{ selectedCard.accountLast4 }}</text></text>
            </view>
            <AppIcon name="chevron-right" :size="16" color="#000000" />
          </button>
          <text class="finance-title">{{ t('account.withdrawal.amount') }}</text>
          <view class="input-surface amount-field">
            <text class="amount-prefix">¥</text>
            <FinanceAmountInput v-model="amount" prominent class="withdrawal-input" :disabled="busy"
              :label="t('account.withdrawal.amount')" :placeholder="t('account.withdrawal.amount')" />
            <AppButton size="sm" variant="ghost" :disabled="busy || !(selectedAccount?.availableCash > 0)" @tap="fillAvailable">
              {{ t('account.fundCenter.withdrawAll') }}
            </AppButton>
          </view>
          <view class="available-line">
            <text class="finance-meta">{{ t('account.withdrawal.availableCash') }}</text>
            <AmountText class="available-value" :text="money(selectedAccount?.availableCash)" />
          </view>
          <view v-if="selectedAccount" class="available-line">
            <text class="finance-meta">{{ t('account.withdrawal.rate') }}</text>
            <text class="available-value">{{ selectedAccount.feeRatePercent }}%</text>
          </view>
          <AppButton v-if="accountError" size="sm" variant="ghost" @tap="loadAccounts">
            {{ t('common.retry') }}
          </AppButton>
          <AppButton v-else block :loading="submitting" :disabled="busy || !selectedAccount" @tap="submit">{{ t('account.withdrawal.submit') }}</AppButton>
        </view>

        <template v-else>
          <view class="withdrawal-tools">
            <StatusTabBar :items="statusOptions" :model-value="statusIndex" max-width="100%" @change="changeStatus" />
          </view>
          <view class="finance-panel records-panel" :class="{ 'empty-data-surface': !loading && !error && !items.length }">
            <AppPageState v-if="loading && !items.length" state="loading" compact />
            <AppPageState v-else-if="error && !items.length" state="error" :description="error"
              :action-text="t('common.retry')" compact @retry="load()" />
            <AppPageState v-else-if="!items.length" state="empty" :title="t('account.withdrawal.empty')" compact>
              <template #illustration><AppSvgIllustration name="no-order" size="sm" /></template>
            </AppPageState>
            <view v-for="item in items" :key="item.withdrawalId" class="withdrawal-record">
              <button
                class="record-toggle"
                :aria-label="t('account.withdrawal.detail') + ' ' + money(item.amount)"
                @tap="openDetail(item.withdrawalId)"
              >
                <view class="record-copy">
                  <AmountText class="record-amount" :text="money(item.amount)" />
                  <text v-if="item.status !== 3" class="finance-meta">
                    {{ t(item.status === 2 ? 'account.withdrawal.paid' : 'account.withdrawal.expected') }} {{ money(item.payoutAmount) }}
                  </text>
                  <text v-if="item.returnedAmount > 0" class="finance-meta">
                    {{ t('account.withdrawal.returned') }} {{ money(item.returnedAmount) }}
                  </text>
                  <text class="finance-meta">{{ displayDate(item.createdAt) }}</text>
                </view>
                <view class="record-status">
                  <StatusTag variant="dot" :type="statusType(item.status)" :text="statusLabel(item.status)" />
                  <AppIcon name="chevron-right" :size="16" color="#000000" />
                </view>
              </button>
            </view>
            <AppLoadMore v-if="items.length" :status="moreStatus" @retry="loadMore" />
          </view>
        </template>
      </AppContent>
    </template>
  </AppPageShell>
</template>


<script setup>
import StatusTag from '@/shared/ui/StatusTag/StatusTag.vue'
import { computed, ref } from 'vue'
import { onLoad, onShow, onHide, onUnload } from '@dcloudio/uni-app'
import { t } from '@/shared/i18n/index.js'
import '@/subPackages/account/i18n/register.js'
import AppPageShell from '@/shared/ui/AppPageShell/AppPageShell.vue'
import AppHeader from '@/shared/ui/AppHeader/AppHeader.vue'
import AppContent from '@/shared/ui/AppContent/AppContent.vue'
import AppButton from '@/shared/ui/AppButton/AppButton.vue'
import AppPageState from '@/shared/ui/AppPageState/AppPageState.vue'
import AppSvgIllustration from '@/shared/ui/AppSvgIllustration/AppSvgIllustration.vue'
import AppLoadMore from '@/shared/ui/AppLoadMore/AppLoadMore.vue'
import FinanceAmountInput from '../../components/FinanceAmountInput.vue'
import AppIcon from '@/shared/ui/AppIcon/AppIcon.vue'
import StatusTabBar from '@/shared/ui/StatusTabBar.vue'
import AmountText from '@/shared/ui/AmountText/AmountText.vue'
import { routes } from '@/app/config/routes.js'
import { navigator } from '@/app/navigation/navigator.js'
import { formatDateTime } from '@/shared/utils/format.js'
import { createInvoiceRequestId } from '@/shared/api/invoice.js'
import { getWithdrawalAccounts, getWithdrawalList, applyWithdrawal } from '@/shared/api/withdrawal.js'
import { getDealerFinanceContext } from '@/shared/api/dealerFinance.js'
import { useWithdrawalList } from '../../composables/useWithdrawalList.js'
import { openAppDialog } from '@/shared/composables/useAppDialog.js'
import { withdrawalQuote } from '../../model/withdrawalFee.js'
import { formatFinanceAmount as money } from '../../model/financeDisplay.js'

const applyMode = ref(false)
const statusIndex = ref(0)
const statusOptions = computed(() => [
  { label: t('account.fundCenter.allStatuses'), value: 0, status: undefined },
  ...[0, 1, 2, 3].map(status => ({ label: statusLabel(status), value: status + 1, status })),
])
const { items, loading, error, refreshing, moreStatus, load, loadMore, refresh: refreshList, restore } =
  useWithdrawalList(params => getWithdrawalList({ ...params, status: statusOptions.value[statusIndex.value].status }))
const accounts = ref([])
const accountId = ref('')
const accountError = ref('')
const selectedAccount = computed(() => accounts.value.find(item => item.accountId === accountId.value))
const selectedCard = ref(null)
const amount = ref('')
const quote = computed(() => withdrawalQuote(amount.value, selectedAccount.value?.feeRatePercent))
const confirming = ref(false)
const submitting = ref(false)
const busy = computed(() => confirming.value || submitting.value)
let choosing = false
let lastRequest = null
let accountSequence = 0
function clearPaymentAccount() {
  accountSequence++
  accounts.value = []
  accountId.value = ''
}
onHide(clearPaymentAccount)
onUnload(clearPaymentAccount)

onLoad(options => { applyMode.value = options?.mode === 'apply' })
onShow(() => {
  choosing = false
  if (applyMode.value) loadAccounts()
  else load()
})

/** 按服务端默认资金账户匹配可提现本金账户。 */
async function loadAccounts() {
  const sequence = ++accountSequence
  accountError.value = ''
  accounts.value = []
  accountId.value = ''
  try {
    const [result, context] = await Promise.all([getWithdrawalAccounts(), getDealerFinanceContext()])
    if (sequence !== accountSequence) return
    accounts.value = result.filter(item => item.accountId === String(context.currentAccount?.accountId))
    accountId.value = accounts.value.length === 1 ? accounts.value[0].accountId : ''
    if (!selectedAccount.value) {
      accountError.value = t('account.withdrawal.defaultAccountUnavailable')
    } else if (!withdrawalQuote('100', selectedAccount.value.feeRatePercent)) {
      accounts.value = []
      accountError.value = t('account.withdrawal.rateError')
    }
  } catch {
    if (sequence !== accountSequence) return
    accounts.value = []
    accountError.value = t('account.withdrawal.loadFailed')
  }
  if (accountError.value) uni.showToast({ title: accountError.value, icon: 'none' })
  return selectedAccount.value
}

/** 按服务端状态筛选，刷新第一页。 */
function changeStatus(index) {
  if (!statusOptions.value[index] || index === statusIndex.value) return
  statusIndex.value = index
  items.value = []
  load()
}

/** 每次从本人申请重新获取打款进度和费用。 */
function openDetail(id) {
  return navigator.navigateTo(routes.account.withdrawalDetail(id))
}

/** 展示当前来源账户可提现金额。 */
function fillAvailable() {
  const cash = selectedAccount.value?.availableCash
  if (!busy.value && cash > 0) amount.value = cash.toFixed(2)
}

/** 用银行卡列表选择收款资料，返回后恢复草稿。 */
async function chooseCard() {
  if (choosing || busy.value) return
  choosing = true
  try {
    if (await navigator.navigateTo(routes.account.withdrawalBankCards({ selectMode: 1 }), {
      events: { withdrawalCardSelected: card => { selectedCard.value = card } },
    }) !== false) return
  } catch {
    uni.showToast({ title: t('account.withdrawal.chooseFailed'), icon: 'none' })
  }
  choosing = false
}

/** 每次只提示当前需处理的一项。 */
function notify(key) {
  uni.showToast({ title: t('account.withdrawal.' + key), icon: 'none' })
}

/** 先展示收款卡和费用快照，取消、切页或资料变化时不提交。 */
async function submit() {
  if (busy.value || choosing) return
  const account = selectedAccount.value
  const card = selectedCard.value
  const estimate = quote.value
  if (!account || !Number.isFinite(account.availableCash)) return notify('defaultAccountUnavailable')
  if (!card?.bankCardId) return notify('selectCard')
  if (!amount.value) return notify('enterAmount')
  if (!estimate) return notify('invalidAmount')
  if (estimate.payout <= 0) return notify('tooSmall')

  const draft = { accountId: account.accountId, bankCardId: card.bankCardId, amount: amount.value }
  const fingerprint = JSON.stringify(draft)
  const rate = account.feeRatePercent
  const sequence = accountSequence
  if (lastRequest?.fingerprint !== fingerprint && Number(draft.amount) > account.availableCash) {
    return notify('insufficient')
  }

  confirming.value = true
  try {
    uni.hideKeyboard()
    const confirmed = await openAppDialog({
      title: t('account.withdrawal.confirmTitle'),
      confirmText: t('account.withdrawal.confirm'),
      summary: { rows: [
        { label: t('account.withdrawal.expected'), value: money(estimate.payout), primary: true },
        { label: t('account.fundCenter.withdrawTo'), value: card.bankName + ' •••• ' + card.accountLast4 },
        { label: t('account.withdrawal.amount'), value: money(draft.amount) },
        { label: t('account.withdrawal.fee') + ' (' + rate + '%)', value: money(estimate.fee) },
      ] },
    })
    if (!confirmed || sequence !== accountSequence) return
    if (selectedAccount.value?.accountId !== draft.accountId || selectedCard.value?.bankCardId !== draft.bankCardId
      || amount.value !== draft.amount || selectedAccount.value?.feeRatePercent !== rate) {
      return notify('reconfirm')
    }
  } finally {
    confirming.value = false
  }

  // 同一资料重试保留原请求号，避免应答丢失后重复冻结本金。
  if (lastRequest?.fingerprint !== fingerprint) lastRequest = { fingerprint, id: createInvoiceRequestId() }
  submitting.value = true
  let id
  try {
    id = await applyWithdrawal({ ...draft, feeRatePercent: rate }, lastRequest.id)
  } catch {
    if (sequence === accountSequence) {
      const refreshed = await loadAccounts()
      if (!refreshed || refreshed !== selectedAccount.value) return
      if (refreshed.feeRatePercent !== rate) notify('rateChanged')
      else notify('submitFailed')
    }
    return
  } finally {
    submitting.value = false
  }

  lastRequest = null
  amount.value = ''
  if (sequence !== accountSequence) return
  uni.showToast({ title: t('account.withdrawal.submitted'), icon: 'success' })
  if (!id || await navigator.redirectTo(routes.account.withdrawalDetail(id)) === false) await navigator.back()
}

/** 状态文案与审核状态编码对应。 */
function statusType(status) { return ({ 0: 'warning', 1: 'info', 2: 'success', 3: 'error' })[status] || 'default' }

function statusLabel(status) { return t('account.withdrawal.status.' + ([0, 1, 2, 3].includes(status) ? status : 'unknown')) }

/** 申请与处理时间按设备时区显示。 */
function displayDate(value) { return formatDateTime(value, 'YYYY-MM-DD HH:mm') || '—' }
</script>

<style lang="scss" scoped>
@import './withdrawal.scss';

.apply-panel { display: grid; gap: 12px; grid-template-columns: minmax(0, 1fr); max-width: 660px; margin: 0 auto; }
.apply-panel > .finance-title { @include finance-heading; }
.apply-panel > .finance-title:not(:first-child) { margin-top: 12px; }
.input-surface { min-height: 52px; box-sizing: border-box; border-radius: var(--radius-control, 10px); background: var(--surface-page, #f4f5f8); }
.payee-picker { @include finance-silver; width: 100%; display: flex; align-items: center; gap: 10px; margin: 0; padding: 10px 12px; text-align: left; line-height: 1.45; }
.payee-picker::after, .record-toggle::after { border: 0; }
.picker-copy { display: grid; flex: 1; min-width: 0; gap: 5px; color: var(--type-body-color, #1b1c20); font-size: var(--type-body-size, 14px); overflow-wrap: anywhere; }
.amount-field { display: flex; align-items: center; gap: 6px; padding: 4px 6px 4px 12px; }
.withdrawal-input {
  flex: 1;
  min-width: 0;
  height: 44px;
}

.amount-prefix {
  font-size: var(--type-page-title-size, 20px);
  font-weight: var(--font-weight-semibold, 600);
}

.available-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 8px;
  min-width: 0;
  font-size: var(--type-body-size, 14px);
  line-height: var(--type-body-line-height, 22px);
}

.available-line .finance-meta {
  font-size: inherit;
  line-height: inherit;
}

.available-line .available-value {
  margin-left: auto;
  font-size: inherit;
  font-weight: var(--font-weight-medium, 500);
  font-variant-numeric: tabular-nums;
}

.amount-field:focus-within { outline: 2px solid var(--color-brand, #d7192d); outline-offset: -2px; }
.apply-panel > :last-child { margin-top: 5px; }
.withdrawal-tools { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
.withdrawal-tools > .status-tab-bar { flex: 1; min-width: 0; width: 0; }
.records-panel { padding: 0 16px; }
.withdrawal-record + .withdrawal-record { border-top: 1px solid var(--border-color, #eceef1); }
.record-toggle { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; min-height: 67px; margin: 0; padding: 10px 0; text-align: left; background: transparent; line-height: 1.45; }
.record-copy { display: grid; min-width: 0; flex: 1; gap: 3px; }
.record-amount { font-size: var(--type-money-size, 18px); font-weight: var(--font-weight-bold, 700); font-variant-numeric: tabular-nums; }
.record-status { display: flex; flex: none; align-items: center; gap: 6px; }
@media (max-width: 355px) {
  .record-status { gap: 3px; }

}
</style>
