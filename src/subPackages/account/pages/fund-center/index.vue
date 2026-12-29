<template>
  <AppPageShell>
    <template #header><AppHeader class="account-icons-header" foreground-color="#000000" back-icon="profile-chevron-left" :title="t('account.fundCenter.title')" :show-back="true" /></template>
    <template #content>
      <AppContent width-mode="standard" padding="12px var(--page-padding-x, 16px) 28px"
        :refresher-enabled="true" :refresher-triggered="refreshing"
        @refresherrefresh="refresh" @refresherrestore="restore" @refresherabort="restore">
        <view class="finance-hub">
          <view class="hub-overview">
            <view class="asset-card">
              <view class="balance-hero">
                <view class="balance-copy">
                  <view class="balance-heading">
                    <text>{{ t('account.fundCenter.availableBalance') }}</text>
                    <button class="balance-visibility" :aria-label="t(balanceVisible ? 'account.fundCenter.hideBalance' : 'account.fundCenter.showBalance')"
                      @tap="balanceVisible = !balanceVisible">
                      <AppIcon :name="balanceVisible ? 'finance-eye-visible' : 'finance-eye-hidden'" :size="20" color="#000000" />
                    </button>
                  </view>
                  <AmountText class="balance-amount" :text="displayMoney(finance?.subjectAvailableBalance)" />
                </view>
                <view class="quick-grid" :class="{ 'single-action': quickActions.length === 1 }">
                  <button v-for="item in quickActions" :key="item.label" class="quick-tile" hover-class="tile-pressed"
                    @tap="open(item.url)">
                    <text>{{ item.label }}</text>
                  </button>
                </view>
              </view>

              <view v-if="finance?.currentAccount && finance.canViewBalance" class="finance-panel asset-panel">
                <view class="asset-header">
                  <text class="finance-title">{{ t('account.fundCenter.defaultFunds') }}</text>
                  <view class="asset-subtotal">
                    <text class="finance-meta">{{ t('account.fundCenter.frozen') }}</text>
                    <AmountText class="frozen-value" :text="displayMoney(finance.currentAccount.frozenBalance)" />
                  </view>
                </view>
                <view class="metric-grid">
                  <view v-for="item in fundingRows" :key="item.label" class="metric-cell">
                    <text class="finance-meta">{{ item.label }}</text>
                    <AmountText class="metric-amount" :text="displayMoney(item.value)" />
                  </view>
                </view>
              </view>
            </view>

            <view v-if="finance?.canViewBalance" class="finance-panel credit-panel">
              <text class="finance-title">{{ t('account.fundCenter.creditOverview') }}</text>
              <view class="metric-grid">
                <view v-for="item in creditRows" :key="item.label" class="metric-cell">
                  <text class="finance-meta">{{ item.label }}</text>
                  <AmountText class="metric-amount" :class="{ outstanding: balanceVisible && item.debt && item.value > 0 }"
                    :text="displayMoney(item.value)" />
                </view>
              </view>
            </view>
            <view v-if="error" class="hub-error">
              <text class="finance-meta">{{ error }}</text>
              <AppButton size="sm" variant="ghost" @tap="load">{{ t('common.retry') }}</AppButton>
            </view>
          </view>
          <view class="hub-navigation">
            <view v-for="section in linkSections" :key="section.key" class="finance-panel hub-links" :class="'hub-' + section.key">
              <text class="hub-section-title">{{ section.title }}</text>
              <button v-for="item in section.items" :key="item.label" :aria-label="item.pending ? item.label + '，' + item.pendingText : item.label" class="hub-link" hover-class="tile-pressed" @tap="open(item.url)">
                <AppIcon :name="item.icon" :size="20" color="#000000" />
                <text class="hub-link-label">{{ item.label }}</text>
                <view class="hub-link-end">
                  <text v-if="item.pending" class="hub-pending-info">{{ item.pendingText }}</text>
                  <AppIcon name="profile-chevron-right" :size="16" color="#000000" />
                </view>
              </button>
            </view>
          </view>
        </view>
      </AppContent>
    </template>
  </AppPageShell>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onShow, onHide, onUnload } from '@dcloudio/uni-app'
import '@/subPackages/account/i18n/register.js'
import '@/shared/i18n/expressFee.js'
import '@/shared/i18n/financeTodos.js'
import { useFinanceTodos } from '@/shared/composables/useFinanceTodos.js'
import { t } from '@/shared/i18n/index.js'
import { routes } from '@/app/config/routes.js'
import { navigator } from '@/app/navigation/navigator.js'
import { useUserStore } from '@/shared/session/userStore.js'
import { getDealerFinanceContext } from '@/shared/api/dealerFinance.js'
import { waitForRefreshAnimation } from '@/shared/utils/refreshAnimation.js'
import AppPageShell from '@/shared/ui/AppPageShell/AppPageShell.vue'
import AppHeader from '@/shared/ui/AppHeader/AppHeader.vue'
import AppContent from '@/shared/ui/AppContent/AppContent.vue'
import AppIcon from '@/shared/ui/AppIcon/AppIcon.vue'
import AppButton from '@/shared/ui/AppButton/AppButton.vue'
import AmountText from '@/shared/ui/AmountText/AmountText.vue'
import { formatFinanceAmount as money } from '../../model/financeDisplay.js'

const user = useUserStore()
const visible = ref(true)
const { feeCount, hasOutstandingDebt, refresh: refreshTodos, invalidate: invalidateTodos } = useFinanceTodos(() => visible.value)

const finance = ref(null)
const error = ref('')
const refreshing = ref(false)
const loading = ref(false)
const balanceVisible = ref(true)
const fundingRows = computed(() => {
  const account = finance.value?.currentAccount
  if (!account) return []
  return [
    { label: t('account.fundCenter.cash'), value: account.cashBalance },
    { label: t('account.fundCenter.promo'), value: account.promoPrincipalBalance },
    { label: t('account.fundCenter.gift'), value: account.giftBalance },
  ]
})

const creditRows = computed(() => [
  { label: t('account.fundCenter.creditLimit'), value: finance.value?.credit?.totalAmount },
  { label: t('account.fundCenter.debt'), value: finance.value?.credit?.usedAmount, debt: true },
  { label: t('account.fundCenter.availableCredit'), value: finance.value?.credit?.availableAmount },
])

/** 余额和授信共用同一权限和金额可见性，缺值不展示成零元。 */
function displayMoney(amount) {
  if (!balanceVisible.value || !finance.value?.canViewBalance) return '••••••'
  return Number.isFinite(amount) ? money(amount) : '—'
}

const quickActions = computed(() => [
  ...(user.hasPermission('ONLINE_RECHARGE') || user.hasPermission('BANK_RECHARGE') ? [{ label: t('account.fundCenter.topUp'), url: routes.account.recharge() }] : []),
  ...(user.isMainAccount ? [{ label: t('account.fundCenter.withdraw'), url: routes.account.withdrawal({ mode: 'apply' }) }] : []),
])
const linkSections = computed(() => [
  { key: 'bills', title: t('account.fundCenter.billsSection'), items: [
    { label: t('expressFee.title'), icon: 'finance-express-fee', pending: feeCount.value > 0, pendingText: t('financeTodos.unpaid', { count: feeCount.value }), url: routes.account.expressFees(feeCount.value > 0 ? { status: 1 } : {}) },
    { label: t('account.titles.bills'), icon: 'profile-bill', pending: hasOutstandingDebt.value === true, pendingText: t('financeTodos.outstandingDebt'), url: routes.account.billList() },
    ...(user.isMainAccount ? [{ label: t('account.titles.invoice'), icon: 'profile-invoice', url: routes.account.invoice() }] : []),
  ] },
  { key: 'records', title: t('account.fundCenter.recordsSection'), items: [
    { label: t('account.fundCenter.balanceDetails'), icon: 'finance-balance-details', url: routes.account.fundFlow() },
    { label: t('account.fundCenter.creditDetails'), icon: 'finance-credit-details', url: routes.account.creditFlow() },
    { label: t('account.titles.rechargeRecords'), icon: 'finance-recharge-records', url: routes.account.rechargeRecords() },
    ...(user.isMainAccount ? [{ label: t('account.withdrawal.records'), icon: 'finance-withdrawal-records', url: routes.account.withdrawal() }] : []),
  ] },
  ...(user.isMainAccount ? [{ key: 'accounts', title: t('account.fundCenter.accountsSection'), items: [
    { label: t('account.fundCenter.bankCards'), icon: 'finance-bank-card', url: routes.account.withdrawalBankCards() },
  ] }] : []),
])

let financeEpoch = 0
function invalidateFinance() {
  financeEpoch++
  visible.value = false
  loading.value = false
  finance.value = null
  invalidateTodos()
}
onShow(() => {
  visible.value = true
  const epoch = financeEpoch
  load().finally(() => { if (visible.value && epoch === financeEpoch) refreshTodos() })
})
onHide(invalidateFinance)
onUnload(invalidateFinance)

async function load() {
  if (loading.value) return
  const epoch = financeEpoch
  const session = user.token
  loading.value = true
  error.value = ''
  try {
    const result = await getDealerFinanceContext()
    if (epoch === financeEpoch && session === user.token) finance.value = result
  } catch (failure) {
    if (epoch === financeEpoch && session === user.token) error.value = failure?.message || t('account.withdrawal.loadFailed')
  } finally { if (epoch === financeEpoch) loading.value = false }
}

async function refresh() {
  if (refreshing.value) return
  const startedAt = Date.now()
  refreshing.value = true
  try { await load(); await refreshTodos({ force: true }) }
  finally { await waitForRefreshAnimation(startedAt); refreshing.value = false }
}

function restore() { if (!loading.value) refreshing.value = false }
function open(url) { return navigator.navigateTo(url) }
</script>

<style lang="scss" scoped>
.account-icons-header :deep(.app-back-button) { color: #000000; }
@import '../finance-ui.scss';

.finance-hub, .hub-overview, .hub-navigation {
  display: grid;
  gap: 12px;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
  align-content: start;
}
.asset-card {
  min-width: 0;
  overflow: hidden;
  border-radius: var(--radius-feature, 18px);
  background: var(--glass-card-background, #fff);
  box-shadow: 0 4px 14px rgba(32, 53, 84, .035);
}
.asset-panel { border-radius: 0; box-shadow: none; }
.balance-hero {
  @include finance-silver;
  padding: 10px 16px 16px;
  background-image: url("data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA0NjAgMTQyIiBmaWxsPSJub25lIiBzdHJva2U9IiNhYWI1YzAiIHN0cm9rZS1vcGFjaXR5PSIuMzgiIHN0cm9rZS13aWR0aD0iLjY1Ij48cGF0aCBkPSJNMCAyMTAgUTEyNSAxNDkgMjIyIDYyIFQ0ODAgLTMiLz48cGF0aCBkPSJNMCAyMTEgUTEyNSAxNTAgMjIyIDY0IFQ0ODAgMSIvPjxwYXRoIGQ9Ik0wIDIxMiBRMTI1IDE1MSAyMjIgNjYgVDQ4MCA1Ii8+PHBhdGggZD0iTTAgMjEzIFExMjUgMTUyIDIyMiA2OCBUNDgwIDkiLz48cGF0aCBkPSJNMCAyMTQgUTEyNSAxNTMgMjIyIDcwIFQ0ODAgMTMiLz48cGF0aCBkPSJNMCAyMTUgUTEyNSAxNTQgMjIyIDcyIFQ0ODAgMTciLz48cGF0aCBkPSJNMCAyMTYgUTEyNSAxNTUgMjIyIDc0IFQ0ODAgMjEiLz48cGF0aCBkPSJNMCAyMTcgUTEyNSAxNTYgMjIyIDc2IFQ0ODAgMjUiLz48cGF0aCBkPSJNMCAyMTggUTEyNSAxNTcgMjIyIDc4IFQ0ODAgMjkiLz48cGF0aCBkPSJNMCAyMTkgUTEyNSAxNTggMjIyIDgwIFQ0ODAgMzMiLz48cGF0aCBkPSJNMCAyMjAgUTEyNSAxNTkgMjIyIDgyIFQ0ODAgMzciLz48cGF0aCBkPSJNMCAyMjEgUTEyNSAxNjAgMjIyIDg0IFQ0ODAgNDEiLz48cGF0aCBkPSJNMCAyMjIgUTEyNSAxNjEgMjIyIDg2IFQ0ODAgNDUiLz48cGF0aCBkPSJNMCAyMjMgUTEyNSAxNjIgMjIyIDg4IFQ0ODAgNDkiLz48cGF0aCBkPSJNMCAyMjQgUTEyNSAxNjMgMjIyIDkwIFQ0ODAgNTMiLz48cGF0aCBkPSJNMCAyMjUgUTEyNSAxNjQgMjIyIDkyIFQ0ODAgNTciLz48cGF0aCBkPSJNMCAyMjYgUTEyNSAxNjUgMjIyIDk0IFQ0ODAgNjEiLz48cGF0aCBkPSJNMCAyMjcgUTEyNSAxNjYgMjIyIDk2IFQ0ODAgNjUiLz48cGF0aCBkPSJNMCAyMjggUTEyNSAxNjcgMjIyIDk4IFQ0ODAgNjkiLz48cGF0aCBkPSJNMCAyMjkgUTEyNSAxNjggMjIyIDEwMCBUNDgwIDczIi8+PHBhdGggZD0iTTAgMjMwIFExMjUgMTY5IDIyMiAxMDIgVDQ4MCA3NyIvPjxwYXRoIGQ9Ik0wIDIzMSBRMTI1IDE3MCAyMjIgMTA0IFQ0ODAgODEiLz48cGF0aCBkPSJNMCAyMzIgUTEyNSAxNzEgMjIyIDEwNiBUNDgwIDg1Ii8+PHBhdGggZD0iTTAgMjMzIFExMjUgMTcyIDIyMiAxMDggVDQ4MCA4OSIvPjxwYXRoIGQ9Ik0wIDIzNCBRMTI1IDE3MyAyMjIgMTEwIFQ0ODAgOTMiLz48cGF0aCBkPSJNMCAyMzUgUTEyNSAxNzQgMjIyIDExMiBUNDgwIDk3Ii8+PHBhdGggZD0iTTAgMjM2IFExMjUgMTc1IDIyMiAxMTQgVDQ4MCAxMDEiLz48cGF0aCBkPSJNMCAyMzcgUTEyNSAxNzYgMjIyIDExNiBUNDgwIDEwNSIvPjxwYXRoIGQ9Ik0wIDIzOCBRMTI1IDE3NyAyMjIgMTE4IFQ0ODAgMTA5Ii8+PHBhdGggZD0iTTAgMjM5IFExMjUgMTc4IDIyMiAxMjAgVDQ4MCAxMTMiLz48cGF0aCBkPSJNMCAyNDAgUTEyNSAxNzkgMjIyIDEyMiBUNDgwIDExNyIvPjxwYXRoIGQ9Ik0wIDI0MSBRMTI1IDE4MCAyMjIgMTI0IFQ0ODAgMTIxIi8+PC9zdmc+"), linear-gradient(115deg, #fcfdfe 5%, #f4f6f9 58%, #e8edf3);
  background-size: 320px 132px, cover;
  background-position: right top;
  background-repeat: no-repeat;
}
.balance-copy { position: relative; min-width: 0; }
.balance-heading, .balance-visibility, .quick-tile { display: flex; align-items: center; font-size: var(--type-body-size, 14px); }
.balance-visibility { flex: none; width: 44px; height: 44px; justify-content: center; background: transparent; }
.balance-amount { display: block; overflow-wrap: anywhere; max-width: 100%; font-size: var(--type-money-display-size, 28px); font-weight: 700; line-height: 1.28; font-variant-numeric: tabular-nums; }
.quick-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 16px; }
.quick-grid.single-action { grid-template-columns: minmax(0, 1fr); }
.quick-tile, .hub-link, .balance-visibility { box-sizing: border-box; padding: 0; margin: 0; border: 0; }
.quick-tile::after, .hub-link::after, .balance-visibility::after { border: 0; }
.quick-tile {
  width: 100%;
  justify-content: center;
  min-height: 44px;
  padding: 8px;
  border-radius: var(--radius-control, 10px);
  color: #fff;
  background: var(--color-brand, #d7192d);
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.quick-tile + .quick-tile { color: var(--type-body-color, #1b1c20); background: #fff; box-shadow: 0 2px 8px rgba(33, 48, 71, .04); }
.asset-header, .asset-subtotal {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 4px 8px;
}
.asset-subtotal { min-width: 0; margin-left: auto; justify-content: flex-end; }
.metric-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-top: 14px; }
.metric-cell { min-width: 0; display: flex; flex-direction: column; justify-content: space-between; align-items: center; text-align: center; position: relative; }
.metric-cell + .metric-cell::before { content: ''; position: absolute; left: -5px; top: 5px; bottom: 4px; width: 1px; background: #e9ebef; }
.metric-cell .finance-meta { font-size: var(--type-caption-size, 12px); }
.metric-amount, .frozen-value { max-width: 100%; overflow-wrap: anywhere; font-weight: 700; font-variant-numeric: tabular-nums; }
.metric-amount { font-size: var(--type-card-title-size, 16px); line-height: 1.45; margin-top: 4px; }
.metric-amount.outstanding { color: var(--color-brand, #d7192d); }
.asset-subtotal .finance-meta, .frozen-value { font-size: var(--type-caption-size, 12px); }
.frozen-value { font-weight: 600; }
.hub-links { padding-top: 14px; padding-bottom: 4px; }
.asset-header .finance-title, .credit-panel .finance-title, .hub-section-title { @include finance-heading; }
.hub-section-title { padding-bottom: 6px; }
.hub-link {
  width: 100%;
  min-height: 50px;
  display: grid;
  grid-template-columns: 20px minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 10px 0;
  background: transparent;
  color: var(--type-body-color, #1b1c20);
  font-size: var(--type-body-size, 14px);
  line-height: 1.45;
  text-align: left;
  border-radius: 0;
}
.hub-link + .hub-link { border-top: 1px solid #eff0f3; }
.hub-link-label { min-width: 0; overflow-wrap: anywhere; }
.hub-link-end { display: flex; align-items: center; max-width: 35vw; }
.hub-pending-info { padding: 3px 8px; margin-right: 6px; border-radius: 8px; background: #fff1f2; color: #b41527; font-size: var(--type-caption-size, 12px); line-height: 18px; font-weight: 500; overflow-wrap: anywhere; }
.tile-pressed { opacity: .76; }
.hub-error { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
@media (min-width: 620px) {
  .balance-hero { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 16px; padding: 16px 22px 22px; background-size: 460px 142px, cover; }
  .quick-grid { margin: 0; grid-template-columns: repeat(2, minmax(108px, 1fr)); }
  .single-action { min-width: 108px; }
  .asset-panel, .credit-panel { padding: 20px 22px; }
  .metric-grid { margin-top: 18px; }
  .metric-cell .finance-meta { font-size: var(--type-body-small-size, 13px); }
  .metric-amount { font-size: var(--type-money-size, 18px); }
  .hub-navigation { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: stretch; }
  .hub-links { display: flex; flex-direction: column; padding: 18px 20px 6px; }
  .hub-link { min-height: 62px; flex: 1; }
  .hub-records { grid-column: 2; grid-row: 1 / span 2; }
  .hub-accounts { flex-direction: row; align-items: center; justify-content: space-between; padding: 0 20px; gap: 10px; min-height: 64px; }
  .hub-accounts .hub-section-title { padding-bottom: 0; min-width: 0; overflow-wrap: anywhere; }
  .hub-accounts .hub-link { width: auto; flex: 0 1 auto; min-width: 0; }
  .hub-link-end { max-width: 14vw; }
}
@media (max-width: 355px) {
  .balance-amount { font-size: var(--type-money-total-size, 24px); }
  .metric-grid { gap: 6px; }
  .metric-amount { font-size: var(--type-body-size, 14px); }
}
</style>
