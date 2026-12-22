/**
 * SSH 凭据相关的对话框服务。
 *
 * 统一封装「新增 SSH 凭据」精简表单与「SSH 凭据管理」完整弹窗的打开逻辑，
 * 供创建下载任务表单的下拉组件、下载任务管理页等入口复用，避免各处重复拼装
 * `SfcUtils.openComponentDialog` 参数。
 *
 * 参考实现：`service/DownloadTaskService.ts`（通过组件 expose 的 submit() 驱动确认）。
 */
import type { SshCredentialAuthType, SshCredentialVO } from '../model'
import SshCredentialForm from '../components/SshCredentialForm.vue'
import DownloadSshCredentialManager from '../components/DownloadSshCredentialManager.vue'
import SfcUtils from 'sfc-common/utils/SfcUtils/index.js'

/**
 * 打开「新增 SSH 凭据」精简表单的参数。
 */
export interface OpenCreateCredentialDialogOpt {
  /** 凭据接口基址（后端 config params 下发）；缺省使用组件内置默认值 */
  credentialApi?: string

  /** 允许选择的认证方式列表；缺省由表单组件决定（默认两种都支持） */
  authTypes?: SshCredentialAuthType[]

  /** 新增表单的默认认证方式；缺省为私钥认证 `PRIVATE_KEY` */
  defaultAuthType?: SshCredentialAuthType
}

/**
 * 打开「SSH 凭据管理」弹窗的参数。
 */
export interface OpenManagerDialogOpt {
  /** 凭据接口基址（后端 config params 下发）；缺省使用组件内置默认值 */
  credentialApi?: string

  /** SSH 主机信任记录接口基址（后端 config params 下发）；缺省使用组件内置默认值 */
  hostKeyApi?: string

  /** 弹窗标题；缺省为「SSH 凭据管理」 */
  title?: string
}

/**
 * `SshCredentialForm` 组件通过 defineExpose 暴露的实例方法。
 */
interface SshCredentialFormInstance {
  /** 校验并提交新增表单，返回是否成功及新增后的凭据信息 */
  submit: () => Promise<{ success: boolean, data?: SshCredentialVO }>
}

/**
 * SSH 凭据服务。
 */
export namespace SshCredentialService {
  /**
   * 打开「新增 SSH 凭据」精简表单，并在弹窗关闭后返回新增结果。
   *
   * 实现要点：
   * - 确认按钮不直接关闭弹窗，而是调用表单组件 expose 的 `submit()`；
   * - 提交成功时记录返回的凭据并返回 `true`（由对话框框架关闭弹窗）；
   * - 提交失败返回 `false`，弹窗保持打开供用户修正；
   * - 弹窗关闭（确认成功或用户取消）后 resolve：成功返回新增的凭据，取消 / 失败返回 `null`。
   * @param opt 打开参数（接口基址、认证方式等）
   * @returns 新增成功的凭据信息；用户取消或提交失败时返回 null
   */
  export async function openCreateCredentialDialog(opt?: OpenCreateCredentialDialogOpt): Promise<SshCredentialVO | null> {
    const { credentialApi, authTypes, defaultAuthType } = opt || {}

    /** 提交成功后记录的新增凭据（对话框关闭后作为 Promise 结果返回） */
    let created: SshCredentialVO | null = null

    const dialog = SfcUtils.openComponentDialog(SshCredentialForm, {
      title: '新增 SSH 凭据',
      // 未提供的 props 传 undefined，由表单组件的 prop 默认值兜底
      props: { credentialApi, authTypes, defaultAuthType },
      extraDialogOptions: {
        // 私钥是多行文本，对话框适当放宽
        maxWidth: '720px'
      },
      async onConfirm() {
        const form = dialog.getComponentInstRef() as unknown as SshCredentialFormInstance | undefined
        if (!form?.submit) {
          // 组件契约不符时按失败处理，避免弹窗被误关闭
          return false
        }
        const ret = await form.submit()
        if (!ret.success) {
          return false
        }
        created = ret.data || null
        return true
      }
    })

    // 对话框关闭（确认成功或取消）后 resolve，成功新增时返回凭据信息
    await dialog
    return created
  }

  /**
   * 打开「SSH 凭据管理」完整弹窗。
   *
   * 弹窗内合并「我的 SSH 凭据」与「SSH 主机信任记录」两个页签（主机信任记录由组件按管理员身份控制）；
   * 因为管理界面没有统一的确认动作，这里隐藏确认按钮，只保留文案为「关闭」的取消按钮。
   * @param opt 打开参数（凭据 / 主机信任记录接口基址、标题）
   * @returns 弹窗关闭后 resolve 的 Promise，调用方可据此刷新凭据列表
   */
  export async function openManagerDialog(opt?: OpenManagerDialogOpt): Promise<void> {
    const { credentialApi, hostKeyApi, title = 'SSH 凭据管理' } = opt || {}

    const dialog = SfcUtils.openComponentDialog(DownloadSshCredentialManager, {
      title,
      props: { credentialApi, hostKeyApi },
      // 管理弹窗没有统一的确认语义，只保留关闭按钮
      showConfirm: false,
      showCancel: true,
      extraDialogOptions: {
        // 两个页签的列表（含公钥等内容）较宽，适当放宽
        maxWidth: '1000px',
        cancelText: '关闭'
      }
    })

    // 等待弹窗关闭，便于调用方在关闭后刷新数据
    await dialog
  }
}
