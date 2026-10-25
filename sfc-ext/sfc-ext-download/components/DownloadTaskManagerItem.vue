<template>
  <v-list-item class="download-task-item py-3">
    <!-- 图标 -->
    <template #prepend>
      <div class="mr-4">
        <FileIcon :file-name="item.name || 'unknow'" style="width: 42px; height: 42px" />
      </div>
    </template>

    <!-- 主体内容 -->
    <v-list-item-title class="text-subtitle-1 font-weight-bold mb-1">
      {{ item.name || '未知文件' }}
    </v-list-item-title>

    <v-list-item-subtitle class="text-caption text-truncate mb-1">
      <a
        :href="item.url"
        target="_blank"
        class="link"
        @click.stop
      >{{ item.url }}</a>
    </v-list-item-subtitle>

    <v-list-item-subtitle class="d-flex align-center mt-1">
      <!-- 非进行中状态显示文件大小和状态标签 -->
      <template v-if="!isInProgress">
        <span class="mr-4 text-grey">大小：{{ formatSize(item.size) }}</span>
        <v-chip
          size="small"
          :color="statusColor"
          class="ml-auto"
          variant="flat"
        >
          {{ statusText }}
        </v-chip>
      </template>
    </v-list-item-subtitle>

    <!-- 进行中时显示进度条 -->
    <div v-if="isInProgress" class="mt-2 progress-bar-wrapper">
      <v-progress-linear
        :model-value="progressPercent"
        color="primary"
        height="28"
        rounded
      >
        <template #default>
          <div class="progress-bar-content d-flex justify-space-between align-center pl-2 pr-2">
            <span v-if="Number(item.size) > 0" class="progress-bar-left">{{ formatSize(item.size) }}</span>
            <span class="progress-bar-center">{{ formatSize(item.speed) }}/s</span>
          </div>
        </template>
      </v-progress-linear>
    </div>

    <!-- 操作按钮 -->
    <template #append>
      <div class="d-flex align-center pl-4">
        <v-tooltip v-if="isInProgress" text="取消任务" location="bottom">
          <template #activator="{ props: tooltipProps }">
            <v-btn
              v-bind="tooltipProps"
              icon="mdi-stop"
              variant="text"
              color="error"
              @click="onCancel"
            />
          </template>
        </v-tooltip>
      </div>
    </template>
  </v-list-item>
</template>

<script setup lang="ts">
import { computed, PropType } from 'vue'
import type { DownloadTaskInfo } from '../model'
import { StringFormatter } from 'sfc-common'

const SfcUtils = window.SfcUtils
const FileIcon = window.Components?.FileIcon

/**
 * 格式化文件大小。
 * @param size 字节数，后端 long 以字符串下发，需要先归一化为数字
 * @returns 可读的大小文本，未知时返回「未知」
 */
const formatSize = (size: number | string | null | undefined) => {
  const value = Number(size ?? 0)
  if (!value) return '未知'
  return StringFormatter.toSize(value)
}

/**
 * 下载任务列表项组件 Props
 */
const props = defineProps({
  item: {
    type: Object as PropType<DownloadTaskInfo>,
    required: true
  }
})

const emit = defineEmits(['cancel'])

/**
 * 是否进行中
 */
const isInProgress = computed(() => {
  const recordStatus = props.item.asyncTaskRecord?.status
  if (recordStatus === 0 || recordStatus === 1) {
    return true
  }
  return false
})

/**
 * 进度百分比（0~100）。
 * 后端把 loaded/size 以字符串下发，因此先归一化为数字再计算，避免隐式转换与 NaN。
 */
const progressPercent = computed(() => {
  const size = Number(props.item.size)
  const loaded = Number(props.item.loaded)
  if (!size) return 0
  const pct = Math.floor((loaded / size) * 100)
  return Math.min(100, Math.max(0, pct))
})

/**
 * 状态显示文本
 */
const statusText = computed(() => {
  if (isInProgress.value) return '进行中'
  const recordStatus = props.item.asyncTaskRecord?.status
  if (recordStatus === 2) return '已完成'
  if (recordStatus === 3) return '已失败'
  if (recordStatus === 4) return '已取消'
  return '未知'
})

/**
 * 状态颜色
 */
const statusColor = computed(() => {
  if (isInProgress.value) return 'primary'
  const recordStatus = props.item.asyncTaskRecord?.status
  if (recordStatus === 2) return 'success'
  if (recordStatus === 3) return 'error'
  if (recordStatus === 4) return 'grey'
  return 'grey'
})

/**
 * 取消任务事件
 */
const onCancel = () => {
  emit('cancel', props.item.id)
}
</script>

<style scoped>
.download-task-item {
  border-bottom: 1px solid rgba(0, 0, 0, 0.05);
}
.download-task-item:last-child {
  border-bottom: none;
}
.progress-bar-wrapper {
  position: relative;
}
.progress-bar-content {
  display: flex;
  align-items: center;
  width: 100%;
  font-size: 12px;
  font-weight: 500;
  color: white;
  mix-blend-mode: difference;
}
</style>
