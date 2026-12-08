import { ref, watch, onScopeDispose } from 'vue'
import { useUserStore } from '@/shared/session/userStore.js'
import { getFinanceTodos } from '@/shared/api/financeTodos.js'

/** 只在页面可见时读取短时共享统计；不阻塞主体内容，无待办及未知状态均不展示。 */
export function useFinanceTodos(isActive = () => true) {
  const user = useUserStore()
  const feeCount = ref(null), billCount = ref(null)
  let generation = 0
  const identity = () => JSON.stringify([user.token, user.userId, user.dealerId, user.hasPermission('BALANCE_VIEW')])
  function invalidate() { generation++; feeCount.value = null; billCount.value = null }
  async function refresh(options) {
    const own = ++generation, key = identity()
    if (!isActive() || !user.token || !user.hasPermission('BALANCE_VIEW')) { invalidate(); return }
    try {
      const result = await getFinanceTodos(key, options)
      if (own !== generation || key !== identity() || !isActive()) return
      feeCount.value = result.feeCount
      billCount.value = result.billCount
    } catch {
      if (own === generation && key === identity()) { feeCount.value = null; billCount.value = null }
    }
  }
  watch(identity, () => { invalidate(); if (isActive()) refresh() })
  onScopeDispose(invalidate)
  return { feeCount, billCount, refresh, invalidate }
}
