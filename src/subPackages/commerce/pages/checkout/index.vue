<template>
  <AppPageShell>
    <template #header>
      <AppHeader :title="t('commerce.titles.checkout')" :show-back="true" />
    </template>

    <template #content>
      <AppContent padding="12px var(--page-padding-x, 16px) 24px">
        <AppPageState
          :state="pageState"
          :title="stateTitle"
          :description="stateDescription"
          :action-text="stateActionText"
          icon-type="order"
          @retry="handleStateAction"
        >
          <view class="checkout-page">
            <view v-if="hasPriceChanged" class="price-notice">
              <AppIcon name="info" :size="18" color="#B76500" />
              <text>{{ t('commerce.checkout.priceChanged') }}</text>
            </view>

            <view v-if="previewError" class="preview-notice">
              <AppIcon name="alert" :size="18" color="#B42318" />
              <text>{{ previewError }}</text>
              <button class="notice-action button-center" @click="refreshPreview()">{{ t('commerce.checkout.reprice') }}</button>
            </view>

            <view class="checkout-grid">
              <view class="checkout-main">
                <view class="section-card fulfillment-card">
                  <view class="section-heading">
                    <view class="heading-copy">
                      <text class="section-title checkout-section-title">{{ t('commerce.checkout.receiver') }}</text>
                    </view>
                  </view>

                  <button class="address-entry" :class="{ empty: !hasAddress }" @click="goToAddress()">
                    <template v-if="hasAddress">
                      <view class="contact-block">
                        <view class="contact-line">
                          <text class="contact-name">{{ receiverName }}</text>
                          <text v-if="receiverPhone" class="contact-phone">{{ receiverPhone }}</text>
                          <text v-if="selectedAddress?.isDefault" class="section-badge">{{ t('commerce.checkout.default') }}</text>
                        </view>
                        <text class="contact-address">{{ receiverAddress }}</text>
                      </view>
                      <view class="address-action">
                        <text>{{ t('commerce.checkout.change') }}</text>
                        <AppIcon name="chevron-right" :size="18" color="#90939A" />
                      </view>
                    </template>
                    <template v-else>
                      <view class="empty-address-icon">
                        <AppIcon name="plus" :size="18" color="#D7192D" />
                      </view>
                      <view class="empty-address-copy">
                        <text class="empty-address-title">{{ t('commerce.checkout.addAddress') }}</text>
                        <text class="empty-address-desc">{{ t('commerce.checkout.addressHint') }}</text>
                      </view>
                      <AppIcon name="chevron-right" :size="18" color="#D7192D" />
                    </template>
                  </button>
                </view>

                <view class="section-card products-card">
                  <view class="section-heading product-heading">
                    <view class="heading-copy">
                      <text class="section-title checkout-section-title">{{ t('commerce.checkout.products') }}</text>
                    </view>
                  </view>

                  <view class="checkout-spu-list checkout-product-groups">
                    <view v-for="group in checkoutGroups" :key="group.key" class="checkout-spu-group">
                      <CheckoutSpuHeader :name="group.name" :image="group.image" :meta="t('commerce.checkout.groupCount', { count:group.skuCount, quantity:group.totalQuantity })" :amount="'¥' + formatMoney(group.totalAmount)" :subtotal-label="t('commerce.checkout.productSubtotal')" :collapsed="isCheckoutGroupCollapsed(group.key)" @toggle="toggleCheckoutGroup(group.key)" />

                      <view v-if="!isCheckoutGroupCollapsed(group.key)" class="product-list">
                        <view
                          v-for="item in group.items"
                          :key="item.lineKey || item.skuId"
                          class="product-row"
                          :class="{ 'has-stock-risk': item.stockInsufficient }"
                        >
                          <view class="product-info">
                            <view class="product-name-line">
                              <text class="product-name">{{ item.skuName || t('commerce.checkout.defaultVariant') }}</text>
                              <text v-if="item.isGift" class="gift-tag">{{ t('commerce.checkout.gift') }}</text>
                            </view>
                            <view class="product-meta">
                              <AmountText :text="'¥' + (formatMoney(item.salePrice)) + ' / ' + (item.unit)" />
                              <AmountText v-if="item.strategyDiscount + (item.promotionDiscount || 0) > 0" class="strategy-discount" :text="t('commerce.checkout.strategyAmount', { amount: formatMoney(item.strategyDiscount + (item.promotionDiscount || 0)) })" />
                            </view>
                            <text v-if="item.stockInsufficient" class="stock-risk">
                              {{ t('commerce.checkout.requiredStock', { stock: item.availableStock, quantity: item.quantity }) }}
                            </text>
                          </view>
                          <view class="product-amount">
                            <AmountText class="product-line-total" :text="'¥' + (formatMoney(item.totalAmount))" />
                            <text class="product-quantity">× {{ item.quantity }}</text>
                            <AmountText v-if="getPriceDisplay(item).showListPrice" class="list-price" :class="{ 'list-price--strike': getPriceDisplay(item).strikeListPrice }" :text="' ¥' + formatMoney(item.listPrice * item.quantity)" />
                          </view>
                        </view>
                      </view>
                    </view>
                    <text class="checkout-list-count">{{ t('commerce.checkout.listCount', { products: checkoutGroups.length, skus: displayItems.length, quantity: totalQuantity }) }}</text>
                  </view>

                  <view v-if="!previewing && !previewError && previewData?.warehouseGroups.length > 1" class="checkout-spu-list">
                    <text class="section-title checkout-section-title">{{ t('commerce.checkout.warehousePreview') }}</text>
                    <view v-for="group in previewData.warehouseGroups" :key="group.code" class="checkout-spu-group">
                      <text class="section-subtitle">{{ t('commerce.checkout.warehouseGroup', { code: group.code }) }}</text>
                      <view v-if="group.payableAmount != null" class="product-meta">
                        <text>{{ t('commerce.checkout.warehouseAmounts', {
                          goods: formatMoney(group.goodsAmount), discount: formatMoney(group.discountAmount),
                          freight: formatMoney(group.freightAmount), payable: formatMoney(group.payableAmount),
                        }) }}</text>
                      </view>
                      <view v-for="item in group.items" :key="item.sourceIndex" class="product-meta">
                        <text>{{ item.name }}</text>
                        <text v-if="item.isGift" class="gift-tag">{{ t('commerce.checkout.gift') }}</text>
                        <text>× {{ item.quantity }}</text>
                      </view>
                    </view>
                  </view>

                  <view v-if="!stockAvailable" class="stock-warning">
                    <AppIcon name="alert" :size="16" color="#B42318" />
                    <text>{{ stockWarningText }}</text>
                  </view>
                  <view v-if="requiresGiftOmissionConfirmation" class="gift-stock-warning">
                    <AppIcon name="gift" :size="16" color="#D7192D" />
                    <text>{{ t('commerce.checkout.giftWarning', { message: giftStockWarningText }) }}</text>
                  </view>
                </view>
              </view>

              <view class="checkout-side">
                <view class="section-card options-card">
                  <view class="compact-heading">
                    <text class="section-title checkout-section-title">{{ t('commerce.checkout.delivery') }}</text>
                    <text v-if="previewing" class="refreshing-text">{{ t('commerce.checkout.repricing') }}</text>
                  </view>
                  <view class="delivery-fixed">
                    <view class="choice-icon active-icon">
                      <AppIcon name="truck" :size="20" />
                    </view>
                    <view class="choice-copy">
                      <text class="choice-title">{{ t('commerce.checkout.logistics') }}</text>
                      <text class="choice-desc">{{ t('commerce.checkout.logisticsHint') }}</text>
                    </view>
                    <text class="fixed-label">{{ t('commerce.checkout.default') }}</text>
                  </view>
                  <view v-if="fundingAccounts.length > 1">
                    <text class="choice-title">{{ t('commerce.checkout.fundingAccount') }}</text>
                    <button v-for="account in fundingAccounts" :key="account.accountId"
                      class="carrier-selector" :disabled="submitting || previewing"
                      :aria-pressed="account.accountId === fundingId" @tap="chooseFunding(account)">
                      <text class="choice-title">{{ account.accountName }}</text>
                      <text class="fixed-label">{{ account.accountId === fundingId
                        ? t('commerce.checkout.fundingSelected') : t('commerce.checkout.select') }}</text>
                    </button>
                  </view>
                  <button v-if="expressCompanyOptions.length" class="carrier-selector" @tap="expressPickerVisible = true">
                    <view class="carrier-selector-copy">
                      <text class="choice-title">{{ t('commerce.checkout.carrier') }}</text>
                      <text class="choice-desc">{{ t('commerce.checkout.carrierHint') }}</text>
                    </view>
                    <view class="carrier-picker-value">
                      <text>{{ selectedExpressCompany?.name || t('commerce.checkout.select') }}</text>
                      <AppIcon name="chevron-right" :size="16" color="#90939A" />
                    </view>
                  </button>
                  <view v-if="carrierError" class="preview-notice carrier-notice">
                    <AppIcon name="alert" :size="18" color="#B42318" />
                    <text>{{ carrierError }}</text>
                  </view>
                </view>

                <view class="section-card detail-card">
                  <view class="remark-block">
                    <view class="remark-heading">
                      <text class="section-title checkout-section-title">{{ t('commerce.checkout.remark') }}</text>
                      <text class="remark-count">{{ customerRemark.length }}/200</text>
                    </view>
                    <textarea :placeholder-style="$inputPlaceholderStyle"
                      v-model="customerRemark"
                      class="remark-input"
                      maxlength="200"
                      :placeholder="t('commerce.checkout.remarkPlaceholder')"
                      placeholder-class="remark-placeholder"
                      :disabled="submitting"
                    />
                  </view>
                </view>

                <view class="section-card summary-card">
                  <view class="compact-heading">
                    <text class="section-title checkout-section-title">{{ t('commerce.checkout.summary') }}</text>
                    <text class="verified-text">{{ t('commerce.checkout.verify') }}</text>
                  </view>

                  <view class="amount-list">
                    <view class="amount-row">
                      <text>{{ t('commerce.checkout.goodsAmount') }}</text>
                      <AmountText :text="'¥' + (formatMoney(goodsAmount))" />
                    </view>
                    <view v-if="discountAmount > 0" class="amount-row discount">
                      <text>{{ t('commerce.checkout.discount') }}</text>
                      <AmountText :text="'-¥' + (formatMoney(discountAmount))" />
                    </view>
                    <view class="amount-row">
                      <text>{{ t('commerce.checkout.freight') }}</text>
                      <AmountText :text="(freightAmount > 0 ? ('¥' + formatMoney(freightAmount)) : t('commerce.checkout.freeShipping'))" />
                    </view>
                  </view>

                  <view class="payable-row">
                    <view>
                      <text class="payable-label">{{ t('commerce.checkout.payable') }}</text>
                      <text class="payable-quantity">{{ t('commerce.checkout.totalQuantity', { count: totalQuantity }) }}</text>
                    </view>
                    <view class="payable-price">
                      <AmountText class="payable-amount" :text="'¥' + (formatMoney(payableAmount))" />
                    </view>
                  </view>

                  <view class="agreement-row" @click="agreed = !agreed">
                    <view class="agreement-check" :class="{ checked: agreed }">
                      <AppIcon v-if="agreed" name="check" :size="14" color="#FFFFFF" />
                    </view>
                    <text>{{ t('commerce.checkout.agreement') }}</text>
                  </view>
                  <text v-if="submitDisabledReason" class="submit-hint">{{ submitDisabledReason }}</text>

                  <view class="secure-tip">
                    <AppIcon name="shield-check" :size="16" color="#168A52" />
                    <text>{{ t('commerce.checkout.progressHint') }}</text>
                  </view>
                </view>
              </view>
            </view>
          </view>
        </AppPageState>
      </AppContent>
    </template>

    <template #footer>
      <FixedActionBar v-if="pageState === PageStatus.CONTENT">
        <view class="checkout-footer">
          <view class="footer-summary">
            <text class="footer-count">{{ t('commerce.checkout.totalQuantity', { count: totalQuantity }) }}</text>
            <view class="footer-price">
              <text class="footer-label">{{ t('commerce.checkout.due') }}</text>
              <AmountText class="footer-amount" :text="'¥' + (formatMoney(payableAmount))" />
            </view>
          </view>
          <button
            class="submit-btn button-center"
            :class="{ 'is-disabled': !canSubmit }"
            :disabled="!canSubmit"
            @click="prepareSubmit"
          >
            {{ submitButtonText }}
          </button>
        </view>
      </FixedActionBar>
    </template>
  </AppPageShell>

  <ConfirmPopup
    v-model="confirmModalVisible"
    :title="t('commerce.checkout.confirmTitle')"
    :description="confirmDescription"
    :preview-text="confirmPreviewText"
    :confirm-text="t('commerce.checkout.confirm')"
    :confirm-disabled="submitting"
    :close-on-overlay="!submitting"
    @confirm="confirmSubmit"
  />
  <ExpressCompanyPicker
    v-model:visible="expressPickerVisible"
    v-model="expressCompanyCode"
    :options="expressCompanyOptions"
    @confirm="handleExpressCompanyConfirm"
  />
</template>

<script setup>
import CheckoutSpuHeader from '../../components/CheckoutSpuHeader.vue'
import { t } from '@/shared/i18n/index.js'
import '@/subPackages/commerce/i18n/register.js'
import AmountText from '@/shared/ui/AmountText/AmountText.vue'
import { getPriceDisplay } from '@/shared/utils/priceDisplay.js'
import { AppError, ErrorKind } from '@/shared/api/appError.js'
import { computed, ref, onBeforeUnmount, watch } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import { getDealerFinanceContext } from '@/shared/api/dealerFinance.js'
import { createCheckout, createOrder, generateClientRequestId, getExpressCompanies, previewOrder } from '../../api/checkoutApi.js'
import { getAddressList } from '../../../account/api/addressApi.js'
import { useCart } from '@/shared/composables/useCart.js'
import { PAYMENT_MODE, DELIVERY_TYPE } from '@/app/config/constant.js'
import { PageStatus } from '@/shared/model/pageState.js'
import { useUserStore } from '@/shared/session/userStore.js'
import AppPageShell from '@/shared/ui/AppPageShell/AppPageShell.vue'
import AppContent from '@/shared/ui/AppContent/AppContent.vue'
import AppPageState from '@/shared/ui/AppPageState/AppPageState.vue'
import AppHeader from '@/shared/ui/AppHeader/AppHeader.vue'
import FixedActionBar from '@/shared/ui/FixedActionBar/FixedActionBar.vue'
import ConfirmPopup from '@/shared/ui/ConfirmPopup/ConfirmPopup.vue'
import { openAppDialog } from '@/shared/composables/useAppDialog.js'
import ExpressCompanyPicker from '../../components/ExpressCompanyPicker/ExpressCompanyPicker.vue'
import AppIcon from '@/shared/ui/AppIcon/AppIcon.vue'
import { navigator } from '@/app/navigation/navigator.js'
import { routes } from '@/app/config/routes.js'
import { groupItemsBySpu } from '../../model/cartGrouping.js'
const userStore = useUserStore()
const { cartStore, loadCart, flush } = useCart()

const pageState = ref(PageStatus.LOADING)
const pageFailure = ref(null)
const errorMessage = computed(() => pageFailure.value?.message || '')
const checkoutItems = ref([])
const previewData = ref(null)
const previewing = ref(false)
const previewFailure = ref(null)
const previewError = computed(() => previewFailure.value?.message || '')
const deliveryType = ref(DELIVERY_TYPE.DELIVERY)
const selectedAddress = ref(null)
const expressCompanies = ref([])
const expressCompanyCode = ref('')
const expressPickerVisible = ref(false)
const carrierFailure = ref(null)
const carrierError = computed(() => carrierFailure.value?.message || '')
const customerRemark = ref('')
const agreed = ref(false)
const confirmModalVisible = ref(false)
const submitting = ref(false)
const omitUnavailableGifts = ref(false)
const clientRequestId = ref('')
const collapsedCheckoutGroupKeys = ref({})
let previewSequence = 0

const hasAddress = computed(() => Number(selectedAddress.value?.id) > 0)
const receiverName = computed(() => selectedAddress.value?.name || '')
const receiverPhone = computed(() => selectedAddress.value?.phone || '')
const receiverAddress = computed(() => selectedAddress.value?.fullAddress || '')
const addressId = computed(() => hasAddress.value ? Number(selectedAddress.value.id) : null)
const expressCompanyOptions = computed(() => expressCompanies.value)
const selectedExpressCompany = computed(() => expressCompanyOptions.value.find(item => item.code === expressCompanyCode.value) || null)


const localAmount = computed(() => checkoutItems.value.reduce(
  (sum, item) => sum + number(item.price) * number(item.quantity),
  0,
))

const displayItems = computed(() => {
  if (previewData.value?.items?.length) return previewData.value.items
  return checkoutItems.value.map(item => ({
    ...item,
    name: item.name || '商品',
    basePrice: number(item.basePrice ?? item.price),
    salePrice: number(item.price),
    listPrice: number(item.listPrice),
    priceSource: item.priceSource || 'BASE',
    strategyDiscount: number(item.strategyDiscount),
    totalAmount: number(item.price) * number(item.quantity),
    availableStock: number(item.stock, Number.MAX_SAFE_INTEGER),
    stockInsufficient: number(item.stock, Number.MAX_SAFE_INTEGER) < number(item.quantity),
  }))
})
const checkoutGroups = computed(() => groupItemsBySpu(displayItems.value))

const totalQuantity = computed(() => displayItems.value.reduce(
  (sum, item) => sum + number(item.quantity),
  0,
))
const goodsAmount = computed(() => number(previewData.value?.goodsAmount, localAmount.value))
const discountAmount = computed(() => number(previewData.value?.discountAmount))
const freightAmount = computed(() => number(previewData.value?.freightAmount))
const payableAmount = computed(() => number(
  previewData.value?.payableAmount,
  goodsAmount.value - discountAmount.value + freightAmount.value,
))
const stockAvailable = computed(() => previewData.value?.stockAvailable !== false)
const insufficientSkus = computed(() => previewData.value?.insufficientSkus || [])
const stockWarningText = computed(() => insufficientSkus.value.length
  ? t('commerce.checkout.insufficientSkus', { skus: insufficientSkus.value.join('、') })
  : t('commerce.checkout.stockFallback'),
)
const giftStockAvailable = computed(() => previewData.value?.giftStockAvailable !== false)
const insufficientGiftSkus = computed(() => previewData.value?.insufficientGiftSkus || [])
const requiresGiftOmissionConfirmation = computed(() => (
  previewData.value?.requiresGiftOmissionConfirmation === true || !giftStockAvailable.value
))
const giftStockWarningText = computed(() => insufficientGiftSkus.value.length
  ? t('commerce.checkout.insufficientGifts', { skus: insufficientGiftSkus.value.join('、') })
  : t('commerce.checkout.giftStockFallback'),
)
const hasPriceChanged = computed(() =>
  Boolean(previewData.value) && Math.abs(localAmount.value - goodsAmount.value) >= 0.01,
)

const submitDisabledReason = computed(() => {
  if (!userStore.canOrder) return t('commerce.checkout.accountBlocked')
  if (!hasAddress.value) return t('commerce.checkout.addressRequired')
  if (deliveryType.value === DELIVERY_TYPE.DELIVERY && !expressCompanyCode.value) return carrierError.value || t('commerce.checkout.carrierRequired')
  if (!stockAvailable.value) return t('commerce.checkout.stockBlocked')
  if (!agreed.value) return t('commerce.checkout.agreementRequired')
  if (previewError.value) return t('commerce.checkout.quoteRetry')
  return ''
})
const canSubmit = computed(() =>
  checkoutItems.value.length > 0
  && Boolean(previewData.value)
  && userStore.canOrder
  && hasAddress.value
  && (deliveryType.value !== DELIVERY_TYPE.DELIVERY || Boolean(expressCompanyCode.value))
  && stockAvailable.value
  && !previewError.value
  && agreed.value
  && !previewing.value
  && !submitting.value,
)
const submitButtonText = computed(() => {
  if (submitting.value) return t('commerce.checkout.submitting')
  if (previewing.value) return t('commerce.checkout.quoting')
  return t('commerce.checkout.submit')
})

const stateTitle = computed(() => {
  if (pageState.value === PageStatus.EMPTY) return t('commerce.checkout.empty')
  if (pageState.value === PageStatus.ERROR) return t('commerce.checkout.loadFailedTitle')
  return ''
})
const stateDescription = computed(() => {
  if (pageState.value === PageStatus.EMPTY) return t('commerce.checkout.emptyHint')
  return errorMessage.value || t('commerce.checkout.network')
})
const stateActionText = computed(() =>
  pageState.value === PageStatus.EMPTY ? t('commerce.checkout.backCart') : t('commerce.checkout.reload'),
)
const confirmDescription = computed(() => {
  const giftText = omitUnavailableGifts.value ? t('commerce.checkout.omitSuffix') : ''
  return t('commerce.checkout.confirmDescription', { count: totalQuantity.value, giftText })
})
const confirmPreviewText = computed(() => t('commerce.checkout.confirmAmount', { amount: formatMoney(payableAmount.value) }))

onLoad(() => {
  loadCheckoutData()
})

function number(value, fallback = 0) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}


function valueOf(source, camelKey, pascalKey, fallback = undefined) {
  return source?.[camelKey] ?? source?.[pascalKey] ?? fallback
}

function formatMoney(value) {
  return number(value).toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function toggleCheckoutGroup(groupKey) {
  const collapsed = isCheckoutGroupCollapsed(groupKey)
  collapsedCheckoutGroupKeys.value = {
    ...collapsedCheckoutGroupKeys.value,
    [groupKey]: !collapsed,
  }
}

function isCheckoutGroupCollapsed(groupKey) {
  // 商品清单默认折叠，只有用户主动点击后才展开。
  if (!Object.prototype.hasOwnProperty.call(collapsedCheckoutGroupKeys.value, groupKey)) return true
  return Boolean(collapsedCheckoutGroupKeys.value[groupKey])
}

function buildOrderItems() {
  return checkoutItems.value
    .map(item => ({
      SkuId: number(item.skuId),
      Quantity: Math.max(1, number(item.quantity, 1)),
    }))
    .filter(item => item.SkuId > 0)
}

/** 将仓内数量与报价原行关联，保留同一 SKU 的赠品与付费行。 */
function normalizeWarehouseGroups(raw, items) {
  const groups = valueOf(raw, 'warehouseGroups', 'WarehouseGroups')
  if (!Array.isArray(groups)) return []

  return groups.map(group => {
    const code = valueOf(group, 'warehouseCode', 'WarehouseCode')
    const lines = valueOf(group, 'items', 'Items')
    if (!code || !Array.isArray(lines)) return null

    const groupItems = lines.map(line => {
      const sourceIndex = number(valueOf(line, 'sourceLineIndex', 'SourceLineIndex'), -1)
      const source = items[sourceIndex]
      const quantity = number(valueOf(line, 'quantity', 'Quantity'))
      if (!source || quantity <= 0) return null

      const name = source.skuName ? `${source.name} · ${source.skuName}` : source.name
      return { sourceIndex, quantity, name, isGift: source.isGift }
    })
    if (!groupItems.length || !groupItems.every(Boolean)) return null
    return {
      code, items: groupItems,
      goodsAmount: number(valueOf(group, 'goodsAmount', 'GoodsAmount')),
      discountAmount: number(valueOf(group, 'discountAmount', 'DiscountAmount')),
      freightAmount: number(valueOf(group, 'freightAmount', 'FreightAmount')),
      payableAmount: valueOf(group, 'payableAmount', 'PayableAmount', null),
    }
  }).filter(Boolean)
}

function normalizePreview(raw = {}) {
  const sourceItems = valueOf(raw, 'items', 'Items', [])
  const cartItemMap = new Map(checkoutItems.value.map(item => [String(item.skuId), item]))
  const items = (Array.isArray(sourceItems) ? sourceItems : []).map(source => {
    const skuId = number(valueOf(source, 'skuId', 'SkuId'))
    const cartItem = cartItemMap.get(String(skuId)) || {}
    const basePrice = number(valueOf(source, 'basePrice', 'BasePrice'), number(cartItem.basePrice || cartItem.price))
    const salePrice = number(valueOf(source, 'salePrice', 'SalePrice'), number(cartItem.price))
    const listPrice = number(valueOf(source, 'listPrice', 'ListPrice'), salePrice)
    const priceSource = valueOf(source, 'priceSource', 'PriceSource', cartItem.priceSource || 'BASE')
    const quantity = Math.max(1, number(valueOf(source, 'quantity', 'Quantity'), cartItem.quantity || 1))
    const strategyDiscount = Math.round(getPriceDisplay({ listPrice, salePrice, priceSource }).strategyDiscount * quantity * 100) / 100
    const promotionDiscount = number(valueOf(source, 'promotionDiscountAmount', 'PromotionDiscountAmount'), 0)
    const availableStock = number(
      valueOf(source, 'availableStock', 'AvailableStock'),
      number(cartItem.stock, Number.MAX_SAFE_INTEGER),
    )
    const isGift = Boolean(valueOf(source, 'isGift', 'IsGift', cartItem.isGift || false))
    const isStockSufficient = valueOf(source, 'isStockSufficient', 'IsStockSufficient', availableStock >= quantity) !== false
    return {
      cartItemId: cartItem.cartItemId,
      productId: number(valueOf(source, 'productId', 'ProductId'), cartItem.productId),
      skuId,
      name: cartItem.name || valueOf(source, 'productName', 'ProductName') || valueOf(source, 'skuName', 'SkuName') || '商品',
      skuName: cartItem.skuName || valueOf(source, 'skuName', 'SkuName') || '',
      image: valueOf(source, 'imageUrl', 'ImageUrl') || cartItem.image,
      unit: cartItem.unit || '件',
      basePrice,
      salePrice,
      listPrice,
      priceSource,
      strategyDiscount,
      promotionDiscount,
      quantity,
      totalAmount: number(valueOf(source, 'totalAmount', 'TotalAmount'), Math.max(0, salePrice * quantity - promotionDiscount)),
      promotionSnapshot: valueOf(source, 'promotionSnapshot', 'PromotionSnapshot', null),
      availableStock,
      stockInsufficient: isGift ? !isStockSufficient : availableStock < quantity,
      isGift,
      promotionName: valueOf(source, 'promotionName', 'PromotionName', ''),
      lineKey: `${valueOf(source, 'isGift', 'IsGift', false) ? 'gift' : 'goods'}:${skuId}`,
    }
  })

  return {
    items,
    warehouseGroups: normalizeWarehouseGroups(raw, items),
    warehousePreviewEvaluated: valueOf(raw, 'warehousePreviewEvaluated', 'WarehousePreviewEvaluated', false) === true,
    warehouseQuoteFingerprint: valueOf(raw, 'warehouseQuoteFingerprint', 'WarehouseQuoteFingerprint', null),
    goodsAmount: number(valueOf(raw, 'goodsAmount', 'GoodsAmount')),
    discountAmount: number(valueOf(raw, 'discountAmount', 'DiscountAmount')),
    freightAmount: number(valueOf(raw, 'freightAmount', 'FreightAmount')),
    payableAmount: number(valueOf(raw, 'payableAmount', 'PayableAmount')),
    quoteFingerprint: valueOf(raw, 'quoteFingerprint', 'QuoteFingerprint', null),
    stockAvailable: valueOf(raw, 'stockAvailable', 'StockAvailable', true) !== false,
    insufficientSkus: valueOf(raw, 'insufficientSkus', 'InsufficientSkus', []) || [],
    giftStockAvailable: valueOf(raw, 'giftStockAvailable', 'GiftStockAvailable', true) !== false,
    insufficientGiftSkus: valueOf(raw, 'insufficientGiftSkus', 'InsufficientGiftSkus', []) || [],
    requiresGiftOmissionConfirmation: valueOf(raw, 'requiresGiftOmissionConfirmation', 'RequiresGiftOmissionConfirmation', false) === true,
  }
}

function normalizeExpressCompany(source = {}) {
  return {
    code: String(valueOf(source, 'code', 'Code', '') || ''),
    name: String(valueOf(source, 'name', 'Name', '') || valueOf(source, 'code', 'Code', '') || ''),
  }
}

/** 沿用原承运商规范化和默认选择，只保留可重新取词的读取错误。 */
async function loadExpressCompanies() {
  carrierFailure.value = null
  try {
    const raw = await getExpressCompanies()
    expressCompanies.value = (Array.isArray(raw) ? raw : []).map(normalizeExpressCompany).filter(item => item.code)
    if (!expressCompanies.value.length) {
      expressCompanyCode.value = ''
      carrierFailure.value = localError('commerce.checkout.carrierEmpty')
      return
    }
    if (!expressCompanies.value.some(item => item.code === expressCompanyCode.value)) {
      expressCompanyCode.value = expressCompanies.value[0].code
    }
  } catch (error) {
    expressCompanies.value = []
    expressCompanyCode.value = ''
    carrierFailure.value = error?.message ? error : localError('commerce.checkout.carrierFailed')
  }
}

async function handleExpressCompanyConfirm() {
  await refreshPreview()
}

/** 沿用原购物车、地址、承运商和预览流程，不因语言变化重载。 */
async function loadCheckoutData() {
  pageState.value = PageStatus.LOADING
  pageFailure.value = null
  previewFailure.value = null
  previewData.value = null
  clientRequestId.value = ''

  try {
    await flush()
    await loadCart({ silent: true })
    const selected = cartStore.selectedItems
    if (selected.length === 0) {
      checkoutItems.value = []
      pageState.value = PageStatus.EMPTY
      return
    }
    if (cartStore.summary.isOverLimit) {
      throw localError('commerce.checkout.overLimit')
    }

    checkoutItems.value = selected.map(item => ({ ...item }))
    // 两项只读查询各自维护地址与承运商，最终报价仍等待两项收尾。
    const supporting = await Promise.allSettled([loadDefaultAddress(), loadExpressCompanies()])
    if (supporting[0].status === 'rejected') throw supporting[0].reason
    if (supporting[1].status === 'rejected') throw supporting[1].reason
    if (deliveryType.value === DELIVERY_TYPE.DELIVERY && !expressCompanyCode.value) throw copyDisplayError(carrierFailure.value, 'commerce.checkout.loadFailed')
    const result = await refreshPreview({ silent: true })
    if (!result) throw copyDisplayError(previewFailure.value, 'commerce.checkout.quoteFailed')
    pageState.value = PageStatus.CONTENT
  } catch (error) {
    pageFailure.value = error?.message ? error : localError('commerce.checkout.loadFailed')
    pageState.value = PageStatus.ERROR
  }
}

/** 沿用原预览参数、序列保护和旧预览回退，只本地化错误。 */
async function refreshPreview({ silent = false, omitGifts = false } = {}) {
  // 地址或承运商可在上一轮报价期间改变。只允许最后一次选择更新预览和加载状态。
  const requestId = ++previewSequence
  if (checkoutItems.value.length === 0) {
    previewing.value = false
    previewData.value = null
    return null
  }
  const previousPreview = previewData.value
  previewing.value = true
  previewFailure.value = null

  try {
    const raw = await previewOrder({
      IncludeWarehousePreview: true,
      OmitUnavailableGifts: omitGifts,
      Items: buildOrderItems(),
      AddressId: addressId.value,
      DeliveryType: deliveryType.value,
      ExpressCompanyCode: expressCompanyCode.value || null,
    })
    if (requestId !== previewSequence) return null
    const normalized = normalizePreview(raw)
    if (normalized.items.length === 0) throw localError('commerce.checkout.quoteEmpty')
    previewData.value = normalized
    omitUnavailableGifts.value = omitGifts
    return normalized
  } catch (error) {
    if (requestId === previewSequence) {
      const scopeChanged = error?.errorCode === 'ORDER_PRODUCT_SCOPE_CHANGED'
      previewData.value = scopeChanged ? null : previousPreview
      previewFailure.value = error?.message ? error : localError('commerce.checkout.quoteFailedRetry')
      if (scopeChanged) {
        if (!silent) await showProductScopeConflict(error.message)
        return null
      }
      if (!silent) uni.showToast({ title: previewError.value, icon: 'none' })
    }
    return null
  } finally {
    if (requestId === previewSequence) previewing.value = false
  }
}

async function loadDefaultAddress() {
  const list = await getAddressList()
  const currentId = Number(selectedAddress.value?.id) || 0
  selectedAddress.value = list.find(item => item.id === currentId)
    || list.find(item => item.isDefault)
    || list[0]
    || null
}

function goToAddress() {
  navigator.navigateTo(routes.account.address({ selectMode: true }), {
    events: {
      addressSelected: async (address) => {
        selectedAddress.value = address || null
        await refreshPreview()
      },
    },
  })
}

async function prepareSubmit() {
  if (!canSubmit.value) return
  const result = await refreshPreview()
  if (!result || !result.stockAvailable) return
  if (result.requiresGiftOmissionConfirmation || result.giftStockAvailable === false) {
    const confirmed = await confirmGiftOmission(giftStockWarningText.value)
    if (!confirmed) return
    if (!await refreshPreview({ omitGifts: true })) return
  }
  openConfirmedCheckout()
}

/** 只有完整的仓组报价才能进入确认。 */
function openConfirmedCheckout() {
  if (!canSubmit.value) return
  const preview = previewData.value
  if (preview.warehousePreviewEvaluated && (!preview.warehouseQuoteFingerprint || !preview.warehouseGroups.length)) {
    uni.showToast({ title: t('commerce.checkout.quoteFailedRetry'), icon: 'none' })
    return
  }
  confirmModalVisible.value = true
}

const fundingAccounts = ref([])
const fundingId = ref(0)
let fundingVersion = 0
let fundCode = ''

/** 只显示本人已授权的账户，切换时不沿用此前校验结果。 */
function permittedAccounts(context) {
  if (!context.canViewBalance) return []
  const options = context.accounts?.length ? context.accounts : [context.currentAccount]
  return options.filter(item => item?.accountId && item.financeStatus === 1 && item.accountStatus === 1
    && item.canParticipateCombinationPay && item.fundAccountCode && item.accountCustomerId === context.dealerId)
}

async function refreshFunding() {
  const token = userStore.token
  const version = ++fundingVersion
  try {
    const context = await getDealerFinanceContext()
    if (version !== fundingVersion || token !== userStore.token) return
    fundingAccounts.value = permittedAccounts(context)
    if (!fundingId.value) fundingId.value = context.currentAccount?.accountId || 0
  } catch {
    if (version === fundingVersion) fundingAccounts.value = []
  }
}

/** 换户只重算价格和可用金额，保留配送信息和购物车。 */
async function chooseFunding(account) {
  if (previewing.value || submitting.value || account.accountId === fundingId.value) return
  fundingId.value = account.accountId
  clientRequestId.value = ''
  confirmModalVisible.value = false
  await Promise.all([refreshPreview(), refreshFunding()])
}

onBeforeUnmount(() => { fundingVersion++; previewSequence++ })
watch(() => userStore.token, () => {
  fundingVersion++
  fundingId.value = 0
  fundingAccounts.value = []
  fundCode = ''
  previewSequence++
  previewData.value = null
  confirmModalVisible.value = false
})
let returningFromRecharge = false
onShow(() => {
  refreshFunding()
  if (!returningFromRecharge) return
  returningFromRecharge = false
  refreshPreview()
})

/** 按最新报价和选定账户核对全单，专户不可借用默认户授信。 */
async function checkOrderFunding() {
  const due = Math.round(payableAmount.value * 100)
  const quote = previewData.value
  const token = userStore.token
  const version = ++fundingVersion
  fundCode = ''
  if (due === 0) return true
  const context = await getDealerFinanceContext()
  if (version !== fundingVersion || token !== userStore.token || quote !== previewData.value
    || due !== Math.round(payableAmount.value * 100)) {
    throw localError('commerce.checkout.quoteFailedRetry')
  }
  if (!context.canViewBalance) throw localError('commerce.checkout.fundingHidden')
  const id = fundingId.value || context.currentAccount?.accountId
  const account = permittedAccounts(context).find(item => item.accountId === id)
  const funds = Math.round(account?.availableBalance * 100)
  const credit = account?.isDefault ? Math.round(context.credit?.availableAmount * 100) : 0
  if (!account || (account.isDefault && id !== context.currentAccount?.accountId) ||
      ![funds, credit, due, funds + credit].every(n => Number.isSafeInteger(n) && n >= 0)) {
    throw localError('commerce.checkout.fundingUnavailable')
  }
  if (due <= funds + credit) {
    fundCode = account.fundAccountCode
    fundingId.value = id
    return true
  }
  if (!account.isDefault) throw localError('commerce.checkout.specialShort')
  const confirmed = await openAppDialog({
    title: t('commerce.checkout.fundingShort'),
    description: t('commerce.checkout.fundingGap', { amount: formatMoney((due - funds - credit) / 100) }),
    confirmText: t('commerce.checkout.rechargeNow'),
    cancelText: t('commerce.checkout.stayHere'),
  })
  if (confirmed && version === fundingVersion && token === userStore.token) {
    returningFromRecharge = true
    await navigator.navigateTo(routes.account.recharge())
  }
  return false
}

/** 提交结算快照，由服务端在订单事务内校验并清理共享购物车。 */
async function confirmSubmit() {
  if (submitting.value || !canSubmit.value) return
  confirmModalVisible.value = false
  submitting.value = true
  if (!clientRequestId.value) clientRequestId.value = generateClientRequestId()

  const orderedCartIds = checkoutItems.value
    .map(item => number(item.cartItemId))
    .filter(Boolean)
  let createdOrders = []

  const token = userStore.token
  try {
    if (!await checkOrderFunding() || token !== userStore.token) return
    const useCheckout = Boolean(previewData.value?.warehouseQuoteFingerprint)
    const payload = {
      ClientRequestId: clientRequestId.value,
      CartItemIds: orderedCartIds,
      Items: buildOrderItems(),
      AddressId: addressId.value,
      QuoteFingerprint: previewData.value?.quoteFingerprint || null,
      // 创建阶段不选择支付方式；收银台确认支付时才写入最终支付模式。
      PaymentMode: PAYMENT_MODE.CASH,
      ...(fundCode ? { FundAccountCode: fundCode } : {}),
      DeliveryType: deliveryType.value,
      ExpressCompanyCode: expressCompanyCode.value || null,
      CustomerRemark: customerRemark.value.trim() || null,
      OmitUnavailableGifts: omitUnavailableGifts.value,
    }
    if (useCheckout) {
      const response = await createCheckout({
        ...payload,
        WarehouseQuoteFingerprint: previewData.value.warehouseQuoteFingerprint,
      })
      if (token !== userStore.token) return
      const batchId = valueOf(response, 'checkoutBatchId', 'CheckoutBatchId')
      if (!batchId) throw localError('commerce.checkout.missingCreatedId')
      createdOrders = valueOf(response, 'orders', 'Orders', []) || []
      cartStore.optimisticRemove(orderedCartIds)
      await navigator.redirectTo(routes.order.checkoutPay(batchId, { fundingId: fundingId.value }))
      return
    }
    const response = await createOrder(payload)
    if (token !== userStore.token) return
    const orderId = valueOf(response, 'orderId', 'OrderId')
    if (!orderId) throw localError('commerce.checkout.missingCreatedId')

    const responseOrders = valueOf(response, 'orders', 'Orders', [])
    createdOrders = (Array.isArray(responseOrders) && responseOrders.length ? responseOrders : [response])
      .map(order => ({
        orderId: number(valueOf(order, 'orderId', 'OrderId')),
        payableAmount: number(valueOf(order, 'payableAmount', 'PayableAmount')),
      }))
      .filter(order => order.orderId > 0)

    // 服务端已原子消费本次购物车快照，本地仅同步显示结果。
    cartStore.optimisticRemove(orderedCartIds)

    navigator.redirectTo(routes.order.pay(orderId, { fundingId: fundingId.value }))
  } catch (error) {
    if (createdOrders.length) {
      uni.showToast({ title: t('commerce.checkout.createdUnpaid'), icon: 'none', duration: 2600 })
      setTimeout(() => navigator.redirectTo(routes.order.list({ status: 20 })), 900)
      return
    }
    if (error?.errorCode === 'ORDER_PRODUCT_SCOPE_CHANGED') {
      previewData.value = null
      previewFailure.value = error
      await showProductScopeConflict(error.message)
      return
    }
    if (error?.errorCode === 'ORDER_GIFT_STOCK_INSUFFICIENT' && !omitUnavailableGifts.value) {
      submitting.value = false
      const confirmed = await confirmGiftOmission(error?.message || t('commerce.checkout.giftInsufficient'))
      if (confirmed && await refreshPreview({ omitGifts: true })) openConfirmedCheckout()
      return
    }
    uni.showToast({ title: error?.message || t('commerce.checkout.submitFailed'), icon: 'none' })
  } finally {
    submitting.value = false
  }
}

/** 提交期间撤权时返回购物车重新读取可购状态。 */
async function showProductScopeConflict(message) {
  const confirmed = await openAppDialog({
    title: t('commerce.checkout.scopeChanged'),
    description: message,
    confirmText: t('commerce.checkout.returnToCart'),
    cancelText: t('commerce.checkout.stayHere'),
  })
  if (confirmed) await navigator.redirectTo(routes.commerce.cart())
}

/** 显示赠品放弃确认，只有用户确认才沿用原下单分支。 */
function confirmGiftOmission(message) {
  return openAppDialog({
      title: t('commerce.checkout.giftTitle'),
      description: t('commerce.checkout.omitQuestion', { message }),
      confirmText: t('commerce.checkout.omitGift'),
      cancelText: t('commerce.checkout.doNotOrder'),
      danger: true,
    })
}

function handleStateAction() {
  if (pageState.value === PageStatus.EMPTY) {
    navigator.back()
    return
  }
  loadCheckoutData()
}
/** 创建可重新取词的本地提示，不附加后端错误码。 */
function localError(messageKey) {
  return new AppError('', ErrorKind.UNKNOWN, { messageKey })
}

/** 保留原包装错误只含显示消息的语义，不复制后端 errorCode。 */
function copyDisplayError(source, fallbackKey) {
  return new AppError(source?.message || t(fallbackKey), ErrorKind.UNKNOWN, {
    messageKey: source?.messageKey || (!source?.message ? fallbackKey : undefined),
  })
}

</script>

<style lang="scss" scoped>
@import "./presentation.scss";
</style>
