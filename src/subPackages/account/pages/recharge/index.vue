<template>
  <AppPageShell>
    <template #header>
      <AppHeader :title="t('account.titles.recharge')" :show-back="true" />
    </template>

    <template #content>
      <AppContent width-mode="standard" padding="12px var(--page-padding-x, 16px) 30px">
        <view class="recharge-page">
          <view v-if="rechargeOrderId || rechargeCheckoutBatchId" class="service-card order-recharge-context">
            <text class="section-title">{{ t('account.recharge.orderTopUp') }}</text>
            <text class="section-desc">{{ t('account.recharge.orderTopUpHint') }}</text>
            <AppButton v-if="confirmedRechargeNo" block @tap="continueOrderPayment">
              {{ t('account.recharge.continueOrder') }}
            </AppButton>
          </view>

          <view
            v-if="pendingRechargeNo && !pendingScan && !ordinaryDraft"
            class="service-card pending-recharge"
          >
            <text class="section-title" role="status">{{ pendingDisplay.title }}</text>
            <AmountText
              v-if="pendingRequestAmount"
              class="pending-amount"
              :text="money(pendingRequestAmount)"
            />
            <view v-if="pendingPaymentChannel" class="pending-method">
              <AppIcon
                :name="pendingPaymentChannel.icon"
                :size="28"
                :color="pendingPaymentChannel.color"
                :use-original-color="pendingPaymentChannel.useOriginalColor"
              />
              <text>{{ pendingPaymentChannel.title }}</text>
            </view>
            <text class="section-desc" role="status">{{ pendingNotice || pendingDisplay.hint }}</text>
            <AppButton
              v-if="canResumePayment"
              block
              :loading="pendingAction === 'resume'"
              :disabled="pendingBusy"
              @tap="actOnRecharge(false)"
            >
              {{ t('account.recharge.resumePayment') }}
            </AppButton>
            <AppButton
              v-else
              block
              :loading="checkingRecharge"
              :disabled="pendingBusy"
              @tap="checkRechargeResult()"
            >
              {{ t(queryFailed ? 'account.recharge.refreshAgain' : 'account.recharge.checkProgress') }}
            </AppButton>
            <view class="pending-tools">
              <AppButton
                v-if="canCancelRecharge"
                variant="secondary"
                :loading="pendingAction === 'cancel'"
                :disabled="pendingBusy"
                @tap="actOnRecharge(true)"
              >
                {{
                  t(
                    pendingRechargeStatus === 5 || pendingExpired || queryFailed
                      ? 'account.recharge.verifyCancel'
                      : 'account.recharge.cancelPayment',
                  )
                }}
              </AppButton>
              <AppButton
                v-if="canResumePayment"
                variant="ghost"
                :loading="checkingRecharge"
                :disabled="pendingBusy"
                @tap="checkRechargeResult()"
              >
                {{ t('account.recharge.checkProgress') }}
              </AppButton>
              <AppButton v-else variant="ghost" @tap="leaveRecharge">
                {{ t('account.recharge.later') }}
              </AppButton>
            </view>
          </view>

          <view class="service-card recharge-overview">
            <view class="section-head">
              <text class="balance-label">{{ t('account.recharge.availableBalance') }}</text>
              <view class="records-entry">
                <AppButton size="sm" variant="ghost" @tap="goToRecords">
                  <text>{{ t('account.recharge.records') }}</text>
                  <AppIcon name="chevron-right" :size="14" />
                </AppButton>
              </view>
            </view>

            <view class="recharge-balance">
              <AmountText
                class="recharge-balance-value"
                :text="money(finance?.currentAccount?.availableBalance)"
              />
            </view>
            <view v-if="bonusRuleKey" class="bonus-rule" role="status">
              <AppIcon class="rule-icon" name="info" :size="16" color="currentColor" />
              <text class="rule-copy">{{ t(bonusRuleKey) }}</text>
            </view>
            <button v-if="pendingScan && !ordinaryDraft" class="previous-scan" @tap="showPreviousScan(false)">
              <text>{{ t('account.recharge.lastScan') }} {{ money(pendingRequestAmount) }}</text>
              <view class="previous-scan-link">
                <text>{{ t('account.recharge.scanDetails') }}</text>
                <AppIcon name="chevron-right" :size="14" />
              </view>
            </button>
          </view>

          <view v-if="!pendingRechargeNo || pendingScan || ordinaryDraft" class="service-card recharge-entry">
            <view class="recharge-form">
              <text class="form-label">{{ t('account.recharge.amount') }}</text>
              <view class="amount-input-wrap">
                <text class="amount-currency" aria-hidden="true">¥</text>
                <FinanceAmountInput
                  :label="t('account.recharge.amount')"
                  v-model="rechargeAmount"
                  prominent
                  class="amount-input"
                  :integer-digits="0"
                  :placeholder="t('account.recharge.amountPlaceholder')"
                  :disabled="rechargeReadOnly"
                  @change="handleAmountChanged"
                />
              </view>

              <view v-if="amountChoices.length" class="quick-amounts">
                <button
                  v-for="choice in amountChoices"
                  :key="choice.amount"
                  class="quick-amount"
                  :class="{ active: Number(rechargeAmount) === choice.amount }"
                  :disabled="rechargeReadOnly"
                  :aria-pressed="Number(rechargeAmount) === choice.amount"
                  hover-class="quick-amount--pressed"
                  @tap="selectQuickAmount(choice.amount)"
                >
                  <text>{{ choice.amount.toLocaleString('zh-CN') }}</text>
                  <text v-if="choice.bonusAmount > 0" class="tier-gift">
                    {{ t('account.recharge.tierGift', { gift: choice.bonusAmount }) }}
                  </text>
                </button>
              </view>
            </view>
            <view v-if="selectedPaymentChannel.receipt" class="funding-notice">
              <text>{{ t('account.recharge.bankTerms') }}</text>
            </view>
            <view class="channel-section">
              <text class="form-label">{{ t('account.recharge.paymentMethod') }}</text>
              <view
                v-if="visiblePaymentChannels.length"
                class="channel-picker"
                role="radiogroup"
                :aria-label="t('account.recharge.paymentMethod')"
              >
                <button
                  v-for="channel in visiblePaymentChannels"
                  :key="channel.key"
                  class="channel-card"
                  :class="{ unavailable: channel.disabled }"
                  role="radio"
                  :aria-checked="selectedChannel === channel.key && !channel.disabled"
                  :disabled="rechargeReadOnly || channel.disabled"
                  hover-class="none"
                  @tap="selectPaymentChannel(channel)"
                >
                  <AppIcon
                    :name="channel.icon"
                    :size="28"
                    :color="channel.color"
                    :use-original-color="channel.useOriginalColor"
                  />
                  <text class="channel-title">{{ channel.title }}</text>
                  <text v-if="channel.disabled" class="channel-unavailable">
                    {{ t('account.recharge.channelUnavailable') }}
                  </text>
                  <view
                    v-else
                    class="channel-check"
                    :class="{ 'is-selected': selectedChannel === channel.key }"
                    aria-hidden="true"
                  >
                    <AppIcon v-if="selectedChannel === channel.key" name="check" :size="14" color="#FFFFFF" />
                  </view>
                </button>
              </view>
            </view>

            <AppButton
              v-if="!selectedPaymentChannel.disabled"
              class="recharge-submit"
              block
              :loading="submitting || pendingAction === 'resume'"
              :disabled="
                rechargeReadOnly ||
                waitingForBalance ||
                selectedPaymentChannel.disabled ||
                (pendingScan && !ordinaryDraft && pendingBusy)
              "
              @tap="startRecharge"
            >
              <text>{{ rechargeButtonText }}</text>
            </AppButton>
            <AppButton
              v-if="showFormRetry"
              size="sm"
              variant="ghost"
              :disabled="rechargeLocked"
              @tap="retryForm"
            >
              {{ t('common.retry') }}
            </AppButton>
            <view v-if="paymentSupportHint" class="service-note">
              <AppIcon class="service-note-icon" name="info" :size="16" />
              <text class="service-note-copy">{{ paymentSupportHint }}</text>
            </view>
          </view>
        </view>
      </AppContent>
    </template>

    <template #overlay>
      <ConfirmPopup
        presentation="action-sheet"
        v-model="transferVisible"
        :title="t('account.recharge.uploadTransfer')"
        :confirm-text="
          confirmingRecharge ? t('account.recharge.sendingReceipt') : t('account.recharge.submitTransfer')
        "
        :confirm-disabled="!receiptPreview || choosingReceipt || confirmingRecharge"
        :dismiss-disabled="confirmingRecharge"
        :close-on-overlay="false"
        @close="clearTransfer"
        @confirm="submitTransfer"
      >
        <view class="transfer-content">
          <view class="transfer-summary">
            <text class="transfer-label">{{ t('account.recharge.amount') }}</text>
            <AmountText :text="money(transferAmount)" />
          </view>
          <button
            v-if="!receiptPreview"
            class="transfer-pick"
            :disabled="choosingReceipt"
            @click="pickReceipt"
          >
            <AppIcon name="upload" :size="26" color="#d7192d" />
            <text>{{ t('account.recharge.chooseReceipt') }}</text>
            <text class="transfer-hint">{{ t('account.recharge.receiptFormat') }}</text>
          </button>
          <template v-else>
            <image class="transfer-image" :src="receiptPreview" mode="aspectFit" @click="previewReceipt" />
            <view class="transfer-actions">
              <button :disabled="choosingReceipt || confirmingRecharge" @click="previewReceipt">
                {{ t('account.recharge.previewReceipt') }}
              </button>
              <button :disabled="choosingReceipt || confirmingRecharge" @click="pickReceipt">
                {{ t('account.recharge.replaceReceipt') }}
              </button>
            </view>
          </template>
          <text class="transfer-hint">{{ t('account.recharge.receiptGuide') }}</text>
          <text v-if="transferError" class="transfer-error" role="alert">{{ transferError }}</text>
        </view>
      </ConfirmPopup>

      <OnlinePaymentStatusPopup
        v-if="!ordinaryDraft"
        v-model="onlineFeedbackVisible"
        :phase="onlineFeedbackPhase"
        :error="onlineFeedbackError"
        :amount="pendingRequestAmount || rechargeAmount"
        :channel-name="pendingRechargeNo ? pendingPaymentChannel?.title : selectedPaymentChannel.title"
        :has-intent="Boolean(pendingRechargeNo)"
        :can-check="Boolean(pendingRechargeNo)"
        :can-retry="!pendingRechargeNo"
        :checking="checkingRecharge"
        @retry="retryOnlinePayment"
        @check="checkRechargeResult()"
      />

      <ConfirmPopup
        v-if="pendingScan && !ordinaryDraft"
        v-model="previousScanVisible"
        presentation="action-sheet"
        :title="t('account.recharge.lastScan')"
        :show-cancel="false"
        :show-confirm="false"
      >
        <view class="pending-recharge">
          <AmountText class="pending-amount" :text="money(pendingRequestAmount)" />
          <text class="native-qr-number">
            {{ t('account.recharge.qrNumber', { number: pendingRechargeNo }) }}
          </text>
          <text class="section-title" role="status">{{ pendingDisplay.title }}</text>
          <text class="section-desc" role="status">{{ previousScanHint }}</text>
          <AppButton
            v-if="canResumePayment && !replacingScan"
            block
            :disabled="pendingBusy"
            :loading="pendingAction === 'resume'"
            @tap="actOnRecharge(false)"
          >
            {{ t('account.recharge.scanAgain') }}
          </AppButton>
          <view class="pending-tools">
            <AppButton
              v-if="canCancelRecharge"
              variant="secondary"
              :disabled="pendingBusy"
              :loading="pendingAction === 'cancel'"
              @tap="actOnRecharge(true)"
            >
              {{ t('account.recharge.verifyCancel') }}
            </AppButton>
            <AppButton
              :variant="canResumePayment && !replacingScan ? 'ghost' : 'primary'"
              :loading="checkingRecharge"
              :disabled="pendingBusy"
              @tap="checkRechargeResult()"
            >
              {{ t(queryFailed ? 'account.recharge.refreshAgain' : 'account.recharge.checkProgress') }}
            </AppButton>
          </view>
        </view>
      </ConfirmPopup>

      <ConfirmPopup
        presentation="action-sheet"
        v-model="nativeQrVisible"
        @close="closeNativeQr"
        :title="t('account.recharge.qrTitle')"
        :show-cancel="false"
        :show-confirm="false"
      >
        <view class="native-qr-content">
          <view class="native-qr-summary">
            <text class="finance-meta">{{ t('account.recharge.amount') }}</text>
            <AmountText class="native-qr-amount" :text="money(nativeQrAmount)" />
          </view>
          <text class="native-qr-number">
            {{ t('account.recharge.qrNumber', { number: nativeQrNumber }) }}
          </text>

          <view v-if="nativeQrStatus === 2" class="native-qr-result" role="status">
            <view class="native-qr-success">
              <AppIcon name="check" :size="40" color="#168A52" />
            </view>
            <text class="native-qr-result-title">{{ t('account.recharge.successTitle') }}</text>
            <text class="native-qr-result-hint">{{ t('account.recharge.creditedHint') }}</text>
          </view>
          <view v-else-if="[3, 4].includes(nativeQrStatus)" class="native-qr-result" role="status">
            <text class="native-qr-result-title">{{ t('account.recharge.closedTitle') }}</text>
            <text class="native-qr-result-hint">{{ t('account.recharge.closedHint') }}</text>
          </view>
          <text v-else class="native-qr-hint">
            {{ t(nativeQrExpired ? 'account.recharge.qrExpired' : 'account.recharge.qrHint') }}
          </text>
          <text v-if="nativeQrCountdown && ![2, 3, 4].includes(nativeQrStatus)" class="native-qr-hint">
            {{ t('account.recharge.qrRemaining', { time: nativeQrCountdown }) }}
          </text>

          <view v-if="![2, 3, 4].includes(nativeQrStatus) && !nativeQrExpired" class="native-qr-code">
            <view v-for="(row, rowIndex) in nativeQrMatrix" :key="rowIndex" class="native-qr-row">
              <view
                v-for="(dark, columnIndex) in row"
                :key="columnIndex"
                class="native-qr-cell"
                :class="{ dark }"
              />
            </view>
          </view>
          <AppButton
            v-if="![2, 3, 4].includes(nativeQrStatus) && !nativeQrExpired"
            block
            variant="secondary"
            @tap="copyNativeQrLink"
          >
            {{ t('account.recharge.qrCopyLink') }}
          </AppButton>
          <AppButton
            v-if="![2, 3, 4].includes(nativeQrStatus)"
            block
            :loading="checkingRecharge"
            :disabled="checkingRecharge"
            @tap="checkRechargeResult()"
          >
            {{ t(checkingRecharge ? 'account.recharge.checking' : 'account.recharge.checkPaid') }}
          </AppButton>
          <AppButton v-else block variant="ghost" @tap="closeNativeQr">
            {{ t('account.recharge.qrClose') }}
          </AppButton>
        </view>
      </ConfirmPopup>
    </template>
  </AppPageShell>
</template>

<script setup>
import { computed, ref, watch, onScopeDispose } from 'vue'
import { onLoad, onShow, onHide, onUnload } from '@dcloudio/uni-app'

import { t, getLocale } from '@/shared/i18n/index.js'
import '@/subPackages/account/i18n/register.js'

import AppButton from '@/shared/ui/AppButton/AppButton.vue'
import AmountText from '@/shared/ui/AmountText/AmountText.vue'
import ConfirmPopup from '@/shared/ui/ConfirmPopup/ConfirmPopup.vue'
import { formatFinanceAmount as money } from '../../model/financeDisplay.js'
import AppHeader from '@/shared/ui/AppHeader/AppHeader.vue'
import AppPageShell from '@/shared/ui/AppPageShell/AppPageShell.vue'
import AppContent from '@/shared/ui/AppContent/AppContent.vue'
import FinanceAmountInput from '../../components/FinanceAmountInput.vue'
import AppIcon from '@/shared/ui/AppIcon/AppIcon.vue'
import OnlinePaymentStatusPopup from '@/shared/payments/OnlinePaymentStatusPopup.vue'

import { paymentFailureMessage } from '@/shared/payments/paymentFeedback.js'
import {
  ensurePaymentAvailable,
  executePaymentAction,
  paymentActionReady,
  normalizePaymentPlatform,
} from '@/shared/payments/paymentClient.js'

import { chooseReceipt } from '../../api/settlementFiles.js'
import { allowedAmount, submitBankRecharge } from '../../api/settlement.js'
import { getPaymentOptions, clearPaymentOptionsCache } from '@/shared/api/paymentOptions.js'
import {
  createAppRecharge,
  handlePendingRecharge,
  getRechargeStatus,
  getDealerFinanceContext,
} from '@/shared/api/dealerFinance.js'

import { DEALER_PERMISSIONS, useUserStore } from '@/shared/session/userStore.js'
import { navigator } from '@/app/navigation/navigator.js'
import { routes } from '@/app/config/routes.js'
import { openAppDialog } from '@/shared/composables/useAppDialog.js'
import { parseUtcToLocal } from '@/shared/utils/format.js'
import { createQrMatrix } from '@/shared/utils/qrMatrix.js'
import { createRechargeRealtime } from '@/subPackages/account/services/rechargeRealtime.js'
import { registerSessionCleanup, unregisterSessionCleanup } from '@/shared/session/sessionCleanup.js'

const uniPlatform = normalizePaymentPlatform(uni.getSystemInfoSync().uniPlatform)
const userStore = useUserStore()

const finance = ref(userStore.financeContext)
const financeRead = createFormRead(() => {
  finance.value = null
  userStore.updateFinanceContext()
})
const channelRead = createFormRead(clearChannels)

const quickAmounts = ref([])
const tiers = ref([])
const pendingBonus = ref(0)
const paymentChannels = ref([])

const canUseReceipt = computed(
  () =>
    !rechargeOrderId.value &&
    !rechargeCheckoutBatchId.value &&
    !pendingClientRequestId.value &&
    !pendingRechargeNo.value &&
    userStore.hasPermission(DEALER_PERMISSIONS.BALANCE_VIEW) &&
    userStore.hasPermission(DEALER_PERMISSIONS.BANK_RECHARGE),
)

const visiblePaymentChannels = computed(() =>
  paymentChannels.value
    .filter((channel) => (channel.receipt ? canUseReceipt.value : userStore.hasPermission('ONLINE_RECHARGE')))
    .map((channel) => ({
      ...channel,
      title: getLocale() === 'en-US' ? channel.nameEn || channel.name : channel.name,
      color: channel.receipt
        ? '#000000'
        : ['alipay', 'alipay_mini'].includes(channel.provider)
          ? '#1677FF'
          : '#1AAD19',
      useOriginalColor: channel.receipt || channel.useOriginalColor,
      icon: channel.receipt
        ? 'pay-bank-transfer'
        : ['pay-wechat', 'pay-alipay'].includes(channel.icon)
          ? channel.icon
          : 'wallet',
      disabled: availableProviders.value?.[channel.provider] === false,
    })),
)

const rechargeAmount = ref('')
const submitting = ref(false)

const transferVisible = ref(false)
const transferAmount = ref('')
const receiptPreview = ref('')
const choosingReceipt = ref(false)
const transferError = ref('')
let transferDraft = null

const confirmingRecharge = ref(false)
const rechargeLocked = computed(() => submitting.value || confirmingRecharge.value)
const rechargeReadOnly = computed(
  () =>
    rechargeLocked.value ||
    Boolean(pendingAction.value) ||
    (Boolean(pendingRechargeNo.value) && !pendingScan.value && !ordinaryDraft.value),
)

const selectedChannel = ref('')
const availableProviders = ref(null)

const pendingClientRequestId = ref('')
const pendingRequestAmount = ref('')
const pendingRequestChannel = ref('')
const pendingOrderId = ref(null)
const pendingRechargeStorageKey = 'finance:pending-app-recharge'
const rechargeOrderId = ref(null)
const rechargeCheckoutBatchId = ref(null)

const pendingStorageKey = computed(() => {
  if (rechargeCheckoutBatchId.value) {
    return `${pendingRechargeStorageKey}:checkout:${rechargeCheckoutBatchId.value}:default`
  }
  return rechargeOrderId.value
    ? `${pendingRechargeStorageKey}:order:${rechargeOrderId.value}`
    : pendingRechargeStorageKey
})

const onlineFeedbackVisible = ref(false)
const onlineFeedbackPhase = ref('error')
const onlineFeedbackError = ref(null)

const nativeQrVisible = ref(false)
const nativeQrLink = ref('')
const nativeQrNumber = ref('')
const nativeQrAmount = ref('')
const nativeQrMatrix = ref([])
const nativeQrStatus = ref(0)
const nativeQrExpiresAt = ref('')
const nativeQrNow = ref(Date.now())

const nativeQrSeconds = computed(() => {
  const expires = parseUtcToLocal(nativeQrExpiresAt.value).getTime()
  return Number.isFinite(expires) ? Math.max(0, Math.ceil((expires - nativeQrNow.value) / 1000)) : null
})
const nativeQrExpired = computed(() => nativeQrSeconds.value === 0)
const nativeQrCountdown = computed(() =>
  nativeQrSeconds.value === null
    ? ''
    : String(Math.floor(nativeQrSeconds.value / 60)).padStart(2, '0') +
      ':' +
      String(nativeQrSeconds.value % 60).padStart(2, '0'),
)
let nativeQrTimer = null
let nativeQrExpiryChecked = ''

const pendingRechargeNo = ref('')
const previousScanVisible = ref(false)
const replacingScan = ref(false)
const pendingRechargeStatus = ref(5)
const pendingExpiresAt = ref('')
const pendingNotice = ref('')
const queryFailed = ref(false)
const checkingRecharge = ref(false)
const pendingAction = ref('')
const pendingBusy = computed(
  () => Boolean(pendingAction.value) || checkingRecharge.value || rechargeLocked.value,
)
const confirmedRechargeNo = ref('')
const lastFinalRecharge = ref(null)
let rechargeCheckPromise = null

let pageVisible = true
let successNoticePending = false

const rechargeRealtime = createRechargeRealtime({
  getToken: () => userStore.token,
  refresh: ({ reason } = {}) => {
    // 普通充值返回表单后只响应到账通知，不因重新订阅或断线轮询原单。
    if (ordinaryDraft.value && !nativeQrVisible.value && ['subscribed', 'fallback'].includes(reason))
      return pendingRechargeStatus.value
    return checkRechargeResult({ silent: true, afterCurrent: true })
  },
})

/** 可见待支付页独占实时连接，终态、退出账号及页面隐藏立即释放。 */
function syncRechargeRealtime() {
  if (pageVisible && pendingRechargeNo.value && userStore.token)
    rechargeRealtime.start(pendingRechargeNo.value)
  else rechargeRealtime.stop()
}

const rechargeCleanupKey = 'finance-recharge-' + Date.now() + '-' + Math.random().toString(36).slice(2)

/** 统一退出会话钩子主动关闭缓存页连接，并清除该页所有待支付显示上下文。 */
function resetRechargeSession() {
  clearTransfer()
  stopFormReads()
  finance.value = null
  clearChannels()
  pendingBonus.value = 0
  selectedChannel.value = ''
  rechargeAmount.value = ''
  clearPaymentOptionsCache()
  stopNativeQrClock()
  rechargeRealtime.stop()
  onlineFeedbackVisible.value = false
  onlineFeedbackError.value = null
  nativeQrVisible.value = false
  nativeQrMatrix.value = []
  nativeQrLink.value = ''
  nativeQrAmount.value = ''
  successNoticePending = false
  clearPendingRequest()
}

registerSessionCleanup(rechargeCleanupKey, resetRechargeSession)
onScopeDispose(() => {
  clearTransfer()
  pageVisible = false
  detachReturnEvents()
  stopFormReads()
  stopNativeQrClock()
  rechargeRealtime.stop()
  unregisterSessionCleanup(rechargeCleanupKey)
})

watch(() => pendingRechargeNo.value, syncRechargeRealtime)
watch(
  canUseReceipt,
  (allowed) => {
    if (!allowed) clearTransfer()
  },
  { flush: 'sync' },
)
watch(
  () => [userStore.token, userStore.userId, userStore.dealerId],
  ([token, userId, dealerId], previous) => {
    if (
      !token ||
      (previous?.[1] != null && previous[1] !== userId) ||
      (previous?.[2] != null && previous[2] !== dealerId)
    ) {
      resetRechargeSession()
    } else {
      if (transferDraft && token !== transferDraft.token) clearTransfer()
      syncRechargeRealtime()
    }
  },
  { flush: 'sync' },
)

// 普通线上单只订阅到账变化，允许独立编辑下一笔。订单及批次补款仍由原单控制。
const ordinaryDraft = computed(
  () =>
    !orderTopUp.value && Boolean(pendingRechargeNo.value) && [0, 1, 5].includes(pendingRechargeStatus.value),
)
const editingDraft = computed(
  () =>
    ordinaryDraft.value ||
    pendingScan.value ||
    (!orderTopUp.value && !pendingRechargeNo.value && Boolean(pendingClientRequestId.value)),
)

// 补款处理原单时使用原渠道。
const pendingPaymentChannel = computed(() =>
  visiblePaymentChannels.value.find((item) => item.key === pendingRequestChannel.value),
)

// 截止时间只影响续付展示。过期和离开页面均不能释放原单。
const pendingExpired = computed(
  () =>
    Boolean(pendingExpiresAt.value) && parseUtcToLocal(pendingExpiresAt.value).getTime() <= nativeQrNow.value,
)
const canCancelRecharge = computed(
  () =>
    userStore.hasPermission('ONLINE_RECHARGE') &&
    Boolean(pendingClientRequestId.value) &&
    [0, 5].includes(pendingRechargeStatus.value),
)
const canResumePayment = computed(
  () =>
    userStore.hasPermission('ONLINE_RECHARGE') &&
    pendingRechargeStatus.value === 0 &&
    !pendingExpired.value &&
    !queryFailed.value &&
    Boolean(pendingPaymentChannel.value) &&
    !pendingPaymentChannel.value.disabled,
)

const pendingDisplay = computed(() => {
  if (pendingRechargeStatus.value === 1)
    return { title: t('account.recharge.processingTitle'), hint: t('account.recharge.processingHint') }
  if (pendingRechargeStatus.value === 6)
    return { title: t('account.recharge.reviewTitle'), hint: t('account.recharge.reviewHint') }
  if (pendingRechargeStatus.value !== 0 || queryFailed.value)
    return { title: t('account.recharge.confirmingPayment'), hint: t('account.recharge.confirmingHint') }
  if (pendingExpired.value)
    return { title: t('account.recharge.originalExpired'), hint: t('account.recharge.expiredHint') }
  return {
    title: t('account.recharge.awaitingPayment'),
    hint: t(canResumePayment.value ? 'account.recharge.progressHint' : 'account.recharge.unavailableHint'),
  }
})

/** 仅返回上一页，再次进入时从原请求恢复并刷新。 */
function leaveRecharge() {
  navigator.back()
}

// 扫码单凭证与表单草稿分离，渠道暂时下线也要能查看旧单。
const pendingScan = computed(
  () =>
    Boolean(pendingRechargeNo.value) &&
    (pendingRequestChannel.value === 'wechat_native' ||
      pendingPaymentChannel.value?.native ||
      pendingRechargeNo.value === nativeQrNumber.value),
)
const sameScanDraft = computed(
  () =>
    pendingScan.value &&
    selectedChannel.value === pendingRequestChannel.value &&
    /^\d+(?:\.\d{1,2})?$/.test(rechargeAmount.value.trim()) &&
    Number(rechargeAmount.value) === Number(pendingRequestAmount.value),
)
const previousScanHint = computed(() => {
  if (pendingNotice.value) return pendingNotice.value
  if (replacingScan.value && canCancelRecharge.value) return t('account.recharge.replaceScanHint')
  return pendingDisplay.value.hint
})

/** 从余额区查看旧单或在准备换单时核实，不改变表单和支付状态。 */
function showPreviousScan(replace) {
  if (!pendingScan.value) return
  nativeQrNow.value = Date.now()
  replacingScan.value = replace
  previousScanVisible.value = true
}

const selectedPaymentChannel = computed(
  () =>
    visiblePaymentChannels.value.find((item) => item.key === selectedChannel.value) || {
      key: selectedChannel.value,
      title: '',
      provider: '',
      disabled: true,
    },
)
const rechargeButtonText = computed(() => {
  if (pendingScan.value && !ordinaryDraft.value) {
    if (sameScanDraft.value && canResumePayment.value) return t('account.recharge.scanAgain')
    return t(canCancelRecharge.value ? 'account.recharge.replaceScan' : 'account.recharge.lastScan')
  }
  if (selectedPaymentChannel.value.receipt) return t('account.recharge.uploadTransfer')
  return submitting.value ? t('account.recharge.starting') : t('account.recharge.start')
})

const paymentSupportHint = computed(() => {
  if (!visiblePaymentChannels.value.length) {
    if (recoverForm.value && channelRead.status.value !== 'ready') return ''
    return t('account.recharge.noPaymentMethod')
  }
  if (!selectedPaymentChannel.value.title) return ''
  if (selectedPaymentChannel.value.receipt) return ''
  if (selectedPaymentChannel.value.native) return t('account.recharge.wechatNativeHint')
  if (availableProviders.value && availableProviders.value[selectedPaymentChannel.value.provider] === false) {
    return t('account.recharge.unsupportedHint', { channel: selectedPaymentChannel.value.title })
  }
  return ''
})

/** 路由只提供本地订单ID；ERP单号由后端校验，充值成功不自动扣款。 */
onLoad((options = {}) => {
  const id = Number(options.orderId)
  const batchId = Number(options.checkoutBatchId)
  rechargeCheckoutBatchId.value = Number.isSafeInteger(batchId) && batchId > 0 ? batchId : null
  rechargeOrderId.value = !rechargeCheckoutBatchId.value && Number.isSafeInteger(id) && id > 0 ? id : null
  if (rechargeOrderId.value || rechargeCheckoutBatchId.value) {
    if (Number(options.amount) > 0) rechargeAmount.value = Number(options.amount).toFixed(2)
  }
  if (typeof options.channel === 'string') selectedChannel.value = options.channel
  // #ifdef H5
  if (uniPlatform === 'h5' && recoverForm.value && typeof window !== 'undefined') {
    returnPage = topPage()
    if (!returnPage) return
    window.addEventListener('pagehide', cachePage)
    window.addEventListener('pageshow', restoreCachedPage)
  }
  // #endif
})

/** 继续订单收银台，扣款仍需用户确认并由后端重新检查订单状态。 */
function continueOrderPayment() {
  if (rechargeCheckoutBatchId.value)
    navigator.redirectTo(routes.order.checkoutPay(rechargeCheckoutBatchId.value))
  else if (rechargeOrderId.value) navigator.redirectTo(routes.order.pay(rechargeOrderId.value))
}

const recoverForm = computed(() => !orderTopUp.value && ['app', 'h5'].includes(uniPlatform))
let formActive = false
let returnPage = null

// #ifdef H5
/** 同一路径可能同时保留普通充值和补款页，按页面实例区分各自的恢复事件。 */
function topPage() {
  const pages = getCurrentPages()
  return pages[pages.length - 1]
}

function cachePage(event) {
  if (event.persisted && pageVisible) hideRecharge()
}

function restoreCachedPage(event) {
  if (event.persisted && returnPage && userStore.token) showRecharge()
}
// #endif

function detachReturnEvents() {
  // #ifdef H5
  if (returnPage && typeof window !== 'undefined') {
    returnPage = null
    window.removeEventListener('pagehide', cachePage)
    window.removeEventListener('pageshow', restoreCachedPage)
  }
  // #endif
}

/** H5 历史恢复和前台事件共用入口，只允许可见栈顶实例读取一次。 */
function showRecharge() {
  if (recoverForm.value && formActive) return
  // #ifdef H5
  if (returnPage && (returnPage !== topPage() || globalThis.document?.visibilityState === 'hidden')) return
  // #endif

  formActive = true
  pageVisible = true
  if (nativeQrVisible.value) startNativeQrClock()
  if (successNoticePending) announceRechargeSuccess()

  const attempt = recoverForm.value ? 0 : -1
  loadFinance(attempt)
  restorePendingRequest()
  loadRechargeChannels(true, attempt)
  checkPaymentAvailability()

  if (ordinaryDraft.value) {
    previousScanVisible.value = false
    onlineFeedbackVisible.value = false
  } else if (pendingRechargeNo.value) checkRechargeResult({ silent: true })
  syncRechargeRealtime()
}

function hideRecharge() {
  stopFormReads()
  previousScanVisible.value = false
  closeNativeQr()
  pageVisible = false
  rechargeRealtime.stop()
}

onShow(showRecharge)
onHide(hideRecharge)
onUnload(() => {
  detachReturnEvents()
  clearTransfer()
  stopFormReads()
  stopNativeQrClock()
  pageVisible = false
  rechargeRealtime.stop()
})

const retryDelays = [800, 2200]
const waitingForBalance = computed(() => recoverForm.value && financeRead.status.value === 'loading')

const showFormRetry = computed(
  () => recoverForm.value && (channelRead.status.value === 'failed' || financeRead.status.value === 'failed'),
)

/** 每项展示数据独立计次。隐藏、切号及新的读取会使旧响应和定时器失效。 */
function createFormRead(clearUnauthorized) {
  const status = ref('idle')
  let generation = 0
  let timer

  function stop() {
    generation++
    clearTimeout(timer)
    status.value = 'idle'
  }

  async function read(load, apply, attempt) {
    if (!pageVisible) return
    clearTimeout(timer)
    const current = ++generation
    const { userId, dealerId, token } = userStore
    const active = () =>
      pageVisible && current === generation && userId === userStore.userId && dealerId === userStore.dealerId
    status.value = 'loading'
    let result
    let error
    try {
      result = await load()
    } catch (cause) {
      error = cause
    }
    if (!active()) return
    // 补款和小程序延续原规则，令牌变更只丢弃旧响应。
    if (!recoverForm.value && token !== userStore.token) return
    if (result && token === userStore.token) {
      apply(result)
      status.value = 'ready'
      return true
    }

    if (
      recoverForm.value &&
      token === userStore.token &&
      ['auth', 'permission', 'frozen'].includes(error?.kind)
    ) {
      clearUnauthorized()
      status.value = 'failed'
      return false
    }
    // 同一账号刷新令牌时丢弃原结果。仅展示读取可重试，确认和提交不进入定时器。
    const retryable =
      token !== userStore.token ||
      error?.errorCode === 'STALE_SESSION_RESPONSE' ||
      error?.retryable === true ||
      (!error?.kind && error?.retryable !== false)
    if (retryable && userStore.token && recoverForm.value && attempt >= 0 && attempt < retryDelays.length) {
      timer = setTimeout(() => {
        if (active() && userStore.token) read(load, apply, attempt + 1)
      }, retryDelays[attempt])
    } else {
      status.value = 'failed'
    }
    return false
  }

  return { status, read, stop }
}

function stopFormReads() {
  formActive = false
  financeRead.stop()
  channelRead.stop()
}

/** 自动恢复耗尽后仅手动重读失败项，不触发支付或查单。 */
function retryForm() {
  if (!pageVisible || rechargeLocked.value || !showFormRetry.value) return
  if (financeRead.status.value === 'failed') loadFinance()
  if (channelRead.status.value === 'failed') loadRechargeChannels(true)
}

async function loadRechargeChannels(refresh = false, attempt = -1) {
  const load = () =>
    getPaymentOptions({
      scene: 'recharge',
      platform: uniPlatform,
      refresh,
      includeReceipt: !rechargeOrderId.value && !rechargeCheckoutBatchId.value,
    })
  const loaded = await channelRead.read(
    load,
    (ui) => {
      paymentChannels.value = ui.methods
      quickAmounts.value = ui.quickAmounts
      tiers.value = ui.methods.some((channel) => !channel.receipt) ? ui.tiers : []
      if (editingDraft.value) {
        const available = visiblePaymentChannels.value.filter((item) => !item.disabled)
        if (!available.some((item) => item.key === selectedChannel.value))
          selectedChannel.value =
            available.find((item) => item.key === pendingRequestChannel.value)?.key || available[0]?.key || ''
      } else if (pendingClientRequestId.value) selectedChannel.value = pendingRequestChannel.value
      else if (!selectedChannel.value)
        selectedChannel.value = visiblePaymentChannels.value.find((item) => !item.disabled)?.key || ''
      else if (!visiblePaymentChannels.value.some((item) => item.key === selectedChannel.value))
        selectedChannel.value = ''
    },
    attempt,
  )
  if (loaded === false && !recoverForm.value) clearChannels()
  return loaded
}

function clearChannels() {
  paymentChannels.value = []
  quickAmounts.value = []
  tiers.value = []
}

/** 余额只接受当前可见页面、当前登录主体最后一次读取的结果。 */
function loadFinance(attempt = -1) {
  return financeRead.read(
    getDealerFinanceContext,
    (context) => {
      finance.value = context
      userStore.updateFinanceContext(context)
    },
    attempt,
  )
}

function contactFinance() {
  navigator.navigateTo(routes.content.help())
}

/** 普通充值恢复到账订阅和草稿；订单补款还需保留原请求供续付。 */
function restorePendingRequest() {
  const pending = uni.getStorageSync(pendingStorageKey.value)
  if (
    !pending ||
    !pending.clientRequestId ||
    !Number.isFinite(pending.confirmedBonus) ||
    pending.confirmedBonus < 0 ||
    (pending.userId && pending.userId !== String(userStore.userId || '')) ||
    (pending.dealerId && pending.dealerId !== String(userStore.dealerId || ''))
  ) {
    uni.removeStorageSync(pendingStorageKey.value)
    return
  }
  pendingBonus.value = pending.confirmedBonus
  pendingClientRequestId.value = String(pending.clientRequestId || '')
  pendingRequestAmount.value = String(pending.amount || '')
  pendingRequestChannel.value = String(pending.channel || 'wechat')
  pendingOrderId.value = pending.orderId || null
  pendingRechargeNo.value = String(pending.rechargeNo || '')
  pendingRechargeStatus.value = Number(pending.status ?? 5)
  pendingExpiresAt.value = String(pending.expiresAtUtc || '')
  nativeQrNow.value = Date.now()
  if (
    (!editingDraft.value || !selectedChannel.value) &&
    visiblePaymentChannels.value.some((item) => item.key === pendingRequestChannel.value && !item.disabled)
  ) {
    selectedChannel.value = pendingRequestChannel.value
  }
  if (!rechargeAmount.value && pendingRequestAmount.value) rechargeAmount.value = pendingRequestAmount.value
}

/** 检查当前 App 安装包是否编入各支付能力；H5 和未配置包不允许伪装可支付。 */
function checkPaymentAvailability() {
  if (uniPlatform !== 'app') {
    availableProviders.value = {}
    return
  }
  uni.getProvider({
    service: 'payment',
    success: (result) => {
      const providers = Array.isArray(result.provider) ? result.provider : []
      availableProviders.value = { wxpay: providers.includes('wxpay'), alipay: providers.includes('alipay') }
    },
    fail: () => {
      availableProviders.value = { wxpay: false, alipay: false }
    },
  })
}

/** 选择支付渠道；银行收银台等未启用渠道只展示规划状态，不发起请求。 */
function selectPaymentChannel(channel) {
  if (
    channel.disabled ||
    rechargeReadOnly.value ||
    !visiblePaymentChannels.value.some((item) => item.key === channel.key && !item.disabled)
  )
    return
  if (selectedChannel.value !== channel.key && pendingClientRequestId.value && !editingDraft.value) {
    uni.showToast({ title: t('account.recharge.retryOriginal'), icon: 'none' })
    return
  }
  selectedChannel.value = channel.key
}

const orderTopUp = computed(() => Boolean(rechargeOrderId.value || rechargeCheckoutBatchId.value))
const negativePrincipal = computed(
  () => finance.value?.canViewBalance && Number(finance.value.currentAccount?.cashBalance) < 0,
)

/** 仅在有权查看的普通本金为负时解释本次无赠送。 */
const bonusRuleKey = computed(() => {
  const channel = selectedPaymentChannel.value
  if (orderTopUp.value || channel.receipt || (!editingDraft.value && pendingRechargeNo.value)) return ''
  if (!channel.key || channel.disabled) return ''
  return negativePrincipal.value ? 'account.recharge.negativePrincipal' : ''
})

const eligibleTiers = computed(() => {
  const channel = selectedPaymentChannel.value
  if (orderTopUp.value || !channel.key || channel.receipt || channel.disabled) return []
  // 普通本金为负时不能参与赠送，零赠送档位仍是普通充值快捷金额。
  return !Number.isFinite(finance.value?.currentAccount?.cashBalance) || negativePrincipal.value
    ? tiers.value.filter((tier) => tier.bonusAmount === 0)
    : tiers.value
})
const amountChoices = computed(() => {
  const amounts = new Map(quickAmounts.value.map((amount) => [amount, { amount, bonusAmount: 0 }]))
  for (const tier of eligibleTiers.value) amounts.set(tier.amount, tier)
  return [...amounts.values()].sort((left, right) => left.amount - right.amount)
})
const matchedBonus = computed(() => {
  if (orderTopUp.value || selectedPaymentChannel.value.receipt) return 0
  const amount = rechargeAmount.value.trim()
  if (!/^\d+(?:\.\d{1,2})?$/.test(amount)) return 0
  if (pendingRechargeNo.value && !ordinaryDraft.value && pendingRequestAmount.value === amount)
    return pendingBonus.value
  return eligibleTiers.value.find((tier) => tier.amount === Number(amount))?.bonusAmount ?? 0
})
const creditedAmount = computed(
  () => (Math.round(Number(rechargeAmount.value) * 100) + Math.round(matchedBonus.value * 100)) / 100,
)

/** 扫码单仍由原请求标识保护，编辑草稿不能丢掉原单。 */
function handleAmountChanged() {
  if (pendingRechargeNo.value || (!orderTopUp.value && pendingClientRequestId.value)) return
  if (pendingRequestAmount.value && rechargeAmount.value !== pendingRequestAmount.value) clearPendingRequest()
}

/** 使用快捷金额并执行与手动输入相同的幂等键保护。 */
function selectQuickAmount(amount) {
  if (rechargeReadOnly.value) return
  rechargeAmount.value = String(amount)
  handleAmountChanged()
}

/** 记录一次确认使用的请求号。只在补款重试或同一次确认内复用。 */
function ensureClientRequestId(amount, channel, confirmedBonus) {
  if (
    pendingClientRequestId.value &&
    pendingRequestAmount.value === amount &&
    pendingRequestChannel.value === channel &&
    pendingOrderId.value === rechargeOrderId.value
  )
    return pendingClientRequestId.value
  pendingClientRequestId.value = `app-${channel}-recharge-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  pendingRequestAmount.value = amount
  pendingBonus.value = confirmedBonus
  pendingRequestChannel.value = channel
  pendingOrderId.value = rechargeOrderId.value
  uni.setStorageSync(pendingStorageKey.value, {
    clientRequestId: pendingClientRequestId.value,
    userId: String(userStore.userId || ''),
    dealerId: String(userStore.dealerId || ''),
    amount,
    confirmedBonus,
    channel,
    orderId: rechargeOrderId.value,
    createdAt: Date.now(),
  })
  return pendingClientRequestId.value
}

/** 清理已不再可复用的本地充值幂等上下文。 */
function clearPendingRequest() {
  const requestId = pendingClientRequestId.value
  previousScanVisible.value = false
  replacingScan.value = false
  pendingExpiresAt.value = ''
  pendingNotice.value = ''
  queryFailed.value = false
  pendingBonus.value = 0
  pendingClientRequestId.value = ''
  pendingRequestAmount.value = ''
  pendingRechargeNo.value = ''
  const storedId = uni.getStorageSync(pendingStorageKey.value)?.clientRequestId
  if (orderTopUp.value || !storedId || storedId === requestId) uni.removeStorageSync(pendingStorageKey.value)
}

/** 保存本次单号供到账通知定位。其他页面已发起的新请求不被旧应答覆盖。 */
function rememberRecharge(response) {
  if (!response.rechargeNo) return
  pendingRechargeStatus.value = Number(response.status ?? 5)
  pendingExpiresAt.value = String(response.expiresAtUtc || '')
  pendingRechargeNo.value = String(response.rechargeNo || '')
  const existing = uni.getStorageSync(pendingStorageKey.value) || {}
  if (
    !orderTopUp.value &&
    existing.clientRequestId &&
    existing.clientRequestId !== pendingClientRequestId.value
  )
    return
  uni.setStorageSync(pendingStorageKey.value, {
    ...existing,
    userId: String(userStore.userId || ''),
    dealerId: String(userStore.dealerId || ''),
    rechargeNo: pendingRechargeNo.value,
    clientRequestId: pendingClientRequestId.value,
    amount: pendingRequestAmount.value,
    channel: pendingRequestChannel.value,
    status: pendingRechargeStatus.value,
    expiresAtUtc: pendingExpiresAt.value,
    createdAt: existing.createdAt || Date.now(),
  })
}

/** 使用服务端已提交状态更新界面；支付SDK回调本身不能确认到账。 */
function applyRechargeResult(response) {
  queryFailed.value = false
  pendingNotice.value = ''
  nativeQrNow.value = Date.now()
  const status = Number(response.status ?? 5)
  if (status !== pendingRechargeStatus.value && ![2, 3, 4].includes(status)) {
    const saved = uni.getStorageSync(pendingStorageKey.value)
    if (
      saved?.rechargeNo === pendingRechargeNo.value &&
      saved.clientRequestId === pendingClientRequestId.value
    )
      uni.setStorageSync(pendingStorageKey.value, { ...saved, status })
  }
  pendingRechargeStatus.value = status
  const number = String(response.rechargeNo || pendingRechargeNo.value || '')
  if (response.status === 2) {
    lastFinalRecharge.value = { rechargeNo: number, status: response.status }
    onlineFeedbackPhase.value = 'paid'
    onlineFeedbackError.value = null
    if (nativeQrNumber.value === number) {
      nativeQrStatus.value = 2
      stopNativeQrClock()
      nativeQrMatrix.value = []
      nativeQrLink.value = ''
    }
    clearPendingRequest()
    if (confirmedRechargeNo.value !== number || !number) {
      confirmedRechargeNo.value = number
      announceRechargeSuccess()
    }
  } else if ([3, 4].includes(response.status)) {
    lastFinalRecharge.value = { rechargeNo: number, status: response.status }
    onlineFeedbackPhase.value = 'closed'
    onlineFeedbackError.value = null
    if (nativeQrNumber.value === number) {
      nativeQrStatus.value = response.status
      stopNativeQrClock()
      nativeQrMatrix.value = []
      nativeQrLink.value = ''
    }
    clearPendingRequest()
  }
}

/** 后台确认的成功提示留到页面可见时显示，避免从支付工具返回前被吞掉。 */
function announceRechargeSuccess() {
  successNoticePending = true
  if (!pageVisible) return
  successNoticePending = false
  uni.showToast({ title: t('account.recharge.successTitle'), icon: 'success' })
}

/** 新建及续付都只调起服务端确认的原始参数，终态或身份变化后忽略迟到结果。 */
async function launchRecharge(response, channel, isCurrent) {
  const executed = await executePaymentAction(response.clientAction, {
    invalidMessage: t('account.recharge.createFailed', { channel: channel.title }),
    unavailableMessage: t('account.recharge.unavailableContent', { channel: channel.title }),
    expectedType: channel.action,
    expectedChannel: channel.key,
    isCurrent,
  })
  if (!isCurrent() || pendingRechargeNo.value !== response.rechargeNo) return
  if (executed?.type === 'qr_code') {
    openNativeQr({ ...response, codeUrl: executed.codeUrl })
    return
  }
  if (response.rechargeNo && lastFinalRecharge.value?.rechargeNo === response.rechargeNo) return
  if (ordinaryDraft.value && ['mini_program', 'web_redirect'].includes(executed?.type)) return
  const confirmedStatus = await checkRechargeResult({ silent: true })
  if ([2, 3, 4].includes(confirmedStatus)) return
  await showPaymentResultPending()
}

/** 用户主动续付或取消。既有充值单不能再次调用建单接口。 */
async function actOnRecharge(cancel) {
  if (pendingBusy.value || !pageVisible) return
  nativeQrNow.value = Date.now()
  if (cancel ? !canCancelRecharge.value : !canResumePayment.value) return
  const rechargeNo = pendingRechargeNo.value
  const clientRequestId = pendingClientRequestId.value
  const channel = pendingPaymentChannel.value
  const key = pendingStorageKey.value
  const token = userStore.token
  const user = userStore.userId
  const dealer = userStore.dealerId
  if (!rechargeNo || !clientRequestId) return
  const isCurrent = () =>
    pageVisible &&
    key === pendingStorageKey.value &&
    token === userStore.token &&
    user === userStore.userId &&
    dealer === userStore.dealerId &&
    rechargeNo === pendingRechargeNo.value &&
    clientRequestId === pendingClientRequestId.value
  pendingAction.value = cancel ? 'cancel' : 'resume'
  try {
    if (cancel) {
      const confirmed = await openAppDialog({
        title: t('account.recharge.cancelQuestion'),
        description: t('account.recharge.cancelDetail'),
        confirmText: t('account.recharge.confirmCancel'),
        cancelText: t('account.recharge.keepPayment'),
      })
      if (!confirmed || !isCurrent() || !canCancelRecharge.value) return
    }
    const result = await handlePendingRecharge({ rechargeNo, clientRequestId, cancel })
    if (!isCurrent()) return
    if (result.rechargeNo !== rechargeNo || result.channel !== pendingRequestChannel.value)
      throw new Error(t('account.recharge.checkFailed'))
    if (result.status === 2) {
      applyRechargeResult(result)
      await loadFinance()
      return
    }
    if (
      [3, 4].includes(result.status) ||
      (result.channelClosed && (result.status === 0 || (cancel && result.status === 5)))
    ) {
      applyRechargeResult({ ...result, status: result.channelClosed ? 4 : result.status })
      closeNativeQr()
      onlineFeedbackVisible.value = false
      uni.showToast({
        title: t(
          cancel && (result.status === 4 || result.channelClosed)
            ? 'account.recharge.cancelled'
            : 'account.recharge.closedTitle',
        ),
        icon: 'none',
      })
      return
    }
    if (
      !cancel &&
      result.status === 0 &&
      canResumePayment.value &&
      channel.key === pendingPaymentChannel.value?.key &&
      paymentActionReady(result.clientAction) &&
      parseUtcToLocal(result.expiresAtUtc).getTime() > Date.now()
    ) {
      await launchRecharge(result, channel, isCurrent)
      return
    }
    applyRechargeResult(result)
    if (result.expiresAtUtc) pendingExpiresAt.value = result.expiresAtUtc
    if (pendingScan.value && !nativeQrVisible.value) showPreviousScan(false)
    if (result.status === 1 || result.status === 6) return
    pendingNotice.value = t(cancel ? 'account.recharge.cancelPending' : 'account.recharge.resumePending')
  } catch (error) {
    if (isCurrent()) {
      pendingNotice.value = cancel ? t('account.recharge.cancelPending') : paymentFailureMessage(error, t)
      if (pendingScan.value && !nativeQrVisible.value) showPreviousScan(false)
    }
  } finally {
    pendingAction.value = ''
  }
}

/** 手动、推送及回到前台均只读本地事实；推送到达在途查询时追加一次读取以覆盖提交竞态。 */
function checkRechargeResult({ silent = false, afterCurrent = false } = {}) {
  if (rechargeCheckPromise)
    return afterCurrent
      ? rechargeCheckPromise.then(() => checkRechargeResult({ silent }))
      : rechargeCheckPromise
  const rechargeNo = pendingRechargeNo.value
  const statusToken = userStore.token
  const statusUser = userStore.userId
  const statusDealer = userStore.dealerId
  const isCurrent = () =>
    pendingRechargeNo.value === rechargeNo &&
    userStore.token === statusToken &&
    userStore.userId === statusUser &&
    userStore.dealerId === statusDealer
  if (!rechargeNo) return Promise.resolve(null)
  checkingRecharge.value = true
  rechargeCheckPromise = (async () => {
    try {
      const response = await getRechargeStatus(rechargeNo)
      if (!isCurrent()) return null
      if (String(response.rechargeNo) !== rechargeNo) throw new Error(t('account.recharge.checkFailed'))
      const unchanged = pendingRechargeStatus.value === response.status
      applyRechargeResult(response)
      if (response.status === 2) await loadFinance()
      else if (!nativeQrVisible.value && !onlineFeedbackVisible.value && ![3, 4].includes(response.status)) {
        if (!silent && pageVisible && unchanged)
          uni.showToast({ title: t('account.recharge.refreshUnchanged'), icon: 'none' })
      } else if (!silent && pageVisible)
        uni.showToast({
          title: t(
            [3, 4].includes(response.status)
              ? 'account.recharge.closedTitle'
              : 'account.recharge.stillPending',
          ),
          icon: 'none',
        })
      return response.status
    } catch (error) {
      if (!isCurrent()) return null
      queryFailed.value = true
      pendingNotice.value = t('account.recharge.refreshFailed')
      if (!silent && pageVisible && (nativeQrVisible.value || onlineFeedbackVisible.value))
        uni.showToast({ title: paymentFailureMessage(error, t), icon: 'none' })
      return null
    } finally {
      checkingRecharge.value = false
      rechargeCheckPromise = null
    }
  })()
  return rechargeCheckPromise
}

/** 确认时突出实付金额，只在命中活动时列出赠送、合计和提现限制。 */
function rechargeSummary(amount, bonus, channel) {
  const rows = [{ label: t('account.recharge.amount'), value: money(amount), primary: true }]
  if (bonus > 0) {
    rows.push(
      { label: t('account.recharge.bonusAmount'), value: '+' + money(bonus) },
      { label: t('account.recharge.creditedTotal'), value: money(creditedAmount.value) },
    )
  }
  let method = channel.title
  if (channel.key === 'sqb_wechat') method = t('account.recharge.wechat')
  if (channel.key === 'sqb_alipay') method = t('account.recharge.alipay')
  rows.push({ label: t('account.recharge.paymentMethod'), value: method })
  return { rows, note: bonus > 0 ? t('account.recharge.promoTerms') : '' }
}

/** 发起选定渠道 APP 充值，所有终态均以服务端回调或查单处理后的充值记录为准。 */
async function startRecharge() {
  if (rechargeLocked.value || pendingAction.value || !pageVisible || waitingForBalance.value) return
  const startedBy = JSON.stringify([userStore.token, userStore.userId, userStore.dealerId])
  const expectedRequest = pendingClientRequestId.value
  if (!ordinaryDraft.value && pendingScan.value) {
    if (pendingBusy.value) return
    nativeQrNow.value = Date.now()
    if (sameScanDraft.value && canResumePayment.value) return actOnRecharge(false)
    return showPreviousScan(canCancelRecharge.value)
  }
  if (!ordinaryDraft.value && pendingRechargeNo.value) return checkRechargeResult()
  const initialAmount = rechargeAmount.value.trim()
  if (!/^\d+(?:\.\d{1,2})?$/.test(initialAmount) || Number(initialAmount) <= 0) {
    uni.showToast({ title: t('account.recharge.amountInvalid'), icon: 'none' })
    return
  }
  if (
    orderTopUp.value &&
    pendingClientRequestId.value &&
    pendingRequestChannel.value !== selectedChannel.value
  ) {
    uni.showToast({ title: t('account.recharge.retryOriginal'), icon: 'none' })
    return
  }
  if (selectedPaymentChannel.value.receipt) return openTransfer()
  const selectedBeforeRefresh = { ...selectedPaymentChannel.value }
  confirmingRecharge.value = true
  try {
    // 保留的渠道仅用于显示，下单必须拿到本次刷新结果。余额读取失败时也重新确认账户和赠送条件。
    const channelsReady = await loadRechargeChannels(true)
    const financeReady =
      channelsReady && recoverForm.value && financeRead.status.value === 'failed' ? await loadFinance() : true
    if (recoverForm.value && (!channelsReady || !financeReady)) {
      if (pageVisible && (channelsReady === false || financeReady === false))
        uni.showToast({ title: t('common.errors.operation'), icon: 'none' })
      return
    }
  } finally {
    confirmingRecharge.value = false
  }
  if (
    !pageVisible ||
    startedBy !== JSON.stringify([userStore.token, userStore.userId, userStore.dealerId]) ||
    pendingClientRequestId.value !== expectedRequest
  )
    return
  const channel = { ...selectedPaymentChannel.value }
  const channelIsAvailable = () =>
    visiblePaymentChannels.value.some((item) => item.key === channel.key && !item.disabled)
  const selectionChanged =
    selectedBeforeRefresh.key &&
    (channel.key !== selectedBeforeRefresh.key ||
      (selectedBeforeRefresh.action && channel.action !== selectedBeforeRefresh.action))
  if (!channelIsAvailable() || channel.receipt || selectionChanged) {
    uni.showToast({
      title: t('account.recharge.unavailableTitle', {
        channel: selectedBeforeRefresh.title || channel.title,
      }),
      icon: 'none',
    })
    return
  }
  const amount = rechargeAmount.value.trim()
  if (!/^\d+(?:\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
    uni.showToast({ title: t('account.recharge.amountInvalid'), icon: 'none' })
    return
  }
  const identity = JSON.stringify([userStore.token, userStore.userId, userStore.dealerId])
  const fundAccountCode = finance.value?.currentAccount?.fundAccountCode || null
  const confirmedBonus = matchedBonus.value
  const context = JSON.stringify([rechargeOrderId.value, rechargeCheckoutBatchId.value, fundAccountCode])
  const isCurrent = () =>
    pageVisible &&
    identity === JSON.stringify([userStore.token, userStore.userId, userStore.dealerId]) &&
    context ===
      JSON.stringify([
        rechargeOrderId.value,
        rechargeCheckoutBatchId.value,
        finance.value?.currentAccount?.fundAccountCode || null,
      ])
  // 确认期间锁定重复操作；只提交用户看到并确认的金额、渠道和账户快照。
  confirmingRecharge.value = true
  try {
    const confirmed = await openAppDialog({
      title: t('account.recharge.confirmTitle'),
      summary: rechargeSummary(amount, confirmedBonus, channel),
      confirmText: t('account.recharge.confirmAction'),
      cancelText: t('common.cancel'),
    })
    if (
      !confirmed ||
      matchedBonus.value !== confirmedBonus ||
      !isCurrent() ||
      !channelIsAvailable() ||
      rechargeAmount.value.trim() !== amount ||
      selectedChannel.value !== channel.key
    )
      return
    submitting.value = true
  } finally {
    confirmingRecharge.value = false
  }
  let createFinished = false
  let createdRechargeNo = ''
  try {
    {
      try {
        await ensurePaymentAvailable(
          channel,
          t('account.recharge.unavailableContent', { channel: channel.title }),
        )
      } catch (error) {
        if (isCurrent()) showOnlinePaymentFeedback(error)
        return
      }
    }
    if (
      !isCurrent() ||
      !channelIsAvailable() ||
      pendingClientRequestId.value !== expectedRequest ||
      selectedChannel.value !== channel.key ||
      rechargeAmount.value.trim() !== amount ||
      matchedBonus.value !== confirmedBonus
    )
      return

    // 一次明确确认只提交一次。普通充值只替换本地跟踪，不查询或取消旧单，补款沿用原请求。
    if (!orderTopUp.value && (pendingClientRequestId.value || pendingRechargeNo.value)) clearPendingRequest()
    const clientRequestId = ensureClientRequestId(amount, channel.key, confirmedBonus)
    const response = await createAppRecharge({
      channel: channel.key,
      amount: Number(amount),
      clientRequestId,
      orderTopUp: orderTopUp.value,
      confirmedBonus,
      fundAccountCode,
      ...(orderTopUp.value
        ? { purchaseOrderId: rechargeOrderId.value, purchaseBatchId: rechargeCheckoutBatchId.value }
        : {}),
    })
    if (!isCurrent() || pendingClientRequestId.value !== clientRequestId) return
    createFinished = true
    createdRechargeNo = String(response.rechargeNo || '')
    rememberRecharge(response)
    if ([3, 4].includes(response.status)) {
      clearPendingRequest()
      // 仅使用服务端按失败码本地化的客户提示。SDK 与网络异常仍由统一支付反馈处理。
      const message =
        response.failureMessage || t('account.recharge.createFailed', { channel: channel.title })
      throw Object.assign(new Error(message), { kind: 'business' })
    }
    if (response.status === 2) {
      // 服务端已经确认到账；本地幂等键只服务于当前一次支付，不能复用到下一次同金额充值。
      applyRechargeResult(response)
      return
    }
    if (!paymentActionReady(response.clientAction)) {
      if (ordinaryDraft.value) {
        // 这里已收到本次建单响应。没有可用的付款参数时保留原单，不误报为上一笔。
        const needsLink = ['mini_program', 'web_redirect'].includes(channel.action)
        const title = needsLink ? t('account.recharge.noPaymentLink') : t('account.recharge.paymentNotReady')
        uni.showToast({ title, icon: 'none', duration: 3000 })
        return
      }
      await showPaymentResultPending()
      return
    }
    await launchRecharge(response, channel, isCurrent)
  } catch (error) {
    if (!isCurrent()) return
    // 推送或查询已确认终态后，迟到的客户端错误不能把本次支付改成失败。
    if (createdRechargeNo && lastFinalRecharge.value?.rechargeNo === createdRechargeNo) return
    if (!createFinished) {
      clearPaymentOptionsCache()
      if (error?.kind === 'business' && !pendingRechargeNo.value) clearPendingRequest()
    }
    if (channel.action === 'qr_code') uni.showToast({ title: paymentFailureMessage(error, t), icon: 'none' })
    else showOnlinePaymentFeedback(error)
  } finally {
    submitting.value = false
    // 外跳后由页面恢复事件刷新，避免离开时的额外请求覆盖返回时的新读取。
    const external = ['mini_program', 'web_redirect'].includes(channel.action)
    if (isCurrent() && !(recoverForm.value && external && ordinaryDraft.value)) await loadFinance()
  }
}

function showOnlinePaymentFeedback(error) {
  onlineFeedbackError.value = error
  onlineFeedbackPhase.value = pendingRechargeNo.value ? 'unknown' : 'error'
  onlineFeedbackVisible.value = !ordinaryDraft.value
  if (ordinaryDraft.value && pageVisible)
    uni.showToast({ title: paymentFailureMessage(error, t), icon: 'none' })
}
function retryOnlinePayment() {
  onlineFeedbackVisible.value = false
  return startRecharge()
}

/** 展示服务端返回的 Native 支付二维码；关闭弹层不会清除幂等上下文，便于继续查看或重试。 */
function openNativeQr(response) {
  previousScanVisible.value = false
  nativeQrExpiresAt.value = String(response.expiresAtUtc || '')
  nativeQrExpiryChecked = ''
  nativeQrAmount.value = response.amount ?? pendingRequestAmount.value ?? rechargeAmount.value
  nativeQrStatus.value = Number(response.status || 0)
  nativeQrLink.value = String(response.codeUrl || '')
  nativeQrNumber.value = String(response.rechargeNo || '')
  nativeQrMatrix.value = createQrMatrix(nativeQrLink.value)
  nativeQrVisible.value = nativeQrMatrix.value.length > 0
  if (nativeQrVisible.value) startNativeQrClock()
}

/** 倒计时仅控制二维码可用提示；到期仍读取服务端事实，不伪造充值关闭。 */
function startNativeQrClock() {
  stopNativeQrClock()
  const tick = () => {
    nativeQrNow.value = Date.now()
    if (nativeQrExpired.value && nativeQrNumber.value && nativeQrExpiryChecked !== nativeQrNumber.value) {
      nativeQrExpiryChecked = nativeQrNumber.value
      checkRechargeResult({ silent: true })
    }
  }
  tick()
  nativeQrTimer = setInterval(tick, 1000)
}

/** 页面隐藏、关闭弹层、终态和退出账号时释放倒计时。 */
function stopNativeQrClock() {
  if (nativeQrTimer !== null) clearInterval(nativeQrTimer)
  nativeQrTimer = null
}

/** 关闭 Native 支付二维码弹层，不改变充值单的服务端状态。 */
function closeNativeQr() {
  stopNativeQrClock()
  nativeQrVisible.value = false
}

/** 复制 Native 支付链接，方便在无法直接扫码时转发到其他设备。 */
function copyNativeQrLink() {
  if (nativeQrExpired.value) return uni.showToast({ title: t('account.recharge.qrExpired'), icon: 'none' })
  if (!nativeQrLink.value) return
  uni.setClipboardData({
    data: nativeQrLink.value,
    success: () => uni.showToast({ title: t('account.recharge.qrCopied'), icon: 'none' }),
    fail: () => uni.showToast({ title: t('account.recharge.qrCopyFailed'), icon: 'none' }),
  })
}

/** 在客户端调起结束后统一说明服务端确认语义，并引导查看可靠状态。 */
function showPaymentResultPending() {
  onlineFeedbackError.value = null
  onlineFeedbackPhase.value = 'unknown'
  onlineFeedbackVisible.value = !ordinaryDraft.value
  return Promise.resolve()
}

function openTransfer() {
  if (
    transferVisible.value ||
    rechargeReadOnly.value ||
    !canUseReceipt.value ||
    !selectedPaymentChannel.value.receipt
  )
    return
  const amount = rechargeAmount.value.trim()
  if (!allowedAmount(amount, Number.MAX_SAFE_INTEGER / 100)) {
    uni.showToast({ title: t('account.recharge.amountInvalid'), icon: 'none' })
    return
  }
  const { token, userId, dealerId } = userStore
  transferDraft = { token, userId, dealerId, channel: selectedChannel.value, amount, content: '' }
  transferAmount.value = amount
  transferVisible.value = true
}

function clearTransfer() {
  if (!transferDraft) return
  transferDraft = null
  transferVisible.value = false
  transferAmount.value = ''
  receiptPreview.value = ''
  transferError.value = ''
  choosingReceipt.value = false
  confirmingRecharge.value = false
}

// 相册返回或切换登录后，旧弹框的回单不得写进新申请。
function matchesTransfer(draft) {
  return (
    draft &&
    draft === transferDraft &&
    draft.token &&
    draft.token === userStore.token &&
    draft.userId === userStore.userId &&
    draft.dealerId === userStore.dealerId &&
    draft.amount === rechargeAmount.value.trim() &&
    draft.channel === selectedChannel.value &&
    canUseReceipt.value
  )
}

async function pickReceipt() {
  const draft = transferDraft
  if (!draft || choosingReceipt.value || confirmingRecharge.value) return
  choosingReceipt.value = true
  transferError.value = ''
  try {
    const file = await chooseReceipt()
    if (!file || !matchesTransfer(draft)) return
    draft.content = file.content
    receiptPreview.value = file.path
  } catch {
    if (draft !== transferDraft) return
    draft.content = ''
    receiptPreview.value = ''
    transferError.value = t('account.recharge.invalidTransfer')
  } finally {
    if (draft === transferDraft) choosingReceipt.value = false
  }
}

function previewReceipt() {
  if (!receiptPreview.value || confirmingRecharge.value) return
  uni.previewImage({ urls: [receiptPreview.value] })
}

async function submitTransfer() {
  const draft = transferDraft
  if (!pageVisible || !draft?.content || choosingReceipt.value || rechargeLocked.value) return
  confirmingRecharge.value = true
  transferError.value = ''
  try {
    const loaded = await loadRechargeChannels(true)
    if (!pageVisible || draft !== transferDraft) return
    if (recoverForm.value && !loaded) {
      transferError.value = t('common.errors.operation')
      return
    }
    if (
      !matchesTransfer(draft) ||
      !selectedPaymentChannel.value.receipt ||
      selectedPaymentChannel.value.disabled
    ) {
      transferError.value = t('account.recharge.channelUnavailable')
      return
    }
    await submitBankRecharge(Number(draft.amount), draft.content)
    if (draft !== transferDraft) return
    const current = matchesTransfer(draft)
    clearTransfer()
    if (!current) return
    rechargeAmount.value = ''
    if (!pageVisible) return
    uni.showToast({ title: t('account.recharge.transferPending'), icon: 'none' })
    goToRecords()
  } catch (error) {
    if (draft !== transferDraft) return
    clearPaymentOptionsCache()
    transferError.value = paymentFailureMessage(error, t)
  } finally {
    if (draft === transferDraft) confirmingRecharge.value = false
  }
}

function goToRecords() {
  navigator.navigateTo(routes.account.rechargeRecords())
}
</script>

<style lang="scss" scoped>
@use '@/shared/styles/disabledButton.scss' as disabled;
@import '../finance-ui.scss';
@import '@/shared/payments/payment-choice.scss';

.recharge-page {
  display: grid;
  width: 100%;
  max-width: 660px;
  margin: 0 auto;
  gap: 12px;
  grid-template-columns: minmax(0, 1fr);
}

.balance-label {
  color: var(--type-secondary-color, #62666f);
  font-size: var(--type-body-size, 14px);
  line-height: 1.5;
}

.recharge-balance {
  min-width: 0;
  padding-top: 4px;
}

.recharge-balance-value {
  font-size: var(--type-display-size, 28px);
  font-weight: 700;
  line-height: 1.3;
}

.service-card {
  min-width: 0;
  padding: 16px;
  background: var(--glass-card-background, #fff);
  border-radius: var(--radius-card, 16px);
  box-shadow: 0 4px 14px rgba(32, 53, 84, .035);
}

.recharge-overview {
  @include finance-silver;
}

.previous-scan {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 44px;
  margin: 12px 0 -6px;
  padding: 6px 0;
  border-top: 1px solid var(--border-color, #d9dce2);
  border-radius: 0;
  background: transparent;
  color: var(--type-secondary-color, #62666f);
  text-align: left;
  font-size: var(--type-body-small-size, 13px);
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.previous-scan::after {
  border: 0;
}

.previous-scan-link {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  margin-left: 8px;
  color: var(--primary-color, #d7192d);
}

.pending-recharge {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  text-align: center;
}

.pending-amount {
  max-width: 100%;
  font-size: var(--type-money-display-size, 28px);
  line-height: 1.3;
  font-weight: var(--font-weight-bold, 700);
}

.pending-method {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  max-width: 100%;
  font-size: var(--type-body-size, 14px);
  font-weight: var(--font-weight-medium, 500);
  overflow-wrap: anywhere;
}

.pending-recharge .section-desc {
  margin: 2px 0 8px;
  max-width: 100%;
  text-wrap: pretty;
}

.pending-tools {
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.pending-tools :deep(.app-button) {
  min-width: 0;
  flex: 1 1 112px;
  padding: 6px 4px;
  height: auto;
  min-height: 48px;
  line-height: 1.45;
  white-space: normal;
}

.pending-tools :deep(.variant-ghost) {
  color: var(--type-secondary-color, #62666f);
}

.native-qr-content :deep(.app-button[disabled]),
.pending-recharge :deep(.app-button[disabled]),
.recharge-entry :deep(.app-button[disabled]) {
  @include payment-inactive;
}

.order-recharge-context {
  display: grid;
  gap: 8px;
}

.section-head {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
}

.section-head > :first-child {
  min-width: 0;
  overflow-wrap: anywhere;
}

.records-entry {
  justify-self: end;
  min-width: 0;
}

.records-entry :deep(.app-button) {
  margin: 0;
  gap: 4px;
  padding-right: 0;
  color: var(--type-secondary-color, #62666f);
}

.form-label {
  display: block;
}

.section-title,
.form-label {
  font-size: var(--type-card-title-size, 16px);
  font-weight: var(--font-weight-semibold, 600);
  line-height: 1.4;
}

.section-desc,
.service-note {
  color: var(--type-secondary-color, #62666f);
  font-size: var(--type-body-small-size, 13px);
  line-height: 1.55;
  overflow-wrap: anywhere;
}

.recharge-form {
  min-width: 0;
}

.amount-input-wrap {
  display: flex;
  align-items: center;
  min-height: 60px;
  margin: 4px 0 16px;
  border-bottom: 1px solid var(--color-border-default, #e5e7eb);
  color: var(--type-title-color, #1b1c20);
}

.amount-input-wrap:focus-within {
  border-bottom-color: var(--color-brand, #d7192d);
}

.amount-currency {
  flex: none;
  margin-right: 8px;
  font-size: var(--type-page-title-size, 20px);
  font-weight: var(--font-weight-semibold, 600);
}

.amount-input {
  --amount-input-height: 56px;
  flex: 1;
  min-width: 0;
  height: 56px;
}

.bonus-rule {
  display: flex;
  align-items: flex-start;
  margin-top: 10px;
  color: var(--type-secondary-color, #62666f);
  font-size: var(--type-body-small-size, 13px);
  line-height: 20px;
}

.rule-icon {
  flex: none;
  margin: 2px 6px 0 0;
}

.rule-copy {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.quick-amounts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.quick-amount {
  display: flex;
  flex-direction: column;
  white-space: normal;
  overflow-wrap: anywhere;
  justify-content: center;
  align-items: center;
  width: 100%;
  min-height: 56px;
  min-width: 0;
  margin: 0;
  padding: 6px 3px;
  border: 1px solid var(--color-border-default, #e5e7eb);
  border-radius: var(--radius-control, 10px);
  color: var(--type-body-color, #1b1c20);
  background: #fff;
  font-size: var(--type-card-title-size, 16px);
  line-height: 1.35;
  font-weight: var(--font-weight-medium, 500);
  font-variant-numeric: tabular-nums;
}

.quick-amount.active:not([disabled]) {
  border-color: var(--color-brand, #d7192d);
  color: var(--color-brand, #d7192d);
  background: var(--color-brand-soft, #fff1f2);
  font-weight: var(--font-weight-semibold, 600);
}

.quick-amount[disabled] {
  @include payment-inactive;
}

.quick-amount.active[disabled] {
  border-color: var(--border-color-dark, #c7c9ce) !important;
}

.quick-amount[disabled] .tier-gift {
  color: inherit;
}

.quick-amount--pressed {
  opacity: .75;
}

.quick-amount::after {
  border: 0;
}

.channel-section {
  margin-top: 20px;
}

.channel-picker {
  display: grid;
  gap: 0;
  margin-top: 6px;
}

.channel-card {
  @include payment-row;
}

.channel-card + .channel-card {
  border-top: 1px solid var(--border-light, #eef0f3);
}

.channel-title {
  flex: 1;
  min-width: 0;
  margin-left: 10px;
}

.channel-unavailable {
  max-width: 48%;
  margin-left: 8px;
  text-align: right;
  font-size: var(--type-body-small-size, 13px);
}

.channel-check {
  @include payment-mark;
}

.service-note {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-top: 12px;
}

.service-note-copy {
  flex: 1;
  min-width: 0;
}

.service-note-icon {
  flex: none;
  margin-top: 2px;
}

.recharge-submit {
  min-height: 50px;
  margin-top: 20px;
}

@media (min-width: 700px) {
  .service-card {
    padding: 22px;
  }
}

.native-qr-content {
  display: grid;
  gap: 8px;
  min-width: 0;
}

.native-qr-summary {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
}

.native-qr-number {
  display: block;
  overflow-wrap: anywhere;
  color: #9499a2;
  font-size: var(--type-caption-size, 12px);
  line-height: 18px;
}

.native-qr-hint {
  display: block;
  color: #6f7680;
  font-size: var(--type-caption-size, 12px);
  line-height: 18px;
}

.native-qr-code {
  display: flex;
  width: 208px;
  max-width: calc(100vw - 72px);
  height: 208px;
  max-height: calc(100vw - 72px);
  flex-direction: column;
  margin: 4px auto;
  padding: 12px;
  box-sizing: border-box;
  background: #fff;
  border: 1px solid #eceef1;
  border-radius: var(--radius-card, 14px);
}

.native-qr-row {
  display: flex;
  min-height: 0;
  flex: 1;
}

.native-qr-cell {
  min-width: 0;
  min-height: 0;
  flex: 1;
  background: #fff;
}

.native-qr-cell.dark {
  background: #14171c;
}

.native-qr-amount {
  margin-left: 8px;
  font-size: var(--type-money-total-size, 24px);
  font-weight: var(--font-weight-bold, 700);
  font-variant-numeric: tabular-nums;
}

.native-qr-result {
  display: flex;
  align-items: center;
  flex-direction: column;
  padding: 28px 6px;
  text-align: center;
}

.native-qr-success {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 70px;
  height: 70px;
  margin-bottom: 16px;
  border-radius: 50%;
  background: #eaf7ef;
}

.native-qr-result-title {
  display: block;
  font-size: var(--type-page-title-size, 20px);
  line-height: 28px;
  font-weight: var(--font-weight-bold, 700);
}

.native-qr-result-hint {
  display: block;
  margin-top: 10px;
  color: var(--color-text-secondary, #6f7680);
  font-size: var(--type-body-small-size, 13px);
  line-height: 21px;
  overflow-wrap: anywhere;
}

@media (max-height: 600px) {
  .native-qr-content {
    gap: 6px;
  }

  .native-qr-code {
    width: 184px;
    height: 184px;
  }
}

.funding-notice {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 4px;
  margin-top: 12px;
  color: var(--type-secondary-color, #62666f);
  font-size: var(--type-caption-size, 12px);
  line-height: 1.55;
  overflow-wrap: anywhere;
}

.tier-gift {
  font-size: var(--type-caption-size, 12px);
  color: var(--color-brand-600, #b91224);
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.transfer-content {
  display: flex;
  flex-direction: column;
  gap: 12px;
  color: var(--type-body-color, #1b1c20);
  font-size: var(--type-body-size, 14px);
  line-height: 1.5;
}

.transfer-summary, .transfer-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px;
}

.transfer-summary {
  font-size: var(--type-page-title-size, 20px);
  font-weight: 700;
}

.transfer-label, .transfer-hint {
  font-weight: 400;
  font-size: var(--type-body-small-size, 13px);
  color: var(--type-secondary-color, #62666f);
}

.transfer-content button {
  margin: 0;
  padding: 0 8px;
  background: transparent;
  font-size: var(--type-body-size, 14px);
  font-weight: 600;
  line-height: 1.5;
  color: var(--color-brand-600, #b91224);
  min-height: 44px;

  &::after {
    border: 0;
  }
}

.transfer-content .transfer-pick, .transfer-image {
  width: 100%;
  box-sizing: border-box;
  height: 144px;
  background: #f7f8fa;
  border-radius: 10px;
}

.transfer-content .transfer-pick {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 1px dashed #a5acb8;
}

.transfer-actions {
  margin-top: -8px;
}

.transfer-actions button {
  flex: 1;
}

.transfer-error {
  color: var(--color-brand-600, #b91224);
}

.channel-card[disabled] {
  @include disabled.inset-row;
}

.channel-card[disabled] + .channel-card[disabled] {
  @include disabled.join-rows;
}
</style>
