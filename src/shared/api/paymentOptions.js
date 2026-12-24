import { dispatch } from './dispatchClient.js'
import { readPaymentOptionsCached, clearPaymentOptionsCache } from '@/shared/payments/paymentOptionsCache.js'
import { supportsPaymentMethod, normalizePaymentPlatform } from '@/shared/payments/paymentClient.js'

export { clearPaymentOptionsCache }

export function normalizePaymentMethods(rows, platform, includeReceipt = false) {
  if (!Array.isArray(rows)) throw Error('支付方式数据无效')
  const codes = new Set()
  return rows.flatMap(row => {
    if (!row || typeof row.code !== 'string' || !row.code.trim() || typeof row.name !== 'string' || !row.name.trim() || codes.has(row.code)) throw Error('支付方式数据无效')
    codes.add(row.code)
    if (row.action === 'bank_receipt') {
      if (row.code !== 'offline') throw Error('对公支付配置无效')
      if (!includeReceipt || !Array.isArray(row.platforms) || !row.platforms.includes(platform)) return []
      return [{ ...row, key: row.code, receipt: true, native: false, useOriginalColor: false }]
    }
    if (row.code === 'offline') throw Error('对公支付配置无效')
    if (!supportsPaymentMethod(row, platform)) return []
    return [{ ...row, key: row.code, native: row.action === 'qr_code', useOriginalColor: true }]
  })
}

/** 场景、平台隔离的聚合配置读取；相同在途请求合并，不缓存失败与交易结果。 */
export function getPaymentOptions({ scene = 'recharge', refresh = false, includeReceipt = false, platform = uni.getSystemInfoSync().uniPlatform } = {}) {
  if (refresh) clearPaymentOptionsCache()
  platform = normalizePaymentPlatform(platform)
  return readPaymentOptionsCached(JSON.stringify([scene, platform, includeReceipt]), async () => {
    const result = await dispatch('Finance', 'Mini.DealerFinanceController', 'GetPaymentOptions', { Scene: scene, Platform: platform })
    const methods = normalizePaymentMethods(result?.methods, platform, scene === 'recharge' && includeReceipt)
    if (!Array.isArray(result?.quickAmounts) || result.quickAmounts.some(value => !Number.isFinite(Number(value)) || Number(value) <= 0)) throw Error('支付设置无效')
    const tiers = result.tiers
    const validAmount = value => Number.isFinite(value) && value >= 0 && value < 100000000 && Number(value.toFixed(2)) === value
    if (!Array.isArray(tiers) || tiers.some((item, index) =>
      !validAmount(item?.amount) || item.amount === 0 || !validAmount(item.bonusAmount)
      || (index && tiers[index - 1].amount >= item.amount)
    )) throw Error('充值档位数据无效')
    return { methods, tiers, quickAmounts: result.quickAmounts.map(Number), cacheTtlSeconds: Math.max(0, Math.min(30, Number(result.cacheTtlSeconds) || 0)) }
  })
}
