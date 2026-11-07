<template>
  <div
    :id="FLOATING_ACTION_AREA_ID"
    class="position-fixed right-0 bottom-0 pa-6 d-flex flex-column align-end ga-4 pointer-events-none"
  />
</template>

<script setup lang="ts">
// 引入全局悬浮操作区的 DOM id，供模板绑定到容器 div 上，各模块的 FloatingAction 通过 Teleport 挂载到此容器
import { FLOATING_ACTION_AREA_ID } from './floatingAction'
</script>

<script lang="ts">
import { defineComponent } from 'vue'

export default defineComponent({
  name: 'FloatingActionArea'
})
</script>
