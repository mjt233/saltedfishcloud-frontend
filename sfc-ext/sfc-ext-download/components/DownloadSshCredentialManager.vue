<template>
  <div class="download-ssh-credential-manager">
    <!-- 对接文档路径：非空时以 caption 形式展示，便于定位源码中的对接说明 -->
    <div v-if="props.doc" class="text-caption text-medium-emphasis mb-3">
      对接文档：{{ props.doc }}
    </div>

    <!-- 无任何可见页签时提示无权限（如非管理员且主机信任记录仅管理员可见） -->
    <VAlert v-if="visibleSections.length === 0" type="warning" variant="tonal">
      当前账号无权查看 SSH 凭据管理
    </VAlert>

    <template v-else>
      <!-- 页签：按 sections 定义渲染，非管理员隐藏 adminOnly 页签 -->
      <VTabs v-model="activeSection" color="primary">
        <VTab
          v-for="section in visibleSections"
          :key="section.key"
          :value="section.key"
        >
          {{ section.title }}
        </VTab>
      </VTabs>
      <VDivider class="mb-4" />

      <!-- 页签内容：credentials → 凭据管理；hostKeys → 主机信任记录 -->
      <VTabsWindow v-model="activeSection">
        <VTabsWindowItem
          v-for="section in visibleSections"
          :key="section.key"
          :value="section.key"
          eager
        >
          <SshCredentialManager
            v-if="section.key === 'credentials'"
            :credential-api="normalizedCredentialApi"
            :default-auth-type="props.defaultAuthType"
            :auth-types="props.authTypes"
          />
          <SshHostKeyList
            v-else-if="section.key === 'hostKeys'"
            :host-key-api="normalizedHostKeyApi"
          />
          <!-- 后端新增了前端尚未实现的页签时给出明确提示 -->
          <VAlert v-else type="warning" variant="tonal">
            未知的页签：{{ section.key }}
          </VAlert>
        </VTabsWindowItem>
      </VTabsWindow>
    </template>
  </div>
</template>

<script setup lang="ts">
/**
 * 后台插件配置 template 组件：SSH 凭据管理。
 *
 * 对应后端 `config-properties.json` 中 `inputType=template`、`template=download-ssh-credential-manager` 的节点，
 * 由 `ConfigNode.vue` 通过 `v-bind` 传入 `params` 与 `node` 后挂载。
 *
 * - 默认渲染「我的 SSH 凭据」与「SSH 主机信任记录」两个页签；
 * - 主机信任记录仅管理员可操作，非管理员按 `hostKeyAdminOnly` + 当前登录角色隐藏该页签；
 * - 根元素不重复渲染大标题（ConfigNode 已展示节点 title / describe）。
 */
import { computed, ref, watch } from 'vue'
import type { SshCredentialAuthType, SshCredentialManagerSection } from '../model'
import { DEFAULT_SSH_CREDENTIAL_API, DEFAULT_SSH_HOST_KEY_API, resolveApiPath } from '../api/ssh'
import SshCredentialManager from './SshCredentialManager.vue'
import SshHostKeyList from './SshHostKeyList.vue'

/**
 * DownloadSshCredentialManager 组件 Props（全部可选，默认值与后端 config-properties.json 一致）。
 */
interface Props {
  /**
   * ConfigNode 传入的节点模型。
   *
   * 组件为消费该参数而声明，不读取其内容（页签等信息由下方 props 提供）。
   */
  node?: object

  /**
   * 凭据接口基址（可能带有 `/api` 网关前缀），默认 `DEFAULT_SSH_CREDENTIAL_API`。
   */
  credentialApi?: string

  /**
   * 主机信任记录接口基址（可能带有 `/api` 网关前缀），默认 `DEFAULT_SSH_HOST_KEY_API`。
   */
  hostKeyApi?: string

  /**
   * 允许选择的认证方式列表，默认同时支持私钥与密码。
   */
  authTypes?: SshCredentialAuthType[]

  /**
   * 新增表单的默认认证方式，默认 `PRIVATE_KEY`（私钥）。
   */
  defaultAuthType?: SshCredentialAuthType

  /**
   * 是否支持编辑凭据（后端无编辑接口，恒为 `false`；本组件据此不渲染编辑入口）。
   */
  supportsUpdate?: boolean

  /**
   * 主机信任记录是否仅管理员可见 / 可操作（后端恒为 `true`）。
   */
  hostKeyAdminOnly?: boolean

  /**
   * 页签定义（`{key, title, adminOnly}`），默认两个内置页签：
   * `credentials`（我的 SSH 凭据）与 `hostKeys`（SSH 主机信任记录）。
   */
  sections?: SshCredentialManagerSection[]

  /**
   * 对接文档相对仓库路径，非空时在顶部以 `text-caption` 展示。
   */
  doc?: string
}

/**
 * 组件 Props（含默认值）。
 */
const props = withDefaults(defineProps<Props>(), {
  node: () => ({}),
  credentialApi: DEFAULT_SSH_CREDENTIAL_API,
  hostKeyApi: DEFAULT_SSH_HOST_KEY_API,
  authTypes: () => ['PRIVATE_KEY', 'PASSWORD'],
  defaultAuthType: 'PRIVATE_KEY',
  supportsUpdate: false,
  hostKeyAdminOnly: true,
  sections: () => [
    { key: 'credentials', title: '我的 SSH 凭据', adminOnly: false },
    { key: 'hostKeys', title: 'SSH 主机信任记录', adminOnly: true }
  ],
  doc: ''
})

/**
 * 当前登录用户是否为管理员（主机信任记录仅管理员可操作）。
 */
const isAdmin = computed<boolean>(() => window.getContext().session.value.user?.role === 'admin')

/**
 * 按权限过滤后的可见页签。
 *
 * `adminOnly` 页签在 `hostKeyAdminOnly` 为 `true` 且当前用户不是管理员时隐藏；
 * 若 `hostKeyAdminOnly` 为 `false`，非管理员也展示该页签（后端会返回 403，由列表组件提示）。
 */
const visibleSections = computed<SshCredentialManagerSection[]>(() => {
  const sections = props.sections
  if (!Array.isArray(sections)) {
    return []
  }
  return sections.filter((section) => {
    const hiddenForNonAdmin = !!section.adminOnly && props.hostKeyAdminOnly && !isAdmin.value
    return !hiddenForNonAdmin
  })
})

/**
 * 当前选中页签的 key。
 */
const activeSection = ref('')

/**
 * 归一化后的凭据接口路径。
 *
 * 后端下发的路径已含 `/api` 网关前缀，而主模块 axios 的 baseURL 已是 `/api`，
 * 这里先剥离前缀避免请求 `/api/api/...`。
 */
const normalizedCredentialApi = computed<string>(() => resolveApiPath(props.credentialApi, DEFAULT_SSH_CREDENTIAL_API))

/**
 * 归一化后的主机信任记录接口路径（处理方式同 {@link normalizedCredentialApi}）。
 */
const normalizedHostKeyApi = computed<string>(() => resolveApiPath(props.hostKeyApi, DEFAULT_SSH_HOST_KEY_API))

/**
 * 监听可见页签变化：
 * - 初始化时选中第一个可见页签；
 * - 当前页签因权限变化（如切换账号）被隐藏时回退到第一个可见页签。
 */
watch(visibleSections, (sections) => {
  if (!sections.some(section => section.key === activeSection.value)) {
    activeSection.value = sections[0]?.key ?? ''
  }
}, { immediate: true })
</script>

<script lang="ts">
import { defineComponent } from 'vue'

/**
 * 后台插件配置 template 组件定义。
 *
 * 组件名需与后端 `config-properties.json` 的 `template` 字段一致（`download-ssh-credential-manager`），
 * 由插件 main.ts 通过 `app.component('download-ssh-credential-manager', ...)` 全局注册。
 */
export default defineComponent({
  name: 'download-ssh-credential-manager'
})
</script>
