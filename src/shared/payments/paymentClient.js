function paymentError(code, message) { return Object.assign(new Error(message), { paymentErrorCode: code }) }

const sdkProviders = { wechat_sdk: 'wxpay', alipay_sdk: 'alipay' }
const supported = new Set(['wechat_sdk', 'alipay_sdk', 'qr_code', 'web_redirect'])

export function normalizePaymentPlatform(platform) { return platform === 'web' ? 'h5' : platform === 'app-plus' ? 'app' : platform }

export function supportsPaymentMethod(method, platform) {
  if (!method || !supported.has(method.action) || !method.platforms?.includes(platform)) return false
  if (sdkProviders[method.action]) return platform === 'app' && method.provider === sdkProviders[method.action]
  return method.action !== 'web_redirect' || ['app', 'h5'].includes(platform)
}

export function paymentActionReady(action) {
  return !!(action && ({ wechat_sdk: action.orderInfo, alipay_sdk: action.orderString, qr_code: action.codeUrl, web_redirect: action.url })[action.type])
}

/** 原始签名字段只校验，不根据渠道名拼装、改写或重新签名。 */
export function parseBankWeChatOrder(payload, invalidMessage) {
  if (typeof payload === 'string') { try { payload = JSON.parse(payload) } catch { throw paymentError('PAYMENT_ACTION_INVALID', invalidMessage) } }
  const fields = ['appid', 'partnerid', 'prepayid', 'package', 'noncestr', 'timestamp', 'sign']
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw paymentError('PAYMENT_ACTION_INVALID', invalidMessage)
  const order = Object.fromEntries(fields.map(key => [key, key === 'timestamp' && typeof payload[key] === 'number' && Number.isFinite(payload[key]) ? String(payload[key]) : payload[key]]))
  if (fields.some(key => typeof order[key] !== 'string' || !order[key].trim())) throw paymentError('PAYMENT_ACTION_INVALID', invalidMessage)
  return order
}

function requireProvider(provider, unavailableMessage) {
  return new Promise((resolve, reject) => uni.getProvider({ service: 'payment',
    success: result => result.provider?.includes(provider) ? resolve() : reject(paymentError('PAYMENT_PROVIDER_UNAVAILABLE', unavailableMessage)),
    fail: () => reject(paymentError('PAYMENT_PROVIDER_UNAVAILABLE', unavailableMessage)),
  }))
}

export function ensureBankWeChatAvailable(message) { return requireProvider('wxpay', message) }

/** 创建新付款前核对本机执行能力，不能因后端声明支持就假设安装包含有SDK。 */
export async function ensurePaymentAvailable(method, message) {
  const platform = normalizePaymentPlatform(uni.getSystemInfoSync().uniPlatform)
  if (!supportsPaymentMethod(method, platform)) throw paymentError('PAYMENT_PROVIDER_UNAVAILABLE', message)
  if (sdkProviders[method.action]) await requireProvider(method.provider, message)
  if (method.action === 'web_redirect' && !(globalThis.plus?.runtime?.openURL || (platform === 'h5' && globalThis.location?.assign))) throw paymentError('PAYMENT_PROVIDER_UNAVAILABLE', message)
}

/** 执行动作后由业务页面查后端结果；SDK/网页回跳都不表示资金已到账。 */
export async function executePaymentAction(action, { invalidMessage, unavailableMessage, isCurrent = () => true, expectedType } = {}) {
  if (!action || !supported.has(action.type) || expectedType && action.type !== expectedType) throw paymentError('PAYMENT_ACTION_INVALID', invalidMessage)
  const platform = normalizePaymentPlatform(uni.getSystemInfoSync().uniPlatform)
  if (action.type === 'qr_code') {
    if (typeof action.codeUrl !== 'string' || !action.codeUrl.trim()) throw paymentError('PAYMENT_ACTION_INVALID', invalidMessage)
    return isCurrent() ? { type: 'qr_code', codeUrl: action.codeUrl } : null
  }
  const provider = sdkProviders[action.type]
  if (provider) {
    if (platform !== 'app' || action.provider !== provider) throw paymentError('PAYMENT_PROVIDER_UNAVAILABLE', unavailableMessage)
    const orderInfo = action.type === 'wechat_sdk' ? parseBankWeChatOrder(action.orderInfo, invalidMessage) : action.orderString
    if (typeof orderInfo === 'string' && !orderInfo.trim() || orderInfo == null) throw paymentError('PAYMENT_ACTION_INVALID', invalidMessage)
    if (action.type === 'alipay_sdk' && typeof orderInfo !== 'string') throw paymentError('PAYMENT_ACTION_INVALID', invalidMessage)
    await requireProvider(provider, unavailableMessage)
    if (!isCurrent()) return null
    await new Promise((resolve, reject) => uni.requestPayment({ provider, orderInfo, success: resolve, fail: reject }))
    return { type: action.type }
  }
  if (!['app', 'h5'].includes(platform) || typeof action.url !== 'string' || /[\s\\\u0000-\u001f\u007f]/.test(action.url) || !/^https:\/\/[^/?#@]+(?:[/?#]|$)/i.test(action.url)) throw paymentError('PAYMENT_ACTION_INVALID', invalidMessage)
  if (!isCurrent()) return null
  if (platform === 'app' && globalThis.plus?.runtime?.openURL) globalThis.plus.runtime.openURL(action.url, () => {
    if (isCurrent()) uni.showToast({ title: unavailableMessage || invalidMessage, icon: 'none' })
  })
  else if (platform === 'h5' && globalThis.location?.assign) globalThis.location.assign(action.url)
  else throw paymentError('PAYMENT_PROVIDER_UNAVAILABLE', unavailableMessage)
  return { type: 'web_redirect' }
}

export function requestBankWeChatPayment(payload, options) {
  return executePaymentAction({ type: 'wechat_sdk', provider: 'wxpay', orderInfo: payload }, options).then(result => !!result)
}
