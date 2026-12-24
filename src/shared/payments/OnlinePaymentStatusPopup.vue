<template>
  <ConfirmPopup :model-value="modelValue" :title="presentation.title" :show-cancel="false" :show-confirm="false" @update:model-value="$emit('update:modelValue', $event)">
    <view class="online-payment-status" role="status" aria-live="polite">
      <text v-if="channelName" class="online-payment-channel">{{ channelName }}</text>
      <AmountText v-if="Number(amount) > 0" class="online-payment-amount" :text="'¥' + Number(amount).toFixed(2)" />
      <text v-if="presentation.message" class="online-payment-message" role="alert">{{ presentation.message }}</text>
      <text v-if="presentation.caution" class="online-payment-message">{{ t('paymentFeedback.pendingHint') }}</text>
      <AppButton v-if="!presentation.busy && canCheck && !['paid', 'closed'].includes(phase)" block :loading="checking" :disabled="checking" @tap="$emit('check')">{{ t(phase === 'confirm-error' ? 'paymentFeedback.finishOrder' : 'paymentFeedback.check') }}</AppButton>
      <AppButton v-else-if="!presentation.busy && canRetry && phase !== 'paid'" block @tap="$emit('retry')">{{ t('paymentFeedback.retry') }}</AppButton>
      <AppButton block variant="ghost" @tap="$emit('update:modelValue', false)">{{ t('paymentFeedback.close') }}</AppButton>
    </view>
  </ConfirmPopup>
</template>
<script setup>
import { computed } from 'vue'
import { t } from '@/shared/i18n/index.js'
import ConfirmPopup from '@/shared/ui/ConfirmPopup/ConfirmPopup.vue'
import AppButton from '@/shared/ui/AppButton/AppButton.vue'
import AmountText from '@/shared/ui/AmountText/AmountText.vue'
import { onlinePaymentPresentation } from './paymentFeedback.js'
const props = defineProps({ modelValue: Boolean, phase: { type: String, default: 'error' }, error: { default: null }, amount: [Number, String], channelName: String, hasIntent: Boolean, canCheck: Boolean, canRetry: Boolean, checking: Boolean })
defineEmits(['update:modelValue', 'retry', 'check'])
const presentation = computed(() => onlinePaymentPresentation(props))
</script>
<style scoped lang="scss">
@import './payment-choice.scss';

.online-payment-status :deep(.app-button[disabled]) { @include payment-inactive; }
.online-payment-status { display: flex; flex-direction: column; gap: 16px; padding: 4px 0; }
.online-payment-channel, .online-payment-message { text-align: center; font-size: var(--type-body-size, 14px); line-height: 22px; color: var(--text-secondary, #667085); overflow-wrap: anywhere; }
.online-payment-amount { align-self: center; justify-content: center; text-align: center; --type-money-size: var(--type-display-size, 28px); color: var(--text-primary, #1b1c20); }
</style>
