<script setup>
import { managedDeviceAppShow } from './shared/session/device/deviceSession.js'
import { getCurrentInstance } from 'vue'
import { useUserStore } from './shared/session/userStore.js'
import { getBootstrapContext } from './app/bootstrap/bootstrapApi.js'
import { routes } from './app/config/routes.js'
import { notificationAppShow, notificationAppHide } from './shared/services/notificationLifecycle.js'
import { onLaunch, onShow, onHide } from '@dcloudio/uni-app'
import { STARTUP_CONFIG } from './app/config/startupConfig.js'
import { APP_SURFACE } from './app/config/shareSurface.js'
import { isSurfaceRouteAllowed } from './app/navigation/routeGuard.js'
import { navigator } from './app/navigation/navigator.js'
// #ifdef H5
import { installSurfaceRouterGuard } from './app/navigation/surfaceBrowserGuard.js'
const h5Router = getCurrentInstance()?.appContext.app.router
if (h5Router) installSurfaceRouterGuard(h5Router, APP_SURFACE)
// #endif

/**
 * App 启动时执行
 *
 * 核心原则：
 * - App.vue 不执行常规 launchGuard
 * - App.vue 仅负责构建表面的深链隔离
 * - App.vue 不负责登录页、首页、签约页的冷启动分流
 * - 冷启动最终路由只能由 pages/startup/index.vue 决定
 * - restoreLoginState 已由 useAppBootstrap 调用，此处不重复
 *
 * 可保留：日志、主题、语言、网络监听等不产生路由跳转的全局初始化
 */
let resumed = false
let readingToken = null
/** 主动收权或切回前台时只更新原登录人的授权，旧请求不得替换新会话。 */
async function refreshStaffRights() {
  if (APP_SURFACE.mode === 'share-h5') return
  const user = useUserStore()
  const token = user.token
  if (!token || user.isMainAccount || readingToken === token) return
  readingToken = token
  const version = user.permissionVersion
  const before = JSON.stringify([...user.permissions].sort())
  try {
    const info = await getBootstrapContext({ authStrategy: 'auto', timeout: 8000 })
    if (user.token !== token || version !== user.permissionVersion || info?.isMaster !== false || String(info.customerId) !== String(user.userId)
      || String(info.dealerId) !== String(user.dealerId) || !Array.isArray(info.permissions)
      || before !== JSON.stringify([...user.permissions].sort())) return
    const changed = before !== JSON.stringify([...info.permissions].sort())
      || (info.permissionVersion != null && String(info.permissionVersion) !== version)
      || Number(info.accountStatus) !== user.accountStatus || Number(info.dealerStatus) !== user.dealerStatus
    if (!changed) return
    user.updateFinanceContext()
    user.setLoginData({ userInfo: info })
    await navigator.reLaunch(routes.home())
  } catch {
    // 临时网络故障不修改服务端授权，冻结与撤销由原会话处理器收口。
  } finally {
    if (readingToken === token) readingToken = null
  }
}

onLaunch(() => {
  uni.$on('dealer:refresh-rights', refreshStaffRights)
  console.log('[App] Launch, startup mode:', STARTUP_CONFIG.mode)

  // 注意：此处不执行 launchGuard，不执行 uni.reLaunch
  // 冷启动路由决策全权由 startup 页面负责
})

/**
 * App 从后台切到前台时触发
 *
 * 注意：不重新跑完整 bootstrap
 * 不重复播放品牌启动，不重复执行完整初始化
 */
onShow(() => {
  console.log('[App] Show')
  ensureSurfaceRoute()
  if (resumed) void refreshStaffRights()
  resumed = true
  notificationAppShow()
  if (APP_SURFACE.mode !== 'share-h5') void managedDeviceAppShow()
})

onHide(() => {
  console.log('[App] Hide')
  notificationAppHide()
})

/** 禁止通过浏览器深链进入另一构建表面的页面。 */
function ensureSurfaceRoute() {
  const pages = getCurrentPages()
  const current = pages?.[pages.length - 1]
  const path = current ? `/${current.route}` : ''
  if (!path || isSurfaceRouteAllowed(path)) return
  navigator.reLaunch(APP_SURFACE.entry)
}
</script>

<style lang="scss">
/* 全局样式引入 */
@use './shared/styles/variable.scss';
@use './shared/styles/reset.scss';
@use './shared/styles/responsive.scss';
@use './shared/styles/brand-loading.scss';

.empty-data-surface {
  border-color: transparent !important;
  background: transparent !important;
  box-shadow: none !important;
  -webkit-backdrop-filter: none !important;
  backdrop-filter: none !important;
}
</style>
