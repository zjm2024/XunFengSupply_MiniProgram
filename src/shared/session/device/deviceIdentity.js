import { t } from '../../i18n/index.js'
const KEY_ALIAS = 'xf_managed_device_identity_v1'
const STATE_FILE = 'xf-managed-device-v1.json'

function androidApi() {
  if (typeof plus === 'undefined' || plus.os?.name?.toLowerCase() !== 'android' || !plus.android) return null
  return plus.android
}
function failure(code, message) {
  const keys = { DEVICE_KEY_LOST: 'keyLost', DEVICE_KEY_MISMATCH: 'keyMismatch', DEVICE_HARDWARE_UNSUPPORTED: 'unsupported', DEVICE_IDENTITY_INVALID: 'identityInvalid', DEVICE_CHALLENGE_INVALID: 'challengeInvalid', DEVICE_NOT_ENROLLED: 'notEnrolled' }
  return Object.assign(new Error(keys[code] ? t('common.device.' + keys[code]) : message), { errorCode: code })
}

/** Device secrets remain Java key handles. Only public identity and DER signatures enter JavaScript. */
export function createDeviceIdentityAdapter(getAndroid = androidApi) {
  const api = () => getAndroid()
  const call = (object, method, ...args) => api().invoke(object, method, ...args)
  const type = name => api().importClass(name)
  const make = (name, ...args) => api().newObject(name, ...args)
  const context = () => call(api().runtimeMainActivity(), 'getApplicationContext')
  function stateFile() {
    return make('android.util.AtomicFile', make('java.io.File', call(context(), 'getNoBackupFilesDir'), STATE_FILE))
  }
  function readState() {
    if (!api()) return null
    const file = stateFile()
    if (!call(call(file, 'getBaseFile'), 'exists')) return null
    const stream = call(file, 'openRead')
    const reader = make('java.io.BufferedReader', make('java.io.InputStreamReader', stream, 'UTF-8'))
    try {
      let text = '', line
      while ((line = call(reader, 'readLine')) !== null) {
        text += String(line)
        if (text.length > 8192) throw failure('DEVICE_IDENTITY_INVALID', '设备身份记录无效，请联系管理员')
      }
      let state
      try { state = JSON.parse(text) } catch { throw failure('DEVICE_IDENTITY_INVALID', '设备身份记录无效') }
      if (!state || !/^[a-f0-9]{32}$/.test(state.installationId || '') || !/^[A-Za-z0-9_-]{43}$/.test(state.fingerprint || '')) throw failure('DEVICE_IDENTITY_INVALID', '设备身份记录无效')
      return state
    } finally { call(reader, 'close') }
  }
  function writeState(state) {
    const file = stateFile(), stream = call(file, 'startWrite')
    try {
      const bytes = call(make('java.lang.String', JSON.stringify(state)), 'getBytes', 'UTF-8')
      call(stream, 'write', bytes)
      call(file, 'finishWrite', stream)
    } catch (error) { call(file, 'failWrite', stream); throw error }
  }
  function keystore() {
    const store = type('java.security.KeyStore').getInstance('AndroidKeyStore')
    call(store, 'load', null)
    return store
  }
  const encode = bytes => String(type('android.util.Base64').encodeToString(bytes, 11))
  function snapshot(store, state) {
    const certificate = call(store, 'getCertificate', KEY_ALIAS)
    const publicKey = call(certificate, 'getPublicKey')
    const spki = call(publicKey, 'getEncoded')
    const fingerprint = encode(call(type('java.security.MessageDigest').getInstance('SHA-256'), 'digest', spki))
    if (state?.fingerprint && fingerprint !== state.fingerprint) throw failure('DEVICE_KEY_MISMATCH', '设备密钥已变化，请重新登记')
    const key = call(store, 'getKey', KEY_ALIAS, null)
    const factory = type('java.security.KeyFactory').getInstance('EC', 'AndroidKeyStore')
    const info = call(factory, 'getKeySpec', key, type('java.lang.Class').forName('android.security.keystore.KeyInfo'))
    if (!call(info, 'isInsideSecureHardware')) throw failure('DEVICE_HARDWARE_UNSUPPORTED', '当前设备未提供硬件保护的登录密钥')
    return { installationId: state?.installationId, publicKeySpki: encode(spki), fingerprint, hardwareBacked: true }
  }
  function getIdentity({ create = false } = {}) {
    if (!api()) return null
    const state = readState(), store = keystore()
    const exists = call(store, 'containsAlias', KEY_ALIAS)
    if (!exists && state?.installationId) throw failure('DEVICE_KEY_LOST', '设备登录密钥已丢失，请联系管理员重新登记')
    if (!exists && !create) return null
    if (!exists) {
      const generator = type('java.security.KeyPairGenerator').getInstance('EC', 'AndroidKeyStore')
      const builder = make('android.security.keystore.KeyGenParameterSpec$Builder', KEY_ALIAS, 12)
      call(builder, 'setAlgorithmParameterSpec', make('java.security.spec.ECGenParameterSpec', 'secp256r1'))
      call(builder, 'setDigests', ['SHA-256'])
      call(builder, 'setUserAuthenticationRequired', false)
      call(generator, 'initialize', call(builder, 'build'))
      call(generator, 'generateKeyPair')
    }
    const identity = snapshot(store, state)
    if (!state) {
      identity.installationId = String(call(type('java.util.UUID').randomUUID(), 'toString')).replace(/-/g, '')
      writeState({ installationId: identity.installationId, fingerprint: identity.fingerprint })
    }
    return identity
  }
  function getDeviceInfo() {
    if (!api()) return null
    const build = type('android.os.Build')
    let serialNumber = ''
    try { serialNumber = String(build.getSerial()); if (serialNumber === 'unknown') serialNumber = '' } catch { /* Manual asset registration remains available. */ }
    return { manufacturer: String(build.MANUFACTURER || ''), model: String(build.MODEL || ''), serialNumber }
  }
  function signChallenge(challenge, purpose) {
    const identity = getIdentity()
    if (!identity) throw failure('DEVICE_NOT_ENROLLED', '请先登记设备')
    const encoded = challenge.signingPayloadBase64
    if (!/^[A-Za-z0-9_-]{1,5462}$/.test(encoded || '')) throw failure('DEVICE_CHALLENGE_INVALID', '设备验证内容无效')
    const bytes = type('android.util.Base64').decode(encoded, 11)
    const payload = JSON.parse(String(call(make('java.lang.String', bytes, 'UTF-8'), 'toString')))
    if (payload.protocol !== 'XF_DEVICE_AUTH_V1' || payload.purpose !== purpose
      || (payload.ChallengeId ?? payload.challengeId) !== challenge.challengeId || payload.fingerprint !== identity.fingerprint) {
      throw failure('DEVICE_CHALLENGE_INVALID', '设备验证用途或身份不匹配')
    }
    const signature = type('java.security.Signature').getInstance('SHA256withECDSA')
    call(signature, 'initSign', call(keystore(), 'getKey', KEY_ALIAS, null))
    call(signature, 'update', bytes)
    return encode(call(signature, 'sign'))
  }
  function updateState(values) {
    const state = readState()
    if (!state) return
    writeState({ ...state, ...values })
  }
  return { getIdentity, getDeviceInfo, signChallenge, readState, updateState, isAvailable: () => Boolean(api()) }
}

export const deviceIdentity = createDeviceIdentityAdapter()
export function isManagedTabletCandidate() {
  try {
    const info = deviceIdentity.getDeviceInfo()
    return info?.manufacturer?.toUpperCase() === 'COLORFLY' && info.model === 'S11.OG.Note'
  } catch { return false }
}
