/** 银行签名响应中的聚合码只有明确为HTTPS地址时才可打开，其他码内容继续扫码展示。 */
export function getCloudPayCashierUrl(value) {
  if (typeof value !== 'string' || value !== value.trim() || value.length > 300 || value.includes(String.fromCharCode(92)) || /[\u0000-\u0020\u007f]/.test(value)) return ''
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : ''
  } catch { return '' }
}

/** 只发起用户主动点击的收银台导航，打开或返回均不代表支付成功。 */
export function openCloudPayCashier(value, failureMessage) {
  const url = getCloudPayCashierUrl(value)
  if (!url) return false
  const platform = uni.getSystemInfoSync().uniPlatform
  if (platform === 'app' && typeof plus !== 'undefined' && plus.runtime?.openURL) {
    plus.runtime.openURL(url, () => uni.showToast({ title: failureMessage, icon: 'none' }))
    return true
  }
  if (platform === 'h5' && typeof window !== 'undefined') {
    window.location.assign(url)
    return true
  }
  return false
}
