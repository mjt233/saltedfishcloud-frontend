<template>
  <div v-if="downloadList.length" class="task-list">
    <download-task-item
      v-for="item in downloadList"
      :key="item.id"
      :item="item"
      @cancel="emits('cancel', $event)"
    />
  </div>
  <div v-else class="d-flex justify-center align-center py-8 text-grey">
    暂无下载任务
  </div>
</template>

<script setup lang="ts">
import type { PropType } from 'vue'
import type { IdType } from 'sfc-common/model'
import type { DownloadTaskInfo } from '../model'
import DownloadTaskItem from './DownloadTaskItem.vue'

/**
 * 下载任务列表组件 Props
 */
defineProps({
  /** 要展示的下载任务列表（下载中与已完成共用一个列表项组件） */
  downloadList: {
    type: Array as PropType<DownloadTaskInfo[]>,
    default: () => []
  }
})

/**
 * 组件事件
 */
const emits = defineEmits<{
  /** 请求取消任务，参数为任务 id */
  (event: 'cancel', taskId: IdType): void
}>()
</script>

<style scoped>
.task-list {
  display: flex;
  flex-direction: column;
}

/* 列表项之间用分隔线区分（.download-task-item 是 DownloadTaskItem 组件的根元素） */
.task-list :deep(.download-task-item + .download-task-item) {
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
</style>
