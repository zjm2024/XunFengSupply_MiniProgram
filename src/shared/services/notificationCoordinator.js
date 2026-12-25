/** A single session-scoped coordinator. All async results carry a generation guard. */
export function createNotificationCoordinator({ getSession, fetchSummary, applySummary, reset, bind, navigate, now = Date.now }) {
  let generation = 0, key = '', ready = false, inflight = null, binding = null, pending = null, last = 0, lastOpened = '', lastOpenedAt = 0
  let summary = null, revision = 0, appliedRevision = -1, bindingFlight = null, lastBound = 0
  const sessionKey = () => { const s=getSession(); return s.token && s.accountId ? String(s.accountId)+':'+String(s.dealerId) : '' }
  function synchronize() {
    const next = sessionKey()
    if (next !== key) { generation++; key=next; inflight=null; binding=null; bindingFlight=null; lastBound=0; last=0; summary=null; revision++; appliedRevision=-1; reset() }
    return Boolean(key && ready)
  }
  function refresh(force = false, read = fetchSummary) {
    if (!synchronize()) return Promise.resolve(null)
    if (inflight) return inflight
    if (!force && summary && appliedRevision === revision && now()-last < 1500) return Promise.resolve(summary)
    const epoch = generation
    const task = (async () => {
      let result
      do {
        const own = revision
        result = await read()
        // 在途期间的新推送需要最新摘要，不能循环消费同一份聚合回执。
        read = fetchSummary
        if (epoch !== generation || key !== sessionKey()) return null
        if (own !== revision) continue
        summary = result; appliedRevision = own
        applySummary(result); last = now()
        return result
      } while (epoch === generation)
      return null
    })()
    inflight=task
    task.finally(() => { if(inflight===task) inflight=null }).catch(() => {})
    return task
  }
  function invalidate() { revision++; last=0 }
  function register() {
    if (!synchronize() || !bind) return Promise.resolve()
    if (bindingFlight) return bindingFlight
    if (binding && now()-lastBound < 1500) return Promise.resolve()
    const epoch=generation, session=getSession()
    const task=Promise.resolve().then(() => bind(session)).then(result => {
      if(epoch===generation && key===sessionKey()) { binding=result; lastBound=now() }
    }).finally(() => { if(bindingFlight===task) bindingFlight=null })
    bindingFlight=task
    return task
  }
  // 业务页面已经过路由认证，可读取摘要；不触发设备注册或通知跳转。
  function readSummary(force = false) { ready = true; return refresh(force) }
  async function openPending() {
    if (!synchronize() || !pending) return
    const target=pending
    // An old account's queued notification must never be opened after switching accounts.
    if (String(target.accountId)!==String(getSession().accountId)) {pending=null;return}
    if (!binding || (target.bindingVersion && target.bindingVersion!==binding.bindingVersion)) return
    pending=null
    const identity=key+':'+target.messageId
    if(lastOpened===identity && now()-lastOpenedAt<1500)return
    lastOpened=identity;lastOpenedAt=now()
    try { await navigate(target.messageId) } catch(error) { lastOpened='';throw error }
  }
  async function resume(read) {
    ready = true
    synchronize()
    const summary = refresh(false, read).catch(() => {})
    await register().catch(() => {})
    await openPending()
    await summary
  }
  async function receive(event) {
    let data=event?.data
    for(let n=0;n<3;n++){
      if(typeof data==='string'){try{data=JSON.parse(data)}catch{return}}
      if(data?.payload!=null)data=data.payload
    }
    if(!data || !/^[1-9][0-9]{0,18}$/.test(String(data.messageId||'')))return
    if(event.type==='click')pending={messageId:String(data.messageId),accountId:String(data.accountId||''),bindingVersion:String(data.bindingVersion||'')}
    if(!synchronize())return
    if(String(data.accountId)!==String(getSession().accountId))return
    invalidate()
    const summary = refresh(true).catch(() => {})
    if (event.type === 'click') await openPending()
    await summary
  }
  function clear({ preservePending = false } = {}) {
    generation++;key='';ready=false;inflight=null;binding=null;bindingFlight=null;lastBound=0
    if (!preservePending) pending=null
    else if(pending) pending={...pending,bindingVersion:''}
    last=0;summary=null;revision++;appliedRevision=-1;lastOpened='';reset()
  }
  return { refresh, readSummary, invalidate, resume, receive, clear, synchronize }
}
