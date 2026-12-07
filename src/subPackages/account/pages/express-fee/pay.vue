<template>
  <AppPageShell>
    <template #header><AppHeader :title="t('expressFee.pay')" :show-back="true" /></template>
    <template #content><AppContent><OnlineFeePayment v-if="feeId > 0" :fee-id="feeId" /><AppPageState v-else state="error" :description="t('expressFee.loadFailed')" /></AppContent></template>
  </AppPageShell>
</template>
<script setup>
import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import AppPageShell from '@/shared/ui/AppPageShell/AppPageShell.vue'
import AppHeader from '@/shared/ui/AppHeader/AppHeader.vue'
import AppPageState from '@/shared/ui/AppPageState/AppPageState.vue'
import AppContent from '@/shared/ui/AppContent/AppContent.vue'
import OnlineFeePayment from '../../components/OnlineFeePayment.vue'
import { t } from '@/shared/i18n/index.js'
import '@/shared/i18n/expressFee.js'
const feeId = ref(0)
onLoad(options => { const value = Number(options.feeId); if (Number.isSafeInteger(value) && value > 0) feeId.value = value })
</script>
