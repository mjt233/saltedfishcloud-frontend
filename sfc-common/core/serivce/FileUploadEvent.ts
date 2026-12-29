import type { IdType } from 'sfc-common/model'
import { getContext } from '../context'
import { EventNameConstants } from '../constans/EventName'

/**
 * 上传目标信息，用于标识一次上传写入的文件空间与目录
 */
export interface FileUploadTarget {
  /**
   * 目标文件空间/用户 ID
   */
  uid: IdType

  /**
   * 目标目录路径
   */
  path: string

  /**
   * 文件系统协议，默认 main
   */
  protocol?: string
}

/**
 * 文件上传成功事件
 */
export interface FileUploadSuccessEvent {
  /**
   * 上传目标
   */
  target: FileUploadTarget

  /**
   * 上传的文件名（可选）
   */
  fileName?: string
}

/**
 * 通知文件上传成功
 * @param event 上传成功事件
 */
export function notifyFileUploadSuccess(event: FileUploadSuccessEvent): void {
  // 通过全局事件总线广播，由监听者自行按需订阅并在组件卸载时清理
  getContext().eventBus.value.emit(EventNameConstants.FILE_UPLOAD_SUCCESS, event)
}
