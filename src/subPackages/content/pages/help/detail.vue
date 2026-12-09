<template>
  <AppPageShell>
    <template #header><AppHeader :title="t('content.help.detailTitle')" :show-back="true" /></template>
    <template #content>
      <AppContent width-mode="standard" padding="16px var(--page-padding-x, 16px) 28px" :refresher-enabled="true" :refresher-triggered="refreshing" @refresherrefresh="refresh">
        <AppPageState v-if="loading && !article" state="loading" compact />
        <AppPageState v-else-if="error" state="error" :title="t('content.help.loadFailed')" :description="error" :action-text="t('common.retry')" compact @retry="load" />
        <view v-else-if="article" class="article-body">
          <text class="article-title">{{ article.title }}</text>
          <text v-if="article.summary" class="article-summary">{{ article.summary }}</text>
          <text v-if="article.updatedAt || article.createdAt" class="article-time">{{ t('content.help.updated') }} {{ formatDate(article.updatedAt || article.createdAt) }}</text>
          <HelpRichText class="article-text" :html="article.contentHtml || ''" :text="article.content" :active="bodyActive" />
        </view>
      </AppContent>
    </template>
  </AppPageShell>
</template>
<script setup>
import { computed, ref, watch } from 'vue'
import { onLoad, onShow, onHide, onUnload } from '@dcloudio/uni-app'
import { t, getLocale } from '@/shared/i18n/index.js'
import '@/subPackages/content/i18n/register.js'
import { useUserStore } from '@/shared/session/userStore.js'
import AppHeader from '@/shared/ui/AppHeader/AppHeader.vue'
import AppPageShell from '@/shared/ui/AppPageShell/AppPageShell.vue'
import AppContent from '@/shared/ui/AppContent/AppContent.vue'
import HelpRichText from '../../components/HelpRichText.vue'
import AppPageState from '@/shared/ui/AppPageState/AppPageState.vue'
import { formatDate } from '@/shared/utils/format.js'
import { waitForRefreshAnimation } from '@/shared/utils/refreshAnimation.js'
import { getHelpDetail } from '../../api/help.js'
const user = useUserStore(), id = ref(0), article = ref(null), loading = ref(false), refreshing = ref(false), error = ref('')
const bodyActive = ref(false)
const identity = computed(() => JSON.stringify([user.isLoggedIn, user.userId, user.dealerId, user.permissions, getLocale()]))
let revision = 0, active = false, disposed = false
async function load() {
  const generation = ++revision, context = identity.value
  if (!id.value) { error.value = t('content.help.unavailable'); return }
  loading.value = true; error.value = ''; article.value = null
  try { const result = await getHelpDetail(id.value); if (!disposed && active && generation === revision && context === identity.value) article.value = result }
  catch (failure) { if (!disposed && active && generation === revision && context === identity.value) error.value = failure?.message || t('content.help.loadFailed') }
  finally { if (generation === revision) loading.value = false }
}
async function refresh() { if (refreshing.value) return; refreshing.value = true; const started = Date.now(); try { await load() } finally { await waitForRefreshAnimation(started); refreshing.value = false } }
onLoad(options => { const value = Number(options?.articleId); id.value = Number.isSafeInteger(value) && value > 0 ? value : 0 })
onShow(() => { bodyActive.value = true; active = true; load() })
onHide(() => { bodyActive.value = false; active = false; revision++; loading.value = false; refreshing.value = false })
onUnload(() => { bodyActive.value = false; disposed = true; revision++ })
watch(identity, () => { revision++; article.value = null; if (active && user.isLoggedIn) load() })
</script>
<style scoped>
.article-body { padding: 24px 20px; border-radius: 18px; background: var(--surface-card, #fff); }
.article-title { display: block; font-size: var(--type-page-title-size, 20px); font-weight: 700; line-height: 1.5; color: var(--text-primary, #22262C); overflow-wrap: anywhere; }
.article-summary { display: block; margin-top: 12px; font-size: var(--type-body-size, 14px); line-height: 1.7; color: var(--text-secondary, #777F8D); }
.article-time { display: block; margin-top: 12px; font-size: var(--type-caption-size, 12px); color: var(--text-secondary, #87909F); }
.article-text { min-width: 0; }
</style>
