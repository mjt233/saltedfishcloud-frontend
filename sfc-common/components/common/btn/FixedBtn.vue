<template>
  <!-- 通过 FloatingAction 把保存按钮挂载到全局悬浮操作区，由容器统一负责右下角定位与显隐动画，避免与 AI 助手悬浮球互相遮挡 -->
  <FloatingAction :visible="!hide" :order="FLOATING_ACTION_ORDER.PAGE">
    <VFab :icon="icon" :color="color" @click="emits('click')" />
  </FloatingAction>
</template>

<script setup lang="ts">
import { defineComponent, defineProps, defineEmits, Ref, ref, PropType } from 'vue'
// 引入全局悬浮操作项组件与排序权重常量：前者负责 Teleport 到全局悬浮操作区容器，后者用于声明页面级操作的堆叠顺序
import FloatingAction from '../FloatingAction.vue'
import { FLOATING_ACTION_ORDER } from '../floatingAction'

/**
 * 组件 props 定义
 */
const props = defineProps({
  /**
   * 是否隐藏保存按钮。
   * 为 true 时由 FloatingAction 播放收起动画且不占用悬浮操作区空间；默认 false（显示）。
   */
  hide: {
    type: Boolean,
    default: false
  },
  /**
   * 悬浮按钮的图标，默认使用勾选图标表示保存操作。
   */
  icon: {
    type: String,
    default: 'mdi-check'
  },
  /**
   * 悬浮按钮的颜色，默认使用主题主色。
   */
  color: {
    type: String,
    default: 'primary'
  }
})

/**
 * 组件事件定义
 * - click：点击保存按钮时触发，由父组件执行实际的保存逻辑
 */
const emits = defineEmits(['click'])
</script>

<script lang="ts">

export default defineComponent({
  name: 'FixedBtn'
})
</script>
