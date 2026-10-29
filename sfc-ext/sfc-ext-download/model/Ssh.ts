import type { IdType } from 'sfc-common/model'

/**
 * SSH 凭据认证方式。
 *
 * 与后端 `SshCredentialAuthType` 枚举的枚举名一致：
 * - `PRIVATE_KEY`：私钥认证（可带口令；仓库地址未携带用户名时需在凭据中配置 `username`）；
 * - `PASSWORD`：密码认证（用户名与密码均为必填）。
 */
export type SshCredentialAuthType = 'PRIVATE_KEY' | 'PASSWORD'

/**
 * SSH 凭据信息（对应后端 `SshCredentialVO`，凭据列表 / 新增接口的响应项）。
 *
 * 出于安全考虑，接口只返回元信息与指纹，**不会回显**私钥 / 口令 / 密码，
 * 前端也不应尝试从任何接口获取这些内容。
 */
export interface SshCredentialVO {
  /**
   * 凭据 id。
   *
   * 后端把 `Long` 统一序列化为字符串，因此运行时实际是字符串，不要用 `=== 0` 这类严格比较。
   */
  id: IdType

  /** 用户可见的凭据名称（允许重名，后端限制 ≤128 字符） */
  name: string

  /** 认证方式；决定新增表单需要填写私钥还是密码 */
  authType: SshCredentialAuthType

  /** SSH 登录用户名；私钥方式且仓库地址自带用户名时可为空（`null` 或缺省） */
  username?: string | null

  /** 凭据指纹（`SHA256:...` 形式，便于区分同名凭据）；密码方式为空 */
  fingerprint?: string | null

  /** 创建时间（后端为 ISO-8601 字符串，如 `2026-10-28T12:55:35.825Z`） */
  createAt?: string | Date | null
}

/**
 * 新增 SSH 凭据的请求参数（对应后端 `SshCredentialCreateParam`）。
 *
 * 本服务**没有编辑接口**：需要修改凭据时只能删除后重新新增。
 */
export interface SshCredentialCreateParam {
  /** 凭据名称（必填，≤128 字符，允许与已有凭据重名） */
  name: string

  /** 认证方式（必填） */
  authType: SshCredentialAuthType

  /** SSH 登录用户名；私钥方式下仓库地址未带用户名时必填，密码方式必填 */
  username?: string

  /** 私钥内容（OpenSSH 或 PEM 格式，≤32KB；`PRIVATE_KEY` 时必填） */
  privateKey?: string

  /**
   * 加密私钥的口令（`PRIVATE_KEY` 可选；**不要 trim**，需原样提交）。
   *
   * 前端只用于提交，不要回显历史值。
   */
  passphrase?: string

  /**
   * 登录密码（`PASSWORD` 时必填；**不要 trim**，需原样提交）。
   *
   * 前端只用于提交，不要回显历史值。
   */
  password?: string
}

/**
 * SSH 主机信任记录（对应后端 `SshHostKeyVO`）。
 *
 * 主机密钥采用 TOFU（首次使用即信任）策略：首次连接未知主机时自动信任并记录；
 * 若主机密钥变更导致指纹不一致，克隆会失败，需管理员删除该主机的旧记录后重新信任。
 */
export interface SshHostKeyVO {
  /** 记录 id（后端 `Long` 统一序列化为字符串） */
  id: IdType

  /** 连接地址：`host` 或 `host:port`（如 `github.com`、`git.example.com:2222`） */
  connectAddress: string

  /** 主机密钥算法类型（如 `ssh-ed25519`、`ssh-rsa`） */
  keyType: string

  /** 主机公钥内容（OpenSSH 单行格式，含算法前缀） */
  publicKey: string

  /** 主机密钥指纹（`SHA256:...`） */
  fingerprint: string

  /** 首次信任该主机的用户 id（后端 `Long` 统一序列化为字符串；可能为 `null`） */
  uid?: IdType | null

  /** 首次信任时间（后端为 ISO-8601 字符串） */
  createAt?: string | Date | null
}

/**
 * 凭据管理界面的页签定义（来自后端 config `params.sections[]`）。
 *
 * 后端当前固定下发两个页签：`credentials`（我的 SSH 凭据）与 `hostKeys`（SSH 主机信任记录）。
 */
export interface SshCredentialManagerSection {
  /** 页签标识（后端固定为 `credentials` / `hostKeys`，前端据此渲染对应内容） */
  key: string

  /** 页签标题（如「我的 SSH 凭据」「SSH 主机信任记录」） */
  title: string

  /** 是否仅管理员可见 / 可操作（`hostKeys` 页签为 `true`） */
  adminOnly?: boolean
}

/**
 * 凭据管理组件的配置参数（来自后端 `config-properties.json` 的 `params`）。
 *
 * 用于后台「插件配置 → 离线下载 → SSH 凭据管理」（`inputType=template`，
 * 组件名 `download-ssh-credential-manager`），并可与下载页的凭据管理入口复用同一套界面。
 */
export interface SshCredentialManagerParams {
  /**
   * 凭据接口基址（后端下发的路径已含网关前缀，形如
   * `/api/service/sfc-download-service/task/download/ssh-credential`）。
   *
   * 使用前需剥离开头的 `/api`（项目 axios baseURL 已是 `/api`），
   * 见 `api/ssh.ts` 的 `resolveApiPath`；缺省时使用 `DEFAULT_SSH_CREDENTIAL_API`。
   */
  credentialApi?: string

  /**
   * 主机信任记录接口基址（同样已含网关前缀，形如
   * `/api/service/sfc-download-service/task/download/ssh-host-key`）。
   *
   * 缺省时使用 `DEFAULT_SSH_HOST_KEY_API`。
   */
  hostKeyApi?: string

  /** 允许选择的认证方式列表（`PRIVATE_KEY` / `PASSWORD`），缺省时两种都支持 */
  authTypes?: SshCredentialAuthType[]

  /** 新增表单的默认认证方式，缺省为 `PRIVATE_KEY`（私钥） */
  defaultAuthType?: SshCredentialAuthType

  /** 是否支持编辑凭据（后端恒为 `false`：无编辑接口，只能删除后新增） */
  supportsUpdate?: boolean

  /** 主机信任记录是否仅管理员可见 / 可操作（后端恒为 `true`） */
  hostKeyAdminOnly?: boolean

  /** 页签定义（`{key, title, adminOnly}`），缺省时按内置的两个页签渲染 */
  sections?: SshCredentialManagerSection[]

  /** 对接文档相对仓库路径，便于组件内展示「查看文档」链接 */
  doc?: string
}
