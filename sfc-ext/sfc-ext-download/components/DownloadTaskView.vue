<template>
  <div>
    <v-tabs v-model="tab" fixed-tabs color="primary">
      <v-tab value="DOWNLOAD">
        下载中{{ taskCollection.downloadCount ? `(${taskCollection.downloadCount})` : '' }}
      </v-tab>
      <v-tab value="FINISH">
        已完成{{ taskCollection.finishCount ? `(${taskCollection.finishCount})` : '' }}
      </v-tab>
    </v-tabs>
    <v-window :model-value="tab" style="padding: 0 12px; height: 70vh; overflow-y: auto;">
      <v-window-item value="DOWNLOAD">
        <download-list :download-list="taskCollection.download" @cancel="interruptTask" />
      </v-window-item>
      <v-window-item value="FINISH">
        <download-list :download-list="taskCollection.finish" @cancel="interruptTask" />
      </v-window-item>
    </v-window>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref, onUnmounted } from 'vue'
import type { IdType } from 'sfc-common/model'
import type { DownloadTaskInfo } from '../model'
import { downloadApi } from '../api'
import { isTaskInProgress } from '../utils/downloadType'
import { toErrorMessage } from '../utils/error'
import DownloadList from './DownloadList.vue'

const SfcUtils = window.SfcUtils

/**
 * 下载任务视图组件 Props
 */
const props = defineProps({
  /** 要查看下载任务的用户id，0 表示公共网盘 */
  uid: {
    type: [Number, String],
    default: 0
  }
})

/** 页签取值 */
type DownloadTaskTab = 'DOWNLOAD' | 'FINISH'

/** 当前激活的页签 */
const tab = ref<DownloadTaskTab>('DOWNLOAD')

/** 两个页签对应的任务集合与计数 */
const taskCollection = reactive({
  download: [] as DownloadTaskInfo[],
  finish: [] as DownloadTaskInfo[],
  downloadCount: 0,
  finishCount: 0
})

/**
 * 列表加载失败提示是否已展示。
 * 列表每 5 秒轮询一次，持续失败时只弹一次 snackbar，加载成功后重置，避免提示刷屏。
 */
let loadErrorNotified = false

/**
 * 加载任务列表，并按是否处于等待/运行中归入「下载中 / 已完成」两个列表。
 */
const loadList = async() => {
  try {
    const res = await SfcUtils.request(downloadApi.getTaskList(props.uid, 'ALL', 1, 300))
    // 响应体为 {code, businessCode, msg, data} 信封，分页数据在 data 中
    const content = res.data.data?.content || []
    // 下载中 = 等待/运行中；其余（完成/失败/取消/离线）统一归入已完成
    taskCollection.download = content.filter(task => isTaskInProgress(task))
    taskCollection.finish = content.filter(task => !isTaskInProgress(task))
    taskCollection.downloadCount = taskCollection.download.length
    taskCollection.finishCount = taskCollection.finish.length
    // 加载成功，恢复失败提示能力
    loadErrorNotified = false
  } catch (err) {
    // 轮询期间的重复失败不重复提示，但首次失败必须让用户知道原因
    if (!loadErrorNotified) {
      loadErrorNotified = true
      SfcUtils.snackbar(toErrorMessage(err, '获取下载任务列表失败'))
    }
  }
}

/**
 * 中断（取消）指定下载任务。
 * @param id 下载任务id
 */
const interruptTask = async(id: IdType) => {
  const name = taskCollection.download.find(e => e.id == id)?.name
  try {
    await SfcUtils.loadingDialogTask({ msg: '处理中...' }, async() => {
      await SfcUtils.request(downloadApi.interruptTask(props.uid, id))
      // 给后端一点时间落库状态，再刷新列表
      await SfcUtils.sleep(500)
    })
    SfcUtils.snackbar(name ? `已取消文件${name}的下载` : '已取消下载任务')
    await loadList()
  } catch (err) {
    // 取消失败一般是后端业务校验未通过（如任务已结束），直接展示后端返回的原因
    SfcUtils.snackbar(toErrorMessage(err, '取消任务失败'))
  }
}

// 首次加载 + 每 5 秒刷新一次，用于更新下载进度与状态
loadList()
const timer = setInterval(loadList, 5000)

onUnmounted(() => {
  clearInterval(timer)
})
</script>
