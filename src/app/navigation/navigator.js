/**
 * @file 统一导航封装
 * @description
 * 唯一允许直接调用 UniApp 导航 API 的业务文件。
 *
 * 职责：
 *   - 唯一调用 uni.navigateTo / redirectTo / reLaunch / navigateBack
 *   - 调用 routeGuard 做访问判定
 *   - 执行被拒绝后的跳转
 *   - 页面栈不足时安全兜底
 *   - 统一返回 Promise<boolean>
 *
 * 不得：
 *   - 再声明第二个 canAccess / isPublicRoute / isFrozenAllowed
 *   - 再维护 PUBLIC_ROUTES / FROZEN_ALLOWED_ROUTES 列表
 *   - 硬编码业务页面字符串
 *   - 再提供 toProductDetail / toOrderDetail 等第二套业务路由
 */

import {
  HOME,
  LOGIN,
  APPLY_SIGN,
  ACCOUNT_STATUS,
  routes,
  buildQuery,
} from '../config/routes.js'
import { canAccess, isPublicRoute } from './routeGuard.js'
import { APP_SURFACE } from '../config/shareSurface.js'
import { useUserStore } from '../../shared/session/userStore.js'
import { openAppDialog } from '@/shared/composables/useAppDialog.js'
import { t } from '@/shared/i18n/index.js'

// ==================== 内部实现 ====================

let _isHandlingAuth = false
// 同一目标的连续点击共享在途导航；完成后允许重试。
const pendingNavigations = new Map()

/**
 * 获取并缓存用户快照，供 routeGuard 判定使用。
 */
function getUserSnapshot() {
  try {
    const userStore = useUserStore()
    return {
      isLogin: !!userStore.isLogin,
      isSigned: !!userStore.isSigned,
      isFrozen: !!userStore.isFrozen,
      isMainAccount: !!userStore.isMainAccount,
      permissions: Array.isArray(userStore.permissions) ? [...userStore.permissions] : [],
    }
  } catch (e) {
    return { isLogin: false, isSigned: false, isFrozen: false, isMainAccount: false, permissions: [] }
  }
}

/**
 * 内部导航调用：先过 routeGuard，再调用 UniApp 导航。
 *
 * @param {'navigateTo'|'redirectTo'|'reLaunch'} method
 * @param {string} url - 已包含 query 的完整 URL
 * @param {object} [options] - UniApp 选项（如 events、success 等），不允许再拼 query
 * @returns {Promise<boolean>}
 */
function guardedNavigate(method, url, options = {}) {
  // 公开页也必须通过构建表面检查；仅省略不需要的会话读取。
  const user = isPublicRoute(url) ? null : getUserSnapshot()
  const verdict = canAccess(url, user)

  if (!verdict.allowed) {
    return handleBlocked(method, url, verdict)
  }

  return doUniNavigate(method, url, options)
}

/**
 * 执行 UniApp 导航，并统一返回 Promise<boolean>。
 * 普通导航失败保留当前页面并返回 false。
 */
function doUniNavigate(method, url, options = {}) {
  // 分离 UniApp 原生选项：白名单保留字段
  const uniOptions = { url }
  // events 透传给 uni.navigateTo
  if (options.events) uniOptions.events = options.events

  if (method === 'navigateTo') {
    return new Promise((resolve) => {
      uni.navigateTo({
        ...uniOptions,
        success: () => resolve(true),
        fail: (err) => {
          const message = String(err?.errMsg || '')
          const reason = /limit|stack|webview.*count/i.test(message) ? 'PAGE_STACK_LIMIT'
            : /not found|not exist/i.test(message) ? 'PAGE_NOT_FOUND' : 'RUNTIME_FAILURE'
          console.error('[Navigator] 页面打开失败，保留当前页面:', { reason, error: message })
          resolve(false)
        },
      })
    })
  }

  if (method === 'redirectTo') {
    return new Promise((resolve) => {
      uni.redirectTo({
        ...uniOptions,
        success: () => resolve(true),
        fail: (err) => {
          console.error('[Navigator] redirectTo 失败:', url, err)
          resolve(false)
        },
      })
    })
  }

  if (method === 'reLaunch') {
    return new Promise((resolve) => {
      uni.reLaunch({
        ...uniOptions,
        success: () => resolve(true),
        fail: (err) => {
          console.error('[Navigator] reLaunch 失败:', url, err)
          resolve(false)
        },
      })
    })
  }

  console.error('[Navigator] 未知方法:', method)
  return Promise.resolve(false)
}

/**
 * 处理被 routeGuard 拒绝的导航。
 * 注意：安全 redirect 目标（login / applySign / accountStatus）本身都是公开路由，
 * 所以不会形成无限递归守卫。
 *
 * @returns {Promise<boolean>}
 */
function handleBlocked(method, url, verdict) {
  const { reason, path } = verdict

  if (reason === 'SURFACE_MISMATCH') {
    console.warn('[Navigator] 当前构建表面拒绝路由，返回分享入口:', { path, mode: APP_SURFACE.mode })
    return doUniNavigate('reLaunch', APP_SURFACE.entry)
  }

  if (reason === 'NOT_LOGGED_IN') {
    // 防止重复触发
    if (_isHandlingAuth) return Promise.resolve(false)
    _isHandlingAuth = true

    // 构造完整 redirect URL
    const redirectUrl = routes.auth.login({ redirect: url })

    return new Promise((resolve) => {
      uni.reLaunch({
        url: redirectUrl,
        complete: () => {
          setTimeout(() => { _isHandlingAuth = false }, 500)
        },
        success: () => resolve(false),
        fail: () => {
          // reLaunch login 失败时再尝试 redirectTo
          uni.redirectTo({
            url: redirectUrl,
            success: () => resolve(false),
            fail: () => {
              _isHandlingAuth = false
              resolve(false)
            },
          })
        },
      })
    })
  }

  if (reason === 'ACCOUNT_FROZEN') {
    return new Promise((resolve) => {
      uni.reLaunch({
        url: routes.auth.accountStatus(),
        success: () => resolve(false),
        fail: () => resolve(false),
      })
    })
  }

  if (reason === 'MAIN_ACCOUNT_ONLY') {
    console.warn('[Navigator] 非主账号，拒绝访问:', { path })
    return safeBackOrHome().then(() => false)
  }

  if (reason === 'PERMISSION_DENIED') {
    uni.showToast({ title: '当前账号没有访问权限', icon: 'none' })
    return safeBackOrHome().then(() => false)
  }

  if (reason === 'NOT_REGISTERED') {
    console.error('[Navigator] 未注册路由，拒绝导航:', { path })
    return Promise.resolve(false)
  }

  console.warn('[Navigator] 被拒绝导航:', { method, url, reason })
  return Promise.resolve(false)
}

function getCurrentRoute() {
  const pages = getCurrentPages()
  const cur = pages[pages.length - 1]
  return cur ? `/${cur.route}` : (APP_SURFACE.mode === 'share-h5' ? APP_SURFACE.entry : HOME)
}

/**
 * 安全返回：页面栈足够则 navigateBack，否则按用户状态兜底。
 * 统一返回 Promise<boolean>。
 */
function doNavigateBack(delta = 1) {
  const pages = getCurrentPages()
  if (pages.length > delta) {
    return new Promise((resolve) => {
      uni.navigateBack({
        delta,
        success: () => resolve(true),
        fail: () => {
          const targetPage = pages[pages.length - 1 - delta]
          try {
            if (!targetPage?.route || targetPage.route.includes('?')) throw new Error('上一页面路由无法可靠恢复')
            const options = targetPage.options ?? targetPage.$page?.options
            if (!options || Object.getPrototypeOf(options) !== Object.prototype) throw new Error('上一页面参数缺失或格式无效')
            // options 是已解码的页面参数，按现有路由工厂编码一次，禁止猜测性再次解码。
            for (const value of Object.values(options).flat()) {
              if (typeof value === 'function' || typeof value === 'symbol' || typeof value === 'bigint') throw new Error('上一页面包含不支持的参数类型')
            }
            const query = buildQuery(options)
            const targetUrl = '/' + targetPage.route + (query ? '?' + query : '')
            guardedNavigate('redirectTo', targetUrl).then(resolve)
          } catch (error) {
            console.error('[Navigator] 返回参数无法恢复，保留当前页面:', error.message)
            resolve(false)
          }
        },
      })
    })
  }

  // 页面栈不足：异步兜底
  return safeBackOrHome()
}

/**
 * 按用户状态兜底（未登录 → 登录页；冻结 → 状态页；其他 → 首页）。
 * @returns {Promise<boolean>}
 */
function safeBackOrHome() {
  return new Promise((resolve) => {
    let target
    try {
      if (APP_SURFACE.mode === 'share-h5') {
        target = APP_SURFACE.entry
      } else {
        const userStore = useUserStore()
        if (!userStore.isLogin) {
          target = routes.auth.login()
        } else if (userStore.isFrozen) {
          target = routes.auth.accountStatus()
        } else {
          target = routes.home()
        }
      }
    } catch (e) {
      target = APP_SURFACE.mode === 'share-h5' ? APP_SURFACE.entry : HOME
    }

    uni.reLaunch({
      url: target,
      success: () => resolve(true),
      fail: () => {
        // 兜底也失败时仍 resolve true（已尽力）
        console.error('[Navigator] safeBackOrHome reLaunch 失败:', target)
        resolve(true)
      },
    })
  })
}

// ==================== 导出 ====================

export const navigator = {
  /**
   * 导航到指定页面（保留页面栈）。
   * url 必须来自 routes 工厂。第二参数只允许 UniApp 导航选项（如 events）。
   * @returns {Promise<boolean>}
   */
  navigateTo(url, options) {
    if (pendingNavigations.has(url)) return pendingNavigations.get(url)
    const request = guardedNavigate('navigateTo', url, options).finally(() => {
      if (pendingNavigations.get(url) === request) pendingNavigations.delete(url)
    })
    pendingNavigations.set(url, request)
    return request
  },

  /**
   * 重定向到指定页面（关闭当前页面）。
   * @returns {Promise<boolean>}
   */
  redirectTo(url) {
    return guardedNavigate('redirectTo', url)
  },

  /**
   * 重启到指定页面（关闭所有页面）。
   * @returns {Promise<boolean>}
   */
  reLaunch(url) {
    return guardedNavigate('reLaunch', url)
  },

  /**
   * 返回上一页。页面栈不足时按用户状态兜底。
   * @param {number} [delta=1]
   * @returns {Promise<boolean>}
   */
  async back(delta = 1) {
    return doNavigateBack(delta)
  },

  /**
   * 带确认的返回（用于未保存内容场景）。
   * @param {{ hasUnsavedChanges?: boolean, delta?: number }} [options]
   * @returns {Promise<boolean>}
   */
  backWithConfirm(options = {}) {
    const { hasUnsavedChanges = false, delta = 1 } = options
    if (hasUnsavedChanges) {
      return openAppDialog({
        title: t('common.tip'),
        description: t('common.unsavedChanges'),
        confirmText: t('common.confirm'),
        cancelText: t('common.cancel'),
      }).then(confirmed => confirmed ? doNavigateBack(delta) : false)
    }
    return doNavigateBack(delta)
  },

  /**
   * 处理认证错误（401）：退出登录并重启到登录页。
   * @returns {Promise<boolean>}
   */
  async handleAuthError() {
    if (_isHandlingAuth) return false
    _isHandlingAuth = true
    try {
      const userStore = useUserStore()
      await userStore.logout({ revokeDevice: false })
      return doUniNavigate('reLaunch', APP_SURFACE.mode === 'share-h5' ? APP_SURFACE.entry : routes.auth.login())
    } catch (e) {
      console.error('[Navigator] handleAuthError 失败:', e)
      return doUniNavigate('reLaunch', APP_SURFACE.mode === 'share-h5' ? APP_SURFACE.entry : LOGIN)
    } finally {
      _isHandlingAuth = false
    }
  },

  /**
   * 重置认证防重标志。
   */
  resetAuthGuard() {
    _isHandlingAuth = false
  },
}
