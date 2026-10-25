import type { CommonRequest, IdType } from 'sfc-common/model'
import type { DownloadTaskInfo, ProxyInfo } from '../model'

/**
 * 任务筛选类型（与后端 `TaskType` 枚举取值一致）。
 */
export type TaskType = 'DOWNLOADING' | 'FINISH' | 'FAILED' | 'ALL'

/**
 * 下载请求使用的 HTTP 方法。
 */
export type RequestMethod = 'GET' | 'POST'

/**
 * 下载任务创建选项（与后端 `DownloadTaskParams` 对齐）。
 */
export interface DownloadTaskCreateOpt {
  /** 文件URL */
  url: string

  /** 文件保存路径（网盘目录，不能为空） */
  savePath: string

  /** 保存路径所属用户id（公共网盘 uid=0，仅管理员可写入） */
  uid: IdType

  /** 请求方法 */
  method: RequestMethod

  /** 代理名称（来自 core 的代理配置；为空表示直连） */
  proxy?: string

  /** 额外请求头（会与后端默认 User-Agent 合并） */
  headers?: { [anyHeader: string]: string }

  /** 连接超时时间（毫秒），后端默认 10000 */
  connectTimeout?: number

  /** 读取超时时间（毫秒），后端默认 60000 */
  readTimeout?: number
}

/**
 * 标准分页响应，对应后端 `SfcPageInfo`（`{content, totalCount, totalPage}`）。
 *
 * 注意：后端把 `long` 统一序列化为字符串，因此 `totalCount` / `totalPage` 可能是字符串。
 */
export interface SfcPageInfo<T> {
  /** 当前页数据 */
  content: T[]

  /** 满足条件的总记录数（整个查询的总数，不是当前页数量） */
  totalCount: number | string

  /** 总页数 */
  totalPage: number | string
}

/**
 * 离线下载微服务经网关访问时的服务基址。
 *
 * 网关动态路由规则：`/api/service/{serviceId}/{remaining}` 会被剥离前缀后转发到服务实例的
 * `/api/{remaining}`。主模块 axios 实例的 baseURL 已经是 `/api`，因此这里不要再重复携带 `/api`。
 */
const serviceBase = '/service/sfc-download-service'

/**
 * 下载任务接口前缀（相对 axios 的 baseURL `/api`），
 * 即最终请求 `POST /api/service/sfc-download-service/task/download`。
 */
const prefix = `${serviceBase}/task/download`

/**
 * 下载任务相关 API。
 */
const downloadApi = {
  /** 接口前缀（相对 axios baseURL，不含 `/api`） */
  prefix,

  /**
   * 中断（取消）一个下载中的任务。
   * @param uid 用户ID（仅为兼容旧调用保留，服务端已忽略该参数）
   * @param taskId 任务ID
   */
  interruptTask(uid: IdType, taskId: IdType): CommonRequest<null> {
    return {
      url: prefix,
      method: 'delete',
      params: { uid, taskId }
    }
  },

  /**
   * 获取任务列表（包括下载中与已完成的）。
   * @param uid 用户ID
   * @param type 任务类型筛选
   * @param page 页码，从1开始
   * @param size 每页大小，后端限制 5~400（当前页面一次拉取 300 条供本地筛选）
   */
  getTaskList(uid: IdType, type: TaskType, page = 1, size = 10): CommonRequest<SfcPageInfo<DownloadTaskInfo>> {
    return {
      url: prefix,
      params: { uid, page, size, type }
    }
  },

  /**
   * 创建一个下载任务。
   * @param opt 任务选项
   */
  create(opt: DownloadTaskCreateOpt): CommonRequest<IdType> {
    // 兜底默认值：后端要求 method 与 savePath 非空
    if (!opt.method) { opt.method = 'GET' }
    if (!opt.savePath) { opt.savePath = '/' }
    // 归一化路径中的重复斜杠
    opt.savePath = opt.savePath.replace(/\/\/+/g, '/')
    // 解码 URL 路径
    try {
      opt.url = decodeURIComponent(opt.url)
    } catch {
      // 忽略解码错误，按原始 URL 提交
    }
    return {
      method: 'POST',
      url: prefix,
      headers: { 'Content-Type': 'application/json;charset=utf8' },
      data: opt
    }
  },

  /**
   * 获取当前登录用户可用的代理列表（公共代理 + 本人代理，由 core 判定可见范围）。
   */
  getProxy(): CommonRequest<ProxyInfo[]> {
    return {
      url: `${prefix}/proxy`
    }
  }
}

export default downloadApi
