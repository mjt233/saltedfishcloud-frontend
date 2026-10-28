/**
 * 下载类型、任务状态相关的展示工具。
 *
 * 集中维护「类型编码 → 展示名/图标/颜色」与「状态数值 → 文案/颜色」的映射，
 * 避免任务列表、创建表单等多处重复硬编码；同时对后端以字符串下发的数值字段做归一化。
 */
import type { DownloadTaskInfo, DownloadTypeCode } from '../model'
import { StringFormatter } from 'sfc-common'

/**
 * 下载类型的展示元数据。
 */
export interface DownloadTypeDisplayMeta {
  /** 展示名 */
  label: string

  /** MDI 图标名 */
  icon: string

  /** 展示颜色（Vuetify 主题色名） */
  color: string
}

/**
 * 未知类型的展示元数据。
 *
 * 升级前创建的下载任务 `type` 为 null，展示该类通用标签而不是报错。
 */
export const UNKNOWN_TYPE_META: DownloadTypeDisplayMeta = {
  label: '未知类型',
  icon: 'mdi-help-circle-outline',
  color: 'grey'
}

/**
 * 下载类型编码 → 展示元数据。
 */
export const DOWNLOAD_TYPE_META: Record<DownloadTypeCode, DownloadTypeDisplayMeta> = {
  HTTP: { label: 'HTTP/HTTPS', icon: 'mdi-link-variant', color: 'primary' },
  GIT: { label: 'Git 克隆', icon: 'mdi-source-branch', color: 'deep-purple' },
  MAGNET: { label: '磁力链', icon: 'mdi-magnet', color: 'teal' },
  TORRENT: { label: '种子', icon: 'mdi-file-download-outline', color: 'indigo' },
  ED2K: { label: 'ed2k', icon: 'mdi-donkey', color: 'brown' }
}

/**
 * 获取下载类型的展示元数据。
 * @param type 下载类型编码；允许为 null/undefined（历史任务记录）或后端新增的未知编码
 * @returns 展示元数据，无法识别时返回 {@link UNKNOWN_TYPE_META}
 */
export function getDownloadTypeMeta(type?: string | null): DownloadTypeDisplayMeta {
  if (!type) {
    return UNKNOWN_TYPE_META
  }
  return DOWNLOAD_TYPE_META[type as DownloadTypeCode] || UNKNOWN_TYPE_META
}

/**
 * 异步任务状态文案（与后端 `asyncTaskRecord.status` 取值一致）。
 *
 * 0 等待、1 运行、2 完成、3 失败、4 取消、5 离线。
 */
export const TASK_STATUS_TEXT: Record<number, string> = {
  0: '等待中',
  1: '进行中',
  2: '已完成',
  3: '已失败',
  4: '已取消',
  5: '已离线'
}

/**
 * 判断数值是否有效（排除 NaN 与 Infinity）。
 * @param value 待判断的数值
 * @returns 是有限数值返回 true
 */
function isValidNumber(value: number): boolean {
  return Number.isFinite(value)
}

/**
 * 把后端以字符串下发的数值字段归一化为 number。
 * @param value 原始值（可能是 number、数字字符串、null 或 undefined）
 * @returns 归一化后的数值；无法解析时返回 NaN
 */
export function toNumber(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === '') {
    return 0
  }
  return Number(value)
}

/**
 * 获取任务的状态值。
 *
 * 列表接口同时下发 `asyncTaskRecord.status`（与 core 校准后的状态）与 `status`（本服务镜像），
 * 优先使用前者，缺失时回退到后者；都没有时返回 undefined。
 * @param task 下载任务
 * @returns 状态数值，无法确定时返回 undefined
 */
export function getTaskStatus(task: DownloadTaskInfo): number | undefined {
  const recordStatus = task.asyncTaskRecord?.status
  if (recordStatus !== null && recordStatus !== undefined) {
    return recordStatus
  }
  return task.status ?? undefined
}

/**
 * 判断任务是否处于「等待中 / 进行中」（仅该状态下才允许取消）。
 * @param task 下载任务
 * @returns 处于等待或执行中返回 true
 */
export function isTaskInProgress(task: DownloadTaskInfo): boolean {
  const status = getTaskStatus(task)
  return status === 0 || status === 1
}

/**
 * 获取任务状态的展示文案。
 * @param status 状态数值
 * @returns 可读文案，未知状态返回「未知」
 */
export function getTaskStatusText(status?: number): string {
  if (status === null || status === undefined) {
    return '未知'
  }
  return TASK_STATUS_TEXT[status] || '未知'
}

/**
 * 获取任务状态对应的展示颜色（Vuetify 主题色名）。
 * @param status 状态数值
 * @returns 颜色名，未知状态返回 grey
 */
export function getTaskStatusColor(status?: number): string {
  switch (status) {
    case 0:
      return 'info'
    case 1:
      return 'primary'
    case 2:
      return 'success'
    case 3:
      return 'error'
    case 4:
      return 'grey'
    case 5:
      return 'warning'
    default:
      return 'grey'
  }
}

/**
 * 判断该状态是否需要展示任务的失败原因（失败 / 取消 / 离线）。
 * @param status 状态数值
 * @returns 需要展示 message 返回 true
 */
export function shouldShowTaskMessage(status?: number): boolean {
  return status === 3 || status === 4 || status === 5
}

/**
 * 格式化文件大小。
 * @param size 字节数，后端 long 以字符串下发，需要先归一化为数字
 * @returns 可读的大小文本，未知（0 或非法值）时返回「未知」
 */
export function formatSize(size: number | string | null | undefined): string {
  const value = toNumber(size)
  if (!isValidNumber(value) || value <= 0) {
    return '未知'
  }
  return StringFormatter.toSize(value)
}

/**
 * 格式化日期为 `yyyy-MM-dd HH:mm`。
 * @param date 日期或后端下发的时间字符串
 * @returns 格式化后的文本，空值返回空串
 */
export function formatDateTime(date: Date | string | null | undefined): string {
  if (!date) {
    return ''
  }
  const d = new Date(date)
  if (Number.isNaN(d.getTime())) {
    return String(date)
  }
  const pad = (v: number) => String(v).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/**
 * 计算任务进度百分比（0~100）。
 * @param task 下载任务
 * @returns 取整后的百分比；总量未知（0）时返回 0
 */
export function getTaskProgressPercent(task: DownloadTaskInfo): number {
  const size = toNumber(task.size)
  const loaded = toNumber(task.loaded)
  if (!isValidNumber(size) || size <= 0) {
    return 0
  }
  const percent = Math.floor((loaded / size) * 100)
  return Math.min(100, Math.max(0, percent))
}
