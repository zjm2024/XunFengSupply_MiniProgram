<template>
  <view class="status-tag" :class="[tagClass, { 'status-tag--dot': variant === 'dot' }]">
    <view v-if="variant === 'dot'" class="tag-dot" aria-hidden="true" />
    <text class="tag-text">{{ text }}</text>
  </view>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  variant: { type: String, default: 'badge', validator: value => ['badge', 'dot'].includes(value) },
  // 标签类型: success | warning | error | info | default
  type: {
    type: String,
    default: 'default'
  },
  // 标签文本
  text: {
    type: String,
    required: true
  }
})

const tagClass = computed(() => `tag-${props.type}`)
</script>

<style lang="scss" scoped>
.status-tag {
  display: inline-flex;
  align-items: center;
  min-height: 22px;
  padding: 2px 8px;
  border-radius: 10px;
  font-size: var(--font-size-xs, 11px);
  font-weight: var(--font-weight-semibold, 600);
  line-height: 16px;
  max-width: 100%;
  box-sizing: border-box;
}

.tag-text {
  white-space: normal;
  overflow-wrap: anywhere;
}

/* 默认 - 灰色 */
.tag-default {
  color: var(--text-secondary, #62666F);
  background: var(--surface-page, #F4F5F8);
}

/* 成功 */
.tag-success {
  color: var(--success-color, #168A52);
  background: var(--success-light, #EAF7F0);
}

/* 警告 */
.tag-warning {
  color: var(--warning-color, #B76500);
  background: var(--warning-light, #FFF4E5);
}

/* 错误 */
.tag-error {
  color: var(--danger-color, #B42318);
  background: var(--danger-light, #FDECEA);
}

/* 信息 */
.tag-info {
  color: var(--info-color, #246BCE);
  background: var(--info-light, #EAF2FF);
}
.status-tag.status-tag--dot { min-height: 20px; padding: 0; border: 0; border-radius: 0; background: transparent; box-shadow: none; font-size: var(--type-caption-size, 12px); font-weight: 400; line-height: 20px; }
.tag-dot { flex: 0 0 6px; width: 6px; height: 6px; margin-right: 5px; border-radius: 50%; background: currentColor; }
.status-tag--dot .tag-text { min-width: 0; }
</style>
