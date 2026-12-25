import { dispatch } from './dispatchClient.js'
import { normalizeFinanceContext } from './dealerFinance.js'
import { normalizeUnreadSummary } from './messageApi.js'

/** 摘要中的缺项表示未取到，不能当作数量为零写入角标缓存。 */
function readCount(value) {
  if (value == null || value === '' || !Number.isSafeInteger(Number(value)) || Number(value) < 0) {
    throw new Error('MY_SUMMARY_COUNT_INVALID')
  }
  return Number(value)
}

/** 在发出唯一请求前由原协调器同步申领到期字段，保留各自的在途、失效和编辑保护。 */
export function getMySummary(parts, refreshNavigation, accepts) {
  const request = { ...parts }
  const response = Promise.resolve().then(async () => {
    if (!accepts()) throw new Error('MY_SUMMARY_STALE')
    const data = await dispatch('MallDealer', 'Mini.MySummaryController', 'GetMySummary', request)
    if (!accepts(data?.context) || !data?.context) throw new Error('MY_SUMMARY_SCOPE_INVALID')
    return {
      ...data,
      finance: data.finance ? normalizeFinanceContext(data.finance) : null,
      inventory: data.availableQuantity == null ? null : { availableQuantity: readCount(data.availableQuantity) },
    }
  })
  refreshNavigation?.({
    messages() {
      request.messages = true
      return response.then(({ messages }) => {
        if (!messages) throw new Error('MY_SUMMARY_MESSAGES_MISSING')
        readCount(messages.total)
        return normalizeUnreadSummary(messages)
      })
    },
    badge() {
      request.badge = true
      return response.then(({ badge }) => readCount(badge))
    },
  })
  return response
}
