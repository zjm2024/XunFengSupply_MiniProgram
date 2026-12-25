<template>
  <view v-if="visible" class="filter-dialog-layer">
    <view class="filter-dialog-mask" @click="$emit('close')"></view>

    <view class="filter-dialog-panel">
      <view class="filter-dialog-header">
        <view>
          <text class="filter-dialog-title">{{ title ?? t('commerce.filters.title') }}</text>
          <text class="filter-dialog-subtitle">{{ hint ?? t('commerce.filters.hint') }}</text>
        </view>
        <view class="close-button" hover-class="button--pressed" @click="$emit('close')">
          <AppIcon name="close" :size="18" />
        </view>
      </view>

      <scroll-view
        class="filter-dialog-scroll"
        scroll-y
        enhanced
        :show-scrollbar="false"
      >
        <view class="filter-section category-section">
          <view class="section-heading">
            <text class="section-title">{{ t('commerce.filters.category') }}</text>
            <text class="section-hint">{{ t('commerce.filters.anyLevel') }}</text>
          </view>

          <scroll-view class="category-breadcrumb-scroll" scroll-x :show-scrollbar="false">
            <view class="category-breadcrumb">
              <view class="breadcrumb-item" :class="{ 'is-current': draftCategoryPath.length === 0 }" @click="goToRoot">
                <text>{{ t('commerce.filters.allCategories') }}</text>
              </view>
              <template v-for="(category, index) in draftCategoryPath" :key="String(category.id)">
                <AppIcon class="breadcrumb-arrow" name="chevron-right" :size="14" />
                <view
                  class="breadcrumb-item"
                  :class="{ 'is-current': index === draftCategoryPath.length - 1 }"
                  @click="goToCategory(index)"
                >
                  <text>{{ category.name }}</text>
                </view>
              </template>
            </view>
          </scroll-view>

          <view v-if="draftCategoryPath.length" class="selected-category-card">
            <view class="selected-category-icon">
              <AppIcon name="category" :size="18" />
            </view>
            <view class="selected-category-copy">
              <text class="selected-category-label">{{ t('commerce.filters.current') }}</text>
              <text class="selected-category-name">{{ selectedCategoryLabel }}</text>
            </view>
            <AppIcon class="selected-check" name="check" :size="18" />
          </view>

          <view class="category-level-heading">
            <text>{{ currentLevelTitle }}</text>
            <text v-if="currentCategoryOptions.length">{{ t('commerce.filters.count', { count: currentCategoryOptions.length }) }}</text>
          </view>

          <view v-if="currentCategoryOptions.length" class="category-options">
            <view
              v-for="category in currentCategoryOptions"
              :key="String(category.id)"
              class="category-option"
              :class="{ 'is-selected': isCategorySelected(category) }"
              hover-class="option--pressed"
              @click="selectCategory(category)"
            >
              <view class="category-option-copy">
                <text class="category-option-name">{{ category.name }}</text>
                <text v-if="category.children?.length" class="category-option-meta">
                  {{ t('commerce.filters.childCount', { count: category.children.length }) }}
                </text>
                <text v-else class="category-option-meta">{{ t('commerce.filters.leaf') }}</text>
              </view>
              <AppIcon
                :name="category.children?.length ? 'chevron-right' : (isCategorySelected(category) ? 'check' : 'category')"
                :size="18"
              />
            </view>
          </view>

          <view v-else class="category-empty">
            <text>{{ t('commerce.filters.noChildren') }}</text>
          </view>
        </view>

        <view v-if="showStock" class="filter-section">
          <view class="section-heading">
            <text class="section-title">{{ t('commerce.filters.stock') }}</text>
            <text class="section-hint">{{ t('commerce.filters.stockHint') }}</text>
          </view>
          <view class="choice-grid choice-grid--stock">
            <view
              v-for="option in stockOptions"
              :key="option.value"
              class="choice-card"
              :class="{ 'is-selected': draftStockFilter === option.value }"
              hover-class="option--pressed"
              @click="draftStockFilter = option.value"
            >
              <text class="choice-title">{{ option.label }}</text>
              <text class="choice-description">{{ option.description }}</text>
            </view>
          </view>
        </view>

        <slot name="extra" />
        <view v-if="showSort" class="filter-section">
          <view class="section-heading">
            <text class="section-title">{{ t('commerce.filters.sort') }}</text>
            <text class="section-hint">{{ t('commerce.filters.sortHint') }}</text>
          </view>
          <view class="choice-grid">
            <view
              v-for="option in sortOptions"
              :key="option.value"
              class="choice-card"
              :class="{ 'is-selected': draftSortKey === option.value }"
              hover-class="option--pressed"
              @click="draftSortKey = option.value"
            >
              <view class="choice-title-row">
                <text class="choice-title">{{ option.label }}</text>
                <AppIcon v-if="draftSortKey === option.value" name="check" :size="16" />
              </view>
              <text class="choice-description">{{ option.description }}</text>
            </view>
          </view>
        </view>

        <view class="filter-dialog-scroll-spacer"></view>
      </scroll-view>

      <view class="filter-dialog-footer">
        <view class="reset-button" hover-class="button--pressed" @click="resetDraft">
          <text>{{ t('commerce.filters.reset') }}</text>
        </view>
        <view class="apply-button" hover-class="button--pressed" @click="applyFilters">
          <text>{{ t('commerce.filters.apply') }}</text>
          <AppIcon name="check" :size="18" />
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { t } from '@/shared/i18n/index.js'
import '@/subPackages/commerce/i18n/register.js'
import { computed, ref, watch } from 'vue'
import AppIcon from '../../../../shared/ui/AppIcon/AppIcon.vue'

const props = defineProps({
  visible: { type: Boolean, default: false },
  categoryTree: { type: Array, default: () => [] },
  categoryPath: { type: Array, default: () => [] },
  stockFilter: { type: String, default: '' },
  sortKey: { type: String, default: 'default' },
  title: {type:String,default:null},
  hint: {type:String,default:null},
  showStock: { type:Boolean, default:true },
  showSort: { type:Boolean, default:true },
})

const emit = defineEmits(['close', 'apply', 'reset'])

const stockOptions = computed(() => [
  { value: '', label: t('commerce.filters.allStock'), description: t('commerce.filters.allStockHint') },
  { value: 'inStock', label: t('commerce.filters.inStock'), description: t('commerce.filters.inStockHint') },
  { value: 'lowStock', label: t('commerce.filters.lowStock'), description: t('commerce.filters.lowStockHint') },
  { value: 'outOfStock', label: t('commerce.filters.outOfStock'), description: t('commerce.filters.outOfStockHint') },
])

const sortOptions = computed(() => [
  { value: 'default', label: t('commerce.filters.default'), description: t('commerce.filters.defaultHint') },
  { value: 'latest', label: t('commerce.filters.latest'), description: t('commerce.filters.latestHint') },
  { value: 'priceAsc', label: t('commerce.filters.priceAsc'), description: t('commerce.filters.priceAscHint') },
  { value: 'priceDesc', label: t('commerce.filters.priceDesc'), description: t('commerce.filters.priceDescHint') },
  { value: 'stockDesc', label: t('commerce.filters.stockDesc'), description: t('commerce.filters.stockDescHint') },
  { value: 'stockAsc', label: t('commerce.filters.stockAsc'), description: t('commerce.filters.stockAscHint') },
])

const draftCategoryPath = ref([])
const categoryLevel = ref(0)
const draftStockFilter = ref('')
const draftSortKey = ref('default')

const selectedCategoryLabel = computed(() => draftCategoryPath.value.map(item => item.name).join(' / '))
const currentParent = computed(() => categoryLevel.value > 0 ? draftCategoryPath.value[categoryLevel.value - 1] : null)
const currentLevelTitle = computed(() => currentParent.value ? t('commerce.filters.childrenOf', { name: currentParent.value.name }) : t('commerce.filters.root'))
const currentCategoryOptions = computed(() => {
  if (categoryLevel.value === 0) return props.categoryTree
  return Array.isArray(currentParent.value?.children) ? currentParent.value.children : []
})

function isSameId(first, second) {
  return String(first ?? '') === String(second ?? '')
}

function isCategorySelected(category) {
  return isSameId(draftCategoryPath.value[categoryLevel.value]?.id, category.id)
}

function goToRoot() {
  draftCategoryPath.value = []
  categoryLevel.value = 0
}

function goToCategory(index) {
  const category = draftCategoryPath.value[index]
  draftCategoryPath.value = draftCategoryPath.value.slice(0, index + 1)
  categoryLevel.value = category?.children?.length ? index + 1 : Math.max(0, index)
}

function selectCategory(category) {
  draftCategoryPath.value = [
    ...draftCategoryPath.value.slice(0, categoryLevel.value),
    category,
  ]

  if (category.children?.length) {
    categoryLevel.value += 1
  }
}

/** 重置草稿并通知扩展筛选同步复位，不立即提交查询。 */
function resetDraft() {
  emit('reset')
  draftCategoryPath.value = []
  categoryLevel.value = 0
  draftStockFilter.value = ''
  draftSortKey.value = 'default'
}

function applyFilters() {
  emit('apply', {
    categoryPath: [...draftCategoryPath.value],
    stockFilter: draftStockFilter.value,
    sortKey: draftSortKey.value,
  })
}

watch(() => props.visible, (visible) => {
  if (!visible) return
  draftCategoryPath.value = [...props.categoryPath]
  draftStockFilter.value = props.stockFilter
  draftSortKey.value = props.sortKey
  const selected = draftCategoryPath.value[draftCategoryPath.value.length - 1]
  categoryLevel.value = selected?.children?.length
    ? draftCategoryPath.value.length
    : Math.max(0, draftCategoryPath.value.length - 1)
})
</script>

<style lang="scss" scoped>
.filter-dialog-layer {
  position: fixed;
  inset: 0;
  z-index: 1000;
  animation: xf-filter-dialog-layer-in 180ms ease-out both;
}

.filter-dialog-mask {
  position: absolute;
  inset: 0;
  background: rgba(17, 18, 22, .38);
  animation: xf-filter-dialog-mask-in 180ms ease-out both;
}

.filter-dialog-panel {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  display: flex;
  width: calc(100% - 32px);
  max-width: 560px;
  height: 88vh;
  max-height: 760px;
  margin: auto;
  box-sizing: border-box;
  overflow: hidden;
  flex-direction: column;
  border-radius: 20px;
  background: var(--sheet-surface, #FFFFFF);
  box-shadow: 0 18px 50px rgba(17, 18, 22, .16);
}

.filter-dialog-header,
.filter-dialog-footer,
.section-heading,
.category-breadcrumb,
.selected-category-card,
.category-level-heading,
.category-option,
.choice-title-row {
  display: flex;
  align-items: center;
}

.filter-dialog-header {
  justify-content: space-between;
  padding: 19px 18px 16px;
  background: var(--sheet-surface, #FFFFFF);
}

.filter-dialog-title,
.filter-dialog-subtitle {
  display: block;
}

.filter-dialog-title {
  color: #17191d;
  font-size: var(--type-page-title-size, 20px);
  font-weight: var(--font-weight-bold, 700);
}

.filter-dialog-subtitle {
  margin-top: 4px;
  color: #92969f;
  font-size: var(--type-caption-size, 12px);
}

.close-button {
  display: grid;
  width: 36px;
  height: 36px;
  place-items: center;
  border: 1px solid #ececef;
  border-radius: var(--radius-card, 14px);
  color: #656a73;
  background: #fff;
}

.filter-dialog-scroll {
  flex: 1 1 0%;
  width: 100%;
  height: 0;
  min-height: 0;
  overflow: hidden;
  touch-action: pan-y;
  -webkit-overflow-scrolling: touch;
  background: var(--sheet-surface, #FFFFFF);
}

.filter-section {
  margin: 12px;
  padding: var(--module-padding, 16px);
  border-radius: var(--radius-feature, 18px);
  background: var(--glass-card-background, rgba(255,255,255,.74));
  box-shadow: none;
}

.section-heading {
  justify-content: space-between;
  gap: 12px;
}

.section-title {
  color: #1b1d21;
  font-size: var(--type-card-title-size, 16px);
  font-weight: var(--font-weight-bold, 700);
}

.section-hint {
  color: #a1a5ad;
  font-size: var(--type-caption-size, 12px);
}

.category-breadcrumb-scroll {
  width: 100%;
  margin-top: 13px;
  white-space: nowrap;
}

.category-breadcrumb {
  width: max-content;
  min-height: 30px;
  gap: 5px;
}

.breadcrumb-item {
  padding: 6px 9px;
  border-radius: var(--radius-small, 8px);
  color: #737780;
  font-size: var(--type-caption-size, 12px);
  background: #f5f5f7;
}

.breadcrumb-item.is-current {
  color: #d7192d;
  font-weight: var(--font-weight-semibold, 600);
  background: rgba(215, 25, 45, .08);
}

.breadcrumb-arrow {
  color: #b5b8be;
}

.selected-category-card {
  gap: 10px;
  margin-top: 12px;
  padding: 11px 12px;
  border-radius: var(--radius-card, 14px);
  background: rgba(215, 25, 45, .055);
}

.selected-category-icon {
  display: grid;
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  place-items: center;
  border-radius: var(--radius-control, 10px);
  color: #d7192d;
  background: #fff;
}

.selected-category-copy {
  min-width: 0;
  flex: 1;
}

.selected-category-label,
.selected-category-name {
  display: block;
}

.selected-category-label {
  color: #a16c73;
  font-size: var(--type-caption-size, 12px);
}

.selected-category-name {
  margin-top: 2px;
  overflow: hidden;
  color: #9f1524;
  font-size: var(--type-caption-size, 12px);
  font-weight: var(--font-weight-semibold, 600);
  white-space: nowrap;
  text-overflow: ellipsis;
}

.selected-check {
  color: #d7192d;
}

.category-level-heading {
  justify-content: space-between;
  margin: 15px 1px 8px;
  color: #8d919a;
  font-size: var(--type-caption-size, 12px);
}

.category-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.category-option {
  min-width: 0;
  min-height: 54px;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 10px;
  box-sizing: border-box;
  border-radius: var(--radius-card, 14px);
  color: #9a9ea6;
  background: rgba(255,255,255,.58);
}

.category-option.is-selected {
  border-color: rgba(215, 25, 45, .22);
  color: #d7192d;
  background: rgba(215, 25, 45, .06);
}

.category-option-copy {
  min-width: 0;
}

.category-option-name,
.category-option-meta {
  display: block;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.category-option-name {
  color: #34373d;
  font-size: var(--type-caption-size, 12px);
  font-weight: var(--font-weight-semibold, 600);
}

.category-option.is-selected .category-option-name {
  color: #bb1728;
}

.category-option-meta {
  margin-top: 4px;
  color: #a2a6ae;
  font-size: var(--type-caption-size, 12px);
}

.category-empty {
  padding: 20px 12px 8px;
  color: #a0a4ac;
  font-size: var(--type-caption-size, 12px);
  line-height: 18px;
  text-align: center;
}

.choice-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 12px;
}

.choice-card {
  min-width: 0;
  padding: 11px;
  border-radius: var(--radius-card, 14px);
  background: rgba(255,255,255,.58);
}

.choice-card.is-selected {
  border-color: rgba(215, 25, 45, .22);
  color: #d7192d;
  background: rgba(215, 25, 45, .06);
}

.choice-title-row {
  justify-content: space-between;
  gap: 6px;
}

.choice-title,
.choice-description {
  display: block;
}

.choice-title {
  color: #34373d;
  font-size: var(--type-card-title-size, 16px);
  font-weight: var(--font-weight-semibold, 600);
}

.choice-card.is-selected .choice-title {
  color: #bb1728;
}

.choice-description {
  margin-top: 4px;
  color: #9da1aa;
  font-size: var(--type-caption-size, 12px);
  line-height: 18px;
}

.filter-dialog-scroll-spacer {
  height: calc(8px + env(safe-area-inset-bottom));
}

.filter-dialog-footer {
  gap: 10px;
  padding: 12px 14px calc(12px + env(safe-area-inset-bottom));
  background: var(--sheet-surface, #FFFFFF);
}

.reset-button,
.apply-button {
  display: flex;
  height: 46px;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-card, 14px);
  font-size: var(--type-body-size, 14px);
  font-weight: var(--font-weight-semibold, 600);
}

.reset-button {
  width: 108px;
  border: 1px solid #e3e4e8;
  color: #555a63;
  background: #fff;
}

.apply-button {
  flex: 1;
  gap: 7px;
  color: #fff;
  background: #d7192d;
}

.button--pressed,
.option--pressed {
  opacity: .78;
}

@keyframes xf-filter-dialog-layer-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes xf-filter-dialog-mask-in { from { opacity: 0; } to { opacity: 1; } }

@media screen and (max-width: 599px) {
  .filter-dialog-panel {
    top: auto;
    width: 100%;
    max-width: none;
    height: 88dvh;
    border-radius: 20px 20px 0 0;
    animation: xf-filter-sheet-in 260ms cubic-bezier(.2, .8, .2, 1) both;
  }
}

@keyframes xf-filter-sheet-in {
  from { transform: translateY(100%); }
  to { transform: translateY(0); }
}

@media screen and (min-width: 800px) {
  .filter-dialog-header {
    padding: max(24px, env(safe-area-inset-top)) 22px 18px;
  }

  .filter-section {
    margin: 14px;
    padding: var(--module-padding, 16px);
  }

  .filter-dialog-footer {
    padding: 14px 18px max(18px, env(safe-area-inset-bottom));
  }
}

@media (prefers-reduced-motion: reduce) {
  .filter-dialog-layer,
  .filter-dialog-mask,
  .filter-dialog-panel { animation-duration: 1ms; }
}

/* 卡片表面统一：外轮廓无描边，状态继续由图标、文字和内容表达。 */
.selected-category-card, .choice-card {
  border: 0 !important;
  background: var(--glass-card-background, rgba(255,255,255,.74)) !important;
  box-shadow: var(--glass-card-shadow, 0 10px 28px rgba(55,65,80,.07));
  -webkit-backdrop-filter: var(--glass-card-blur, blur(16px));
  backdrop-filter: var(--glass-card-blur, blur(16px));
}
</style>
