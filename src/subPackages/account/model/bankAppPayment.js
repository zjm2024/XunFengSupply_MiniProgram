/** 只接收后端冻结的银行微信APP参数，不在客户端拼装或重签支付订单。 */
export function parseBankWeChatOrder(clientPayload, invalidMessage) {
  let payload = clientPayload
  if (typeof payload === 'string') {
    try { payload = JSON.parse(payload) } catch { throw new Error(invalidMessage) }
  }
  const fields = ['appid', 'partnerid', 'prepayid', 'package', 'noncestr', 'timestamp', 'sign']
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error(invalidMessage)
  const order = Object.fromEntries(fields.map(key => {
    const value = payload[key]
    const numericTimestamp = key === 'timestamp' && typeof value === 'number' && Number.isFinite(value)
    return [key, numericTimestamp ? String(value) : value]
  }))
  if (fields.some(key => typeof order[key] !== 'string' || !order[key].trim())) throw new Error(invalidMessage)
  return order
}

/** 下单前检查安装包的微信SDK能力，缺失时不创建新的银行收款。 */
export function ensureBankWeChatAvailable(unavailableMessage) {
  return new Promise((resolve, reject) => {
    uni.getProvider({
      service: 'payment',
      success: result => Array.isArray(result.provider) && result.provider.includes('wxpay')
        ? resolve() : reject(new Error(unavailableMessage)),
      fail: () => reject(new Error(unavailableMessage)),
    })
  })
}

/** 原生SDK回执只表示客户端返回；到账须由调用方查询服务端原交易。 */
export async function requestBankWeChatPayment(clientPayload, { invalidMessage, unavailableMessage, isCurrent = () => true }) {
  const orderInfo = parseBankWeChatOrder(clientPayload, invalidMessage)
  await ensureBankWeChatAvailable(unavailableMessage)
  if (!isCurrent()) return false
  await new Promise((resolve, reject) => {
    uni.requestPayment({ provider: 'wxpay', orderInfo, success: resolve, fail: reject })
  })
  return true
}
