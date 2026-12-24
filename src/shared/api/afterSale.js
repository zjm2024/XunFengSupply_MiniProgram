import { invalidateDashboard } from '../model/dashboardFreshness.js'
/**
 * 售后相关接口。
 * 按接口返回的 camelCase 读取，金额缺失时不推断核价结果。
 */
import { dispatch } from './dispatchClient.js'

const CONTROLLER = 'Mini.AfterSaleController'

function pick(source, camelKey, fallback = undefined) {
  return source?.[camelKey] ?? fallback
}

function numberOf(value) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function refundValue(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function normalizeAfterSaleItem(source = {}) {
  return {
    afterSaleId: numberOf(pick(source, 'afterSaleId', 0)),
    afterSaleNo: String(pick(source, 'afterSaleNo', '') || ''),
    orderId: numberOf(pick(source, 'orderId', 0)),
    orderNo: String(pick(source, 'orderNo', '') || ''),
    sourceType: numberOf(pick(source, 'sourceType', 0)),
    pricingStatus: numberOf(pick(source, 'pricingStatus', 0)),
    workflowVersion: numberOf(pick(source, 'workflowVersion', 0)),
    inventoryStatus: numberOf(pick(source, 'inventoryStatus', 0)),
    erpSubmissionStatus: numberOf(pick(source, 'erpSubmissionStatus', 0)),
    erpReviewStatus: numberOf(pick(source, 'erpReviewStatus', 0)),
    receiptStatus: numberOf(pick(source, 'receiptStatus', 0)),
    pricingVersion: numberOf(pick(source, 'pricingVersion', 0)),
    afterSaleType: numberOf(pick(source, 'afterSaleType', 0)),
    status: numberOf(pick(source, 'status', 0)),
    statusName: String(pick(source, 'statusName', '') || ''),
    statusNameEn: String(pick(source, 'statusNameEn', '') || ''),
    reason: String(pick(source, 'reason', '') || ''),
    refundAmount: refundValue(source.refundAmount),
    returnCarrierCode: String(pick(source, 'returnCarrierCode', '') || ''),
    returnTrackingNo: String(pick(source, 'returnTrackingNo', '') || ''),
    createdAt: pick(source, 'createdAt', null),
    auditedAt: pick(source, 'auditedAt', null),
    completedAt: pick(source, 'completedAt', null),
    firstItemImageUrl: String(pick(source, 'firstItemImageUrl', '') || ''),
    firstItemProductName: String(pick(source, 'firstItemProductName', '') || ''),
    itemCount: numberOf(pick(source, 'itemCount', 0)),
  }
}

/** 仅发送已填写的物流单号，空值不作为有效物流凭据。 */
function optionalExpressNo(params) {
  const value = String(params.expressNo ?? params.ExpressNo ?? '').trim()
  return value ? { ExpressNo: value } : {}
}

function toApplyAfterSalePayload(params = {}) {
  return {
    OrderId: params.orderId ?? params.OrderId,
    ...optionalExpressNo(params),
    AfterSaleType: params.afterSaleType ?? params.AfterSaleType,
    ReasonCode: params.reasonCode ?? params.ReasonCode ?? null,
    Reason: params.reason ?? params.Reason ?? null,
    Items: (params.items ?? params.Items ?? []).map(item => ({
      OrderItemId: item.orderItemId ?? item.OrderItemId,
      Quantity: item.quantity ?? item.Quantity,
    })),
    ClientRequestId: params.clientRequestId ?? params.ClientRequestId ?? null,
  }
}

export function applyAfterSale(params = {}) {
  return dispatch('MallOrder', CONTROLLER, 'ApplyAfterSale', toApplyAfterSalePayload(params))
    .then(result => { invalidateDashboard('inventory'); return normalizeAfterSaleItem(result) })
}

/** 获取当前主体的售后详情，集中适配商品、审核说明和时间字段。 */
export function getAfterSaleDetail(afterSaleId) {
  return dispatch('MallOrder', CONTROLLER, 'GetAfterSaleDetail', { AfterSaleId: Number(afterSaleId) }).then(source => {
    if (!source) return null
    return {
      ...normalizeAfterSaleItem(source),
      funding: source.funding ?? null,
      auditRemark: String(pick(source, 'auditRemark', '') || ''),
      receivedAt: pick(source, 'receivedAt', null),
      refundStatus: numberOf(pick(source, 'refundStatus', 0)),
      items: (pick(source, 'items', []) || []).map(item => ({
        afterSaleItemId: numberOf(pick(item, 'afterSaleItemId', 0)),
        orderItemId: numberOf(pick(item, 'orderItemId', 0)),
        productName: String(pick(item, 'productName', '') || ''),
        skuName: String(pick(item, 'skuName', '') || ''),
        imageUrl: String(pick(item, 'imageUrl', '') || ''),
        applyQuantity: numberOf(pick(item, 'applyQuantity', 0)),
        receivedQuantity: numberOf(pick(item, 'receivedQuantity', 0)),
        refundAmount: refundValue(item.refundAmount),
      })),
    }
  })
}

export function getAfterSaleableItems(orderId) {
  return dispatch('MallOrder', CONTROLLER, 'GetAfterSaleableItems', { OrderId: Number(orderId) }).then(result => {
    const items = Array.isArray(result) ? result : []
    return items.map(source => ({
      orderItemId: numberOf(pick(source, 'orderItemId', 0)),
      productName: String(pick(source, 'productName', '') || ''),
      skuName: String(pick(source, 'skuName', '') || ''),
      imageUrl: String(pick(source, 'imageUrl', '') || ''),
      availableQuantity: numberOf(pick(source, 'applyQuantity', 0)),
      refundAmount: refundValue(source.refundAmount),
    }))
  })
}

/** 提交经销商自有库存退货，只提供库存与申请信息，服务端锁定默认户并等待 ERP 核价。 */
export function applyInventoryAfterSale(params = {}) {
  const payload = {
    ...optionalExpressNo(params),
    ClientRequestId: params.clientRequestId ?? params.ClientRequestId ?? '',
    Reason: params.reason ?? params.Reason ?? '',
    Items: (params.items ?? params.Items ?? []).map(item => ({
      SkuId: Number(item.skuId ?? item.SkuId ?? 0),
      Quantity: Number(item.quantity ?? item.Quantity ?? 0),
    })),
  }
  return dispatch('MallOrder', CONTROLLER, 'ApplyInventoryAfterSale', payload).then(normalizeAfterSaleItem)
}

export function getAfterSaleList(params = {}) {
  return dispatch('MallOrder', CONTROLLER, 'GetAfterSaleList', {
    Status: params.status ?? params.Status ?? null,
    PageNum: params.pageNum ?? params.PageNum ?? 1,
    PageSize: params.pageSize ?? params.PageSize ?? 20,
  }).then(result => {
    const rawItems = pick(result, 'items', [])
    const items = Array.isArray(rawItems) ? rawItems.map(normalizeAfterSaleItem) : []
    return {
      items,
      totalCount: numberOf(pick(result, 'totalCount', items.length)),
      pageNum: numberOf(pick(result, 'pageNum', 1)) || 1,
      pageSize: numberOf(pick(result, 'pageSize', 20)) || 20,
    }
  })
}

export function getAfterSaleCount() {
  return dispatch('MallOrder', CONTROLLER, 'GetAfterSaleCount', {}).then(result => ({
    total: numberOf(pick(result, 'total', 0)),
    pendingReview: numberOf(pick(result, 'pendingReview', 0)),
    pendingReturn: numberOf(pick(result, 'pendingReturn', 0)),
    returning: numberOf(pick(result, 'returning', 0)),
    refunding: numberOf(pick(result, 'refunding', 0)),
    completed: numberOf(pick(result, 'completed', 0)),
    rejected: numberOf(pick(result, 'rejected', 0)),
  }))
}

/** 售后物流复用下单页现有可用承运商接口，提交稳定编码、界面只展示名称。 */
export function getAfterSaleCarriers() {
  return dispatch('MallOrder', 'Mini.OrderController', 'GetExpressCompanies', {}).then(result =>
    (Array.isArray(result) ? result : []).map(item => ({
      code: String(pick(item, 'code', '') || ''),
      name: String(pick(item, 'name', '') || ''),
    })).filter(item => item.code && item.name))
}

export function submitReturnLogistics(params = {}) {
  return dispatch('MallOrder', CONTROLLER, 'SubmitReturnLogistics', {
    AfterSaleId: params.afterSaleId ?? params.AfterSaleId,
    CarrierCode: params.carrierCode ?? params.CarrierCode,
    TrackingNo: params.trackingNo ?? params.TrackingNo,
  })
}
