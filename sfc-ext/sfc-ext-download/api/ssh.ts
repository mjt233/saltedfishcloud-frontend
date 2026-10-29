/**
 * SSH 凭据 / SSH 主机信任记录接口。
 *
 * 对应后端 `sfc-download-service` 的 `git-proxy-ssh-clone-frontend-guide.md` §3.2 / §3.3：
 * - 凭据接口：`GET/POST/DELETE .../task/download/ssh-credential`（登录用户操作自己的凭据）；
 * - 主机信任记录接口：`GET/DELETE .../task/download/ssh-host-key`（仅管理员）。
 *
 * 通用约定：
 * - 业务结果以响应信封 `code` 为准，业务失败时 HTTP 可能仍为 200（由主模块 axios 拦截器统一 reject）；
 * - 后端把 `Long` 统一序列化为字符串（`id` / `uid` 等），请求侧的 id 传 `number | string` 均可。
 */
import type { CommonRequest, IdType } from 'sfc-common/model'
import type { SshCredentialCreateParam, SshCredentialVO, SshHostKeyVO } from '../model'
import { useJsonBody } from 'sfc-common'
import { downloadServiceBase } from './download'

/**
 * 默认的 SSH 凭据接口基址（相对 axios baseURL `/api`，不含末尾斜杠）。
 *
 * 最终请求形如 `GET /api/service/sfc-download-service/task/download/ssh-credential`。
 */
export const DEFAULT_SSH_CREDENTIAL_API = `${downloadServiceBase}/task/download/ssh-credential`

/**
 * 默认的 SSH 主机信任记录接口基址（相对 axios baseURL `/api`，不含末尾斜杠）。
 *
 * 最终请求形如 `GET /api/service/sfc-download-service/task/download/ssh-host-key`。
 */
export const DEFAULT_SSH_HOST_KEY_API = `${downloadServiceBase}/task/download/ssh-host-key`

/**
 * 解析后端 config params 中下发的接口路径。
 *
 * 后端 `config-properties.json` 里的 `params.credentialApi` / `params.hostKeyApi` 形如
 * `/api/service/sfc-download-service/task/download/ssh-credential`（已含网关前缀），
 * 而主模块 axios 实例的 baseURL 已经是 `/api`，直接使用会请求到 `/api/api/...`，
 * 因此需要剥离开头的 `/api`。
 *
 * 同时做斜杠归一化：合并重复 `/`、补全前导 `/`、去掉末尾多余的 `/`，保证最终路径稳定。
 * @param api 后端下发的接口路径；为空（`null` / `undefined` / 空串 / 纯空白）时使用 fallback
 * @param fallback 默认接口路径（通常不含 `/api` 前缀，如 {@link DEFAULT_SSH_CREDENTIAL_API}）
 * @returns 可直接作为 axios `url` 使用的相对路径（相对 baseURL `/api`）
 */
export function resolveApiPath(api: string | null | undefined, fallback: string): string {
  // 后端未下发（或下发空串）时回退到默认路径
  const raw = typeof api === 'string' ? api.trim() : ''
  const target = raw || fallback.trim()

  // 第一步：合并重复斜杠，避免出现 `//service/...` 这类非法路径
  let path = target.replace(/\/{2,}/g, '/')

  // 第二步：补全前导斜杠，否则 axios 会把它当作相对当前页面地址的相对路径
  if (!path.startsWith('/')) {
    path = `/${path}`
  }

  // 第三步：剥离开头的 `/api`。循环处理是为了兼容后端重复下发 `/api/api/...` 的极端情况
  while (path === '/api' || path.startsWith('/api/')) {
    path = path.slice('/api'.length)
    if (!path.startsWith('/')) {
      path = `/${path}`
    }
  }

  // 第四步：去掉末尾多余的斜杠（根路径 `/` 保持原样）
  if (path.length > 1 && path.endsWith('/')) {
    path = path.replace(/\/+$/, '')
  }

  return path
}

/**
 * SSH 凭据接口（登录用户管理自己的凭据）。
 *
 * 没有编辑（更新）接口：需要修改凭据时删除后重新新增。
 */
export const sshCredentialApi = {
  /** 默认接口基址（相对 axios baseURL `/api`，不含末尾斜杠） */
  prefix: DEFAULT_SSH_CREDENTIAL_API,

  /**
   * 获取当前登录用户的 SSH 凭据列表（不包含私钥 / 口令 / 密码）。
   * @param api 自定义接口路径（后端 config params 下发）；缺省使用 {@link DEFAULT_SSH_CREDENTIAL_API}
   */
  list(api?: string | null): CommonRequest<SshCredentialVO[]> {
    return {
      url: resolveApiPath(api, DEFAULT_SSH_CREDENTIAL_API)
    }
  },

  /**
   * 新增一个 SSH 凭据。
   *
   * 服务端会真实解析私钥（加密私钥用口令解密）并计算指纹，解析失败返回 400。
   * @param param 新增参数（`name` / `authType` 必填，其余按认证方式填写）
   * @param api 自定义接口路径（后端 config params 下发）；缺省使用 {@link DEFAULT_SSH_CREDENTIAL_API}
   * @returns 新增后的凭据信息（含指纹，不含私钥 / 口令 / 密码）
   */
  create(param: SshCredentialCreateParam, api?: string | null): CommonRequest<SshCredentialVO> {
    const url = resolveApiPath(api, DEFAULT_SSH_CREDENTIAL_API)
    // 新增接口要求 JSON 请求体；useJsonBody 只补 Content-Type，不改变其他配置
    return useJsonBody({
      url,
      method: 'post',
      data: param
    })
  },

  /**
   * 删除一个 SSH 凭据。
   *
   * 删除后，已创建但尚未执行的 SSH 克隆任务会失败；正在执行的任务不受影响。
   * @param id 凭据 id（后端 `Long` 序列化为字符串）
   * @param api 自定义接口路径（后端 config params 下发）；缺省使用 {@link DEFAULT_SSH_CREDENTIAL_API}
   */
  delete(id: IdType, api?: string | null): CommonRequest<null> {
    return {
      url: resolveApiPath(api, DEFAULT_SSH_CREDENTIAL_API),
      method: 'delete',
      params: { id }
    }
  }
}

/**
 * SSH 主机信任记录接口（仅管理员可操作）。
 *
 * 主机密钥采用 TOFU 策略；典型用途是主机密钥变更导致克隆失败时删除旧记录，让下一次克隆重新「首次信任」。
 */
export const sshHostKeyApi = {
  /** 默认接口基址（相对 axios baseURL `/api`，不含末尾斜杠） */
  prefix: DEFAULT_SSH_HOST_KEY_API,

  /**
   * 获取 SSH 主机信任记录列表。
   * @param connectAddress 按连接地址过滤（`host` 或 `host:port`）；为空时不携带该查询参数
   * @param api 自定义接口路径（后端 config params 下发）；缺省使用 {@link DEFAULT_SSH_HOST_KEY_API}
   */
  list(connectAddress?: string, api?: string | null): CommonRequest<SshHostKeyVO[]> {
    // 过滤值先 trim；为空时不要携带查询参数，避免后端按空主机名过滤出空结果
    const address = typeof connectAddress === 'string' ? connectAddress.trim() : ''
    return {
      url: resolveApiPath(api, DEFAULT_SSH_HOST_KEY_API),
      params: address ? { connectAddress: address } : undefined
    }
  },

  /**
   * 删除一条 SSH 主机信任记录。
   *
   * 记录不存在时后端返回信封 `code=404`；非管理员返回信封 `code=403`（HTTP 仍为 200）。
   * @param id 记录 id（后端 `Long` 序列化为字符串）
   * @param api 自定义接口路径（后端 config params 下发）；缺省使用 {@link DEFAULT_SSH_HOST_KEY_API}
   */
  delete(id: IdType, api?: string | null): CommonRequest<null> {
    return {
      url: resolveApiPath(api, DEFAULT_SSH_HOST_KEY_API),
      method: 'delete',
      params: { id }
    }
  }
}

/** 默认导出凭据接口，便于按需 `import sshCredentialApi from './ssh'` */
export default sshCredentialApi
