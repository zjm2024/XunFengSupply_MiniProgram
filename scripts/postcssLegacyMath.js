/** 明确列举项目尺寸函数的旧内核回退；仅在不支持min()时覆盖，不改现代布局。 */
const fallbacks = {
  'clamp(240px,32vw,360px)': property => [[property, '32vw'], ['min-width', '240px'], ['max-width', '360px']],
  'min(360px,calc(100vw-96px))': property => [[property, 'calc(100vw - 96px)'], ['max-height', '360px']],
  'min(var(--list-action-min-width,72px),100%)': property => [[property, '0px']],
  'min(56%,360px)': property => [[property, '56%']],
  'max(0px,calc((100%-1240px)/2))': property => [[property, '0px']],
  'min(100%,520px)': property => [[property, '100%'], ['max-width', '520px']],
  'min(100%,460px)': property => [[property, '100%'], ['max-width', '460px']],
  'min(960px,calc(100vw-24px))': property => [[property, 'calc(100vw - 24px)'], ['max-width', '960px']],
  'min(820px,calc(100vh-48px))': property => [[property, 'calc(100vh - 48px)'], ['max-height', '820px']],
  'min(820px,calc(100dvh-48px))': property => [[property, 'calc(100vh - 48px)'], ['max-height', '820px']],
  'min(520px,100%)': property => [[property, '100%']],
  'min(620rpx,100%)': property => [[property, '100%'], ['max-width', '620rpx']],
  'min(88vh,760px)': property => [[property, '88vh']],
  'min(430px,46vw)': property => [[property, '46vw'], ['max-width', '430px']],
  'max(24px,var(--page-safe-area-top,0px))22px18px': property => [[property, '24px 22px 18px']],
  '14px18pxmax(18px,var(--page-safe-area-bottom,0px))': property => [[property, '14px 18px 18px']],
  'min(78vh,680px)': property => [[property, '78vh']],
  'calc(min(78vh,680px)-250px)': property => [[property, 'calc(78vh - 250px)']],
  'min(100vw,540px)': property => [[property, '100vw'], ['max-height', '540px']],
  'max(560px,calc(136px+var(--spec-columns)*158px))': property => [[property, 'calc(136px + var(--spec-columns) * 158px)']],
  'min(60vh,520px)': property => [[property, '60vh']],
  'repeat(auto-fit,minmax(min(100%,5.5em),1fr))': property => [[property, 'repeat(auto-fit, minmax(5.5em, 1fr))']],
  'repeat(auto-fit,minmax(min(100%,8em),1fr))': property => [[property, 'repeat(auto-fit, minmax(8em, 1fr))']],
  'repeat(auto-fit,minmax(min(100%,112px),1fr))': property => [[property, 'repeat(auto-fit, minmax(112px, 1fr))']],
  'minmax(112px,min(220px,100%))': property => [[property, 'minmax(112px, 220px)']],
}
fallbacks["min(360px,100vw-96px)"] = fallbacks["min(360px,calc(100vw-96px))"]
fallbacks["min(960px,100vw-24px)"] = fallbacks["min(960px,calc(100vw-24px))"]
fallbacks["min(820px,100vh-48px)"] = fallbacks["min(820px,calc(100vh-48px))"]
fallbacks["min(820px,100dvh-48px)"] = fallbacks["min(820px,calc(100dvh-48px))"]
fallbacks["max(560px,136px+var(--spec-columns)*158px)"] = fallbacks["max(560px,calc(136px+var(--spec-columns)*158px))"]

export default function legacyMath() {
  return {
    postcssPlugin: 'supplychain-legacy-math',
    OnceExit(root, { postcss }) {
      root.walkRules(rule => {
        const declarations = []
        for (const node of rule.nodes || []) {
          if (node.type !== 'decl') continue
          const fallback = fallbacks[node.value.replace(/\s/g, '')]
          if (!fallback) continue
          for (const [prop, value] of fallback(node.prop)) declarations.push(node.clone({ prop, value }))
        }
        if (!declarations.length) return
        const fallbackRule = postcss.rule({ selector: rule.selector })
        fallbackRule.append(declarations)
        const guard = postcss.atRule({ name: 'supports', params: 'not (width: min(0px, 1px))' })
        guard.append(fallbackRule)
        const next = rule.next()
        if (next?.type === 'atrule' && next.name === 'supports' && next.params === guard.params
          && next.nodes?.[0]?.selector === rule.selector
          && JSON.stringify(next.nodes[0].nodes.map(node => [node.prop, node.value, !!node.important]))
            === JSON.stringify(declarations.map(node => [node.prop, node.value, !!node.important]))) return
        rule.after(guard)
      })
    },
  }
}
