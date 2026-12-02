import { describe, it, expect, vi, afterEach } from 'vitest'
import * as vue from 'vue'
import { flushPromises } from '@vue/test-utils'
import { loadPageSetup } from './helpers/sfcHarness.js'
import { routes, ROUTE_META, REGISTERED_ROUTES } from '@/app/config/routes.js'
import { readFileSync } from 'node:fs'
const pages = []
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => { resolve=a; reject=b }); return { promise, resolve, reject } }
afterEach(() => { pages.splice(0).forEach(page => page.stop()); vi.unstubAllGlobals(); vi.doUnmock('@/shared/api/dispatchClient.js'); vi.doUnmock('@/shared/i18n/index.js') })
async function help(detail = false, overrides = {}) {
  const hooks = {}, locale = vue.ref('zh-CN'), user = vue.reactive({ isLoggedIn: true, userId: 1, dealerId: 1, permissions: [] })
  const api = { getHelpArticles: vi.fn().mockResolvedValue({ items: [], totalCount: 0 }), getHelpCategories: vi.fn().mockResolvedValue([]), getHelpContact: vi.fn().mockResolvedValue({ phone: '', email: '' }), getHelpDetail: vi.fn().mockResolvedValue({ articleId: 1, title: '真实内容', content: '正文' }), ...overrides }
  const navigateTo = vi.fn()
  const page = await loadPageSetup('subPackages/content/pages/help/' + (detail ? 'detail' : 'index') + '.vue', async id => {
    if (id === 'vue') return vue
    if (id === '@dcloudio/uni-app') return { onLoad: fn => { hooks.load=fn }, onShow: fn => { hooks.show=fn }, onHide: fn => { hooks.hide=fn }, onUnload: fn => { hooks.unload=fn } }
    if (id.includes('i18n/index')) return { t: key => key, getLocale: () => locale.value }
    if (id.includes('userStore')) return { useUserStore: () => user }
    if (id.includes('api/help')) return api
    if (id.includes('navigator')) return { navigator: { navigateTo } }
    if (id.includes('config/routes')) return { routes }
    if (id.includes('refreshAnimation')) return { waitForPaginationResult: promise => promise, waitForRefreshAnimation: () => Promise.resolve() }
    if (id.includes('utils/format')) return { formatDate: value => value }
    return { default: {} }
  }); pages.push(page); if (detail) hooks.load({ articleId: '1' }); hooks.show(); await flushPromises(); return { b: page.bindings, hooks, api, locale, user, navigateTo }
}
describe('帮助中心正式接口与页面行为', () => {
  it('API适配保留分类、用途、分页和当前语言，不传身份参数', async () => {
    const dispatch = vi.fn().mockResolvedValue({ items: [], totalCount: 0 })
    vi.doMock('@/shared/api/dispatchClient.js', () => ({ dispatch })); vi.doMock('@/shared/i18n/index.js', () => ({ getLocale: () => 'en-US' }))
    const api = await import('@/subPackages/content/api/help.js')
    await api.getHelpArticles({ pageNum: 2, pageSize: 20, categoryId: 4, keyword: 'refund', kind: 0 })
    expect(dispatch).toHaveBeenCalledWith('System', 'Mini.HelpCenterController', 'GetArticles', { PageNum: 2, PageSize: 20, CategoryId: 4, Keyword: 'refund', Kind: 0, Recommended: null, LanguageCode: 'en-US' })
  })
  it('新搜索先返回时，旧请求不得覆盖结果或结束新请求状态', async () => {
    const old = deferred(), fresh = deferred(); const api = vi.fn().mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise)
    const f = await help(false, { getHelpArticles: api }); f.b.draftKeyword.value = '新关键词'; f.b.search()
    fresh.resolve({ items: [{ articleId: 2, title: '新结果' }], totalCount: 1 }); await flushPromises()
    old.resolve({ items: [{ articleId: 1, title: '旧结果' }], totalCount: 1 }); await flushPromises()
    expect(f.b.items.value.map(item => item.articleId)).toEqual([2]); expect(f.b.loading.value).toBe(false)
  })
  it('下一页失败保留第一页和页码，重试仍请求第二页', async () => {
    const api = vi.fn().mockResolvedValueOnce({ items: [{ articleId: 1 }], totalCount: 2 }).mockRejectedValueOnce(new Error('断网')).mockResolvedValueOnce({ items: [{ articleId: 2 }], totalCount: 2 })
    const f = await help(false, { getHelpArticles: api }); await f.b.loadMore(); expect(f.b.page.value).toBe(1); expect(f.b.items.value).toHaveLength(1); expect(f.b.loadMoreStatus.value).toBe('error')
    await f.b.loadMore(); expect(api.mock.calls.slice(1).map(call => call[0].pageNum)).toEqual([2,2]); expect(f.b.items.value).toHaveLength(2)
  })
  it('页面隐藏使尚未返回的正文和客服请求失效', async () => {
    const article = deferred(), contact = deferred(); const f = await help(false, { getHelpArticles: vi.fn(() => article.promise), getHelpContact: vi.fn(() => contact.promise) })
    f.hooks.hide(); article.resolve({ items: [{ articleId: 9 }], totalCount: 1 }); contact.resolve({ phone: 'old' }); await flushPromises()
    expect(f.b.items.value).toEqual([]); expect(f.b.contact.value).toBe(null)
  })
  it('账号或语言变化立即清空旧结果并重新按当前上下文查询', async () => {
    const f = await help(false, { getHelpArticles: vi.fn().mockResolvedValue({ items: [{ articleId: 1 }], totalCount: 1 }) })
    f.api.getHelpArticles.mockResolvedValue({ items: [{ articleId: 2 }], totalCount: 1 }); f.user.userId = 2; await flushPromises()
    expect(f.b.items.value[0].articleId).toBe(2); f.locale.value = 'en-US'; await flushPromises(); expect(f.api.getHelpArticles).toHaveBeenCalledTimes(3)
  })
  it('文章使用独立已注册路由，不复用虚构产品手册ID', async () => {
    const f = await help(); f.b.openArticle({ articleId: 17 }); expect(f.navigateTo).toHaveBeenCalledWith('/subPackages/content/pages/help/detail?articleId=17')
    expect(REGISTERED_ROUTES).toContain('/subPackages/content/pages/help/detail'); expect(ROUTE_META['/subPackages/content/pages/help/detail'].requireAuth).toBe(true)
  })
  it('文章下线后刷新清除旧正文并显示真实接口错误', async () => {
    const f = await help(true); expect(f.b.article.value.content).toBe('正文')
    f.api.getHelpDetail.mockRejectedValue(new Error('内容已下线')); await f.b.load(); expect(f.b.article.value).toBe(null); expect(f.b.error.value).toBe('内容已下线')
  })
  it('未配置联系方式不拨号，正文按文本展示避免执行HTML', async () => {
    const makePhoneCall = vi.fn(); vi.stubGlobal('uni', { makePhoneCall }); const f = await help(); f.b.callService(); expect(makePhoneCall).not.toHaveBeenCalled()
    const source = readFileSync('src/subPackages/content/pages/help/detail.vue','utf8'); expect(source).toContain('{{ article.content }}'); expect(source).not.toContain('v-html')
  })
})

describe('售后操作迁移', () => {
  it('列表无卡片按钮，详情拥有订单导航和原资格下的取消动作', () => {
    const list = readFileSync('src/subPackages/order/pages/after-sale/list.vue','utf8'), detail = readFileSync('src/subPackages/order/pages/after-sale/detail.vue','utf8')
    const card = list.slice(list.indexOf('v-for="item in afterSaleList"'),list.indexOf('<AppLoadMore'))
    expect(card).not.toContain('<button'); expect(card).not.toContain('confirmCancel'); expect(card).toContain('viewAfterSale(item)'); expect(detail).toContain('canCancel'); expect(detail).toContain('viewOrder')
  })
  it('详情取消仅提交一次并重新读取实际状态，新流程不开放旧取消', async () => {
    const hooks = {}, cancel = vi.fn().mockResolvedValue(true), dialog = deferred(), detail = { afterSaleId: 1, afterSaleNo: 'AFT1', status: 0, workflowVersion: 1, orderId: 2, items: [], refundAmount: 5 }
    const get = vi.fn().mockResolvedValueOnce(detail).mockResolvedValue({ ...detail, status: 9 })
    vi.stubGlobal('uni',{showToast:vi.fn()})
    const page=await loadPageSetup('subPackages/order/pages/after-sale/detail.vue',async id=>{
      if(id==='vue')return vue
      if(id==='@dcloudio/uni-app')return {onLoad:fn=>{hooks.load=fn},onShow:fn=>{hooks.show=fn},onUnload:fn=>{hooks.unload=fn}}
      if(id.includes('i18n/index'))return {t:key=>key,getLocale:()=> 'zh-CN'}
      if(id.includes('api/afterSaleApi'))return {getAfterSaleDetail:get,getAfterSaleCarriers:vi.fn().mockResolvedValue([]),submitReturnLogistics:vi.fn(),cancelAfterSale:cancel}
      if(id.includes('useAppDialog'))return {openAppDialog:()=>dialog.promise}
      if(id.includes('navigator'))return {navigator:{navigateTo:vi.fn()}}
      if(id.includes('config/routes'))return {routes}
      if(id.includes('utils/format'))return {formatDateTimeSec:value=>value}
      if(id.includes('refreshAnimation'))return {waitForRefreshAnimation:()=>Promise.resolve()}
      return {default:{}}
    });pages.push(page);hooks.load({afterSaleId:1});await hooks.show();const b=page.bindings
    const first=b.confirmCancel();await b.confirmCancel();dialog.resolve(true);await first
    expect(cancel).toHaveBeenCalledTimes(1);expect(get).toHaveBeenCalledTimes(2);expect(b.detail.value.status).toBe(9);expect(b.canCancel.value).toBe(false)
    b.detail.value={...detail,workflowVersion:2};expect(b.canCancel.value).toBe(false)
    expect(b.detailActions.value.map(action=>action.key)).toEqual(['viewOrder'])
    b.actionMenu.value={keys:['cancel'],anchor:{left:0,top:0,bottom:20}}
    expect(b.overflowActions.value).toEqual([])
    b.selectDetailAction('cancel');await flushPromises();expect(cancel).toHaveBeenCalledTimes(1)
  })
})
