/**
 * 全局悬浮操作区容器的 DOM id。
 *
 * 主应用（sfc-common/App.vue）中只渲染唯一一个使用该 id 的容器，
 * 各模块（包括独立挂载的插件应用）通过 Vue Teleport 把悬浮操作项（FAB）挂载进该容器，
 * 由容器统一负责屏幕右下角的排布，避免多个模块各自使用 position: fixed 互相遮挡。
 */
export const FLOATING_ACTION_AREA_ID = 'sfc-floating-actions'

/**
 * 悬浮操作项的排序权重。
 *
 * 悬浮操作区容器内部是纵向排列的 flex 列（flex-column），排序权重数值越大，越靠近屏幕右下角：
 * - GLOBAL：全局常驻操作（如 AI 助手悬浮球），位于容器上方；
 * - PAGE：页面级操作（如保存按钮、移动端新增按钮），占据容器右下角。
 *
 * 使用示例：`<FloatingAction :order="FLOATING_ACTION_ORDER.PAGE">...</FloatingAction>`
 */
export const FLOATING_ACTION_ORDER = {
  /** 全局常驻操作（如 AI 助手悬浮球），位于容器上方 */
  GLOBAL: 1,
  /** 页面级操作（如保存按钮、移动端新增按钮），占据容器右下角 */
  PAGE: 2
} as const
