import { reactive } from 'vue'

// 只用于“我的”分项展示失效；不提供交易数据或权限缓存。
export const dashboardRevisions = reactive({ profile: 0, orders: 0, inventory: 0 })
export function invalidateDashboard(...keys) {
  keys.forEach(key => { if (key in dashboardRevisions) dashboardRevisions[key]++ })
}
