<template>
  <AppPageShell>
    <template #header>
      <app-header :title="t('content.titles.manual')" :show-back="true" />
    </template>

    <template #content>
      <AppContent
        :refresher-enabled="true"
        :refresher-triggered="isRefreshing"
        @refresherrefresh="handleRefresh"
        @refresherrestore="handleRefresherRestore"
        @refresherabort="handleRefresherRestore"
        @scrolltolower="handleLoadMore"
      >
        <view class="manual-page">
          <scroll-view v-if="categories.length > 1" class="category-tabs" scroll-x>
            <view class="category-tabs-inner">
              <button
                v-for="category in categories"
                :key="category.id"
                class="category-btn"
                :class="{ 'is-active': selectedCategoryId === category.id }"
                @click="selectCategory(category.id)"
              >{{ category.title }}</button>
            </view>
          </scroll-view>

          <AppPageState
            :state="pageStatus.status.value"
            :has-stale-content="pageStatus.hasStaleContent.value"
            icon-type="product"
            :action-text="t('content.manual.reload')"
            :fullscreen="false"
            @retry="handleRetry"
          >
            <view class="manual-list">
              <view
                v-for="item in manuals"
                :key="item.id"
                class="manual-item"
                hover-class="card--pressed"
                @click="preview(item)"
              >
                <AppProductImage class="manual-cover" :src="item.coverUrl" mode="aspectFill" lazy-load :fallback-icon-size="28" />
                <view class="manual-copy">
                  <text class="manual-title">{{ item.title }}</text>
                  <text class="manual-meta">{{ item.date ? t('content.manual.updated', { date: item.date }) : t('content.manual.noDate') }}</text>
                  <text v-if="item.fileUrl" class="manual-file-hint">{{ t('content.manual.online') }}</text>
                </view>
                <AppIcon name="chevron-right" :size="18" class="manual-arrow" />
              </view>
              <AppLoadMore
                class="manual-pagination"
                v-if="manuals.length"
                :status="pageStatus.isLoadingMore.value
                  ? 'loading'
                  : (pageStatus.isError.value && pageStatus.hasStaleContent.value
                    ? 'error'
                    : (!pageStatus.hasMore.value ? 'no-more' : 'idle'))"
                @retry="handleLoadMore"
              />
            </view>
            
          </AppPageState>
        </view>
      </AppContent>
    </template>
  </AppPageShell>
</template>

<script setup>
import { t } from '@/shared/i18n/index.js'
import '@/subPackages/content/i18n/register.js'
import { computed, onMounted, ref } from 'vue'
import appHeader from '@/shared/ui/AppHeader/AppHeader.vue'
import AppPageShell from '@/shared/ui/AppPageShell/AppPageShell.vue'
import AppContent from '@/shared/ui/AppContent/AppContent.vue'
import AppPageState from '@/shared/ui/AppPageState/AppPageState.vue'
import AppIcon from '@/shared/ui/AppIcon/AppIcon.vue'
import AppProductImage from '@/shared/ui/AppProductImage/AppProductImage.vue'
import AppLoadMore from '@/shared/ui/AppLoadMore/AppLoadMore.vue'
import { usePageState } from '@/shared/composables/usePageState.js'
import { getManualCategories, getManualList } from '../../api/manual.js'
import { navigator } from '@/app/navigation/navigator.js'
import { routes } from '@/app/config/routes.js'
import { waitForRefreshAnimation } from '@/shared/utils/refreshAnimation.js'

const ROOT_CATEGORY_ID = 'd244l5QtSn'
const categoryTree = ref([])
const selectedCategoryId = ref(ROOT_CATEGORY_ID)
const isRefreshing = ref(false)

const categories = computed(() => [
  { id: ROOT_CATEGORY_ID, title: t('content.manual.all') },
  ...categoryTree.value,
])

const pageStatus = usePageState(async ({ page = 1, pageSize = 10 } = {}) => {
  const result = await getManualList({
    categoryId: selectedCategoryId.value,
    pageNum: page,
    pageSize,
  })
  const items = Array.isArray(result?.items) ? result.items : []
  return items
}, { autoLoad: false, pageSize: 10 })

const manuals = computed(() => Array.isArray(pageStatus.data.value) ? pageStatus.data.value : [])

onMounted(loadPage)

async function loadPage() {
  try {
    const categoryResult = await getManualCategories()
    const rootChildren = Array.isArray(categoryResult?.root?.children)
      ? categoryResult.root.children
      : []
    const categories = Array.isArray(categoryResult?.categories)
      ? categoryResult.categories
      : []
    categoryTree.value = categories.length > 0 ? categories : rootChildren
    await pageStatus.refresh()
  } catch (error) {
    console.error('[Manual] 产品手册加载失败:', error)
    pageStatus.setError(error)
  }
}

// 封面由公共图片组件按可见区下载和缓存，不再提前排入整页图片。

async function selectCategory(categoryId) {
  if (categoryId === selectedCategoryId.value) return
  selectedCategoryId.value = categoryId
  pageStatus.reset()
  await pageStatus.refresh()
}

function handleLoadMore() {
  pageStatus.loadMore()
}

async function handleRefresh() {
  if (isRefreshing.value) return
  const startedAt = Date.now()
  isRefreshing.value = true
  try {
    await pageStatus.refresh()
  } finally {
    await waitForRefreshAnimation(startedAt)
    isRefreshing.value = false
  }
}

function handleRefresherRestore() {
  if (!pageStatus.isRefreshing.value) isRefreshing.value = false
}

function handleRetry() {
  loadPage()
}

async function preview(item) {
  if (item?.id) await navigator.navigateTo(routes.content.manualPreview(item.id))
}
</script>

<style lang="scss" scoped>
.manual-page { width: 100%; max-width: 1120px; margin: 0 auto; padding: 12px 0 calc(30px + env(safe-area-inset-bottom)); box-sizing: border-box; }
.category-tabs { width: 100%; margin-bottom: 14px; white-space: nowrap; }
.category-tabs-inner { display: flex; gap: 8px; width: max-content; }
.category-btn { min-height:var(--list-action-height,32px);padding:0 12px;border:1px solid #E5E6EB;border-radius:var(--list-action-radius,8px); color: #666A73; background: #FFF; font-size:var(--list-action-font-size,12px);line-height: 30px; }
.category-btn::after { border: 0; }
.category-btn.is-active { border-color: #D7192D; color: #FFF; background: #D7192D; font-weight: var(--font-weight-bold, 700); }
.manual-list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.manual-item { display: flex; min-width: 0; align-items: center; gap: 16px; padding: 14px; border-radius: var(--radius-feature, 18px); background: var(--surface-card, #FFF); }
.manual-cover { width: 84px; height: 114px; flex: 0 0 84px; overflow: hidden; border-radius: var(--radius-control, 10px); background: #F1F3F6; }
.manual-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; }
.manual-title { display: -webkit-box; overflow: hidden; color: #17191E; font-size: var(--type-card-title-size, 16px); font-weight: var(--font-weight-bold, 700); line-height: 1.45; overflow-wrap: anywhere; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.manual-meta, .manual-file-hint { margin-top: 7px; color: #9699A1; font-size: var(--type-caption-size, 12px); }
.manual-file-hint { color: #D7192D; }
.manual-arrow { flex: 0 0 auto; color: #A0A3AA; }
.list-status { padding: 8px 0; color: #9A9CA3; font-size: var(--type-caption-size, 12px); text-align: center; }
.state-box { display: flex; min-height: 300px; align-items: center; justify-content: center; flex-direction: column; gap: 9px; color: #94979F; font-size: var(--type-caption-size, 12px); }
.state-title { color: #454850; font-size: var(--type-card-title-size, 16px); font-weight: var(--font-weight-bold, 700); }

.manual-pagination { grid-column: 1 / -1; }
@media (min-width: 700px) { .manual-list { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; } }
@media (max-width: 699px) {
  .manual-item { gap: 14px; padding: 12px; }
  .manual-cover { width: 72px; height: 98px; flex-basis: 72px; }
}
.card--pressed { opacity: .9; }


@supports not (gap: 1px) {
.state-box > * + * { margin-top: 9px; }
.category-tabs-inner > * + * { margin-left: 8px; }
}
</style>
