/** 为每条gap建立可定位清单；Grid别名与Flex兼容分开统计。 */
export function collectGapInventory(file, root) {
  const rows = []
  root.walkRules(rule => {
    const declarations = rule.nodes.filter(node => node.type === 'decl')
    const gaps = declarations.filter(node => /^(gap|row-gap|column-gap)$/.test(node.prop))
    if (!gaps.length) return
    const display = declarations.filter(node => node.prop === 'display').at(-1)?.value || 'inherited-rule'
    const context = []
    for (let parent = rule.parent; parent?.type !== 'root' && parent; parent = parent.parent) {
      if (parent.type === 'atrule') context.unshift('@' + parent.name + ' ' + parent.params)
    }
    rows.push({ file, selector: rule.selector, context, display,
      direction: declarations.find(node => node.prop === 'flex-direction')?.value || null,
      wrap: declarations.find(node => node.prop === 'flex-wrap')?.value || null,
      gaps: gaps.map(node => ({ property: node.prop, value: node.value, important: !!node.important })),
      gridAliases: gaps.every(node => declarations.some(alias => alias.prop === 'grid-' + node.prop && alias.value === node.value)),
    })
  })
  return rows
}
