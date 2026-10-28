<template>
  <v-list-item
    class="download-task-item"
    :style="{ height: `${ITEM_HEIGHT}px` }"
  >
    <!-- 文件图标：name 为空（任务尚未确定文件名）时使用通用图标 -->
    <template #prepend>
      <FileIcon
        class="mr-3 flex-shrink-0"
        :file-name="item.name || 'unknown'"
        :width="42"
        :height="42"
      />
    </template>

    <div class="task-body d-flex flex-column">
      <!-- 标题行：下载类型标签 + 文件名 + 状态标签 -->
      <div class="task-title-row d-flex align-center">
        <DownloadTypeTag
          :type="item.type"
          size="small"
          class="mr-2 flex-shrink-0"
        />
        <span
          class="task-name text-body-2 font-weight-bold text-truncate flex-grow-1"
          :title="item.name || '未知文件'"
        >
          {{ item.name || '未知文件' }}
        </span>
        <v-chip
          class="ml-2 flex-shrink-0"
          :color="statusColor"
          size="small"
          variant="flat"
        >
          {{ statusText }}
        </v-chip>
      </div>

      <!-- 下载地址行：点击在新窗口打开，不冒泡触发列表项点击 -->
      <div class="task-url-row">
        <a
          class="task-url text-caption"
          :href="item.url"
          target="_blank"
          :title="item.url"
          @click.stop
        >{{ item.url }}</a>
      </div>

      <!--
        详情行：固定 40px 高度并隐藏溢出。
        「运行中」与「已结束」两种分支内容虽有差异，但都限制在同一高度内，
        保证本组件整体高度恒定，供 DownloadTaskManager 的 v-virtual-scroll 精确计算行高。
      -->
      <div class="task-detail-row">
        <!-- 运行中：进度条 + 已下载/总大小/速度 -->
        <template v-if="inProgress">
          <v-progress-linear
            :model-value="progressPercent"
            :indeterminate="unknownSize"
            color="primary"
            height="6"
            rounded
          />
          <div class="task-detail-line d-flex justify-space-between align-center mt-1">
            <span>
              已下载：{{ formatSize(item.loaded) }}<template v-if="!unknownSize"> / {{ formatSize(item.size) }}</template>
            </span>
            <span>速度：{{ speedText }}</span>
          </div>
        </template>

        <!-- 已结束（完成/失败/取消/离线）：大小、时间；有失败原因时单行截断并提供详情入口 -->
        <template v-else>
          <div class="task-detail-line d-flex align-center">
            <span class="mr-3 text-truncate">大小：{{ formatSize(item.size) }}</span>
            <span class="mr-3 text-truncate">创建：{{ formatDateTime(item.createdAt) }}</span>
            <span v-if="item.finishAt" class="text-truncate">完成：{{ formatDateTime(item.finishAt) }}</span>
          </div>
          <div v-if="showMessage" class="task-message-row d-flex align-center">
            <span
              class="task-message text-error text-truncate flex-grow-1"
              :title="item.message"
            >{{ item.message }}</span>
            <v-btn
              class="ml-2 flex-shrink-0"
              size="x-small"
              variant="text"
              color="primary"
              @click.stop="openDetail"
            >
              详情
            </v-btn>
          </div>
        </template>
      </div>
    </div>

    <!-- 取消按钮：仅等待中/运行中的任务可取消 -->
    <template #append>
      <div class="pl-2">
        <v-tooltip v-if="inProgress" text="取消任务" location="bottom">
          <template #activator="{ props: tooltipProps }">
            <v-btn
              v-bind="tooltipProps"
              icon="mdi-stop"
              variant="text"
              color="error"
              size="small"
              @click="onCancel"
            />
          </template>
        </v-tooltip>
      </div>
    </template>
  </v-list-item>
</template>

<script setup lang="ts">
import { computed, h, type PropType } from 'vue'
import type { IdType } from 'sfc-common/model'
import type { DownloadTaskInfo } from '../model'
import DownloadTypeTag from './DownloadTypeTag.vue'
import { FileIcon } from 'sfc-common/components'
import {
  formatDateTime,
  formatSize,
  getTaskProgressPercent,
  getTaskStatus,
  getTaskStatusColor,
  getTaskStatusText,
  isTaskInProgress,
  shouldShowTaskMessage,
  toNumber
} from '../utils/downloadType'

const SfcUtils = window.SfcUtils

/**
 * 列表项固定高度（px）。
 *
 * 该组件同时用于普通列表与 `v-virtual-scroll`，必须保持高度恒定：
 * 132px 包含 v-list-item 默认的上下内边距（4px * 2）与内容区（标题 28 + 地址 20 + 详情 40 = 88px，剩余为居中留白）。
 * `DownloadTaskManager` 以「132 + 列表项上下间距 16 = 148」作为虚拟滚动的 item-height，两者必须一起调整。
 */
const ITEM_HEIGHT = 132

/**
 * 下载任务列表项组件 Props
 */
const props = defineProps({
  /** 要展示的下载任务信息 */
  item: {
    type: Object as PropType<DownloadTaskInfo>,
    required: true
  }
})

/**
 * 组件事件
 */
const emit = defineEmits<{
  /** 请求取消任务（仅进行中的任务会触发），参数为任务 id */
  (event: 'cancel', taskId: IdType): void
}>()

/** 任务状态值（优先取异步任务记录的状态，缺失时回退到任务镜像状态） */
const status = computed(() => getTaskStatus(props.item))

/** 任务是否处于等待中/运行中（仅该状态展示进度与取消按钮） */
const inProgress = computed(() => isTaskInProgress(props.item))

/** 状态展示文案 */
const statusText = computed(() => getTaskStatusText(status.value))

/** 状态展示颜色 */
const statusColor = computed(() => getTaskStatusColor(status.value))

/** 进度百分比（0~100） */
const progressPercent = computed(() => getTaskProgressPercent(props.item))

/** 总量是否未知（未知时进度条显示为不确定状态） */
const unknownSize = computed(() => toNumber(props.item.size) <= 0)

/** 是否需要展示失败原因（失败/取消/离线 且 message 非空） */
const showMessage = computed(() => shouldShowTaskMessage(status.value) && !!props.item.message)

/**
 * 速度展示文本。
 * 速度为 0 时共享的 formatSize 会返回「未知」，但下载初期速度为 0 属于正常现象，这里单独展示为 0 B/s。
 */
const speedText = computed(() => {
  const speed = toNumber(props.item.speed)
  if (!Number.isFinite(speed) || speed <= 0) {
    return '0 B/s'
  }
  return `${formatSize(speed)}/s`
})

/**
 * 请求取消任务：仅向父组件抛出事件，由父组件负责调用接口与刷新列表。
 */
const onCancel = () => {
  emit('cancel', props.item.id)
}

/**
 * 打开任务详情对话框，完整展示任务消息（失败原因可能较长）。
 */
const openDetail = () => {
  const message = props.item.message || ''
  // 消息可能包含换行与超长错误堆栈，用 pre-wrap 保留格式并限制最大高度，超出后滚动查看
  SfcUtils.openComponentDialog(() => h('div', {
    style: 'white-space: pre-wrap; word-break: break-all; max-height: 60vh; overflow-y: auto; font-size: 13px;'
  }, message), {
    title: '任务详情',
    showCancel: false,
    extraDialogOptions: {
      maxWidth: '720px',
      confirmText: '关闭'
    }
  })
}
</script>

<style scoped>
.download-task-item {
  /* 高度由 ITEM_HEIGHT 固定，内容超出时裁切，避免破坏虚拟滚动的行高 */
  overflow: hidden;
}

.task-body {
  width: 100%;
  min-width: 0;
}

.task-title-row {
  height: 28px;
}

.task-name {
  min-width: 0;
}

.task-url-row {
  height: 20px;
  line-height: 20px;
  min-width: 0;
}

.task-url {
  display: block;
  color: rgb(var(--v-theme-primary));
  text-decoration: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.task-url:hover {
  text-decoration: underline;
}

.task-detail-row {
  display: flex;
  flex-direction: column;
  justify-content: center;
  height: 40px;
  overflow: hidden;
}

.task-detail-line {
  height: 16px;
  line-height: 16px;
  font-size: 12px;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  min-width: 0;
}

.task-detail-line > span {
  min-width: 0;
}

.task-message-row {
  /* 时间行 16px + 间距 2px + 详情按钮 20px = 38px，小于 40px 的详情行高度，避免被裁切 */
  margin-top: 2px;
}

.task-message {
  min-width: 0;
  font-size: 12px;
  line-height: 16px;
}
</style>
