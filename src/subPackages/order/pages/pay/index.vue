<!--
  订单收银台（订单分包）
  对应业务流程节点：
  购物车&确认订单 → 独立收银台选择支付方式并完成支付
-->
<template>
  <AppPageShell>
    <template #header>
      <AppHeader :title="t('order.titles.pay')" :show-back="true" />
    </template>
    <template #content>
      <AppContent width-mode="standard" padding="12px var(--page-padding-x, 16px) 28px">
        <view class="pay-page">
          <!-- 支付金额与付款时限 -->
          <view class="amount-section">
            <text class="pay-label">{{ t('order.pay.amountDue') }}</text>
            <AmountText class="amount" :text="hasCheckoutSnapshot || !checkoutBatchId ? '¥' + Number(payAmount || 0).toFixed(2) : '—'" />
            <view v-if="checkoutBatchId" class="order-summary">
              <view v-for="member in checkoutOrders" :key="member.orderId" class="checkout-member">
                <view class="checkout-member-copy">
                  <text class="checkout-member-number">{{ member.orderNo }}</text>
                  <text v-if="member.warehouseCode" class="checkout-member-warehouse">{{ member.warehouseCode }}</text>
                </view>
                <AmountText v-if="checkoutOrders.length > 1" class="checkout-member-amount" :text="'¥' + Number(member.payableAmount).toFixed(2)" />
              </view>
              <view v-if="!orderPayable" class="checkout-status" role="status">
                <view class="checkout-status-copy" :class="{ 'is-retry': canRetryCheckout }"
                  :role="canRetryCheckout ? 'button' : undefined" :tabindex="canRetryCheckout ? 0 : undefined"
                  @tap="canRetryCheckout && refreshCheckout()"
                  @keydown.enter.prevent="canRetryCheckout && refreshCheckout()"
                  @keydown.space.prevent="canRetryCheckout && refreshCheckout()">
                  <text>{{ t(batchConfirming ? 'order.pay.checkoutConfirming' : batchStatusKey) }}</text>
                  <view v-if="batchConfirming" class="checkout-confirming-dots" aria-hidden="true"><text>.</text><text>.</text><text>.</text></view>
                </view>

              </view>
            </view>
            <text v-else class="order-no">{{ t('order.pay.orderNo') }} {{ orderNo }}</text>
            <view v-if="confirmationPending" class="deadline-panel">
              <view class="deadline-copy">
                <text class="deadline-label">{{ t('order.pay.confirmationPending') }}</text>
                <text class="deadline-note">{{ t('order.pay.confirmationNote') }}</text>
              </view>
              <AppIcon name="info" :size="18" color="#667085" />
            </view>
            <view v-else-if="!paymentExpired && remainTime > 0" class="deadline-panel">
              <view class="deadline-copy">
                <text class="deadline-label">{{ t('order.pay.timeRemaining') }}</text>
                <text class="deadline-note">{{ t('order.pay.timeoutNote') }}</text>
              </view>
              <text class="deadline-time">{{ formatRemainTime }}</text>
            </view>
            <view v-else-if="paymentExpired" class="deadline-panel is-expired">
              <view class="deadline-copy">
                <text class="deadline-label">{{ t('order.pay.paymentEnded') }}</text>
                <text class="deadline-note">{{ t('order.pay.paymentEndedNote') }}</text>
              </view>
              <AppIcon name="warning" :size="18" color="#B42318" />
            </view>
          </view>

          <view class="pay-methods mode-panel">
            <view class="method-title">{{ t('order.pay.chooseMethod') }}</view>
            <button
              v-for="method in paymentModeOptions"
              :key="method.value"
              class="payment-mode-option"
              :class="{ unavailable: method.disabled }"
              :aria-pressed="payMode === method.value && !method.disabled"
              :disabled="method.disabled || paying || paymentExpired || !orderPayable"
              @click="selectPaymentMode(method)"
            >
              <view class="mode-icon"><AppIcon :name="method.icon" :size="28" use-original-color /></view>
              <view class="mode-copy">
                <text>{{ method.label }}</text>
                <text v-if="method.description" class="mode-detail">{{ method.description }}</text>
              </view>
              <view v-if="!method.disabled" class="mode-radio" :class="{ 'is-selected': payMode === method.value }" aria-hidden="true">
                <AppIcon v-if="payMode === method.value" name="check" :size="14" color="#FFFFFF" />
              </view>
            </button>
          </view>

          <view v-if="payMode === PAYMENT_MODE.CASH || methodsError" class="pay-methods channel-panel">
            <view class="method-title">{{ t('order.pay.onlineChannel') }}</view>
            <text v-if="pendingOnlineIntent" class="method-tip">{{ t('order.pay.qrPending') }}</text>
            <text v-if="methodsLoading" class="method-tip">{{ t('common.loading') }}</text>
            <AppButton v-else-if="methodsError" variant="ghost" @tap="loadOrderPaymentMethods">{{ t('common.retry') }}</AppButton>
            <text v-else-if="!cashPaymentMethods.length" class="method-tip">{{ t('order.pay.onlineUnavailable') }}</text>
            <button
              v-for="channel in displayedChannels"
              :key="channel.key"
              class="payment-mode-option channel-option"
              :aria-pressed="payType === channel.key"
              :disabled="paying || paymentExpired || !orderPayable || Boolean(pendingOnlineIntent)"
              @click="payType = channel.key"
            >
              <view class="mode-icon"><AppIcon :name="channel.icon" :size="28" use-original-color /></view>
              <view class="mode-copy">
                <text>{{ channel.label }}</text>
                <text v-if="channel.description" class="mode-detail">{{ channel.description }}</text>
              </view>
              <view class="mode-radio" :class="{ 'is-selected': payType === channel.key }" aria-hidden="true">
                <AppIcon v-if="payType === channel.key" name="check" :size="14" color="#FFFFFF" />
              </view>
            </button>
          </view>

          <!-- 在线充值入账说明 -->
          <view v-if="payMode === PAYMENT_MODE.CASH" class="channel-notice">
            <AppIcon name="info" :size="16" color="#B76500" />
            <text>{{ t('order.pay.cashUnavailableNotice') }}</text>
          </view>

          <view v-if="payMode === PAYMENT_MODE.COMBINATION" class="pay-methods account-panel">
            <view class="method-title">{{ t('order.pay.balanceAllocation') }}</view>
            <button
              v-for="account in visibleAccounts"
              :key="account.accountId"
              class="balance-source"
              :class="{ unavailable: !canFundOrder(account) }"
              :aria-pressed="isSelected(account)"
              :disabled="!canFundOrder(account) || !orderPayable || paying || paymentExpired"
              @tap="toggleAccount(account)"
            >
              <view class="source-copy">
                <text class="source-name">{{ account.accountName || account.fundAccountCode }}</text>
                <text class="source-balance">{{ t('order.pay.availableBalance', { amount: Number(account.availableBalance || 0).toFixed(2) }) }}</text>
              </view>
              <view v-if="canFundOrder(account)" class="mode-radio" :class="{ 'is-selected': isSelected(account) }" aria-hidden="true">
                <AppIcon v-if="isSelected(account)" name="check" :size="14" color="#FFFFFF" />
              </view>
            </button>
            <button
              v-if="hiddenAccountCount > 0"
              class="other-accounts-toggle"
              :aria-expanded="otherAccountsExpanded"
              @tap="otherAccountsExpanded = !otherAccountsExpanded"
            >
              <text>{{ otherAccountsExpanded ? t('order.pay.collapseOtherAccounts') : t('order.pay.expandOtherAccounts', { count: hiddenAccountCount }) }}</text>
              <AppIcon :name="otherAccountsExpanded ? 'chevron-up' : 'chevron-down'" :size="14" color="#62666F" />
            </button>
            <text v-if="!hasSufficientBalance" class="balance-notice">{{ t('order.pay.noSufficientBalance') }}</text>
            <text v-else-if="!selectedAccountIds.length && orderPayable" class="balance-notice">{{ t('order.pay.accountRequired') }}</text>
            <view v-if="paymentRows.length" class="payment-breakdown">
              <view v-for="part in paymentRows" :key="part.key" class="part-row" :class="{ 'is-debt': part.key === 'confirmedDebt' }">
                <text>{{ part.label }}</text>
                <AmountText class="part-amount" :text="'¥' + part.amount.toFixed(2)" />
              </view>
            </view>
          </view>
        </view>
      </AppContent>
    </template>
    <template #footer>
      <FixedActionBar>
        <button
          class="confirm-pay-btn"
          :disabled="paying || !orderPayable || paymentExpired || (payMode === PAYMENT_MODE.CASH && !cashPaymentAvailable) || (payMode === PAYMENT_MODE.COMBINATION && (!primaryAccount || !isSelected(primaryAccount) || !canFundOrder(primaryAccount)))"
          @click="handleConfirmPay"
        >
          {{ confirmButtonText }}
        </button>
      </FixedActionBar>
    </template>
    <template #overlay>
      <ConfirmPopup v-if="isQrPayment" presentation="action-sheet" v-model="nativeQrVisible" :title="t(isQrPayment ? 'order.pay.qrTitle' : 'order.pay.onlinePaymentTitle')" :show-cancel="false" :show-confirm="false">
        <view class="order-qr-content">
          <text class="order-qr-label">{{ t('order.pay.amountDue') }}</text>
          <AmountText class="order-qr-amount" :text="'¥' + Number(qrState.intent?.amount || payAmount).toFixed(2)" />
          <text class="order-qr-number">{{ checkoutBatchId ? t('order.pay.qrBatch') : orderNo }}</text>
          <text class="order-qr-hint" role="status">{{ qrStatusText }}</text>
          <view v-if="qrMatrix.length" class="order-qr-code" :aria-label="t('order.pay.qrTitle')">
            <view v-for="(row, rowIndex) in qrMatrix" :key="rowIndex" class="order-qr-row">
              <view v-for="(dark, columnIndex) in row" :key="columnIndex" class="order-qr-cell" :class="{ dark }" />
            </view>
          </view>
          <view v-if="qrState.phase === 'paid'" class="order-qr-success"><AppIcon name="check" :size="40" color="#168A52" /></view>
          <text v-if="qrState.error" class="order-qr-error" role="alert">{{ qrErrorText }}</text>
          <AppButton v-if="qrState.phase === 'closed' || (qrState.phase === 'error' && !qrState.intent?.rechargeNo)" block @tap="retryOrderQr">{{ t(isQrPayment ? 'order.pay.qrRetry' : 'order.pay.onlineRetry') }}</AppButton>
          <AppButton v-else-if="!['creating','confirming','paid'].includes(qrState.phase)" block :loading="qrChecking" @tap="checkOrderQr">{{ t(qrState.phase === 'confirm-error' ? 'order.pay.qrConfirmRetry' : 'order.pay.qrCheck') }}</AppButton>
          <AppButton block variant="ghost" @tap="nativeQrVisible = false">{{ t('order.pay.qrClose') }}</AppButton>
          <text class="order-qr-footnote">{{ t('order.pay.qrCloseHint') }}</text>
        </view>
      </ConfirmPopup>
      <OnlinePaymentStatusPopup v-if="!isQrPayment" v-model="nativeQrVisible" :phase="qrState.phase" :error="qrState.error" :amount="qrState.intent?.amount || payAmount" :has-intent="Boolean(qrState.intent?.rechargeNo)" :can-check="Boolean(qrState.intent?.rechargeNo)" :can-retry="qrState.phase === 'closed' || !qrState.intent?.rechargeNo" :checking="qrChecking" @retry="retryOrderQr" @check="checkOrderQr" />
    </template>
  </AppPageShell>
</template>

<script setup>
import { t } from '@/shared/i18n/index.js'
import '@/subPackages/order/i18n/register.js'
import AmountText from '@/shared/ui/AmountText/AmountText.vue'
import { ref, computed, watch, onUnmounted } from 'vue'
import { onHide, onLoad, onShow } from '@dcloudio/uni-app'
import { getOrderDetail } from '../../api/orderApi.js'
import { parseUtcToLocal } from '../../../../shared/utils/format.js'
import { useUserStore } from '@/shared/session/userStore.js'
import { ERP_REVIEW_STATUS, PAYMENT_MODE, ORDER_STATUS, PAYMENT_STATUS } from '@/app/config/constant.js'
import AppPageShell from '@/shared/ui/AppPageShell/AppPageShell.vue'
import AppHeader from '@/shared/ui/AppHeader/AppHeader.vue'
import AppContent from '@/shared/ui/AppContent/AppContent.vue'
import AppButton from '@/shared/ui/AppButton/AppButton.vue'
import AppIcon from '@/shared/ui/AppIcon/AppIcon.vue'
import FixedActionBar from '@/shared/ui/FixedActionBar/FixedActionBar.vue'
import { navigator } from '@/app/navigation/navigator.js'
import { routes } from '@/app/config/routes.js'
import { confirmCheckoutPayment, confirmDealerOrderPayment, getCheckoutPayment, getDealerFinanceContext } from '@/shared/api/dealerFinance.js'
import { AppError, ErrorKind } from '@/shared/api/appError.js'
import { openAppDialog } from '@/shared/composables/useAppDialog.js'
import ConfirmPopup from '@/shared/ui/ConfirmPopup/ConfirmPopup.vue'
import { createQrMatrix } from '@/shared/utils/qrMatrix.js'
import { createAppRecharge, getRechargeStatus } from '@/shared/api/dealerFinance.js'
import { createOrderQrPayment } from '../../model/orderQrPayment.js'
import { getPaymentOptions } from '@/shared/api/paymentOptions.js'
import OnlinePaymentStatusPopup from '@/shared/payments/OnlinePaymentStatusPopup.vue'
import { paymentFailureMessage } from '@/shared/payments/paymentFeedback.js'
import { ensurePaymentAvailable, executePaymentAction } from '@/shared/payments/paymentClient.js'

const userStore = useUserStore()

const orderId = ref(null)
const orderNo = ref('')
const checkoutBatchId = ref(null)
const checkoutOrders = ref([])
const batchPaid = ref(false)
const loadingBatch = ref(false)
const hasCheckoutSnapshot = ref(false)
let checkoutReadPromise = null
let checkoutReadAgain = false
let paidResult = null
let paidRedirected = false
let checkoutDisposed = false
const checkoutPaymentKeys = new Map()
const payMode = ref(PAYMENT_MODE.COMBINATION)     // 默认使用单一余额账户支付
const payAmount = ref(0)    // 单位：元（后端返回元）
const payType = ref('')
const onlineMethods = ref([])
const methodsLoading = ref(false)
const methodsError = ref('')
let methodsGeneration = 0

async function loadOrderPaymentMethods() {
  if (!userStore.hasPermission('ONLINE_RECHARGE')) { onlineMethods.value = []; methodsLoading.value = false; return }
  const request = ++methodsGeneration, token = userStore.token
  methodsLoading.value = true
  methodsError.value = ''
  try {
    const result = await getPaymentOptions({ scene: 'recharge', refresh: true, platform: uni.getSystemInfoSync().uniPlatform })
    if (checkoutDisposed || !checkoutVisible || request !== methodsGeneration || token !== userStore.token) return
    onlineMethods.value = result.methods
    if (pendingOnlineIntent.value) payType.value = pendingOnlineIntent.value.channel || ''
    else if (!payType.value) payType.value = result.methods[0]?.code || ''
  } catch (error) {
    if (checkoutDisposed || !checkoutVisible || request !== methodsGeneration || token !== userStore.token) return
    onlineMethods.value = []; methodsError.value = error?.message || t('order.pay.onlineUnavailable')
  } finally { if (request === methodsGeneration) methodsLoading.value = false }
}
const paying = ref(false)
const remainTime = ref(0)   // 剩余时间（秒）
const paymentExpired = ref(false)
const confirmationPending = ref(false)
const finance = ref({ credit: {}, accounts: [] })
function canUseDefaultQrAccount(context) {
  if (!userStore.hasPermission('ONLINE_RECHARGE')) return false
  const account = context.currentAccount
  return context.dealerId > 0 && account?.accountCustomerId === context.dealerId && account.accountId && account.accountStatus === 1 && account.financeStatus === 1
    && account.fundAccountCode && account.canParticipateCombinationPay
}

const pendingOnlineIntent = ref(null)
function orderOnlineStorageKey(context) {
  const owner = context.dealerId + ':' + context.currentAccount.accountCustomerId
  const target = checkoutBatchId.value ? 'batch:' + checkoutBatchId.value : 'order:' + orderId.value
  return 'order-native-payment:' + owner + ':' + target
}
function readPendingOrderIntent(context) {
  if (!canUseDefaultQrAccount(context) || !(checkoutBatchId.value || orderId.value)) return null
  return uni.getStorageSync(orderOnlineStorageKey(context)) || null
}
const cashPaymentAvailable = computed(() => Boolean(canUseDefaultQrAccount(finance.value)) && (onlineMethods.value.length > 0 || Boolean(pendingOnlineIntent.value)))
watch([pendingOnlineIntent, onlineMethods], () => {
  if (pendingOnlineIntent.value) payType.value = pendingOnlineIntent.value.channel || ''
  else if (!payType.value) payType.value = onlineMethods.value[0]?.code || ''
})


const nativeQrVisible = ref(false)
const qrState = ref({ phase: 'idle', intent: null, error: '' })
const qrChecking = ref(false)
let qrPayment = null
let qrPollTimer = null
let qrPollCount = 0
const isQrPayment = computed(() => {
  const intent = qrState.value.intent
  const method = onlineMethods.value.find(item => item.code === (intent?.channel || payType.value))
  return (intent?.action || method?.action) === 'qr_code'
})
const qrMatrix = computed(() => {
  // 倒计时让后台返回和二维码有效期同步刷新；过期码只查询原单，不新建第二笔。
  void remainTime.value
  const intent = qrState.value.intent
  if (!isQrPayment.value || !intent?.codeUrl || !['pending','unknown'].includes(qrState.value.phase)) return []
  if (intent.expiresAtUtc && parseUtcToLocal(intent.expiresAtUtc).getTime() <= Date.now()) return []
  try { return createQrMatrix(intent.codeUrl) } catch { return [] }
})
const qrStatusText = computed(() => {
  const phase = qrState.value.phase
  if (phase === 'creating') return t(isQrPayment.value ? 'order.pay.qrCreating' : 'order.pay.onlineCreating')
  if (phase === 'confirming') return t('order.pay.qrConfirming')
  if (phase === 'paid') return t('order.pay.paid')
  if (phase === 'confirm-error') return t(isQrPayment.value ? 'order.pay.qrConfirmFailed' : 'order.pay.onlineConfirmFailed')
  if (phase === 'closed') return t(isQrPayment.value ? 'order.pay.qrClosed' : 'order.pay.onlineClosed')
  return t(qrMatrix.value.length ? 'order.pay.qrScan' : 'order.pay.qrPending')
})
const qrErrorText = computed(() => {
  const key = { PAYMENT_FACT_MISMATCH: 'qrFactMismatch', PAYMENT_CONTEXT_CHANGED: 'qrContextChanged' }[qrState.value.error]
  return key ? t('order.pay.' + key) : paymentFailureMessage(qrState.value.error, t)
})
watch([nativeQrVisible, () => qrState.value.phase], syncQrPolling)
watch(() => userStore.token, () => { fundingGeneration++; preferredFundingId = 0; finance.value = { accounts: [] }; selectedAccountIds.value = []; allocationAmounts.value = {}; methodsGeneration++; onlineMethods.value = []; payType.value = ''; pendingOnlineIntent.value = null; qrPayment?.dispose(); qrPayment = null; nativeQrVisible.value = false; clearTimeout(qrPollTimer); if (checkoutVisible && !checkoutDisposed) void loadOrderPaymentMethods() })

/** 页面可见且弹层待确认时有限轮询；关闭、离页和终态立即停止。 */
function syncQrPolling() {
  clearTimeout(qrPollTimer)
  if (!checkoutVisible || !nativeQrVisible.value || qrPollCount >= 120 || !['pending','unknown'].includes(qrState.value.phase)) return
  qrPollTimer = setTimeout(async () => { qrPollCount++; await qrPayment?.check(); syncQrPolling() }, 3000)
}
/** 线上充值款进入主体默认资金账户，服务端确认到账后再使用该账户结单。 */
async function openOrderQr() {
  const token = userStore.token
  const context = await getDealerFinanceContext()
  if (token !== userStore.token || checkoutDisposed || !checkoutVisible) return
  const account = context.currentAccount
  if (!canUseDefaultQrAccount(context)) throw localError('qrAccountUnavailable')
  finance.value = context
  const saved = readPendingOrderIntent(context)
  pendingOnlineIntent.value = saved
  const method = onlineMethods.value.find(item => item.code === (saved ? saved.channel : payType.value))
  if (!saved && !method) throw localError('onlineUnavailable')
  // 新意图持久化前完成本机预检；能力缺失不会留下锁死渠道的未提交意图。
  if (!saved) {
    await ensurePaymentAvailable(method, t('order.pay.onlineUnavailable'))
    if (token !== userStore.token || checkoutDisposed || !checkoutVisible) return
  }
  if (!qrPayment) {
    const token = userStore.token
    const key = orderOnlineStorageKey(context)
    qrPayment = createOrderQrPayment({
      storage: { get: () => uni.getStorageSync(key) || null, set: value => uni.setStorageSync(key, value), remove: () => uni.removeStorageSync(key) },
      createIntent: async intent => {
        if (!intent.channel || !intent.action) throw localError('onlineUnavailable')
        const original = onlineMethods.value.find(item => item.code === intent.channel)
        if (original && saved?.clientRequestId === intent.clientRequestId) await ensurePaymentAvailable(original, t('order.pay.onlineUnavailable'))
        if (userStore.token !== token || checkoutDisposed || !checkoutVisible) throw localError('qrContextChanged')
        return createAppRecharge({ ...intent, orderTopUp: true, confirmedBonus: 0,
          purchaseOrderId: orderId.value, purchaseBatchId: checkoutBatchId.value })
      }, readStatus: getRechargeStatus,
      executeAction: (action, intent) => executePaymentAction(action, {
        invalidMessage: t('order.pay.failed'), unavailableMessage: t('order.pay.onlineUnavailable'),
        expectedType: intent.action, expectedChannel: intent.channel,
        isCurrent: () => userStore.token === token && checkoutVisible && !checkoutDisposed,
      }),
      formatError: error => error,
      isCurrent: () => userStore.token === token,
      getContext: () => ({ amount: Number(payAmount.value),
        accountCustomerId: finance.value.currentAccount?.accountCustomerId,
        fundAccountCode: finance.value.currentAccount?.fundAccountCode,
        allowOrderPayment: orderPayable.value && !paymentExpired.value,
      }),
      onChange: value => { qrState.value = value; pendingOnlineIntent.value = ['closed','paid'].includes(value.phase) ? null : value.intent },
      onPaid: result => handlePaid(result),
  async confirmOrder(intent) {
    const token = userStore.token
    const context = await getDealerFinanceContext()
    const account = context.currentAccount
    if (checkoutDisposed || token !== userStore.token || !context.canViewBalance || !account?.isDefault
      || account.fundAccountCode !== intent.fundAccountCode || account.accountCustomerId !== intent.accountCustomerId) {
      throw new Error(t('order.pay.financeLoadFailed'))
    }
    finance.value = context
    const parts = paymentParts(account, intent.amount)
    if (!parts || parts.confirmedDebt > 0 || !(await openAppDialog({
      title: t('order.pay.confirmParts'), description: describeParts(parts), showCancel: true,
    })) || checkoutDisposed || token !== userStore.token) {
      throw new Error(t('order.pay.qrConfirmFailed'))
    }
    return submitPayment({
      orderId: orderId.value, clientRequestId: 'order-qr-confirm-' + intent.rechargeNo,
      paymentMode: PAYMENT_MODE.COMBINATION, fundAccountCode: intent.fundAccountCode,
      allocations: [{ payMethod: 'balance', accountCustomerId: intent.accountCustomerId, amount: Number(intent.amount), ...parts }],
    })
  },
    })
  }
  qrPollCount = 0
  nativeQrVisible.value = true
  await qrPayment.open({ amount: Number(payAmount.value), fundAccountCode: account.fundAccountCode, accountCustomerId: account.accountCustomerId, channel: saved ? saved.channel : payType.value, action: saved ? saved.action : method?.action })
}
/** 弹层重试仍保留错误提示，不制造未处理Promise。 */
async function retryOrderQr() { try { await openOrderQr() } catch (error) { uni.showToast({ title: paymentFailureMessage(error, t), icon: 'none' }) } }
/** 手动查询和失败重试均复用同一到账单及订单确认幂等键。 */
async function checkOrderQr() {
  if (qrChecking.value) return
  qrChecking.value = true
  try { await qrPayment?.check() } finally { qrChecking.value = false }
}

const otherAccountsExpanded = ref(false)
const selectedAccountIds = ref([])
const allocationAmounts = ref({})
const orderPayable = ref(false)
let checkoutRefreshTimer = null
let checkoutRefreshAttempts = 0
const checkoutConfirmationTimedOut = ref(false)
let checkoutConfirmationDeadline = 0
let checkoutConfirmationTimer = null
let checkoutConfirmationVersion = 0
let checkoutVisible = true
let countdownTimer = null
let expireHandled = false
let serverTimeOffsetMs = 0
let paymentExpiryAtMs = Number.NaN

/** 将十五分钟付款时限格式化为移动端易读的“分:秒”。 */
const formatRemainTime = computed(() => {
  if (remainTime.value <= 0) return '00:00'
  const m = Math.floor(remainTime.value / 60)
  const s = remainTime.value % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
})
const availableAccounts = computed(() => (finance.value.accounts || []).filter(item =>
  item.accountStatus === 1 && item.financeStatus === 1 && item.canParticipateCombinationPay,
))
// 收起时始终显示实际选中的付款账户，未选择时优先展示默认户。
const primaryAccount = computed(() => availableAccounts.value.find(isSelected)
  || availableAccounts.value.find(account => account.isDefault))
const hiddenAccountCount = computed(() => primaryAccount.value ? availableAccounts.value.length - 1 : 0)
const visibleAccounts = computed(() => {
  if (otherAccountsExpanded.value || !primaryAccount.value) return availableAccounts.value
  return [primaryAccount.value]
})
const hasSufficientBalance = computed(() => availableAccounts.value.some(account => canFundOrder(account)))
const batchErpRejected = computed(() => checkoutOrders.value.some(order => order.cancelledForErpRejection))
const batchStatusKey = computed(() => {
  if (batchPaid.value) return 'order.pay.paid'
  if (!hasCheckoutSnapshot.value && loadingBatch.value) return 'common.loading'
  if (batchErpRejected.value) return 'order.pay.stockInsufficientCancelled'
  if (checkoutOrders.value.some(order => order.isPaymentExpired)) return 'order.pay.paymentEnded'
  if (checkoutConfirmationTimedOut.value) return 'order.pay.checkoutConfirmationTimeout'
  if (checkoutOrders.value.some(order => order.hasActivePayment)) return 'order.pay.confirmationPending'
  if (checkoutOrders.value.some(order => !order.erpReady && order.erpPending)) return 'order.pay.batchErpPending'
  if (checkoutOrders.value.some(order => order.erpReady === false)) return 'order.pay.batchErpUnavailable'
  return 'order.pay.checkoutUnavailable'
})
const batchConfirming = computed(() => !orderPayable.value && !checkoutConfirmationTimedOut.value && [
  'common.loading', 'order.pay.batchErpPending', 'order.pay.batchErpUnavailable', 'order.pay.confirmationPending',
].includes(batchStatusKey.value))
const canRetryCheckout = computed(() => !batchConfirming.value && !batchPaid.value && !batchErpRejected.value
  && !loadingBatch.value && batchStatusKey.value !== 'order.pay.paymentEnded')
const allocationTotal = computed(() => selectedAccountIds.value.reduce(
  (sum, id) => sum + Number(allocationAmounts.value[id] || 0), 0,
))
const availableCreditAmount = computed(() => finance.value.currentAccount?.canUseCredit
  ? Math.max(0, Number(finance.value.credit?.availableAmount || 0)) : 0)
/** 按分计算可用普通本金、活动本金、赠送和实际授信缺口。 */
function paymentParts(account, amount) {
  const cents = value => Math.round(value * 100)
  const due = cents(amount)
  if (!account || !(due > 0)) return null
  const available = (total, frozen) => Math.max(0, cents(total) - cents(frozen))
  const cash = Math.min(due, available(account.cashBalance, account.cashFrozen))
  const promo = Math.min(due - cash, available(account.promoPrincipalBalance, account.promoPrincipalFrozen))
  const credit = account.isDefault && account.accountId === finance.value.currentAccount?.accountId && availableCreditAmount.value > 0
  const gift = cash + promo > 0 || credit ? Math.min(due - cash - promo, available(account.giftBalance, account.giftFrozen)) : 0



  const debt = due - gift - promo - cash
  if (![gift, promo, cash, debt].every(n => Number.isSafeInteger(n) && n >= 0)
    || debt !== Math.max(0, due - cents(account.availableBalance))) return null
  return { confirmedGift: gift / 100, confirmedPromo: promo / 100, confirmedCash: cash / 100, confirmedDebt: debt / 100 }
}
function describeParts(parts) {
  return t('order.pay.parts', {
    gift: parts.confirmedGift.toFixed(2), promo: parts.confirmedPromo.toFixed(2),
    cash: parts.confirmedCash.toFixed(2), debt: parts.confirmedDebt.toFixed(2),
  })
}
const selectedParts = computed(() => paymentParts(availableAccounts.value.find(isSelected), payAmount.value))
const selectedDebt = computed(() => selectedParts.value?.confirmedDebt ?? 0)
// 页面只列本次实际使用的分量，提交仍按原四项完整确认。
const paymentRows = computed(() => {
  const parts = selectedParts.value
  if (!parts) return []
  return [
    { key: 'confirmedGift', label: t('order.pay.giftPart') },
    { key: 'confirmedPromo', label: t('order.pay.promoPart') },
    { key: 'confirmedCash', label: t('order.pay.cashPart') },
    { key: 'confirmedDebt', label: t('order.pay.debtPart') },
  ].filter(item => parts[item.key] > 0).map(item => ({ ...item, amount: parts[item.key] }))
})

const paymentModeOptions = computed(() => [
  ...(userStore.hasPermission('ONLINE_RECHARGE') ? [{ value: PAYMENT_MODE.CASH, label: t('order.pay.cash'), description: t(!canUseDefaultQrAccount(finance.value) ? 'order.pay.qrAccountUnavailable' : methodsLoading.value ? 'common.loading' : cashPaymentAvailable.value ? 'order.pay.cashDescription' : 'order.pay.onlineUnavailable'), icon: 'pay-cash', disabled: !cashPaymentAvailable.value }] : []),
  { value: PAYMENT_MODE.COMBINATION, label: t('order.pay.balance'), description: '', icon: 'pay-combine', disabled: availableAccounts.value.length === 0 },
])
const cashPaymentMethods = computed(() => onlineMethods.value.map(method => ({ ...method, label: method.name, icon: method.icon || 'pay-cash' })))
// 已有付款单时保留原渠道，查单按钮和支付能力仍由原逻辑决定。
const displayedChannels = computed(() => pendingOnlineIntent.value
  ? cashPaymentMethods.value.filter(channel => channel.key === pendingOnlineIntent.value.channel)
  : cashPaymentMethods.value)
const confirmButtonText = computed(() => {
  if (paying.value) return t('order.pay.paying')
  if (paymentExpired.value) return t('order.pay.paymentEnded')
  if (payMode.value === PAYMENT_MODE.CASH && pendingOnlineIntent.value) return t('order.pay.qrCheck')
  if (payMode.value === PAYMENT_MODE.CASH && !cashPaymentAvailable.value) return t('order.pay.cashUnavailable')
  return selectedDebt.value > 0 && payMode.value === PAYMENT_MODE.COMBINATION ? t('order.pay.confirmShortage', { amount: selectedDebt.value.toFixed(2) }) : t('order.pay.confirm')
})
let preferredFundingId = 0
let fundingGeneration = 0
onLoad(async (options) => {
  orderId.value = Number(options.orderId) || null
  checkoutBatchId.value = Number(options.checkoutBatchId) || null
  if (checkoutBatchId.value) {
    startCheckoutConfirmation()
    await Promise.all([loadCheckoutInfo(), loadFinanceContext()])
    return
  }

  // 旧链接只有订单号，查明归属后才能选择付款入口。
  if (orderId.value) {
    await loadOrderInfo()
    if (!checkoutBatchId.value && orderPayable.value) await loadFinanceContext()
  }
})

onShow(() => {
  checkoutVisible = true
  if (paidResult || qrState.value.phase === 'paid') { handlePaid(paidResult || qrState.value.paymentResult); return }
  if (nativeQrVisible.value && qrPayment) { qrPayment.check().then(syncQrPolling); return }
  void loadOrderPaymentMethods()
  if (checkoutBatchId.value && !paying.value) resumeCheckoutConfirmation()
  else if (orderId.value && !paying.value) loadOrderInfo()

})

onHide(() => {
  checkoutVisible = false
  methodsGeneration++
  methodsLoading.value = false
  clearTimeout(checkoutConfirmationTimer)
  checkoutReadAgain = false
  clearTimeout(qrPollTimer)
  clearTimeout(checkoutRefreshTimer)
})

onUnmounted(() => {
  checkoutDisposed = true
  methodsGeneration++
  clearTimeout(qrPollTimer)
  qrPayment?.dispose()
  checkoutVisible = false
  clearTimeout(checkoutConfirmationTimer)
  clearTimeout(checkoutRefreshTimer)
  if (countdownTimer) clearInterval(countdownTimer)
})

/**
 * 使用后端校准后的本地时钟刷新倒计时，避免应用切到后台后定时器暂停导致时间漂移。
 */
function startCountdown() {
  if (countdownTimer || paymentExpired.value) return
  countdownTimer = setInterval(() => {
    remainTime.value = Math.max(0, Math.ceil(
      (paymentExpiryAtMs - (Date.now() + serverTimeOffsetMs)) / 1000,
    ))
    if (remainTime.value <= 0) {
      clearInterval(countdownTimer)
      countdownTimer = null
      handlePaymentExpired()
    }
  }, 1000)
}

async function handlePaymentExpired() {
  paymentExpired.value = true
  if (expireHandled) return
  expireHandled = true
  const confirmed = await openAppDialog({
    title: t('order.pay.expiredTitle'),
    description: t('order.pay.expiredContent'),
    showCancel: false,
  })
  if (confirmed) navigator.redirectTo(routes.order.detail(orderId.value))
}
/**
 * 订单已离开待付款状态时停止支付，并引导用户查看后端最终状态。
 */
async function handlePaymentUnavailable(reasonKey = 'order.pay.unavailableContent') {
  orderPayable.value = false
  if (countdownTimer) {
    clearInterval(countdownTimer)
    countdownTimer = null
  }
  const confirmed = await openAppDialog({
    title: t('order.pay.unavailableTitle'),
    description: t(reasonKey),
    showCancel: false,
  })
  if (confirmed) navigator.redirectTo(routes.order.detail(orderId.value))
}

function syncPaymentCountdown(order) {
  const reviewStatus = Number(order.erpReviewStatus)
  confirmationPending.value = reviewStatus === ERP_REVIEW_STATUS.PENDING
  const explicitExpiryAt = order.paymentExpiresAt ? parseUtcToLocal(order.paymentExpiresAt).getTime() : Number.NaN
  if (Number.isNaN(explicitExpiryAt)) {
    paymentExpiryAtMs = Number.NaN
    remainTime.value = 0
    paymentExpired.value = false
    return
  }
  paymentExpiryAtMs = explicitExpiryAt
  const serverAt = order.serverTime ? parseUtcToLocal(order.serverTime).getTime() : Number.NaN
  if (!Number.isNaN(serverAt)) serverTimeOffsetMs = serverAt - Date.now()
  remainTime.value = Math.max(0, Math.ceil((paymentExpiryAtMs - (Date.now() + serverTimeOffsetMs)) / 1000))
  if (remainTime.value <= 0) {
    handlePaymentExpired()
  } else {
    startCountdown()
  }
}

let readingOrder = false

/** 旧入口也以服务端批次为准，不能用成员订单的金额和可付标记放行。 */
async function loadOrderInfo() {
  if (readingOrder || checkoutBatchId.value) return
  readingOrder = true
  orderPayable.value = false
  const token = userStore.token
  try {
    const res = await getOrderDetail(orderId.value)
    if (checkoutDisposed || paidResult || token !== userStore.token) return
    if (res.checkoutBatchId) {
      checkoutBatchId.value = res.checkoutBatchId
      orderId.value = null
      startCheckoutConfirmation()
      await Promise.all([loadCheckoutInfo(), loadFinanceContext()])
      return
    }
    if (Number(res.paymentStatus) === PAYMENT_STATUS.CONFIRMED) { handlePaid({ orderId: orderId.value }); return }
    orderNo.value = res.orderNo || ''
    payAmount.value = Number(res.payableAmount || 0)
    const canPay = Number(res.orderStatus) === ORDER_STATUS.PENDING_PAYMENT
      && [PAYMENT_STATUS.UNPAID, PAYMENT_STATUS.FAILED].includes(Number(res.paymentStatus))
      && Array.isArray(res.allowedActions)
      && res.allowedActions.includes('pay')
    if (!canPay) {
      handlePaymentUnavailable(res.cancellationReasonCode === 'ERP_CREATE_REJECTED'
        ? 'order.pay.stockInsufficientCancelled'
        : 'order.pay.unavailableContent')
      return
    }
    orderPayable.value = true
    syncPaymentCountdown(res)
  } catch (e) {
    if (checkoutDisposed || token !== userStore.token) return
    uni.showToast({ title: e.message || t('order.pay.loadOrderFailed'), icon: 'none' })
  } finally {
    readingOrder = false
  }
}

/** 从批次快照恢复所有主单。未就绪时保持禁止支付。 */
/** 手动刷新或重新进入页面时重启有限的批次状态检查。 */
function refreshCheckout() {
  startCheckoutConfirmation()
  if (checkoutReadPromise) { checkoutReadAgain = true; return checkoutReadPromise }
  return loadCheckoutInfo()
}

/** 每次主动重试开启独立的30秒确认窗口，不重建订单或重复提交支付。 */
function startCheckoutConfirmation() {
  clearTimeout(checkoutConfirmationTimer)
  clearTimeout(checkoutRefreshTimer)
  checkoutRefreshAttempts = 0
  checkoutConfirmationVersion++
  checkoutConfirmationTimedOut.value = false
  checkoutConfirmationDeadline = Date.now() + 30000
  checkoutConfirmationTimer = setTimeout(expireCheckoutConfirmation, 30000)
}

/** 超时只代表本次等待结束，不把业务订单标记失败。 */
function expireCheckoutConfirmation() {
  clearTimeout(checkoutRefreshTimer)
  clearTimeout(checkoutConfirmationTimer)
  checkoutReadAgain = false
  if (checkoutDisposed || orderPayable.value || batchPaid.value || batchErpRejected.value
    || checkoutOrders.value.some(order => order.isPaymentExpired)) return
  checkoutConfirmationTimedOut.value = true
  checkoutReadPromise = null
  loadingBatch.value = false
}

/** 后台时间也计入30秒，回到页面不悄悄开启新的等待窗口。 */
function resumeCheckoutConfirmation() {
  if (checkoutConfirmationTimedOut.value) return
  if (!checkoutConfirmationDeadline || orderPayable.value) startCheckoutConfirmation()
  else if (Date.now() >= checkoutConfirmationDeadline) { expireCheckoutConfirmation(); return }
  else {
    clearTimeout(checkoutConfirmationTimer)
    checkoutConfirmationTimer = setTimeout(expireCheckoutConfirmation, checkoutConfirmationDeadline - Date.now())
  }
  if (checkoutReadPromise) { checkoutReadAgain = true; return checkoutReadPromise }
  return loadCheckoutInfo()
}

/** 为可能恢复的批次状态安排下一次只读查询。 */
function scheduleCheckoutRefresh(retryRead = false) {
  if (!checkoutVisible || paying.value || orderPayable.value || batchPaid.value || batchErpRejected.value || checkoutConfirmationTimedOut.value) return
  if (batchStatusKey.value === 'order.pay.paymentEnded') return
  const waiting = ['order.pay.batchErpPending', 'order.pay.batchErpUnavailable', 'order.pay.confirmationPending']
  if (!retryRead && !waiting.includes(batchStatusKey.value)) return
  const delay = Math.min(1000 * 2 ** Math.floor(checkoutRefreshAttempts / 3), 5000)
  if (Date.now() >= checkoutConfirmationDeadline) { expireCheckoutConfirmation(); return }
  checkoutRefreshAttempts++
  checkoutRefreshTimer = setTimeout(() => loadCheckoutInfo(true), delay)
}

/** 读取批次实时状态和服务端应付金额。 */
function loadCheckoutInfo(background = false) {
  if (checkoutConfirmationTimedOut.value || checkoutDisposed) return Promise.resolve()
  if (checkoutReadPromise) return checkoutReadPromise
  const pending = readCheckoutInfo(background).finally(() => {
    if (checkoutReadPromise !== pending) return
    checkoutReadPromise = null
    if (checkoutReadAgain && checkoutVisible && !checkoutDisposed && !paidResult) {
      checkoutReadAgain = false
      return loadCheckoutInfo(true)
    }
  })
  checkoutReadPromise = pending
  return pending
}

/** 单次读取只接受当前页面尚未确认付款的服务端快照。 */
async function readCheckoutInfo(background) {
  const version = checkoutConfirmationVersion
  const token = userStore.token
  clearTimeout(checkoutRefreshTimer)
  loadingBatch.value = true
  orderPayable.value = false
  let retryRead = false
  try {
    const result = await getCheckoutPayment(checkoutBatchId.value)
    if (checkoutDisposed || paidResult || token !== userStore.token || checkoutConfirmationTimedOut.value || version !== checkoutConfirmationVersion) return
    hasCheckoutSnapshot.value = true
    checkoutOrders.value = (result.orders ?? []).map(order => ({
      orderId: order.orderId,
      orderNo: order.orderNo,
      warehouseCode: order.warehouseCode,
      payableAmount: order.payableAmount,
      erpReady: order.erpReady,
      erpPending: order.erpPending,
      cancelledForErpRejection: order.cancelledForErpRejection,
      isPaymentExpired: order.isPaymentExpired,
      hasActivePayment: order.hasActivePayment,
      isPaid: order.isPaid,
    }))
    payAmount.value = Number(result.totalPayable ?? 0)
    batchPaid.value = Boolean(result.isPaid)
    orderPayable.value = Boolean(result.canPay) && !batchPaid.value && !batchErpRejected.value
    if (batchPaid.value) { handlePaid(result); return }
    if (payMode.value === PAYMENT_MODE.COMBINATION) autoAllocate()
  } catch (error) {
    if (checkoutDisposed || token !== userStore.token || checkoutConfirmationTimedOut.value || version !== checkoutConfirmationVersion) return
    retryRead = true
    if (!background) uni.showToast({ title: error?.message || t('order.pay.loadOrderFailed'), icon: 'none' })
  } finally {
    if (version === checkoutConfirmationVersion) loadingBatch.value = false
    if (version === checkoutConfirmationVersion && (orderPayable.value || batchPaid.value || batchErpRejected.value || checkoutOrders.value.some(order => order.isPaymentExpired))) {
      clearTimeout(checkoutConfirmationTimer)
    }
    if (version === checkoutConfirmationVersion) scheduleCheckoutRefresh(retryRead)
  }
}

/** 单订单仍走原入口，批次支付按同一资金来源和金额复用请求编号。 */
function submitPayment(params) {
  if (!checkoutBatchId.value) return confirmDealerOrderPayment(params)
  const allocation = params.allocations[0]
  const signature = JSON.stringify([params.paymentMode, params.fundAccountCode || null, allocation])
  if (!checkoutPaymentKeys.has(signature)) {
    checkoutPaymentKeys.set(signature, `checkout-${checkoutBatchId.value}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`)
  }
  return confirmCheckoutPayment({
    ...params, allocation, checkoutBatchId: checkoutBatchId.value,
    clientRequestId: params.clientRequestId?.startsWith('order-qr-confirm-') ? params.clientRequestId : checkoutPaymentKeys.get(signature),
  })
}

async function loadFinanceContext() {
  const generation = ++fundingGeneration
  const token = userStore.token
  try {
    const context = await getDealerFinanceContext()
    if (token !== userStore.token || checkoutDisposed || generation !== fundingGeneration) return
    finance.value = context
    pendingOnlineIntent.value = readPendingOrderIntent(context)
    if (payMode.value === PAYMENT_MODE.COMBINATION) autoAllocate()
  } catch (error) {
    if (token !== userStore.token || checkoutDisposed || generation !== fundingGeneration) return
    uni.showToast({ title: error?.message || t('order.pay.financeLoadFailed'), icon: 'none' })
  }
}

async function selectPaymentMode(method) {
  if (method.disabled || paying.value || paymentExpired.value || !orderPayable.value) return
  if (method.value === payMode.value && selectedAccountIds.value.length) return
  payMode.value = method.value
  if (method.value === PAYMENT_MODE.COMBINATION) {
    await loadFinanceContext()
  }
}

/**
 * 确认支付/赊账
 * 授信与账户余额走内部确定性支付；现款支付等待外部支付渠道回调。
 */
async function handleConfirmPay() {
  if (paying.value) return
  if (!orderPayable.value) {
    handlePaymentUnavailable()
    return
  }
  if (paymentExpired.value || (!checkoutBatchId.value && !confirmationPending.value && remainTime.value <= 0)) {
    handlePaymentExpired()
    return
  }
  paying.value = true

  try {
    if (payMode.value === PAYMENT_MODE.COMBINATION) {
      if (selectedAccountIds.value.length === 0) throw localError('accountRequired')
      for (const id of selectedAccountIds.value) {
        const account = availableAccounts.value.find(item => item.accountId === id)
        const amount = Number(allocationAmounts.value[id])
        if (!account) throw localError('accountUnavailable')
        if (!Number.isFinite(amount) || amount <= 0) throw localError('amountRequired')
        if (!canFundOrder(account)) {
          throw new AppError('', ErrorKind.UNKNOWN, { messageKey: 'order.pay.exceedsBalance', messageParameters: { name: account.accountName || account.fundAccountCode } })
        }
      }
      if (Math.abs(allocationTotal.value - Number(payAmount.value)) >= 0.005) {
        throw localError('totalMismatch')
      }
      const result = await submitPayment({
        orderId: orderId.value,
        clientRequestId: `balance-pay-${orderId.value}-${Date.now()}`,
        paymentMode: PAYMENT_MODE.COMBINATION,
        fundAccountCode: availableAccounts.value.find(item => item.accountId === selectedAccountIds.value[0])?.fundAccountCode || null,
        allocations: selectedAccountIds.value.map(id => ({
          payMethod: 'balance',
          accountCustomerId: availableAccounts.value.find(item => item.accountId === id)?.accountCustomerId,
          amount: Number(allocationAmounts.value[id] || 0),
          ...selectedParts.value,
        })),
      })
      return handlePaid(result)
    }
    if (payMode.value === PAYMENT_MODE.CASH) {
      await openOrderQr()
      return
    }
    throw localError('cashIntegration')
  } catch (e) {
    console.error('支付失败:', e)
    if (payMode.value === PAYMENT_MODE.CASH && onlineMethods.value.find(method => method.code === payType.value)?.action !== 'qr_code') {
      qrState.value = { ...qrState.value, phase: 'error', error: e }
      nativeQrVisible.value = true
    } else uni.showToast({ title: e.message || t('order.pay.failed'), icon: 'none' })
  } finally {
    paying.value = false
  }
}

function isSelected(account) { return selectedAccountIds.value.includes(account.accountId) }
/** 按分求账户实际差额。只有默认户可以在确认后增加未清货款。 */
function debtFor(account) {
  const due = Math.round(Number(payAmount.value) * 100)
  const available = Math.round(Number(account.availableBalance) * 100)
  return Math.max(0, due - available) / 100
}
function canFundOrder(account) {
  if (!paymentParts(account, payAmount.value)) return false
  const debt = debtFor(account)
  if (debt === 0) return true
  return account.isDefault && account.accountId === finance.value.currentAccount?.accountId
    && availableCreditAmount.value >= debt
}
function toggleAccount(account) {
  if (!orderPayable.value || paying.value || paymentExpired.value || !canFundOrder(account)) return
  const id = account.accountId
  if (isSelected(account)) return
  preferredFundingId = id
  selectedAccountIds.value = [id]
  allocationAmounts.value = { [id]: Number(payAmount.value).toFixed(2) }
}
function autoAllocate() {
  selectedAccountIds.value = []
  allocationAmounts.value = {}
  const amount = Number(payAmount.value)
  const account = availableAccounts.value.find(item =>
    (preferredFundingId ? item.accountId === preferredFundingId : item.isDefault) && canFundOrder(item))
  if (!account) {
    // 默认户或上次手选账户不足时，直接展示其他可用账户，由客户点选。
    if (hasSufficientBalance.value) otherAccountsExpanded.value = true
    return
  }
  selectedAccountIds.value = [account.accountId]
  allocationAmounts.value[account.accountId] = amount.toFixed(2)
}
/** 仅接受订单确认响应或已付款快照；立即停止收银并打开本次订单详情。 */
function handlePaid(result) {
  if (checkoutDisposed || paidRedirected) return
  paidResult = result || paidResult || {}
  batchPaid.value = true
  orderPayable.value = false
  nativeQrVisible.value = false
  checkoutReadAgain = false
  clearTimeout(checkoutRefreshTimer)
  clearTimeout(checkoutConfirmationTimer)
  clearTimeout(qrPollTimer)
  clearInterval(countdownTimer)
  countdownTimer = null
  if (!checkoutVisible) return
  const members = paidResult.orders ?? checkoutOrders.value
  const targetId = paidResult.orderId ?? members[0]?.orderId ?? orderId.value
  if (!targetId) return
  paidRedirected = true
  uni.showToast({ title: t('order.pay.paid'), icon: 'success' })
  Promise.resolve(navigator.redirectTo(routes.order.detail(targetId)))
    .then(success => { if (success === false) paidRedirected = false })
    .catch(() => { paidRedirected = false })
}

/** 创建支付页本地校验错误，使用 messageKey 让已存在页面随语言切换重新取词。 */
function localError(key, messageParameters = {}) {
  return new AppError('', ErrorKind.UNKNOWN, { messageKey: 'order.pay.' + key, messageParameters })
}
</script>

<style lang="scss" scoped>
@import "./presentation.scss";
</style>
