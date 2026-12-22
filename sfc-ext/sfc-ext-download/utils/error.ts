/**
 * 后端错误信息提取工具。
 *
 * 本服务的业务失败默认返回 **HTTP 200 + 信封 `code != 200`**（如 400/401/404），
 * 主模块的 axios 响应拦截器（`sfc-common/plugins/axios`）已统一按信封 `code` 判定失败，
 * 并 reject 出信封里的 `msg` 字符串；HTTP 非 2xx（400/403/422/500）时 reject `AxiosError`，
 * 其 `msg` 字段同样是可直接展示的中文文案。
 *
 * 因此模块内统一通过本函数提取可展示文案，避免出现「创建下载任务失败」这类丢失后端原因的提示。
 */

/**
 * 从请求异常中提取可直接展示给用户的后端错误文案。
 * @param err 捕获到的异常（可能是拦截器 reject 的 `msg` 字符串、`AxiosError` 或普通 Error）
 * @param fallback 无法提取任何文案时使用的兜底提示
 * @returns 可展示的错误文案
 */
export function toErrorMessage(err: unknown, fallback = '操作失败'): string {
  // 拦截器对「HTTP 200 + 信封 code != 200」的情况直接 reject 信封里的 msg 字符串
  if (typeof err === 'string') {
    return err.trim() || fallback
  }
  if (err && typeof err === 'object') {
    // AxiosError 被拦截器补充了 msg 字段（信封 msg / 响应体 message / 兜底文案）
    const msg = (err as { msg?: unknown }).msg
    if (typeof msg === 'string' && msg.trim()) {
      return msg
    }
    // 兜底使用 Error#message
    const message = (err as { message?: unknown }).message
    if (typeof message === 'string' && message.trim()) {
      return message
    }
  }
  return fallback
}
