<template>
  <div ref="thisRef" class="download-task-manager d-flex flex-column">
    <!-- 顶部页签（仅管理员可见，普通用户只能看自己的下载） -->
    <v-tabs
      v-if="isAdmin"
      v-model="activeTab"
      color="primary"
      @update:model-value="onTabChange"
    >
      <v-tab value="my">
        我的下载
      </v-tab>
      <v-tab value="public">
        公共下载
      </v-tab>
    </v-tabs>

    <div class="d-flex align-center px-4 py-2 flex-wrap">
      <!-- 创建任务按钮 (宽屏) -->
      <v-btn
        v-if="!isMobile"
        color="primary"
        class="mr-4"
        @click="openCreate"
      >
        <v-icon left>
          mdi-plus
        </v-icon>
        创建任务
      </v-btn>

      <!-- SSH 凭据管理入口：所有登录用户可管理自己的 SSH 克隆凭据，移动端同样可见 -->
      <v-btn
        color="primary"
        variant="tonal"
        class="mr-4"
        prepend-icon="mdi-key-chain"
        @click="openSshCredentialManager"
      >
        SSH 凭据
      </v-btn>

      <!-- 状态筛选 -->
      <v-chip-group
        v-model="statusFilter"
        mandatory
        @update:model-value="loadList"
      >
        <v-chip
          v-for="status in statusOptions"
          :key="status.value"
          :value="status.value"
          :color="statusFilter === status.value ? 'primary' : undefined"
        >
          {{ status.label }}
        </v-chip>
      </v-chip-group>
    </div>

    <!-- 任务列表容器 -->
    <div ref="taskListContainerRef" class="task-list-container flex-grow-1 overflow-y-auto px-4 pb-4">
      <template v-if="listLoading">
        <v-skeleton-loader v-for="i in 3" :key="i" type="list-item-avatar-three-line" />
      </template>
      <template v-else-if="taskList.length === 0">
        <div class="d-flex justify-center align-center py-8 text-grey">
          暂无下载任务
        </div>
      </template>
      <v-virtual-scroll
        v-else
        :items="taskList"
        :height="targetHeight"
        :item-height="TASK_ITEM_TOTAL_HEIGHT"
        item-key="id"
      >
        <template #default="{ item }">
          <!-- 行高由 wrapper 固定：组件 132px + 上下间距 8px * 2 = 148px -->
          <div class="task-item-wrapper" :style="{ height: `${TASK_ITEM_TOTAL_HEIGHT}px` }">
            <v-sheet elevation="1" rounded>
              <download-task-item
                :item="item"
                @cancel="onCancelTask"
              />
            </v-sheet>
          </div>
        </template>
      </v-virtual-scroll>
    </div>

    <!-- 悬浮创建按钮 (窄屏) -->
    <v-btn
      v-if="isMobile"
      color="primary"
      icon="mdi-plus"
      position="fixed"
      location="bottom right"
      style="bottom: 80px; right: 16px; z-index: 10"
      @click="openCreate"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import type { IdType } from 'sfc-common/model'
import type { DownloadTaskInfo } from '../model'
import type { DownloadTaskStatusFilter } from '../api'
import { downloadApi } from '../api'
import DownloadTaskItem from './DownloadTaskItem.vue'
import { DownloadTaskService } from '../service/DownloadTaskService'
import { SshCredentialService } from '../service/SshCredentialService'
import { useAutoComputeHeight } from 'sfc-common'
import { isTaskInProgress } from '../utils/downloadType'
import { toErrorMessage } from '../utils/error'

const SfcUtils = window.SfcUtils

/**
 * 单个任务在虚拟滚动中的总行高（px）。
 *
 * DownloadTaskItem 固定高度 132px，列表项外层上下各留 8px 间距（由 .task-item-wrapper 的 padding 提供），
 * 合计 132 + 8 * 2 = 148。修改 DownloadTaskItem 的 ITEM_HEIGHT 时必须同步修改这里，否则虚拟滚动会错位。
 */
const TASK_ITEM_TOTAL_HEIGHT = 148

/**
 * 下载任务管理组件 Props
 */
const props = defineProps({
  /** 要管理下载任务的用户id，不传时使用当前登录用户 */
  uid: {
    type: [String, Number],
    default: undefined
  }
})

const thisRef = ref<HTMLElement>()
const isMobile = ref(false)
const isAdmin = ref(false)
const activeTab = ref<'my' | 'public'>('my')
const statusFilter = ref<DownloadTaskStatusFilter>('ALL')

/** 状态筛选选项（ALL / 进行中 / 已完成 / 已失败） */
const statusOptions: { value: DownloadTaskStatusFilter, label: string }[] = [
  { value: 'ALL', label: '全部' },
  { value: 'DOWNLOADING', label: '进行中' },
  { value: 'FINISH', label: '已完成' },
  { value: 'FAILED', label: '已失败' }
]

const taskList = ref<DownloadTaskInfo[]>([])
const listLoading = ref(false)
const taskListContainerRef = ref<HTMLElement>()

const { targetHeight } = useAutoComputeHeight({
  autoComputeHeight: true,
  computeTarget: () => taskListContainerRef.value as HTMLElement,
  observeTarget: document.body,
  offset: -16
})

/** 2 秒自动刷新定时器（仅后台静默刷新，不影响交互） */
let autoRefreshTimer: ReturnType<typeof setInterval> | null = null

/**
 * 获取当前登录用户信息
 */
const getSessionUser = () => {
  return window.getContext().session.value.user
}

/**
 * 获取当前查询使用的 uid。
 * @returns 「公共下载」页签返回 0（公共网盘），否则返回组件传入的 uid 或当前登录用户 id
 */
const getQueryUid = (): IdType => {
  if (activeTab.value === 'public') {
    return 0
  }
  return props.uid ?? getSessionUser().id
}

/**
 * 请求任务列表，并按当前筛选条件排序。
 * @returns 任务列表；「全部」筛选时把等待/运行中的任务排在前面
 */
const fetchTaskList = async(): Promise<DownloadTaskInfo[]> => {
  const res = await SfcUtils.request(downloadApi.getTaskList(getQueryUid(), statusFilter.value, 1, 300))
  // 响应体为 {code, businessCode, msg, data} 信封，分页数据在 data 中
  const list = res.data.data?.content || []

  // 如果是全部筛选，则把"进行中"任务排到前面
  if (statusFilter.value === 'ALL') {
    return list.slice().sort((a: DownloadTaskInfo, b: DownloadTaskInfo) => {
      const ia = isTaskInProgress(a) ? 0 : 1
      const ib = isTaskInProgress(b) ? 0 : 1
      return ia - ib
    })
  }
  return list
}

/**
 * 手动加载任务列表（显示骨架屏，失败时提示错误原因）。
 */
const loadList = async() => {
  try {
    listLoading.value = true
    taskList.value = await fetchTaskList()
  } catch (err) {
    console.error(err)
    // 手动触发的加载失败必须让用户感知，并展示后端返回的原因
    SfcUtils.snackbar(toErrorMessage(err, '获取下载任务列表失败'))
  } finally {
    listLoading.value = false
  }
}

/**
 * 页签切换时重置筛选条件并重新加载
 */
const onTabChange = () => {
  statusFilter.value = 'ALL'
  loadList()
}

/**
 * 后台自动加载（用于刷新速度、进度等），不带有 loading 效果，失败时静默忽略。
 */
let isAutoLoading = false
const autoLoadList = async() => {
  if (isAutoLoading) return
  try {
    isAutoLoading = true
    taskList.value = await fetchTaskList()
  } catch {
    // 静默忽略后台刷新错误，避免每 2 秒弹一次提示
  } finally {
    isAutoLoading = false
  }
}

/**
 * 取消任务。
 * @param taskId 下载任务id
 */
const onCancelTask = async(taskId: IdType) => {
  try {
    await SfcUtils.loadingDialogTask({ msg: '正在取消任务...' }, async() => {
      await SfcUtils.request(downloadApi.interruptTask(getQueryUid(), taskId))
      // 给后端一点时间落库状态，再刷新列表
      await SfcUtils.sleep(500)
    })
    SfcUtils.snackbar('已取消任务')
    await loadList()
  } catch (err) {
    // 取消失败多为后端业务校验未通过（如任务已结束），直接展示后端返回的 msg
    SfcUtils.snackbar(toErrorMessage(err, '取消任务失败'))
  }
}

/**
 * 打开创建任务对话框
 */
const openCreate = () => {
  const uid = getQueryUid()
  // 使用 DownloadTaskService 打开创建对话框，创建成功后刷新列表
  DownloadTaskService.openCreateTask(uid, '/', false, loadList)
}

/**
 * 打开 SSH 凭据管理弹窗。
 *
 * 所有登录用户都可以管理自己的 SSH 克隆凭据；弹窗内的「SSH 主机信任记录」页签
 * 由组件按管理员身份控制，无需在入口处再做判断。凭据变更不影响任务列表数据，关闭后无需刷新。
 */
const openSshCredentialManager = () => {
  void SshCredentialService.openManagerDialog()
}

onMounted(() => {
  const user = getSessionUser()
  isAdmin.value = user?.role === 'admin'
  if (!isAdmin.value) {
    activeTab.value = 'my'
  }
  loadList()
  // 每 2 秒静默刷新一次，保证进度/速度实时
  autoRefreshTimer = setInterval(autoLoadList, 2000)
})

onUnmounted(() => {
  if (autoRefreshTimer) {
    clearInterval(autoRefreshTimer)
  }
})
</script>

<style scoped>
.download-task-manager {
  background-color: var(--v-theme-surface);
}
.task-list-container {
  min-height: 200px;
}
.task-item-wrapper {
  /* 上下各 8px 间距计入固定行高 148px：固定高度 + 内边距不会被虚拟滚动的行高测量忽略 */
  padding: 8px 4px;
  box-sizing: border-box;
}
</style>
