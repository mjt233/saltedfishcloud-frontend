import type { IdType } from 'sfc-common/model'
import type { DownloadTypeCode } from './DownloadType'

/**
 * 下载任务信息。
 *
 * 注意：后端把 `long` / `Long` 字段统一序列化为 JSON 字符串（雪花 id、文件大小、速度等），
 * 因此 id 类与数值类字段的类型为 `number | string`，参与计算前需要用 `Number()` 归一化。
 */
export interface DownloadTaskInfo {
  /** 任务id（雪花id，JSON 中为字符串） */
  id: IdType

  /** 任务所属用户id */
  uid: IdType

  /** 下载类型编码（创建任务时提交的值）；升级前创建的历史任务该字段为 null */
  type?: DownloadTypeCode | null

  /** 下载url */
  url: string

  /** 使用的代理名称（为空表示直连） */
  proxy?: string

  /** 任务消息（失败原因等） */
  message?: string

  /** 已完成的量（字节，JSON 中为字符串） */
  loaded: number | string

  /** 任务总量（字节，JSON 中为字符串；未知时可能为 0） */
  size: number | string

  /** 速度：每秒钟处理的量（字节/秒，JSON 中为字符串） */
  speed: number | string

  /** 文件名（下载过程中可能为空） */
  name?: string

  /** 保存位置（网盘目录路径） */
  savePath: string

  /** 创建日期 */
  createdAt: Date | string

  /** 完成日期 */
  finishAt?: Date | string

  /** 创建人 uid（与资源归属人 uid 可能因管理员代操作而不同） */
  createdBy?: IdType

  /** 关联的异步任务id（提交成功后才有值） */
  taskId?: IdType | null

  /** 本服务维护的异步任务状态镜像，取值见 {@link AsyncTaskRef.status} */
  status?: number

  /** 关联的异步任务信息（列表接口必返回） */
  asyncTaskRecord?: AsyncTaskRef | null
}

/**
 * 下载任务关联的异步任务快照。
 */
export interface AsyncTaskRef {
  /** 异步任务id（尚未提交成功时可能为 null） */
  id: IdType | null

  /** 异步任务状态：0 等待中、1 执行中、2 完成、3 失败、4 取消、5 离线 */
  status: number
}

/**
 * 代理信息（来自 core 的代理配置，对应后端 `SfcProxyInfo`）。
 */
export interface ProxyInfo {
  /** 代理节点id */
  id: IdType

  /** 代理节点名称（创建下载任务时按名称指定） */
  name: string

  /** 代理类型：HTTP / SOCKS */
  type: string

  /** 代理服务器地址（不含协议前缀与端口） */
  address: string

  /** 代理服务器端口 */
  port: number
}
