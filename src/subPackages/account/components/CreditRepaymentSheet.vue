<template>
  <ConfirmPopup v-model="shown" :title="t('financeTodos.repay')" :show-confirm="!loading && accounts.length > 0"
    :confirm-text="t(command ? 'financeTodos.retryRepay' : 'account.billing.confirmRepay')" :confirm-disabled="submitting"
    :dismiss-disabled="submitting" :close-on-overlay="!submitting" @confirm="submit">
    <text v-if="loading" class="sheet-loading">{{ t('common.loading') }}</text>
    <view v-else class="repayment-form">
      <view v-if="accounts.length" class="account-options">
        <button v-for="account in accounts" :key="account.accountId" class="account-option"
          :class="{ 'account-option--selected': account.accountId === selectedId }" :disabled="submitting || !!command"
          :aria-pressed="account.accountId === selectedId" @tap="selectAccount(account)">
          <text class="account-name">{{ account.accountName || account.realName || account.username }}</text>
          <text class="account-balance">{{ t('financeTodos.accountBalance', { amount: money(account.availableBalance) }) }}</text>
        </button>
      </view>
      <view v-if="accounts.length" class="repayment-amount">
        <text class="field-label">{{ t('financeTodos.repayAmount') }}</text>
        <view class="amount-input"><text>¥</text><input v-model="amount" type="digit" maxlength="15" :disabled="submitting || !!command" :aria-label="t('financeTodos.repayAmount')" /></view>
        <text class="amount-limit">{{ t('financeTodos.repayMax', { amount: money(maxAmount) }) }}</text>
        <text class="repayment-order">{{ t('financeTodos.repayOrder') }}</text>
      </view>
      <text v-if="error" class="repayment-error" role="alert">{{ error }}</text>
    </view>
  </ConfirmPopup>
</template>
<script setup>
import { ref, computed, watch, onScopeDispose } from 'vue'
import { onHide, onShow } from '@dcloudio/uni-app'
import { t, getLocale } from '@/shared/i18n/index.js'
import '@/subPackages/account/i18n/register.js'
import '@/shared/i18n/financeTodos.js'
import ConfirmPopup from '@/shared/ui/ConfirmPopup/ConfirmPopup.vue'
import { useUserStore } from '@/shared/session/userStore.js'
import { getDealerFinanceContext, repayDealerCreditFromBalance } from '@/shared/api/dealerFinance.js'
import { invalidateFinanceTodos } from '@/shared/api/financeTodos.js'

const emit = defineEmits(['success'])
const user = useUserStore()
const shown = ref(false), loading = ref(false), submitting = ref(false), error = ref('')
const accounts = ref([]), selectedId = ref(null), amount = ref(''), usedAmount = ref(0), command = ref(null)
let generation = 0, active = true
const identity = () => JSON.stringify([user.token, user.userId, user.dealerId, user.hasPermission('BALANCE_VIEW'), user.hasPermission('COMBINATION_PAY_PARTICIPATE')])
const selected = computed(() => accounts.value.find(account => account.accountId === selectedId.value))
const maxAmount = computed(() => Math.max(0, Math.min(Number(selected.value?.availableBalance || 0), usedAmount.value)))
function money(value) { return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }

/** 仅用户主动打开才读取资金上下文，避免列表预加载账户；在途打开合并。 */
async function open() {
  if (submitting.value || !active || !user.token || !user.hasPermission('BALANCE_VIEW') || !user.hasPermission('COMBINATION_PAY_PARTICIPATE')) return
  shown.value = true
  if (loading.value || command.value) return
  const own = ++generation, key = identity()
  loading.value = true; error.value = ''; accounts.value = []
  try {
    const context = await getDealerFinanceContext()
    if (own !== generation || key !== identity() || !active) return
    usedAmount.value = Number(context.credit?.usedAmount || 0)
    accounts.value = (context.accounts || []).filter(a => a.accountStatus === 1 && a.financeStatus === 1 && a.canParticipateCombinationPay && Number(a.availableBalance) > 0)
    if (usedAmount.value <= 0) { accounts.value = []; error.value = t('financeTodos.noCredit'); return }
    if (!accounts.value.length) { error.value = t('account.billing.noAccount'); return }
    selectAccount(accounts.value[0])
  } catch (failure) {
    if (own === generation && key === identity() && active) error.value = failure?.message || t('account.billing.loadFailed')
  } finally { if (own === generation) loading.value = false }
}
function selectAccount(account) {
  if (submitting.value || command.value) return
  selectedId.value = account.accountId
  amount.value = Math.min(Number(account.availableBalance), usedAmount.value).toFixed(2)
  error.value = ''
}
/** 同一待确认请求始终重试原账户/金额/幂等键；资金授权和旧账期分配仍由原服务端决定。 */
async function submit() {
  if (submitting.value || !active || !shown.value || !selected.value || !user.token || !user.hasPermission('BALANCE_VIEW') || !user.hasPermission('COMBINATION_PAY_PARTICIPATE')) return
  if (!command.value) {
    if (!/^\d+(\.\d{1,2})?$/.test(amount.value) || Number(amount.value) <= 0) { error.value = t('financeTodos.amountInvalid'); return }
    if (Number(amount.value) > maxAmount.value) { error.value = t('financeTodos.amountExceeded'); return }
    command.value = { accountCustomerId: selected.value.accountCustomerId, fundAccountCode: selected.value.fundAccountCode,
      amount: Number(amount.value), clientRequestId: 'credit-repay-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10) }
  }
  const own = generation, key = identity(), snapshot = command.value
  submitting.value = true; error.value = ''
  try {
    await repayDealerCreditFromBalance(snapshot)
    if (own !== generation || key !== identity()) return
    invalidateFinanceTodos(); command.value = null; shown.value = false
    if (active) emit('success')
  } catch (failure) {
    if (own !== generation || key !== identity()) return
    error.value = failure?.message || t('financeTodos.repayError')
    // 明确的业务拒绝没有本次成功事实，允许修改；网络/服务故障保持原命令供重试。
    if (['business', 'permission', 'frozen'].includes(failure?.kind) && (!failure.httpStatus || failure.httpStatus < 500)) command.value = null
  } finally { if (own === generation) submitting.value = false }
}
watch(identity, () => { generation++; shown.value = false; loading.value = false; submitting.value = false; command.value = null; accounts.value = [] })
watch(() => getLocale(), () => { if (!submitting.value) { shown.value = false; error.value = '' } })
onHide(() => { active = false; shown.value = false; if (loading.value) { generation++; loading.value = false } })
onShow(() => { active = true })
onScopeDispose(() => { generation++; active = false })
defineExpose({ open })
</script>
<style scoped>
.repayment-form { width: 100%; grid-template-columns: minmax(0, 1fr); min-width: 0; display: grid; gap: 20px; }
.account-options { grid-template-columns: minmax(0, 1fr); min-width: 0; display: grid; gap: 8px; }
.account-option { width: 100%; min-width: 0; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px 12px; min-height: 52px; margin: 0; padding: 12px; border: 1px solid transparent; border-radius: var(--radius-control, 10px); background: var(--surface-page, #F4F5F8); text-align: start; line-height: 20px; }
.account-option::after { border: 0; }
.account-option--selected { border-color: var(--color-brand, #D7192D); }
.account-name { flex: 1 1 90px; min-width: 0; overflow-wrap: anywhere; color: var(--text-primary, #252830); font-size: var(--type-body-size, 14px); font-weight: 600; }
.account-balance { flex: 1 1 140px; min-width: 0; text-align: end; white-space: normal; overflow-wrap: anywhere; }
.account-balance, .amount-limit, .repayment-order, .sheet-loading { color: var(--text-secondary, #6C7078); font-size: var(--type-body-small-size, 13px); line-height: 20px; }
.field-label, .amount-limit, .repayment-order { display: block; }
.field-label { font-size: var(--type-body-size, 14px); }
.repayment-amount { min-width: 0; }
.amount-input { width: 100%; min-width: 0; display: flex; align-items: center; min-height: 56px; gap: 8px; margin: 8px 0; border-bottom: 1px solid var(--border-color, #ECEEF1); font-size: var(--type-heading-size, 24px); font-weight: 600; }
.amount-input input { width: 0; flex: 1 1 0; min-width: 0; height: 48px; border: 0; background: transparent; font-size: inherit; font-weight: inherit; }
.amount-input input:focus-visible { outline: 2px solid var(--color-brand, #D7192D); outline-offset: 2px; }
.repayment-order { margin-top: 12px; }
.repayment-error { color: var(--color-brand, #D7192D); font-size: var(--type-body-small-size, 13px); line-height: 20px; }
</style>
