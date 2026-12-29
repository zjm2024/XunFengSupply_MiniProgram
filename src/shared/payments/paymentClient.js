function paymentError(code, message) { return Object.assign(new Error(message), { paymentErrorCode: code }) }

const sdkProviders = { wechat_sdk: 'wxpay', alipay_sdk: 'alipay' }
const supported = new Set(['wechat_sdk', 'alipay_sdk', 'qr_code', 'web_redirect', 'mini_program'])

const miniProviders = { sqb_wechat: 'wechat_mini', sqb_alipay: 'alipay_mini' }

// 网关已按配置核对 AppID，客户端再核对所选渠道和收银台路径，原链接直接交给系统。
function validMiniLink({ url, provider }) {
  const path = 'KQPUJDAZVXH7/y4otuwrldsgy/index'
  if (typeof url !== 'string' || url.length > 8192 || /[\s\\#\u0000-\u001f\u007f]/.test(url)) return false
  try {
    if (provider === 'alipay_mini' && /^https:\/\/ds\.alipay\.com\/\?scheme=[^&]+$/.test(url)) {
      url = decodeURIComponent(url.slice(url.indexOf('=') + 1))
    }
    if (/[\s\\#\u0000-\u001f\u007f]/.test(url)) return false
    const wx = provider === 'wechat_mini'
    if (wx ? !/^weixin:\/\/dl\/business\/?\?/.test(url)
      : provider !== 'alipay_mini' || !/^alipays:\/\/platformapi\/startapp\?/.test(url)) return false
    const params = Object.create(null)
    for (const pair of url.slice(url.indexOf('?') + 1).split('&')) {
      const split = pair.indexOf('=')
      const key = decodeURIComponent(pair.slice(0, split)).toLowerCase()
      if (split <= 0 || key in params) return false
      params[key] = decodeURIComponent(pair.slice(split + 1))
    }
    if (!params.appid?.trim()) return false
    return wx ? params.path?.replace(/^\/+/, '') === path && !!params.query?.trim()
      : !!params.page?.startsWith(path + '?')
  } catch { return false }
}

export function normalizePaymentPlatform(platform) { return platform === 'web' ? 'h5' : platform === 'app-plus' ? 'app' : platform }

export function supportsPaymentMethod(method, platform) {
  if (!method || !supported.has(method.action) || !method.platforms?.includes(platform)) return false
  if (method.action === 'mini_program') {
    return ['app', 'h5'].includes(platform) && !!method.provider && miniProviders[method.code] === method.provider
  }
  if (sdkProviders[method.action]) return platform === 'app' && method.provider === sdkProviders[method.action]
  return method.action !== 'web_redirect' || ['app', 'h5'].includes(platform)
}

export function paymentActionReady(action) {
  if (action?.type === 'mini_program') return validMiniLink(action)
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

function canOpenPaymentLink(platform) {
  if (platform === 'app') return typeof globalThis.plus?.runtime?.openURL === 'function'
  return platform === 'h5' && typeof globalThis.location?.assign === 'function'
}

/** 创建新付款前核对当前平台的 SDK 或链接跳转能力。 */
export async function ensurePaymentAvailable(method, message) {
  const platform = normalizePaymentPlatform(uni.getSystemInfoSync().uniPlatform)
  if (!supportsPaymentMethod(method, platform)) throw paymentError('PAYMENT_PROVIDER_UNAVAILABLE', message)
  if (sdkProviders[method.action]) await requireProvider(method.provider, message)
  if (['mini_program', 'web_redirect'].includes(method.action) && !canOpenPaymentLink(platform)) {
    throw paymentError('PAYMENT_PROVIDER_UNAVAILABLE', message)
  }
}

/** 执行动作后由业务页面查后端结果；SDK/网页回跳都不表示资金已到账。 */
export async function executePaymentAction(action, { invalidMessage, unavailableMessage, isCurrent = () => true, expectedType, expectedChannel } = {}) {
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
  if (action.type === 'mini_program') {
    if (!canOpenPaymentLink(platform)) throw paymentError('PAYMENT_PROVIDER_UNAVAILABLE', unavailableMessage)
    if (miniProviders[expectedChannel] !== action.provider || !validMiniLink(action)) throw paymentError('PAYMENT_ACTION_INVALID', invalidMessage)
  } else if (!['app', 'h5'].includes(platform) || typeof action.url !== 'string' || /[\s\\\u0000-\u001f\u007f]/.test(action.url) || !/^https:\/\/[^/?#@]+(?:[/?#]|$)/i.test(action.url)) throw paymentError('PAYMENT_ACTION_INVALID', invalidMessage)
  if (!isCurrent()) return null
  if (platform === 'app' && globalThis.plus?.runtime?.openURL) globalThis.plus.runtime.openURL(action.url, () => {
    if (isCurrent()) uni.showToast({ title: unavailableMessage || invalidMessage, icon: 'none' })
  })
  else if (platform === 'h5' && globalThis.location?.assign) globalThis.location.assign(action.url)
  else throw paymentError('PAYMENT_PROVIDER_UNAVAILABLE', unavailableMessage)
  return { type: action.type }
}

export function requestBankWeChatPayment(payload, options) {
  return executePaymentAction({ type: 'wechat_sdk', provider: 'wxpay', orderInfo: payload }, options).then(result => !!result)
}
