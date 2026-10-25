<template>
  <v-card>
    <v-card-text>
      <v-row justify="start">
        <v-col style="max-width: 56px;margin-left: 6px;" class="d-flex" cols="1">
          <file-icon :file-name="downloadTask.name || 'unknow'" />
        </v-col>
        <v-col cols="10" class="details">
          <div class="d-flex align-center">
            <span class="state" :class="`state-${downloadTask.asyncTaskRecord?.status}`">{{ getStateText(downloadTask.asyncTaskRecord?.status) }}</span>
            <div class="break-text file-name text-truncate text-primary" :title="downloadTask.name || 'unknow'">
              {{ downloadTask.name || 'unknow' }}
            </div>
          </div>
          <div class="url detail-text break-text text-truncate" :title="downloadTask.url">
            <a target="_blank" :href="downloadTask.url">{{ downloadTask.url }}</a>
          </div>
          <div class="detail-row detail-text">
            <!-- 进度条 -->
            <div v-if="downloadTask.asyncTaskRecord?.status == 1">
              <v-progress-linear
                :indeterminate="Number(downloadTask.size) == 0"
                :max="Number(downloadTask.size)"
                :model-value="Number(downloadTask.loaded)"
                color="primary"
              />
              <div class="d-flex justify-space-between align-center">
                <span>速度：{{ formatSize(downloadTask.speed) }}/s</span>
                <span>已完成：{{ formatSize(downloadTask.loaded) }}</span>
              </div>
            </div>
            <div class="d-flex justify-space-between align-center">
              <v-btn v-if="isInProgress" flat @click="emits('cancel', downloadTask.id)">
                取消
              </v-btn>
              <div>
                文件大小：{{ downloadTask.size == 0 ? '未知' : formatSize(downloadTask.size) }}
              </div>
              <div>
                创建于：{{ formatDate(downloadTask.createdAt) }}
              </div>
              <div v-if="downloadTask.finishAt">
                结束于：{{ formatDate(downloadTask.finishAt) }}
              </div>
            </div>
          </div>
        </v-col>
      </v-row>
    </v-card-text>
  </v-card>
</template>

<script setup lang="ts">
import { computed, type PropType } from 'vue'
import type { DownloadTaskInfo } from '../model'
import { StringFormatter } from 'sfc-common'
import { AsyncTaskRecordStatusDict } from 'sfc-common/model/AsyncTaskRecord'

const FileIcon = window.Components?.FileIcon

const props = defineProps({
  downloadTask: {
    type: Object as PropType<DownloadTaskInfo>,
    default: () => ({})
  }
})

/**
 * 任务是否处于等待/执行中（该状态下才允许取消）。
 */
const isInProgress = computed(() => {
  const status = props.downloadTask.asyncTaskRecord?.status
  return status === 0 || status === 1
})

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

const formatDate = (date: Date | string) => {
  if (!date) return ''
  const d = new Date(date)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const getStateText = (e?: number) => {
  if (e === undefined) {
    return '未知'
  }
  return AsyncTaskRecordStatusDict[e] || '未知'
}

const emits = defineEmits(['cancel'])
</script>

<style scoped>
.details>* {
  line-height: 24px;
}
.file-name {
  display: inline-block;
  font-size: 14px;
  font-weight: 600;
  max-width: calc(100% - 64px);
}
.url {
  cursor: pointer;
  &>a {
    color: #505050;
  }
}

.detail-text {
  font-size: 12px;
  color: #505050;
}

.state {
  font-size: 12px;
  margin-right: 8px;
  border-radius: 3px;
  padding: 6px;
  height: 21px;
  display: inline-flex;
  justify-content: center;
  align-items: center;
  color: rgb(255, 255, 255);
  background-color: rgb(var(--v-theme-info));
  &.state-2 {
    background-color: rgb(var(--v-theme-success));
  }
  &.state-3 {
    background-color: rgb(var(--v-theme-warning));
  }

  &.state-1 {
    background-color: rgb(var(--v-theme-primary));
  }
}

.detail-row {
  margin-top: 12px;
  &>* {
    margin-top: 12px;
  }
}
</style>
