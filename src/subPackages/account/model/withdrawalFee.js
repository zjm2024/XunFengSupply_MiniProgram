/** 以分和万分比试算。拆开整万分和余数，避免大金额乘法丢失精度。 */
export function withdrawalQuote(value, rate) {
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(value) || !Number.isFinite(rate) || rate < 0 || rate >= 100) return null
  const points = Math.round(rate * 100)
  if (points / 100 !== rate) return null

  const cents = Math.round(Number(value) * 100)
  if (!cents) return null
  const fee = Math.floor(cents / 10000) * points + Math.floor(((cents % 10000) * points + 5000) / 10000)
  return { fee: fee / 100, payout: (cents - fee) / 100 }
}
