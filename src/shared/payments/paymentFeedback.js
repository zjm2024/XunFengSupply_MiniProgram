import { t } from '@/shared/i18n/index.js'
import '@/shared/i18n/paymentFeedback.js'

/** 统一识别 SDK 取消结果，取消不等同于服务端关闭付款单。 */
export function isPaymentCancelled(error) {
  return error?.kind === 'cancelled' || Number(error?.errCode) === -2 || /cancel(?:led|ed)?/i.test(String(error?.errMsg || error?.message || ''))
}

/** 客户只看到可采取行动的支付提示；原始SDK异常、签名和服务端堆栈不进入弹框。 */
export function paymentFailureMessage(error, translate = t) {
  if (isPaymentCancelled(error)) return translate('paymentFeedback.cancelled')
  const code = typeof error === 'string' ? error : error?.paymentErrorCode || error?.message
  if (code === 'PAYMENT_CONTEXT_CHANGED') return translate('paymentFeedback.contextChanged')
  if (code === 'PAYMENT_FACT_MISMATCH') return translate('paymentFeedback.factMismatch')
  if (['PAYMENT_PROVIDER_UNAVAILABLE', 'PAYMENT_APP_MISSING'].includes(code)) return translate('paymentFeedback.unavailable')
  if (code === 'PAYMENT_ACTION_INVALID') return translate('paymentFeedback.invalid')
  if (['network', 'timeout'].includes(error?.kind)) return translate('paymentFeedback.network')
  if (Number(error?.httpStatus) >= 500) return translate('paymentFeedback.failed')
  // 保留后端已公开的业务拒绝和本地翻译消息，不按内部银行错误文本猜译。
  if ((['business', 'auth', 'permission', 'frozen'].includes(error?.kind) || error?.messageKey) && error?.message) return error.message
  return translate('paymentFeedback.failed')
}

/** 仅映射展示状态，不触发支付、查询或更改资金事实。 */
export function onlinePaymentPresentation({ phase, error, hasIntent }, translate = t) {
  const key = { creating: 'preparing', preparing: 'preparing', confirming: 'confirming', paid: 'paid', closed: 'closed', 'confirm-error': 'confirmFailed', error: 'failedTitle' }[phase] || 'pending'
  return { title: translate('paymentFeedback.' + key), message: error && !['paid', 'closed'].includes(phase) ? paymentFailureMessage(error, translate) : '',
    busy: ['creating', 'preparing', 'confirming'].includes(phase), caution: Boolean(hasIntent) && !['paid', 'closed'].includes(phase) }
}
