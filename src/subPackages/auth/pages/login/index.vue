<!--
  经销商登录页（分包：authSub）
  安全策略：首次不展示验证码；凭证输错一次后，由服务端强制启用滑块拼图验证。
-->
<template>
  <AppPageShell style="--surface-page: #fff">
    <template #header>
      <AppStatusBarSpacer />
    </template>
    <template #content>
      <AppContent padding="0">
        <view class="login-page">
          <view class="login-main">
            <view class="brand-block">
              <image class="brand-logo" src="/static/images/logo.png" mode="aspectFit" />
              <text class="brand-title">薰风云订货</text>

            </view>

            <view class="login-card">
              <view class="card-heading">
                <text class="card-title">{{ t('auth.login.title') }}</text>
                <text class="card-caption">{{ t('auth.login.caption') }}</text>
              </view>

              <view class="form-field">
                <text class="field-label">{{ t('auth.login.account') }}</text>
                <view class="field-control" :class="{ focused: focusedField === 'account' }">
                  <AppIcon name="user" :size="20" color="#5E626B" />
                  <input :placeholder-style="$inputPlaceholderStyle + ';color:#62666F'"
                    v-model="account"
                    class="field-input"
                    type="text"
                    :placeholder="t('auth.login.accountPlaceholder')"
                    maxlength="50"
                    confirm-type="next"

                    @focus="focusedField = 'account'"
                    @blur="handleAccountBlur"
                  />
                </view>
              </view>

              <view class="form-field">
                <text class="field-label">{{ t('auth.login.password') }}</text>
                <view class="field-control" :class="{ focused: focusedField === 'password' }">
                  <AppIcon name="lock" :size="20" color="#5E626B" />
                  <input :placeholder-style="$inputPlaceholderStyle + ';color:#62666F'"
                    v-model="password"
                    class="field-input"
                    :type="showPassword ? 'text' : 'password'"
                    :placeholder="t('auth.login.passwordPlaceholder')"
                    maxlength="64"
                    confirm-type="done"

                    @focus="focusedField = 'password'"
                    @blur="focusedField = ''"
                    @confirm="handleLogin"
                  />
                   <view
                     class="icon-action password-toggle"
                     :aria-label="showPassword ? t('auth.login.hidePassword') : t('auth.login.showPassword')"
                     @click.stop="togglePassword"
                   >
                     <AppIcon
                       :name="showPassword ? 'eye-off' : 'eye'"
                       :size="24"
                       color="#26282D"
                     />
                   </view>
                 </view>
               </view>

              <view v-if="formError" class="form-error" role="alert">
                <AppIcon name="alert-circle" :size="18" color="#B42318" />
                <text>{{ formErrorText }}</text>
              </view>

              <view class="agreement-row" @click="agreeProtocol = !agreeProtocol">
                <view class="checkbox" :class="{ checked: agreeProtocol }">
                  <AppIcon v-if="agreeProtocol" name="check" :size="14" color="#FFFFFF" :stroke-width="2.5" />
                </view>
                <text class="agreement-text">
                  {{ t('auth.login.agreementLead') }}
                  <text class="agreement-link" @click.stop="openAgreement('user')">{{ t('auth.login.userAgreement') }}</text>
                  {{ t('auth.login.agreementAnd') }}
                  <text class="agreement-link" @click.stop="openAgreement('privacy')">{{ t('auth.login.privacy') }}</text>
                </text>
              </view>

              <button
                class="login-button button-center"
                :hover-class="canLogin && !logging ? 'login-button--pressed' : 'none'"
                :hover-start-time="0"
                :hover-stay-time="90"
                :disabled="!canLogin || logging"
                @click="handleLogin"
              >
                 {{ loginButtonText }}
              </button>


              <view class="auth-entries">
                <button class="auth-entry" @click="goToApplySign"><AppIcon name="users" :size="20" color="#626977" /><text>{{ t('auth.login.applyEntry') }}</text><AppIcon name="chevron-right" :size="18" color="#8A919C" /></button>
                <button class="auth-entry" @click="goToApplicationProgress"><AppIcon name="search" :size="20" color="#626977" /><text>{{ t('auth.login.progressEntry') }}</text><AppIcon name="chevron-right" :size="18" color="#8A919C" /></button>
              </view>
            </view>
          </view>

          <text class="security-note">{{ t('auth.login.securityNote') }}</text>
         </view>
       </AppContent>

       <view
         v-if="showCaptchaModal"
         class="captcha-modal-mask"
         @click.self="closeCaptchaModal"
       >
         <view class="captcha-modal" @click.stop>
           <view class="captcha-modal__header">
             <view class="captcha-modal__heading">
               <text class="captcha-modal__title">{{ t('auth.login.verification') }}</text>
             </view>
             <view
               class="captcha-modal__close"
               hover-class="captcha-modal__close--pressed"
               :aria-label="t('auth.login.closeVerification')"
               @click="closeCaptchaModal"
             >
               <AppIcon name="close" :size="24" color="#5E626B" />
             </view>
           </view>

           <LoginSliderCaptcha
             :challenge="captchaChallenge"
             :loading="captchaLoading"
             :verifying="captchaVerifying"
             :verified="captchaVerified"
             :error-text="captchaErrorText"
             @refresh="refreshCaptcha"
             @verify="verifyCaptcha"
           />

         </view>
       </view>
     </template>
  </AppPageShell>
</template>

<script setup>
import { prepareDeviceActivation, rememberDeviceLogin, reconcileDeviceActivation } from '@/shared/session/device/deviceSession.js'
import { computed, ref, watch } from 'vue'
import { t } from '@/shared/i18n/index.js'
import { AppError, ErrorKind } from '@/shared/api/appError.js'
import '../../i18n/register.js'
import { onBackPress, onLoad } from '@dcloudio/uni-app'
import { getLoginCaptcha, login, verifyLoginCaptcha } from '../../api/auth.js'
import { useUserStore } from '@/shared/session/userStore.js'
import { navigator } from '@/app/navigation/navigator.js'
import { routes, sanitizeRedirect } from '@/app/config/routes.js'
import AppPageShell from '@/shared/ui/AppPageShell/AppPageShell.vue'
import AppContent from '@/shared/ui/AppContent/AppContent.vue'
import AppIcon from '../../../../shared/ui/AppIcon/AppIcon.vue'
import AppStatusBarSpacer from '../../../../shared/ui/AppStatusBarSpacer/AppStatusBarSpacer.vue'
import LoginSliderCaptcha from '../../components/LoginSliderCaptcha.vue'

const CAPTCHA_ERRORS = new Set([
  'DEALER_LOGIN_CAPTCHA_REQUIRED',
  'DEALER_LOGIN_CAPTCHA_INVALID',
  'DEALER_LOGIN_CAPTCHA_EXPIRED',
])

const userStore = useUserStore()
// 登录初始为空；仅允许显式的账号导航参数预填账号。
const account = ref('')
const password = ref('')
const showPassword = ref(false)
const agreeProtocol = ref(false)
const logging = ref(false)
const focusedField = ref('')
const formError = ref('')
const formErrorText = computed(() => displayError(formError.value))
const redirectTarget = ref(null)

onLoad((options) => {
  if (options?.account) account.value = String(options.account).slice(0, 50)
  if (options?.redirect) {
    redirectTarget.value = sanitizeRedirect(options.redirect)
  }
})

const captchaRequired = ref(false)
const captchaLoading = ref(false)
const captchaVerifying = ref(false)
const captchaVerified = ref(false)
const captchaChallenge = ref(null)
const captchaToken = ref('')
const captchaError = ref('')
const captchaErrorText = computed(() => displayError(captchaError.value))

/** 本地校验保存 key，远端拒绝保留原错误对象；切换语言不清输入或重提登录。 */
function displayError(value) {
  if (value?.key) return t(value.key)
  if (value?.message) return value.message
  return typeof value === 'string' ? value : ''
}
const captchaUsername = ref('')
const showCaptchaModal = ref(false)
const loginAfterVerification = ref(false)


const canLogin = computed(() => {
  const hasCredentials = Boolean(account.value.trim() && password.value)
  return hasCredentials && agreeProtocol.value
})

const loginButtonText = computed(() => {
  if (logging.value) return t('auth.login.signingIn')
  return t('auth.login.signIn')
})

watch(account, (value) => {
  if (!captchaRequired.value || !captchaUsername.value) return
  if (value.trim() === captchaUsername.value) return

  captchaRequired.value = false
  captchaUsername.value = ''
  resetCaptchaVerification()
  showCaptchaModal.value = false
  formError.value = ''
})

onBackPress(() => {
  if (!showCaptchaModal.value) return false
  closeCaptchaModal()
  return true
})

async function handleAccountBlur() {
  focusedField.value = ''
  // 验证码只应在用户点击图片/刷新链接、或登录失败需要新验证码时才刷新
  // 不在账号失焦时自动刷新，避免用户输入验证码过程中被打断
}

function togglePassword() {
  showPassword.value = !showPassword.value
}

function closeCaptchaModal() {
  loginAfterVerification.value = false
  // 关闭只影响弹框显示，不清空服务端挑战、验证结果或安全校验要求。
  showCaptchaModal.value = false
}

function resetCaptchaVerification() {
  // 验证码与验证令牌均为一次性数据。密码再次错误后必须彻底废弃，
  // 防止后续请求重复提交已经被服务端消费的旧 token。
  captchaChallenge.value = null
  captchaToken.value = ''
  captchaVerified.value = false
  captchaError.value = ''
}

async function openCaptchaModal() {
  const username = account.value.trim()
  if (!username) {
    formError.value = { key: 'auth.login.accountRequired' }
    return
  }

  showCaptchaModal.value = true
  // 进入验证码流程后，页面只保留验证码状态入口，避免旧错误与弹框提示重复。
  formError.value = ''
  if (!captchaVerified.value && !captchaChallenge.value && !captchaLoading.value) {
    await refreshCaptcha()
  }
}

async function refreshCaptcha(options = {}) {
  const preserveError = Boolean(options?.preserveError)
  const username = account.value.trim()
  if (!username) {
    formError.value = { key: 'auth.login.accountRequired' }
    return
  }
  if (captchaLoading.value || captchaVerifying.value) return

  captchaLoading.value = true
  captchaToken.value = ''
  captchaVerified.value = false
  if (!preserveError) captchaError.value = ''

  try {
    const result = await getLoginCaptcha(username)
    if (!result?.captchaId || !result?.backgroundImageBase64 || !result?.pieceImageBase64) {
      throw new AppError('', ErrorKind.UNKNOWN, { messageKey: 'auth.login.captchaIncomplete' })
    }
    if (account.value.trim() !== username) return
    captchaChallenge.value = result
    captchaUsername.value = username
  } catch (error) {
    console.error('[Login] 验证码加载失败:', error)
    captchaError.value = error?.message ? error : { key: 'auth.login.captchaLoadFailed' }
  } finally {
    captchaLoading.value = false
  }
}

function enableCaptcha() {
  captchaRequired.value = true
  captchaUsername.value = account.value.trim()
  resetCaptchaVerification()
  // 登录结果提示统一为一句，不暴露账号是否存在，也不重复展示失败次数。
  formError.value = { key: 'auth.login.credentialsError' }

  // 本次登录失败只提示错误；即使此前存在残留状态，也强制保持弹框关闭。
  // 用户下一次主动点击登录时才由 handleLogin 打开验证弹框。
  showCaptchaModal.value = false
}

async function verifyCaptcha(offsetX) {
  const username = account.value.trim()
  const captchaId = captchaChallenge.value?.captchaId
  if (!username || !captchaId || captchaVerifying.value) return

  captchaVerifying.value = true
  captchaVerified.value = false
  captchaToken.value = ''
  captchaError.value = ''

  let shouldRefresh = false
  let shouldLogin = false
  try {
    const result = await verifyLoginCaptcha(username, captchaId, offsetX)
    if (!result?.verificationToken) {
      throw new AppError('', ErrorKind.UNKNOWN, { messageKey: 'auth.login.captchaResultInvalid' })
    }
    if (account.value.trim() !== username || captchaChallenge.value?.captchaId !== captchaId || !showCaptchaModal.value) return
    captchaToken.value = result.verificationToken
    captchaVerified.value = true
    formError.value = ''
    // 验证成功后自动关闭弹框，无需手动点击关闭
    showCaptchaModal.value = false
    shouldLogin = loginAfterVerification.value
    loginAfterVerification.value = false
  } catch (error) {
    console.error('[Login] 滑块验证失败:', error)
    const errorCode = error?.errorCode || ''
    captchaError.value = errorCode === 'DEALER_LOGIN_CAPTCHA_EXPIRED'
      ? { key: 'auth.login.captchaExpired' }
      : { key: 'auth.login.captchaMismatch' }
    if ([
      'DEALER_LOGIN_CAPTCHA_INVALID',
      'DEALER_LOGIN_CAPTCHA_EXPIRED',
    ].includes(errorCode)) {
      shouldRefresh = true
    }
  } finally {
    captchaVerifying.value = false
  }

  if (shouldRefresh) await refreshCaptcha({ preserveError: true })
  if (shouldLogin) await handleLogin()
}

async function handleLogin() {
  if (logging.value || captchaVerifying.value) return

  const username = account.value.trim()
  if (!username || !password.value) {
    formError.value = { key: 'auth.login.credentialsRequired' }
    return
  }
  if (!agreeProtocol.value) {
    formError.value = { key: 'auth.login.agreementRequired' }
    return
  }
  if (captchaRequired.value && (!captchaVerified.value || !captchaToken.value)) {
    loginAfterVerification.value = true
    await openCaptchaModal()
    return
  }

  const previousToken = userStore.token || ''
  logging.value = true
  formError.value = ''

  try {
    const deviceProof = await prepareDeviceActivation()
    let result
    try {
      result = await login(username, password.value, { captchaToken: captchaRequired.value ? captchaToken.value : '', deviceProof })
    } catch (error) {
      if (deviceProof && ['network','timeout'].includes(error?.kind)) result = await reconcileDeviceActivation(username)
      if (!result) throw error
    }

    if ((userStore.token || '') !== previousToken) { formError.value = { key: 'common.device.sessionChanged' }; return }
    if (previousToken) await userStore.logout()
    rememberDeviceLogin(result)
    userStore.setLoginData(result)
    uni.showToast({ title: t('auth.login.success'), icon: 'success', duration: 600 })
    const target = redirectTarget.value || routes.home()
    navigator.reLaunch(target)
  } catch (error) {
    console.error('[Login] 登录失败:', error)
    const errorCode = error?.errorCode || ''
    const message = error?.message ? error : { key: 'auth.login.failed' }

    if (errorCode === 'DEALER_LOGIN_INVALID_CREDENTIALS') {
      enableCaptcha()
    } else if (CAPTCHA_ERRORS.has(errorCode)) {
      captchaRequired.value = true
      captchaUsername.value = username
      resetCaptchaVerification()
      formError.value = errorCode === 'DEALER_LOGIN_CAPTCHA_REQUIRED'
        ? { key: 'auth.login.verificationRequired' }
        : { key: 'auth.login.verificationExpired' }
      showCaptchaModal.value = false
      // 本次只提示需要验证，等用户再次点击登录时再弹出。
    } else {
      formError.value = message
      // 网络或其他业务错误不自动刷新验证码，避免无意义地创建新挑战。
      // 若服务端判定令牌已失效，会在下一次登录时返回验证码错误码，再按上面分支刷新。
    }
  } finally {
    logging.value = false
  }
}

function openAgreement(type) {
  navigator.navigateTo(routes.auth.agreement({ type: type === 'privacy' ? 'privacy' : 'user' }))
}

/** 独立查询入口不复用入驻表单，也不提前请求验证码。 */
function goToApplicationProgress() {
  navigator.navigateTo(routes.auth.applicationProgress())
}

function goToApplySign() {
  navigator.navigateTo(routes.auth.applySign())
}

</script>

<style lang="scss" scoped>
@use '@/shared/styles/disabledButton.scss' as *;
.login-page {
  min-height: 100%;
  padding: $space-8 var(--page-content-gutter, 16px) calc(#{$space-6} + env(safe-area-inset-bottom));
  box-sizing: border-box;
  background: $color-bg-page;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.login-main {
  width: 100%;
  max-width: 440px;
  margin: 0 auto;
}

.brand-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  margin-bottom: $space-6;
}

.brand-logo {
  width: 56px;
  height: 56px;
  margin-bottom: $space-3;
}

.brand-title {
  color: $color-brand-500;
  font-size: $font-size-h1;
  line-height: $line-height-h1;
  font-weight: $font-weight-bold;
  letter-spacing: 2px;
}

.brand-subtitle {
  margin-top: $space-1;
  color: $color-text-primary;
  font-size: $font-size-body-l;
  line-height: $line-height-body-l;
  font-weight: $font-weight-semibold;
}

.brand-description {
  margin-top: $space-1;
  color: $color-text-secondary;
  font-size: $font-size-caption;
  line-height: $line-height-caption;
}

.login-card {
  padding: $space-6;
  background: var(--glass-card-background, rgba(255,255,255,.74));
  border-radius: $radius-feature;
  box-shadow: var(--glass-card-shadow, 0 10px 28px rgba(55,65,80,.07));
  -webkit-backdrop-filter: blur(16px);
  backdrop-filter: blur(16px);
}

.card-heading {
  display: flex;
  flex-direction: column;
  margin-bottom: $space-6;
}

.card-title {
  color: $color-text-primary;
  font-size: $font-size-h2;
  line-height: $line-height-h2;
  font-weight: $font-weight-bold;
}

.card-caption {
  margin-top: $space-2;
  color: $color-text-secondary;
  font-size: var(--type-body-small-size, 13px);
  line-height: 20px;
}

.form-field + .form-field {
  margin-top: $space-5;
}

.field-label {
  display: block;
  margin-bottom: $space-2;
  color: $color-text-primary;
  font-size: $font-size-body-m;
  line-height: $line-height-body-m;
  font-weight: $font-weight-semibold;
}

.field-control {
  height: $control-height;
  padding: 0 $space-4;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: $space-3;
  background: $color-gray-25;
  border: 1px solid $color-border-default;
  border-radius: $radius-control;
  transition: border-color $duration-normal $easing-standard,
    background-color $duration-normal $easing-standard;

  &.focused {
    background: $color-bg-card;
    border-color: $color-brand-500;
  }
}

.field-input {
  min-width: 0;
  height: 100%;
  flex: 1;
  color: $color-text-primary;
  font-size: $font-size-body-m;
}

.icon-action {
  width: $touch-target-min;
  height: $touch-target-min;
  margin-right: -$space-3;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
}

.icon-action--pressed {
  background: $color-gray-100;
}

.password-toggle {
  flex-shrink: 0;
}

.captcha-modal-mask {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 1200;
  padding: $space-6 $page-padding-mobile calc(#{$space-6} + env(safe-area-inset-bottom));
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(16, 24, 40, 0.56);
  animation: xf-captcha-mask-in 180ms ease-out both;
}

.captcha-modal {
  width: 100%;
  max-width: 360px;
  max-height: calc(100% - 24px);
  overflow-y: auto;
  padding: $space-5;
  box-sizing: border-box;
  background: $color-bg-card;
  border-radius: $radius-feature;
  box-shadow: 0 12px 32px rgba(16, 24, 40, 0.2);
  transform-origin: center;
  animation: xf-captcha-dialog-in 260ms cubic-bezier(.2, .8, .2, 1) both;
}

@keyframes xf-captcha-mask-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes xf-captcha-dialog-in {
  from { opacity: 0; transform: translateY(9px) scale(.94); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

.captcha-modal__header {
  min-height: $touch-target-min;
  margin-bottom: $space-4;
  display: flex;
  align-items: flex-start;
  gap: $space-3;
}

.captcha-modal__heading {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
}

.captcha-modal__title {
  color: $color-text-primary;
  font-size: $font-size-h3;
  line-height: $line-height-h3;
  font-weight: $font-weight-bold;
}

.captcha-modal__close {
  width: $touch-target-min;
  height: $touch-target-min;
  margin-top: -$space-2;
  margin-right: -$space-2;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
}

.captcha-modal__close--pressed {
  background: $color-gray-100;
}

.form-error {
  margin-top: $space-4;
  padding: $space-3;
  display: flex;
  align-items: flex-start;
  gap: $space-2;
  color: $color-error;
  background: $color-error-bg;
  border-radius: $radius-control;
  font-size: $font-size-caption;
  line-height: $line-height-caption;
}

.agreement-row {
  min-height: $touch-target-min;
  margin-top: $space-3;
  display: flex;
  align-items: flex-start;
  padding: 10px 0;
  box-sizing: border-box;
}

.checkbox {
  width: 20px;
  height: 20px;
  margin-top: 1px;
  margin-right: $space-2;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  background: $color-bg-card;
  border: 1px solid $color-gray-300;
  border-radius: $radius-tag;

  &.checked {
    background: $color-action-primary;
    border-color: $color-action-primary;
  }
}

.agreement-text {
  flex: 1;
  min-width: 0;
  color: $color-text-secondary;
  font-size: var(--type-body-small-size, 13px);
  line-height: 22px;
}

.agreement-link,
.apply-link {
  color: $color-action-primary;
  font-weight: $font-weight-medium;
}

.login-button {
  width: 100%;
  height: $control-height;
  margin-top: $space-4;
  display: flex;
  align-items: center;
  justify-content: center;
  color: $color-gray-0;
  background: $color-action-primary;
  border-radius: $radius-control;
  font-size: var(--type-body-size, 14px);
  font-weight: $font-weight-semibold;
  line-height: 20px;

  &::after {
    border: 0;
  }

  &[disabled] { @include app-disabled-button; }
}

.apply-entry {
  min-height: $touch-target-min;
  margin-top: $space-4;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: $space-1;
  font-size: $font-size-body-m;
  line-height: $line-height-body-m;
}

.apply-copy {
  color: $color-text-secondary;
}

.security-note {
  display: block;
  max-width: 360px;
  margin: $space-6 auto 0;
  color: $color-text-secondary;
  text-align: center;
  font-size: var(--type-caption-size, 12px);
  line-height: 20px;
}

@media (min-width: 768px) {
  .login-page {
    padding-top: 64px;
  }
}

/* 卡片表面统一：外轮廓无描边，状态继续由图标、文字和内容表达。 */
.login-card {
  border: 0 !important;
  background: var(--glass-card-background, rgba(255,255,255,.74)) !important;
  box-shadow: var(--glass-card-shadow, 0 10px 28px rgba(55,65,80,.07));
  -webkit-backdrop-filter: var(--glass-card-blur, blur(16px));
  backdrop-filter: var(--glass-card-blur, blur(16px));
}

/* 参考已选极简方向：白底、居中品牌与单一主动作，保留协议确认。 */
.login-page { background: #fff; padding: 36px var(--page-content-gutter, 16px) 24px; justify-content: flex-start; }
.login-main { max-width: 400px; }
.brand-block { margin-bottom: 18px; }
.brand-logo { width: 52px; height: 52px; margin-bottom: 10px; }
.brand-title { font-size: var(--type-heading-size, 24px); line-height: 32px; }
.login-card { padding: 0; background: transparent !important; box-shadow: none; backdrop-filter: none; -webkit-backdrop-filter: none; }
.card-heading { text-align: center; margin-bottom: 22px; gap: 8px; }
.card-title { font-size: var(--type-page-title-size, 20px); line-height: 30px; }
.card-caption { font-size: var(--type-body-small-size, 13px); line-height: 21px; }
.login-button--pressed { background: $color-brand-600; }
.auth-entries { display: flex; flex-direction: column; gap: 10px; margin-top: 24px; }
.auth-entry { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 48px; padding: 10px 14px; background: #fff; border: 1px solid #E7E9EE; border-radius: 10px; color: $color-text-primary; font-size: var(--type-body-size, 14px); line-height: 22px; text-align: left; transition: background .16s ease; }
.auth-entry::after { border: 0; }
.auth-entry:active { background: #F5F6F8; }
.auth-entry text { flex: 1; }
.security-note { margin-top: 28px; }
@media (min-width: 768px) { .login-page { padding-top: 64px; } }
@media (prefers-reduced-motion: reduce) { .auth-entry { transition: none; } }
</style>
