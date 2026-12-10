import { dispatch } from './dispatchClient.js'
import { readPaymentOptionsCached, clearPaymentOptionsCache } from '@/shared/payments/paymentOptionsCache.js'
import { supportsPaymentMethod, normalizePaymentPlatform } from '@/shared/payments/paymentClient.js'

export { clearPaymentOptionsCache }

export function normalizePaymentMethods(rows, platform) {
  if (!Array.isArray(rows)) throw Error('支付方式数据无效')
  const codes = new Set()
  return rows.flatMap(row => {
    if (!row || typeof row.code !== 'string' || !row.code.trim() || typeof row.name !== 'string' || !row.name.trim() || codes.has(row.code)) throw Error('支付方式数据无效')
    codes.add(row.code)
    if (!supportsPaymentMethod(row, platform)) return []
    return [{ ...row, key: row.code, native: row.action === 'qr_code', useOriginalColor: true }]
  })
}

/** 场景、平台隔离的聚合配置读取；相同在途请求合并，不缓存失败与交易结果。 */
export function getPaymentOptions({ scene = 'recharge', platform = uni.getSystemInfoSync().uniPlatform } = {}) {
  platform = normalizePaymentPlatform(platform)
  return readPaymentOptionsCached(JSON.stringify([scene, platform]), async () => {
    const result = await dispatch('Finance', 'Mini.DealerFinanceController', 'GetPaymentOptions', { Scene: scene, Platform: platform })
    const methods = normalizePaymentMethods(result?.methods, platform)
    if (!Array.isArray(result?.quickAmounts) || result.quickAmounts.some(value => !Number.isFinite(Number(value)) || Number(value) <= 0)) throw Error('支付设置无效')
    return { methods, quickAmounts: result.quickAmounts.map(Number), cacheTtlSeconds: Math.max(0, Math.min(30, Number(result.cacheTtlSeconds) || 0)) }
  })
}
