/**
 * 订单列表和详情以服务端客户状态码为准，不在页面中重新推导业务状态。
 * 元数据缺失必须明确呈现不可用，不能回退成成功、已发货或已退款。
 */
import { t } from '@/shared/i18n/index.js'
import '../i18n/register.js'

const SUPPORTED_TONES = new Set(['default', 'info', 'warning', 'error', 'success'])

/** 统一处理缺失元数据和服务端允许的标签样式。 */
function present(display) {
  if (!display?.metadataComplete || !display.text || !display.description) {
    return {
      code: display?.code || '',
      text: t('order.detail.statusUnavailable'),
      description: t('order.detail.statusUnavailableDescription'),
      type: 'default',
      metadataComplete: false,
      showProgress: false,
    }
  }
  return { ...display, type: SUPPORTED_TONES.has(display.tone) ? display.tone : 'default' }
}

/** 主单备货中和待发货共用文案，只更新展示副本，保留原状态码和进度。 */
export function getOrderCustomerDisplay(order) {
  const display = present(order?.customerStatus)
  if (display.metadataComplete && (display.code === 'PREPARING' || display.code === 'PENDING_SHIPMENT')) {
    display.text = t('order.detail.awaitingShipment')
    display.description = t('order.detail.awaitingShipmentDescription')
  }
  return display
}

/** 退款是补充事实，不取代交易主状态；没有退款事实时不展示。 */
export function getCustomerRefundDisplay(order) {
  return order?.customerRefund ? present(order.customerRefund) : null
}

/** 配送单只展示后端判定的本批次结果，页面不再把作废推断为退款。 */
export function getSplitCustomerDisplay(split) {
  return present(split?.customerStatus)
}
