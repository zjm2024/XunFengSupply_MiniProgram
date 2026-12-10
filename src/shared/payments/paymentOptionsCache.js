import { useUserStore } from '@/shared/session/userStore.js'
import { registerSessionCleanup } from '@/shared/session/sessionCleanup.js'

const entries = new Map()
let identity = '', generation = 0

export function clearPaymentOptionsCache() {
  generation++
  entries.clear()
  identity = ''
}

/** 只缓存展示配置；不缓存交易状态或签名订单。切号和迟到响应不能污染新会话。 */
export function readPaymentOptionsCached(key, loader) {
  const user = useUserStore()
  const scope = JSON.stringify([user.userId, user.dealerId, user.token])
  if (identity !== scope) { clearPaymentOptionsCache(); identity = scope }
  const found = entries.get(key)
  const copy = value => JSON.parse(JSON.stringify(value))
  if (found?.pending) return found.pending.then(copy)
  if (found && found.expiresAt > Date.now()) return Promise.resolve(copy(found.value))
  const current = generation
  const entry = {}
  entry.pending = Promise.resolve().then(loader).then(value => {
    if (current === generation && identity === scope) {
      const seconds = Math.max(0, Math.min(30, Number(value.cacheTtlSeconds) || 0))
      entries.set(key, { value: copy(value), expiresAt: Date.now() + seconds * 1000 })
    }
    return value
  }).catch(error => {
    if (entries.get(key) === entry) entries.delete(key)
    throw error
  })
  entries.set(key, entry)
  return entry.pending.then(copy)
}

registerSessionCleanup('payment-options', clearPaymentOptionsCache)
