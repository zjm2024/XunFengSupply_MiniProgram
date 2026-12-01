/** 将现代布局简写展开为旧WebView可识别的等价物理属性；原声明保留。 */
export default function legacyLayout() {
  return {
    postcssPlugin: 'supplychain-legacy-layout',
    Declaration(declaration, { postcss }) {
      if (!declaration.prop.startsWith('--')) {
        declaration.value = declaration.value.replace(/env\(safe-area-inset-(top|right|bottom|left)(?:,\s*([^()]+))?\)/g,
          (_, side, fallback) => 'var(--page-safe-area-' + side + ', ' + (fallback?.trim() || '0px') + ')')
        const fallbackValue = /[dsl]vh\b/.test(declaration.value) ? declaration.value.replace(/[dsl]vh\b/g, 'vh')
          : declaration.prop === 'overflow-wrap' && declaration.value === 'anywhere' ? 'break-word' : null
        if (fallbackValue) {
          const previous = declaration.prev()
          if (previous?.prop !== declaration.prop || previous.value !== fallbackValue
            || previous.important !== declaration.important) declaration.cloneBefore({ value: fallbackValue })
        }
      }
      const values = postcss.list.space(declaration.value)
      let properties = []
      if (declaration.prop === 'inset' && values.length <= 4) {
        const [top, right = top, bottom = top, left = right] = values
        properties = [['top', top], ['right', right], ['bottom', bottom], ['left', left]]
      } else if (['place-items', 'place-content', 'place-self'].includes(declaration.prop)) {
        const suffix = declaration.prop.slice(6)
        // 当前项目使用单值center；复合baseline/safe等值保留原声明，不猜测拆分。
        if (values.length === 1) properties = [['align-' + suffix, values[0]], ['justify-' + suffix, values[0]]]
      } else {
        const pairs = {
          'padding-inline': ['padding-left', 'padding-right'],
          'margin-inline': ['margin-left', 'margin-right'],
          'padding-block': ['padding-top', 'padding-bottom'],
          'margin-block': ['margin-top', 'margin-bottom'],
          'inset-inline': ['left', 'right'],
          'inset-block': ['top', 'bottom'],
        }
        const sides = {
          'margin-inline-start': 'margin-left', 'margin-inline-end': 'margin-right',
          'padding-inline-start': 'padding-left', 'padding-inline-end': 'padding-right',
          'inset-inline-start': 'left', 'inset-inline-end': 'right',
          'margin-block-start': 'margin-top', 'margin-block-end': 'margin-bottom',
          'padding-block-start': 'padding-top', 'padding-block-end': 'padding-bottom',
        }
        if (pairs[declaration.prop] && values.length <= 2) {
          properties = pairs[declaration.prop].map((property, index) => [property, values[index] || values[0]])
        } else if (sides[declaration.prop]) properties = [[sides[declaration.prop], declaration.value]]
      }
      if (!properties.length) return
      const previous = []
      for (let node = declaration.prev(); node?.type === 'decl'; node = node.prev()) previous.push(node)
      for (const [prop, value] of properties) {
        const nearest = previous.find(node => node.prop === prop)
        if (nearest?.value === value && nearest.important === declaration.important) continue
        declaration.cloneBefore({ prop, value })
      }
    },
  }
}
