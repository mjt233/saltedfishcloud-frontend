import { defineConfig } from 'vite'
import type { UserConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import path from 'path'
import { copyToBackendPlugin } from '../plugins/copy-to-backend-plugin'
import { loadSfcPackageConfiguration } from './load-sfc-package-config'
import { externalLibPath } from './external-lib-paths.js'

/**
 * 声明一个拓展，插件名称由环境变量 VITE_EXT_NAME 指定（例如 demo）
 */
export function defineExtension() {
  const shortName = process.env.VITE_EXT_NAME
  if (!shortName) {
    throw new Error('环境变量 VITE_EXT_NAME 未设置，请指定插件名称')
  }
  const extensionName = `sfc-ext-${shortName}`
  // 插件模块根目录，打包配置文件 sfc-package.ts/js 即放置于此
  const extensionRoot = path.resolve(__dirname, `../../sfc-ext/${extensionName}`)

  return defineConfig(async(): Promise<UserConfig> => {
    // 加载插件根目录下的打包配置（可选）
    const packageConfiguration = await loadSfcPackageConfiguration(extensionRoot)

    return {
      base: `/ext/${extensionName}/`,
      publicDir: `/sfc-ext/${extensionName}/public`,
      plugins: [
        vue(),
        copyToBackendPlugin(extensionName, packageConfiguration.backendOutputPath),
        // vuetify({
        //   autoImport: true,
        // })
      ],
      css: {
        preprocessorOptions: {
          scss: {
            api: 'modern-compiler'
          }
        }
      },
      define: { 'process.env': {} },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, `../../sfc-ext/${extensionName}/src`),
        },
        extensions: [
          '.js',
          '.json',
          '.jsx',
          '.mjs',
          '.ts',
          '.tsx',
          '.vue',
          '.d.ts'
        ]
      },
      build: {
        lib: {
          entry: path.resolve(__dirname, `../../sfc-ext/${extensionName}/main.ts`),
          name: extensionName,
          fileName: (format) => `index.${format}.js`,
          formats: ['umd']
        },
        rollupOptions: {
          external: externalLibPath,
          output: {
            // 在 UMD 构建模式下为这些外部化的依赖提供一个全局变量
            globals: {
              vue: 'Vue',
              dplayer: 'DPlayer',
              vuetify: 'Vuetify',
              'sfc-common': 'SfcCommon',
              qs: 'qs',
              'sfc-common/components': 'Components',
              'vuetify/components': 'VuetifyComponent',
              'sfc-common/utils/SfcUtils/index.js': 'SfcUtils',
              'sfc-common/utils/SfcUtils': 'SfcUtils'
            }
          }
        },
        outDir: `public/ext/${extensionName}`
      }
    }
  })
}

