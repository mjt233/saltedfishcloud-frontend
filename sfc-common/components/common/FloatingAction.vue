<template>
  <Teleport :to="`#${FLOATING_ACTION_AREA_ID}`" defer>
    <VFabTransition>
      <div v-if="visible" class="pointer-events-auto d-flex flex-column align-end ga-4" :class="`order-${order}`">
        <slot />
      </div>
    </VFabTransition>
  </Teleport>
</template>

<script setup lang="ts">
// 引入悬浮操作区容器 id 与排序权重常量：前者用于 Teleport 目标，后者作为 order prop 的默认值
import { FLOATING_ACTION_AREA_ID, FLOATING_ACTION_ORDER } from './floatingAction'

/**
 * 组件 props 定义
 */
const props = defineProps({
  /**
   * 排序权重，数值越大在悬浮操作区容器中越靠近屏幕右下角。
   * 默认使用 FLOATING_ACTION_ORDER.GLOBAL（全局常驻操作，如 AI 助手，位于容器上方）。
   */
  order: {
    type: Number,
    default: FLOATING_ACTION_ORDER.GLOBAL
  },
  /**
   * 是否显示该悬浮操作项。
   * 为 false 时通过 VFabTransition 播放官方 fab 收起动画，且不占用容器空间；默认 true。
   */
  visible: {
    type: Boolean,
    default: true
  }
})
</script>

<script lang="ts">
import { defineComponent } from 'vue'

export default defineComponent({
  name: 'FloatingAction'
})
</script>
