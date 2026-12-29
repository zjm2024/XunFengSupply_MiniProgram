<template>
  <view
    class="home-page"
    :class="{
      'is-large-screen': isLargeScreen,
      'home-page--integrated': currentTabLayout.integratedBackground,
    }"
  >
    <view
      class="home-status-area"
      :class="{ 'home-status-area--integrated': currentTabLayout.integratedBackground }"
    >
      <AppStatusBarSpacer />
    </view>

    <view class="home-layout">
      <view v-if="isLargeScreen" class="sidebar-container">
        <ResponsiveNav
          :active-tab="activeTab"
          :cart-count="cartCount"
          mode="sidebar"
          @change="selectTab"
        />
      </view>

      <view class="home-main">
        <HomeTopBar
          v-if="!currentTabLayout.topBarFollowsScroll"
          :active-tab="activeTab"
          :has-unread="hasUnread"
          :follow-scroll="false"
          @search="goToProductSearch"
          @messages="goToMessages"
          @settings="goToSettings"
        />

        <scroll-view
          class="home-scroll"
          :class="{
            'home-scroll--integrated': currentTabLayout.integratedBackground,
            'home-scroll--category': activeTab === 'category',
          }"
          :scroll-y="activeTab !== 'category'"
          :show-scrollbar="false"
          :enable-back-to-top="true"
          :scroll-top="tabScrollTop"
          @scroll="recordTabScroll"
        >
          <HomeTopBar
            v-if="currentTabLayout.topBarFollowsScroll"
            :active-tab="activeTab"
            :has-unread="hasUnread"
            :follow-scroll="true"
            @search="goToProductSearch"
            @messages="goToMessages"
            @settings="goToSettings"
          />
          <view class="tab-stage" :class="{ 'tab-stage--home': activeTab === 'home' }">
            <TabHome v-if="catalog"
              v-show="activeTab === 'home'"
              :active="activeTab === 'home'"
              @select-tab="selectTab"
            />
            <TabCategory v-if="catalog" v-show="activeTab === 'category'" :active="activeTab === 'category'" />
            <TabNews v-show="activeTab === 'news'" :active="activeTab === 'news'" />
            <TabCart v-if="catalog" v-show="activeTab === 'cart'" :active="activeTab === 'cart'" />
            <TabAccount ref="accountTab" v-show="activeTab === 'account'" :active="activeTab === 'account'" />
          </view>
        </scroll-view>
      </view>
    </view>

    <ResponsiveNav
      v-if="!isLargeScreen"
      :active-tab="activeTab"
      :cart-count="cartCount"
      mode="bottom"
      @change="selectTab"
    />
    <ConfirmHost />
  </view>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, nextTick, watch } from 'vue'
import { onShow, onResize } from '@dcloudio/uni-app'
import { navigator } from '@/app/navigation/navigator.js'
import { routes } from '@/app/config/routes.js'
import { notificationSessionReady } from '@/shared/services/notificationLifecycle.js'
import { useUserStore } from '@/shared/session/userStore.js'
import { useMessageStore } from '@/shared/model/messageStore.js'
import { useCart } from '@/shared/composables/useCart.js'
import AppStatusBarSpacer from '@/shared/ui/AppStatusBarSpacer/AppStatusBarSpacer.vue'
import ConfirmHost from '@/shared/ui/ConfirmPopup/ConfirmHost.vue'
import HomeTopBar from './components/HomeTopBar.vue'
import ResponsiveNav from './components/ResponsiveNav.vue'
import TabHome from './tabs/TabHome.vue'
import TabCategory from './tabs/TabCategory.vue'
import TabNews from './tabs/TabNews.vue'
import TabCart from './tabs/TabCart.vue'
import TabAccount from './tabs/TabAccount.vue'

const messageStore = useMessageStore()
const { cartStore, loadCart, loadBadge } = useCart({ autoSchedule: false })

const user = useUserStore()
const catalog = computed(() => user.hasPermission('PURCHASE_CATALOG'))
const activeTab = ref(catalog.value ? 'home' : 'account')
watch(catalog, allowed => {
  if (!allowed && activeTab.value !== 'news') activeTab.value = 'account'
})
const accountTab = ref(null)
const isLargeScreen = ref(false)
const hasUnread = computed(() => messageStore.hasUnread)
const cartCount = computed(() => cartStore.cartBadgeCount)

// 页面级头部策略：需要沉浸式体验的页面可让标题栏进入滚动容器。
const TAB_LAYOUT_CONFIG = Object.freeze({
  home: { topBarFollowsScroll: false, integratedBackground: false },
  category: { topBarFollowsScroll: false, integratedBackground: false },
  news: { topBarFollowsScroll: false, integratedBackground: false },
  cart: { topBarFollowsScroll: false, integratedBackground: false },
  account: { topBarFollowsScroll: true, integratedBackground: true },
})
const currentTabLayout = computed(() => TAB_LAYOUT_CONFIG[activeTab.value] || TAB_LAYOUT_CONFIG.home)

let resizeListener = null

function checkScreenSize() {
  // #ifdef H5
  // isLargeScreen.value = window.innerWidth >= 820
  // #endif

  // #ifdef MP-WEIXIN || APP-PLUS
  try {
    isLargeScreen.value = false
  } catch (_) {
    isLargeScreen.value = false
  }
  // #endif
}

const tabScrollPositions = { home: 0, category: 0, news: 0, cart: 0, account: 0 }
const tabScrollTop = ref(0)
let scrollGeneration = 0
let restoringScroll = false

function recordTabScroll(event) {
  if (restoringScroll || activeTab.value === 'category') return
  tabScrollPositions[activeTab.value] = Math.max(0, Number(event?.detail?.scrollTop) || 0)
}

/** 共享容器同步当前值后驱动目标值，代际阻止快速切换的旧恢复覆盖新Tab。 */
async function selectTab(tabKey) {
  if (!catalog.value && !['account','news'].includes(tabKey)) return
  if (!(tabKey in tabScrollPositions) || tabKey === activeTab.value) return
  const generation = ++scrollGeneration
  restoringScroll = true
  tabScrollTop.value = tabScrollPositions[activeTab.value]
  activeTab.value = tabKey
  await nextTick()
  if (generation !== scrollGeneration) return
  tabScrollTop.value = tabScrollPositions[tabKey]
  await nextTick()
  if (generation === scrollGeneration) restoringScroll = false
}

async function goToMessages() {
  await navigator.navigateTo(routes.content.messages())
}

async function goToProductSearch() {
  await navigator.navigateTo(routes.commerce.productList({ mode: 'search' }))
}

async function goToSettings() {
  await navigator.navigateTo(routes.account.settings())
}

onMounted(() => {
  checkScreenSize()
  // #ifdef H5
  resizeListener = checkScreenSize
  window.addEventListener('resize', resizeListener)
  // #endif
})

/** 消息与角标仍由原协调器判断是否到期，个人中心可提供同一批次的取数入口。 */
function refreshNavigation(readers) {
  notificationSessionReady(readers?.messages)
  if (!catalog.value) return
  const cartRefresh = activeTab.value === 'cart'
    ? loadCart({ silent: true })
    : loadBadge({ read: readers?.badge })
  cartRefresh.catch(() => {})
}

onShow(() => {
  if (activeTab.value === 'account' && accountTab.value) {
    accountTab.value.resumeDashboard(refreshNavigation)
    return
  }
  refreshNavigation()
})

// APP/小程序横竖屏旋转触发
onResize(() => {
  checkScreenSize()
})

onUnmounted(() => {
  // #ifdef H5
  if (resizeListener) window.removeEventListener('resize', resizeListener)
  // #endif
})
</script>

<style lang="scss" scoped>
.home-page {
  --home-bg: var(--surface-page, #F2F3F5);
  --home-bottom-nav-item-height: 48px;
  --home-bottom-nav-padding: 6px;
  --home-bottom-nav-height: calc(var(--home-bottom-nav-item-height) + var(--home-bottom-nav-padding) + var(--home-bottom-nav-padding));
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  color: var(--color-text-primary, #1b1c20);
  background: var(--home-bg);
}

.home-page.is-large-screen {
  --home-bottom-nav-height: 0px;
}

.home-layout,
.home-main {
  min-width: 0;
  min-height: 0;
}

.home-status-area {
  flex: none;
  background: var(--home-bg);
}

.home-status-area--integrated {
  background: var(--home-bg);
}

.home-layout {
  display: flex;
  flex: 1;
}

.sidebar-container {
  flex-shrink: 0;
  background: transparent;
}

.home-main {
  display: flex;
  flex: 1;
  flex-direction: column;
}

.home-scroll {
  flex: 1 1 0;
  height: 0;
  min-height: 0;
  box-sizing: border-box;
}

.home-scroll--integrated {
  background: var(--home-bg);
}

.home-scroll--category .tab-stage {
  height: 100%;
  min-height: 0;
  padding-bottom: 0;
}

.home-scroll--category :deep(.category-tab) {
  height: 100%;
  min-height: 0;
}

.tab-stage {
  width: 100%;
  min-height: 100%;
  padding-bottom: calc(var(--home-bottom-nav-height) + var(--page-safe-area-bottom, 0px));
  box-sizing: border-box;
  display: flex;
  justify-content: center;
}

.tab-stage--home {
  display: block;
  padding-bottom: 0;
}

@media screen and (min-width: 800px) {
  .home-layout {
    background: transparent;
  }

  .home-main {
    padding: 0;
    box-sizing: border-box;
  }

}
</style>
