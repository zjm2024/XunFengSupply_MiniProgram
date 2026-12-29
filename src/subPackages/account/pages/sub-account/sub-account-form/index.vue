<template>
  <AppPageShell>
    <template #header>
      <AppHeader :title="isEdit ? t('account.titles.editSubAccount') : t('account.titles.newSubAccount')" :show-back="true" @back="goBack" />
    </template>

    <template #content>
      <AppContent>
        <view class="form-container">
          <view class="form-card">
            <view class="form-group">
              <text class="form-label">{{ t('account.subAccountForm.username') }}<text class="required">*</text></text>
              <input :placeholder-style="$inputPlaceholderStyle"
                v-model="formData.username"
                class="form-input"
                :placeholder="t('account.subAccountForm.usernameRequired')"
                :disabled="isEdit || isReadOnly"
              />
            </view>

            <view v-if="!isEdit" class="form-group">
              <text class="form-label">{{ t('account.subAccountForm.password') }}<text class="required">*</text></text>
              <input :placeholder-style="$inputPlaceholderStyle"
                v-model="formData.password"
                class="form-input"
                type="password"
                :placeholder="t('account.subAccountForm.passwordRule')"
                maxlength="64"
                password
                :disabled="isReadOnly"
              />
            </view>

            <view class="form-group">
              <text class="form-label">{{ t('account.subAccountForm.realName') }}</text>
              <input :placeholder-style="$inputPlaceholderStyle"
                v-model="formData.realName"
                  class="form-input"
                  :placeholder="t('account.subAccountForm.realNamePlaceholder')"
                  :disabled="isReadOnly"
              />
            </view>

            <view class="form-group">
              <text class="form-label">{{ t('account.subAccountForm.mobile') }}</text>
              <input :placeholder-style="$inputPlaceholderStyle"
                v-model="formData.mobile"
                class="form-input"
                  type="number"
                  :placeholder="t('account.subAccountForm.mobilePlaceholder')"
                  :disabled="isReadOnly"
              />
            </view>

            <view v-if="isEdit" class="form-group">
              <text class="form-label">{{ t('account.subAccountForm.status') }}</text>
              <view class="status-toggle">
                <text :class="['toggle-text', { active: formData.status === 'active' }]">
                  {{ label(formData.status === 'active' ? 'enabled' : 'paused') }}
                </text>
                <switch
                  :checked="formData.status === 'active'"
                  color="#D7192D"
                  :disabled="isReadOnly || platformFrozen || !policy?.enabled"
                  @change="onStatusSwitchChange"
                />
              </view>
            </view>

            <view class="form-group">
              <text class="form-label">{{ t('account.subAccountForm.permissions') }}</text>
              <text v-if="platformFrozen || !policy?.enabled" class="frozen-tip">{{ label(platformFrozen ? 'frozen' : 'closed') }}</text>
              <view v-for="group in groups" :key="group.key" class="grant-block">
                <text class="form-label">{{ label(group.key) }} · {{ selectedCount(group) }}/{{ group.items.length }}</text>
                <checkbox-group :key="group.key + revision" class="permission-list" @change="onPermissionsChange($event, group)">
                  <label v-for="item in group.items" :key="item.code" class="permission-item"
                    :class="{ disabled: blocked(item.code) }">
                    <checkbox :value="item.code" :checked="formData.permissions.includes(item.code)"
                      :disabled="blocked(item.code)" color="#D7192D" />
                    <view>
                      <text class="permission-name">{{ label(item.name) }}</text>
                      <text class="permission-description">{{ label(item.name + 'Hint') }}</text>
                    </view>
                  </label>
                </checkbox-group>
                <view v-if="group.key === 'finance' && hasPay" class="grant-block">
                  <text class="form-label">{{ label('funds') }}</text>
                  <checkbox-group :key="'funds' + revision" class="permission-list" @change="changeAccounts">
                    <label v-for="account in policy.accounts" :key="account.id" class="permission-item">
                      <checkbox :value="account.id" :checked="funds.includes(account.id)" color="#D7192D"
                        :disabled="isReadOnly || (!mayAdd && !funds.includes(account.id))" />
                      <text class="permission-name">{{ account.name }} {{ account.isDefault ? label('defaultFund') : '' }}</text>
                    </label>
                  </checkbox-group>
                </view>
              </view>
            </view>
          </view>

          <!-- 底部按钮 -->
          <view class="bottom-actions">
            <text v-if="formError" class="form-error" role="alert">{{ formError }}</text>
            <button class="submit-btn" @click="submitForm" :disabled="submitting || isReadOnly">
              {{ submitting ? t('account.subAccountForm.submitting') : t('account.subAccountForm.confirm') }}
            </button>
          </view>
        </view>
      </AppContent>
    </template>
  </AppPageShell>
</template>

<script setup>
import { t } from '@/shared/i18n/index.js'
import '@/subPackages/account/i18n/register.js'
import { computed, ref, reactive } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import AppHeader from '@/shared/ui/AppHeader/AppHeader.vue'
import AppPageShell from '@/shared/ui/AppPageShell/AppPageShell.vue'
import AppContent from '@/shared/ui/AppContent/AppContent.vue'
import { createSubAccount, updateSubAccount, readStaff, getStaffPolicy } from '../../../api/subAccount.js'
import { staffGroups, staffLabels, missingGrants, dependentGrants, availableSeats, handoverText } from '@/shared/session/subAccountRights.js'
import { openAppDialog } from '@/shared/composables/useAppDialog.js'
import { useUserStore } from '@/shared/session/userStore.js'
import { navigator } from '@/app/navigation/navigator.js'
const submitting = ref(false)
const formError = ref('')
const userStore = useUserStore()
const ready = ref(false)
const policy = ref(null)
const platformFrozen = ref(false)
const funds = ref([])
const revision = ref(0)
const confirming = ref(false)
const isReadOnly = computed(() => !ready.value || userStore.isFrozen || submitting.value || confirming.value)

// 判断是否为编辑模式
const isEdit = ref(false)
const editingAccountId = ref(null)
const editingVersion = ref(null)
const editingShareVersion = ref(null)

const formData = reactive({
  username: '',
  password: '',
  realName: '',
  mobile: '',
  status: 'active',
  permissions: [],
})

const groups = Object.entries(staffGroups).map(([key, codes]) => ({
  key, items: Object.entries(codes).map(([code, name]) => ({ code, name })),
}))
const label = key => t('account.permissions.' + key)
const selectedCount = group => group.items.filter(item => formData.permissions.includes(item.code)).length
const describe = codes => codes.map(code => label(staffLabels[code])).join('、')
const hasPay = computed(() => formData.permissions.includes('COMBINATION_PAY_PARTICIPATE'))
const mayAdd = computed(() => policy.value?.enabled && !platformFrozen.value && formData.status === 'active')
const defaultId = computed(() => policy.value?.accounts.find(a => a.isDefault)?.id)
const blocked = code => isReadOnly.value || (!mayAdd.value && !formData.permissions.includes(code))
let initial

onLoad(async (params = {}) => {
  isEdit.value = !!params.accountId
  try {
    policy.value = await getStaffPolicy()
    if (!Number.isInteger(policy.value.maxCount) || !Number.isInteger(policy.value.used)) throw new Error(label('stale'))
    if (isEdit.value) {
      initial = await readStaff(params.accountId)
      if (!initial?.complete || initial.version == null || !initial.shareVersion
        || initial.permissions.some(code => !Object.prototype.hasOwnProperty.call(staffLabels, code))) throw new Error(label('stale'))
      editingAccountId.value = initial.id
      editingVersion.value = initial.version
      editingShareVersion.value = initial.shareVersion
      platformFrozen.value = initial.platformFrozen
      Object.assign(formData, { username: initial.username, realName: initial.realName, mobile: initial.phone,
        status: initial.status, permissions: initial.permissions.filter(code => Object.prototype.hasOwnProperty.call(staffLabels, code)) })
      funds.value = initial.fundAccountIds.filter(id => policy.value.accounts.some(a => a.id === id))
      if (formData.permissions.includes('CREDIT_PAY') && initial.creditAccountId !== defaultId.value) {
        formData.permissions = formData.permissions.filter(code => code !== 'CREDIT_PAY')
        formError.value = label('stale')
      }
    } else if (!availableSeats(policy.value)) {
      throw new Error(label(policy.value.enabled ? 'full' : 'closed'))
    }
    ready.value = true
  } catch (err) {
    formError.value = err.message || label('stale')
  }
})

async function confirmImpact(description) {
  confirming.value = true
  try {
    return await openAppDialog({ title: t('account.subAccountForm.permissions'), description,
      confirmText: t('common.confirm'), cancelText: t('common.cancel') })
  } finally {
    confirming.value = false
  }
}

async function onPermissionsChange(event, group) {
  if (isReadOnly.value) return
  const checked = event.detail.value || []
  const old = formData.permissions
  const code = group.items.find(item => checked.includes(item.code) !== old.includes(item.code))?.code
  revision.value++
  if (!code || blocked(code)) return
  formError.value = ''
  if (!old.includes(code)) {
    const missing = missingGrants([code]).filter(parent => !old.includes(parent))
    if (missing.length) formError.value = label('need') + ' ' + describe(missing)
    else if (code === 'CREDIT_PAY' && !funds.value.includes(defaultId.value)) formError.value = label('selectDefault')
    else formData.permissions = [...old, code]
  } else {
    const affected = dependentGrants(old, code)
    if (affected.length && !await confirmImpact(label('remove') + ' ' + describe(affected))) return
    formData.permissions = old.filter(key => key !== code && !affected.includes(key))
    if (!hasPay.value) funds.value = []
  }
  if (formError.value) uni.showToast({ title: formError.value, icon: 'none' })
}

async function changeAccounts(event) {
  if (isReadOnly.value) return
  const selected = event.detail.value || []
  revision.value++
  if (!selected.includes(defaultId.value) && formData.permissions.includes('CREDIT_PAY')) {
    if (!await confirmImpact(label('remove') + ' ' + label('Credit'))) return
    formData.permissions = formData.permissions.filter(code => code !== 'CREDIT_PAY')
  }
  funds.value = selected
  formError.value = ''
}

/**
 * 开关状态变更
 */
function onStatusSwitchChange(e) {
  if (isReadOnly.value) return
  formData.status = e.detail.value ? 'active' : 'inactive'
}

/**
 * 返回上一页
 */
function goBack() {
  navigator.back()
}

/**
 * 提交表单
 */
async function submitForm() {
  if (isReadOnly.value || submitting.value) return
  formError.value = ''
  // 表单校验
  if (!formData.username.trim()) {
    formError.value = t('account.subAccountForm.usernameRequired')
    return
  }

  if (!isEdit.value && (formData.username.trim().length < 3 || formData.username.trim().length > 50)) {
    formError.value = t('account.subAccountForm.usernameRule')
    return
  }
  if (!isEdit.value && (formData.password.length < 8 || formData.password.length > 64
    || !/[A-Za-z]/.test(formData.password) || !/[0-9]/.test(formData.password))) {
    formError.value = t('account.subAccountForm.passwordRule')
    return
  }

  const missing = missingGrants(formData.permissions)
  if (missing.length) formError.value = label('need') + ' ' + describe(missing)
  if (hasPay.value && !funds.value.length) formError.value = label('funds')
  const creditAccountId = formData.permissions.includes('CREDIT_PAY') ? defaultId.value : null
  if (creditAccountId && !funds.value.includes(creditAccountId)) formError.value = label('selectDefault')
  if (formError.value) return
  const confirmClear = !!initial?.permissions.length && !formData.permissions.length
  const warnings = []
  const original = initial?.permissions || []
  const added = formData.permissions.filter(code => !original.includes(code))
  const removed = original.filter(code => !formData.permissions.includes(code))
  if (added.length) warnings.push(label('addReview') + ' ' + describe(added))
  if (removed.length) warnings.push(label('revokeReview') + ' ' + describe(removed))
  if (hasPay.value) warnings.push(label('funds') + ' ' + policy.value.accounts.filter(row => funds.value.includes(row.id)).map(row => row.name).join('、'))
  if (initial?.status === 'inactive' && formData.status === 'active') warnings.push(label('restoreReview') + ' ' + (describe(formData.permissions) || label('none')))
  if (confirmClear) warnings.push(label('clear'))
  if (initial?.status === 'active' && formData.status !== 'active') warnings.push(label('pause'), handoverText(t, initial))
  if (warnings.length && !await confirmImpact(warnings.join('\n'))) return

  submitting.value = true
  try {
    if (isEdit.value) {
        await updateSubAccount({
          subAccountId: editingAccountId.value,
          expectedVersion: editingVersion.value,
          expectedShareVersion: editingShareVersion.value,
          realName: formData.realName.trim() || null,
          mobile: formData.mobile.trim() || null,
          permissions: formData.permissions, active: formData.status === 'active',
          confirmClear, fundAccountIds: funds.value, creditAccountId,
        })
      uni.showToast({ title: t('account.subAccountForm.saved'), icon: 'success' })
    } else {
      // 创建模式
      await createSubAccount({
        username: formData.username.trim(),
        password: formData.password,
        realName: formData.realName.trim() || null,
        mobile: formData.mobile.trim() || null,
        permissions: formData.permissions, fundAccountIds: funds.value, creditAccountId,
      })
      uni.showToast({ title: t('account.subAccountForm.created'), icon: 'success' })
    }
    ready.value = false
    setTimeout(() => {
      navigator.back()
    }, 1000)
  } catch (err) {
    formError.value = err.message || t('account.subAccountForm.failed')
  } finally {
    submitting.value = false
  }
}
</script>

<style lang="scss" scoped>

.form-card {
  background: var(--glass-card-background, rgba(255,255,255,.74));
  border-radius: var(--radius-card, 14px);
  padding: var(--module-padding, 16px);
  box-shadow: var(--glass-card-shadow, 0 10px 28px rgba(55,65,80,.07));
  -webkit-backdrop-filter: blur(16px);
  backdrop-filter: blur(16px);
}

.form-group {
  margin-bottom: 16px;

  &:last-child {
    margin-bottom: 0;
  }
}

.form-label {
  display: block;
  font-size: var(--type-body-size, 14px);
  color: #111216;
  margin-bottom: 8px;
  font-weight: var(--font-weight-medium, 500);
}

.required {
  color: #D7192D;
}

.form-input {
  height: 44px;
  padding: 0 12px;
  border: 1px solid #DEDFE3;
  border-radius: 8px;
  font-size: var(--type-body-size, 14px);
  background: white;

  &:focus {
    border-color: #D7192D;
  }

  &[disabled] {
    background: #F7F7F8;
    color: #999;
  }
}

.status-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 44px;
}

.grant-block { margin-top: 16px; }
.permission-list {
  display: grid;
  gap: 10px;
}

.permission-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px;
  border: 0;
  border-radius: 8px;
  background: rgba(255,255,255,.58);
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);

  &.disabled { background: #f5f6f8; color: #616570; }
}

.permission-name,
.permission-description {
  display: block;
}

.permission-name { color: #111216; font-size: var(--type-body-size, 14px); }
.permission-description { margin-top: 2px; color: #777A82; font-size: var(--type-caption-size, 12px); }
.frozen-tip { display: block; margin-top: 8px; color: #B76500; font-size: var(--type-caption-size, 12px); }

.toggle-text {
  font-size: var(--type-body-size, 14px);
  color: #5E626B;

  &.active {
    color: #059669;
  }
}

.bottom-actions {
  margin-top: 24px;
  padding: 0;
}

.form-error {
  display: block;
  margin-bottom: 12px;
  padding: 12px 14px;
  border-radius: 10px;
  color: #B42318;
  background: #FFF1F0;
  font-size: var(--type-body-small-size, 13px);
  line-height: 21px;
  white-space: normal;
  overflow-wrap: anywhere;
}

.submit-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 48px;
  background: #D7192D;
  border-radius: 12px;
  color: white;
  font-size: var(--type-card-title-size, 16px);
  font-weight: 600;
  border: none;

  &:active:not([disabled]) {
    opacity: 0.85;
  }
}

/* 卡片表面统一：外轮廓无描边，状态继续由图标、文字和内容表达。 */
.form-card {
  border: 0 !important;
  background: var(--glass-card-background, rgba(255,255,255,.74)) !important;
  box-shadow: var(--glass-card-shadow, 0 10px 28px rgba(55,65,80,.07));
  -webkit-backdrop-filter: var(--glass-card-blur, blur(16px));
  backdrop-filter: var(--glass-card-blur, blur(16px));
}
</style>
