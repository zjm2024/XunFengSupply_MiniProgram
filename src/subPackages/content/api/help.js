import { dispatch } from '@/shared/api/dispatchClient.js'
import { getLocale } from '@/shared/i18n/index.js'

const request = (method, params = {}) => dispatch('System', 'Mini.HelpCenterController', method, params)
export const getHelpCategories = () => request('GetCategories', { LanguageCode: getLocale() })
export const getHelpContact = () => request('GetContact')
export function getHelpArticles(params = {}) {
  return request('GetArticles', {
    PageNum: params.pageNum || 1, PageSize: params.pageSize || 20,
    CategoryId: params.categoryId || null, Keyword: params.keyword || null,
    Kind: params.kind ?? null, Recommended: params.recommended ?? null, LanguageCode: getLocale(),
  })
}
export const getHelpDetail = articleId => request('GetDetail', { ArticleId: articleId, LanguageCode: getLocale() })
