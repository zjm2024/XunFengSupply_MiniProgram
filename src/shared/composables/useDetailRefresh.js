import { computed, onScopeDispose, ref } from 'vue'
import { waitForRefreshAnimation } from '@/shared/utils/refreshAnimation.js'

/** 详情页只复用原查询。手势恢复或中止不能提前放开在途请求。 */
export function useDetailRefresh(read, allowed) {
  const pullRefreshing = ref(false)
  let reading = false
  let disposed = false
  const pullEnabled = computed(() => pullRefreshing.value || allowed())

  function restorePull() {
    if (!reading) pullRefreshing.value = false
  }

  async function refreshDetail() {
    if (disposed || pullRefreshing.value || !allowed()) return
    const startedAt = Date.now()
    reading = true
    pullRefreshing.value = true
    try {
      await read()
    } finally {
      if (!disposed) await waitForRefreshAnimation(startedAt)
      reading = false
      restorePull()
    }
  }

  onScopeDispose(() => {
    disposed = true
    pullRefreshing.value = false
  })
  return { pullEnabled, pullRefreshing, refreshDetail, restorePull }
}
