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
export function payExpressFee(params) {
  return dispatch('Finance', 'Mini.ExpressFeeController', 'Pay', {
    FeeId: params.feeId, Version: params.version, Amount: params.amount,
    ClientRequestId: params.clientRequestId, FundAccountCode: params.fundAccountCode,
    Allocations: params.allocations.map(item => ({
      PayMethod: item.payMethod, AccountCustomerId: item.accountCustomerId, Amount: item.amount,
    })),
  })
}
