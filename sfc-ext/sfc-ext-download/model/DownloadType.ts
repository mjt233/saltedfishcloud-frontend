/**
 * 下载类型与能力声明模型。
 *
 * 对应后端 `sfc-download-service` 的 `DownloadType` 枚举与 `DownloadCapability`：
 * - 类型编码由 `GET /capabilities` 下发，创建任务时必须原样回传到请求体的 `type` 字段；
 * - 各类型的专属参数由 `options[]`（后端 `ConfigNode` 的精简子集）描述，前端据此动态渲染表单。
 */

/**
 * 下载类型编码，与后端 `DownloadType` 枚举的 {@code code}（枚举名）一致。
 */
export type DownloadTypeCode = 'HTTP' | 'GIT' | 'MAGNET' | 'TORRENT' | 'ED2K'

/**
 * 类型专属选项的输入控件类型。
 *
 * 后端目前只会下发 `text` / `textarea` / `switch`，其余取值按「未支持的控件」兜底展示，
 * 因此这里保留 `string` 以兼容后端后续扩展。
 */
export type DownloadOptionInputType = 'text' | 'textarea' | 'switch' | string

/**
 * 下载类型专属选项的元数据（`GET /capabilities` 响应里 `options[]` 的元素）。
 *
 * 后端把每个选项序列化为 `ConfigNode`，本接口只声明创建表单实际用得到的字段，
 * 其余字段（`value` / `originValue` / `nodes` / `template` 等）在能力声明中不会下发。
 */
export interface DownloadOptionMeta {
  /** 选项键名，提交时作为请求体 `options` 对象的键 */
  name: string

  /** 选项展示名 */
  title: string

  /** 输入控件类型：`text`（文本）/ `textarea`（多行 JSON 文本）/ `switch`（开关） */
  inputType: DownloadOptionInputType

  /** 说明文案；后端无说明时不输出该字段 */
  describe?: string

  /** 字符串形式的默认值（如 `"0"`、`"false"`），需要按 `inputType` 转换后使用 */
  defaultValue?: string

  /** 展示顺序；后端把 long 序列化为字符串，需要按数值升序解析 */
  sort?: number | string

  /** 是否打码显示（凭证类选项如 `gitToken` 为 true） */
  mask?: boolean

  /** 是否必填（当前后端所有选项均为 false） */
  required?: boolean

  /** 是否只读 */
  readonly?: boolean

  /** 是否禁用 */
  disabled?: boolean

  /** 是否在菜单中隐藏 */
  hide?: boolean
}

/**
 * 单个下载类型的能力声明（`GET /capabilities` 响应 `data[]` 的元素）。
 */
export interface DownloadCapability {
  /** 下载类型编码，创建任务时原样回传 */
  type: DownloadTypeCode

  /** 展示名（如「HTTP/HTTPS」「Git 克隆」） */
  name: string

  /** 承载该类型的引擎标识：`http` / `git` / `aria2` / `ed2k`；仅用于诊断，不参与类型判断 */
  engineId: string

  /** 当前是否可用；为 false 时不允许用户选中并提交 */
  available: boolean

  /** 不可用原因（可直接展示）；可用时为 null */
  reason?: string | null

  /** 该类型支持的选项元数据，无专属选项时为空数组 */
  options: DownloadOptionMeta[]
}
