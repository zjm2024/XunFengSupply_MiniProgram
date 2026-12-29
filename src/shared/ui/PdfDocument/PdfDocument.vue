<template>
  <view class="pdf-document">
    <!-- #ifdef H5 -->
    <iframe class="pdf-document-frame" :src="readerUrl" :title="title" />
    <!-- #endif -->
    <!-- #ifdef APP-PLUS -->
    <view class="pdf-document-native" :config="nativeConfig" :change:config="pdfFrame.update" />
    <!-- #endif -->
    <!-- #ifdef MP-WEIXIN -->
    <view class="pdf-document-mini">
      <text v-if="error || opening">{{ error ? language.messages.previewFailed : language.messages.preparing }}</text>
      <AppButton :loading="opening" :disabled="opening" @tap="openMiniDocument">{{ title }}</AppButton>
    </view>
    <!-- #endif -->
  </view>
</template>
<script setup>
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import AppButton from '@/shared/ui/AppButton/AppButton.vue'
const props = defineProps({ src: { type: String, required: true }, title: { type: String, default: 'PDF' }, language: { type: Object, required: true } })
const emit = defineEmits(['source-expired'])
// #ifndef MP-WEIXIN
const readerUrl = computed(() => './subPackages/content/static/pdf-viewer/index.html?embedded=1&document=1&url=' + encodeURIComponent(props.src) + '&ui=' + encodeURIComponent(JSON.stringify(props.language)))
const nativeConfig = computed(() => ({ reader: readerUrl.value, title: props.title }))
// #endif
const opening = ref(false)
const error = ref(false)
let disposed = false
onBeforeUnmount(() => { disposed = true })
// 小程序没有内嵌DOM，文件由官方文档阅读组件展示，不进行页面路由跳转。
async function openMiniDocument() {
  // #ifdef MP-WEIXIN
  if (opening.value || disposed) return
  const url = props.src
  opening.value = true
  error.value = false
  let filePath = ''
  try {
    const file = await new Promise((resolve, reject) => uni.downloadFile({ url, success: resolve, fail: reject }))
    filePath = file.tempFilePath || ''
    if (disposed || props.src !== url) return
    if (file.statusCode !== 200 || !filePath) {
      error.value = true
      if ([401, 403, 410].includes(file.statusCode)) emit('source-expired')
      return
    }
    await new Promise((resolve, reject) => uni.openDocument({ filePath, fileType: 'pdf', showMenu: false, success: resolve, fail: reject }))
  } catch {
    if (!disposed && props.src === url) error.value = true
  } finally {
    opening.value = false
    if (filePath) uni.getFileSystemManager().unlink({ filePath, fail: () => {} })
  }
  // #endif
}
onMounted(() => { openMiniDocument() })
</script>
<!-- #ifdef APP-PLUS -->
<script module="pdfFrame" lang="renderjs">
export default {
  mounted() { if (this.pendingConfig) this.update(this.pendingConfig) },
  beforeUnmount() { this.frame?.remove(); this.frame = null },
  methods: {
    update(config) {
      this.pendingConfig = config
      if (!config?.reader || !this.$el) return
      // 以打包页面为基址读取本地HTML，不把静态路径交给UniApp路由。
      const source = new URL(config.reader, document.baseURI).href
      if (this.frame?.src === source) return
      this.frame?.remove()
      const frame = document.createElement('iframe')
      frame.src = source; frame.title = config.title
      frame.style.cssText = 'display:block;border:0;width:100%;height:100%;background:#f3f4f6'
      this.$el.appendChild(frame); this.frame = frame
    },
  },
}
</script>
<!-- #endif -->
<style scoped>
.pdf-document { width: 100%; height: 100%; min-height: 0; background: #f3f4f6; }
.pdf-document-frame, .pdf-document-native { display: block; width: 100%; height: 100%; border: 0; }
.pdf-document-mini { display: grid; gap: 16px; padding: 24px; font-size: var(--type-body-size, 14px); line-height: 1.6; }
</style>
