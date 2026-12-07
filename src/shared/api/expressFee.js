import { dispatch } from './dispatchClient.js'
export function normalizeExpressFee(row) {
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key.charAt(0).toLowerCase() + key.slice(1), value]))
}
export async function queryExpressFees(params = {}) {
  const rows = await dispatch('Finance', 'Mini.ExpressFeeController', 'Query', {
    Id: params.id ?? null, Page: params.page || 1, PageSize: 20, Status: params.status ?? null,
  })
  return (rows || []).map(normalizeExpressFee)
}
export async function queryExpressFeeOnline(feeId) {
  return normalizeExpressFee(await dispatch('Finance', 'Mini.ExpressFeeController', 'QueryOnline', { FeeId: feeId }))
}
export async function createExpressFeeOnline(feeId, version, channel) {
  return normalizeExpressFee(await dispatch('Finance', 'Mini.ExpressFeeController', 'CreateOnline', { FeeId: feeId, Version: version, Channel: channel }))
}
export async function closeExpressFeeOnline(feeId) {
  return normalizeExpressFee(await dispatch('Finance', 'Mini.ExpressFeeController', 'CloseOnline', { FeeId: feeId }))
}
