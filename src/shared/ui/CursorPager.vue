<template>
  <nav v-if="hasPrev || hasNext" class="cursor-pager" aria-label="游标分页">
    <AppButton
      size="sm"
      data-testid="cursor-prev"
      :disabled="!hasPrev || disabled"
      @click="$emit('prev')"
      >上一页</AppButton
    >
    <span class="info">第 {{ depth }} 页</span>
    <AppButton
      size="sm"
      data-testid="cursor-next"
      :disabled="!hasNext || disabled"
      @click="$emit('next')"
      >下一页</AppButton
    >
    <span class="tips">游标分页：不显示总页数</span>
  </nav>
</template>

<script setup lang="ts">
/**
 * 游标分页控件（00 §5.1 #5：不返回 total，只有 next/prev 链接）。
 *
 * 与 AppPagination 的分工：那个用于服务端页码类接口（page/totalPages）；
 * 本组件用于游标类接口（next/prev 是否为空决定按钮可用性）。
 */
import AppButton from "@/shared/ui/AppButton.vue"

withDefaults(
  defineProps<{
    hasPrev: boolean
    hasNext: boolean
    depth: number
    disabled?: boolean
  }>(),
  { disabled: false },
)

defineEmits<{ prev: []; next: [] }>()
</script>

<style scoped>
.cursor-pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
}
.info {
  font-size: 12px;
  color: var(--ink-2);
  font-variant-numeric: tabular-nums;
}
.tips {
  margin-left: 8px;
  font-size: 12px;
  color: var(--ink-3);
}
</style>
