import type { IdType } from 'sfc-common/model'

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
 * 上传成功事件监听器
 */
export type FileUploadSuccessListener = (event: FileUploadSuccessEvent) => void

/**
 * 已注册的上传成功事件监听器集合
 */
const uploadSuccessListeners = new Set<FileUploadSuccessListener>()

/**
 * 注册文件上传成功监听器
 * @param listener 上传成功事件监听器
 * @returns 取消注册的函数
 */
export function addFileUploadSuccessListener(listener: FileUploadSuccessListener): () => void {
  uploadSuccessListeners.add(listener)
  return () => {
    uploadSuccessListeners.delete(listener)
  }
}

/**
 * 通知文件上传成功
 * @param event 上传成功事件
 */
export function notifyFileUploadSuccess(event: FileUploadSuccessEvent): void {
  // 复制监听器列表，避免通知过程中监听器增删导致遍历异常
  Array.from(uploadSuccessListeners).forEach(listener => {
    try {
      listener(event)
    } catch (err) {
      console.error('处理文件上传成功事件失败', err)
    }
  })
}
