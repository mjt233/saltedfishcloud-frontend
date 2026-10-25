<template>
  <div>
    <v-tabs v-model="tab" fixed-tabs color="primary">
      <v-tab value="DOWNLOAD">
        下载中{{ taskCollection.downloadCount && `(${taskCollection.downloadCount})` || '' }}
      </v-tab>
      <v-tab value="FINISH">
        已完成{{ taskCollection.finishCount && `(${taskCollection.finishCount})` || '' }}
      </v-tab>
    </v-tabs>
    <v-window :model-value="tab" style="padding: 0 12px; height: 70vh; overflow-y: auto;">
      <v-window-item value="DOWNLOAD">
        <download-list :download-list="taskCollection.download" @cancel="interruptTask" />
      </v-window-item>
      <v-window-item value="FINISH">
        <download-list :download-list="taskCollection.finish" />
      </v-window-item>
    </v-window>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onUnmounted } from 'vue'
import type { IdType } from 'sfc-common/model'
import type { DownloadTaskInfo } from '../model'
import { downloadApi } from '../api'
import DownloadList from './DownloadList.vue'

const SfcUtils = window.SfcUtils

const props = defineProps({
  uid: {
    type: [Number, String],
    default: 0
  }
})

type DownloadTaskType = 'DOWNLOAD' | 'FINISH'

const tab = ref<DownloadTaskType>('DOWNLOAD')
const taskCollection = reactive({
  download: [] as DownloadTaskInfo[],
  finish: [] as DownloadTaskInfo[],
  downloadCount: 0,
  finishCount: 0
})

/**
 * 判断下载任务是否处于等待/执行中的状态。
 * @param task 下载任务
 * @returns 处于等待或执行中返回 true
 */
const isActiveTask = (task: DownloadTaskInfo): boolean => {
  const status = task.asyncTaskRecord?.status
  return status === 0 || status === 1
}

/**
 * 判断下载任务是否已经结束（已完成/已失败，或没有关联的异步任务记录）。
 * @param task 下载任务
 * @returns 已结束返回 true
 */
const isFinishedTask = (task: DownloadTaskInfo): boolean => {
  const status = task.asyncTaskRecord?.status
  return !task.asyncTaskRecord || status === 2 || status === 3
}

/**
 * 加载任务列表，并按异步任务状态分别归入「下载中 / 已完成」两个列表。
 */
const loadList = async() => {
  try {
    const res = await SfcUtils.request(downloadApi.getTaskList(props.uid, 'ALL', 1, 300))
    // 响应体为 {code, businessCode, msg, data} 信封，分页数据在 data 中
    const content = res.data.data?.content || []
    taskCollection.download = content.filter(isActiveTask)
    taskCollection.finish = content.filter(isFinishedTask)
    taskCollection.finishCount = taskCollection.finish.length
    taskCollection.downloadCount = taskCollection.download.length
  } catch {
    // 忽略加载错误
  }
}

/**
 * 中断（取消）指定下载任务。
 * @param id 下载任务id
 */
const interruptTask = async(id: IdType) => {
  const name = taskCollection.download.find(e => e.id == id)?.name
  await SfcUtils.loadingDialogTask({ msg: '处理中...' }, async _ => {
    await SfcUtils.request(downloadApi.interruptTask(props.uid, id))
    // 给后端一点时间落库状态，再刷新列表
    await SfcUtils.sleep(500)
    await loadList()
  })
  SfcUtils.snackbar(`已取消文件${name}的下载`)
}

loadList()
const timer = setInterval(loadList, 5000)

onUnmounted(() => {
  clearInterval(timer)
})
</script>
