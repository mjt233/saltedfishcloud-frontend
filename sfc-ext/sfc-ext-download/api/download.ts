import type { CommonRequest, IdType } from 'sfc-common/model'
import type {
  DownloadCapability,
  DownloadTaskInfo,
  DownloadTypeCode,
  ProxyInfo
} from '../model'

/**
 * 任务状态筛选类型（与后端 `TaskType` 枚举取值一致）。
 *
 * 注意：这是**状态筛选**，与创建任务请求体里的下载类型 `type`（{@link DownloadTypeCode}）
 * 同名但语义完全不同，不要混用。
 */
export type DownloadTaskStatusFilter = 'DOWNLOADING' | 'FINISH' | 'FAILED' | 'ALL'

/**
 * 下载请求使用的 HTTP 方法（仅 HTTP 类型下载生效）。
 */
export type RequestMethod = 'GET' | 'POST'

/**
 * 下载任务创建选项（与后端 `DownloadTaskParams` 对齐）。
 *
 * 后端 `type` 为必填项（缺失会因 Bean Validation 失败返回 HTTP 422），
 * 不再根据地址自动识别类型；自动选型请先调用 {@link downloadApi.detectType}。
 */
export interface DownloadTaskCreateOpt {
  /** 下载类型编码（必填，后端大小写不敏感） */
  type: DownloadTypeCode

  /**
   * 下载来源地址。
   *
   * 含义随 `type` 变化：HTTP 直链、Git 仓库地址、磁力链、ed2k 链接、`.torrent` 文件地址；
   * `TORRENT` 且使用 `torrentBase64` 时可以为空。
   */
  url?: string

  /** 保存到哪个用户的网盘（`0` 表示公共网盘，仅管理员可写） */
  uid: IdType

  /** 保存目录（网盘路径，不能为空） */
  savePath: string

  /** 类型专属参数，键名见后端 `DownloadOptionKeys`（如 `gitBranch`、`aria2Options`） */
  options?: Record<string, unknown>

  /** Base64 编码的 `.torrent` 内容（仅 `TORRENT` 使用，与 `url` 二选一） */
  torrentBase64?: string

  /**
   * 代理名称（**不是地址**；在 core 的代理配置中维护，服务端按名称解析并快照）。
   *
   * 对 `HTTP` / `MAGNET` / `TORRENT` 与 `GIT`（HTTP(S) 克隆与 SSH 克隆均支持 HTTP / SOCKS 代理）生效；
   * `git://` 协议地址不支持代理，携带会被后端拒绝（400）。
   */
  proxy?: string

  /**
   * SSH 凭据 id（**顶层字段**，不是 `options` 键）。
   *
   * 仅 `type=GIT` 且地址为 SSH（`ssh://[user@]host[:port]/path` 或 SCP 风格 `user@host:path`）时使用且必填；
   * 非 SSH 地址不得携带（后端返回 400）。后端 `Long` 统一序列化为字符串，这里接受 `number | string`。
   */
  sshCredentialId?: IdType

  /** 附加请求头，仅 `HTTP` 类型使用；同名时覆盖默认 User-Agent */
  headers?: Record<string, string>

  /** 发起下载请求使用的 HTTP 方法，仅 `HTTP` 类型使用，后端默认 GET */
  method?: RequestMethod

  /** 连接超时时间（毫秒），仅 `HTTP` 类型使用，后端默认 10000 */
  connectTimeout?: number

  /** 读取超时时间（毫秒），仅 `HTTP` 类型使用，后端默认 60000 */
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
 *
 * 该常量同时被 SSH 凭据等子接口模块复用，故对外导出；调用方不要自行再拼接 `/api`。
 */
export const downloadServiceBase = '/service/sfc-download-service'

/**
 * 下载任务接口前缀（相对 axios 的 baseURL `/api`），
 * 即最终请求 `POST /api/service/sfc-download-service/task/download`。
 */
const prefix = `${downloadServiceBase}/task/download`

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
   * @param type 任务状态筛选（不是下载类型）
   * @param page 页码，从1开始
   * @param size 每页大小，后端限制 5~400（当前页面一次拉取 300 条供本地筛选）
   */
  getTaskList(uid: IdType, type: DownloadTaskStatusFilter, page = 1, size = 10): CommonRequest<SfcPageInfo<DownloadTaskInfo>> {
    return {
      url: prefix,
      params: { uid, page, size, type }
    }
  },

  /**
   * 查询本实例支持的下载类型与当前可用性。
   *
   * 未登录时后端返回信封 `code=401`（HTTP 仍为 200），由全局 axios 拦截器 reject。
   * @param refresh 是否强制刷新服务端的统一配置快照（配置默认 5 秒缓存）
   */
  getCapabilities(refresh = false): CommonRequest<DownloadCapability[]> {
    return {
      url: `${prefix}/capabilities`,
      // 仅需要刷新时才携带该参数，避免无意义的查询串
      params: refresh ? { refresh: true } : undefined
    }
  },

  /**
   * 按下载地址推断下载类型（纯语法判断，不判断引擎是否可用）。
   *
   * 无法识别时后端返回 `data=null`（仍为 `code=200`），这**不是错误**，
   * 前端应保持当前选择、不要弹错误提示。
   * @param url 下载地址；可以为空（为空时后端直接返回 null）
   */
  detectType(url: string): CommonRequest<DownloadTypeCode | null> {
    return {
      url: `${prefix}/detect-type`,
      // axios 会对查询参数做 URL 编码，这里直接传原始地址
      params: { url }
    }
  },

  /**
   * 创建一个下载任务。
   * @param opt 任务选项（`type` 必填）
   */
  create(opt: DownloadTaskCreateOpt): CommonRequest<IdType> {
    // 复制一份再加工，避免修改调用方传入的对象
    const data: DownloadTaskCreateOpt = { ...opt }
    // 归一化路径中的重复斜杠（后端校验保存路径是否存在，多余斜杠会被判为无效路径）
    data.savePath = (data.savePath || '/').replace(/\/\/+/g, '/')
    if (data.url) {
      data.url = data.url.trim()
      // 磁力链 / ed2k 链接里的百分号编码属于链接本身，解码会破坏原文，因此只对普通地址解码
      if (data.type !== 'MAGNET' && data.type !== 'ED2K') {
        try {
          data.url = decodeURIComponent(data.url)
        } catch {
          // 忽略解码错误，按原始 URL 提交
        }
      }
    }
    return {
      method: 'POST',
      url: prefix,
      headers: { 'Content-Type': 'application/json;charset=utf8' },
      data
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
