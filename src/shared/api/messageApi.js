import { dispatch } from './dispatchClient.js'
const call = (method, params = {}) => dispatch('MallDealer', 'Mini.MessageController', method, params, { authStrategy: 'passive' })
const pick = (value, camel, pascal, fallback) => value?.[camel] ?? value?.[pascal] ?? fallback
/** Normalize IDs without Number conversion; legacy template params remain display-only metadata. */
export function normalizeMessage(item = {}) {
  let params = pick(item, 'templateParams', 'TemplateParams', {})
  if (typeof params === 'string') { try { params = JSON.parse(params) } catch { params = {} } }
  const orderId = params?.orderId ?? params?.OrderId
  return {
    messageId: String(pick(item, 'messageId', 'MessageId', '')),
    title: String(pick(item, 'title', 'Title', '')),
    content: String(pick(item, 'content', 'Content', '')),
    type: Number(pick(item, 'msgType', 'MsgType', 0)),
    isRead: [true, 1, '1'].includes(pick(item, 'isRead', 'IsRead', false)),
    createdAt: pick(item, 'createdAt', 'CreatedAt', ''),
    relatedKind: pick(item, 'targetType', 'TargetType', null) || (orderId ? 'order' : null),
    relatedId: String(pick(item, 'targetId', 'TargetId', '') || orderId || ''),
    notificationKind: pick(item, 'notificationKind', 'NotificationKind', null),
  }
}
/** Query one server-ordered page, including the combined business filter. */
export async function getMessageList(params = {}) {
  const result = await call('GetMessages', { PageNum: params.pageNum ?? 1, PageSize: params.pageSize ?? 20,
    MsgType: params.msgType ?? null, IsRead: params.isRead ?? null, BusinessOnly: params.businessOnly === true })
  return { items: pick(result, 'items', 'Items', []).map(normalizeMessage), totalCount: Number(pick(result, 'totalCount', 'TotalCount', 0)) }
}
/** Load an owned message directly, including messages older than the first page. */
export async function getMessageDetail(messageId) { return normalizeMessage(await call('GetMessageDetail', { MessageId: String(messageId) })) }
export function getUnreadCount() { return call('GetUnreadCount') }
export async function getUnreadSummary() {
  return normalizeUnreadSummary(await call('GetUnreadSummary'))
}

/** 两个入口均保留服务端已读边界的字符串精度。 */
export function normalizeUnreadSummary(result) {
  return { total: Number(pick(result, 'total', 'Total', 0)), byType: pick(result, 'byType', 'ByType', {}), maxMessageId: String(pick(result, 'maxMessageId', 'MaxMessageId', '0')) }
}
export function markAsRead(params) { return invalidateAfterWrite(call('MarkRead', { MessageId: String(typeof params === 'object' ? params.messageId ?? params.MessageId : params) })) }
export function markAllAsRead(upToMessageId) { return invalidateAfterWrite(call('MarkAllRead', { UpToMessageId: upToMessageId == null ? null : String(upToMessageId) })) }

async function invalidateAfterWrite(request) {
  const result = await request
  const { invalidateNotificationSummary } = await import('../services/notificationLifecycle.js')
  invalidateNotificationSummary()
  return result
}
