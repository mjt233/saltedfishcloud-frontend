import fs from 'fs'
import path from 'path'
import { loadConfigFromFile } from 'vite'
import type { SfcPackageConfiguration } from './sfc-package-config'

/** 打包配置文件名，按优先级从高到低排列 */
const PACKAGE_CONFIG_FILES = ['sfc-package.ts', 'sfc-package.js'] as const

/**
 * 在插件模块根目录中查找打包配置文件
 * @param extensionRoot 插件模块根目录
 * @returns 配置文件的绝对路径，未找到则返回 undefined
 */
function findPackageConfigFile(extensionRoot: string): string | undefined {
  for (const fileName of PACKAGE_CONFIG_FILES) {
    const filePath = path.resolve(extensionRoot, fileName)
    if (fs.existsSync(filePath)) {
      return filePath
    }
  }
  return undefined
}

/**
 * 校验并规范化打包配置
 * @param rawConfig 配置文件默认导出的函数返回值
 * @param configFile 配置文件路径，用于错误提示
 * @returns 规范化后的打包配置
 */
function normalizeConfiguration(rawConfig: unknown, configFile: string): SfcPackageConfiguration {
  if (!rawConfig || typeof rawConfig !== 'object') {
    throw new Error(`[sfc-package] ${configFile} 的默认导出必须返回一个配置对象`)
  }

  const backendOutputPath = (rawConfig as SfcPackageConfiguration).backendOutputPath
  // 未配置时返回空配置，保持默认输出位置
  if (backendOutputPath === undefined) {
    return {}
  }

  if (typeof backendOutputPath !== 'string' || !backendOutputPath.trim()) {
    throw new Error(`[sfc-package] ${configFile} 的 backendOutputPath 必须是非空字符串`)
  }

  return { backendOutputPath: backendOutputPath.trim() }
}

/**
 * 加载插件模块根目录下的打包配置（`sfc-package.ts` / `sfc-package.js`）
 * @param extensionRoot 插件模块根目录
 * @returns 打包配置，未提供配置文件时返回空对象
 */
export async function loadSfcPackageConfiguration(extensionRoot: string): Promise<SfcPackageConfiguration> {
  // 查找插件根目录下的配置文件，不存在时无需加载
  const configFile = findPackageConfigFile(extensionRoot)
  if (!configFile) {
    return {}
  }

  // 复用 Vite 的配置加载能力：由 esbuild 转译 TS / ESM，并自动调用默认导出的函数
  const loaded = await loadConfigFromFile(
    { command: 'build', mode: process.env.NODE_ENV ?? 'production' },
    configFile,
    extensionRoot
  )
  if (!loaded) {
    return {}
  }

  // 校验配置内容，避免错误的配置静默生效
  const configuration = normalizeConfiguration(loaded.config, configFile)
  console.log(`[sfc-package] 已加载插件打包配置: ${loaded.path}`)
  console.log(`[sfc-package] backendOutputPath: ${configuration.backendOutputPath ?? '(未配置，使用默认输出目录)'}`)
  return configuration
}
