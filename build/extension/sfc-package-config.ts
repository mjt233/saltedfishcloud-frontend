/**
 * 插件打包配置
 *
 * 插件模块可在其根目录（与 package.json 同级）提供 `sfc-package.ts` / `sfc-package.js`，
 * 默认导出一个返回该配置对象的函数。
 */
export interface SfcPackageConfiguration {
  /**
   * 构建产物相对后端仓库根目录的输出位置。
   * 未配置时使用默认位置：`sfc-ext/<插件名>/src/main/assert/static`
   */
  backendOutputPath?: string
}

/**
 * 插件打包配置工厂函数类型
 */
export type SfcPackageConfigurationFactory = () => SfcPackageConfiguration | Promise<SfcPackageConfiguration>

/**
 * 定义插件打包配置（仅用于获得类型提示，原样返回传入的工厂函数）
 * @param factory 返回插件打包配置的工厂函数
 * @returns 传入的工厂函数
 */
export function defineSfcPackageConfig(factory: SfcPackageConfigurationFactory): SfcPackageConfigurationFactory {
  return factory
}
