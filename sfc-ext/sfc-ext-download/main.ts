/**
 * sfc-ext-download 离线下载插件
 *
 * 提供离线下载任务管理功能，包括：
 * - 创建下载任务
 * - 查看下载任务列表
 * - 取消下载任务
 * - 主菜单导航入口
 * - 文件列表快捷操作入口
 */
import type { ToRefs } from 'vue'
import type { AppContext } from 'sfc-common'
import DownloadTaskManager from './components/DownloadTaskManager.vue'
import CreateDownloadForm from './components/CreateDownloadForm.vue'
import DownloadSshCredentialManager from './components/DownloadSshCredentialManager.vue'
import { DownloadTaskService } from './service/DownloadTaskService.js'

const bootContext = window.bootContext

/**
 * 注册插件处理器
 */
bootContext.addProcessor({
  taskName: '注册离线下载插件',
  async execute(app) {
    // 注册全局组件
    app.component('DownloadTaskManager', DownloadTaskManager)
    app.component('CreateDownloadForm', CreateDownloadForm)
    // 后台「插件配置 → 离线下载 → SSH 凭据管理」的 template 组件（组件名与后端 config-properties 一致）
    app.component('download-ssh-credential-manager', DownloadSshCredentialManager)

    // 获取系统上下文
    const context = window.getContext()

    // 注册主菜单项 - 下载任务
    const mainMenu = context.menu.value.mainMenu
    const otherGroup = mainMenu.group.find(g => g.id === 'other')
    if (otherGroup) {
      otherGroup.items.push({
        id: 'download-task',
        title: '下载任务',
        route: '/download-task',
        icon: 'mdi-download',
        renderOn: (ctx?: ToRefs<AppContext>) => {
          return ctx?.session?.value?.user.id != 0
        }
      })
    }

    // 注册文件列表顶部按钮 - 离线下载
    const fileBrowserBtn = context.menu.value.fileBrowserBtn
    if (fileBrowserBtn) {
      fileBrowserBtn.push({
        id: 'offline-download',
        name: '离线下载',
        icon: 'mdi-cloud-download',
        renderOn: (ctx) => {
          return ctx != null && !ctx.readonly
        },
        items: [
          {
            id: 'create-download',
            icon: 'mdi-download',
            name: '创建下载任务',
            title: '创建下载任务',
            action: (ctx) => {
              DownloadTaskService.openCreateTask(ctx.uid, ctx.path, true)
            }
          }
        ]
      })
    }

    // 注册路由 - 下载任务管理页面
    const router = context.routeInfo.value.router
    if (router) {
      router.addRoute('common', {
        path: '/download-task',
        component: DownloadTaskManager
      })
      // 重新导航以确保路由注册生效
      const currentRoute = context.routeInfo.value.curr
      if (currentRoute && currentRoute.path === '/download-task') {
        // 先导航到其他路径，再导航回下载任务页面，强制重新匹配路由
        await router.replace('/')
        router.replace('/download-task')
      }
    }
  }
})
