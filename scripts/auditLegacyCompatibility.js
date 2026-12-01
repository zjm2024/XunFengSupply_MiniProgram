/** 审计自维护组件样式；尺寸函数缺少明确回退时返回失败。 */
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const sass = require('sass')
const postcss = require('postcss')
const { parse } = require('@vue/compiler-sfc')

const appRoot = path.resolve(__dirname, '..')
const sourceRoot = path.join(appRoot, 'src')
const output = path.resolve(process.argv[2] || path.join(appRoot, '.work/compat-audit'))
const excluded = new Set(['static', 'assets', 'uni_modules', 'uniCloud-aliyun', 'uniCloud-tcb', 'uniCloud-alipay'])

function sourceFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name)
    if (entry.isDirectory()) return excluded.has(entry.name) ? [] : sourceFiles(file)
    return /\.(vue|scss|css)$/.test(file) ? [file] : []
  })
}

function compileStyle(file, source) {
  const prefix = file.endsWith('uni.scss') ? '' : '@use "@/uni.scss" as *;\n'
  return sass.compileString(prefix + source, {
    url: pathToFileURL(file),
    loadPaths: [sourceRoot, path.dirname(file)],
    importers: [{
      findFileUrl(url) {
        return url.startsWith('@/') ? pathToFileURL(path.join(sourceRoot, url.slice(2))) : null
      },
    }],
    logger: { warn() {}, debug() {} },
  }).css
}

function guardedMath(rule) {
  for (let parent = rule.parent; parent; parent = parent.parent) {
    if (parent.type === 'atrule' && parent.name === 'supports'
      && /\b(min|max|clamp)\(/.test(parent.params) && !parent.params.trim().startsWith('not ')) return true
  }
  return false
}

function inspectStyle(file, root, math, enhancements) {
  const counts = { centering: 0, inset: 0, logical: 0, math: 0, env: 0, aspect: 0, flexGap: 0 }
  root.walkRules(rule => {
    for (const declaration of rule.nodes || []) {
      if (declaration.type !== 'decl') continue
      const { prop, value } = declaration
      if (/^place-/.test(prop)) counts.centering++
      if (prop === 'inset') counts.inset++
      if (/(?:inline|block)-(?:start|end)$|^(?:padding|margin)-(?:inline|block)$/.test(prop)) counts.logical++
      if (/\b(min|max|clamp)\(/.test(value)) {
        counts.math++
        math.push({
          file, selector: rule.selector, prop, value,
          guarded: guardedMath(rule),
          hasFallback: rule.next()?.type === 'atrule' && rule.next().params === 'not (width: min(0px, 1px))',
        })
      }
      if (/env\(/.test(value)) counts.env++
      if (prop === 'aspect-ratio') counts.aspect++
      if (['backdrop-filter', '-webkit-backdrop-filter', 'text-wrap'].includes(prop)) {
        enhancements.push({ file, selector: rule.selector, prop, value })
      }
    }
    if (rule.nodes?.some(node => node.prop === 'display' && /^(inline-)?flex$/.test(node.value))
      && rule.nodes?.some(node => /^(row-gap|column-gap|gap)$/.test(node.prop))) counts.flexGap++
  })
  return counts
}

async function main() {
  const { collectGapInventory } = await import(pathToFileURL(path.join(__dirname, 'collectGapInventory.js')).href)
  const gapInventory = []
  const plugins = await Promise.all(['postcssLegacyGridGap', 'postcssLegacyLayout', 'postcssLegacyMath']
    .map(name => import(pathToFileURL(path.join(__dirname, name + '.js')).href)))
  const files = sourceFiles(sourceRoot)
  const records = [], errors = [], math = [], enhancements = []
  let components = 0
  for (const file of files) {
    let source = fs.readFileSync(file, 'utf8')
    if (file.endsWith('.vue')) {
      components++
      source = parse(source).descriptor.styles.map(style => style.content).join('\n')
    }
    if (!source.trim()) continue
    const relative = path.relative(sourceRoot, file)
    try {
      const processed = await postcss(plugins.map(plugin => plugin.default()))
        .process(compileStyle(file, source), { from: undefined })
      gapInventory.push(...collectGapInventory(relative, processed.root))
      records.push({ file: relative, counts: inspectStyle(relative, processed.root, math, enhancements) })
    } catch (error) {
      errors.push({ file: relative, error: String(error).slice(0, 320) })
    }
  }
  const unhandledMath = math.filter(item => !item.hasFallback && !item.guarded)
  const result = {
    sourceStyleFiles: files.length, vueComponentsAndPages: components, processed: records.length,
    errors, unhandledMath, records, math, enhancements, gapInventory,
    gapCoverageComplete: false,
    gapCoverageNote: 'gap清单仅为排查输入，不是Flex兼容验收结果。状态按钮已有局部几何证据；其余须逐布局核对。',
    scope: '自维护Vue/SCSS/CSS；不扫描第三方静态PDF运行时、依赖包或原生SDK；Flex gap须按容器审查，不能凭此扫描宣布全部兼容。',
  }
  fs.mkdirSync(output, { recursive: true })
  fs.writeFileSync(path.join(output, 'gap-inventory.json'), JSON.stringify(gapInventory, null, 2))
  fs.writeFileSync(path.join(output, 'full-style-audit.json'), JSON.stringify(result, null, 2))
  console.log(JSON.stringify({ files: files.length, components, processed: records.length, errors, unhandledMath }, null, 2))
  if (errors.length || unhandledMath.length) process.exitCode = 1
}

main().catch(error => { console.error(error); process.exitCode = 1 })
