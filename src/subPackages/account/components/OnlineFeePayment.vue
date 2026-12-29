<template>
  <view class="online-fee" :class="{ 'is-paid': paid }">
    <AppPageState :state="state" :description="error" :show-description="!!error"
      :action-text="t('common.retry')" @retry="refresh" @action="refresh">
      <template #skeleton><view class="payment-skeleton" role="status"><text>{{ t('common.loading') }}</text></view></template>
      <AppCard v-if="payment" padding="md" class="payment-card" :class="{ 'success-card': paid }">
        <template v-if="paid">
          <view class="success-result" role="status" aria-live="polite">
            <view class="success-icon" aria-hidden="true"><AppIcon name="check" :size="40" color="#FFFFFF" /></view>
            <text class="success-title">{{ t('expressFee.paySuccess') }}</text>
          </view>
          <view class="success-total">
            <text class="success-currency">¥</text>
            <AmountText class="success-amount" :text="Number(payment.amount).toFixed(2)" />
          </view>
          <view class="success-details">
            <text class="field-label">{{ t('expressFee.tracking') }}</text>
            <text class="tracking">{{ payment.trackingNo }}</text>
          </view>
          <AppButton block @tap="navigator.back()">{{ t('expressFee.done') }}</AppButton>
        </template>
        <template v-else>
          <view class="payment-summary">
            <AmountText class="amount" :text="'¥' + Number(payment.amount).toFixed(2)" />
            <view class="payment-reference">
              <text class="field-label">{{ t('expressFee.tracking') }}</text>
              <text class="tracking">{{ payment.trackingNo }}</text>
            </view>
          </view>
        <StatusTag v-if="payment.feeStatus === 5" type="info" :text="t('expressFee.cancelled')" />
        <view v-else-if="payment.cancelPending" role="status"><text>{{ t('expressFee.cancelling') }}</text></view>
        <template v-else-if="payment.feeStatus === 1">
          <view v-if="matrix.length" class="qr"><AppQrCode :matrix="matrix" :size="224" /></view>
          <text v-if="pending" class="status" role="status">{{ t('expressFee.confirming') }}</text>
          <text v-if="error" class="error" role="alert">{{ error }}</text>
          <template v-if="!pending">
            <view v-if="channels.length" class="fee-methods">
              <AppButton v-for="channel in channels" :key="channel.code" block variant="secondary"
                :disabled="busy" :loading="busy && lastPaymentMethod?.code === channel.code" @tap="pay(channel)">
                <AppIcon :name="channel.icon || 'pay-cash'" :size="28" use-original-color />
                <text class="fee-channel-title">{{ channel.title }}</text>
                <AppIcon v-if="!busy" name="chevron-right" :size="16" />
              </AppButton>
            </view>
            <text v-if="!channels.length" class="error">{{ t('expressFee.noChannel') }}</text>
          </template>
          <AppButton v-if="pending && payment.clientAction?.type !== 'qr_code' && paymentActionReady(payment.clientAction)" block :disabled="busy || requestingPayment" @tap="resumePayment(payment)">{{ t('expressFee.continuePayment') }}</AppButton>
          <AppButton v-if="pending" block variant="secondary" :disabled="busy" @tap="refresh">{{ t('expressFee.checkResult') }}</AppButton>
          <AppButton v-if="pending" block variant="ghost" :disabled="busy" @tap="closePayment">{{ t('expressFee.closePayment') }}</AppButton>
        </template>
        <StatusTag v-else type="warning" :text="t('expressFee.statusUnavailable')" />
        </template>
      </AppCard>
    </AppPageState>
    <OnlinePaymentStatusPopup v-model="onlineFeedbackVisible" :phase="paid ? 'paid' : pending ? 'unknown' : 'error'" :error="onlineFeedbackError" :amount="payment?.amount" :has-intent="pending" :can-check="pending" :can-retry="!pending && Boolean(lastPaymentMethod)" :checking="busy" @retry="retryOnlinePayment" @check="refresh" />
  </view>
</template>
<script setup>
import { computed, ref, onBeforeUnmount, watch } from 'vue'
import { onShow, onHide } from '@dcloudio/uni-app'
import { useUserStore } from '@/shared/session/userStore.js'
import { t, getLocale } from '@/shared/i18n/index.js'
import '@/shared/i18n/expressFee.js'
import { invalidateFinanceTodos } from '@/shared/api/financeTodos.js'
import { queryExpressFeeOnline, createExpressFeeOnline, closeExpressFeeOnline } from '@/shared/api/expressFee.js'
import { createOnlineFeePayment } from '../model/onlineFeePayment.js'
import OnlinePaymentStatusPopup from '@/shared/payments/OnlinePaymentStatusPopup.vue'
import { paymentFailureMessage } from '@/shared/payments/paymentFeedback.js'
import { ensurePaymentAvailable, executePaymentAction, paymentActionReady, normalizePaymentPlatform } from '@/shared/payments/paymentClient.js'
import { normalizePaymentMethods } from '@/shared/api/paymentOptions.js'
import { createQrMatrix } from '@/shared/utils/qrMatrix.js'
import { PageStatus } from '@/shared/model/pageState.js'
import AppCard from '@/shared/ui/AppCard/AppCard.vue'
import AppButton from '@/shared/ui/AppButton/AppButton.vue'
import AppPageState from '@/shared/ui/AppPageState/AppPageState.vue'
import AppQrCode from '@/shared/ui/AppQrCode/AppQrCode.vue'
import AmountText from '@/shared/ui/AmountText/AmountText.vue'
import AppIcon from '@/shared/ui/AppIcon/AppIcon.vue'
import { navigator } from '@/app/navigation/navigator.js'
import StatusTag from '@/shared/ui/StatusTag/StatusTag.vue'
const props = defineProps({ feeId: { type: Number, required: true } })
const payment = ref(null)
const state = ref(PageStatus.LOADING)
const error = ref('')
const busy = ref(false)
const requestingPayment = ref(false)
const onlineFeedbackVisible = ref(false), onlineFeedbackError = ref(null), lastPaymentMethod = ref(null)
const matrix = ref([])
const uniPlatform = normalizePaymentPlatform(uni.getSystemInfoSync().uniPlatform)
const user = useUserStore()
let timer = null
let visible = true
let polls = 0
let generation = 0
let paymentAttempt = 0
let querying = false
let lastCode = ''
const paid = computed(() => payment.value?.feeStatus === 2)
const pending = computed(() => !paid.value && !!payment.value?.paymentNo && [0, 1, 5].includes(payment.value?.paymentStatus))
const channels = computed(() => normalizePaymentMethods(payment.value?.methods || [], uniPlatform).map(method => ({ ...method, title: getLocale() === 'en-US' ? method.nameEn || method.name : method.name })))
const model = createOnlineFeePayment({
  read: () => queryExpressFeeOnline(props.feeId),
  create: (version, channel) => createExpressFeeOnline(props.feeId, version, channel),
  close: () => closeExpressFeeOnline(props.feeId),
  apply(result) {
    // 仅已确认的付款/取消事实改变待办；SDK回调和轮询本身不视为付款成功。
    if ((result.feeStatus === 2 || result.feeStatus === 5 || result.cancelPending)
      && (payment.value?.feeStatus !== result.feeStatus || payment.value?.cancelPending !== result.cancelPending)) invalidateFinanceTodos()
    payment.value = result
    const code = !paid.value && !result.cancelPending && result.feeStatus !== 5 && ![2, 3].includes(result.paymentStatus) ? result.clientAction?.type === 'qr_code' && (!lastPaymentMethod.value || lastPaymentMethod.value.action === 'qr_code') ? result.clientAction.codeUrl || '' : '' : ''
    if (code !== lastCode) { lastCode = code; matrix.value = code ? createQrMatrix(code) : [] }
    state.value = PageStatus.CONTENT
    schedule()
  },
})
function schedule() {
  clearTimeout(timer)
  if (visible && (pending.value || payment.value?.cancelPending) && payment.value?.feeStatus !== 5 && polls < 60) timer = setTimeout(() => { polls++; refresh(true) }, Math.min(15000, polls < 4 ? 3000 : polls < 10 ? 5000 : polls < 20 ? 10000 : 15000))
}
async function run(action, silent = false) {
  if (querying || !visible) return
  querying = true
  if (!silent) { busy.value = true; error.value = '' }
  const current = generation
  try { return await action() }
  catch (e) {
    if (visible && generation === current) {
      error.value = paymentFailureMessage(e, t)
      // 后台查询保留原单和现有页面，不因短暂故障反复打断客户。
      if (!silent && lastPaymentMethod.value && lastPaymentMethod.value.action !== 'qr_code') {
        onlineFeedbackError.value = e
        onlineFeedbackVisible.value = true
      }
      if (!payment.value) state.value = PageStatus.ERROR
    }
  } finally { if (generation === current) { querying = false; busy.value = false; schedule() } }
}
function refresh(silent = false) { return run(() => model.query(), silent === true) }
async function pay(method) {
  if (busy.value || !channels.value.some(item => item.code === method.code)) return
  const current = generation
  lastPaymentMethod.value = method
  try { await ensurePaymentAvailable(method, t('expressFee.paymentUnavailable')) }
  catch (failure) { if (visible && generation === current) { onlineFeedbackError.value = failure; onlineFeedbackVisible.value = true; error.value = paymentFailureMessage(failure, t) }; return }
  if (!visible || generation !== current || !channels.value.some(item => item.code === method.code)) return
  const result = await run(() => model.pay(payment.value.version, method.code))
  if (!visible || generation !== current) return
  resumePayment(result, method.action)
}

async function resumePayment(result, expectedType) {
  if (requestingPayment.value || !visible || !paymentActionReady(result?.clientAction)) return
  const current = generation
  const attempt = ++paymentAttempt
  requestingPayment.value = true
  const isCurrent = () => visible && attempt === paymentAttempt && generation === current
  try {
    await executePaymentAction(result.clientAction, {
      expectedType,
      invalidMessage: t('expressFee.paymentInvalid'),
      unavailableMessage: t('expressFee.paymentUnavailable'),
      isCurrent,
    })
  } catch (failure) {
    if (isCurrent() && !/cancel/i.test(String(failure?.errMsg || failure?.message || '')))
      { error.value = paymentFailureMessage(failure, t); onlineFeedbackError.value = failure; onlineFeedbackVisible.value = true }
  } finally {
    if (attempt === paymentAttempt && generation === current) {
      requestingPayment.value = false
      if (visible) refresh()
    }
  }
}

function retryOnlinePayment() { onlineFeedbackVisible.value = false; if (lastPaymentMethod.value) return pay(lastPaymentMethod.value) }
function closePayment() { return run(() => model.close()) }
function suspend() {
  visible = false
  onlineFeedbackVisible.value = false
  generation++
  paymentAttempt++
  requestingPayment.value = false
  clearTimeout(timer)
  model.suspend()
  busy.value = false
  querying = false
}
function resume() {
  if (!user.token || props.feeId <= 0) {
    error.value = t('expressFee.loadFailed'); state.value = PageStatus.ERROR
    return
  }
  if (!visible) { visible = true; generation++; polls = 0; model.resume() }
  if (!querying) refresh(!!payment.value)
}
function reset() {
  onlineFeedbackVisible.value = false; onlineFeedbackError.value = null; lastPaymentMethod.value = null
  paymentAttempt++
  requestingPayment.value = false
  generation++; clearTimeout(timer); model.suspend(); querying = false; busy.value = false
  payment.value = null; matrix.value = []; lastCode = ''; polls = 0
  state.value = PageStatus.LOADING
  if (visible) { model.resume(); resume() }
}
watch(() => props.feeId, reset, { immediate: true })
watch(() => JSON.stringify([!!user.token, user.userId, user.dealerId, user.permissions]), reset)
onShow(resume)
onHide(suspend)
onBeforeUnmount(suspend)

/** 下拉只查询已有费用状态，唤起渠道和关闭付款期间不发起新查询。 */
function refreshStatus() {
  if (visible && user.token && !busy.value && !requestingPayment.value && !onlineFeedbackVisible.value) return refresh()
}
defineExpose({ refreshStatus })
</script>
<style scoped lang="scss">
@use '@/shared/styles/disabledButton.scss' as disabled;
@import '@/shared/payments/payment-choice.scss';

.online-fee .fee-methods :deep(.app-button) { @include payment-row; }
.fee-methods :deep(.app-button + .app-button) { border-top: 1px solid var(--border-light, #eef0f3); }
.fee-methods :deep(.loading-dot) { order: 1; margin: 0 5px; }
.fee-channel-title { flex: 1; min-width: 0; margin: 0 10px; }
.online-fee :deep(.app-button[disabled]) { @include payment-inactive; }
.online-fee {
  max-width: 660px;
  box-sizing: border-box;
  --payment-success-color: #07c160;
  margin: 0 auto;
  padding: 12px var(--page-padding-x, 16px);
}
.tracking {
  display: block;
  text-align: center;
  font-size: var(--type-card-title-size, 16px);
  font-weight: var(--font-weight-semibold, 600);
  overflow-wrap: anywhere;
}
.amount {
  display: block;
  margin: 24px 0;
  text-align: center;
  font-size: var(--type-money-display-size, 28px);
}
.qr {
  display: flex;
  justify-content: center;
  margin: 24px auto;
  padding: 16px;
  width: fit-content;
  max-width: 100%;
  box-sizing: border-box;
  border: 1px solid var(--border-light, #eef0f3);
  border-radius: var(--radius-card, 16px);
  background: var(--surface-color, #fff);
}
.status,
.error {
  display: block;
  margin: 12px 0;
  font-size: var(--type-body-size, 14px);
  line-height: var(--type-body-line-height, 22px);
}
.error {
  color: var(--danger-color, #b42318);
}
.online-fee :deep(.app-button) {
  margin-top: 12px;
}
.field-label { display: block; text-align: center; color: var(--text-secondary, #667085); margin: 8px 0; font-size: var(--type-body-size, 14px); }
.success-result { display: flex; flex-direction: column; align-items: center; gap: 20px; }
.success-icon { display: flex; align-items: center; justify-content: center; width: 64px; height: 64px; border-radius: 50%; background: var(--payment-success-color); }
.success-title { font-size: var(--type-page-title-size, 22px); font-weight: var(--font-weight-semibold, 600); }
.payment-skeleton { min-height: 240px; display: flex; align-items: center; justify-content: center; border-radius: 16px; background: var(--surface-color, #fff); color: var(--text-secondary, #667085); }
.status { text-align: center; }
.online-fee.is-paid { max-width: 440px; padding-top: 28px; box-sizing: border-box; }
.success-card { padding: 36px 24px 24px; box-sizing: border-box; border-radius: var(--radius-panel, 24px); }
.success-title { line-height: 30px; color: var(--text-primary, #1b1c20); }
.success-total { display: flex; align-items: baseline; justify-content: center; gap: 4px; margin: 32px 0 36px; color: var(--text-primary, #1b1c20); }
.success-currency { flex-shrink: 0; font-size: var(--type-page-title-size, 22px); font-weight: var(--font-weight-semibold, 600); }
.success-amount { --type-money-size: 44px; font-weight: var(--font-weight-bold, 700); line-height: 1.2; font-variant-numeric: tabular-nums; }
.success-details { border-top: 1px solid var(--border-light, #eef0f3); padding: 24px 0 32px; }
.success-details .field-label { margin: 0 0 8px; font-size: var(--type-body-small-size, 12px); }
.success-details .tracking { font-size: var(--type-body-size, 14px); line-height: 22px; font-weight: var(--font-weight-medium, 500); }
.success-card :deep(.app-button) { margin-top: 0; }
.payment-card:not(.success-card) { box-sizing: border-box; padding: 20px 16px 16px; border-radius: var(--radius-card, 16px); overflow: hidden; }
.payment-summary {
  margin: -20px -16px 16px;
  padding: 20px 16px 16px;
  background: linear-gradient(115deg, #fcfdfe 5%, #f4f6f9 58%, #e8edf3);
}
.payment-summary .amount { font-size: var(--type-money-display-size, 28px); font-weight: var(--font-weight-bold, 700); margin: 0 auto 12px; }
.payment-reference .field-label { margin: 0 0 6px; font-size: var(--type-body-small-size, 12px); }
.payment-reference .tracking { font-size: var(--type-body-size, 14px); line-height: 22px; font-weight: var(--font-weight-medium, 500); }

.online-fee .fee-methods :deep(.app-button[disabled]) { @include disabled.inset-row; }
.online-fee .fee-methods :deep(.app-button[disabled] + .app-button[disabled]) { @include disabled.join-rows; }
</style>
