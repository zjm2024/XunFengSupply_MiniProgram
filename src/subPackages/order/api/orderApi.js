import { invalidateDashboard } from '@/shared/model/dashboardFreshness.js'
/**
 * 订单相关接口 - 下单、列表、详情、取消、物流、确认收货
 *
 * 后端映射：
 *   Module: MallOrder
 *   - Mini.OrderController     → PreviewOrder / CreateOrder / CancelOrder / GetOrderList / GetOrderDetail / GetOrderCounts / ConfirmReceipt / GetLogistics
 *
 * 约定：
 * - 本文件所有公开方法接收 camelCase 领域对象
 * - 本文件负责转换为后端 PascalCase DTO
 * - 响应统一转换为 camelCase 领域模型
 */
import { customerShipments } from '@/shared/utils/orderLogistics.js'
import { dispatch } from '../../../shared/api/dispatchClient.js'
import { getLocale } from '../../../shared/i18n/index.js'

// ==================== 内部工具函数 ====================

/**
 * 数值安全解析
 * @param {*} value
 * @param {number} [fallback=0]
 * @returns {number}
 */
function number(value, fallback = 0) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

/** 规范化服务端启用字典产生的展示结果，保留缺失元数据标志。 */
function normalizeCustomerDisplay(value) {
  if (!value || typeof value !== 'object') return null
  return {
    code: value.code ?? value.Code ?? '',
    text: value.text ?? value.Text ?? '',
    description: value.description ?? value.Description ?? '',
    tone: value.tone ?? value.Tone ?? 'default',
    metadataComplete: (value.metadataComplete ?? value.MetadataComplete) === true,
    showProgress: (value.showProgress ?? value.ShowProgress) === true,
  }
}

/** 仅为既有只读查询选择后端字典投影语言，不在 APP 重建状态文案。 */
function customerLanguageParams() {
  return getLocale() === 'en-US' ? { Language: 'en-US' } : {}
}

/**
 * 将后端 PascalCase Order 响应转换为前端 camelCase 领域模型
 * @param {Object} order
 * @returns {Object}
 */
function normalizeOrder(order = {}) {
  if (!order || typeof order !== 'object') return order
  return {
    ...order,
    shipments: customerShipments(order.shipments ?? order.Shipments),
    orderId: number(order.orderId ?? order.OrderId),
    orderNo: order.orderNo ?? order.OrderNo,
    checkoutBatchId: number(order.checkoutBatchId ?? order.CheckoutBatchId) || null,
    salesScene: number(order.salesScene ?? order.SalesScene),
    orderSource: order.orderSource ?? order.OrderSource ?? 'MALL',
    erpOrderNo: order.erpOrderNo ?? order.ErpOrderNo ?? '',
    parentOrderId: number(order.parentOrderId ?? order.ParentOrderId),
    splitOrderCount: number(order.splitOrderCount ?? order.SplitOrderCount),
    orderStatus: number(order.orderStatus ?? order.OrderStatus),
    customerStatus: normalizeCustomerDisplay(order.customerStatus ?? order.CustomerStatus),
    customerRefund: normalizeCustomerDisplay(order.customerRefund ?? order.CustomerRefund),
    payableAmount: number(order.payableAmount ?? order.PayableAmount),
    paymentMode: number(order.paymentMode ?? order.PaymentMode),
    deliveryType: number(order.deliveryType ?? order.DeliveryType),
    customerRemark: order.customerRemark ?? order.CustomerRemark,
    createdAt: order.createdAt ?? order.CreatedAt ?? order.createdTime ?? order.CreatedTime,
    createdTime: order.createdTime ?? order.CreatedTime,
    paymentExpiresAt: order.paymentExpiresAt ?? order.PaymentExpiresAt ?? null,
    serverTime: order.serverTime ?? order.ServerTime ?? null,
    stockConfirmedAt: order.stockConfirmedAt ?? order.StockConfirmedAt ?? null,
    shippedAt: order.shippedAt ?? order.ShippedAt ?? null,
    completedAt: order.completedAt ?? order.CompletedAt ?? null,
    paymentCompletedAt: order.paymentCompletedAt ?? order.PaymentCompletedAt ?? null,
    cancelledAt: order.cancelledAt ?? order.CancelledAt ?? null,
    itemCount: number(order.itemCount ?? order.ItemCount),
    totalQuantity: number(order.totalQuantity ?? order.TotalQuantity),
    totalAmount: number(order.totalAmount ?? order.TotalAmount),
    goodsAmount: number(order.goodsAmount ?? order.GoodsAmount),
    discountAmount: number(order.discountAmount ?? order.DiscountAmount),
    freightAmount: number(order.freightAmount ?? order.FreightAmount),
    paidAmount: number(order.paidAmount ?? order.PaidAmount),
    refundedAmount: number(order.refundedAmount ?? order.RefundedAmount),
    firstItemImageUrl: order.firstItemImageUrl ?? order.FirstItemImageUrl ?? '',
    firstItemProductName: order.firstItemProductName ?? order.FirstItemProductName ?? '',
    fulfillmentStatus: number(order.fulfillmentStatus ?? order.FulfillmentStatus),
    fulfillmentDisplayStatus: order.fulfillmentDisplayStatus ?? order.FulfillmentDisplayStatus ?? '',
    wmsReserveStatus: number(order.wmsReserveStatus ?? order.WmsReserveStatus),
    paymentStatus: number(order.paymentStatus ?? order.PaymentStatus),
    erpReviewStatus: number(order.erpReviewStatus ?? order.ErpReviewStatus),
    confirmationMessage: order.confirmationMessage ?? order.ConfirmationMessage ?? null,
    erpReviewReasonCode: order.erpReviewReasonCode ?? order.ErpReviewReasonCode ?? null,
    erpReviewReasonMessage: order.erpReviewReasonMessage ?? order.ErpReviewReasonMessage ?? null,
    erpReviewedAt: order.erpReviewedAt ?? order.ErpReviewedAt ?? null,
    canArrangeFulfillment: (order.canArrangeFulfillment ?? order.CanArrangeFulfillment) === true,
    fulfillmentDisabledReason: order.fulfillmentDisabledReason ?? order.FulfillmentDisabledReason ?? null,
    allowedActions: order.allowedActions ?? order.AllowedActions ?? [],
    cancellationReasonCode: order.cancellationReasonCode ?? order.CancellationReasonCode ?? null,
    cancellationReason: order.cancellationReason ?? order.CancellationReason ?? null,
    statusLogs: order.statusLogs ?? order.StatusLogs ?? [],
    giftOmitted: (order.giftOmitted ?? order.GiftOmitted) === true,
    omittedGiftSkus: order.omittedGiftSkus ?? order.OmittedGiftSkus ?? [],
    items: (order.items ?? order.Items ?? []).map(item => {
      const quantity = number(item.quantity ?? item.Quantity)
      const rawShipped = item.shippedQuantity ?? item.ShippedQuantity
      const sent = rawShipped == null ? null : Math.max(0, number(rawShipped))
      return { ...item, orderItemId: number(item.orderItemId ?? item.OrderItemId),
        quantity, unit: item.unit ?? item.Unit ?? '',
        shippedQuantity: sent,
        unshippedQuantity: sent == null ? null : Math.max(0, number(item.unshippedQuantity ?? item.UnshippedQuantity, quantity - sent)),
      }
    }),
    fulfillmentSplits: (order.fulfillmentSplits ?? order.FulfillmentSplits ?? []).map(split => ({
      ...split,
      customerStatus: normalizeCustomerDisplay(split.customerStatus ?? split.CustomerStatus),
      isCurrentBatch: (split.isCurrentBatch ?? split.IsCurrentBatch) === true,
       splitId: number(split.splitId ?? split.SplitId),
       splitNo: split.splitNo ?? split.SplitNo ?? '',
       splitBatchNo: split.splitBatchNo ?? split.SplitBatchNo ?? '',
       sequenceNo: number(split.sequenceNo ?? split.SequenceNo),
      splitName: split.splitName ?? split.SplitName ?? '',
      receiverName: split.receiverName ?? split.ReceiverName ?? '',
      receiverPhone: split.receiverPhone ?? split.ReceiverPhone ?? '',
      fullAddress: split.fullAddress ?? split.FullAddress ?? '',
      totalQuantity: number(split.totalQuantity ?? split.TotalQuantity),
      shippedQuantity: number(split.shippedQuantity ?? split.ShippedQuantity),
      unshippedQuantity: number(split.unshippedQuantity ?? split.UnshippedQuantity ?? Math.max(0, number(split.totalQuantity ?? split.TotalQuantity) - number(split.shippedQuantity ?? split.ShippedQuantity))),
       status: number(split.status ?? split.Status),
       erpReviewStatus: number(split.erpReviewStatus ?? split.ErpReviewStatus),
       erpReviewReasonCode: split.erpReviewReasonCode ?? split.ErpReviewReasonCode ?? '',
       erpReviewReasonMessage: split.erpReviewReasonMessage ?? split.ErpReviewReasonMessage ?? '',
       customerStatusCode: split.customerStatusCode ?? split.CustomerStatusCode ?? '',
       customerStatusMessage: split.customerStatusMessage ?? split.CustomerStatusMessage ?? '',
       erpOrderNo: split.erpOrderNo ?? split.ErpOrderNo ?? '',
       erpReviewDecisionNo: split.erpReviewDecisionNo ?? split.ErpReviewDecisionNo ?? '',
       wmsRequestNo: split.wmsRequestNo ?? split.WmsRequestNo ?? '',
       wmsOutboundNo: split.wmsOutboundNo ?? split.WmsOutboundNo ?? '',
       failureMessage: split.failureMessage ?? split.FailureMessage ?? '',
       shippedAt: split.shippedAt ?? split.ShippedAt ?? null,
      items: (split.items ?? split.Items ?? []).map(item => ({
        ...item,
        orderItemId: number(item.orderItemId ?? item.OrderItemId),
        skuId: number(item.skuId ?? item.SkuId),
        productName: item.productName ?? item.ProductName ?? '',
        skuName: item.skuName ?? item.SkuName ?? '',
        imageUrl: item.imageUrl ?? item.ImageUrl ?? '',
        quantity: number(item.quantity ?? item.Quantity),
        shippedQuantity: number(item.shippedQuantity ?? item.ShippedQuantity),
        isGift: (item.isGift ?? item.IsGift) === true,
      })),
    })),
  }
}

/**
 * 将 camelCase 领域对象转换为 PascalCase Items 数组
 * @param {Array<{skuId: number, quantity: number}>} items
 * @returns {Array<{SkuId: number, Quantity: number}>}
 */
function toPascalCaseItems(items = []) {
  return items
    .filter(item => item && (item.skuId || item.SkuId))
    .map(item => {
      const skuId = Number(item.skuId ?? item.SkuId)
      const rawQty = Number(item.quantity ?? item.Quantity) || 1
      return { SkuId: skuId, Quantity: Math.max(1, rawQty) }
    })
}

/**
 * 预览订单参数转换
 * @param {Object} params - camelCase 参数
 * @returns {Object} PascalCase 参数
 */
function toPreviewOrderPayload(params = {}) {
  return {
    Items: toPascalCaseItems(params.items),
    AddressId: params.addressId ?? params.AddressId ?? null,
    DeliveryType: params.deliveryType ?? params.DeliveryType ?? null,
  }
}

/**
 * 创建订单参数转换
 * @param {Object} params - camelCase 参数
 * @returns {Object} PascalCase 参数
 */
function toCreateOrderPayload(params = {}) {
  return {
    ClientRequestId: params.clientRequestId ?? params.ClientRequestId,
    Items: toPascalCaseItems(params.items),
    AddressId: params.addressId ?? params.AddressId ?? null,
    PaymentMode: params.paymentMode ?? params.PaymentMode ?? null,
    DeliveryType: params.deliveryType ?? params.DeliveryType ?? null,
    CustomerRemark: params.customerRemark ?? params.CustomerRemark ?? null,
    OmitUnavailableGifts: params.omitUnavailableGifts ?? params.OmitUnavailableGifts ?? false,
  }
}

/**
 * 取消订单参数转换
 * @param {Object} params - camelCase 参数
 * @returns {Object} PascalCase 参数
 */
function toCancelOrderPayload(params = {}) {
  return {
    OrderId: params.orderId ?? params.OrderId,
    ClientRequestId: params.clientRequestId ?? params.ClientRequestId,
    ReasonCode: params.reasonCode ?? params.ReasonCode ?? null,
    Reason: params.reason ?? params.Reason ?? null,
  }
}

/**
 * 确认收货参数转换
 * @param {Object} params - camelCase 参数
 * @returns {Object} PascalCase 参数
 */
function toConfirmReceiptPayload(params = {}) {
  return {
    OrderId: params.orderId ?? params.OrderId,
    ClientRequestId: params.clientRequestId ?? params.ClientRequestId,
  }
}

// ==================== API 方法 ====================

/**
 * 预览订单（服务端重算，不落正式订单）
 * @param {Object} params - camelCase 领域参数
 * @param {Array<{skuId:number, quantity:number}>} params.items - SKU 明细
 * @param {number} [params.addressId] - 收货地址ID
 * @param {number} [params.deliveryType] - 配送方式：1物流 2自提
 * @returns {Promise<Object>} 预览结果含商品明细、金额、库存校验
 */
export function previewOrder(params = {}) {
  return dispatch('MallOrder', 'Mini.OrderController', 'PreviewOrder', toPreviewOrderPayload(params))
    .then(result => {
      if (!result) return result
      return {
        ...result,
        items: Array.isArray(result.items) ? result.items.map(normalizeOrder) :
                Array.isArray(result.Items) ? result.Items.map(normalizeOrder) : [],
      }
    })
}

/**
 * 创建订单（含幂等键、服务端重算、快照保存）
 * @param {Object} params - camelCase 领域参数
 * @param {string} params.clientRequestId - 客户端请求ID（幂等键，必须由客户端生成）
 * @param {Array<{skuId:number, quantity:number}>} params.items - SKU 明细
 * @param {number} [params.addressId] - 收货地址ID
 * @param {number} [params.paymentMode] - 结算模式：1现款 2授信
 * @param {number} [params.deliveryType] - 配送方式：1物流 2自提
 * @param {string} [params.customerRemark] - 客户备注
 * @param {boolean} [params.omitUnavailableGifts=false] - 赠品库存不足时是否确认放弃赠品
 * @returns {Promise<{orderId:number, orderNo:string, payableAmount:number, orderStatus:number, idempotent:boolean}>}
 */
export function createOrder(params = {}) {
  return dispatch('MallOrder', 'Mini.OrderController', 'CreateOrder', toCreateOrderPayload(params)).then(result => { invalidateDashboard('orders'); return result })
    .then(result => (result ? normalizeOrder(result) : result))
}

// ==================== 订单列表与详情 ====================

/**
 * 获取订单列表（分页，支持状态筛选）
 * @param {Object} params - camelCase 领域参数
 * @param {number} [params.orderStatus] - 订单状态筛选
 * @param {number} [params.erpReviewStatus] - ERP 审核状态筛选（与订单主状态独立）
 * @param {boolean} [params.excludePendingErpReview=false] - 是否排除 ERP 待审核订单
 * @param {string} [params.keyword] - 关键字搜索（订单号）
 * @param {number} [params.pageNum=1] - 页码
 * @param {number} [params.pageSize=10] - 每页条数
 * @param {string} [params.startTime] - 开始时间
 * @param {string} [params.endTime] - 结束时间
 * @returns {Promise<{items:Array, totalCount:number, pageNum:number, pageSize:number, totalPages:number}>}
 */
export function getOrderList(params = {}) {
  const source = params || {}
  return dispatch('MallOrder', 'Mini.OrderController', 'GetOrderList', {
    ...customerLanguageParams(),
    OrderStatus: source.orderStatus ?? source.OrderStatus ?? null,
    ...(source.ownOnly === true ? { OwnOnly: true } : {}),
    ErpReviewStatus: source.erpReviewStatus ?? source.ErpReviewStatus ?? null,
    ExcludePendingErpReview: source.excludePendingErpReview ?? source.ExcludePendingErpReview ?? false,
    Keyword: source.keyword ?? source.Keyword ?? null,
    PageNum: source.pageNum ?? source.PageNum ?? source.pageIndex ?? source.PageIndex ?? source.page ?? 1,
    PageSize: source.pageSize ?? source.PageSize ?? 20,
    StartTime: source.startTime ?? source.StartTime ?? null,
    EndTime: source.endTime ?? source.EndTime ?? null,
  }).then(result => {
    if (!result) return { items: [], totalCount: 0, pageNum: 1, pageSize: 20, totalPages: 0 }
    const items = Array.isArray(result.items) ? result.items :
                  Array.isArray(result.Items) ? result.Items : []
    return {
      ...result,
      items: items.map(normalizeOrder),
      totalCount: number(result.totalCount ?? result.TotalCount, items.length),
      pageNum: number(result.pageNum ?? result.PageNum ?? 1, 1),
      pageSize: number(result.pageSize ?? result.PageSize, 20),
      totalPages: number(result.totalPages ?? result.TotalPages, 0),
    }
  })
}

/**
 * 获取订单详情（含归属校验）
 * @param {number} orderId - 订单ID
 * @returns {Promise<Object>} 客户可见订单详情，包含商品、发货摘要和可执行操作
 */
export function getOrderDetail(orderId) {
  const id = Number(orderId)
  return dispatch('MallOrder', 'Mini.OrderController', 'GetOrderDetail', { OrderId: id, ...customerLanguageParams() })
    .then(result => (result ? normalizeOrder(result) : result))
}

/**
 * 获取各状态订单数量统计
 * @returns {Promise<Object>} 各状态订单数量
 */
export function getOrderCounts() {
  return dispatch('MallOrder', 'Mini.OrderController', 'GetOrderCounts', {})
    .then(result => {
      if (!result) return {}
      return {
        ...result,
        allCount: number(result.allCount ?? result.AllCount),
        pendingReviewCount: number(result.pendingReviewCount ?? result.PendingReviewCount),
        pendingPaymentCount: number(result.pendingPaymentCount ?? result.PendingPaymentCount),
        processingCount: number(result.processingCount ?? result.ProcessingCount),
        shippedCount: number(result.shippedCount ?? result.ShippedCount),
        completedCount: number(result.completedCount ?? result.CompletedCount),
        cancelledCount: number(result.cancelledCount ?? result.CancelledCount),
      }
    })
}

// ==================== 订单操作 ====================

/**
 * 取消订单（待审核/待付款状态可取消）
 * @param {Object} params - camelCase 领域参数
 * @param {number} params.orderId - 订单ID
 * @param {string} params.clientRequestId - 客户端请求ID（幂等键）
 * @param {string} [params.reasonCode] - 取消原因代码
 * @param {string} [params.reason] - 取消原因
 * @returns {Promise<boolean>}
 */
export function cancelOrder(params = {}) {
  return dispatch('MallOrder', 'Mini.OrderController', 'CancelOrder', toCancelOrderPayload(params)).then(result => { invalidateDashboard('orders'); return result })
}

/**
 * 确认收货
 * @param {Object} params - camelCase 领域参数
 * @param {number} params.orderId - 订单ID
 * @param {string} [params.clientRequestId] - 客户端请求ID（幂等键）
 * @returns {Promise<boolean>}
 */
export function confirmReceipt(params = {}) {
  return dispatch('MallOrder', 'Mini.OrderController', 'ConfirmReceipt', toConfirmReceiptPayload(params)).then(result => { invalidateDashboard('orders'); return result })
}

// ==================== 物流查询 ====================

/**
 * 获取订单物流信息
 * @param {number} orderId - 订单ID
 * @returns {Promise<Array<Object>>} 发货信息列表
 */
export function getOrderLogistics(orderId) {
  const id = Number(orderId)
  return dispatch('MallOrder', 'Mini.OrderController', 'GetLogistics', { OrderId: id }).then(customerShipments)
}

// ==================== 配送履约拆单 ====================

/** 获取付款后的配送拆单上下文；已拆单时同一接口返回只读配送单。 */
export function getFulfillmentSplitContext(orderId) {
  return dispatch('MallOrder', 'Mini.OrderFulfillmentSplitController', 'GetContext', {
    OrderId: Number(orderId),
  })
}

/** 配送拆单页使用的地址列表，放在订单分包内以避免跨分包静态依赖。 */
export function getFulfillmentAddressList() {
  return dispatch('MallOrder', 'Mini.AddressController', 'GetAddressList', {}).then(data => {
    // 地址接口可能直接返回数组，也可能返回分页对象；两种结构都必须保留。
    const items = Array.isArray(data)
      ? data
      : (data?.items ?? data?.Items ?? data?.data ?? data?.Data ?? [])

    return (Array.isArray(items) ? items : []).map(source => {
      const province = String(source?.province ?? source?.Province ?? '')
      const city = String(source?.city ?? source?.City ?? '')
      const district = String(source?.district ?? source?.District ?? '')
      const detail = String(source?.addressDetail ?? source?.AddressDetail ?? '')
      return {
        id: Number(source?.addressId ?? source?.AddressId ?? source?.id ?? source?.Id ?? 0),
        name: String(source?.contactName ?? source?.ContactName ?? ''),
        phone: String(source?.contactPhone ?? source?.ContactPhone ?? ''),
        fullAddress: String(source?.fullAddress ?? source?.FullAddress ?? '') || `${province}${city}${district}${detail}`,
        isDefault: Boolean(source?.isDefault ?? source?.IsDefault ?? false),
      }
    }).filter(item => item.id > 0)
  })
}
/**
 * 按收货地址分配订单明细数量并创建履约单。财务订单保持一张，不拆金额与支付记录。
 */
export function createFulfillmentSplits({ orderId, clientRequestId, groups } = {}) {
  return dispatch('MallOrder', 'Mini.OrderFulfillmentSplitController', 'Create', {
    OrderId: Number(orderId),
    ClientRequestId: clientRequestId,
    Groups: (groups || []).map(group => ({
      Name: group.name || null,
      AddressId: Number(group.addressId),
      CustomerRemark: group.customerRemark || null,
      Items: (group.items || []).map(item => ({
        OrderItemId: Number(item.orderItemId),
        Quantity: Number(item.quantity),
      })),
    })),
  })
}

/**
 * 生成幂等键（客户端请求ID）
 * 格式：mini-{timestamp}-{random}
 * @returns {string}
 */
export function generateClientRequestId() {
  const timestamp = Date.now()
  const random = Math.floor(Math.random() * 1000000).toString().padStart(6, '0')
  return `mini-${timestamp}-${random}`
}
