import { registerNamespace } from './index.js'
registerNamespace('expressFee', {
  owner: 'express-fee',
  zhCN: { relatedOrderNo: '关联订单号', carrier: '快递', orderNo: '订单号', orderCount: '{count} 个订单', more: '更多', amount: '实际运费', createdAt: '登记时间', paidAt: '支付时间', loadFailed: '快递费用加载失败，请重试', statusUnavailable: '状态待核对', title: '快递费用', tracking: '运单号', pay: '支付运费', empty: '暂无快递费用', emptyUnpaid: '暂无待支付费用', emptyPaid: '暂无已支付费用', unpaid: '待支付', paid: '已支付', all: '全部', hint: '查看和支付快递运费', retry: '重试', changed: '费用已变更，请重新确认' },
  enUS: { relatedOrderNo: 'Related order', carrier: 'Carrier', orderNo: 'Order', orderCount: '{count} orders', more: 'More', amount: 'Delivery fee', createdAt: 'Created', paidAt: 'Paid at', loadFailed: 'Unable to load delivery fees. Please retry.', statusUnavailable: 'Status unavailable', title: 'Delivery fees', tracking: 'Tracking number', pay: 'Pay fee', empty: 'No delivery fees', emptyUnpaid: 'No unpaid delivery fees', emptyPaid: 'No paid delivery fees', unpaid: 'Unpaid', paid: 'Paid', all: 'All', hint: 'View and pay delivery fees', retry: 'Retry', changed: 'The fee has changed. Please confirm again.' },
})
