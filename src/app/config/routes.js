import { internalSharePath } from './sharePublicRoutes.js'
/**
 * @file 路由常量、元数据与工厂 - 全局唯一路由来源（SSOT）
 * @description
 * 合并原 routeMeta.js 到此文件，统一维护：
 *   - 路径常量（与 pages.json 严格一致）
 *   - ROUTE_META 元数据（requireAuth / requireSign / allowFrozen / owner）
 *   - 派生集合 PUBLIC_ROUTES / FROZEN_ALLOWED_ROUTES（从 ROUTE_META 推导，不独立维护）
 *   - 路由工厂（routes 对象）
 *   - URL 标准化与注册判定（normalizeRoutePath / isRegisteredRoute）
 *   - 登录 redirect 安全校验（sanitizeRedirect）
 *   - query 构造和编码（buildQuery）
 *
 * 不得：
 *   - import Pinia Store
 *   - 调用任何 uni API
 *   - 做登录、签约、冻结和权限判断（由 routeGuard.js / navigator.js 负责）
 *   - 再维护第二套 routeMeta 文件
 */

// ==================== 主包页面 ====================

/** 冷启动页 */
export const STARTUP = '/pages/startup/index'

/** 首页 */
export const HOME = '/pages/home/index'

// ==================== auth：认证分包 ====================

export const LOGIN = '/subPackages/auth/pages/login/index'
export const APPLY_SIGN = '/subPackages/auth/pages/apply-sign/index'
export const APPLICATION_PROGRESS = '/subPackages/auth/pages/application-progress/index'
export const AGREEMENT = '/subPackages/auth/pages/agreement/index'
export const ACCOUNT_STATUS = '/subPackages/auth/pages/account-status/index'

// ==================== commerce：商品/交易分包 ====================

export const HOME_SECTION = '/subPackages/commerce/pages/home-section/index'
export const ANNOUNCEMENTS = '/subPackages/content/pages/announcements/index'
export const ANNOUNCEMENT_DETAIL = '/subPackages/content/pages/announcements/detail'
export const PRODUCT_LIST = '/subPackages/commerce/pages/product/list'
export const PRODUCT_DETAIL = '/subPackages/commerce/pages/product/detail'
export const PRODUCT_VARIANTS = '/subPackages/commerce/pages/product/variants'
export const CART = '/subPackages/commerce/pages/cart/index'
export const CHECKOUT = '/subPackages/commerce/pages/checkout/index'

// ==================== order：订单分包 ====================

export const ORDER_LIST = '/subPackages/order/pages/list/index'
export const ORDER_DETAIL = '/subPackages/order/pages/detail/index'
export const ORDER_LOGISTICS = '/subPackages/order/pages/logistics/index'
export const PAY_PAGE = '/subPackages/order/pages/pay/index'
export const FULFILLMENT_SPLIT = '/subPackages/order/pages/split/index'
export const APPLY_AFTER_SALE = '/subPackages/order/pages/after-sale/apply'
export const APPLY_INVENTORY_AFTER_SALE = '/subPackages/order/pages/after-sale/inventory-apply'
export const AFTER_SALE_LIST = '/subPackages/order/pages/after-sale/list'
export const AFTER_SALE_DETAIL = '/subPackages/order/pages/after-sale/detail'
export const CANCEL_ORDER = '/subPackages/order/pages/cancel/index'

// ==================== account：账户分包 ====================

export const ACCOUNT_CENTER = '/subPackages/account/pages/center/index'
export const ACCOUNT_PROFILE = '/subPackages/account/pages/profile/index'
export const ADDRESS = '/subPackages/account/pages/address/index'
export const ADDRESS_FORM = '/subPackages/account/pages/address/form'
export const SUB_ACCOUNT = '/subPackages/account/pages/sub-account/index'
export const DEALER_INVENTORY = '/subPackages/account/pages/inventory/index'
export const DEALER_INVENTORY_DETAIL = '/subPackages/account/pages/inventory/detail'
export const DEALER_INVENTORY_OVERVIEW = '/subPackages/account/pages/inventory/overview'
export const DEALER_INVENTORY_LEDGER = '/subPackages/account/pages/inventory/ledger'
export const SECURITY = '/subPackages/account/pages/security/index'
export const FUND_CENTER = '/subPackages/account/pages/fund-center/index'
export const RECHARGE = '/subPackages/account/pages/recharge/index'
export const RECHARGE_RECORDS = '/subPackages/account/pages/recharge/records'
export const RECHARGE_DETAIL = '/subPackages/account/pages/recharge/detail'
export const FUND_FLOW = '/subPackages/account/pages/fund-flow/index'
export const CREDIT_FLOW = '/subPackages/account/pages/credit-flow/index'
export const EXPRESS_FEE_PAY = '/subPackages/account/pages/express-fee/pay'
export const EXPRESS_FEES = '/subPackages/account/pages/express-fee/index'
export const BILL_LIST = '/subPackages/account/pages/bill/list'
export const INVOICE_TITLES = '/subPackages/account/pages/invoice/titles'
export const INVOICE = '/subPackages/account/pages/invoice/index'
export const WITHDRAWAL = '/subPackages/account/pages/withdrawal/index'
export const WITHDRAWAL_DETAIL = '/subPackages/account/pages/withdrawal/detail'
export const WITHDRAWAL_BANK_CARDS = '/subPackages/account/pages/withdrawal/bank-cards'
export const VOUCHER = '/subPackages/account/pages/voucher/index'
export const SUB_ACCOUNT_FORM = '/subPackages/account/pages/sub-account/sub-account-form/index'
export const LANGUAGE = '/subPackages/account/pages/language/index'
export const SETTINGS = '/subPackages/account/pages/settings/index'
export const NOTIFICATION_SETTINGS = '/subPackages/account/pages/notification-settings/index'

// ==================== content：资讯分包 ====================

export const NEWS = '/subPackages/content/pages/news/index'
export const NEWS_DETAIL = '/subPackages/content/pages/news/detail'
export const MANUAL = '/subPackages/content/pages/manual/index'
export const MANUAL_PREVIEW = '/subPackages/content/pages/manual/preview'
export const MANUAL_PDF_PREVIEW = '/subPackages/content/pages/manual/pdf-preview'
export const MESSAGE = '/subPackages/content/pages/message/index'
export const MESSAGE_LIST = '/subPackages/content/pages/message/list'
export const MESSAGE_DETAIL = '/subPackages/content/pages/message/detail'
export const HELP = '/subPackages/content/pages/help/index'
export const HELP_DETAIL = '/subPackages/content/pages/help/detail'
export const COMPANY = '/subPackages/content/pages/company/index'
export const ABOUT = '/subPackages/content/pages/about/index'

// ==================== share：独立公开H5/分享分包 ====================
export const PUBLIC_STOCK = '/subPackages/share/pages/public-stock/index'
export const PUBLIC_STOCK_DETAIL = '/subPackages/share/pages/public-stock/detail'
export const SHARE_RETAIL_SEARCH = '/subPackages/share/pages/retail/search'
export const PUBLIC_STOCK_SEARCH = '/subPackages/share/pages/public-stock/search'
export const SHARE_RETAIL = '/subPackages/share/pages/retail/index'
export const DEALER_SHARE = '/subPackages/share/pages/dealer/index'
export const DEALER_SHARE_GENERATE = '/subPackages/share/pages/dealer-generate/index'
export const DEALER_SHARE_RECORDS = '/subPackages/share/pages/dealer-records/index'

// ==================== 已注册完整列表 ====================

export const REGISTERED_ROUTES = Object.freeze([
  STARTUP, HOME, PUBLIC_STOCK, PUBLIC_STOCK_SEARCH, SHARE_RETAIL_SEARCH, PUBLIC_STOCK_DETAIL, DEALER_SHARE, DEALER_SHARE_GENERATE, DEALER_SHARE_RECORDS, SHARE_RETAIL,
  LOGIN, APPLY_SIGN, APPLICATION_PROGRESS, AGREEMENT, ACCOUNT_STATUS,
  HOME_SECTION, ANNOUNCEMENTS, ANNOUNCEMENT_DETAIL, PRODUCT_LIST, PRODUCT_DETAIL, PRODUCT_VARIANTS, CART, CHECKOUT,
  ORDER_LIST, ORDER_DETAIL, ORDER_LOGISTICS, PAY_PAGE, FULFILLMENT_SPLIT, APPLY_AFTER_SALE, APPLY_INVENTORY_AFTER_SALE, AFTER_SALE_LIST, AFTER_SALE_DETAIL, CANCEL_ORDER,
  ACCOUNT_CENTER, ACCOUNT_PROFILE, ADDRESS, ADDRESS_FORM, SUB_ACCOUNT, SUB_ACCOUNT_FORM,
  DEALER_INVENTORY, DEALER_INVENTORY_DETAIL, DEALER_INVENTORY_OVERVIEW, DEALER_INVENTORY_LEDGER, SECURITY,
  FUND_CENTER, RECHARGE, RECHARGE_RECORDS, RECHARGE_DETAIL, FUND_FLOW, CREDIT_FLOW, EXPRESS_FEES, EXPRESS_FEE_PAY, BILL_LIST, INVOICE, INVOICE_TITLES, WITHDRAWAL, WITHDRAWAL_DETAIL, WITHDRAWAL_BANK_CARDS, VOUCHER, LANGUAGE, SETTINGS, NOTIFICATION_SETTINGS,
  NEWS, NEWS_DETAIL, MANUAL, MANUAL_PREVIEW, MANUAL_PDF_PREVIEW, MESSAGE, MESSAGE_LIST, MESSAGE_DETAIL, HELP, HELP_DETAIL, ABOUT, COMPANY,
])

// ==================== 内部集合（用于高效查询）====================

const REGISTERED_ROUTES_SET = new Set(REGISTERED_ROUTES)

// ==================== 路由元数据 ====================

/**
 * 全部注册页面的元数据。
 * key 必须与上方导出常量严格一致。
 *
 * @type {Record<string, { title: string, requireAuth: boolean, requireSign: boolean, allowFrozen: boolean, owner: string|null }>}
 */
export const ROUTE_META = Object.freeze({
  // ===== 主包 =====
  [STARTUP]: {
    title: '启动',
    requireAuth: false,
    requireSign: false,
    allowFrozen: true,
    owner: null,
  },
  [HOME]: {
    title: '薰风云订货',
    requireAuth: true,
    requireSign: false,
    allowFrozen: false,
    owner: null,
  },

  // ===== auth 分包 =====
  [LOGIN]: {
    title: '登录',
    requireAuth: false,
    requireSign: false,
    allowFrozen: true,
    owner: null,
  },
  [APPLY_SIGN]: {
    title: '申请成为经销商',
    requireAuth: false,
    requireSign: false,
    allowFrozen: true,
    owner: null,
  },
  [APPLICATION_PROGRESS]: {
    title: '入驻进度查询',
    requireAuth: false,
    requireSign: false,
    allowFrozen: true,
    owner: null,
  },
  [AGREEMENT]: {
    title: '用户协议',
    requireAuth: false,
    requireSign: false,
    allowFrozen: true,
    owner: null,
  },
  [ACCOUNT_STATUS]: {
    title: '账户状态',
    requireAuth: false,
    requireSign: false,
    allowFrozen: true,
    owner: null,
  },

  // ===== 独立分享公共页 =====
  [DEALER_SHARE]: { title: '分享中心', requireAuth: true, requireSign: false, allowFrozen: false, owner: null, surface: 'dealer' },
  [DEALER_SHARE_GENERATE]: { title: '零售下单分享', requireAuth: true, requireSign: false, allowFrozen: false, owner: null, surface: 'dealer' },
  [DEALER_SHARE_RECORDS]: { title: '分享记录', requireAuth: true, requireSign: false, allowFrozen: false, owner: null, surface: 'dealer' },
  [SHARE_RETAIL_SEARCH]: { title: '商品查询', requireAuth: false, requireSign: false, allowFrozen: true, owner: null, surface: 'share' },
  [PUBLIC_STOCK_SEARCH]: { title: '库存查询', requireAuth: false, requireSign: false, allowFrozen: true, owner: null, surface: 'share' },
  [SHARE_RETAIL]: { title: '分享选购', requireAuth: false, requireSign: false, allowFrozen: true, owner: null, surface: 'share' },
  [PUBLIC_STOCK]: { title: '公开库存', requireAuth: false, requireSign: false, allowFrozen: true, owner: null, surface: 'share' },
  [PUBLIC_STOCK_DETAIL]: { title: '规格库存', requireAuth: false, requireSign: false, allowFrozen: true, owner: null, surface: 'share' },

  // ===== commerce 分包 =====
  [HOME_SECTION]: { title: '商品专区', requireAuth: true, requireSign: false, allowFrozen: false, owner: null },
  [ANNOUNCEMENTS]: { title: '平台公告', requireAuth: true, requireSign: false, allowFrozen: false, owner: null },
  [ANNOUNCEMENT_DETAIL]: { title: '公告详情', requireAuth: true, requireSign: false, allowFrozen: false, owner: null },
  [PRODUCT_LIST]: {
    requiredPermission: 'PURCHASE_CATALOG',
    title: '商品列表',
    requireAuth: true,
    requireSign: false,
    allowFrozen: false,
    owner: null,
  },
  [PRODUCT_DETAIL]: {
    requiredPermission: 'PURCHASE_CATALOG',
    title: '商品详情',
    requireAuth: true,
    requireSign: false,
    allowFrozen: false,
    owner: null,
  },
  [PRODUCT_VARIANTS]: {
    requiredPermission: 'PURCHASE_CATALOG',
    title: '批量采购',
    requireAuth: true,
    requireSign: true,
    allowFrozen: false,
    owner: null,
  },
  [CART]: {
    requiredPermission: 'PURCHASE_CATALOG',
    title: '购物车',
    requireAuth: true,
    requireSign: true,
    allowFrozen: false,
    owner: null,
  },
  [CHECKOUT]: {
    title: '确认订单',
    requireAuth: true,
    requireSign: true,
    allowFrozen: false,
    requiredPermission: 'ORDER_CREATE',
    owner: null,
  },

  // ===== order 分包 =====
  [ORDER_LIST]: {
    title: '我的订单',
    requireAuth: true,
    requireSign: true,
    allowFrozen: false,
    requiredPermission: 'ORDER_VIEW',
    owner: null,
  },
  [ORDER_LOGISTICS]: {
    title: '物流详情', requireAuth: true, requireSign: true,
    allowFrozen: false, requiredPermission: 'ORDER_VIEW', owner: null,
  },
  [ORDER_DETAIL]: {
    title: '订单详情',
    requireAuth: true,
    requireSign: true,
    allowFrozen: false,
    requiredPermission: 'ORDER_VIEW', anyPermission: ['ORDER_VIEW', 'RETAIL_SHARE_VIEW'],
    owner: null,
  },
  [PAY_PAGE]: {
    title: '收银台',
    requireAuth: true,
    requireSign: true,
    allowFrozen: false,
    requiredPermission: 'COMBINATION_PAY_PARTICIPATE',
    owner: null,
  },
  [FULFILLMENT_SPLIT]: {
    title: '订单按地址拆单',
    requireAuth: true,
    requireSign: true,
    allowFrozen: false,
    requiredPermission: 'ORDER_CREATE',
    owner: null,
  },
  [APPLY_AFTER_SALE]: {
    requiredPermission: 'ORDER_RETURN',
    title: '申请售后',
    requireAuth: true,
    requireSign: true,
    allowFrozen: false,
    owner: null,
  },
  [APPLY_INVENTORY_AFTER_SALE]: {
    title: '库存售后申请',
    requireAuth: true,
    requireSign: true,
    allowFrozen: false,
    requiredPermission: 'INVENTORY_RETURN',
    owner: null,
  },
  [AFTER_SALE_LIST]: {
    anyPermission: ['ORDER_VIEW', 'INVENTORY_VIEW'],
    title: '售后记录',
    requireAuth: true,
    requireSign: true,
    allowFrozen: false,
    owner: null,
  },
  [AFTER_SALE_DETAIL]: {
    anyPermission: ['ORDER_VIEW', 'INVENTORY_VIEW'],
    title: '售后详情',
    requireAuth: true,
    requireSign: true,
    allowFrozen: false,
    owner: null,
  },
  [CANCEL_ORDER]: {
    title: '取消订单',
    requireAuth: true,
    requireSign: true,
    allowFrozen: false,
    requiredPermission: 'ORDER_CANCEL',
    owner: null,
  },

  // ===== account 分包 =====
  [ACCOUNT_CENTER]: {
    title: '经销商中心',
    requireAuth: true,
    requireSign: false,
    allowFrozen: true,
    owner: null,
  },
  [ACCOUNT_PROFILE]: {
    title: '账户信息',
    requireAuth: true,
    requireSign: false,
    allowFrozen: true,
    owner: null,
  },
  [ADDRESS]: {
    requiredPermission: 'PURCHASE_CATALOG',
    title: '地址管理',
    requireAuth: true,
    requireSign: true,
    allowFrozen: false,
    owner: null,
  },
  [ADDRESS_FORM]: {
    requiredPermission: 'PURCHASE_CATALOG',
    title: '新增/编辑收货地址',
    requireAuth: true,
    requireSign: true,
    allowFrozen: false,
    owner: null,
  },
  [SUB_ACCOUNT]: {
    title: '子账号管理',
    requireAuth: true,
    requireSign: false,
    allowFrozen: true,
    owner: 'main',
  },
  [SECURITY]: {
    title: '安全设置',
    requireAuth: true,
    requireSign: false,
    allowFrozen: false,
    owner: null,
  },
  [FUND_CENTER]: { title: '资金中心', requireAuth: true, requireSign: true, allowFrozen: false, requiredPermission: 'BALANCE_VIEW', owner: null, surface: 'dealer' },
  [RECHARGE]: {
    title: '充值',
    requireAuth: true,
    requireSign: true,
    allowFrozen: false,
    requiredPermission: 'BALANCE_VIEW', anyPermission: ['ONLINE_RECHARGE', 'BANK_RECHARGE'],
    owner: null,
  },
  [RECHARGE_DETAIL]: {
    title: '充值详情',
    requireAuth: true,
    requireSign: true,
    allowFrozen: true,
    requiredPermission: 'BALANCE_VIEW',
    owner: null,
  },
  [RECHARGE_RECORDS]: {
    title: '充值记录',
    requireAuth: true,
    requireSign: true,
    allowFrozen: true,
    requiredPermission: 'BALANCE_VIEW',
    owner: null,
  },
  [FUND_FLOW]: {
    title: '资金流水',
    requireAuth: true,
    requireSign: true,
    allowFrozen: true,
    requiredPermission: 'BALANCE_VIEW',
    owner: null,
  },
  [EXPRESS_FEES]: { title: '快递费用', requireAuth: true, requireSign: true, requiredPermission: 'BALANCE_VIEW', allowFrozen: false, owner: null },
  [EXPRESS_FEE_PAY]: { title: '快递费用支付', requireAuth: true, requireSign: true, requiredPermission: 'EXPRESS_FEE_PAY', allowFrozen: false, owner: null },
  [BILL_LIST]: {
    title: '账单列表',
    requireAuth: true,
    requireSign: true,
    allowFrozen: true,
    requiredPermission: 'BALANCE_VIEW',
    owner: null,
  },
  [WITHDRAWAL]: { title: '提现中心', requireAuth: true, requireSign: true, allowFrozen: false, owner: 'main', surface: 'dealer' },
  [WITHDRAWAL_DETAIL]: { title: '提现明细', requireAuth: true, requireSign: true, allowFrozen: false, owner: 'main', surface: 'dealer' },
  [WITHDRAWAL_BANK_CARDS]: { title: '银行卡管理', requireAuth: true, requireSign: true, allowFrozen: false, owner: 'main', surface: 'dealer' },
  [INVOICE_TITLES]: { title: '发票抬头', requireAuth: true, requireSign: true, allowFrozen: false, owner: null },
  [INVOICE]: {
    title: '发票管理',
    requireAuth: true,
    requireSign: true,
    allowFrozen: false,
    owner: null,
  },
  [VOUCHER]: {
    title: '代金券',
    requireAuth: true,
    requireSign: true,
    allowFrozen: false,
    owner: null,
  },
  [LANGUAGE]: {
    title: '语言设置',
    requireAuth: false,
    requireSign: false,
    allowFrozen: true,
    owner: null,
  },
  [SETTINGS]: {
    title: '设置',
    requireAuth: true,
    requireSign: false,
    allowFrozen: false,
    owner: null,
  },
  [NOTIFICATION_SETTINGS]: {
    title: '消息通知',
    requireAuth: true,
    requireSign: false,
    allowFrozen: false,
    owner: null,
  },
  [SUB_ACCOUNT_FORM]: {
    title: '新增/编辑子账户',
    requireAuth: true,
    requireSign: false,
    allowFrozen: true,
    owner: 'main',
  },
  [DEALER_INVENTORY]: {
    title: '库存列表',
    requireAuth: true,
    requireSign: true,
    allowFrozen: false,
    requiredPermission: 'INVENTORY_VIEW',
    owner: null,
  },
  [DEALER_INVENTORY_OVERVIEW]: {
    title: '库存汇总', requireAuth: true, requireSign: true, allowFrozen: false,
    requiredPermission: 'INVENTORY_VIEW', owner: null,
  },
  [DEALER_INVENTORY_LEDGER]: {
    title: '库存流水', requireAuth: true, requireSign: true, allowFrozen: false,
    requiredPermission: 'INVENTORY_VIEW', owner: null,
  },
  [DEALER_INVENTORY_DETAIL]: {
    title: '库存详情',
    requireAuth: true,
    requireSign: true,
    allowFrozen: false,
    requiredPermission: 'INVENTORY_VIEW',
    owner: null,
  },

  // ===== content 分包 =====
  [NEWS]: {
    title: '资讯',
    requireAuth: true,
    requireSign: false,
    allowFrozen: false,
    owner: null,
  },
  [NEWS_DETAIL]: {
    title: '内容详情',
    requireAuth: true,
    requireSign: false,
    allowFrozen: false,
    owner: null,
  },
  [MANUAL]: {
    title: '产品手册',
    requireAuth: true,
    requireSign: false,
    allowFrozen: false,
    owner: null,
  },
  [MANUAL_PREVIEW]: {
    title: '产品手册预览',
    requireAuth: true,
    requireSign: false,
    allowFrozen: false,
    owner: null,
  },
  [CREDIT_FLOW]: {
    title: '实欠变动',
    requireAuth: true,
    requireSign: true,
    allowFrozen: true,
    requiredPermission: 'BALANCE_VIEW',
    owner: null,
  },
  [MANUAL_PDF_PREVIEW]: {
    title: '产品手册预览',
    requireAuth: true,
    requireSign: false,
    allowFrozen: false,
    owner: null,
  },
  [MESSAGE]: {
    title: '消息中心',
    requireAuth: true,
    requireSign: false,
    allowFrozen: false,
    owner: null,
  },
  [MESSAGE_LIST]: { title: '分类消息', requireAuth: true, requireSign: false, allowFrozen: false, owner: null },
  [MESSAGE_DETAIL]: {
    title: '消息详情',
    requireAuth: true,
    requireSign: false,
    allowFrozen: false,
    owner: null,
  },
  [HELP_DETAIL]: { title: '帮助详情', requireAuth: true, requireSign: false, allowFrozen: true, owner: null },
  [HELP]: {
    title: '帮助中心',
    requireAuth: true,
    requireSign: false,
    allowFrozen: true,
    owner: null,
  },
  [ABOUT]: {
    title: '关于 App',
    requireAuth: true,
    requireSign: false,
    allowFrozen: true,
    owner: null,
  },
  [COMPANY]: {
    title: '关于我们',
    requireAuth: true,
    requireSign: false,
    allowFrozen: false,
    owner: null,
  },
})

// ==================== 派生集合（从 ROUTE_META 推导，避免独立维护两份列表）====================

/**
 * 可免登录访问的页面路径集合。
 * 由 ROUTE_META.requireAuth === false 自动推导。
 */
export const PUBLIC_ROUTES = Object.freeze(
  new Set(
    Object.keys(ROUTE_META).filter(path => ROUTE_META[path].requireAuth === false),
  ),
)

/**
 * 冻结账号仍可访问的页面路径集合。
 * 由 ROUTE_META.allowFrozen === true 自动推导。
 */
export const FROZEN_ALLOWED_ROUTES = Object.freeze(
  new Set(
    Object.keys(ROUTE_META).filter(path => ROUTE_META[path].allowFrozen === true),
  ),
)

/**
 * 根据标准化 path 读取精确 routeMeta。
 * 如果 path 未在 ROUTE_META 中注册，返回 null（由调用方判定）。
 */
export function getRouteMeta(path) {
  return ROUTE_META[path] || null
}

// ==================== 默认导航目标 ====================

export const DEFAULT_LOGIN_REDIRECT = HOME
export const DEFAULT_LOGOUT_REDIRECT = LOGIN

// ==================== 查询字符串构造 ====================

/**
 * 把普通对象编码成 query 字符串（不含前缀 '?'）。
 *
 * 规则：
 *   - 参数本身必须是 plain object，否则在开发与测试环境抛 TypeError
 *   - 顶层 array / string / number / boolean 参数抛 TypeError
 *   - value 为 undefined / null 的项被忽略
 *   - value 为 primitive 类型（string/number/boolean）时编码其字符串形式
 *   - value 为 plain object 时抛 TypeError（避免 [object Object]）
 *   - key 与 value 都经 encodeURIComponent 编码
 *
 * @param {Record<string, any>} params
 * @returns {string}
 */
export function buildQuery(params) {
  // 接受 undefined / null 时不输出
  if (params === undefined || params === null) return ''

  // 必须在开发/测试环境拒绝 primitive / array / function
  if (typeof params !== 'object' || Array.isArray(params) || params === null) {
    throw new TypeError(
      `[routes.buildQuery] 参数必须是 plain object，收到 ${typeof params}`,
    )
  }

  const parts = []
  for (const key of Object.keys(params)) {
    const value = params[key]
    if (value === undefined || value === null) continue
    if (typeof value === 'object') {
      if (Array.isArray(value)) {
        // 数组可以展开为重复 key
        for (const item of value) {
          if (item === undefined || item === null) continue
          if (typeof item === 'object') {
            throw new TypeError(
              `[routes.buildQuery] 数组元素不能是对象 (key=${key})`,
            )
          }
          parts.push(
            `${encodeURIComponent(key)}=${encodeURIComponent(String(item))}`,
          )
        }
        continue
      }
      throw new TypeError(
        `[routes.buildQuery] 对象 value 不允许，会生成 [object Object] (key=${key})`,
      )
    }
    parts.push(
      `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`,
    )
  }
  return parts.join('&')
}

// ==================== 有效 ID 校验 ====================

/**
 * 有效 ID 是非空字符串或大于 0 的有限数字。
 * 字符串 ID 必须 trim。
 */
function normalizeId(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : null
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : null
  }
  return null
}

function assertValidId(value, factoryName) {
  const normalized = normalizeId(value)
  if (normalized === null) {
    throw new Error(
      `[routes.${factoryName}] 缺少有效 ID（需要非空字符串或大于 0 的数字，收到 ${JSON.stringify(value)}）`,
    )
  }
  return normalized
}

// ==================== 语义化路由工厂 ====================

/**
 * 返回 `${base}?${query}` 或 `${base}`。
 * 保证同一个 base 不会出现两个 '?'。
 */
function withQuery(base, params) {
  const qs = buildQuery(params)
  if (!qs) return base
  return `${base}?${qs}`
}

/** 库存查询路由只传受保护访问凭据和原到期时间，不携带经销商身份。 */
function publicStockQuery({ access, expires } = {}) {
  if (!access) return {}
  if (typeof access !== 'string' || !/^[A-Za-z0-9_-]{40,2048}$/.test(access)
    || (expires && !/^\d{10}$/.test(String(expires)))) throw new TypeError('Invalid stock link')
  return { access, ...(expires ? { expires: String(expires) } : {}) }
}

export const routes = {
  share: {
    /** 原码从不作为内部路由参数，只接受公开上下文和非敏感草稿定位。 */
    retail: ({ entry, contextId, draftId } = {}) => {
      const draft = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value)
      if (entry !== undefined) {
        if (!draft(entry) || contextId !== undefined || draftId !== undefined) throw new TypeError('Invalid share entry')
        return withQuery(SHARE_RETAIL, { entry })
      }
      if (contextId === undefined && draftId === undefined) return SHARE_RETAIL
      if (typeof contextId !== 'string' || !/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(contextId) || !draft(draftId)) throw new TypeError('Invalid share context')
      return withQuery(SHARE_RETAIL, { contextId, draftId })
    },
    home: () => DEALER_SHARE,
    generate: () => DEALER_SHARE_GENERATE,
    records: () => DEALER_SHARE_RECORDS,
    /** 查询页只携带公开上下文定位，仍须Cookie授权。 */
    retailSearch: (access, categoryId) => {
      if (!access?.contextId || !access?.draftId || access.entry !== undefined) throw new TypeError('Invalid share search')
      const base = routes.share.retail(access).replace(SHARE_RETAIL, SHARE_RETAIL_SEARCH)
      return categoryId == null ? base : base + '&' + buildQuery({ categoryId: assertValidId(categoryId, 'share.retailSearch') })
    },
    /** 库存查询沿用原链接凭据。 */
    publicStockSearch: (access = {}, categoryId) => withQuery(PUBLIC_STOCK_SEARCH, { ...publicStockQuery(access), ...(categoryId == null ? {} : { categoryId: assertValidId(categoryId, 'share.publicStockSearch') }) }),
    publicStock: (access = {}) => withQuery(PUBLIC_STOCK, publicStockQuery(access)),
    publicStockDetail: (productId, access = {}) => {
      if (typeof productId === 'number' && !Number.isSafeInteger(productId)) throw new TypeError('Invalid share product ID')
      const id = String(assertValidId(productId, 'share.publicStockDetail'))
      if (!/^[1-9]\d{0,18}$/.test(id) || (id.length === 19 && id > '9223372036854775807')) throw new TypeError('Invalid share product ID')
      return withQuery(PUBLIC_STOCK_DETAIL, { productId: id, ...publicStockQuery(access) })
    },
  },
  startup: () => STARTUP,
  home: () => HOME,

  auth: {
    login: ({ redirect, account } = {}) =>
      withQuery(LOGIN, { redirect, account }),
    applySign: ({ source } = {}) => withQuery(APPLY_SIGN, { source }),
    applicationProgress: ({ identifier } = {}) => withQuery(APPLICATION_PROGRESS, { identifier }),
    agreement: ({ type = 'user' } = {}) =>
      withQuery(AGREEMENT, { type }),
    accountStatus: ({ reason } = {}) =>
      withQuery(ACCOUNT_STATUS, reason ? { reason } : null),
  },

  commerce: {
    homeSection: ({ homePageId, componentId, configStamp } = {}) => withQuery(HOME_SECTION, { homePageId: assertValidId(homePageId, 'homeSection'), componentId: assertValidId(componentId, 'homeSection'), configStamp }),
    productPurchase: productId => withQuery(PRODUCT_DETAIL, { productId: assertValidId(productId, 'productPurchase'), openPurchase: 1 }),
    productList: ({ categoryId, keyword, mode } = {}) =>
      withQuery(PRODUCT_LIST, { categoryId, keyword, mode }),
    productDetail: (productId) => {
      const id = assertValidId(productId, 'productDetail')
      return withQuery(PRODUCT_DETAIL, { productId: id })
    },
    productVariants: (productId) => {
      const id = assertValidId(productId, 'productVariants')
      return withQuery(PRODUCT_VARIANTS, { productId: id })
    },
    cart: () => CART,
    checkout: ({ source = 'cart' } = {}) =>
      withQuery(CHECKOUT, { source }),
  },

  order: {
    logistics: (orderId) => withQuery(ORDER_LOGISTICS, { orderId: assertValidId(orderId, 'order.logistics') }),
    list: ({ status, reviewStatus, selectMode } = {}) =>
      withQuery(ORDER_LIST, { status, reviewStatus, selectMode }),
    detail: (orderId) => {
      const id = assertValidId(orderId, 'order.detail')
      return withQuery(ORDER_DETAIL, { orderId: id })
    },
    pay: (orderId, { paymentMode, paymentChannel } = {}) => {
      const id = assertValidId(orderId, 'order.pay')
      return withQuery(PAY_PAGE, {
        orderId: id,
        ...(paymentMode ? { paymentMode } : null),
        ...(paymentChannel ? { paymentChannel } : null),
      })
    },
    checkoutPay: (checkoutBatchId) =>
      withQuery(PAY_PAGE, { checkoutBatchId: assertValidId(checkoutBatchId, 'order.checkoutPay') }),
    fulfillmentSplit: (orderId) => {
      const id = assertValidId(orderId, 'order.fulfillmentSplit')
      return withQuery(FULFILLMENT_SPLIT, { orderId: id })
    },
    afterSaleApply: (orderId, orderNo) => {
      const id = assertValidId(orderId, 'order.afterSaleApply')
      return withQuery(APPLY_AFTER_SALE, { orderId: id, orderNo })
    },
    inventoryAfterSaleApply: ({ skuId } = {}) => withQuery(APPLY_INVENTORY_AFTER_SALE, skuId == null ? null : { skuId: assertValidId(skuId, 'inventoryAfterSaleApply') }),
    afterSaleDetail: (afterSaleId) => withQuery(AFTER_SALE_DETAIL, { afterSaleId: assertValidId(afterSaleId, 'order.afterSaleDetail') }),
    afterSaleList: ({ afterSaleId } = {}) => withQuery(AFTER_SALE_LIST, { afterSaleId }),
    cancelOrder: (orderId, extra = {}) => {
      const id = assertValidId(orderId, 'order.cancelOrder')
      const params = { orderId: id, ...extra }
      return withQuery(CANCEL_ORDER, params)
    },
  },

  account: {
    center: () => ACCOUNT_CENTER,
    profile: () => ACCOUNT_PROFILE,
    address: ({ selectMode } = {}) =>
      withQuery(ADDRESS, selectMode ? { selectMode } : null),
    addressForm: ({ addressId, selectMode } = {}) =>
      withQuery(ADDRESS_FORM, { addressId, selectMode }),
    subAccount: () => SUB_ACCOUNT,
    subAccountForm: ({ accountId, username, realName, mobile, status, permissions, version, shareVersion } = {}) =>
      withQuery(SUB_ACCOUNT_FORM, { accountId, username, realName, mobile, status, permissions, version, shareVersion }),
    inventory: ({ stockStatus } = {}) => withQuery(DEALER_INVENTORY, { stockStatus }),
    inventoryOverview: () => DEALER_INVENTORY_OVERVIEW,
    inventoryLedger: ({ skuId } = {}) => withQuery(DEALER_INVENTORY_LEDGER,
      skuId == null ? null : { skuId: assertValidId(skuId, 'account.inventoryLedger') }),
    inventoryDetail: (skuId) => {
      const id = assertValidId(skuId, 'account.inventoryDetail')
      return withQuery(DEALER_INVENTORY_DETAIL, { skuId: id })
    },
    security: () => SECURITY,
    fundCenter: () => FUND_CENTER,
    recharge: ({ orderId, checkoutBatchId, amount, channel, fundAccountCode } = {}) =>
      withQuery(RECHARGE, { orderId, checkoutBatchId, amount, channel, fundAccountCode }),
    rechargeRecords: () => RECHARGE_RECORDS,
    rechargeDetail: rechargeNo => withQuery(RECHARGE_DETAIL, { rechargeNo }),
    fundFlow: () => FUND_FLOW,
    creditFlow: () => CREDIT_FLOW,
    expressFees: ({ status } = {}) => withQuery(EXPRESS_FEES, { status }),
    expressFeePay: feeId => withQuery(EXPRESS_FEE_PAY, { feeId: assertValidId(feeId, 'account.expressFeePay') }),
    billList: () => BILL_LIST,
    withdrawal: ({ mode } = {}) => withQuery(WITHDRAWAL, { mode }),
    withdrawalDetail: withdrawalId => withQuery(WITHDRAWAL_DETAIL, {
      withdrawalId: assertValidId(withdrawalId, 'account.withdrawalDetail'),
    }),
    withdrawalBankCards: (params = {}) => withQuery(WITHDRAWAL_BANK_CARDS, { selectMode: params.selectMode }),
    withdrawalReceiptPreview: (withdrawalId) => withQuery(MANUAL_PDF_PREVIEW, {
      withdrawalId: assertValidId(withdrawalId, 'account.withdrawalReceiptPreview'),
    }),
    invoice: () => INVOICE,
    invoiceTitles: (params = {}) => withQuery(INVOICE_TITLES, { selectMode: params.selectMode }),
    invoicePdfPreview: (invoiceId) => withQuery(MANUAL_PDF_PREVIEW, {
      invoiceId: assertValidId(invoiceId, 'account.invoicePdfPreview'),
    }),
    voucher: () => VOUCHER,
    language: () => LANGUAGE,
    settings: () => SETTINGS,
    notificationSettings: () => NOTIFICATION_SETTINGS,
  },

  content: {
    announcements: () => ANNOUNCEMENTS,
    announcementDetail: id => withQuery(ANNOUNCEMENT_DETAIL, { announcementId: assertValidId(id, 'announcementDetail') }),
    news: () => NEWS,
    newsDetail: (id) => {
      const validId = assertValidId(id, 'content.newsDetail')
      return withQuery(NEWS_DETAIL, { id: validId })
    },
    manual: () => MANUAL,
    /**
     * 手册预览。
     * @param {string} manualId 手册 ID（注意：来自新闻流的 item.id 实际为 newsId，调用方必须自行确认是手册类型后传入真实 manualId）
     * @param {{ needConfirm?: boolean }} [options]
     */
    manualPreview: (manualId, { needConfirm = false } = {}) => {
      const id = assertValidId(manualId, 'content.manualPreview')
      return withQuery(MANUAL_PREVIEW, { manualId: id, needConfirm })
    },
    manualPdfPreview: (manualId) => {
      const id = assertValidId(manualId, 'content.manualPdfPreview')
      return withQuery(MANUAL_PDF_PREVIEW, { manualId: id })
    },
    messages: () => MESSAGE,
    messageList: (type = 'business') => withQuery(MESSAGE_LIST, { type: ['business', '1', '2', '3', '4'].includes(String(type)) ? String(type) : 'business' }),
    messageDetail: (messageId) => {
      const id = assertValidId(messageId, 'content.messageDetail')
      return withQuery(MESSAGE_DETAIL, { messageId: id })
    },
    help: () => HELP,
    helpDetail: articleId => withQuery(HELP_DETAIL, { articleId: assertValidId(articleId, 'content.helpDetail') }),
    about: () => ABOUT,
    company: () => COMPANY,
  },
}

// ==================== URL 标准化与注册判定 ====================

/**
 * 去掉 query、hash，保留开头 '/'。
 * 对空值返回空字符串。
 */
export function normalizeRoutePath(url) {
  if (!url || typeof url !== 'string') return ''
  // 去掉 hash
  let cleaned = url.split('#')[0]
  // 去掉 query
  cleaned = cleaned.split('?')[0]
  // 确保以 / 开头
  if (!cleaned.startsWith('/')) cleaned = `/${cleaned}`
  return internalSharePath(cleaned)
}

/**
 * 是否为 pages.json 注册的内部路由。
 * @param {string} url
 */
export function isRegisteredRoute(url) {
  const normalized = normalizeRoutePath(url)
  if (!normalized) return false
  return REGISTERED_ROUTES_SET.has(normalized)
}

/**
 * 校验登录 redirect 目标是否安全。
 *
 * 拒绝：
 *   - http:// / https:// / // 外链
 *   - javascript: / data: 协议
 *   - 路径穿越（包含 ..）
 *   - 未在 REGISTERED_ROUTES 注册的内部地址
 *   - startup、login 自循环目标
 *
 * 不合法时返回 fallbackUrl（默认首页）。
 */
export function sanitizeRedirect(url, fallbackUrl) {
  const fallback = typeof fallbackUrl === 'string' ? fallbackUrl : HOME

  if (!url || typeof url !== 'string') return fallback
  const trimmed = url.trim()
  if (!trimmed) return fallback

  // 拒绝绝对协议 / 伪协议
  if (/^(https?:)?\/\//i.test(trimmed)) return fallback
  if (/^javascript:/i.test(trimmed)) return fallback
  if (/^data:/i.test(trimmed)) return fallback

  // 路径标准化后判定
  const normalized = normalizeRoutePath(trimmed)

  // 不允许路径穿越
  if (normalized.includes('..')) return fallback

  // 拒绝未注册路由
  if (!REGISTERED_ROUTES_SET.has(normalized)) return fallback

  // 自循环目标拒绝
  if (normalized === normalizeRoutePath(STARTUP)) return fallback
  if (normalized === normalizeRoutePath(LOGIN)) return fallback

  return trimmed
}
