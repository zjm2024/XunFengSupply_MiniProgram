<template>
  <AppPageShell>
    <template #header>
      <AppHeader class="account-icons-header" foreground-color="#000000" back-icon="profile-chevron-left" :title="t('account.titles.notifications')" :show-back="true" />
    </template>

    <template #content>
      <AppContent>
        <view class="notification-page">
          <view class="notification-hero">
            <view class="hero-icon">
              <AppIcon name="profile-notifications" :size="24" color="#000000" :stroke-width="1.8" />
            </view>
            <view class="hero-copy">
              <text class="hero-title">{{ t('account.notifications.title') }}</text>
              <text class="hero-desc">{{ t('account.notifications.intro') }}</text>
            </view>
          </view>

          <AppListGroup v-if="nativeApp" :title="t('account.notifications.systemTitle')">
            <AppListItem arrow-icon="profile-chevron-right" :label="systemPermission ? t('account.notifications.systemEnabled') : t('account.notifications.systemDisabled')" icon="notify-receive" @tap="openSystemSettings" />
          </AppListGroup>
          <AppListItem arrow-icon="profile-chevron-right" v-if="!loaded && !loadingSettings" :label="t('common.retry')" icon="about-check-updates" @tap="loadSettings" />
          <AppListGroup :title="t('account.notifications.receive')" :description="t('account.notifications.master')">
            <AppListItem arrow-icon="profile-chevron-right"
              :label="t('account.notifications.enabled')"
              :description="t('account.notifications.enabledHint')"
              icon="notify-receive"
              :clickable="false"
              :show-arrow="false"
            >
              <template #action>
                <switch :checked="settings.enabled" :disabled="switchesLocked" :color="switchesLocked ? '#C7C9CE' : '#D7192D'" @change="toggle('enabled', $event)" />
              </template>
            </AppListItem>
          </AppListGroup>

          <AppListGroup :title="t('account.notifications.business')" :description="t('account.notifications.businessHint')">
            <AppListItem arrow-icon="profile-chevron-right"
              v-for="item in businessItems"
              :key="item.key"
              :label="item.label"
              :description="item.description"
              :icon="item.icon"
              :clickable="false"
              :show-arrow="false"
              :disabled="categoriesLocked"
            >
              <template #action>
                <switch
                  :checked="settings[item.key]"
                  :disabled="categoriesLocked"
                  :color="categorySwitchColor"
                  @change="toggle(item.key, $event)"
                />
              </template>
            </AppListItem>
          </AppListGroup>

          <AppListGroup :title="t('account.notifications.platform')" :description="t('account.notifications.platformHint')">
            <AppListItem arrow-icon="profile-chevron-right"
              :label="t('account.notifications.announcement')"
              :description="t('account.notifications.announcementHint')"
              icon="notify-announcement"
              :clickable="false"
              :show-arrow="false"
              :disabled="categoriesLocked"
            >
              <template #action>
                <switch :checked="settings.announcement" :disabled="categoriesLocked" :color="categorySwitchColor" @change="toggle('announcement', $event)" />
              </template>
            </AppListItem>
          </AppListGroup>

          <view class="notification-note">
            <AppIcon name="notify-info" color="#000000" :size="16" :stroke-width="1.8" />
            <text>{{ t('account.notifications.note') }}</text>
          </view>
        </view>
      </AppContent>
    </template>
  </AppPageShell>
</template>

<script setup>
import { t } from '@/shared/i18n/index.js'
import '@/subPackages/account/i18n/register.js'
import { onShow } from '@dcloudio/uni-app'
import { computed, reactive, ref } from 'vue'
import AppPageShell from '@/shared/ui/AppPageShell/AppPageShell.vue'
import AppContent from '@/shared/ui/AppContent/AppContent.vue'
import AppHeader from '@/shared/ui/AppHeader/AppHeader.vue'
import AppIcon from '@/shared/ui/AppIcon/AppIcon.vue'
import AppListGroup from '@/shared/ui/AppListGroup/AppListGroup.vue'
import AppListItem from '@/shared/ui/AppListItem/AppListItem.vue'
import { getSystemNotificationPermission } from '@/shared/services/notificationLifecycle.js'
import { getNotificationSettings, loadNotificationSettings, persistNotificationSettings } from '@/shared/model/notificationSettings.js'

const settings = reactive(getNotificationSettings())
const saving = ref(false)
const loadingSettings = ref(false)
const nativeApp = ref(false)
const systemPermission = ref(false)
// #ifdef APP-PLUS
nativeApp.value = true
// #endif
const loaded = ref(false)
const switchesLocked = computed(() => !loaded.value || saving.value)
const categoriesLocked = computed(() => switchesLocked.value || !settings.enabled)
const categorySwitchColor = computed(() => categoriesLocked.value ? '#C7C9CE' : '#D7192D')

const businessItems = computed(() => [
  { key: 'order', label: t('account.notifications.order'), description: t('account.notifications.orderHint'), icon: 'notify-order' },
  { key: 'audit', label: t('account.notifications.audit'), description: t('account.notifications.auditHint'), icon: 'notify-approval' },
  { key: 'bill', label: t('account.notifications.bill'), description: t('account.notifications.billHint'), icon: 'notify-credit' },
  { key: 'afterSale', label: t('account.notifications.afterSale'), description: t('account.notifications.afterSaleHint'), icon: 'notify-after-sales' },
])

onShow(() => { systemPermission.value = getSystemNotificationPermission(); return loadSettings() })
async function loadSettings() {
  if (loadingSettings.value) return
  loadingSettings.value = true
  loaded.value = false
  try { Object.assign(settings, await loadNotificationSettings()); loaded.value = true }
  catch { uni.showToast({ title: t('account.notifications.loadFailed'), icon: 'none' }) }
  finally { loadingSettings.value = false }
}
function openSystemSettings() {
  // #ifdef APP-PLUS
  uni.openAppAuthorizeSetting?.({})
  // #endif
}

async function toggle(key, event) {
  if (saving.value || !loaded.value) return
  saving.value = true
  try { Object.assign(settings, await persistNotificationSettings({ ...settings, [key]: Boolean(event?.detail?.value) })) }
  catch { uni.showToast({ title: t('account.notifications.saveFailed'), icon: 'none' }) }
  finally { saving.value = false }
}
</script>

<style lang="scss" scoped>
.account-icons-header :deep(.app-back-button) { color: #000000; }
.notification-page {
  --icon-secondary: #000000;
  --icon-muted: #000000;
  display: grid;
  gap: 18px;
  padding: 10px 0 calc(28px + env(safe-area-inset-bottom));
}

.notification-hero {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 18px;
  border-radius: var(--radius-feature, 18px);
  background: var(--glass-card-background, #fff);
  box-shadow: var(--glass-card-shadow, 0 10px 28px rgba(55,65,80,.07));
  -webkit-backdrop-filter: blur(16px);
  backdrop-filter: blur(16px);
}

.hero-icon {
  display: grid;
  width: 48px;
  height: 48px;
  flex: 0 0 48px;
  place-items: center;
  border-radius: var(--radius-card, 14px);
  background: var(--bg-color, #f2f3f5);
}

.hero-copy { min-width: 0; }
.hero-title { display: block; color: #1B1F24; font-size: var(--type-section-title-size, 18px); font-weight: var(--font-weight-bold, 700); }
.hero-desc { display: block; margin-top: 5px; color: #747B85; font-size: var(--type-caption-size, 12px); line-height: 18px; }

.notification-note {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 12px 14px;
  border-radius: var(--radius-card, 14px);
  color: var(--text-secondary, #62666f);
  background: var(--surface-subtle, #f7f8fa);
  font-size: var(--type-caption-size, 12px);
  line-height: 18px;
}

.notification-note :deep(svg) { flex: 0 0 auto; margin-top: 1px; }
</style>
