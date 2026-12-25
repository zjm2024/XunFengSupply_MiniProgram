import { dispatch } from './dispatchClient.js'

/** 仅接受当前登录主体的明确授权，缺失字段或旧服务响应均隐藏入口。 */
export async function getDealerShareEntryEnabled() {
  const enabled = await dispatch('MallOrder', 'Mini.DealerShareController', 'GetEntryEnabled', {})
  return enabled === true
}
