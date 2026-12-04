import { dispatch } from '@/shared/api/dispatchClient.js'

/** 查询已授权采购包裹；页面参数在此适配协议，响应统一为camelCase。 */
export function getLogisticsPackages(orderId) {
  return dispatch('ThirdParty', 'Mini.LogisticsController', 'GetPackages', {
    OrderId: Number(orderId),
  }).then(data => (Array.isArray(data) ? data.map(normalizePackage) : []))
}

/** 查询选定包裹；身份、承运商、运单和电话始终由服务端核实。 */
export function queryLogistics({ orderId, shipmentId, packageId }) {
  return dispatch('ThirdParty', 'Mini.LogisticsController', 'Query', {
    OrderId: Number(orderId),
    ShipmentId: Number(shipmentId),
    PackageId: Number(packageId || 0),
  }).then(normalizeTracking)
}

function normalizePackage(row) {
  return {
    shipmentId: row.shipmentId ?? row.ShipmentId,
    packageId: row.packageId ?? row.PackageId ?? 0,
    carrierName: row.carrierName ?? row.CarrierName ?? '',
    trackingNo: row.trackingNo ?? row.TrackingNo ?? '',
  }
}

function normalizeTracking(value) {
  if (!value) return value
  const nodes = value.nodes ?? value.Nodes
  return {
    state: value.state ?? value.State,
    message: value.message ?? value.Message ?? '',
    errorCode: value.errorCode ?? value.ErrorCode,
    queriedAt: value.queriedAt ?? value.QueriedAt,
    nodes: Array.isArray(nodes) ? nodes.map(row => ({
      time: row.time ?? row.Time ?? '',
      description: row.description ?? row.Description ?? '',
      location: row.location ?? row.Location ?? '',
      code: row.code ?? row.Code ?? '',
    })) : [],
  }
}
