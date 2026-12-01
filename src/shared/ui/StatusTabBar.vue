<template>
  <scroll-view
    class="status-tab-bar"
    scroll-x
    role="group"
    :show-scrollbar="false"
    scroll-with-animation
    :style="{ maxWidth: typeof maxWidth === 'number' ? `${maxWidth}px` : maxWidth }"
    @touchstart.stop="handleTouchStart"
    @touchend.stop="handleTouchEnd"
  >
    <view class="status-tab-track">
      <view
        v-for="item in items"
        :key="String(getItemValue(item))"
        class="status-tab-item"
        :class="{ active: isActive(getItemValue(item)) }"
        role="button"
        :aria-pressed="isActive(getItemValue(item))"
        @tap="select(getItemValue(item))"
      >
        <text class="status-tab-label">{{ item.label }}</text>
        <text
          v-if="hasCount(item)"
          class="status-tab-count"
          :class="{ active: isActive(getItemValue(item)) }"
        >{{ formatCount(item.count) }}</text>
      </view>
    </view>
  </scroll-view>
</template>

<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  items: { type: Array, default: () => [] },
  modelValue: { type: null, default: null },
  maxWidth: { type: [Number, String], default: 700 },
  itemWidth: { type: Number, default: 88 },
  swipeable: { type: Boolean, default: true },
})

const emit = defineEmits(['update:modelValue', 'change'])
const touchStart = ref({ x: 0, y: 0 })

const activeIndex = computed(() => Math.max(0, props.items.findIndex(item => getItemValue(item) === props.modelValue)))
function isActive(value) {
  return value === props.modelValue
}

function getItemValue(item) {
  return Object.prototype.hasOwnProperty.call(item, 'value') ? item.value : item.key
}

function hasCount(item) {
  const count = Number(item?.count)
  return Number.isFinite(count) && count > 0
}

function formatCount(count) {
  const value = Number(count)
  return value > 99 ? '99+' : String(value)
}

function select(value) {
  if (value === props.modelValue) return
  emit('update:modelValue', value)
  emit('change', value)
}

function handleTouchStart(event) {
  if (!props.swipeable) return
  const touch = event?.touches?.[0] || event?.changedTouches?.[0] || event?.detail?.touches?.[0]
  const point = getPoint(touch)
  if (point) touchStart.value = point
}

function handleTouchEnd(event) {
  if (!props.swipeable) return
  const touch = event?.changedTouches?.[0] || event?.touches?.[0] || event?.detail?.changedTouches?.[0]
  const point = getPoint(touch)
  if (!point) return
  const deltaX = point.x - touchStart.value.x
  const deltaY = point.y - touchStart.value.y
  if (Math.abs(deltaX) < 48 || Math.abs(deltaX) <= Math.abs(deltaY)) return
  const nextIndex = activeIndex.value + (deltaX < 0 ? 1 : -1)
  if (nextIndex >= 0 && nextIndex < props.items.length) select(getItemValue(props.items[nextIndex]))
}

function getPoint(touch) {
  if (!touch) return null
  const x = Number(touch.clientX ?? touch.pageX ?? touch.x)
  const y = Number(touch.clientY ?? touch.pageY ?? touch.y)
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null
}
</script>

<style lang="scss" scoped>
.status-tab-bar { display: block; min-width: 0; width: 100%; margin: 0 auto; white-space: nowrap; }

/* 无描边状态导航：保留页面底色，以浅底和品牌填色区分状态，不使用投影。 */
.status-tab-track {
  position: relative;
  display: flex;
  min-width: max-content;
  margin: 0 auto;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
  box-sizing: border-box;
  background: transparent;
}

.status-tab-item {
  position: relative;
  z-index: 1;
  display: inline-flex;
  height: 34px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  padding: 0 13px;
  border: 0;
  box-shadow: none;
  border-radius: 10px;
  box-sizing: border-box;
  color: var(--text-secondary, #62666F);
  background: var(--surface-subtle, #F2F3F5);
  font-size: var(--type-caption-size, 12px);
  line-height: 18px;
  white-space: nowrap;
  transition: color .16s ease, background .16s ease, opacity .16s ease;
}

.status-tab-item.active { color: #FFF; background: var(--color-brand, #D7192D); box-shadow: none; font-weight: var(--font-weight-bold, 700); }
.status-tab-item:active { opacity: .8; }

.status-tab-label { line-height: 18px; }

.status-tab-count {
  display: flex;
  min-width: 16px;
  height: 16px;
  align-items: center;
  justify-content: center;
  margin-left: 5px;
  padding: 0 4px;
  border-radius: var(--radius-small, 8px);
  color: var(--color-brand, #D7192D);
  background: rgba(215, 25, 45, .1);
  box-sizing: border-box;
  font-size: var(--type-caption-size, 12px);
  font-weight: var(--font-weight-bold, 700);
  line-height: 1;
}

.status-tab-count.active { color: #FFF; background: rgba(255,255,255,.2); }

@media screen and (max-width: 380px) {
  .status-tab-track { gap: 6px; }
  .status-tab-item { padding-right: 10px; padding-left: 10px; font-size: var(--type-caption-size, 12px); }
}
@media (prefers-reduced-motion: reduce) { .status-tab-item { transition: none; } }

/* 显式相邻间距不依赖Flex gap，旧内核与现代布局保持同一节奏。 */
.status-tab-track { column-gap: 0; gap: 0; }
.status-tab-item + .status-tab-item { margin-left: 8px; }
@media (max-width: 380px) { .status-tab-item + .status-tab-item { margin-left: 6px; } }
</style>
