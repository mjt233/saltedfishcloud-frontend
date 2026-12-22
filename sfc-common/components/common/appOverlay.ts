/**
 * 全局应用覆盖层容器的 DOM id。
 *
 * 主应用 App.vue 中渲染唯一一个使用该 id 的容器（位于 v-app 内），
 * 独立挂载的插件应用可通过 Teleport 把抽屉/弹层等覆盖层组件挂载到这里。
 * 与 Teleport 到 main 等路由级元素不同，该容器随 App 根组件常驻，
 * 客户端路由切换时不会被销毁，可避免 Teleport 目标失效。
 */
export const APP_OVERLAY_ROOT_ID = 'sfc-app-overlay-root'
