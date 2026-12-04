/** 仅依据服务端carrier_code前两位识别承运商，不使用名称或运单号码。 */
export function expressFeeCarrier(fee, fallback) {
  const orders = Array.isArray(fee.orders) ? fee.orders : []
  const prefixes = orders.map(order => String(order.carrierCode ?? order.CarrierCode ?? '').trim().slice(0, 2).toUpperCase())
  const prefix = prefixes[0]
  if (!prefix || !prefixes.every(value => value === prefix)) return { label: fallback, tone: 'neutral' }
  if (prefix === 'SF') return { label: '顺丰', tone: 'sf' }
  if (prefix === 'ZT') return { label: '中通', tone: 'zto' }
  return { label: fallback, tone: 'neutral' }
}
