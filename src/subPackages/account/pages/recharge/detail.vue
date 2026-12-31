<template>
  <AppPageShell>
    <template #header>
      <AppHeader :title="t('account.refundDetail.title')" :show-back="true" />
    </template>
    <template #content>
      <AppContent width-mode="standard" padding="12px var(--page-padding-x, 16px) 28px">
        <AppPageState
          :state="state"
          :description="errorText"
          @retry="reload"
          @action="reload"
        >
          <view v-if="record" class="finance-panel finance-detail">
            <view class="summary">
              <text class="finance-meta">{{ t('account.rechargeRecords.amount') }}</text>
              <AmountText class="total" :text="money(record.amount)" />
              <text class="status">{{ status }}</text>
            </view>
            <view v-for="row in rows" :key="row[0]" class="line">
              <text class="label">{{ row[0] }}</text>
              <text class="value" selectable>{{ row[1] }}</text>
            </view>
          </view>
          <view v-if="detail" class="actions">
            <AppButton
              v-if="detail.canApply"
              block
              variant="secondary"
              :disabled="busy"
              :loading="busy"
              @tap="applyRefund"
            >
              {{ t('account.refundDetail.apply') }}
            </AppButton>
            <text v-else-if="detail.blockedReason" class="finance-meta">{{ detail.blockedReason }}</text>
            <AppButton
              v-else-if="[1, 2].includes(detail.refundState)"
              block
              variant="secondary"
              :loading="busy"
              :disabled="busy"
              @tap="refreshProgress"
            >
              {{ t('account.refundDetail.refresh') }}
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
import '@/subPackages/account/i18n/register.js'
import { t } from '@/shared/i18n/index.js'
import { openAppDialog } from '@/shared/composables/useAppDialog.js'
import { PageStatus } from '@/shared/model/pageState.js'
import { formatDateTime } from '@/shared/utils/format.js'
import AppPageShell from '@/shared/ui/AppPageShell/AppPageShell.vue'
import AppHeader from '@/shared/ui/AppHeader/AppHeader.vue'
import AppButton from '@/shared/ui/AppButton/AppButton.vue'
import AppContent from '@/shared/ui/AppContent/AppContent.vue'
import AppPageState from '@/shared/ui/AppPageState/AppPageState.vue'
import AmountText from '@/shared/ui/AmountText/AmountText.vue'
import { formatFinanceAmount as money } from '../../model/financeDisplay.js'
import { getRechargeDetail, applyRechargeRefund } from '../../api/settlement.js'

const state = ref(PageStatus.LOADING)
const detail = ref(null)
const record = computed(() => detail.value?.record)
const busy = ref(false)
const errorText = ref('')
let rechargeNo = ''
let sequence = 0

const status = computed(() => {
  const row = record.value
  if (!row) return ''
  if (detail.value.refundState) return t('account.refundDetail.state' + detail.value.refundState)
  if (row.payMethod === 'offline' && row.status === 3) return t('account.recharge.rejectedTransfer')
  if (row.status === 6) return t('account.recharge.pendingAudit')
  if (row.status === 2) return t('account.fundCenter.rechargeStatus.2')
  if (row.status === 3) return t('account.rechargeRecords.creditException')
  if (row.status === 4) return t('account.refundDetail.closed')
  return t('account.rechargeRecords.creditProcessing')
})

const rows = computed(() => {
  const row = record.value
  if (!row) return []
  const gift = row.bonusAmount
  const channel = {
    sqb_alipay: 'refundDetail.alipay',
    sqb_wechat: 'refundDetail.wechat',
    sqb_h5: 'refundDetail.h5',
    wechat_native: 'recharge.wechatNative',
    wechat: 'rechargeRecords.wechat',
    alipay: 'rechargeRecords.alipay',
    offline: 'rechargeRecords.offline',
  }[row.payMethod] || 'rechargeRecords.fallback'
  const lines = []
  if (gift > 0) {
    lines.push([t('account.refundDetail.bonus'), money(gift)])
    if (row.status === 2) lines.push([t('account.refundDetail.credited'), money(row.amount + gift)])
  }
  if (detail.value.refundState === 3) {
    lines.push([t('account.refundDetail.returned'), money(row.amount)])
    if (gift > 0) lines.push([t('account.refundDetail.reclaimed'), money(gift)])
  }
  if (row.repaidAmount > 0) lines.push([t('account.rechargeRecords.repaid'), money(row.repaidAmount)])
  if (row.remainingCash != null && !gift) {
    lines.push([t('account.rechargeRecords.remainingCash'), money(row.remainingCash)])
  }
  lines.push([t('account.refundDetail.method'), t('account.' + channel)])
  lines.push([t('account.rechargeRecords.account'), t('account.rechargeRecords.accountRef', { id: row.accountId })])
  lines.push([t('account.rechargeRecords.number'), row.rechargeNo])
  if (row.transactionId) lines.push([t('account.rechargeRecords.transaction'), row.transactionId])
  if (row.createdAt) lines.push([t('account.refundDetail.created'), formatDateTime(row.createdAt)])
  if (row.completedAt) lines.push([t('account.rechargeRecords.completedAt'), formatDateTime(row.completedAt)])
  if (detail.value.refundedAt && detail.value.refundState === 3) {
    lines.push([t('account.refundDetail.refundedAt'), formatDateTime(detail.value.refundedAt)])
  }
  if (row.auditRemark || row.failureMessage) {
    lines.push([t('account.refundDetail.reason'), row.auditRemark || row.failureMessage])
  }
  if (row.payMethod === 'offline' && row.status === 3) {
    lines.push([t('account.rechargeRecords.offline'), t('account.recharge.resubmitTransfer')])
  }
  return lines
})

onLoad(query => {
  rechargeNo = String(query?.rechargeNo || '')
})
onShow(reload)
onHide(clear)
onUnload(clear)

function clear() {
  sequence++
  detail.value = null
  busy.value = false
}

/** 仅按钮可触发渠道查询，重复点击和跨页迟到结果均不推进。 */
async function refreshProgress() {
  if (busy.value || !detail.value) return
  if (detail.value.refundState !== 2) return reload()
  const current = ++sequence
  busy.value = true
  try {
    const result = await getRechargeDetail(rechargeNo, true)
    if (current === sequence) detail.value = result
  } catch {
    if (current === sequence) uni.showToast({ title: t('account.refundDetail.check'), icon: 'none' })
  } finally {
    if (current === sequence) busy.value = false
  }
}

async function reload() {
  const current = ++sequence
  state.value = PageStatus.LOADING
  detail.value = null
  errorText.value = ''
  try {
    const result = await getRechargeDetail(rechargeNo)
    if (current !== sequence) return
    detail.value = result
    state.value = PageStatus.CONTENT
  } catch (error) {
    if (current !== sequence) return
    errorText.value = error?.message || t('account.rechargeRecords.loadFailed')
    state.value = PageStatus.ERROR
  }
}

async function applyRefund() {
  const original = detail.value
  if (busy.value || !original?.canApply) return
  const current = sequence
  busy.value = true
  const { amount, bonusAmount } = original.record
  const description = original.refundState === 1
    ? 'account.refundDetail.resume'
    : bonusAmount > 0 ? 'account.refundDetail.withGift' : 'account.refundDetail.cash'
  try {
    const confirmed = await openAppDialog({
      title: t('account.refundDetail.apply'),
      description: t(description, {
        amount: money(amount),
        gift: money(bonusAmount),
        total: money(amount + bonusAmount),
      }),
      confirmText: t('account.refundDetail.confirm'),
      cancelText: t('common.cancel'),
    })
    if (!confirmed || sequence !== current) return
    await applyRechargeRefund(rechargeNo, original.revision)
  } catch (error) {
    if (current === sequence) {
      uni.showToast({ title: error?.message || t('account.refundDetail.check'), icon: 'none' })
    }
  } finally {
    if (current === sequence) busy.value = false
  }
  if (current === sequence) await reload()
}
</script>

<style lang="scss" scoped>
@import '../finance-detail.scss';

.actions {
  max-width: 660px;
  margin: 16px auto 0;
  text-align: center;
}
</style>
