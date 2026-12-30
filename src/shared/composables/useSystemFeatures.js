import { computed, onScopeDispose, ref, watch } from 'vue'
import { onHide, onShow } from '@dcloudio/uni-app'
import { getSystemFeatures } from '../api/systemFeatures.js'
import { useUserStore } from '../session/userStore.js'
import { registerSessionCleanup } from '../session/sessionCleanup.js'

const afterSaleEnabled = ref(false)
const inventoryAfterSaleEnabled = ref(false)
let owner = ''
let generation = 0
let refreshing = null
let activePage = null

/** 重新核验时先隐藏新申请入口，旧查询即使稍后成功也不能恢复它们。 */
function clearFeatures() {
  generation++
  owner = ''
  refreshing = null
  afterSaleEnabled.value = false
  inventoryAfterSaleEnabled.value = false
}
registerSessionCleanup('system-features', async () => { clearFeatures() })

/** 订单和库存共用一次配置读取，已有售后单不依赖这两个开关。 */
export function useSystemFeatures() {
  const user = useUserStore()
  const page = Symbol()
  const visible = ref(true)
  const scope = () => user.isLoggedIn ? String(user.userId) + ':' + String(user.dealerId) + ':' + user.token : ''

  /** 普通并发查询共享请求，下拉刷新须取得手势发生后的配置。 */
  async function refreshFeatures({ force = false } = {}) {
    if (!visible.value) return false
    activePage = page
    const key = scope()
    if (!force && key && owner === key && refreshing) return refreshing
    clearFeatures()
    if (!key) return false
    owner = key
    const request = generation
    refreshing = getSystemFeatures().then(result => {
      if (request !== generation || scope() !== key) return false
      afterSaleEnabled.value = result.afterSaleApplicationEnabled === true
      inventoryAfterSaleEnabled.value = result.inventoryAfterSaleApplicationEnabled === true
      return afterSaleEnabled.value
    }).catch(() => false).finally(() => {
      if (request === generation) refreshing = null
    })
    return refreshing
  }

  /** 旧页迟到的隐藏或销毁事件不能清掉新页刚取得的配置。 */
  function deactivate() {
    visible.value = false
    if (activePage !== page) return
    activePage = null
    clearFeatures()
  }

  watch(scope, () => { refreshFeatures() }, { immediate: true })
  onShow(() => {
    visible.value = true
    return refreshFeatures()
  })
  onHide(deactivate)
  onScopeDispose(deactivate)
  return {
    afterSaleEnabled: computed(() => visible.value && afterSaleEnabled.value),
    inventoryAfterSaleEnabled: computed(() => visible.value && inventoryAfterSaleEnabled.value),
    refreshFeatures,
  }
}
