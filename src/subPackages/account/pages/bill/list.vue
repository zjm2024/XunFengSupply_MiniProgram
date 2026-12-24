<template>
  <SettlementPanel ref="panel" />
</template>

<script setup>
import { ref } from 'vue'
import { onShow, onHide } from '@dcloudio/uni-app'
import SettlementPanel from '../../components/SettlementPanel.vue'

const panel = ref(null)
onShow(() => {
  panel.value?.resume()
  panel.value?.reload()
})
onHide(() => panel.value?.suspend())
</script>
