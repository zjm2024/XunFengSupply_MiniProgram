import { t } from '../../i18n/index.js'
import storage from '../../utils/storage.js'
import { useUserStore } from '../userStore.js'
import { registerSessionRelease } from '../sessionCleanup.js'
import { deviceIdentity, isManagedTabletCandidate } from './deviceIdentity.js'
import { deviceAuthApi, logoutCurrentSession } from './deviceAuthApi.js'

export const DEVICE_PURPOSE = Object.freeze({ enrollment: 1, activation: 3, exchange: 4, logout: 5 })
const TERMINAL = new Set(['DEVICE_UNBOUND', 'SESSION_REVOKED', 'ACCOUNT_FROZEN', 'DEALER_FROZEN', 'DEVICE_ACTIVATION_REQUIRED', 'DEVICE_NOT_ENROLLED', 'DEVICE_KEY_MISMATCH', 'DEVICE_KEY_LOST', 'DEVICE_HARDWARE_UNSUPPORTED', 'DEVICE_IDENTITY_INVALID'])
let generation = 0, renewing = null, installed = false

function proof(challenge, purpose) {
  return {
    DeviceId: String(challenge.deviceId || '0'), ChallengeId: challenge.challengeId,
    Signature: deviceIdentity.signChallenge(challenge, purpose), ExpectedGrantVersion: String(challenge.grantVersion || '0'),
  }
}
export async function prepareDeviceActivation() {
  if (!isManagedTabletCandidate()) return null
  try {
    const info = deviceIdentity.getDeviceInfo()
    if (!info?.serialNumber) return null
    const identity = deviceIdentity.getIdentity({ create: true })
    if (!identity) return null
    const challenge = await deviceAuthApi.beginEnrollment({ ...identity, ...info, deviceName: info.model })
    return proof(challenge, DEVICE_PURPOSE.enrollment)
  } catch (error) {
    if (['DEVICE_KEY_LOST', 'DEVICE_HARDWARE_UNSUPPORTED', 'DEVICE_KEY_MISMATCH', 'DEVICE_IDENTITY_INVALID', 'DEVICE_AUTH_RATE_LIMITED'].includes(error?.errorCode)
      || ['network', 'timeout'].includes(error?.kind)) return null
    throw error
  }
}
export function rememberDeviceLogin(data) {
  generation++
  storage.remove('refreshToken')
  const stored = storage.set('deviceSession', {
    managedDevice: Boolean(data.managedDevice), deviceId: data.deviceId ? String(data.deviceId) : '',
    sessionId: data.sessionId || '', grantVersion: String(data.grantVersion || '0'), expiresAt: Number(data.expiresAt || 0),
    serverOffsetSeconds: data.serverTime ? Number(data.serverTime) - Date.now() / 1000 : 0,
    renewBeforeSeconds: 60 + Math.floor(Math.random() * 15),
  })
  if (stored === false) throw new Error(t('common.device.failed'))
  if (!deviceIdentity.isAvailable()) return
  try {
    const pending = deviceIdentity.readState()?.logoutPending
    const superseded = data.managedDevice && pending && String(data.deviceId) === String(pending.deviceId)
    deviceIdentity.updateState({
      autoLoginAllowed: Boolean(data.managedDevice), deviceId: data.deviceId ? String(data.deviceId) : '',
      currentSessionId: data.sessionId || '', grantVersion: String(data.grantVersion || '0'), logoutPending: superseded ? null : pending || null,
    })
  } catch (error) {
    if (data.managedDevice || !['DEVICE_IDENTITY_INVALID','DEVICE_KEY_LOST','DEVICE_KEY_MISMATCH','DEVICE_HARDWARE_UNSUPPORTED'].includes(error?.errorCode)) throw error
  }
}
export function blockDeviceAutoLogin() {
  generation++
  if (deviceIdentity.isAvailable()) {
    try { deviceIdentity.updateState({ autoLoginAllowed: false }) }
    catch (error) { if (error?.errorCode !== 'DEVICE_IDENTITY_INVALID') throw error }
  }
}
async function flushPendingLogout() {
  const state = deviceIdentity.readState(), pending = state?.logoutPending
  if (!pending) return
  const captured = generation
  try {
    const challenge = await deviceAuthApi.getChallenge({ deviceId: pending.deviceId, purpose: DEVICE_PURPOSE.logout, sessionId: pending.sessionId })
    await deviceAuthApi.completeLogout(proof(challenge, DEVICE_PURPOSE.logout))
  } catch (error) {
    if (!TERMINAL.has(error?.errorCode)) throw error
  }
  if (captured === generation && deviceIdentity.readState()?.logoutPending?.sessionId === pending.sessionId) {
    deviceIdentity.updateState({ logoutPending: null })
  }
}
export async function recoverManagedSession({ force = false } = {}) {
  if (renewing) return renewing
  if (!isManagedTabletCandidate()) return false
  const user = useUserStore(), local = storage.get('deviceSession', {})
  if (user.token && !local.managedDevice) {
    // 普通登录不依赖受管身份可用；保留并尽力补偿此前离线退出的旧设备sid。
    try { if (deviceIdentity.readState()?.logoutPending) await flushPendingLogout() } catch { /* 持久标记保留，下次联网重试。 */ }
    return false
  }
  const state = deviceIdentity.readState()
  if (!state) return false
  if (state.logoutPending) { await flushPendingLogout(); return false }
  if (!state.autoLoginAllowed) return false
  if (user.token && (!local.managedDevice || (!force && local.expiresAt - (Date.now() / 1000 + Number(local.serverOffsetSeconds || 0)) > Number(local.renewBeforeSeconds || 60)))) return false
  const captured = generation, account = String(user.userId || '')
  renewing = (async () => {
    try {
      const identity = deviceIdentity.getIdentity()
      if (!identity) return false
      let data
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const challenge = await deviceAuthApi.getChallenge({ installationId: identity.installationId, purpose: DEVICE_PURPOSE.exchange })
          data = await deviceAuthApi.exchange(proof(challenge, DEVICE_PURPOSE.exchange))
          break
        } catch (error) {
          if (attempt === 0 && ['CHALLENGE_USED', 'CHALLENGE_EXPIRED'].includes(error?.errorCode)) continue
          throw error
        }
      }
      if (captured !== generation || (account && String(user.userId || '') !== account)) return false
      rememberDeviceLogin(data)
      user.setLoginData(data)
      return true
    } catch (error) {
      if (captured === generation && TERMINAL.has(error?.errorCode)) blockDeviceAutoLogin()
      throw error
    } finally { renewing = null }
  })()
  return renewing
}
export function installManagedDeviceLifecycle() {
  if (installed) return
  installed = true
  if (typeof uni !== 'undefined') uni.onNetworkStatusChange?.(event => {
    if (event.isConnected && deviceIdentity.isAvailable()) void flushPendingLogout().catch(() => {})
  })
  registerSessionRelease('managedDevice', options => {
    generation++
    if (options?.revokeDevice === false) return
    const oldToken = useUserStore().token
    const ordinaryLogout = oldToken ? logoutCurrentSession(oldToken).catch(() => {}) : Promise.resolve()
    if (!deviceIdentity.isAvailable()) return ordinaryLogout
    const state = deviceIdentity.readState()
    if (!state?.deviceId || !state.currentSessionId) return ordinaryLogout
    deviceIdentity.updateState({ autoLoginAllowed: false, logoutPending: { deviceId: state.deviceId, sessionId: state.currentSessionId } })
    return Promise.all([ordinaryLogout, flushPendingLogout()])
  })
}
export const isTerminalDeviceError = code => TERMINAL.has(code)

/** Foreground renewal only; terminal revocation clears the old local session without signing an unrelated logout. */
export async function managedDeviceAppShow() {
  const user = useUserStore(), oldToken = user.token
  if (!oldToken) return
  try {
    await recoverManagedSession()
    if (oldToken === user.token || user.token) {
      const { getBootstrapContext } = await import('../../api/auth.js')
      const token = user.token
      const profile = await getBootstrapContext({ authStrategy: 'auto' })
      if (token === user.token) user.setLoginData({ userInfo: profile })
    }
  }
  catch (error) {
    if (oldToken === user.token && isTerminalDeviceError(error?.errorCode)) {
      await user.logout({ revokeDevice: false })
    }
  }
}

/** A lost activation response is reconciled with a fresh proof, without replaying the password operation. */
export async function reconcileDeviceActivation(username) {
  try {
    const identity = deviceIdentity.getIdentity()
    if (!identity) return null
    const challenge = await deviceAuthApi.getChallenge({ installationId: identity.installationId, purpose: DEVICE_PURPOSE.exchange })
    const data = await deviceAuthApi.exchange(proof(challenge, DEVICE_PURPOSE.exchange))
    return String(data.username || '').toLowerCase() === String(username || '').toLowerCase() ? data : null
  } catch { return null }
}
