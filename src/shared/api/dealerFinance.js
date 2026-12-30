import { dispatch } from './dispatchClient.js'

function normalizeAccount(item = {}) {
  return {
    accountId: Number(item.accountId ?? 0),
    accountName: item.accountName ?? item.fundAccountCode ?? '',
    isDefault: Boolean(item.isDefault),
    accountCustomerId: Number(item.accountCustomerId ?? 0),
    fundAccountCode: item.fundAccountCode ?? '',
    username: item.username ?? '',
    realName: item.realName ?? '',
    isMaster: Boolean(item.isMaster),
    accountStatus: Number(item.accountStatus ?? 0),
    financeStatus: Number(item.financeStatus ?? 0),
    balance: Number(item.balance ?? 0),
    frozenBalance: Number(item.frozenBalance ?? 0),
    cashBalance: Number(item.cashBalance),
    promoPrincipalBalance: Number(item.promoPrincipalBalance),
    giftBalance: Number(item.giftBalance),
    availableCashBalance: Number(item.availableCashBalance),
    promoPrincipalFrozen: Number(item.promoPrincipalFrozen),
    cashFrozen: Number(item.cashFrozen),
    giftFrozen: Number(item.giftFrozen),
    canUseCredit: item.canUseCredit === true,
    availableBalance: Number(item.availableBalance ?? 0),
    canParticipateCombinationPay: Boolean(
      item.canParticipateCombinationPay
    ),
  }
}

export function normalizeFinanceContext(result = {}) {
  const credit = result.canViewBalance === true ? result.credit ?? {} : {}
  const rawAccounts = result.canViewBalance === true ? result.accounts ?? [] : []
  const accounts = rawAccounts.map(normalizeAccount)
  const uniqueAccounts = Array.from(new Set(accounts.filter(item => item.accountId > 0).map(item => item.accountId)))
    .map(id => accounts.find(item => item.accountId === id && item.isMaster) || accounts.find(item => item.accountId === id))
  return {
    dealerId: Number(result.dealerId ?? 0),
    canViewBalance: result.canViewBalance === true,
    subjectTotalBalance: result.canViewBalance === true ? Number(result.subjectTotalBalance) : null,
    subjectFrozenBalance: result.canViewBalance === true ? Number(result.subjectFrozenBalance) : null,
    subjectAvailableBalance: result.canViewBalance === true ? Number(result.subjectAvailableBalance) : null,
    currentAccount: result.canViewBalance === true && result.currentAccount
      ? normalizeAccount(result.currentAccount)
      : null,
    accounts: uniqueAccounts,
    credit: {
      totalAmount: Number(credit.totalAmount ?? 0),
      usedAmount: Number(credit.usedAmount ?? 0),
      availableAmount: Number(credit.availableAmount ?? 0),
    },
  }
}

export function getDealerFinanceContext() {
  return dispatch('Finance', 'Mini.DealerFinanceController', 'GetContext', {})
    .then(normalizeFinanceContext)
}

/**
 * 创建或复用统一 APP 充值意图。
 * 渠道由服务端白名单和配置决定，客户端只传渠道代码与业务幂等键。
 */
export async function createAppRecharge(params = {}) {
  const result = await dispatch('Finance', 'Mini.DealerFinanceController', 'CreateAppRecharge', {
    Channel: params.channel,
    Amount: Number(params.amount || 0),
    ClientRequestId: params.clientRequestId,
    OrderTopUp: params.orderTopUp,
    ...(params.orderTopUp ? { PurchaseOrderId: params.purchaseOrderId || null, PurchaseBatchId: params.purchaseBatchId || null } : {}),
    ConfirmedBonus: params.confirmedBonus,
    FundAccountCode: params.fundAccountCode || null,
  })
  return normalizeRechargeAction(result, params.channel)
}

/** 续付和取消只携带原充值单身份，不传入可替换的金额或渠道。 */
export async function handlePendingRecharge({ rechargeNo, clientRequestId, cancel }) {
  const action = cancel ? 'CancelAppRecharge' : 'ResumeAppRecharge'
  const result = await dispatch('Finance', 'Mini.DealerFinanceController', action, {
    RechargeNo: rechargeNo,
    ClientRequestId: clientRequestId,
  })
  if (!result || result.status == null || result.rechargeNo !== rechargeNo) throw new Error('Invalid recharge response')
  return {
    ...normalizeRechargeAction(result),
    channelClosed: result.channelClosed === true,
  }
}

function normalizeRechargeAction(result, fallbackChannel) {
  return {
    rechargeNo: String(result?.rechargeNo ?? ''),
    channel: String(result?.channel ?? fallbackChannel ?? ''),
    status: Number(result?.status ?? 5),
    resultCertainty: Number(result?.resultCertainty ?? 0),
    clientAction: result?.clientAction ?? null,
    clientPayload: result?.clientPayload ?? null,
    expiresAtUtc: result?.expiresAtUtc ?? null,
    nextQueryAtUtc: result?.nextQueryAtUtc ?? null,
    failureCode: result?.failureCode ?? null,
    failureMessage: result?.failureMessage ?? null,
    codeUrl: result?.codeUrl ?? null,
  }
}


/** 只读查询当前登录经销商的本地充值结果；不预支付、不触发支付机构查单。 */
export async function getRechargeStatus(rechargeNo) {
  const result = await dispatch('Finance', 'Mini.DealerFinanceController', 'GetRechargeStatus', {
    RechargeNo: String(rechargeNo || ''),
  })
  return {
    rechargeNo: String(result?.rechargeNo ?? ''),
    status: Number(result?.status ?? 0),
    amount: Number(result?.amount ?? 0),
    completedAtUtc: result?.completedAtUtc ?? null,
    failureCode: result?.failureCode ?? null,
  }
}

/** 原样提交收银台已展示的四项金额，缺项交由服务端拒绝。 */
function confirmedParts(item) {
  return {
    ConfirmedDebt: item.confirmedDebt,
    ConfirmedGift: item.confirmedGift,
    ConfirmedPromo: item.confirmedPromo,
    ConfirmedCash: item.confirmedCash,
  }
}

export function confirmDealerOrderPayment(params = {}) {
  return dispatch('Finance', 'Mini.DealerFinanceController', 'ConfirmOrderPayment', {
    OrderId: Number(params.orderId || 0),
    ClientRequestId: params.clientRequestId,
    PaymentMode: Number(params.paymentMode || 0),
    FundAccountCode: params.fundAccountCode ?? null,
    Allocations: (params.allocations || []).map(item => ({
      PayMethod: item.payMethod,
      AccountCustomerId: item.payMethod === 'balance'
        ? Number(item.accountCustomerId)
        : null,
      Amount: Number(item.amount || 0),
      ...confirmedParts(item),
    })),
  })
}

/** 读取合并收银台的服务端状态。 */
export function getCheckoutPayment(checkoutBatchId) {
  return dispatch('Finance', 'Mini.DealerFinanceController', 'GetCheckoutPayment', { CheckoutBatchId: checkoutBatchId })
}

/** 以一个资金来源确认批次付款。 */
export function confirmCheckoutPayment({ checkoutBatchId, clientRequestId, paymentMode, fundAccountCode, allocation }) {
  return dispatch('Finance', 'Mini.DealerFinanceController', 'ConfirmCheckoutPayment', {
    CheckoutBatchId: checkoutBatchId,
    ClientRequestId: clientRequestId,
    PaymentMode: paymentMode,
    FundAccountCode: fundAccountCode || null,
    Allocation: {
      PayMethod: allocation.payMethod,
      AccountCustomerId: allocation.accountCustomerId,
      Amount: allocation.amount,
      ...confirmedParts(allocation),
    },
  })
}
