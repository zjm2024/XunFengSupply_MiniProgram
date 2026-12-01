/** 为旧版 Grid 内核保留间距别名；不推断 Flex gap 能力或改写布局。 */
export default function legacyGridGap() {
  return {
    postcssPlugin: 'supplychain-legacy-grid-gap',
    Declaration(declaration) {
      if (!['gap', 'row-gap', 'column-gap'].includes(declaration.prop)) return
      const property = 'grid-' + declaration.prop
      const previous = declaration.prev()
      if (previous?.type === 'decl' && previous.prop === property
        && previous.value === declaration.value && previous.important === declaration.important) return
      declaration.cloneBefore({ prop: property })
    },
  }
}
