/**
 * 经销商结算接口，负责充值、流水查询和当前结转汇总。
 * 金额字段统一使用“元”，禁止再做 / 100 换算。
 */
import { dispatch } from '../../../shared/api/dispatchClient.js'
import { invalidateFinanceTodos } from '../../../shared/api/financeTodos.js'

const FINANCE_CONTROLLER = 'Mini.DealerStatementController'

function pick(source, camelKey, fallback = undefined) {
  return source?.[camelKey] ?? fallback
}

function numberOf(value) {
  const number = Number(value)
  return Number.isFinite(number) ? number : 0
}

export async function submitBankRecharge(amount, content) {
  try {
    return await dispatch('Finance', FINANCE_CONTROLLER, 'SubmitBankRecharge', { amount, content })
  } finally {
    invalidateFinanceTodos()
  }
}

export function normalizeRechargeRecord(source = {}) {
  return {
    rechargeId: String(pick(source, 'rechargeId', '') || ''),
    refundState: numberOf(source.refundState),
    auditRemark: String(source.auditRemark || ''),
    bonusAmount: numberOf(source.bonusAmount),
    repaidAmount: source.repaidAmount == null ? null : numberOf(source.repaidAmount),
    remainingCash: source.remainingCash == null ? null : numberOf(source.remainingCash),
    rechargeNo: String(pick(source, 'rechargeNo', '') || ''),
    accountId: String(pick(source, 'accountId', '') || ''),
    amount: numberOf(pick(source, 'amount', 0)),
    payMethod: String(pick(source, 'payMethod', '') || ''),
    merchantConfigId: String(pick(source, 'merchantConfigId', '') || ''),
    productCode: String(pick(source, 'productCode', '') || ''),
    transactionId: String(pick(source, 'transactionId', '') || ''),
    status: numberOf(pick(source, 'status', 0)),
    resultCertainty: numberOf(pick(source, 'resultCertainty', 0)),
    expiresAt: pick(source, 'expiresAt', null),
    nextQueryAt: pick(source, 'nextQueryAt', null),
    failureCode: String(pick(source, 'failureCode', '') || ''),
    failureMessage: String(pick(source, 'failureMessage', '') || ''),
    voucherUrl: String(pick(source, 'voucherUrl', '') || ''),
    auditedAt: pick(source, 'auditedAt', null),
    completedAt: pick(source, 'completedAt', null),
    createdAt: pick(source, 'createdAt', null),
  }
}

export function normalizeFundFlow(source = {}) {
  return {
    transactionId: numberOf(pick(source, 'transactionId', 0)),
    transactionNo: String(pick(source, 'transactionNo', '') || ''),
    accountId: numberOf(pick(source, 'accountId', 0)),
    customerId: numberOf(pick(source, 'customerId', 0)),
    businessType: String(pick(source, 'businessType', '') || ''),
    businessNo: String(pick(source, 'businessNo', '') || ''),
    balanceDelta: numberOf(pick(source, 'balanceDelta', 0)),
    cashBalanceDelta: numberOf(source.cashBalanceDelta),
    promoPrincipalDelta: numberOf(source.promoPrincipalDelta),
    giftBalanceDelta: numberOf(source.giftBalanceDelta),
    debtDelta: numberOf(source.debtDelta),
    debtAfter: numberOf(source.debtAfter),
    entrySeq: numberOf(source.entrySeq),
    frozenDelta: numberOf(pick(source, 'frozenDelta', 0)),
    balanceAfter: numberOf(pick(source, 'balanceAfter', 0)),
    frozenAfter: numberOf(pick(source, 'frozenAfter', 0)),
    remark: String(pick(source, 'remark', '') || ''),
    createdAt: pick(source, 'createdAt', null),
  }
}

export function normalizeCreditUsage(source = {}) {
  return {
    usageId: numberOf(pick(source, 'usageId', 0)),
    orderId: numberOf(pick(source, 'orderId', 0)),
    businessNo: String(pick(source, 'businessNo', '') || ''),
    usageType: numberOf(pick(source, 'usageType', 0)),
    changedAmount: numberOf(pick(source, 'changedAmount', 0)),
    beforeUsedAmount: numberOf(pick(source, 'beforeUsedAmount', 0)),
    afterUsedAmount: numberOf(pick(source, 'afterUsedAmount', 0)),
    createdAt: pick(source, 'createdAt', null),
  }
}

function normalizePaged(result, mapper) {
  const rawItems = pick(result, 'items', [])
  return {
    items: (Array.isArray(rawItems) ? rawItems : []).map(mapper),
    totalCount: numberOf(pick(result, 'totalCount', 0)),
    pageNum: numberOf(pick(result, 'pageNum', 1)) || 1,
    pageSize: numberOf(pick(result, 'pageSize', 20)) || 20,
    totalPages: numberOf(pick(result, 'totalPages', 0)),
  }
}

/** 只在用户主动刷新时请求原号查退，页面初次加载及恢复保持只读。 */
export async function getRechargeDetail(rechargeNo, checkRefund = false) {
  if (!rechargeNo) throw new Error()
  const result = await dispatch('Finance', 'Mini.RechargeRefundController', checkRefund === true ? 'Refresh' : 'Detail', { rechargeNo })
  if (result?.record?.rechargeNo !== rechargeNo) throw new Error()
  return {
    ...result,
    record: normalizeRechargeRecord(result.record),
    canApply: result.canApply === true && Number.isInteger(result.revision),
  }
}

export function applyRechargeRefund(rechargeNo, revision) {
  return dispatch('Finance', 'Mini.RechargeRefundController', 'Apply', { rechargeNo, revision })
}

export async function getRechargeList(params = {}) {
  const result = await dispatch('Finance', FINANCE_CONTROLLER, 'GetRechargeList', {
    PageNum: numberOf(params.pageNum || params.page || 1) || 1,
    PageSize: numberOf(params.pageSize || 20) || 20,
    ...(params.status === undefined || params.status === null || params.status === ''
      ? {}
      : { Status: numberOf(params.status) }),
    ...(params.accountId ? { AccountId: numberOf(params.accountId) } : {}),
    ...(params.payMethod ? { PayMethod: params.payMethod } : {}),
  })
  return normalizePaged(result, normalizeRechargeRecord)
}

export async function getFundFlowList(params = {}) {
  const result = await dispatch('Finance', FINANCE_CONTROLLER, 'GetFundFlowList', {
    PageNum: numberOf(params.pageNum || params.page || 1) || 1,
    PageSize: numberOf(params.pageSize || 20) || 20,
    ...(params.businessType ? { BusinessType: params.businessType } : {}),
    ...(params.businessNo ? { BusinessNo: params.businessNo } : {}),
    ...(params.startTime ? { StartTime: params.startTime } : {}),
    ...(params.endTime ? { EndTime: params.endTime } : {}),
  })
  return normalizePaged(result, normalizeFundFlow)
}

export async function getCreditUsageList(params = {}) {
  const result = await dispatch('Finance', FINANCE_CONTROLLER, 'GetCreditUsageList', {
    PageNum: numberOf(params.pageNum || params.page || 1) || 1,
    PageSize: numberOf(params.pageSize || 20) || 20,
    ...(params.usageType === undefined || params.usageType === null || params.usageType === ''
      ? {}
      : { UsageType: numberOf(params.usageType) }),
    ...(params.orderId ? { OrderId: numberOf(params.orderId) } : {}),
    ...(params.startTime ? { StartTime: params.startTime } : {}),
    ...(params.endTime ? { EndTime: params.endTime } : {}),
  })
  return normalizePaged(result, normalizeCreditUsage)
}

export const getCurrentSettlement = () => dispatch('Finance', 'Mini.SettlementController', 'Current', {})

export function allowedAmount(value, limit) {
  const text = String(value).trim()
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return false
  const amount = Number(text)
  const [whole, fraction = ''] = text.split('.')
  const exact = whole.replace(/^0+(?=\d)/, '') + '.' + fraction.padEnd(2, '0')
  // JSON 的最短数字写法也须保留输入的每一分。
  const canonical = exact.replace(/\.?0+$/, '')
  return amount > 0 && String(amount) === canonical && amount.toFixed(2) === exact
    && Number.isSafeInteger(Math.round(amount * 100))
    && Number.isFinite(Number(limit)) && amount <= Number(limit)
}
