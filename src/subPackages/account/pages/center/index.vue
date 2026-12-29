﻿﻿<template>
  <AppPageShell>
    <template #header>
      <AppHeader :title="t('account.center.title')" :show-back="true" :show-message="true" @message="goToMessages" />
    </template>

    <template #content>
      <AppContent padding="16px var(--page-padding-x, 16px) 30px">
        <view class="center-page">
          <view class="account-hero">
            <view class="identity-row">
              <view class="avatar">{{ avatarText }}</view>
              <view class="identity-copy">
                <view class="name-row">
                  <text class="dealer-name">{{ dealerName }}</text>
                  <text class="account-role">{{ accountType }}</text>
                </view>
                <text class="dealer-meta">{{ dealerLevel }}</text>
              </view>
              <view class="profile-entry" hover-class="pressed" @tap="goToProfile">
                <AppIcon name="chevron-right" :size="18" color="#727983" />
              </view>
            </view>

            <view v-if="!userStore.isAccountNormal" class="risk-notice">
              <AppIcon name="alert-circle" :size="18" color="#9B2C25" />
              <text>{{ t('account.center.abnormal') }}</text>
            </view>

            <view class="finance-summary">
              <view class="finance-primary">
                <text class="metric-label">{{ t('account.center.availableCredit') }}</text>
              <AmountText class="metric-value" :text="finance.canViewBalance ? '¥' + formatMoney(finance.credit.availableAmount) : '••••••'" />
                <view v-if="finance.canViewBalance" class="credit-line">
                  <view class="progress-track"><view class="progress-value" :style="{ width: `${creditUsage}%` }" /></view>
                  <text>{{ t('account.center.used', { percent: creditUsage.toFixed(0) }) }}</text>
                </view>
              </view>
              <view class="finance-secondary">
                <view>
                  <text>{{ t('account.center.balance') }}</text>
                  <AmountText :text="finance.canViewBalance ? '¥' + formatMoney(finance.subjectAvailableBalance) : '••••••'" />
                </view>
                <view>
                  <text>{{ t('account.center.accountBalance') }}</text>
                  <AmountText :text="finance.canViewBalance ? '¥' + formatMoney(finance.currentAccount?.availableBalance) : '••••••'" />
                </view>
                <view>
                  <text>{{ t('account.center.accountFrozen') }}</text>
                  <AmountText :text="finance.canViewBalance ? '¥' + formatMoney(finance.currentAccount?.frozenBalance) : '••••••'" />
                </view>
              </view>
            </view>
          </view>

          <view class="business-section">
            <view class="section-head">
              <view>
                <text class="section-title">{{ t('account.center.workbench') }}</text>
                <text class="section-desc">{{ t('account.center.workbenchHint') }}</text>
              </view>
              <text class="section-kicker">BUSINESS</text>
            </view>
            <view class="business-grid">
              <view
                v-for="item in businessEntries"
                :key="item.action.name"
                class="business-card"
                :class="item.tone"
                hover-class="business-card--pressed"
                @tap="item.action"
              >
                <view class="business-card-head">
                  <view class="business-icon"><AppIcon :name="item.icon" :size="24" /></view>
                  <AppIcon name="arrow-right" :size="18" color="#8A9098" />
                </view>
                <text class="business-label">{{ item.label }}</text>
                <text class="business-value">{{ item.value }}</text>
                <text class="business-help">{{ item.help }}</text>
              </view>
            </view>
          </view>

          <view v-for="group in serviceGroups" :key="group.items[0].action.name" class="service-section">
            <view class="section-head compact">
              <view>
                <text class="section-title">{{ group.title }}</text>
                <text class="section-desc">{{ group.description }}</text>
              </view>
            </view>
            <view class="service-panel">
              <view
                v-for="item in group.items"
                :key="item.action.name"
                class="service-row"
                hover-class="service-row--pressed"
                @tap="item.action"
              >
                <view class="service-icon"><AppIcon :name="item.icon" :size="20" /></view>
                <view class="service-copy">
                  <text class="service-label">{{ item.label }}</text>
                  <text class="service-help">{{ item.help }}</text>
                </view>
                <AppIcon name="chevron-right" :size="16" color="#A7ABB2" />
              </view>
            </view>
          </view>

          <button class="logout-btn" @tap="handleLogout">
            <AppIcon name="logout" :size="18" color="#6C727C" />
            <text>{{ t('account.center.logout') }}</text>
          </button>
          <text class="footer-note">{{ t('account.center.footer') }}</text>
        </view>
      </AppContent>
    </template>
  </AppPageShell>
</template>

<script setup>
import { t } from '@/shared/i18n/index.js'
import '../../i18n/register.js'
import AmountText from '@/shared/ui/AmountText/AmountText.vue'
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { onShow, onHide } from '@dcloudio/uni-app'
import { useUserStore } from '@/shared/session/userStore.js'
import AppPageShell from '@/shared/ui/AppPageShell/AppPageShell.vue'
import AppHeader from '@/shared/ui/AppHeader/AppHeader.vue'
import AppContent from '@/shared/ui/AppContent/AppContent.vue'
import AppIcon from '@/shared/ui/AppIcon/AppIcon.vue'
import { navigator } from '@/app/navigation/navigator.js'
import { routes } from '@/app/config/routes.js'
import { getDealerFinanceContext } from '@/shared/api/dealerFinance.js'
import { getDealerInventoryOverview } from '@/subPackages/account/api/inventory.js'
import { openAppDialog } from '@/shared/composables/useAppDialog.js'

const userStore = useUserStore()
const finance = ref(userStore.financeContext)
const inventoryOverview = ref(null)
const dealerName = computed(() => userStore.displayName)
const dealerLevel = computed(() => t('account.center.creditFallback'))
const accountType = computed(() => userStore.isMainAccount ? t('account.center.main') : t('account.center.sub'))
const avatarText = computed(() => String(dealerName.value || '经').trim().slice(0, 1))
const creditUsage = computed(() => {
  const total = Number(finance.value.credit?.totalAmount || 0)
  const occupied = Number(finance.value.credit?.usedAmount || 0)
  return total > 0 ? Math.min(100, Math.max(0, occupied / total * 100)) : 0
})

let generation = 0
let visible = false
const accountScope = () => JSON.stringify([userStore.token, userStore.userId, userStore.dealerId,
  userStore.isMainAccount, userStore.permissions])
function clearDashboard() {
  generation++
  finance.value = { canViewBalance: false, credit: {} }
  inventoryOverview.value = null
}
watch(accountScope, () => {
  clearDashboard()
  if (visible && userStore.token) loadDashboard()
}, { flush: 'sync' })
onShow(() => { visible = true; loadDashboard() })
onHide(() => { visible = false; clearDashboard() })
onBeforeUnmount(clearDashboard)

async function loadDashboard() {
  const request = ++generation
  const tasks = [getDealerFinanceContext()]
  const canViewInventory = userStore.hasPermission('INVENTORY_VIEW')
  if (canViewInventory) tasks.push(getDealerInventoryOverview())
  const [financeResult, inventoryResult] = await Promise.allSettled(tasks)
  if (!visible || request !== generation) return
  if (financeResult.status === 'fulfilled') {
    userStore.updateFinanceContext(financeResult.value)
    finance.value = userStore.financeContext
  } else {
    finance.value = { canViewBalance: false, credit: {} }
  }
  if (canViewInventory && inventoryResult?.status === 'fulfilled') {
    inventoryOverview.value = inventoryResult.value
  }
}

function formatMoney(value) {
  const number = Number(value)
  return (Number.isFinite(number) ? number : 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function formatQuantity(value) {
  const number = Number(value)
  return (Number.isFinite(number) ? number : 0).toLocaleString('zh-CN')
}

function goToMessages() { navigator.navigateTo(routes.content.messages()) }
function goToProfile() { navigator.navigateTo(routes.account.profile()) }
function goToOrders() { navigator.navigateTo(routes.order.list()) }
function goToInventory() { navigator.navigateTo(routes.account.inventoryOverview()) }
function goToRecharge() { navigator.navigateTo(routes.account.recharge()) }
function goToBill() { navigator.navigateTo(routes.account.billList()) }
function goToFundFlow() { navigator.navigateTo(routes.account.fundFlow()) }
function goToCreditFlow() { navigator.navigateTo(routes.account.creditFlow()) }
function goToInvoice() { navigator.navigateTo(routes.account.invoice()) }
function goToAddress() { navigator.navigateTo(routes.account.address()) }
function goToVoucher() { navigator.navigateTo(routes.account.voucher()) }
function goToSubAccount() { navigator.navigateTo(routes.account.subAccount()) }
function goToSecurity() { navigator.navigateTo(routes.account.security()) }
function goToLanguage() { navigator.navigateTo(routes.account.language()) }
function goToHelp() { navigator.navigateTo(routes.content.help()) }
function goToAbout() { navigator.navigateTo(routes.content.about()) }

const businessEntries = computed(() => [
  ...(userStore.hasPermission('ORDER_VIEW') ? [{
    label: t('account.center.orders'),
    value: t('account.center.purchaseFlow'),
    help: t('account.center.ordersHint'),
    icon: 'order',
    tone: 'orders',
    action: goToOrders,
  }] : []),
  ...(userStore.hasPermission('INVENTORY_VIEW') ? [{
    label: t('account.center.inventory'),
    value: t('account.center.available', { count: formatQuantity(inventoryOverview.value?.availableQuantity) }),
    help: t('account.center.sku', { count: formatQuantity(inventoryOverview.value?.skuCount) }),
    icon: 'inventory',
    tone: 'inventory',
    action: goToInventory,
  }] : []),
  ...(userStore.isMainAccount ? [{
    label: t('account.center.invoice'),
    value: t('account.center.companyInvoice'),
    help: t('account.center.invoiceHint'),
    icon: 'invoice',
    tone: 'invoice',
    action: goToInvoice,
  }] : []),
])

const serviceGroups = computed(() => [
  {
    title: t('account.center.finance'),
    description: t('account.center.financeHint'),
    items: userStore.hasPermission('BALANCE_VIEW') ? [
  ...(userStore.hasPermission('ONLINE_RECHARGE') || userStore.hasPermission('BANK_RECHARGE') ? [{ label: t('account.center.recharge'), help: t('account.center.rechargeHint'), icon: 'wallet', action: goToRecharge }] : []),
      { label: t('account.center.bill'), help: t('account.center.billHint'), icon: 'receipt', action: goToBill },
      { label: t('account.center.fundFlow'), help: t('account.center.fundFlowHint'), icon: 'history', action: goToFundFlow },
      { label: t('account.center.creditFlow'), help: t('account.center.creditFlowHint'), icon: 'history', action: goToCreditFlow },
    ] : [],
  },
  {
    title: t('account.center.accountServices'),
    description: t('account.center.accountServicesHint'),
    items: [
  ...(userStore.hasPermission('PURCHASE_CATALOG') ? [{ label: t('account.center.address'), help: t('account.center.addressHint'), icon: 'map-pin', action: goToAddress }] : []),
      { label: t('account.center.voucher'), help: t('account.center.voucherHint'), icon: 'voucher', action: goToVoucher },
      ...(userStore.isMainAccount ? [{ label: t('account.center.subAccount'), help: t('account.center.subAccountHint'), icon: 'users', action: goToSubAccount }] : []),
      { label: t('account.center.security'), help: t('account.center.securityHint'), icon: 'shield', action: goToSecurity },
      { label: t('account.center.messages'), help: t('account.center.messagesHint'), icon: 'message', action: goToMessages },
      { label: t('account.center.language'), help: t('account.center.languageHint'), icon: 'globe', action: goToLanguage },
      { label: t('account.center.help'), help: t('account.center.helpHint'), icon: 'help', action: goToHelp },
      { label: t('account.center.about'), help: t('account.center.aboutHint'), icon: 'info', action: goToAbout },
    ],
  },
].filter(group => group.items.length))

async function handleLogout() {
  if (!await openAppDialog({
    title: t('account.center.logoutTitle'),
    description: t('account.center.logoutContent'),
    confirmText: t('account.center.logoutConfirm'),
    cancelText: t('common.cancel'),
  })) return
  userStore.logout().then(() => navigator.reLaunch(routes.auth.login()))
}
</script>

<style lang="scss" scoped>
.center-page { width: 100%; max-width: 1160px; margin: 0 auto; padding-bottom: env(safe-area-inset-bottom); }
.account-hero { padding: 18px; border-radius: var(--radius-feature, 18px); background: linear-gradient(145deg, rgba(255,255,255,.82), rgba(247,248,250,.68)); box-shadow: var(--glass-card-shadow, 0 10px 28px rgba(55,65,80,.07)); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); }
.identity-row { display: grid; grid-template-columns: 50px minmax(0, 1fr) 36px; align-items: center; gap: 12px; }
.avatar { display: grid; width: 50px; height: 50px; place-items: center; border-radius: var(--radius-feature, 18px); color: #FFF; background: linear-gradient(145deg, #424A56, #181C22); font-size: var(--type-page-title-size, 20px); font-weight: var(--font-weight-bold, 700); box-shadow: inset 0 1px 0 rgba(255,255,255,.2); }
.identity-copy { min-width: 0; }
.name-row { display: flex; min-width: 0; align-items: center; gap: 8px; }
.dealer-name { overflow: hidden; color: #171A1F; font-size: var(--type-section-title-size, 18px); font-weight: var(--font-weight-bold, 700); text-overflow: ellipsis; white-space: nowrap; }
.account-role { flex: none; padding: 4px 7px; border-radius: 999px; color: #4F5965; background: #EDEFF2; font-size: var(--type-caption-size, 12px); font-weight: var(--font-weight-semibold, 600); }
.dealer-meta { display: block; margin-top: 6px; overflow: hidden; color: #888E97; font-size: var(--type-caption-size, 12px); text-overflow: ellipsis; white-space: nowrap; }
.profile-entry { display: grid; width: 36px; height: 36px; place-items: center; border-radius: var(--radius-card, 14px); background: #F0F3F5; }
.pressed { opacity: .62; }
.risk-notice { display: flex; align-items: flex-start; gap: 8px; margin-top: 14px; padding: 10px 12px; border: 1px solid #F0DAD7; border-radius: var(--radius-card, 14px); color: #8D3731; background: #FFF8F7; font-size: var(--type-caption-size, 12px); line-height: 1.5; }
.finance-summary { display: grid; grid-template-columns: 1fr; gap: 12px; margin-top: 16px; padding-top: 16px; border-top: 1px solid #E7E8EA; }
.metric-label, .metric-value { display: block; }
.metric-label { color: var(--type-secondary-color, #62666f); font-size: var(--type-caption-size, 12px); }
.metric-value { margin-top: 6px; color: #171A20; font-size: var(--type-display-size, 28px); font-weight: var(--font-weight-bold, 700); font-variant-numeric: tabular-nums; letter-spacing: -.5px; }
.credit-line { display: flex; align-items: center; gap: 10px; margin-top: 10px; color: var(--type-secondary-color, #62666f); font-size: var(--type-caption-size, 12px); }
.progress-track { flex: 1; max-width: 180px; height: 5px; overflow: hidden; border-radius: 999px; background: #E5E7EA; }
.progress-value { height: 100%; border-radius: inherit; background: #D7192D; transition: width .25s ease; }
.finance-secondary { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); overflow: hidden; border-radius: var(--radius-card, 14px); background: rgba(255,255,255,.36); gap: 1px; -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); }
.finance-secondary > view { min-width: 0; padding: 11px 9px; background: rgba(255,255,255,.48); }
.finance-secondary text { display: block; color: var(--type-secondary-color, #62666f); font-size: var(--type-caption-size, 12px); }
.finance-secondary .amount-text { margin-top: 5px; color: #282D34; font-size: var(--type-body-size, 14px); font-weight: var(--font-weight-semibold, 600); font-variant-numeric: tabular-nums; white-space: nowrap; }
.business-section, .service-section { margin-top: 24px; }
.section-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 14px; margin: 0 2px 11px; }
.section-title, .section-desc { display: block; }
.section-title { color: #1E2228; font-size: var(--type-section-title-size, 18px); font-weight: var(--font-weight-bold, 700); }
.section-desc { margin-top: 4px; color: #969BA3; font-size: var(--type-caption-size, 12px); }
.section-kicker { color: #B1B5BB; font-size: var(--type-caption-size, 12px); font-weight: var(--font-weight-bold, 700); letter-spacing: 1.5px; }
.business-grid { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 10px; }
.business-card { min-width: 0; padding: var(--module-padding, 16px); border-radius: var(--radius-feature, 18px); background: var(--glass-card-background, rgba(255,255,255,.74)); box-shadow: var(--glass-card-shadow, 0 10px 28px rgba(55,65,80,.07)); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); transition: transform .16s ease, opacity .16s ease; }
.business-card.inventory { background: linear-gradient(145deg, rgba(251,253,252,.72), rgba(242,247,245,.64)); }
.business-card-head { display: flex; align-items: center; justify-content: space-between; }
.business-icon { display: grid; width: 40px; height: 40px; place-items: center; border-radius: var(--radius-card, 14px); color: #414B57; background: #EEF1F4; }
.business-card.inventory .business-icon { color: #2F6751; background: #E1EEE8; }
.business-card--pressed { opacity: .68; transform: scale(.985); }
.business-label, .business-value, .business-help { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.business-label { margin-top: 15px; color: #24282F; font-size: var(--type-body-small-size, 13px); font-weight: var(--font-weight-semibold, 600); }
.business-value { margin-top: 6px; color: #171A1F; font-size: var(--type-card-title-size, 16px); font-weight: var(--font-weight-bold, 700); }
.business-help { margin-top: 5px; color: #92979F; font-size: var(--type-caption-size, 12px); }
.section-head.compact { margin-bottom: 10px; }
.service-panel { display: grid; grid-template-columns: 1fr; overflow: hidden; border-radius: var(--radius-feature, 18px); background: var(--glass-card-background, rgba(255,255,255,.74)); box-shadow: var(--glass-card-shadow, 0 10px 28px rgba(55,65,80,.07)); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); }
.service-row { display: grid; grid-template-columns: 39px minmax(0,1fr) 18px; align-items: center; gap: 11px; min-height: 67px; padding: 11px 14px; border-bottom: 1px solid #EEF0F2; box-sizing: border-box; }
.service-row:last-child { border-bottom: 0; }
.service-row--pressed { background: #F6F7F8; }
.service-icon { display: grid; width: var(--module-icon-box, 36px); height: var(--module-icon-box, 36px); place-items: center; border-radius: var(--radius-card, 14px); color: #53616E; background: #F0F3F5; }
.service-copy { min-width: 0; }
.service-label, .service-help { display: block; }
.service-label { color: #282C32; font-size: var(--type-body-small-size, 13px); font-weight: var(--font-weight-semibold, 600); }
.service-help { margin-top: 3px; overflow: hidden; color: #9A9EA5; font-size: var(--type-caption-size, 12px); text-overflow: ellipsis; white-space: nowrap; }
.logout-btn { display: flex; width: 100%; height: 48px; align-items: center; justify-content: center; gap: 8px; margin: 24px 0 0; border-radius: var(--radius-card, 14px); color: #636A74; background: rgba(255,255,255,.68); font-size: var(--type-body-small-size, 13px); box-shadow: var(--glass-card-shadow, 0 10px 28px rgba(55,65,80,.07)); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); }
.logout-btn::after { border: 0; }
.footer-note { display: block; margin: 14px 0 4px; color: #A5A9B0; font-size: var(--type-caption-size, 12px); text-align: center; }
@media screen and (min-width: 720px) {
  .account-hero { padding: 22px; }
  .finance-summary { grid-template-columns: minmax(250px,.38fr) minmax(0,.62fr); align-items: end; gap: 24px; }
  .business-grid { grid-template-columns: repeat(4,minmax(0,1fr)); gap: 14px; }
  .business-card { min-height: 165px; padding: var(--module-padding, 16px); }
  .service-panel { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .service-row:nth-child(odd) { border-right: 1px solid #EEF0F2; }
  .service-row:nth-last-child(-n+2) { border-bottom: 0; }
}

/* 金额按实际可用宽度缩字，父布局允许收缩。 */
.finance-primary, .finance-secondary > view { min-width: 0; }

/* 卡片表面统一：外轮廓无描边，状态继续由图标、文字和内容表达。 */
.business-card {
  border: 0 !important;
  background: var(--glass-card-background, rgba(255,255,255,.74)) !important;
  box-shadow: var(--glass-card-shadow, 0 10px 28px rgba(55,65,80,.07));
  -webkit-backdrop-filter: var(--glass-card-blur, blur(16px));
  backdrop-filter: var(--glass-card-blur, blur(16px));
}
</style>
