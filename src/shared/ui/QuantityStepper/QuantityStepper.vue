<template>
  <view class="quantity-stepper" :class="[`size-${size}`, { 'is-disabled': disabled }]">
    <button class="stepper-button" :hover-class="minusDisabled ? 'none' : 'stepper-pressed'" :hover-start-time="0" :hover-stay-time="80" :disabled="minusDisabled" :aria-label="buttonLabel('common.ui.decrease')" @tap="decrease">
      <text class="stepper-symbol">−</text>
    </button>
    <input
      v-if="allowInput"
      ref="quantityField"
      :aria-label="inputLabel || undefined"
      class="stepper-value"
      type="number"
      :value="inputValue"
      :disabled="disabled"
      @input="handleInput"
      @blur="handleBlur"
    />
    <text v-else class="stepper-value">{{ modelValue }}</text>
    <button class="stepper-button" :hover-class="plusDisabled ? 'none' : 'stepper-pressed'" :hover-start-time="0" :hover-stay-time="80" :disabled="plusDisabled" :aria-label="buttonLabel('common.ui.increase')" @tap="increase">
      <text class="stepper-symbol">＋</text>
    </button>
  </view>
</template>

<script setup>
import { t } from '@/shared/i18n/index.js'
import { computed, nextTick, ref, watch } from 'vue'

const props = defineProps({
  inputLabel: { type: String, default: '' },
  modelValue: { type: Number, default: 0 },
  min: { type: Number, default: 0 },
  max: { type: Number, default: 9999 },
  step: { type: Number, default: 1 },
  disabled: { type: Boolean, default: false },
  allowInput: { type: Boolean, default: false },
  allowZero: { type: Boolean, default: false },
  size: { type: String, default: 'md', validator: value => ['sm', 'md', 'lg', 'compact'].includes(value) },
})

const emit = defineEmits(['update:modelValue', 'change', 'minus', 'plus'])
const inputValue = ref(props.modelValue)
const quantityField = ref(null)

function buttonLabel(key) {
  return props.inputLabel ? t(key) + ' · ' + props.inputLabel : t(key)
}

// #ifdef H5
watch([quantityField, () => props.inputLabel], ([field, label]) => {
  if (label) field?.$el?.querySelector?.('input')?.setAttribute('aria-label', label)
}, { flush: 'post' })
// #endif
let inputRevision = 0

/** 外部数量更新时同步显示，不依赖父值发生变化来纠正超限输入。 */
watch(() => props.modelValue, value => { inputRevision += 1; inputValue.value = value })
const minusDisabled = computed(() => props.disabled || (props.allowZero ? props.modelValue <= 0 : props.modelValue <= props.min))
const plusDisabled = computed(() => props.disabled || props.modelValue >= props.max)

/** 将任意输入限制为当前数量控件允许的整数。 */
function normalize(value) {
  const parsed = Math.floor(Number(value)) || 0
  if (props.allowZero && props.max <= 0) return 0
  if (props.allowZero && parsed <= 0) return 0
  return Math.max(props.min, Math.min(props.max, parsed))
}

/** 减少一个步长，并同时发出双向绑定与业务事件。 */
function decrease() {
  if (minusDisabled.value) return
  const next = props.allowZero && props.modelValue <= props.min
    ? 0
    : Math.max(props.min, props.modelValue - props.step)
  emit('update:modelValue', next)
  emit('change', next)
  emit('minus', next)
}

/** 增加一个步长，并同时发出双向绑定与业务事件。 */
function increase() {
  if (plusDisabled.value) return
  const next = props.allowZero && props.modelValue <= 0
    ? Math.min(props.max, props.min)
    : Math.min(props.max, props.modelValue + props.step)
  emit('update:modelValue', next)
  emit('change', next)
  emit('plus', next)
}

/** 输入过程中只更新受控值，失焦时再发出最终 change 事件。 */
function handleInput(event) {
  if (props.disabled) { inputValue.value = props.modelValue; return }
  const revision = ++inputRevision
  const raw = event?.detail?.value ?? event?.target?.value ?? ''
  const next = normalize(raw)
  inputValue.value = raw
  emit('update:modelValue', next)
  nextTick(() => { if (revision === inputRevision) inputValue.value = next })
}

/** 直接输入结束后提交规范化整数。 */
function handleBlur(event) {
  if (props.disabled) { inputValue.value = props.modelValue; return }
  const revision = ++inputRevision
  const raw = event?.detail?.value ?? event?.target?.value ?? ''
  const next = normalize(raw)
  inputValue.value = raw
  nextTick(() => { if (revision === inputRevision) inputValue.value = next })
  emit('update:modelValue', next)
  emit('change', next)
}
</script>

<style lang="scss" scoped>
@use '@/shared/styles/disabledButton.scss' as *;
.quantity-stepper {
  display: flex;
  align-items: center;

  &.is-disabled .stepper-value { opacity: .45; }
  &.size-sm {
    .stepper-button { width: 32px; height: 32px; border-radius: var(--radius-small, 8px); }
    .stepper-symbol { font-size: var(--type-card-title-size, 16px); }
    .stepper-value { width: 40px; height: 32px; font-size: var(--type-body-small-size, 13px); }
  }
  &.size-md {
    .stepper-button { width: 40px; height: 40px; border-radius: var(--radius-control, 10px); }
    .stepper-symbol { font-size: var(--type-page-title-size, 20px); }
    .stepper-value { width: 48px; height: 40px; font-size: var(--type-body-size, 14px); }
  }
  &.size-lg {
    .stepper-button { width: 44px; height: 44px; border-radius: var(--radius-control, 10px); }
    .stepper-symbol { font-size: var(--type-page-title-size, 20px); }
    .stepper-value { width: 56px; height: 44px; font-size: var(--type-card-title-size, 16px); }
  }
  &.size-compact {
    .stepper-button { width: 44px; height: 44px; flex: 0 0 44px; background: transparent; border-radius: var(--radius-small, 8px); }
    .stepper-symbol { display: flex; width: 28px; height: 28px; align-items: center; justify-content: center; border-radius: var(--radius-small, 8px); background: var(--surface-page, #f4f5f8); font-size: var(--type-card-title-size, 16px); }
    .stepper-value { width: 36px; height: 44px; flex: 0 0 36px; border: 0; font-size: var(--type-body-size, 14px); }
  }
}

.stepper-button {
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0;
  border: 0;
  color: var(--text-primary, #1b1c20);
  background: var(--surface-page, #f4f5f8);

  &::after { border: 0; }
  &.stepper-pressed, &:active:not(:disabled) { background: var(--bg-pressed, #eceef2); }
  &[disabled] {
    @include app-disabled-button;
    pointer-events: none;
  }
}

.stepper-pressed .stepper-symbol { opacity: .72; }
.stepper-symbol { color: inherit; line-height: 1; }
.stepper-value {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  border: 0;
  border-right: 1px solid var(--border-color, #d9dce2);
  border-left: 1px solid var(--border-color, #d9dce2);
  color: var(--text-primary, #1b1c20);
  background: transparent;
  font-variant-numeric: tabular-nums;
  font-weight: var(--font-weight-semibold, 600);
  text-align: center;
}
</style>
