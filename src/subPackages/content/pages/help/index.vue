<template>
  <AppPageShell>
    <template #header><AppHeader :title="t('content.titles.help')" :show-back="true" /></template>
    <template #content>
      <AppContent width-mode="standard" padding="12px var(--page-padding-x, 16px) 28px" :refresher-enabled="true" :refresher-triggered="refreshing" @refresherrefresh="refresh" @scrolltolower="loadMore">
        <view class="search-box">
          <AppIcon name="search" :size="18" />
          <input v-model="draftKeyword" class="search-input" :placeholder="t('content.help.search')" :placeholder-style="$inputPlaceholderStyle" maxlength="100" confirm-type="search" @confirm="search" />
          <AppButton size="sm" variant="ghost" @tap="search">{{ t('content.help.searchButton') }}</AppButton>
        </view>
        <view v-if="categoryError" class="section-error" @tap="loadSupporting">{{ categoryError }} · {{ t('content.help.retry') }}</view>
        <scroll-view scroll-x class="category-scroll">
          <view class="category-options">
            <view class="category-chip" :class="{ selected: categoryId === null }" @tap="selectCategory(null)">{{ t('content.help.all') }}</view>
            <view v-for="category in categories" :key="category.categoryId" class="category-chip" :class="{ selected: categoryId === category.categoryId }" @tap="selectCategory(category.categoryId)">{{ category.name }}<text class="category-count">{{ category.articleCount }}</text></view>
          </view>
        </scroll-view>
        <view class="kind-tabs">
          <view :class="{ active: kind === null }" @tap="selectKind(null)">{{ t('content.help.all') }}</view>
          <view :class="{ active: kind === 0 }" @tap="selectKind(0)">{{ t('content.help.questions') }}</view>
          <view :class="{ active: kind === 1 }" @tap="selectKind(1)">{{ t('content.help.guideTab') }}</view>
        </view>
        <AppPageState v-if="loading && !items.length" state="loading" compact />
        <AppPageState v-else-if="error && !items.length" state="error" :title="t('content.help.loadFailed')" :description="error" :action-text="t('common.retry')" compact @retry="reset" />
        <template v-else-if="items.length">
          <view class="article-list">
            <view v-for="item in items" :key="item.articleId" class="article-card" @tap="openArticle(item)">
              <view class="article-copy"><text class="article-title">{{ item.title }}</text><text v-if="item.summary" class="article-summary">{{ item.summary }}</text></view>
              <AppIcon name="profile-chevron-right" :size="16" color="#989BA5" />
            </view>
          </view>
          <AppLoadMore :status="loadMoreStatus" @retry="loadMore" />
        </template>
        <AppPageState v-else state="empty" :title="keyword ? t('content.help.noResults') : t('content.help.empty')" :description="keyword ? t('content.help.noResultsHint') : ''" compact />
        <view v-if="contactError" class="section-error" @tap="loadSupporting">{{ t('content.help.contactFailed') }} · {{ t('content.help.retry') }}</view>
        <view v-if="contact && (contact.phone || contact.email)" class="contact-section">
          <text class="section-title">{{ t('content.help.contact') }}</text>
          <view class="contact-card">
            <view v-if="contact.phone" class="contact-row" @tap="callService"><text>{{ t('content.help.phone') }}</text><text class="contact-value">{{ contact.phone }}</text></view>
            <view v-if="contact.email" class="contact-row" @tap="copyEmail"><text>{{ t('content.help.email') }}</text><text class="contact-value">{{ contact.email }}</text></view>
            <text v-if="serviceHours" class="service-hours">{{ serviceHours }}</text>
          </view>
        </view>
      </AppContent>
    </template>
  </AppPageShell>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { onShow, onHide, onUnload } from '@dcloudio/uni-app'
import { t, getLocale } from '@/shared/i18n/index.js'
import '@/subPackages/content/i18n/register.js'
import { useUserStore } from '@/shared/session/userStore.js'
import { navigator } from '@/app/navigation/navigator.js'
import { routes } from '@/app/config/routes.js'
import AppHeader from '@/shared/ui/AppHeader/AppHeader.vue'
import AppPageShell from '@/shared/ui/AppPageShell/AppPageShell.vue'
import AppContent from '@/shared/ui/AppContent/AppContent.vue'
import AppIcon from '@/shared/ui/AppIcon/AppIcon.vue'
import AppButton from '@/shared/ui/AppButton/AppButton.vue'
import AppPageState from '@/shared/ui/AppPageState/AppPageState.vue'
import AppLoadMore from '@/shared/ui/AppLoadMore/AppLoadMore.vue'
import { waitForPaginationResult, waitForRefreshAnimation } from '@/shared/utils/refreshAnimation.js'
import { getHelpArticles, getHelpCategories, getHelpContact } from '../../api/help.js'

const user = useUserStore()
const draftKeyword = ref(''), keyword = ref(''), categoryId = ref(null), kind = ref(null)
const categories = ref([]), items = ref([]), contact = ref(null)
const loading = ref(false), refreshing = ref(false), error = ref(''), categoryError = ref(''), contactError = ref('')
const page = ref(1), total = ref(0), pageError = ref(false)
let revision = 0, supportingRevision = 0, active = false, disposed = false
const identity = computed(() => JSON.stringify([user.isLoggedIn, user.userId, user.dealerId, user.permissions, getLocale()]))
const serviceHours = computed(() => getLocale() === 'en-US' ? contact.value?.serviceHoursEn || contact.value?.serviceHours : contact.value?.serviceHours)
const loadMoreStatus = computed(() => loading.value ? 'loading' : pageError.value ? 'error' : items.value.length >= total.value ? 'no-more' : 'idle')
const current = (generation, context) => !disposed && active && generation === revision && context === identity.value

async function loadSupporting() {
  const generation = ++supportingRevision, context = identity.value
  const results = await Promise.allSettled([getHelpCategories(), getHelpContact()])
  if (disposed || !active || generation !== supportingRevision || context !== identity.value) return
  if (results[0].status === 'fulfilled') { categories.value = results[0].value || []; categoryError.value = '' }
  else { categories.value = []; categoryError.value = results[0].reason?.message || t('content.help.loadFailed') }
  if (results[1].status === 'fulfilled') { contact.value = results[1].value; contactError.value = '' }
  else { contact.value = null; contactError.value = results[1].reason?.message || t('content.help.contactFailed') }
}
async function reset() {
  const generation = ++revision
  page.value = 1; items.value = []; total.value = 0; loading.value = false; error.value = ''; pageError.value = false
  await loadPage(1, generation)
}
async function loadPage(nextPage, generation = revision) {
  if (loading.value || !active || disposed) return
  const context = identity.value
  loading.value = true; pageError.value = false; error.value = ''
  try {
    const result = await waitForPaginationResult(getHelpArticles({ pageNum: nextPage, pageSize: 20, categoryId: categoryId.value, kind: kind.value, keyword: keyword.value }), nextPage > 1)
    if (!current(generation, context)) return
    items.value = nextPage === 1 ? result.items : [...items.value, ...result.items]
    total.value = result.totalCount; page.value = nextPage
  } catch (failure) {
    if (!current(generation, context)) return
    error.value = failure?.message || t('content.help.loadFailed'); pageError.value = nextPage > 1
  } finally { if (current(generation, context)) loading.value = false }
}
function loadMore() { if (!loading.value && items.value.length < total.value) return loadPage(page.value + 1) }
function search() { keyword.value = draftKeyword.value.trim(); reset() }
function selectCategory(value) { if (categoryId.value === value) return; categoryId.value = value; reset() }
function selectKind(value) { if (kind.value === value) return; kind.value = value; reset() }
function openArticle(item) { navigator.navigateTo(routes.content.helpDetail(item.articleId)) }
async function refresh() {
  if (refreshing.value) return
  const started = Date.now(); refreshing.value = true
  try { await Promise.all([reset(), loadSupporting()]) }
  finally { await waitForRefreshAnimation(started); refreshing.value = false }
}
function callService() { if (contact.value?.phone) uni.makePhoneCall({ phoneNumber: contact.value.phone, fail: () => uni.showToast({ title: t('content.help.phoneFailed'), icon: 'none' }) }) }
function copyEmail() { if (contact.value?.email) uni.setClipboardData({ data: contact.value.email, showToast: false, success: () => uni.showToast({ title: t('content.help.emailCopied'), icon: 'none' }), fail: () => uni.showToast({ title: t('content.help.copyFailed'), icon: 'none' }) }) }
watch(identity, () => { revision++; supportingRevision++; items.value = []; contact.value = null; categories.value = []; if (active && user.isLoggedIn) { reset(); loadSupporting() } })
onShow(() => { active = true; reset(); loadSupporting() })
onHide(() => { active = false; revision++; supportingRevision++; loading.value = false; refreshing.value = false })
onUnload(() => { disposed = true; active = false; revision++; supportingRevision++ })
</script>

<style scoped>
.search-box { display: flex; align-items: center; padding: 4px 4px 4px 14px; background: var(--glass-card-background, rgba(255,255,255,.78)); border-radius: 14px; }
.search-input { min-width: 0; flex: 1; margin-left: 10px; font-size: 14px; height: 40px; }
.category-scroll { width: 100%; margin-top: 16px; white-space: nowrap; }
.category-options { display: inline-flex; padding-bottom: 4px; }
.category-chip { display: inline-flex; align-items: center; padding: 9px 13px; margin-right: 8px; font-size: 13px; border-radius: 10px; background: var(--surface-muted, #ECEEF2); color: var(--text-secondary, #777F8D); }
.category-chip.selected { background: var(--primary-color, #D7192D); color: #fff; }
.category-count { margin-left: 6px; font-size: 11px; opacity: .8; }
.kind-tabs { display: flex; margin: 18px 0 14px; color: var(--text-secondary, #777F8D); font-size: 14px; }
.kind-tabs > view { padding: 8px 0; margin-right: 22px; border-bottom: 2px solid transparent; }
.kind-tabs > .active { color: var(--text-primary, #22262C); font-weight: 600; border-color: var(--primary-color, #D7192D); }
.article-card { display: flex; align-items: center; padding: 19px 16px; margin-bottom: 12px; border-radius: 16px; background: var(--glass-card-background, rgba(255,255,255,.78)); box-shadow: var(--glass-card-shadow, 0 4px 18px rgba(55,65,80,.04)); }
.article-copy { flex: 1; min-width: 0; margin-right: 14px; }
.article-title { display: block; color: var(--text-primary, #22262C); font-size: 15px; font-weight: 600; line-height: 1.6; overflow-wrap: anywhere; }
.article-summary { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; margin-top: 6px; color: var(--text-secondary, #777F8D); font-size: 13px; line-height: 1.6; }
.article-card:active { background: var(--surface-card, #fff); }
.contact-section { margin-top: 20px; }
.section-title { display: block; font-size: 16px; font-weight: 600; margin-bottom: 12px; }
.contact-card { padding: 4px 16px; border-radius: 16px; background: var(--glass-card-background, rgba(255,255,255,.78)); }
.contact-row { display: flex; justify-content: space-between; align-items: center; padding: 16px 0; font-size: 14px; }
.contact-row + .contact-row { border-top: 1px solid var(--divider-color, #ECEEF2); }
.contact-value { max-width: 68%; text-align: right; color: var(--primary-color, #D7192D); overflow-wrap: anywhere; margin-left: 12px; }
.service-hours { display: block; padding-bottom: 14px; color: var(--text-secondary, #777F8D); font-size: 12px; }
.section-error { padding: 14px 0; font-size: 13px; color: var(--primary-color, #D7192D); }
</style>
