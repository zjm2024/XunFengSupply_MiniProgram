<template>
  <AppPageShell>
    <template #header>
      <AppHeader :title="t('account.withdrawal.detail')" :show-back="true" />
    </template>
    <template #content>
      <AppContent width-mode="standard" padding="12px var(--page-padding-x, 16px) 28px">
        <AppPageState
          :state="state"
          :description="error"
          :action-text="t('common.retry')"
          @retry="reload"
          @action="reload"
        >
          <view v-if="record" class="finance-panel finance-detail">
            <view class="summary">
              <text class="finance-meta">{{ t(headline) }}</text>
              <AmountText class="total" :text="money(record.status === 3 ? record.amount : record.payoutAmount)" />
              <text class="status">{{ status }}</text>
            </view>
            <view v-for="row in lines" :key="row[0]" class="line">
              <text class="label">{{ row[0] }}</text>
              <text class="value" selectable>{{ row[1] }}</text>
            </view>
            <AppButton v-if="record.hasReceipt" block variant="ghost" @tap="preview">
              {{ t('account.withdrawal.receipt') }}
            </AppButton>
          </view>
        </AppPageState>
      </AppContent>
    </template>
  </AppPageShell>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad, onShow, onHide, onUnload } from '@dcloudio/uni-app'
import { routes } from '@/app/config/routes.js'
import { navigator } from '@/app/navigation/navigator.js'
import '@/subPackages/account/i18n/register.js'
import { t } from '@/shared/i18n/index.js'
import { PageStatus } from '@/shared/model/pageState.js'
import { getWithdrawalList } from '@/shared/api/withdrawal.js'
import { formatDateTime } from '@/shared/utils/format.js'
import AppPageShell from '@/shared/ui/AppPageShell/AppPageShell.vue'
import AppHeader from '@/shared/ui/AppHeader/AppHeader.vue'
import AppContent from '@/shared/ui/AppContent/AppContent.vue'
import AppPageState from '@/shared/ui/AppPageState/AppPageState.vue'
import AppButton from '@/shared/ui/AppButton/AppButton.vue'
import AmountText from '@/shared/ui/AmountText/AmountText.vue'
import { formatFinanceAmount as money } from '../../model/financeDisplay.js'

const state = ref(PageStatus.LOADING)
const record = ref(null)
const error = ref('')
let id = ''
let sequence = 0

const headline = computed(() => {
  if (record.value?.status === 3) return 'account.withdrawal.amount'
  return record.value?.status === 2 ? 'account.withdrawal.paid' : 'account.withdrawal.expected'
})
const status = computed(() => {
  const code = record.value?.status
  return code === 3 ? t('account.withdrawal.noCharge') : t('account.withdrawal.status.' + code)
})

const lines = computed(() => {
  const row = record.value
  if (!row) return []
  const result = []
  if (row.status !== 3) result.push([t('account.withdrawal.amount'), money(row.amount)])
  result.push([t('account.withdrawal.rate'), row.feeRatePercent + '%'])
  result.push([t('account.withdrawal.fee'), money(row.status === 3 ? 0 : row.feeAmount)])
  if (row.status < 2) result.push([t('account.withdrawal.held'), money(row.heldAmount)])
  if (row.shortfall > 0) result.push([t('account.withdrawal.shortfall'), money(row.shortfall)])
  if (row.returnedAmount > 0) result.push([t('account.withdrawal.returned'), money(row.returnedAmount)])
  result.push(
    [t('account.withdrawal.sourceAccount'), row.accountName],
    [t('account.fundCenter.withdrawTo'), row.bankName + ' · •••• ' + row.accountLast4],
    [t('account.fundCenter.withdrawalNumber'), row.withdrawalNo],
    [t('account.fundCenter.appliedAt'), formatDateTime(row.createdAt, 'YYYY-MM-DD HH:mm') || '—'],
  )
  if (row.auditedAt) result.push([t('account.fundCenter.processedAt'), formatDateTime(row.auditedAt, 'YYYY-MM-DD HH:mm') || '—'])
  if (row.auditRemark) result.push([t('account.fundCenter.auditRemark'), row.auditRemark])
  return result
})

onLoad(query => { id = String(query?.withdrawalId || '') })
onShow(reload)
onHide(clear)
onUnload(clear)

function clear() {
  sequence++
  record.value = null
  error.value = ''
}

/** 详情只读取登录主体的一张申请。离开后丢弃迟到应答，返回时刷新打款和退票状态。 */
async function reload() {
  const current = ++sequence
  state.value = PageStatus.LOADING
  record.value = null
  error.value = ''
  try {
    if (!/^[1-9]\d{0,18}$/.test(id)) throw Error(t('account.withdrawal.unavailable'))
    const { items } = await getWithdrawalList({ pageNum: 1, pageSize: 1, withdrawalId: id })
    if (current !== sequence) return
    const row = items[0]
    if (row?.withdrawalId !== id || ![0, 1, 2, 3].includes(row.status)
      || ![row.feeRatePercent, row.feeAmount, row.payoutAmount].every(Number.isFinite)) {
      throw Error(t('account.withdrawal.unavailable'))
    }
    record.value = row
    state.value = PageStatus.CONTENT
  } catch (failure) {
    if (current !== sequence) return
    error.value = failure?.message || t('account.withdrawal.loadFailed')
    state.value = PageStatus.ERROR
  }
}

function preview() {
  if (record.value?.hasReceipt) navigator.navigateTo(routes.account.withdrawalReceiptPreview(id))
}
</script>

<style lang="scss" scoped>
@import '../finance-detail.scss';
</style>
