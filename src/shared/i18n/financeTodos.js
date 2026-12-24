import { registerNamespace } from './index.js'
registerNamespace('financeTodos', {
  owner: 'finance-todos',
  zhCN: { unpaid: '待支付 {count}', outstandingDebt: '有未清货款', totalPending: '{count} 项待办' },
  enUS: { unpaid: '{count} unpaid', outstandingDebt: 'Outstanding balance', totalPending: '{count} pending items' },
})
