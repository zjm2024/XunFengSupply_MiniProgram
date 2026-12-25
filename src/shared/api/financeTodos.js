import { dispatch } from './dispatchClient.js'

// 仅缓存展示数量，不参与支付授权；单槽内存避免账号切换或长期使用累积缓存。
export const FINANCE_TODOS_TTL_MS = 30000
let cache = null
let generation = 0

/** 记录聚合发出前的缓存代次，写后失效时禁止用旧待办重新填充。 */
export function planFinanceTodos(identity) {
  const own = generation
  const needed = cache?.identity !== identity || (!cache.request && Date.now() - cache.loadedAt >= FINANCE_TODOS_TTL_MS)
  return { needed, current: () => own === generation }
}

/** 同主体共享短时结果与在途Promise；强制刷新也复用已在途请求，不额外轮询。 */
export function getFinanceTodos(identity, { force = false, read } = {}) {
  if (cache?.identity === identity) {
    if (cache.request) return cache.request
    if (!force && Date.now() - cache.loadedAt < FINANCE_TODOS_TTL_MS) return Promise.resolve(cache.value)
  }
  const own = ++generation
  const entry = { identity, loadedAt: 0, value: null, request: null }
  cache = entry
  const response = read ? read() : dispatch('Finance', 'Mini.ExpressFeeController', 'GetTodoSummary', {})
  entry.request = response.then(result => {
    if (typeof result?.hasOutstandingDebt !== 'boolean') throw new Error('未清货款状态无效')
    const value = {
      feeCount: validCount(result.unpaidFeeCount),
      hasOutstandingDebt: result.hasOutstandingDebt,
    }
    if (own === generation && cache === entry) { entry.value = value; entry.loadedAt = Date.now() }
    return value
  }).finally(() => {
    if (cache === entry) { entry.request = null; if (!entry.value) cache = null }
  })
  return entry.request
}
/** 支付/取消结果已确认后，丢弃展示缓存及旧请求的回填资格。 */
export function invalidateFinanceTodos() { generation++; cache = null }
function validCount(value) {
  if (value === null || value === undefined || value === '' || !Number.isSafeInteger(Number(value)) || Number(value) < 0) throw new Error('待办数量无效')
  return Number(value)
}
