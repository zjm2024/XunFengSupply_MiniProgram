/** 订单内嵌在线充值收银：复用统一渠道，服务端到账后余额结单；原文件名保留扫码调用兼容。 */
export function createOrderQrPayment({ storage, createIntent, readStatus, confirmOrder, onChange, onPaid, executeAction, getContext, isCurrent = () => true, formatError = error => error?.message || '' }) {
  let state = { phase: 'idle', intent: null, error: '' }
  let opening = null
  let checking = null
  let disposed = false
  let latestContext = null
  const active = () => !disposed && isCurrent()
  const publish = patch => { if (active()) { state = { ...state, ...patch }; onChange({ ...state }) } }
  const remember = intent => { if (active()) { storage.set(intent); publish({ intent }) } }
  const cents = value => Math.round(Number(value) * 100)

  const matchingContext = intent => {
    const current = getContext ? getContext() : latestContext
    return !current || current.allowOrderPayment !== false && cents(current.amount) === cents(intent.amount)
      && current.accountCustomerId === intent.accountCustomerId && current.fundAccountCode === intent.fundAccountCode
  }

  /** 到账后只重试同一笔订单确认，失败不创建第二张收款码。 */
  async function settle(intent) {
    // 查到账不等于授权支付变化后的订单；保留充值事实供原单核对/余额处理。
    if (!matchingContext(intent)) { publish({ phase: 'error', intent, error: 'PAYMENT_CONTEXT_CHANGED' }); return }
    publish({ phase: 'confirming', error: '' })
    try {
      const paymentResult = await confirmOrder(intent)
      if (!active()) return
      storage.remove()
      publish({ phase: 'paid', intent, paymentResult, error: '' })
      onPaid(paymentResult)
    } catch (error) {
      publish({ phase: 'confirm-error', error: formatError(error), intent })
    }
  }

  /** 只读服务端到账状态；金额或单号不符时拒绝自动扣款。 */
  function check() {
    if (checking) return checking
    checking = (async () => {
      const intent = state.intent
      if (!intent?.rechargeNo || !active() || state.phase === 'paid') return
      try {
        const result = await readStatus(intent.rechargeNo)
        if (!active()) return
        if (String(result.rechargeNo) !== String(intent.rechargeNo) || cents(result.amount) !== cents(intent.amount)) {
          publish({ phase: 'error', error: 'PAYMENT_FACT_MISMATCH' }); return
        }
        if (intent.actionMismatch) { publish({ phase: 'error', error: 'PAYMENT_FACT_MISMATCH' }); return }
        if (result.status === 2) {
          const received = { ...intent, received: true, codeUrl: '' }
          remember(received)
          await settle(received)
        } else if ([3, 4].includes(result.status)) {
          storage.remove()
          publish({ phase: 'closed', intent: { ...intent, codeUrl: '' }, error: '' })
        } else {
          publish({ phase: intent.codeUrl ? 'pending' : 'unknown', error: '' })
        }
      } catch (error) {
        publish({ error: formatError(error) })
      }
    })().finally(() => { checking = null })
    return checking
  }

  /** 同一订单重复点击、关窗或刷新均复用原请求；金额变化时不覆盖未终结的收款。 */
  function open(context) {
    if (opening) return opening
    opening = (async () => {
      if (!active() || state.phase === 'paid') return
      latestContext = { ...context }
      let saved = state.phase === 'closed' ? null : storage.get()
      if (saved && (cents(saved.amount) !== cents(context.amount) || saved.accountCustomerId !== context.accountCustomerId
        || saved.fundAccountCode !== context.fundAccountCode
        || context.channel && (saved.channel || 'wechat_native') !== context.channel)) {
        publish({ phase: 'error', intent: saved, error: 'PAYMENT_CONTEXT_CHANGED' }); return
      }
      const intent = saved || { ...context, clientRequestId: 'order-qr-' + Date.now() + '-' + Math.random().toString(36).slice(2, 12) }
      remember(intent)
      if (intent.received || intent.rechargeNo) {
        await check()
        if (!active() || ['paid', 'confirm-error', 'closed', 'error'].includes(state.phase)) return
        if (intent.rechargeNo) return
      }
      publish({ phase: 'creating', error: '' })
      try {
        const response = await createIntent(intent)
        if (!active()) return
        if (!response?.rechargeNo) { publish({ phase: 'unknown', error: '' }); return }
        const action = intent.action || response.clientAction?.type || (response.codeUrl ? 'qr_code' : '')
        const actionMismatch = Boolean(intent.action && response.clientAction?.type && intent.action !== response.clientAction.type)
          || Boolean(intent.channel && response.channel && intent.channel !== response.channel)
        // 保留原选择及原单号供核对；不把不匹配的银行返回变成另一种可付款入口。
        const next = { ...intent, channel: intent.channel || response.channel, action, actionMismatch, rechargeNo: response.rechargeNo,
          codeUrl: action === 'qr_code' && !actionMismatch ? response.codeUrl || response.clientAction?.codeUrl || '' : '', expiresAtUtc: response.expiresAtUtc }
        remember(next)
        if (actionMismatch) { publish({ phase: 'error', error: 'PAYMENT_FACT_MISMATCH' }); return }
        if (!matchingContext(next)) { publish({ phase: 'error', intent: next, error: 'PAYMENT_CONTEXT_CHANGED' }); return }
        publish({ phase: next.codeUrl ? 'pending' : 'unknown' })
        // SDK成功或取消都不代表到账；先保留原意图，再执行服务端动作并查询原单。
        if (executeAction && response.clientAction && ![2, 3, 4].includes(response.status)) {
          try { await executeAction(response.clientAction, intent) }
          catch (error) {
            if (active()) { await check(); if (!['paid', 'closed'].includes(state.phase)) publish({ error: formatError(error) }) }
            return
          }
        }
        if (active()) await check()
      } catch (error) {
        publish({ phase: 'error', error: formatError(error) })
      }
    })().finally(() => { opening = null })
    return opening
  }
  return { open, check, dispose() { disposed = true }, getState: () => ({ ...state }) }
}
