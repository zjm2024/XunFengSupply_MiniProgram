/**
 * @file 路由守卫 - 唯一访问判定入口
 * @description
 * 根据标准化 path 和用户状态返回访问判定，不执行任何导航。
 *
 * 返回结构固定：
 *   { allowed: true, path }
 * 或：
 *   { allowed: false, path, reason, redirectUrl }
 *
 * reason 取值：
 *   NOT_REGISTERED | NOT_LOGGED_IN | ACCOUNT_FROZEN | MAIN_ACCOUNT_ONLY | PERMISSION_DENIED | SURFACE_MISMATCH
 */

import {
  normalizeRoutePath,
  isRegisteredRoute,
  PUBLIC_ROUTES,
  FROZEN_ALLOWED_ROUTES,
  ROUTE_META,
  STARTUP,
} from '../config/routes.js'
import { APP_SURFACE } from '../config/shareSurface.js'
import { shareEntryGate } from './shareEntryGate.js'

/**
 * 根据标准化 path 和用户快照判断是否允许访问。
 *
 * @param {string} toUrl - 完整的 URL（可包含 query）
 * @param {{ isLogin: boolean, isSigned: boolean, isFrozen: boolean, isMainAccount: boolean, permissions?: string[] }} [userSnapshot]
 * @returns {{ allowed: boolean, path: string, reason?: string, redirectUrl?: string }}
 */
export function canAccess(toUrl, userSnapshot = null) {
  const path = normalizeRoutePath(toUrl)

  // 1. 空路径直接拒绝
  if (!path) {
    return { allowed: false, path, reason: 'NOT_REGISTERED' }
  }

  // 2. 未注册路由拒绝
  if (!isRegisteredRoute(path)) {
    return { allowed: false, path, reason: 'NOT_REGISTERED' }
  }

  // 3. 精确路由公开判定（requireAuth=false）
  const meta = ROUTE_META[path]
  // 如果 meta 未定义但 path 已注册（防卫性）
  if (!meta) {
    return { allowed: true, path }
  }

  // 两种构建表面严格隔离：分享站只允许分享页，正常 APP 只允许经销商页。
  const routeSurface = meta.surface || 'dealer'
  const expectedSurface = APP_SURFACE.mode === 'share-h5' ? 'share' : 'dealer'
  if ((path !== STARTUP && routeSurface !== expectedSurface)
    || (APP_SURFACE.mode === 'share-h5' && !shareEntryGate.allows(toUrl))) {
    return {
      allowed: false,
      path,
      reason: 'SURFACE_MISMATCH',
      redirectUrl: APP_SURFACE.entry,
    }
  }

  // 4. 公开页面直接放行
  if (!meta.requireAuth || PUBLIC_ROUTES.has(path)) {
    return { allowed: true, path }
  }

  // 需要用户状态做后续判断
  const user = userSnapshot || { isLogin: false, isSigned: false, isFrozen: false, isMainAccount: false }

  // 5. 未登录
  if (!user.isLogin) {
    return {
      allowed: false,
      path,
      reason: 'NOT_LOGGED_IN',
      // redirectUrl 由 navigator 用 routes.auth.login({ redirect: 原完整 URL }) 构造
    }
  }

  // 6. 冻结检查
  if (user.isFrozen && !meta.allowFrozen && !FROZEN_ALLOWED_ROUTES.has(path)) {
    return {
      allowed: false,
      path,
      reason: 'ACCOUNT_FROZEN',
    }
  }

  // 7. 主账号限制
  if (meta.owner === 'main' && !user.isMainAccount) {
    return {
      allowed: false,
      path,
      reason: 'MAIN_ACCOUNT_ONLY',
    }
  }

  // 8. 子账号页面权限。冻结账号在白名单页面仅保留查询能力，不依赖原权限。
  if (!user.isFrozen && (meta.requiredPermission || meta.anyPermission) && !user.isMainAccount) {
    const permissions = Array.isArray(user.permissions) ? user.permissions : []
    const required = meta.anyPermission || [meta.requiredPermission]
    if (!required.some(code => permissions.includes(code))
      || (meta.requiredPermission && !required.includes(meta.requiredPermission) && !permissions.includes(meta.requiredPermission))) {
      return {
        allowed: false,
        path,
        reason: 'PERMISSION_DENIED',
      }
    }
  }

  return { allowed: true, path }
}

/**
 * 判断标准化 path 是否属于 PUBLIC_ROUTES。
 * 供 navigator 直接做公开路由快速判定（避免重复实现逻辑）。
 *
 * @param {string} path - 标准化后的路由 path
 * @returns {boolean}
 */
export function isPublicRoute(path) {
  const normalized = normalizeRoutePath(path)
  return PUBLIC_ROUTES.has(normalized)
}

/** 判断当前路由是否属于当前构建表面，供 App 全局深链拦截使用。 */
export function isSurfaceRouteAllowed(path, surface = APP_SURFACE) {
  const normalized = normalizeRoutePath(path)
  if (!normalized) return false
  if (normalized === STARTUP) return true
  const meta = ROUTE_META[normalized]
  if (!meta) return false
  return (meta.surface || 'dealer') === (surface.mode === 'share-h5' ? 'share' : 'dealer')
}

/**
 * 判断标准化 path 是否允许冻结账号访问。
 * @param {string} path
 * @returns {boolean}
 */
export function isFrozenAllowed(path) {
  const normalized = normalizeRoutePath(path)
  const meta = ROUTE_META[normalized]
  if (meta && meta.allowFrozen) return true
  return FROZEN_ALLOWED_ROUTES.has(normalized)
}
