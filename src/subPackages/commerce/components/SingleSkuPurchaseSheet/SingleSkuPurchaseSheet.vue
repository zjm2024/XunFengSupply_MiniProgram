<template>
  <view v-if="visible" class="sku-sheet-mask" @tap="close">
    <view class="sku-sheet" @tap.stop>
      <view class="sheet-handle" />
      <view class="sheet-header">
        <text class="sheet-title">{{ t('commerce.purchase.title') }}</text>
        <button class="sheet-close button-center" :disabled="submitting" @tap="close">×</button>
      </view>

      <view class="product-summary">
        <AppProductImage
          class="summary-image"
          :src="selectedSku?.image"
          :stock="selectedImageStock"
        />
        <view class="summary-copy">
          <view class="summary-price">
            <AmountText class="price" :text="'¥' + (formatMoney(selectedSku?.price ?? product?.price))" />
            <AmountText v-if="selectedPriceDisplay.showListPrice" class="list-price" :class="{ 'list-price--strike': selectedPriceDisplay.strikeListPrice }" :text="'¥' + formatMoney(selectedPriceDisplay.listPrice)" />
          </view>
          <text class="summary-stock" :class="{ empty: !selectedSku?.canPurchase }">{{ stockText }}</text>
          <text class="summary-selected">{{ t('commerce.purchase.selected', { name: selectedSkuName }) }}</text>
        </view>
      </view>

      <scroll-view class="sheet-scroll" scroll-y>
        <view class="sheet-section">
          <text class="section-label">{{ t('commerce.purchase.color') }}</text>
          <view class="sku-options">
            <button
              v-for="group in colorGroups"
              :key="group.key"
              class="sku-option button-center"
              :class="{ active: selectedColorKey === group.key, disabled: !group.canPurchase }"
              :disabled="!group.canPurchase"
              @tap="selectColor(group)"
            >
              <AppProductImage class="color-option-image" :src="group.image" />
              <text class="color-option-name">{{ group.name }}</text>
            </button>
          </view>
        </view>

        <view class="sheet-section size-section">
          <view class="section-label-row">
            <text class="section-label">{{ t('commerce.purchase.size') }}</text>
            <text v-if="selectedColorName" class="selected-color">{{ t('commerce.purchase.colorSelected', { name: selectedColorName }) }}</text>
          </view>
          <view class="sku-options">
            <button
              v-for="sku in sizeOptions"
              :key="sku.skuId"
              class="sku-option size-option button-center"
              :class="{ active: isSelectedSku(sku), disabled: !sku.canPurchase }"
              :disabled="!sku.canPurchase"
              @tap="selectSize(sku)"
            >
              {{ sku.sizeName || sku.specName || sku.skuCode || t('commerce.purchase.defaultSize') }}
            </button>
          </view>
          <text v-if="!hasPurchasableSku" class="empty-hint">{{ t('commerce.purchase.noPurchasable') }}</text>
          <text v-else-if="!sizeOptions.length" class="empty-hint">{{ t('commerce.purchase.chooseColor') }}</text>
        </view>

        <view v-if="hasMore" class="sheet-section"><AppButton block variant="secondary" :loading="loadingMore" @tap="emit('more')">加载更多规格</AppButton></view>
        <view class="sheet-section quantity-section">
          <view>
            <text class="section-label">{{ t('commerce.purchase.quantity') }}</text>
            <text class="quantity-hint">{{ minimumText }}</text>
          </view>
          <QuantityStepper
            v-model="quantity"
            :min="minimumQuantity"
            :max="maximumQuantity"
            :disabled="!selectedSku?.canPurchase"
          />
        </view>
      </scroll-view>

      <view class="sheet-actions" :class="{ 'is-single': !showBatch }">
        <button v-if="showBatch" class="batch-button button-center" :disabled="!hasPurchasableSku || submitting" @tap="emit('batch')">{{ t('commerce.purchase.batch') }}</button>
        <button class="confirm-button button-center" :disabled="!canConfirm || submitting" @tap="confirm">
          {{ submitting ? t('commerce.purchase.adding') : t('commerce.purchase.add') }}
        </button>
      </view>
    </view>
  </view>
</template>

<script setup>
import AppButton from '@/shared/ui/AppButton/AppButton.vue'
import { t } from '@/shared/i18n/index.js'
import { abundantStockText } from '@/shared/utils/productAvailability.js'
import { getPriceDisplay } from '@/shared/utils/priceDisplay.js'
import '@/subPackages/commerce/i18n/register.js'
import AmountText from '@/shared/ui/AmountText/AmountText.vue'
import { computed, ref, watch } from 'vue'
import AppProductImage from '../../../../shared/ui/AppProductImage/AppProductImage.vue'
import QuantityStepper from '@/shared/ui/QuantityStepper/QuantityStepper.vue'

const props = defineProps({
  showBatch: { type: Boolean, default: true },
  stockStateOnly: { type: Boolean, default: false },
  hasMore: Boolean,
  loadingMore: Boolean,
  visible: { type: Boolean, default: false },
  product: { type: Object, default: null },
  initialSkuId: { type: [Number, String], default: null },
  submitting: { type: Boolean, default: false },
})

const emit = defineEmits(['update:visible', 'confirm', 'batch', 'more'])

const selectedSkuId = ref(null)
const selectedColorKey = ref('')
const quantity = ref(1)
const productSkus = computed(() => Array.isArray(props.product?.skus) ? props.product.skus : [])
const colorGroups = computed(() => {
  const groups = new Map()
  productSkus.value.forEach(sku => {
    const key = colorKey(sku)
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        name: sku.colorName || t('commerce.purchase.defaultColor'),
        items: [],
        image: '',
        canPurchase: false,
      })
    }
    const group = groups.get(key)
    group.items.push(sku)
    // 颜色按钮展示该颜色组第一张可用 SKU 图片。
    if (!group.image && sku.image) group.image = sku.image
    group.canPurchase ||= Boolean(sku.canPurchase)
  })
  return Array.from(groups.values())
})
const selectedColorGroup = computed(() => colorGroups.value.find(group => group.key === selectedColorKey.value) || null)
const selectedColorName = computed(() => selectedColorGroup.value?.name || '')
const sizeOptions = computed(() => selectedColorGroup.value?.items || [])
const hasPurchasableSku = computed(() => productSkus.value.some(sku => sku.canPurchase))
const selectedSku = computed(() => productSkus.value.find(sku => String(sku.skuId) === String(selectedSkuId.value)) || null)
const selectedPriceDisplay = computed(() => getPriceDisplay(selectedSku.value || {}))
const minimumQuantity = computed(() => Math.max(1, Number(selectedSku.value?.minOrderQty || props.product?.moq || 1)))
const maximumQuantity = computed(() => {
  if (!selectedSku.value?.stockKnown) return 9999
  return Math.max(minimumQuantity.value, Number(selectedSku.value.stock) || 0)
})
const canConfirm = computed(() => Boolean(
  selectedSku.value?.canPurchase
  && quantity.value >= minimumQuantity.value
  && quantity.value <= maximumQuantity.value,
))
const selectedSkuName = computed(() => {
  if (!selectedSku.value) return t('commerce.purchase.chooseVariant')
  const color = selectedSku.value.colorName || t('commerce.purchase.defaultColor')
  const size = selectedSku.value.sizeName || selectedSku.value.specName || selectedSku.value.skuCode || t('commerce.purchase.defaultSize')
  return `${color} / ${size}`
})
const selectedImageStock = computed(() => selectedSku.value?.stockKnown ? selectedSku.value.stock : undefined)
const minimumText = computed(() => t('commerce.purchase.minimum', { count: minimumQuantity.value, unit: props.product?.unit || '件' }))
const stockText = computed(() => {
  if (!selectedSku.value) return '请选择规格'
  if (!selectedSku.value.canPurchase) return selectedSku.value.invalidReason || '暂无库存'
  if (props.stockStateOnly) return selectedSku.value.stockState === 'LOW_STOCK' ? '库存紧张' : '有库存'
  if (!selectedSku.value.stockKnown) return '库存状态暂不可用，请稍后重试'
  return abundantStockText(props.product, selectedSku.value.stock) || `库存 ${selectedSku.value.stock} ${props.product?.unit || '件'}`
})

watch(() => props.visible, visible => {
  if (!visible) return
  const initial = productSkus.value.find(sku => String(sku.skuId) === String(props.initialSkuId) && sku.canPurchase)
    || productSkus.value.find(sku => sku.canPurchase)
    || productSkus.value[0]
  selectedSkuId.value = initial?.skuId ?? null
  selectedColorKey.value = initial ? colorKey(initial) : ''
  quantity.value = Math.max(1, Number(initial?.minOrderQty || props.product?.moq || 1))
}, { immediate: true })

watch(minimumQuantity, minimum => {
  quantity.value = Math.min(maximumQuantity.value, Math.max(minimum, Number(quantity.value) || minimum))
})

function isSelectedSku(sku) {
  return String(sku?.skuId) === String(selectedSkuId.value)
}

function colorKey(sku) {
  return String(sku?.colorId ?? sku?.colorName ?? 'default')
}

function selectColor(group) {
  if (!group?.canPurchase) return
  selectedColorKey.value = group.key
  const currentSize = selectedSku.value?.sizeValueId ?? selectedSku.value?.sizeName
  const next = group.items.find(sku => (
    sku.canPurchase
    && String(sku.sizeValueId ?? sku.sizeName) === String(currentSize)
  )) || group.items.find(sku => sku.canPurchase)
  selectSize(next)
}

function selectSize(sku) {
  if (!sku?.canPurchase) return
  selectedSkuId.value = sku.skuId
  selectedColorKey.value = colorKey(sku)
  quantity.value = Math.max(1, Number(sku.minOrderQty || props.product?.moq || 1))
}

function close() {
  if (!props.submitting) emit('update:visible', false)
}

function confirm() {
  if (!canConfirm.value) return
  emit('confirm', { sku: selectedSku.value, quantity: quantity.value })
}

function formatMoney(value) {
  return Number(value || 0).toFixed(2)
}
</script>

<style lang="scss" scoped>
@use '@/shared/styles/disabledButton.scss' as *;
.sku-sheet-mask {
  pointer-events: auto;
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: rgba(17, 18, 22, 0.42);
  animation: xf-sku-mask-in 180ms ease-out both;
}

.sku-sheet {
  display: flex;
  flex-direction: column;
  min-height: 0;
  width: 100%;
  max-height: min(78vh, 680px);
  padding: 8px 16px calc(14px + env(safe-area-inset-bottom));
  box-sizing: border-box;
  overflow: hidden;
  border-radius: 22px 22px 0 0;
  background: var(--sheet-surface, #FFFFFF);
  box-shadow: 0 -14px 36px rgba(55,65,80,.12);
  transform-origin: center bottom;
  animation: xf-sku-sheet-in 260ms cubic-bezier(.2, .8, .2, 1) both;
}

@keyframes xf-sku-mask-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes xf-sku-sheet-in { from { transform: translateY(100%); } to { transform: translateY(0); } }

.sheet-header, .product-summary, .sheet-actions { flex-shrink: 0; }

.sheet-handle {
  width: 36px;
  height: 4px;
  margin: 0 auto 4px;
  border-radius: 999px;
  background: #D9DBDF;
}

.sheet-header {
  display: flex;
  min-height: 48px;
  align-items: center;
  justify-content: space-between;
}

.sheet-title {
  color: var(--color-text-primary, #1B1C20);
  font-size: var(--type-section-title-size, 18px);
  font-weight: var(--font-weight-bold, 700);
}

.sheet-close {
  width: 36px;
  height: 36px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 50%;
  color: var(--color-text-secondary, #5F646C);
  background: var(--surface-subtle, #F4F5F7);
  font-size: var(--type-heading-size, 24px);
  font-weight: var(--font-weight-regular, 400);
}

.product-summary {
  display: flex;
  gap: 14px;
  margin: 6px 0 14px;
  padding: 12px;
  border-radius: var(--radius-feature, 18px);
  background: #F7F8FA;
}

.summary-image {
  width: 88px;
  height: 88px;
  flex: 0 0 88px;
  border-radius: var(--radius-card, 14px);
  background: #FFFFFF;
}

.summary-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  justify-content: center;
}

.summary-price {
  color: var(--color-brand, #D7192D);
  font-size: var(--type-heading-size, 24px);
  font-weight: var(--font-weight-bold, 700);
  font-variant-numeric: tabular-nums;
}

.price-symbol { font-size: var(--type-body-size, 14px); }
.summary-price { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 8px; min-width: 0; }
.list-price { max-width: 100%; color: var(--color-text-secondary); font-size: var(--type-body-small-size, 13px); }
.list-price--strike :deep(.amount-text__value) { text-decoration: line-through; }
.summary-stock { margin-top: 4px; color: var(--success-color, #168A52); font-size: var(--type-caption-size, 12px); }
.summary-stock.empty { color: var(--danger-color, #B42318); }
.summary-selected { margin-top: 5px; overflow: hidden; color: var(--color-text-secondary, #5F646C); font-size: var(--type-body-small-size, 13px); text-overflow: ellipsis; white-space: nowrap; }

.sheet-scroll {
  flex: 1;
  min-height: 0;
  overscroll-behavior: contain;
  max-height: calc(min(78vh, 680px) - 250px);
}

.sheet-section {
  padding: 14px 0;
}

.size-section {
  border-top: 1px solid var(--color-divider, #EFF0F2);
}

.section-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.selected-color {
  color: var(--color-text-tertiary, #8B9098);
  font-size: var(--type-caption-size, 12px);
}

.section-label {
  display: block;
  color: var(--color-text-primary, #1B1C20);
  font-size: var(--type-label-size, 15px);
  font-weight: var(--font-weight-semibold, 600);
}

.sku-options {
  display: flex;
  flex-wrap: wrap;
  gap: 0;
  margin: 12px 0 -10px -10px;
}

.sku-option {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0;
  min-height: 40px;
  margin: 0 0 10px 10px;
  padding: 8px 14px;
  border: 1px solid transparent;
  border-radius: var(--radius-control, 10px);
  color: var(--color-text-primary, #1B1C20);
  background: var(--surface-subtle, #F4F5F7);
  font-size: var(--type-body-small-size, 13px);
  line-height: 20px;
}

.color-option-image {
  width: 28px;
  height: 28px;
  flex: 0 0 28px;
  border-radius: var(--radius-xs, 6px);
  background: var(--surface-muted, #ECEEF2);
}

.color-option-name {
  margin-left: 7px;
  line-height: 20px;
}

.sku-option.active {
  border-color: var(--color-brand, #D7192D);
  color: var(--color-brand, #D7192D);
  background: #FFFFFF;
  box-shadow: inset 0 0 0 1px var(--color-brand, #D7192D);
}

.sku-option[disabled] { @include app-disabled-button; }
.empty-hint { display: block; margin-top: 12px; color: var(--danger-color, #B42318); font-size: var(--type-caption-size, 12px); }

.quantity-section {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.quantity-hint { display: block; margin-top: 4px; color: var(--color-text-tertiary, #8B9098); font-size: var(--type-caption-size, 12px); }

.sheet-actions {
  display: grid;
  grid-template-columns: minmax(110px, 0.42fr) minmax(160px, 1fr);
  gap: 10px;
  padding-top: 12px;
}

.sheet-actions.is-single { grid-template-columns: minmax(0, 1fr); }

.batch-button,
.confirm-button {
  height: 48px;
  margin: 0;
  border: 0;
  border-radius: var(--radius-card, 14px);
  font-size: var(--type-button-size, 14px);
  font-weight: var(--font-weight-semibold, 600);
}

.batch-button { border: 1px solid rgba(215, 25, 45, 0.42); color: var(--color-brand, #D7192D); background: #FFFFFF; }
.confirm-button { color: #FFFFFF; background: var(--color-brand, #D7192D); }
.sheet-close[disabled], .batch-button[disabled], .confirm-button[disabled] { @include app-disabled-button; }

@media screen and (min-width: 768px) {
  .sku-sheet {
    max-width: 560px;
    margin-bottom: 28px;
    border-radius: var(--radius-feature, 18px);
    transform-origin: center;
    animation-name: xf-sku-dialog-in;
  }
}

@keyframes xf-sku-dialog-in { from { opacity: 0; transform: translateY(10px) scale(.94); } to { opacity: 1; transform: translateY(0) scale(1); } }

@media (prefers-reduced-motion: reduce) {
  .sku-sheet-mask,
  .sku-sheet { animation-duration: 1ms; }
}

/* 金额按实际可用宽度缩字，父布局允许收缩。 */
.summary-price { min-width: 0; }
.summary-price .amount-text { font-size: inherit; }
</style>
