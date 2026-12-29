/**
 * @file 统一网络请求模块 - 唯一请求入口
 * @description
 * 所有接口调用统一通过此模块发起。
 *
 * 核心能力：
 * 1. 唯一 dispatch() 入口，走 /api/dispatch 动态调度
 * 2. 标准 AppError 错误对象
 * 3. 401 single-flight：并发401只处理一次
 * 4. Loading 引用计数：避免并发请求提前关闭
 * 5. 统一 Token 注入、请求头、错误分类
 * 6. 401 登录态统一清理（设备模式通过签名挑战换发，普通密码会话仍有限期）
 * 7. authStrategy 支持：auto（默认）| passive
 *
 * ⚠️ 这是唯一的请求实现。utils/request.js 已废弃，请勿使用。
 */

import { AppError, ErrorKind } from './appError.js'
import { getLocale, t } from '../i18n/index.js'
import { useUserStore } from '../session/userStore.js'
import { navigator } from '../../app/navigation/navigator.js'

// ==================== 配置 ====================

/** 基础域名 */
const BASE_URL = import.meta.env.VITE_API_BASE_URL || ''

/** 统一调度入口 */
const DISPATCH_URL = import.meta.env.VITE_DISPATCH_URL || ''

/** 默认超时时间(ms) */
const DEFAULT_TIMEOUT = 30000

// 仅显式诊断构建启用；记录一次物理HTTP尝试，不输出身份、参数、URL或响应正文。
const REQUEST_DIAGNOSTICS = import.meta.env.VITE_REQUEST_DIAGNOSTICS === 'true'
let diagnosticSequence = 0, diagnosticActive = 0
function beginRequestDiagnostic(data) {
  if (!REQUEST_DIAGNOSTICS) return () => {}
  const sequence = ++diagnosticSequence, startedAt = Date.now(), activeAtStart = ++diagnosticActive
  let page = ''
  try {
    const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : []
    const route = String(pages[pages.length - 1]?.route || '').split(/[?#]/)[0]
    if (/^[A-Za-z0-9/_-]{1,160}$/.test(route)) page = route
  } catch { /* 非页面请求仍记录业务方法。 */ }
  let completed = false
  return response => {
    if (completed) return
    completed = true
    diagnosticActive--
    try {
      console.info('[request-diagnostics]', JSON.stringify({
        sequence, page, startedAt, elapsedMs: Math.max(0, Date.now() - startedAt),
        module: String(data?.module || ''), class: String(data?.class || ''), method: String(data?.method || ''),
        activeAtStart, activeAfterCompletion: diagnosticActive,
        httpStatus: Number(response?.statusCode || 0),
        traceId: typeof response?.data?.traceId === 'string' && /^[A-Za-z0-9:_-]{1,128}$/.test(response.data.traceId) ? response.data.traceId : null,
        businessCode: typeof response?.data?.code === 'number' ? response.data.code : null,
      }))
    } catch { /* 诊断输出失败不改变业务请求结果。 */ }
  }
}

/** 无需 Token 的公开方法名白名单 */
const PUBLIC_METHODS = new Set([
  'Login',
  'AutoLogin',
])

// ==================== Loading 引用计数 ====================

let _loadingCount = 0

/** 仅在请求开始读取语言，切换不创建或重试请求。 */
function _showLoading(text = t('common.loading')) {
  if (_loadingCount === 0) {
    uni.showLoading({ title: text, mask: true })
  }
  _loadingCount++
}

function _hideLoading() {
  _loadingCount--
  if (_loadingCount <= 0) {
    _loadingCount = 0
    uni.hideLoading()
  }
}

// ==================== 401 处理 ====================

/** 并发 401 只执行一次登出清理。 */
let _unauthorizedPromise = null

/** 合并401恢复：获准设备持钥换发；终态拒绝才清账号会话，网络故障保留身份。 */
async function handleUnauthorized(error) {
  if (_unauthorizedPromise) return _unauthorizedPromise
  const failedToken = getToken()
  _unauthorizedPromise = (async () => {
    const { recoverManagedSession, isTerminalDeviceError, blockDeviceAutoLogin } = await import('../session/device/deviceSession.js')
    if (!isTerminalDeviceError(error?.errorCode)) {
      try { if (await recoverManagedSession({ force: true })) return true }
      catch (renewalError) {
        if (!isTerminalDeviceError(renewalError?.errorCode)) throw renewalError
      }
    }
    if (getToken() !== failedToken) return false
    blockDeviceAutoLogin()
    await navigator.handleAuthError()
    return false
  })()
  try { return await _unauthorizedPromise }
  finally { _unauthorizedPromise = null }
}

// ==================== Token 获取 ====================

/**
 * 获取当前 Token
 * @returns {string}
 */
function getToken() {
  const userStore = useUserStore()
  return userStore.token || ''
}

// ==================== 核心请求方法 ====================

/**
 * 核心请求函数
 *
 * @param {Object} config - 请求配置
 * @param {string} config.url - 请求地址
 * @param {'GET'|'POST'|'PUT'|'DELETE'} [config.method='POST'] - 请求方式
 * @param {Object} [config.data={}] - 请求数据
 * @param {Object} [config.header={}] - 自定义请求头
 * @param {boolean} [config.showLoading=false] - 是否显示全局Loading（默认关闭，交给页面骨架）
 * @param {string} [config.loadingText='加载中...'] - Loading文案
 * @param {number} [config.timeout=30000] - 超时时间
 * @param {boolean} [config.rawResponse=false] - 是否返回完整响应（含code/message/traceId）
 * @param {boolean} [config.anonymous=false] - 匿名请求，不读取也不发送 Token
 * @param {'auto'|'passive'} [config.authStrategy='auto'] - 401 处理策略
 *   - auto: 清理失效登录态（不弹窗不跳转）
 *   - passive: 直接 reject AppError(AUTH)，不做任何处理
 * @param {number} [config.retryCount=0] - 当前重试次数（内部使用）
 * @returns {Promise<*>} 业务数据或完整响应（取决于 rawResponse）
 * @throws {AppError} 标准错误对象
 */
export function request(config) {
  const {
    url,
    method = 'POST',
    data = {},
    header = {},
    showLoading: shouldShowLoading = false,
    loadingText = t('common.loading'),
    timeout = DEFAULT_TIMEOUT,
    rawResponse = false,
    withCredentials = false,
    anonymous = false,
    authStrategy = 'auto',
    retryCount = 0,
  } = config

  // Loading 引用计数
  if (shouldShowLoading) {
    _showLoading(loadingText)
  }

  // 构建完整URL
  const fullUrl = url.startsWith('http') ? url : `${BASE_URL}${url}`

  // 合并请求头
  const token = anonymous ? '' : getToken()
  // 付款户换绑可能保留全部业务码，旧请求不能覆盖新的授权视图。
  const permissionVersion = token ? useUserStore().permissionVersion : null
  const mergeHeader = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...Object.fromEntries(Object.entries(header).filter(([key]) => key.toLowerCase() !== 'accept-language')),
    'Accept-Language': getLocale(),
  }

  const finishDiagnostic = beginRequestDiagnostic(data)
  return new Promise((resolve, reject) => {
    const failAuthorization = async error => {
      if (authStrategy === 'passive' || anonymous || config.__authRetried || (token && token !== getToken())) { reject(error); return }
      try {
        const recovered = await handleUnauthorized(error)
        if (!recovered) { reject(error); return }
        // Only retry known read operations after authentication failed before dispatch.
        // Writes retain their original result and require an explicit user retry.
        if (/^(Get|Read|List|Query|Check|Preview)/.test(String(data.method || ''))
          && !Object.keys(header).some(key => key.toLowerCase() === 'authorization')) {
          resolve(await request({ ...config, __authRetried: true }))
        } else {
          reject(new AppError(t('common.device.retryOperation'), ErrorKind.BUSINESS, { errorCode: 'AUTH_RETRY_REQUIRED' }))
        }
      } catch (recoveryError) { reject(recoveryError) }
    }
    uni.request({
      url: fullUrl,
      method,
      data,
      header: mergeHeader,
      withCredentials: withCredentials === true,
      timeout,

      success(res) {
        const { statusCode, data: responseData } = res

        if (token && (token !== getToken() || permissionVersion !== useUserStore().permissionVersion)) {
          reject(new AppError(t('common.errors.operation'), ErrorKind.BUSINESS, { errorCode: 'STALE_SESSION_RESPONSE' }))
          return
        }

        // HTTP 层成功 (2xx)
        if (statusCode >= 200 && statusCode < 300) {
          /** @type {{ code: number, message?: string, data?: any, traceId?: string }} */
          const result = responseData || {}

          // 业务码判断：200-299 为成功
          if (result.code >= 200 && result.code < 300) {
            // 默认返回 data 字段；rawResponse 时返回完整响应
            resolve(rawResponse ? result : (result.data !== undefined ? result.data : result))
            return
          }

          // 业务码 401
          if (result.code === 401) {
            void failAuthorization(AppError.fromBusinessResponse(result))
            return
          }

          // 业务码 403 → 权限/冻结
          if (result.code === 403) {
            const error = AppError.fromBusinessResponse(result)
            if (['ACCOUNT_FROZEN', 'DEALER_FROZEN'].includes(error.errorCode)) void failAuthorization(error)
            else {
              if (token && getToken() === token && data?.method !== 'GetBootstrapContext') uni.$emit?.('dealer:refresh-rights')
              reject(error)
            }
            return
          }

          // 其他业务错误
          reject(AppError.fromBusinessResponse(result))
          return
        }

        // HTTP 401
        if (statusCode === 401) {
          void failAuthorization(AppError.fromHttpStatus(statusCode, responseData))
          return
        }

        // HTTP 403
        if (statusCode === 403) {
          const error = AppError.fromHttpStatus(statusCode, responseData)
          if (['ACCOUNT_FROZEN', 'DEALER_FROZEN'].includes(error.errorCode)) void failAuthorization(error)
          else {
              if (token && getToken() === token && data?.method !== 'GetBootstrapContext') uni.$emit?.('dealer:refresh-rights')
              reject(error)
            }
          return
        }

        // HTTP 5xx / 其他
        reject(AppError.fromHttpStatus(statusCode, responseData))
      },

      fail(err) {
        reject(AppError.fromUniFail(err))
      },

      complete(response) {
        finishDiagnostic(response)
        if (shouldShowLoading) {
          _hideLoading()
        }
      },
    })
  })
}

// ============================================
// 核心 API：dispatch 动态调度请求
// ============================================

/** 独立访客入口使用配置API域名的HTTPS Cookie运输，不携带经销商账号JWT。 */
function shareSessionTransport(module, className, method, options) {
  const fail = () => { throw new AppError(t('common.errors.operation'), ErrorKind.BUSINESS, { errorCode: 'SHARE_ACCESS_TRANSPORT' }) }
  const access = module === 'MallOrder' && className === 'Mini.ShareAccessController' && ['Exchange', 'Resolve', 'GetState'].includes(method)
  const catalog = module === 'MallProduct' && className === 'Mini.ShareCatalogController' && ['GetCategories', 'GetList', 'GetDetail', 'QuoteSelection'].includes(method)
  const checkout = module === 'MallOrder' && className === 'Mini.ShareCheckoutController' && ['GetAreas', 'GetCarriers', 'Preview', 'ParseAddress'].includes(method)
  const order = module === 'MallOrder' && className === 'Mini.ShareOrderController' && ['Prepare','Create','GetCurrent','Cancel'].includes(method)
  const payment = module === 'Finance' && className === 'Mini.SharePaymentController' && ['Authorize','CompleteAuthorization','Pay','Query'].includes(method)
  if ((!access && !catalog && !checkout && !order && !payment) || typeof window === 'undefined') return fail()
  const local = import.meta.env.DEV && window.location.protocol === 'http:'
    && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
  if (window.location.protocol !== 'https:' && !local) return fail()
  const header = {}
  for (const key of ['X-Share-Context', 'X-Share-CSRF']) {
    const value = options.header?.[key]
    if (value !== undefined) {
      if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(value)) return fail()
      header[key] = value
    }
  }
  if (access && method === 'Exchange') header['X-Share-Bootstrap'] = '1'
  const path = import.meta.env.VITE_DISPATCH_URL || '/api/dispatch'
  // 统一使用既有API域名和调度路径；访客请求仍只携带独立Cookie，不读取经销商JWT。
  if (!/^\/(?!\/)[^?#\\\s]+$/.test(path)) return fail()
  const base = import.meta.env.VITE_API_BASE_URL || window.location.origin
  let target
  try { target = new URL(path, base.endsWith('/') ? base : base + '/') } catch { return fail() }
  if (target.username || target.password || target.search || target.hash || (target.protocol !== 'https:' && !(local && target.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname)))) return fail()
  return { url: target.href, header }
}

/**
 * 统一动态调度请求函数
 *
 * @param {string} module - 模块名（如 MallDealer、MallProduct）
 * @param {string} className - 控制器类名（含 Mini. 前缀）
 * @param {string} method - 方法名（如 Login）
 * @param {Object} [params={}] - 方法参数
 * @param {Object} [options={}] - 额外选项
 * @param {boolean} [options.showLoading=false] - 是否显示Loading
 * @param {string} [options.loadingText] - Loading文案
 * @param {number} [options.timeout] - 超时
 * @param {boolean} [options.rawResponse=false] - 返回完整响应
 * @param {boolean} [options.anonymous=false] - 匿名接口，不携带 Authorization
 * @param {'auto'|'passive'} [options.authStrategy='auto'] - 401 处理策略
 * @returns {Promise<*>} 业务数据
 * @throws {AppError}
 *
 * @example
 * // 登录（公开接口，不需要Token）
 * const res = await dispatch('MallDealer', 'Mini.LoginController', 'Login', { username, password })
 *
 * // 获取商品列表（需要Token）
 * const list = await dispatch('MallProduct', 'Mini.ProductController', 'GetProductList', { pageNum, pageSize })
 *
 * // 启动阶段使用 passive 模式
 * const ctx = await dispatch('MallDealer', 'Mini.ProfileController', 'GetBootstrapContext', {}, { authStrategy: 'passive' })
 */
export async function dispatch(module, className, method, params = {}, options = {}) {
  const sessionTransport = options.shareSession === true ? shareSessionTransport(module, className, method, options) : null
  const isPublic = options.anonymous === true || PUBLIC_METHODS.has(method)

  return request({
    url: sessionTransport?.url || DISPATCH_URL,
    header: sessionTransport?.header || {},
    withCredentials: sessionTransport !== null,
    method: 'POST',
    data: { module, class: className, method, params },
    showLoading: options.showLoading ?? false,
    loadingText: options.loadingText || t('common.loading'),
    timeout: options.timeout || DEFAULT_TIMEOUT,
    rawResponse: options.rawResponse || false,
    authStrategy: sessionTransport ? 'passive' : (options.authStrategy || 'auto'),
    // 公开接口完全不读取/发送 Authorization，避免空 Bearer 头干扰认证中间件。
    anonymous: isPublic || sessionTransport !== null,
  })
}

// ============================================
// 快捷方法（保留用于非 dispatch 的简单接口）
// ============================================

/**
 * GET 请求
 * @param {string} url
 * @param {Object} [params={}]
 * @param {Object} [options={}]
 * @returns {Promise<*>}
 */
export function get(url, params = {}, options = {}) {
  return request({ url, method: 'GET', data: params, ...options })
}

/**
 * POST 请求
 * @param {string} url
 * @param {Object} [data={}]
 * @param {Object} [options={}]
 * @returns {Promise<*>}
 */
export function post(url, data = {}, options = {}) {
  return request({ url, method: 'POST', data, ...options })
}

/**
 * PUT 请求
 * @param {string} url
 * @param {Object} [data={}]
 * @param {Object} [options={}]
 * @returns {Promise<*>}
 */
export function put(url, data = {}, options = {}) {
  return request({ url, method: 'PUT', data, ...options })
}

/**
 * DELETE 请求
 * @param {string} url
 * @param {Object} [params={}]
 * @param {Object} [options={}]
 * @returns {Promise<*>}
 */
export function del(url, params = {}, options = {}) {
  return request({ url, method: 'DELETE', data: params, ...options })
}

// ============================================
// 文件上传
// ============================================

/**
 * 文件上传
 *
 * @param {Object} config
 * @param {string} config.url - 上传地址
 * @param {string} config.filePath - 文件路径
 * @param {string} [config.name='file'] - 字段名
 * @param {Object} [config.formData={}] - 额外表单数据
 * @param {boolean} [config.showLoading=true] - 是否显示Loading
 * @returns {Promise<*>} 上传结果
 * @throws {AppError}
 */
export function uploadFile(config) {
  const {
    url,
    filePath,
    name = 'file',
    formData = {},
    showLoading: shouldShowLoading = true,
  } = config

  if (shouldShowLoading) {
    _showLoading('上传中...')
  }

  const token = getToken()
  const fullUrl = url.startsWith('http') ? url : `${BASE_URL}${url}`

  return new Promise((resolve, reject) => {
    uni.uploadFile({
      url: fullUrl,
      filePath,
      name,
      formData,
      header: token ? { Authorization: `Bearer ${token}` } : {},

      success(res) {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          try {
            const result = JSON.parse(res.data)
            if (result.code >= 200 && result.code < 300) {
              resolve(result.data)
            } else {
              reject(AppError.fromBusinessResponse(result))
            }
          } catch (e) {
            reject(new AppError('上传响应解析失败', ErrorKind.UNKNOWN, { cause: e }))
          }
        } else {
          reject(AppError.fromHttpStatus(res.statusCode, null))
        }
      },

      fail(err) {
        reject(AppError.fromUniFail(err))
      },

      complete() {
        if (shouldShowLoading) {
          _hideLoading()
        }
      },
    })
  })
}

// ============================================
// 导出说明
// ============================================
// 所有函数已通过 export function 直接导出，无需重复 export {}
// 导出列表: request, dispatch, get, post, put, del, uploadFile
