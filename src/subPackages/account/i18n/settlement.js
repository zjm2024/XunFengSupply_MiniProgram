import { registerNamespace } from '@/shared/i18n/index.js'

registerNamespace('settle', {
  owner: 'account-settlement',
  zhCN: {
    title: '结转对账', currentDebt: '当前实欠', amount: 'ERP 结转金额', cutoffDebt: '截止实欠',
    difference: '截止实欠减 ERP', debtChange: '结转后实欠变动', ref: '结转单号', time: '结转时间', history: '结转记录',
    retry: '重试', loading: '加载中', empty: '尚未收到结转单', hold: '结转或截止实欠待核对',
    latest: '当前', past: '历史', checking: '未生效', fail: '加载失败', denied: '当前账号无权查看结转单'
  },
  enUS: {
    title: 'Reconciliation', currentDebt: 'Current debt', amount: 'ERP balance', cutoffDebt: 'Debt at cutoff',
    difference: 'Cutoff debt less ERP', debtChange: 'Change since cutoff', ref: 'Reference', time: 'Settlement time', history: 'Statement history',
    retry: 'Retry', loading: 'Loading', empty: 'No statement yet', hold: 'Pending reconciliation',
    latest: 'Current', past: 'Previous', checking: 'Inactive', fail: 'Unable to load', denied: 'Access denied'
  }
})
