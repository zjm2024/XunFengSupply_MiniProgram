<template>
  <view class="account-tab tab-page">
    <AppInitializing
      v-if="showInitialLoading"
      class="account-initializing"
      :title="accountCopy.loading.title"
      :description="accountCopy.loading.description"
      :fill="true"
      :compact="true"
    />

    <template v-else>
    <view class="profile-hero">

      <view class="profile-main" hover-class="item--pressed" @tap="openProfile">
        <view class="avatar-wrap">
          <AppImage class="avatar-image" width="100%" height="100%" :src="userStore.avatarUrl || '/static/images/logo.png'" mode="aspectFill" />
        </view>
        <view class="profile-copy">
          <view class="name-row">
            <text class="profile-name">{{ displayName }}</text>
            <AppIcon name="profile-chevron-right" :size="20" color="#000000" />
          </view>
          <view class="identity-row">
            <text class="level-tag">{{ dealerLevel }}</text>
            <text class="account-role">{{ userStore.isMainAccount ? accountCopy.roles.main : accountCopy.roles.sub }}</text>
          </view>
        </view>
      </view>

      <view v-if="!userStore.isAccountNormal || finance.credit?.isFrozen" class="account-notice">
        <AppIcon name="alert-circle" :size="16" color="#000000" />
        <text>{{ accountNoticeText }}</text>
      </view>

      <view class="profile-metrics">
        <view v-for="item in metricEntries" :key="item.key" class="profile-metric" @tap="item.action && item.action()">
          <AmountText v-if="item.key === 'credit' || item.key === 'balance'" class="metric-value" :text="item.value" /><text v-else class="metric-value">{{ item.value }}<text v-if="item.unit" class="metric-unit">{{ item.unit }}</text></text>
          <text class="metric-label">{{ item.label }}</text>
        </view>
      </view>
    </view>

    <view class="core-grid">
      <view v-if="userStore.hasPermission('ORDER_VIEW')" class="order-card">
        <view class="card-heading" hover-class="item--pressed" @tap="goToOrders()">
          <view>
            <text class="card-title">{{ accountCopy.sections.orders }}</text>
          </view>
          <view class="heading-link"><text>{{ accountCopy.actions.allOrders }}</text><AppIcon name="profile-chevron-right" :size="20" color="#000000" /></view>
        </view>
        <view class="order-status-grid">
          <view
            v-for="item in orderShortcuts"
            :key="item.key"
            class="order-status"
            :class="{ 'has-count': item.count > 0 }"
            hover-class="item--pressed"
            @tap="item.action"
          >
            <view class="status-icon-wrap">
              <AppIcon :name="item.icon" :size="24" color="#000000" />
              <text v-if="item.key !== 'completed' && item.count > 0" class="status-badge">{{ formatCount(item.count) }}</text>
            </view>
            <text>{{ item.label }}</text>
          </view>
        </view>
      </view>

      <view class="function-card">
        <view class="card-heading">
          <text class="card-title">{{ accountCopy.sections.functions }}</text>
        </view>
        <view class="function-grid">
          <button v-for="item in functionEntries" :key="item.key" :aria-label="item.key === 'fund-center' && hasFinanceTodo ? item.label + '，' + t('financeTodos.totalPending', { count: financeTodoCount }) : item.label" class="function-item" hover-class="item--pressed" @tap="item.action">
            <view class="function-icon"><AppIcon :name="item.icon" :size="24" color="#000000" /><text v-if="item.key === 'fund-center' && hasFinanceTodo" class="status-badge" aria-hidden="true">{{ formatCount(financeTodoCount) }}</text></view>
            <text>{{ item.label }}</text>
          </button>
        </view>
      </view>
    </view>
    </template>
  </view>
</template>

<script setup>
import '@/shared/i18n/financeTodos.js'
import { useFinanceTodos } from '@/shared/composables/useFinanceTodos.js'
import { t } from '@/shared/i18n/index.js'
import AmountText from '@/shared/ui/AmountText/AmountText.vue'
import { computed, reactive, ref, watch, onBeforeUnmount } from 'vue'
import { onShow, onHide } from '@dcloudio/uni-app'
import { getLocale } from '@/shared/i18n/index.js'
import { dashboardRevisions } from '@/shared/model/dashboardFreshness.js'
import { ORDER_STATUS } from '@/app/config/constant.js'
import { navigator } from '@/app/navigation/navigator.js'
import { routes } from '@/app/config/routes.js'
import { useUserStore } from '@/shared/session/userStore.js'
import { getDealerFinanceContext } from '@/shared/api/dealerFinance.js'
import { formatFinanceAmount } from '@/shared/utils/financeAmount.js'
import { getBootstrapContext, getProfile } from '@/shared/api/auth.js'
import { getDealerInventoryOverview } from '@/shared/api/inventory.js'
import { getOrderCounts } from '@/shared/api/order.js'
import AppIcon from '@/shared/ui/AppIcon/AppIcon.vue'
import AppInitializing from '@/shared/ui/AppInitializing/AppInitializing.vue'
import AppImage from '@/shared/ui/AppImage/AppImage.vue'

const props = defineProps({ active: { type: Boolean, default: false } })
const userStore = useUserStore()
const { feeCount, billCount, refresh: refreshTodos, invalidate: invalidateTodos } = useFinanceTodos(() => props.active)
const financeTodoCount = computed(() => (feeCount.value ?? 0) + (billCount.value ?? 0))
const hasFinanceTodo = computed(() => financeTodoCount.value > 0)
const finance = ref(userStore.financeContext)
const inventoryOverview = ref(null)
const dealerCode = ref(String(userStore.dealerInfo?.dealerCode || '').trim())
const orderCounts = reactive({ allCount: 0, pendingReviewCount: 0, pendingPaymentCount: 0, processingCount: 0, completedCount: 0 })
const dashboardLoading = ref(false)
const dashboardInitialized = ref(false)

const accountCopy = computed(() => ({
  loading: {
    title: t('main.accountPanel.loadingTitle'),
    description: t('main.accountPanel.loadingDescription'),
  },
  fallback: {
    displayName: t('main.accountPanel.dealer'),
    dealerLevel: t('main.accountPanel.dealerLevel'),
    accountIdentity: t('main.accountPanel.pendingCode'),
  },
  roles: { main: t('main.accountPanel.main'), sub: t('main.accountPanel.sub') },
  notice: {
    abnormal: t('main.accountPanel.abnormal'),
    frozen: t('main.accountPanel.frozen'),
  },
  metrics: {
    credit: t('main.accountPanel.credit'),
    balance: t('main.accountPanel.balance'),
    inventory: t('main.accountPanel.inventory'),
    score: t('main.accountPanel.score'),
    inventoryUnit: t('main.accountPanel.items'),
    scoreUnit: t('main.accountPanel.points'),
  },
  sections: { orders: t('main.accountPanel.orders'), functions: t('main.accountPanel.functions') },
  actions: { allOrders: t('main.accountPanel.allOrders') },
  services: {
    afterSales: t('main.accountPanel.afterSales'),
    afterSalesDescription: t('main.accountPanel.afterSalesDescription'),
    help: t('main.accountPanel.help'),
    helpDescription: t('main.accountPanel.helpDescription'),
    invoice: t('main.accountPanel.invoice'),
    invoiceDescription: t('main.accountPanel.invoiceDescription'),
  },
}))

const displayName = computed(() => userStore.displayName || userStore.realName || userStore.username || accountCopy.value.fallback.displayName)
const dealerLevel = computed(() => userStore.creditLevel || accountCopy.value.fallback.dealerLevel)
const accountNoticeText = computed(() => (
  !userStore.isAccountNormal ? accountCopy.value.notice.abnormal : accountCopy.value.notice.frozen
))
const showInitialLoading = computed(() => props.active && dashboardLoading.value && !dashboardInitialized.value)
const metricEntries = computed(() => [
  { key: 'credit', value: formatFinanceAmount(finance.value?.credit?.availableAmount), label: accountCopy.value.metrics.credit, action: goToCreditFlow, permission: 'BALANCE_VIEW' },
  { key: 'balance', value: finance.value?.canViewBalance ? formatFinanceAmount(finance.value.subjectAvailableBalance) : '••••••', label: accountCopy.value.metrics.balance, action: goToFundCenter, permission: 'BALANCE_VIEW' },
  { key: 'inventory', value: formatQuantity(inventoryOverview.value?.availableQuantity), unit: accountCopy.value.metrics.inventoryUnit, label: accountCopy.value.metrics.inventory, action: goToInventory, permission: 'INVENTORY_VIEW' },
  { key: 'score', value: String(userStore.creditScore), unit: accountCopy.value.metrics.scoreUnit, label: accountCopy.value.metrics.score },
].filter(item => !item.permission || userStore.hasPermission(item.permission)))
const serviceEntries = computed(() => [
  ...(['PUBLIC_STOCK_SHARE', 'RETAIL_SHARE_CREATE', 'RETAIL_SHARE_VIEW', 'RETAIL_SHARE_REVOKE'].some(code => userStore.hasPermission(code)) ? [{ key: 'share', label: t('main.accountPanel.share'), description: t('main.accountPanel.shareDescription'), icon: 'profile-sharing', action: goToShare }] : []),
  { key: 'help', label: accountCopy.value.services.help, description: accountCopy.value.services.helpDescription, icon: 'profile-help', action: goToHelp },
])

let dashboardFlight = null, dashboardGeneration = 0, pageVisible = true, flightGeneration = 0, rerun = false, readingDashboard = false
const loaded = { profile: 0, inventory: 0, orders: 0 }
const applied = { profile: -1, inventory: -1, orders: -1 }
const accountScope = () => JSON.stringify([userStore.isLoggedIn, userStore.userId, userStore.dealerId,
  userStore.permissions, userStore.isMainAccount, userStore.accountStatus, userStore.dealerStatus, getLocale()])

function resetDashboard() {
  dashboardGeneration++
  Object.keys(loaded).forEach(key => { loaded[key] = 0 })
  finance.value = null; inventoryOverview.value = null; dealerCode.value = ''
  Object.keys(orderCounts).forEach(key => { orderCounts[key] = 0 })
  dashboardInitialized.value = false
}
watch(accountScope, () => {
  resetDashboard()
  if (!props.active || !pageVisible || !userStore.token) return
  if (dashboardFlight) {
    // Bootstrap本身尚未开始业务读取时可继续使用更新后的范围。
    if (readingDashboard) rerun = true
  } else {
    // 登录上下文可能同步更新多个字段，下一微任务只读取最终范围。
    Promise.resolve().then(() => ensureDashboard())
  }
}, { flush: 'sync' })
watch(() => props.active, active => {
  if (active) ensureDashboard()
  else { dashboardGeneration++; invalidateTodos() }
}, { immediate: true })
onHide(() => { pageVisible = false; dashboardGeneration++; invalidateTodos() })
onShow(() => { pageVisible = true; if (props.active) ensureDashboard() })
onBeforeUnmount(() => { pageVisible = false; dashboardGeneration++ })
defineExpose({ loadDashboard: ensureDashboard, ensureDashboard })

/** 常驻Tab复用成功分项；资金与子账号权限仍按原显示批次读取。 */
function ensureDashboard({ force = false } = {}) {
  if (!props.active || !pageVisible || !userStore.token) return Promise.resolve()
  if (dashboardFlight) { if (flightGeneration !== dashboardGeneration) rerun = true; return dashboardFlight }
  dashboardLoading.value = true
  flightGeneration = dashboardGeneration
  const task = loadDashboard(force).finally(() => {
    if (dashboardFlight === task) { dashboardFlight = null; dashboardLoading.value = false; readingDashboard = false }
    if (rerun) { rerun = false; return ensureDashboard({ force }) }
  })
  dashboardFlight = task
  return task
}

async function loadDashboard(force) {
  const token = userStore.token, userId = String(userStore.userId)
  if (!userStore.isMainAccount) {
    const context = await getBootstrapContext().catch(() => null)
    if (token !== userStore.token || userId !== String(userStore.userId) || !props.active || !pageVisible) return
    if (context?.isMaster === false && String(context.customerId) === userId && Array.isArray(context.permissions)) {
      userStore.setLoginData({ token, userInfo: context })
    }
  }
  readingDashboard = true
  const epoch = dashboardGeneration, scope = accountScope()
  const current = () => epoch === dashboardGeneration && scope === accountScope()
    && token === userStore.token && props.active && pageVisible
  const tasks = [{ key: 'finance', request: getDealerFinanceContext() }]
  const add = (key, ttl, allowed, read) => {
    if (allowed && (force || !loaded[key] || Date.now()-loaded[key] >= ttl || applied[key] !== dashboardRevisions[key])) {
      tasks.push({ key, version: dashboardRevisions[key], request: read() })
    }
  }
  add('profile', 300000, true, getProfile)
  add('inventory', 15000, userStore.hasPermission('INVENTORY_VIEW'), getDealerInventoryOverview)
  add('orders', 15000, userStore.hasPermission('ORDER_VIEW'), getOrderCounts)
  const results = await Promise.allSettled(tasks.map(item => item.request))
  if (!current()) return
  results.forEach((result, index) => {
    const { key, version } = tasks[index]
    if (result.status !== 'fulfilled') return
    if (key !== 'finance' && version !== dashboardRevisions[key]) { rerun = true; return }
    if (key === 'profile') {
      dealerCode.value = String(result.value?.dealerCode || '').trim()
      userStore.setDealerInfo({ dealerCode: dealerCode.value,
        storeName: result.value?.companyName || userStore.dealerInfo?.storeName,
        contactName: result.value?.contactName || result.value?.realName || userStore.dealerInfo?.contactName })
    } else if (key === 'finance') { finance.value = result.value; userStore.updateFinanceContext(result.value) }
    else if (key === 'inventory') inventoryOverview.value = result.value
    else if (key === 'orders') Object.assign(orderCounts, result.value)
    if (key !== 'finance') { loaded[key] = Date.now(); applied[key] = version }
  })
  dashboardInitialized.value = true
  if (current()) await refreshTodos()
}

function formatQuantity(value) {
  const number = Number(value)
  return (Number.isFinite(number) ? number : 0).toLocaleString('zh-CN')
}
function formatCount(value) { return Number(value) > 99 ? '99+' : String(value) }

function openProfile() { return navigator.navigateTo(routes.account.profile()) }
function goToOrders(status) { return navigator.navigateTo(routes.order.list(typeof status === 'number' ? { status } : {})) }
/** 打开经销商分享中心，页面与服务端会再次校验权限。 */
function goToShare() { return navigator.navigateTo(routes.share.home()) }
function goToInventory() { return navigator.navigateTo(routes.account.inventoryOverview()) }
function goToAfterSales() { return navigator.navigateTo(routes.order.afterSaleList()) }
function goToFundCenter() { return navigator.navigateTo(routes.account.fundCenter()) }
function goToCreditFlow() { return navigator.navigateTo(routes.account.creditFlow()) }
function goToAddress() { return navigator.navigateTo(routes.account.address()) }
function goToSubAccount() { return navigator.navigateTo(routes.account.subAccount()) }
function goToMessages() { return navigator.navigateTo(routes.content.messages()) }
function goToHelp() { return navigator.navigateTo(routes.content.help()) }

const orderShortcuts = computed(() => [
  { key: 'pending-payment', label: t('main.accountPanel.orderFilters.pendingPayment'), count: orderCounts.pendingPaymentCount, icon: 'profile-order-payment', action: () => goToOrders(ORDER_STATUS.PENDING_PAYMENT) },
  { key: 'processing', label: t('main.accountPanel.orderFilters.processing'), count: orderCounts.processingCount, icon: 'profile-order-fulfilling', action: () => goToOrders(ORDER_STATUS.PROCESSING) },
  { key: 'completed', label: t('main.accountPanel.orderFilters.completed'), count: orderCounts.completedCount, icon: 'profile-order-completed', action: () => goToOrders(ORDER_STATUS.COMPLETED) },
  { key: 'after-sales', label: t('main.accountPanel.afterSales'), icon: 'profile-after-sales', action: goToAfterSales },
])

const functionEntries = computed(() => [
  ...(userStore.hasPermission('BALANCE_VIEW') ? [{ key: 'fund-center', label: t('main.accountPanel.fundCenter'), icon: 'profile-finance-center', action: goToFundCenter }] : []),
  ...(userStore.hasPermission('INVENTORY_VIEW') ? [{ key: 'inventory', label: t('main.accountPanel.inventoryManagement'), icon: 'profile-inventory', tone: 'primary', action: goToInventory }] : []),
  { key: 'address', label: t('main.accountPanel.address'), icon: 'profile-address', action: goToAddress },
  ...(userStore.isMainAccount ? [{ key: 'sub-account', label: t('main.accountPanel.sub'), icon: 'profile-sub-account', action: goToSubAccount }] : []),
  ...serviceEntries.value,
])

</script>

<style lang="scss" scoped>
.tab-page { width: 100%; max-width: 1040px; min-height: 100%; margin: 0 auto; padding: 0 var(--page-padding-x, 16px) var(--spacing-lg, 24px); box-sizing: border-box; background: transparent; }
.account-initializing { min-height: calc(100vh - 138px - env(safe-area-inset-bottom)); }
.profile-hero { position: relative; overflow: hidden; padding: var(--module-padding, 16px); border-radius: var(--radius-card, 16px); background: var(--surface-card, #FFF); box-shadow: var(--shadow-sm); }
.profile-main { position: relative; z-index: 1; display: grid; grid-template-columns: 64px minmax(0,1fr); align-items: center; gap: 13px; min-height: 76px; }
.avatar-wrap { display: grid; width: 64px; height: 64px; place-items: center; overflow: hidden; border: 4px solid rgba(255,255,255,.84); border-radius: 50%; color: #FFF; box-shadow: 0 9px 22px rgba(79,102,128,.14); box-sizing: border-box; }.avatar-image { width: 100%; height: 100%; }.avatar-text { font-size: var(--type-heading-size, 24px); font-weight: var(--font-weight-bold, 700); }
.profile-copy { min-width: 0; }.name-row { display: flex; min-width: 0; align-items: center; gap: 5px; }.profile-name { overflow: hidden; color: #202831; font-size: var(--type-page-title-size, 20px); font-weight: var(--font-weight-bold, 700); text-overflow: ellipsis; white-space: nowrap; }
.identity-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 7px; }.level-tag, .account-role { max-width: 100%; padding: 4px 7px; border-radius: var(--radius-small, 8px); overflow-wrap: anywhere; font-size: var(--type-micro-size, 11px); line-height: var(--type-micro-line-height, 16px); font-weight: var(--font-weight-semibold, 600); }.level-tag { color: #7C5824; background: #F5E2B9; }.account-role { color: #536A81; background: rgba(255,255,255,.62); }
.account-identity { display: block; margin-top: 6px; overflow: hidden; color: var(--type-secondary-color, #62666F); font-size: var(--type-micro-size, 11px); line-height: var(--type-micro-line-height, 16px); text-overflow: ellipsis; white-space: nowrap; }
.account-notice { position: relative; z-index: 1; display: flex; align-items: flex-start; gap: 7px; margin-top: 12px; padding: 9px 10px; border: 1px solid rgba(201,91,82,.16); border-radius: var(--radius-control, 10px); color: #873B35; background: rgba(255,255,255,.62); font-size: var(--type-caption-size, 12px); line-height: var(--type-caption-line-height, 18px); }
/* 手机端使用两列资产概览，让完整名称及放大后的文字自然换行。 */
.profile-metrics { position: relative; z-index: 1; display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); row-gap: 12px; margin-top: 19px; }
.profile-metric { position: relative; min-width: 0; padding: 6px 10px; text-align: center; }.profile-metric:nth-child(odd)::after { content: ''; position: absolute; top: 9px; bottom: 9px; right: 0; width: 1px; background: rgba(87,108,130,.13); }
.metric-value, .metric-label { display: block; min-width: 0; white-space: normal; overflow-wrap: anywhere; }.metric-value { color: var(--type-title-color, #1B1C20); font-size: var(--type-label-size, 15px); font-weight: var(--font-weight-bold, 700); font-variant-numeric: tabular-nums; }.metric-unit { display: inline-block; margin-left: 4px; font-size: var(--type-micro-size, 11px); font-weight: var(--font-weight-semibold, 600); }.metric-label { margin-top: 5px; color: var(--type-secondary-color, #62666F); font-size: var(--type-caption-size, 12px); line-height: var(--type-caption-line-height, 18px); }
.core-grid { display: flex; flex-direction: column; margin-top: 14px; }
/* 固定纵向卡片用相邻外边距，旧内核不支持 gap 时仍保留分区。 */
.core-grid > view + view { margin-top: 12px; }.order-card, .function-card, .account-service-card { border-radius: var(--radius-feature, 18px); background: var(--glass-card-background, rgba(255,255,255,.74)); box-shadow: var(--glass-card-shadow, 0 10px 28px rgba(55,65,80,.07)); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); }
.order-card { padding: var(--module-padding, 16px); }.card-heading { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 8px 12px; }.card-heading.static { pointer-events: none; }.card-title, .card-subtitle { display: block; }.card-title { color: var(--type-title-color, #1B1C20); font-size: var(--type-card-title-size, 16px); line-height: var(--type-card-title-line-height, 24px); font-weight: var(--font-weight-bold, 700); }.card-subtitle { margin-top: 4px; color: var(--type-muted-color, #969AA3); font-size: var(--type-micro-size, 11px); }.heading-link { display: flex; align-items: center; gap: 2px; color: var(--type-secondary-color, #62666F); font-size: var(--type-caption-size, 12px); line-height: var(--type-caption-line-height, 18px); }
.order-card .card-title, .function-card .card-title, .order-card .heading-link { color: #111216; }
.card-title { position: relative; padding-left: 10px; }.card-title::before { content: ''; position: absolute; top: 3px; bottom: 3px; left: 0; width: 3px; border-radius: 2px; background: #D7192D; }
.heading-link { min-height: 30px; padding: 0 2px 0 8px; }
.order-status-grid { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); margin-top: 17px; padding: 15px 0 3px; border-top: 1px solid #EFF1F3; }.order-status { position: relative; display: flex; min-width: 0; min-height: 62px; align-items: center; justify-content: center; flex-direction: column; gap: 8px; color: #111216; font-size: var(--type-caption-size, 12px); line-height: var(--type-caption-line-height, 18px); }.order-status:not(:last-child)::after { content: ''; position: absolute; top: 10px; right: 0; width: 1px; height: 34px; background: #F0F1F3; }.status-icon-wrap { position: relative; display: grid; width: var(--module-icon-box, 36px); height: var(--module-icon-box, 36px); place-items: center; color: #111216; }.order-card .order-status.has-count .status-icon-wrap { color: #111216; }.status-badge { position: absolute; top: -3px; right: -4px; display: inline-flex; min-width: 18px; height: 18px; align-items: center; justify-content: center; padding: 0 4px; border: 2px solid #FFF; border-radius: var(--radius-control, 10px); color: #FFF; background: #D7192D; box-sizing: border-box; font-size: var(--type-caption-size, 12px); font-weight: var(--font-weight-bold, 700); line-height: 1; font-variant-numeric: tabular-nums; }
.function-card, .account-service-card { padding: var(--module-padding, 16px); }.function-grid { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); row-gap: var(--module-gap, 12px); margin-top: 17px; padding-top: 13px; border-top: 1px solid #EFF1F3; }.function-item { position: relative; display: flex; min-width: 0; min-height: 68px; align-items: center; justify-content: center; flex-direction: column; gap: 8px; color: #111216; font-size: var(--type-caption-size, 12px); line-height: var(--type-caption-line-height, 18px); text-align: center; }.function-icon, .function-icon.primary { display: grid; width: var(--module-icon-box, 36px); height: var(--module-icon-box, 36px); place-items: center; color: #111216; }
/* 入口文字保留完整内容，行高随内容增长，图标在同一行顶部对齐。 */
.function-grid, .order-status-grid { font-size: var(--type-caption-size, 12px); }
.function-grid { display: flex; flex-wrap: wrap; gap: 8px; }
.function-item { flex: 1 1 calc(33.333% - 8px); }
.order-status-grid { grid-template-columns: repeat(auto-fit,minmax(min(100%,5.5em),1fr)); }
.function-item, .order-status { justify-content: flex-start; padding: 0 2px; }
.function-item > text, .order-status > text { display: block; width: 100%; min-width: 0; white-space: normal; overflow-wrap: anywhere; text-align: center; }
.function-icon, .status-icon-wrap { flex-shrink: 0; }
.account-service-card { margin-bottom: 4px; }.updating-text { color: var(--type-muted-color, #969AA3); font-size: var(--type-micro-size, 11px); }.account-service-grid { display: grid; grid-template-columns: 1fr; margin-top: 11px; }.account-service-item { display: grid; grid-template-columns: 30px minmax(0,1fr) 16px; align-items: center; gap: 10px; min-height: 62px; border-top: 1px solid #EFF0F2; }.account-service-icon { display: grid; width: 30px; height: 30px; place-items: center; color: var(--icon-primary, #303238); }.account-service-copy { min-width: 0; }.account-service-copy text { display: block; }.account-service-copy text:first-child { color: var(--type-title-color, #1B1C20); font-size: var(--type-body-small-size, 13px); font-weight: var(--font-weight-semibold, 600); }.account-service-copy text:last-child { margin-top: 2px; color: var(--type-muted-color, #969AA3); font-size: var(--type-micro-size, 11px); }
.item--pressed { opacity: .65; }.function-card, .function-grid { transition: opacity .18s ease, transform .18s ease; }
@media screen and (min-width: 600px) {
  .profile-metrics { grid-template-columns: repeat(4,minmax(0,1fr)); }.profile-metric:not(:last-child)::after { content: ''; position: absolute; top: 9px; bottom: 9px; right: 0; width: 1px; background: rgba(87,108,130,.13); }
  .core-grid > view + view { margin-top: 14px; }.function-grid { row-gap: 12px; }.account-service-grid { grid-template-columns: repeat(3,minmax(0,1fr)); gap: 1px; background: #EFF0F2; }.account-service-item { padding: 0 11px; border-top: 0; background: #FFF; }
}
@media screen and (min-width: 820px) {
  .profile-main { grid-template-columns: 72px minmax(0,1fr); }.avatar-wrap { width: 72px; height: 72px; }.profile-metrics { max-width: none; margin-top: 22px; }.core-grid { margin-top: 16px; }.order-card, .function-card, .account-service-card { padding: 20px 22px; }.function-item { min-height: 72px; }.order-status { min-height: 68px; }.status-icon-wrap { width: var(--module-icon-box, 36px); height: var(--module-icon-box, 36px); }
}
@media screen and (max-width: 374px) {
  .profile-main { grid-template-columns: 58px minmax(0,1fr); }.avatar-wrap { width: 58px; height: 58px; }.profile-name { font-size: var(--type-section-title-size, 18px); }.order-card, .function-card, .account-service-card { padding: var(--module-padding, 16px); }.function-grid { row-gap: 18px; }.function-icon { width: var(--module-icon-box, 36px); height: var(--module-icon-box, 36px); }
}

/* 金额按实际可用宽度缩字，父布局允许收缩。 */
.profile-metric > .amount-text { margin-left: auto; margin-right: auto; }

/* 卡片表面统一：外轮廓无描边，状态继续由图标、文字和内容表达。 */
.order-card, .function-card, .account-service-card {
  border: 0 !important;
  background: var(--glass-card-background, rgba(255,255,255,.74)) !important;
  box-shadow: var(--glass-card-shadow, 0 10px 28px rgba(55,65,80,.07));
  -webkit-backdrop-filter: var(--glass-card-blur, blur(16px));
  backdrop-filter: var(--glass-card-blur, blur(16px));
}
/* 功能入口固定四列，末行保持列宽，图标与文字共用同一间距。 */
.function-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px 4px;
  margin-top: 10px;
  padding-top: 9px;
}
.function-item {
  display: flex;
  width: 100%;
  min-width: 0;
  min-height: 68px;
  align-items: center;
  justify-content: flex-start;
  gap: 4px;
  margin: 0;
  padding: 4px 2px 7px;
  border: 0;
  border-radius: 8px;
  color: #34373D;
  background: transparent;
  font-size: var(--type-caption-size, 12px);
  line-height: 17px;
}
.function-item::after { border: 0; }
.function-item:focus-visible { outline: 2px solid var(--color-brand, #D7192D); outline-offset: 1px; }
.function-icon { position: relative; width: 34px; height: 34px; color: #2E3137; }
.level-tag { color: #A91024; background: #FBECEF; }
.account-role { color: #5E626A; background: #F2F3F5; }
.account-notice { color: #A91024; border-color: #F2D5DA; background: #FFF5F6; }
.metric-label, .heading-link, .order-status { font-size: var(--type-body-small-size, 13px); line-height: 1.45; }
.order-status-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.order-status { min-height: 68px; }
@media (min-width: 600px) {
  .function-grid { gap: 10px; }
  .function-item { min-height: 74px; font-size: var(--type-body-small-size, 13px); }
}

/* 已核对本容器方向与子节点的Chrome58间距回退。 */
@supports not (gap: 1px) {
.name-row > * + * { margin-left: 5px; }
.account-notice > * + * { margin-left: 7px; }
.heading-link > * + * { margin-left: 2px; }
.order-status > * + * { margin-top: 8px; }
.function-item > * + * { margin-top: 4px; }
.identity-row { margin-left: -6px; margin-bottom: -6px; }
.identity-row > text { margin-left: 6px; margin-bottom: 6px; }
}
</style>
