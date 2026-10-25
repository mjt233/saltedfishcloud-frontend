import { defineSfcPackageConfig } from '../../build/extension/sfc-package-config'

/**
 * sfc-ext-download 插件打包配置。
 *
 * 背景：离线下载已由宿主插件改造为独立微服务 `microservices/sfc-download-service`，
 * 插件期的默认产物目录 `sfc-ext/<插件名>/src/main/assert/static` 已随插件删除，
 * 因此这里显式指定构建产物复制到目标服务自己的静态资源目录：
 * 服务启动后经 `/static/**` 对外提供，再由 core 的 `GET /api/plugin/autoLoad.js`
 * 依据注册中心 metadata `sfc.plugin.autoload` 合并加载。
 *
 * 使用方式：`npm run build-ext-download`（产物目录仍由 `.env` 的 `BACKEND_PATH` 定位后端仓库）。
 */
export default defineSfcPackageConfig(() => ({
  /** 构建产物相对后端仓库根目录的输出位置 */
  backendOutputPath: 'microservices/sfc-download-service/src/main/resources/static'
}))
