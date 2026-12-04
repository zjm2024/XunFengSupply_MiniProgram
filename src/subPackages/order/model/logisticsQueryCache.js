import { registerSessionCleanup } from '@/shared/session/sessionCleanup.js'

// 物流供应商查询成本较高：同一查询60秒复用，页面隐藏不取消共享请求。
export const LOGISTICS_QUERY_INTERVAL_MS = 60 * 1000

export function createLogisticsQueryCache(now = Date.now) {
  const entries = new Map()
  let generation = 0
  return {
    clear() { generation += 1; entries.clear() },
    query(key, load) {
      const cached = entries.get(key)
      if (cached && (cached.pending || now() < cached.expiresAt)) return cached.promise
      for (const [oldKey, entry] of entries) {
        if (!entry.pending && now() >= entry.expiresAt) entries.delete(oldKey)
      }
      // 已完成项可逐出；进行中的请求必须保留以合并同键并发。
      if (entries.size >= 100) {
        const oldest = [...entries].find(([, entry]) => !entry.pending)
        if (oldest) entries.delete(oldest[0])
      }
      const current = generation
      const entry = { pending: true, expiresAt: 0, promise: null }
      entry.promise = Promise.resolve().then(load).finally(() => {
        if (current !== generation) return
        entry.pending = false
        entry.expiresAt = now() + LOGISTICS_QUERY_INTERVAL_MS
      })
      entries.set(key, entry)
      return entry.promise
    },
  }
}

export const logisticsQueryCache = createLogisticsQueryCache()

registerSessionCleanup('order-logistics-query', () => logisticsQueryCache.clear())
