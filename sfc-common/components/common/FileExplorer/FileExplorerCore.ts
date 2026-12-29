import { getContext, type MenuGroup } from 'sfc-common/core'
import type { FileSystemHandler } from 'sfc-common/core/serivce/FileSystemHandler'
import type { FileUploadSuccessEvent, FileUploadTarget } from 'sfc-common/core/serivce/FileUploadEvent'
import { EventNameConstants } from 'sfc-common/core/constans/EventName'
import { type FileListContext, type FileInfo, type IdType, ProtocolParams } from 'sfc-common/model'
import { MethodInterceptor, StringUtils } from 'sfc-common/utils'
import { useEventBus } from 'sfc-common/composables'
import { computed, onMounted, onUnmounted, Ref } from 'vue'
import { useDocumentFocus } from 'sfc-common/composables/useDocumentFocus'

export interface ListMenuOptions {
  /**
   * 系统默认已配置的列表菜单
   */
  listMenu: MenuGroup<FileListContext>[],

  /**
   * 追加的右键菜单
   */
  appendMenu?: MenuGroup<FileListContext>[],

  /**
   * 启用的右键菜单id，若为空则表示默认全部启用。否则只启用指定的菜单id
   */
  enableMenu?: string[]

  /**
   * 停用的右键菜单id
   */
  disabledMenu?: string[]

  listContext: FileListContext
}

/**
 * 文件列表目标信息
 */
export interface FileListTarget {
  /**
   * 当前文件空间/用户 ID
   */
  uid?: IdType

  /**
   * 当前目录路径
   */
  path: string

  /**
   * 当前文件系统协议
   */
  protocol?: string
}

/**
 * 上传自动刷新选项
 */
export interface UploadAutoRefreshOptions {
  /**
   * 获取当前文件列表的目标信息
   */
  getTarget: () => FileListTarget

  /**
   * 匹配到相关上传成功后的刷新回调
   */
  onUploadSuccess: () => void | Promise<void>

  /**
   * 刷新节流延迟（毫秒），默认 300ms
   */
  delay?: number
}

/**
 * 判断当前文件列表目标是否与上传目标匹配
 * @param current 当前文件列表目标
 * @param target 上传目标
 * @returns 是否匹配
 */
function isUploadTargetMatch(current: FileListTarget, target: FileUploadTarget): boolean {
  // uid 为空时无法匹配；字符串化比较以兼容 number / string
  if (current.uid == null || target.uid == null) {
    return false
  }
  if (String(current.uid) !== String(target.uid)) {
    return false
  }
  // 协议不同则不属于同一文件系统，避免分享页等被主网盘上传事件误刷新
  if ((current.protocol || 'main') !== (target.protocol || 'main')) {
    return false
  }
  // 当前浏览路径为上传目标路径本身或其祖先目录时，需要刷新当前列表
  return StringUtils.isSameOrParentPath(current.path, target.path)
}

/**
 * 监听上传成功事件，当上传目标与当前文件列表匹配时自动执行刷新
 * @param options 自动刷新选项
 */
export function useUploadAutoRefresh(options: UploadAutoRefreshOptions) {
  const delay = options.delay ?? 300
  let pendingTarget: FileUploadTarget | undefined
  let refreshing = false
  let pendingRefresh = false
  let unmounted = false

  /**
   * 执行刷新，若当前已有刷新任务则标记待执行，避免并发刷新响应乱序覆盖
   */
  async function runRefresh() {
    if (refreshing) {
      pendingRefresh = true
      return
    }
    refreshing = true
    try {
      await options.onUploadSuccess()
    } catch (err) {
      console.error('上传完成后刷新文件列表失败', err)
    } finally {
      refreshing = false
      // 刷新期间又有新的上传成功事件且组件尚未卸载时，补执行一次刷新
      if (pendingRefresh && !unmounted) {
        pendingRefresh = false
        void runRefresh()
      }
    }
  }

  /**
   * 执行一次刷新触发，校验当前列表目标仍与最近一次上传目标匹配
   */
  function triggerRefresh() {
    if (unmounted) {
      return
    }
    const target = pendingTarget
    pendingTarget = undefined
    if (!target) {
      return
    }
    // 执行时再次校验目标，避免上传后已切换目录仍触发无意义刷新
    if (!isUploadTargetMatch(options.getTarget(), target)) {
      return
    }
    void runRefresh()
  }

  // 使用节流触发刷新：批量上传期间按固定间隔持续刷新，afterExecute 确保最后一次上传后仍会刷新
  const throttledTriggerRefresh = MethodInterceptor.createThrottleProxyFunc(triggerRefresh, {
    delay,
    afterExecute: true
  })

  /**
   * 处理上传成功事件，匹配当前列表目标后节流触发刷新
   * @param event 上传成功事件
   */
  function handleUploadSuccess(event: FileUploadSuccessEvent) {
    const current = options.getTarget()
    if (!isUploadTargetMatch(current, event.target)) {
      return
    }
    pendingTarget = event.target
    throttledTriggerRefresh()
  }

  // 通过 useEventBus 订阅上传成功事件，组件卸载时由组合函数自动清理监听
  useEventBus({
    [EventNameConstants.FILE_UPLOAD_SUCCESS]: handleUploadSuccess
  })

  onUnmounted(() => {
    unmounted = true
    pendingTarget = undefined
  })
}

/**
 * 在指定元素中监听Backspace按键，按下时触发回调
 */
export function useBackspaceGoBack({ focusRoot, onGoBack }: { focusRoot: (() => HTMLElement), onGoBack?: () => void }) {
  const { curFocusRootId, focusRootId } = useDocumentFocus({ focusRoot })
  const keyCallback = (e: KeyboardEvent) => {
    if (e.key === 'Backspace' && curFocusRootId.value.includes(focusRootId.value)) {
      onGoBack && onGoBack()
    }
  }
  onMounted(() => {
    window.addEventListener('keydown', keyCallback)
  })
  onUnmounted(() => {
    window.removeEventListener('keydown', keyCallback)
  })
}

/**
 * 创建回车键按下时触发相当于双击文件的逻辑
 */
export function useEnterAsClick({ focusRoot, selectedFile, onEnter }: { focusRoot: (() => HTMLElement), selectedFile: Ref<FileInfo[]>, onEnter?: (f: FileInfo) => void }) {
  const { curFocusRootId, focusRootId } = useDocumentFocus({ focusRoot })
  const keyCallback = (e: KeyboardEvent) => {
    if (selectedFile.value.length == 1 && e.key === 'Enter' && curFocusRootId.value.includes(focusRootId.value) && onEnter) {
      onEnter(selectedFile.value[0])
    }
  }
  onMounted(() => {
    window.addEventListener('keydown', keyCallback)
  })
  onUnmounted(() => {
    window.removeEventListener('keydown', keyCallback)
  })
}

/**
 * 创建文件列表的菜单，自动处理菜单项的启用停用过滤
 * @returns 配置后的菜单
 */
export function useListMenu({
  listMenu = [],
  appendMenu = [],
  enableMenu = [],
  disabledMenu = [],
  listContext
}: ListMenuOptions) {
  return computed(() => {
    const allMenu = listMenu.concat(appendMenu)
    const enableSet = new Set(enableMenu)
    const disabledSet = new Set(disabledMenu)
    const ret = allMenu.filter(group => !group.renderOn || group.renderOn(listContext)).map(group => {
      // 浅拷贝
      const newObj = {}
      Object.assign(newObj, group)
      return newObj as MenuGroup<FileListContext>
    })
    ret.forEach(group => {
      group.items = group.items.filter(menu => {
        // 未被停用 且 在启用范围内
        const enabledAndInRange = !disabledSet.has(menu.id + '') && (enableSet.size == 0 || enableSet.has(menu.id + ''))
        if (!enabledAndInRange) {
          return false
        }
        // 满足菜单条件
        return menu.renderOn ? menu.renderOn(listContext) : true
      })
    })
    return ret
  })
}


export interface AutoComputeHeightOptions {
  /**
   * 是否自动计算高度
   */
  autoComputeHeight: boolean

  /**
   * 要计算高度的目标元素
   */
  computeTarget: (() => HTMLElement | null | undefined) | HTMLElement | null | undefined

  /**
   * 检测高度变化的目标
   */
  observeTarget: (() => HTMLElement) | HTMLElement

  /**
   * 指定计算高度偏移
   */
  offset: number

  /**
   * 文档总高度
   */
  documentHeight?: number | (() => number)
}

export type FileViewType = 'table' | 'list' | 'grid' | 'tile'


export interface FileExplorerProps {
  /**
   * 文件列表视图类型（默认table）
   */
  fileViewType?: FileViewType

  /**
   * 文件来源协议类型。默认为网盘主文件列表 main
   * 
   * 该属性支持通过父组件的provide穿透提供，但手动为组件的props传入protocol时会优先于provide
   */
  protocol?: string

  /**
   * 目标文件资源的统一资源请求接口参数对象
   * 
   * 该属性支持通过父组件的provide穿透提供，但手动为组件的props传入protocol时会优先于provide
   */
  protocolParams?: () => ProtocolParams

  /**
   * 是否隐藏文件视图切换按钮
   */
  hideFileViewToggle?: boolean

  /** 是否隐藏工具栏操作按钮 */
  hideToolBar?: boolean

  /** 显示的根目录名称（可选） */
  rootName?: string

  /** 初始路径，默认 '/' */
  path?: string

  /** 文件系统处理器实例 */
  fileSystemHandler?: FileSystemHandler | null

  showMountIcon?: boolean

  readOnly?: boolean

  /** 自动计算文件列表高度以填充页面 */
  autoComputeHeight?: boolean

  /** 用户 id（用于识别上传任务完成时是否自动刷新） */
  uid?: number | string

  /** 文件过滤器，返回 true 的文件会被显示 */
  filter?: (file: FileInfo) => boolean

  /** 工具栏新建按钮 */
  toolButtons?: MenuGroup<FileListContext>[]

  /** 停用的右键菜单 id 列表 */
  disabledMenu?: string[]

  /** 启用的右键菜单 id 列表（为空表示全部启用） */
  enableMenu?: string[]

  /** 自动计算高度时的偏移量 */
  autoComputeHeightOffset?: number

  /** 追加的右键菜单 */
  appendMenu?: MenuGroup<FileListContext>[]

  topButtonMinWidth?: string

  /** 启用 README.md 预览，默认为false */
  previewReadme?: boolean

  /** 是否启用多选，默认为true */
  useSelect?: boolean

  /** 是否自动打开用户点击的文件，默认true */
  autoOpenFile?: boolean
}