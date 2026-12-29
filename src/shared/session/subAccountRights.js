/** 展示分组只用于排序，每项独立勾选，依赖不会隐式授予。 */
export const staffGroups = {
  purchase: {
    PURCHASE_CATALOG: 'Catalog',
    ORDER_VIEW: 'viewOrders',
    ORDER_VIEW_ALL: 'AllOrders',
    ORDER_CREATE: 'createOrders',
    ORDER_CANCEL: 'CancelOrder',
    ORDER_RECEIVE: 'Receive'
  },
  stock: {
    ORDER_RETURN: 'ReturnOrder',
    INVENTORY_VIEW: 'viewInventory',
    INVENTORY_RETURN: 'ReturnStock'
  },
  finance: {
    BALANCE_VIEW: 'viewBalance',
    COMBINATION_PAY_PARTICIPATE: 'combinedPayment',
    CREDIT_PAY: 'Credit',
    ONLINE_RECHARGE: 'Recharge',
    BANK_RECHARGE: 'Bank',
    EXPRESS_FEE_PAY: 'Fee'
  },
  share: {
    PUBLIC_STOCK_SHARE: 'publicStockShare',
    RETAIL_SHARE_VIEW: 'retailShareView',
    RETAIL_SHARE_CREATE: 'retailShareCreate',
    RETAIL_SHARE_REVOKE: 'retailShareRevoke'
  }
}

export const staffLabels = Object.assign({}, ...Object.values(staffGroups))
const dependencies = {
  ORDER_VIEW_ALL: ['ORDER_VIEW'],
  ORDER_CANCEL: ['ORDER_VIEW'],
  ORDER_RECEIVE: ['ORDER_VIEW'],
  ORDER_RETURN: ['ORDER_VIEW'],
  COMBINATION_PAY_PARTICIPATE: ['BALANCE_VIEW', 'ORDER_VIEW'],
  ORDER_CREATE: ['PURCHASE_CATALOG', 'COMBINATION_PAY_PARTICIPATE'],
  CREDIT_PAY: ['COMBINATION_PAY_PARTICIPATE'],
  INVENTORY_RETURN: ['INVENTORY_VIEW'],
  ONLINE_RECHARGE: ['BALANCE_VIEW'],
  BANK_RECHARGE: ['BALANCE_VIEW'],
  EXPRESS_FEE_PAY: ['BALANCE_VIEW'],
  RETAIL_SHARE_CREATE: ['RETAIL_SHARE_VIEW'],
  RETAIL_SHARE_REVOKE: ['RETAIL_SHARE_VIEW'],
}

export function missingGrants(selected) {
  return [...new Set(selected.flatMap(code => dependencies[code] || []))].filter(code => !selected.includes(code))
}

/** 明确收回前置授权时，找出所有连带失效的授权供主账号确认。 */
export function dependentGrants(selected, removed) {
  const lost = new Set([removed])
  let count
  do {
    count = lost.size
    for (const code of selected) {
      if (dependencies[code]?.some(parent => lost.has(parent))) lost.add(code)
    }
  } while (count !== lost.size)
  return selected.filter(code => code !== removed && lost.has(code))
}

export function availableSeats(policy) {
  return policy?.enabled === true && Number.isInteger(policy.used) && Number.isInteger(policy.maxCount)
    ? Math.max(0, policy.maxCount - policy.used) : 0
}

/** 老版本缺少交接数量时明确提示核对，不把缺失数据解释成无待办。 */
export function handoverText(t, account) {
  const values = account?.handover
  if (!['orders', 'returns', 'recharges', 'fees', 'links'].every(key =>
    Number.isSafeInteger(values?.[key]) && values[key] >= 0)) {
    return t('account.permissions.handoverUnknown')
  }
  return t('account.permissions.handover', values)
}
