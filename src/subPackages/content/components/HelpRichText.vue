<template>
  <rich-text class="help-rich-text" :nodes="renderedContent" :selectable="true" />
</template>

<script setup>
import { ref, watch, onScopeDispose } from 'vue'
import { formatHelpRichText, decodeHelpImageSource, escapeHelpImageSource } from '../utils/helpRichText.js'
import { getCachedResource, getCachedResourcePath, isWebResourcePlatform } from '@/shared/utils/resourceCache.js'

const props = defineProps({
  html: { type: String, default: '' },
  text: { type: String, default: '' },
  active: { type: Boolean, default: true },
})
const renderedContent = ref('')
const placeholder = '/static/images/image-placeholder.svg'
let generation = 0

watch(() => [props.html, props.text, props.active], async ([html, text, active]) => {
  const current = ++generation
  if (!active) return
  const content = formatHelpRichText(html, text)
  const platform = typeof uni !== 'undefined' ? uni.getSystemInfoSync?.()?.uniPlatform : ''
  if (isWebResourcePlatform() || String(platform || '').startsWith('mp-')) {
    renderedContent.value = content
    return
  }
  const pattern = /(<img\b[^>]*?\s+src\s*=\s*)(["'])(https?:\/\/[^"']+)\2/gi
  const replaceImages = paths => content.replace(pattern, (_all, prefix, quote, url) => {
    const source = decodeHelpImageSource(url)
    return prefix + quote + escapeHelpImageSource(paths.get(source) || getCachedResourcePath(source, { kind: 'image' }) || placeholder) + quote
  })
  renderedContent.value = replaceImages(new Map())
  try {
    const urls = [...new Set([...content.matchAll(pattern)].map(match => decodeHelpImageSource(match[3])))]
    const paths = await Promise.all(urls.map(async url => {
      const cached = await getCachedResource(url, { kind: 'image' }).catch(() => placeholder)
      return [url, cached === url ? placeholder : cached]
    }))
    if (generation === current) renderedContent.value = replaceImages(new Map(paths))
  } catch {
    // 单张图片失败不阻塞操作步骤，继续保留已命中的图片和占位。
  }
}, { immediate: true })
onScopeDispose(() => { generation++ })
</script>

<style scoped>
.help-rich-text { display: block; min-width: 0; margin-top: 24px; overflow-wrap: anywhere; }
</style>
