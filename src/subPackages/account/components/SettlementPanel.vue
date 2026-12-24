<template>
  <AppPageShell>
    <template #header>
      <AppHeader :title="tr('title')" :show-back="true" />
    </template>
    <template #content>
      <AppContent width-mode="standard" padding="12px var(--page-padding-x, 16px) 36px" :refresher-enabled="true"
        :refresher-triggered="refreshing" @refresherrefresh="refresh"
        @refresherrestore="restore" @refresherabort="restore">
        <view class="ledger">
          <view v-if="error" class="box empty">
            <text>{{ error }}</text>
            <button class="link" @tap="reload">{{ tr('retry') }}</button>
          </view>
          <view v-else-if="loading && !data" class="box empty">{{ tr('loading') }}</view>
          <template v-else-if="data">
            <view class="finance-panel balance">
              <text class="finance-meta">{{ tr('currentDebt') }}</text>
              <AmountText class="finance-summary-amount" :text="money(data.currentDebt)" />
              <view v-if="data.held" class="small">{{ tr('hold') }}</view>
              <template v-if="data.settlementNo">
                <view v-for="key in metrics" :key="key" class="line">
                  <text>{{ tr(key) }}</text>
                  <AmountText class="ledger-value" :text="money(data[key])" />
                </view>
              </template>
              <text v-else class="finance-meta">{{ tr('empty') }}</text>
            </view>
            <text v-if="data.bills?.length" class="finance-title history-title">{{ tr('history') }}</text>
            <view v-for="bill in data.bills" :key="bill.settlementNo" class="box">
              <view class="head">
                <AmountText class="statement-amount" :text="money(bill.amount)" />
                <text class="pill" :class="{ current: bill.current }">{{ tr(bill.current ? 'latest' : bill.activated ? 'past' : 'checking') }}</text>
              </view>
              <view class="line"><text>{{ tr('ref') }}</text><text selectable>{{ bill.settlementNo }}</text></view>
              <view class="line"><text>{{ tr('time') }}</text><text>{{ settlementTime(bill.settlementTime) }}</text></view>
            </view>
          </template>
        </view>
      </AppContent>
    </template>
  </AppPageShell>
</template>
<script setup>
import { ref, computed, watch, onMounted, onScopeDispose } from 'vue'
import { t } from '@/shared/i18n/index.js'
import { useUserStore } from '@/shared/session/userStore.js'
import { waitForRefreshAnimation } from '@/shared/utils/refreshAnimation.js'
import AmountText from '@/shared/ui/AmountText/AmountText.vue'
import AppHeader from '@/shared/ui/AppHeader/AppHeader.vue'
import AppContent from '@/shared/ui/AppContent/AppContent.vue'
import AppPageShell from '@/shared/ui/AppPageShell/AppPageShell.vue'
import '../i18n/settlement.js'
import { parseUtcToLocal } from '@/shared/utils/format.js'
import { formatFinanceAmount as money } from '../model/financeDisplay.js'
import { getCurrentSettlement } from '../api/settlement.js'

/** 结转统一按东八区展示，避免使用设备所在时区。 */
function settlementTime(value) {
  const utc = parseUtcToLocal(value)
  if (!Number.isFinite(utc.getTime())) return '—'
  return new Date(utc.getTime() + 8 * 3600000).toISOString().slice(0, 19).replace('T', ' ')
}

const user=useUserStore()
const tr=key=>t('settle.'+key)
const metrics = ['amount', 'cutoffDebt', 'difference', 'debtChange']
const data = ref(null), loading = ref(false), refreshing = ref(false)
const loadFailure = ref(null)
const error = computed(() => {
  const failure = loadFailure.value
  if (!failure) return ''
  return failure.message || (failure.messageKey ? t(failure.messageKey) : tr('fail'))
})
const canView=computed(()=>!!user.token && user.hasPermission('BALANCE_VIEW'))
const identity=()=>JSON.stringify([user.token,user.dealerId,user.userId,canView.value])
let epoch=0, disposed=false, hidden=false

async function reload(){
  if(disposed || hidden || loading.value) return
  if(!canView.value){ data.value=null;loadFailure.value={ messageKey: 'settle.denied' };return }
  const id=++epoch
  loading.value=true
  loadFailure.value=null
  try {
    const result=await getCurrentSettlement()
    if(id===epoch) data.value=result
  } catch(e){
    if(id===epoch){loadFailure.value=e || { messageKey: 'settle.fail' }; data.value=null}
  } finally{ if(id===epoch) loading.value=false }
}
async function refresh() {
  if (refreshing.value || loading.value) return
  const startedAt = Date.now()
  refreshing.value = true
  try { await reload() }
  finally { await waitForRefreshAnimation(startedAt); refreshing.value = false }
}

function restore() {
  if (!loading.value) refreshing.value = false
}

function suspend(){
  hidden=true
  epoch++
  loading.value=false
}
function resume(){ hidden=false }
// 账号切换也可能发生在后台，旧主体的金额和错误均不得保留。
watch(identity, () => {
  epoch++
  loading.value = false
  data.value = null
  loadFailure.value = null
  reload()
}, { flush: 'sync' })
onMounted(reload)
onScopeDispose(()=>{disposed=true;epoch++})
defineExpose({reload,suspend,resume})
</script>
<style lang="scss" scoped>
@import '../pages/finance-ui.scss';

.ledger { color: var(--type-body-color, #1b1c20); font-size: var(--type-body-size, 14px); line-height: 1.5; }
.box { background: var(--surface-card, #fff); border-radius: var(--radius-card, 16px); padding: 16px; margin-top: 12px; box-shadow: 0 4px 14px rgba(32, 53, 84, .035); }
.balance { @include finance-silver; border-radius: var(--radius-feature, 18px); }
.balance .finance-summary-amount { margin: 4px 0 12px; }
.head, .line, .empty { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 4px 12px; }
.statement-amount { font-size: var(--type-money-size, 18px); }
.history-title { @include finance-heading; margin-top: 20px; }
.line { margin-top: 10px; color: var(--type-secondary-color, #62666f); font-size: var(--type-body-small-size, 13px); overflow-wrap: anywhere; }
.line > :last-child { margin-left: auto; color: var(--type-body-color, #1b1c20); font-variant-numeric: tabular-nums; }
.balance .line { margin: 0; border-top: 1px solid #eff0f3; padding: 10px 0; }
.balance .line:last-child { padding-bottom: 0; }
.ledger-value { font-size: var(--type-label-size, 15px); font-weight: 600; }
.small, .pill { border-radius: 6px; font-size: var(--type-caption-size, 12px); padding: 3px 8px; background: #f3f5f8; color: #555c67; }
.small { background: #fff8eb; color: #8a5200; margin-bottom: 10px; }
.current { color: #ae1023; background: #fff1f2; }
.link { min-height: 44px; padding: 0 12px; margin: 0; font-size: var(--type-body-size, 14px); line-height: 44px; background: transparent; color: var(--color-brand, #d7192d); }
.link::after { border: 0; }
</style>
