<template>
  <input
    :value="rejected ?? modelValue"
    :aria-label="label"
    :placeholder="placeholder"
    :placeholder-style="$inputPlaceholderStyle"
    placeholder-class="finance-placeholder"
    :disabled="disabled"
    class="finance-input"
    :class="{ 'is-prominent': prominent }"
    type="digit"
    inputmode="decimal"
    @keydown="guardKey"
    @input="onInput"
    @blur="onBlur"
  />
</template>

<script setup>
import { nextTick, ref } from 'vue'

const props = defineProps({
  modelValue: { type: String, required: true },
  label: { type: String, required: true },
  placeholder: { type: String, required: true },
  disabled: Boolean,
  prominent: Boolean,
  integerDigits: { type: Number, default: 12 },
})
const emit = defineEmits(['update:modelValue', 'change'])
const rejected = ref(null)

/** 浏览器的数字输入框也允许正负号和科学计数法，金额不接受这两种形式。 */
function guardKey(event) {
  if (!event.ctrlKey && !event.metaKey && ['+', '-', 'e', 'E'].includes(event.key)) event.preventDefault?.()
}

/** H5 的 input 事件会限频，点击提交前用失焦值同步最后一位。 */
function onBlur(event) {
  if (event.detail?.value != null || event.target?.value != null) onInput(event)
}

/** 允许编辑中的小数点，整次拒绝非法粘贴，避免删去中间字符后改变金额。 */
function onInput(event) {
  const raw = String(event.detail?.value ?? event.target?.value ?? '')
  const value = raw.startsWith('.') ? '0' + raw : raw
  const valid = /^\d*(?:\.\d{0,2})?$/.test(value)
    && (!props.integerDigits || value.split('.')[0].length <= props.integerDigits)
  if (props.disabled || !valid) {
    // 原金额未变化时也需要让原生输入框重新同步显示值。
    rejected.value = raw
    nextTick(() => { rejected.value = null })
    return props.modelValue
  }
  rejected.value = null
  if (value !== props.modelValue) {
    emit('update:modelValue', value)
    emit('change', value)
  }
  return value
}
</script>

<style scoped>
.finance-input {
  width: 100%;
  min-width: 0;
  height: var(--amount-input-height, 44px);
  font-size: var(--type-body-size, 14px);
  font-weight: var(--font-weight-regular, 400);
  font-variant-numeric: tabular-nums;
}
.finance-input.is-prominent {
  font-size: var(--type-page-title-size, 20px);
  font-weight: var(--font-weight-semibold, 600);
}
.finance-placeholder {
  font-size: var(--type-body-size, 14px);
  font-weight: 400;
}
</style>
