/**
 * SSH 地址识别与展示工具。
 *
 * 判断口径与后端 `sfc-download-service` 的 `isSshGitUrl` 保持一致：
 * - `ssh://[user@]host[:port]/path`；
 * - SCP 风格 `user@host:path`；
 * - `git://host/path` 为 Git 原生协议（不支持代理）。
 *
 * 这些函数只是纯前端语法判断，用于控制表单展示（是否显示 SSH 凭据、是否禁用代理下拉），
 * 服务端仍会做最终校验，前端不要据此改写用户输入的地址。
 */
import type { SshCredentialAuthType } from '../model'

/**
 * SCP 风格 SSH 地址正则：`用户名@主机:路径`。
 *
 * 主机部分不允许包含 `:`，路径部分至少一个字符，避免误判 `user@host:` 这类残缺地址。
 */
const SCP_STYLE_SSH_PATTERN = /^[\w.\-]+@[\w.\-]+:.+$/

/**
 * 判断 Git 仓库地址是否为 SSH 形式。
 *
 * 判定规则（与后端一致）：
 * - 以 `ssh://` 开头（协议名大小写不敏感）；
 * - 或符合 SCP 风格 `user@host:path`（如 `git@github.com:owner/repo.git`）。
 *
 * 注意：`http(s)://` 与 `git://` 均为非 SSH。
 * @param url 仓库地址；允许为空串（返回 `false`）
 * @returns 是 SSH 地址返回 `true`
 */
export function isSshGitUrl(url: string): boolean {
  // 地址先去除首尾空白，避免表单粘贴带入的空格影响判断
  const target = (url || '').trim()
  if (!target) {
    return false
  }
  // 显式 ssh:// 协议
  if (/^ssh:\/\//i.test(target)) {
    return true
  }
  // SCP 风格（git@host:path）
  return SCP_STYLE_SSH_PATTERN.test(target)
}

/**
 * 判断地址是否为 Git 原生协议（`git://`）。
 *
 * `git://` 协议不支持代理，选中它时应禁用 / 隐藏代理下拉
 * （服务端会拒绝带代理的 `git://` 地址并返回 400）。
 * @param url 仓库地址；允许为空串（返回 `false`）
 * @returns 是 `git://` 地址返回 `true`
 */
export function isGitNativeUrl(url: string): boolean {
  return /^git:\/\//i.test((url || '').trim())
}

/**
 * 从 SSH 地址中解析登录用户名。
 *
 * 支持两种形式：
 * - `ssh://[user@]host[:port]/path`：用户名必须出现在第一个 `/` 之前，
 *   以免把路径中的 `@` 误判为用户名分隔符；
 * - SCP 风格 `user@host:path`。
 *
 * 地址未携带用户名时返回 `null`（此时私钥认证需要在 SSH 凭据里配置 `username`）。
 * @param url 仓库地址；允许为空串
 * @returns 用户名字符串；取不到时返回 `null`
 */
export function getSshUsername(url: string): string | null {
  const target = (url || '').trim()
  if (!target) {
    return null
  }

  // ssh:// 协议地址：userinfo 位于 `ssh://` 与主机之间
  if (/^ssh:\/\//i.test(target)) {
    const rest = target.replace(/^ssh:\/\//i, '')
    const atIndex = rest.indexOf('@')
    const slashIndex = rest.indexOf('/')
    // 只有 `@` 出现在路径起始的 `/` 之前，才是真正的 userinfo
    if (atIndex > 0 && (slashIndex === -1 || atIndex < slashIndex)) {
      const username = rest.slice(0, atIndex)
      return username || null
    }
    return null
  }

  // SCP 风格：`user@host:path`，用户名取 `@` 之前的部分
  const scpMatch = target.match(/^([\w.\-]+)@[\w.\-]+:.+$/)
  return scpMatch ? scpMatch[1] : null
}

/**
 * 判断 SSH 地址是否携带用户名。
 *
 * 用于创建 Git SSH 任务时的提前校验：地址无用户名且所选凭据也未配置用户名时，
 * 服务端会返回 400「SSH 地址未携带用户名，请在 SSH 凭据中配置用户名」。
 * @param url 仓库地址；允许为空串
 * @returns 地址中带有用户名返回 `true`
 */
export function hasSshUsername(url: string): boolean {
  return getSshUsername(url) !== null
}

/**
 * SSH 凭据认证方式的展示元数据。
 */
export interface SshAuthTypeMeta {
  /** 展示名（私钥 / 密码） */
  label: string

  /** MDI 图标名 */
  icon: string

  /** 展示颜色（Vuetify 主题色名） */
  color: string
}

/**
 * SSH 凭据认证方式 → 展示元数据。
 *
 * 集中维护「认证方式编码 → 展示名/图标/颜色」，供凭据列表、新增表单与下拉选项复用。
 */
export const SSH_AUTH_TYPE_META: Record<SshCredentialAuthType, SshAuthTypeMeta> = {
  /** 私钥认证 */
  PRIVATE_KEY: { label: '私钥', icon: 'mdi-key-outline', color: 'primary' },
  /** 密码认证 */
  PASSWORD: { label: '密码', icon: 'mdi-form-textbox-password', color: 'teal' }
}

/**
 * 获取认证方式的展示元数据。
 * @param authType 认证方式；允许为空或后端新增的未知取值
 * @returns 展示元数据，无法识别时回退为私钥认证的元数据
 */
export function getSshAuthTypeMeta(authType?: string | null): SshAuthTypeMeta {
  // 用 hasOwnProperty 判断，避免 `toString` 等原型属性被误当作合法认证方式
  if (authType && Object.prototype.hasOwnProperty.call(SSH_AUTH_TYPE_META, authType)) {
    return SSH_AUTH_TYPE_META[authType as SshCredentialAuthType]
  }
  // 未知 / 空值统一回退到默认认证方式（私钥）
  return SSH_AUTH_TYPE_META.PRIVATE_KEY
}

/**
 * 缩短指纹，用于下拉选项、表格等空间的短展示。
 *
 * 形如 `SHA256:KIUPIohFOmcCTwJOlmndOBdfuaPV8Nm/SmYo0IUOgKY` 的指纹会被截取为
 * `SHA256:KIUPIohFO...OgKY`；长度不足以截断时原样返回。
 * @param fingerprint 指纹原文；为空时返回空串
 * @param head 保留的头部字符数，默认 16
 * @param tail 保留的尾部字符数，默认 6
 * @returns 短指纹文本
 */
export function shortFingerprint(fingerprint?: string | null, head = 16, tail = 6): string {
  const value = typeof fingerprint === 'string' ? fingerprint.trim() : ''
  if (!value) {
    return ''
  }
  // 参数非法（非有限数或负数）时不截断，避免产生 `...` 这类无意义结果
  if (!Number.isFinite(head) || !Number.isFinite(tail) || head < 0 || tail < 0) {
    return value
  }
  const headSize = Math.floor(head)
  const tailSize = Math.floor(tail)
  // 头尾都不保留，或截断后不会变短（甚至更长）时原样返回
  if (headSize + tailSize <= 0 || value.length <= headSize + tailSize) {
    return value
  }
  // 尾部为 0 时不能使用 slice(-0)（等价于 slice(0)，会取到整串）
  const tailPart = tailSize > 0 ? value.slice(-tailSize) : ''
  return `${value.slice(0, headSize)}...${tailPart}`
}
