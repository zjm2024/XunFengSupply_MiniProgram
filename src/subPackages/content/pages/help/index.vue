<template>
  <AppPageShell>
    <template #header>
      <AppHeader v-if="searchMode" :show-back="true" custom-back searchable v-model:search-value="draftKeyword" :search-placeholder="t('content.help.searchTopics')" :action-text="t('common.cancel')" @search="search" @clear-search="clearSearch" @action="cancelSearch" @back="cancelSearch" />
      <AppHeader v-else :title="t('content.titles.help')" :show-back="true" />
    </template>
    <template #content>
      <AppContent width-mode="standard" padding="12px var(--page-padding-x, 16px) 32px" :refresher-enabled="true" :refresher-triggered="refreshing" @refresherrefresh="refresh" @scrolltolower="loadMore">
        <view class="help-home">
          <view v-if="!searchMode" class="search-box">
            <AppIcon name="search" :size="18" color="#9099A9" />
            <input v-model="draftKeyword" class="search-input" :placeholder="t('content.help.searchTopics')" :placeholder-style="$inputPlaceholderStyle" maxlength="100" confirm-type="search" @confirm="search" />
            <AppButton v-if="draftKeyword.trim()" size="sm" variant="ghost" @tap="search">{{ t('content.help.searchButton') }}</AppButton>
          </view>
          <view v-if="!searchMode" class="help-section category-section">
            <view class="section-heading"><view class="section-marker" /><text class="section-title">{{ t('content.help.categories') }}</text></view>
            <view v-if="categoryError" class="section-error" @tap="loadSupporting">{{ categoryError }} · {{ t('content.help.retry') }}</view>
            <view v-else-if="categories.length" class="category-grid">
              <button v-for="category in categories" :key="category.categoryId" class="category-card" :class="{ selected: categoryId === category.categoryId }" :aria-pressed="categoryId === category.categoryId" @tap="selectCategory(categoryId === category.categoryId ? null : category.categoryId)">
                <AppIcon class="category-icon" :name="categoryPresentation(category).icon" :size="23" :stroke-width="1.5" />
                <view class="category-copy"><text class="category-name">{{ category.name }}</text><text class="category-hint">{{ categoryPresentation(category).hint }}</text></view>
              </button>
            </view>
          </view>
          <view v-if="hasFilter && !searchMode" class="filter-summary">
            <text class="filter-label">{{ activeCategoryName || t('content.help.searchResults') }}<text v-if="keyword"> · {{ keyword }}</text></text>
            <AppButton size="sm" variant="ghost" @tap="clearFilters">{{ t('content.help.viewAllArticles') }}</AppButton>
          </view>
          <text v-if="searchMode && keyword && !loading && !error" class="result-summary">{{ t('content.help.resultCount', { count: total }) }}</text>
          <AppPageState v-if="searchMode && !keyword" state="empty" :title="t('content.help.searchPrompt')" compact />
          <AppPageState v-else-if="loading && !items.length" state="loading" compact />
          <AppPageState v-else-if="error && !items.length" state="error" :title="t('content.help.loadFailed')" :description="error" :action-text="t('common.retry')" compact @retry="reset" />
          <template v-else-if="items.length">
            <view v-if="recommendedItems.length" class="help-section recommended-section">
              <view class="section-heading"><view class="section-marker" /><text class="section-title">{{ t('content.help.recommended') }}</text></view>
              <view class="article-panel">
                <button v-for="item in recommendedItems" :key="item.articleId" class="article-card" @tap="openArticle(item)">
                  <view class="article-copy"><text class="article-title"><text v-for="(part,index) in highlightText(item.title)" :key="index" :class="{ 'search-match': part.match }">{{ part.text }}</text></text><text v-if="item.summary" class="article-summary"><text v-for="(part,index) in highlightText(item.summary)" :key="index" :class="{ 'search-match': part.match }">{{ part.text }}</text></text></view>
                  <text class="article-kind">{{ t(item.kind === 1 ? 'content.help.guideTab' : 'content.help.questions') }}</text>
                  <AppIcon class="article-arrow" name="profile-chevron-right" :size="14" color="#C2C8D2" />
                </button>
              </view>
            </view>
            <view v-if="browseItems.length" class="help-section browse-section" :class="{ 'search-results': searchMode }">
              <view v-if="!searchMode" class="section-heading"><view class="section-marker" /><text class="section-title">{{ hasFilter ? t('content.help.searchResults') : t('content.help.browseArticles') }}</text></view>
              <view class="article-panel">
                <button v-for="item in browseItems" :key="item.articleId" class="article-card" @tap="openArticle(item)">
                  <view class="article-copy"><text class="article-title"><text v-for="(part,index) in highlightText(item.title)" :key="index" :class="{ 'search-match': part.match }">{{ part.text }}</text></text><text v-if="item.summary" class="article-summary"><text v-for="(part,index) in highlightText(item.summary)" :key="index" :class="{ 'search-match': part.match }">{{ part.text }}</text></text></view>
                  <AppIcon class="article-arrow" name="profile-chevron-right" :size="14" color="#C2C8D2" />
                </button>
              </view>
            </view>
            <AppLoadMore v-if="items.length < total || pageError || loading" :status="loadMoreStatus" @retry="loadMore" />
          </template>
          <AppPageState v-else state="empty" :title="hasFilter ? t('content.help.noResults') : t('content.help.empty')" :description="hasFilter ? t('content.help.noResultsHint') : ''" compact />
          <view v-if="!searchMode && contactError" class="section-error" @tap="loadSupporting">{{ t('content.help.contactFailed') }} · {{ t('content.help.retry') }}</view>
          <view v-if="!searchMode && contact && (contact.phone || contact.email)" class="help-section contact-section">
            <view class="section-heading"><view class="section-marker" /><text class="section-title">{{ t('content.help.contact') }}</text></view>
            <view class="article-panel contact-panel">
              <view v-if="contact.phone" class="contact-row" @tap="callService"><text>{{ t('content.help.phone') }}</text><text class="contact-value">{{ contact.phone }}</text></view>
              <view v-if="contact.email" class="contact-row" @tap="copyEmail"><text>{{ t('content.help.email') }}</text><text class="contact-value">{{ contact.email }}</text></view>
              <text v-if="serviceHours" class="service-hours">{{ serviceHours }}</text>
            </view>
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
const searchMode = ref(false)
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
  if (searchMode.value && !keyword.value) return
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
function search(value) {
  const next = typeof value === 'string' ? value : value?.detail?.value ?? draftKeyword.value
  const query = String(next || '').trim()
  if (!query) { if (searchMode.value) clearSearch(); return }
  draftKeyword.value = query; keyword.value = query
  categoryId.value = null; kind.value = null; searchMode.value = true
  reset()
}
function clearSearch() {
  draftKeyword.value = ''; keyword.value = ''; revision++
  items.value = []; total.value = 0; page.value = 1; loading.value = false; error.value = ''; pageError.value = false
}
function cancelSearch() { searchMode.value = false; clearFilters() }
function highlightText(value) {
  const text = String(value || ''), query = searchMode.value ? keyword.value : ''
  if (!query) return [{ text, match: false }]
  const lower = text.toLowerCase(), needle = query.toLowerCase(), result = []
  let offset = 0, index = lower.indexOf(needle)
  while (index >= 0) {
    if (index > offset) result.push({ text: text.slice(offset,index), match: false })
    result.push({ text: text.slice(index,index+query.length), match: true })
    offset = index + query.length; index = lower.indexOf(needle,offset)
  }
  if (offset < text.length) result.push({ text: text.slice(offset), match: false })
  return result.length ? result : [{ text, match: false }]
}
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
watch(identity, () => { searchMode.value = false; draftKeyword.value = ''; keyword.value = ''; categoryId.value = null; kind.value = null; revision++; supportingRevision++; items.value = []; contact.value = null; categories.value = []; if (active && user.isLoggedIn) { reset(); loadSupporting() } })
onShow(() => { active = true; reset(); loadSupporting() })
onHide(() => { active = false; revision++; supportingRevision++; loading.value = false; refreshing.value = false })
onUnload(() => { disposed = true; active = false; revision++; supportingRevision++ })

const hasFilter = computed(() => Boolean(keyword.value || categoryId.value !== null || kind.value !== null))
const activeCategoryName = computed(() => categories.value.find(item => item.categoryId === categoryId.value)?.name || '')
const recommendedItems = computed(() => hasFilter.value ? [] : items.value.filter(item => item.recommended === true).slice(0, 5))
const browseItems = computed(() => {
  const recommendedIds = new Set(recommendedItems.value.map(item => item.articleId))
  return items.value.filter(item => !recommendedIds.has(item.articleId))
})
function clearFilters() { searchMode.value = false; draftKeyword.value = ''; keyword.value = ''; categoryId.value = null; kind.value = null; reset() }
function categoryPresentation(category) {
  const name = String(category.name || '').toLowerCase()
  if (/订单|配送|order|delivery/.test(name)) return { icon: 'product', hint: t('content.help.categoryOrder') }
  if (/支付|充值|payment|top.up/.test(name)) return { icon: 'wallet', hint: t('content.help.categoryPayment') }
  if (/售后|退款|after.sale|refund/.test(name)) return { icon: 'shield-check', hint: t('content.help.categoryAfterSale') }
  if (/发票|invoice/.test(name)) return { icon: 'invoice', hint: t('content.help.categoryInvoice') }
  if (/账号|账户|权限|account|permission/.test(name)) return { icon: 'account', hint: t('content.help.categoryAccount') }
  return { icon: 'help', hint: t('content.help.articleCount', { count: category.articleCount || 0 }) }
}
</script>

<style scoped>
.help-home { padding-bottom: 8px; }
.search-box { display: flex; align-items: center; min-height: 44px; box-sizing: border-box; padding: 0 16px; border-radius: 999px; background: var(--glass-card-background, rgba(255,255,255,.8)); box-shadow: 0 4px 14px rgba(55,65,80,.025); }
.search-input { min-width: 0; flex: 1; height: 44px; margin-left: 12px; font-size: var(--type-body-size,14px); color: var(--text-primary,#202329); }
.search-box .app-button { margin-left: 4px; }
.help-section { margin-top: 26px; }
.section-heading { display: flex; align-items: center; min-height: 20px; margin-bottom: 12px; }
.section-marker { flex: 0 0 4px; width: 4px; height: 14px; border-radius: 2px; background: var(--primary-color,#D7192D); margin-right: 8px; }
.section-title { font-size: var(--type-body-size,14px); line-height: 20px; font-weight: 600; color: var(--text-primary,#202329); }
.category-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); grid-gap: 12px; }
.category-card { display: flex; align-items: center; width: 100%; min-width: 0; min-height: 76px; padding: 16px; margin: 0; box-sizing: border-box; border: 0; border-radius: 18px; background: var(--glass-card-background,rgba(255,255,255,.8)); color: var(--text-primary,#202329); text-align: left; line-height: 1.5; box-shadow: 0 4px 14px rgba(55,65,80,.025); }
.category-card::after,.article-card::after { border: 0; }
.category-card.selected { background: #FCEFF0; color: var(--primary-color,#D7192D); }
.category-icon { flex-shrink: 0; margin-right: 14px; }
.category-copy { min-width: 0; }
.category-name { display: block; font-size: var(--type-body-size,14px); line-height: 21px; overflow-wrap: anywhere; }
.category-hint { display: block; margin-top: 3px; font-size: var(--type-caption-size,12px); line-height: 18px; color: var(--text-secondary,#8A93A4); overflow-wrap: anywhere; }
.article-panel { overflow: hidden; border-radius: 18px; padding: 6px 0; background: var(--glass-card-background,rgba(255,255,255,.82)); box-shadow: 0 4px 14px rgba(55,65,80,.025); }
.article-card { display: flex; align-items: center; width: 100%; min-width: 0; min-height: 76px; padding: 16px; margin: 0; box-sizing: border-box; border: 0; border-radius: 0; background: transparent; color: var(--text-primary,#202329); text-align: left; line-height: 1.5; }
.article-copy { flex: 1; min-width: 0; }
.article-title { display: block; font-size: var(--type-body-size,14px); line-height: 22px; font-weight: 400; overflow-wrap: anywhere; }
.article-summary { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; margin-top: 3px; font-size: var(--type-caption-size,12px); line-height: 19px; color: var(--text-secondary,#8A93A4); }
.article-kind { flex-shrink: 0; max-width: 75px; margin-left: 12px; padding: 2px 5px; border-radius: 3px; color: var(--primary-color,#D7192D); background: #FDECEE; font-size: var(--type-caption-size, 12px); line-height: 16px; white-space: normal; overflow-wrap: anywhere; }
.article-arrow { flex-shrink: 0; margin-left: 12px; }
.article-card:active,.category-card:active { opacity: .78; }
.filter-summary { display: flex; align-items: center; justify-content: space-between; margin-top: 16px; }
.filter-label { min-width: 0; font-size: var(--type-body-small-size, 13px); color: var(--text-secondary,#8A93A4); overflow-wrap: anywhere; }
.contact-panel { padding: 0 16px; }
.contact-row { display: flex; justify-content: space-between; align-items: center; padding: 16px 0; font-size: var(--type-body-size, 14px); }
.contact-value { max-width: 68%; margin-left: 12px; text-align: right; color: var(--primary-color,#D7192D); overflow-wrap: anywhere; }
.service-hours { display: block; padding-bottom: 14px; color: var(--text-secondary,#8A93A4); font-size: var(--type-caption-size, 12px); }
.section-error { padding: 12px 0; font-size: var(--type-body-small-size, 13px); color: var(--primary-color,#D7192D); }
.result-summary { display: block; margin: 4px 4px 12px; font-size: var(--type-caption-size,12px); line-height: 20px; color: var(--text-secondary,#8A93A4); }
.search-results { margin-top: 0; }
.article-title text,.article-summary text { color: inherit; font-size: inherit; line-height: inherit; }
.article-title .search-match,.article-summary .search-match { color: var(--primary-color,#D7192D); font-weight: 600; }
</style>
