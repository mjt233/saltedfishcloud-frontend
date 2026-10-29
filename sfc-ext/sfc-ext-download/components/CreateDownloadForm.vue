<template>
  <div class="create-download-form">
    <!-- 能力列表加载失败：展示后端错误文案并提供重试入口 -->
    <v-alert v-if="capabilitiesError" type="error" variant="tonal" class="mb-4">
      <div>{{ capabilitiesError }}</div>
      <v-btn
        class="mt-2"
        size="small"
        variant="text"
        color="error"
        :loading="capsLoading"
        @click="loadCapabilities(true)"
      >
        重试
      </v-btn>
    </v-alert>
    <!-- 没有任何可用下载引擎时提示并阻止提交（通常是本实例引擎未注册成功的场景） -->
    <v-alert
      v-else-if="!capsLoading && capabilitiesLoaded && !hasAvailableCapability"
      type="warning"
      variant="tonal"
      class="mb-4"
    >
      当前实例没有可用的下载引擎
    </v-alert>

    <v-row density="comfortable">
      <v-col cols="12" md="5">
        <v-select
          v-model="formData.type"
          :items="capabilities"
          item-title="name"
          item-value="type"
          label="下载类型"
          :loading="capsLoading"
          :disabled="capsLoading || capabilities.length === 0"
          :item-props="typeItemProps"
          :rules="typeRules"
        >
          <!-- 自定义下拉项：图标 + 展示名 + 不可用原因（不可用项灰态禁用） -->
          <template #item="{ props: itemProps }">
            <v-list-item v-bind="itemProps" role="option" />
          </template>
        </v-select>
      </v-col>
      <v-col cols="12" md="7">
        <path-selector
          v-model="formData.savePath"
          :uid="props.uid"
          label="保存路径"
          hint="下载完成后文件保存的网盘目录"
          persistent-hint
          editable
          :rules="savePathRules"
        />
      </v-col>
    </v-row>

    <v-row density="comfortable">
      <v-col cols="12">
        <!-- 种子下载支持「.torrent 地址」与「上传种子文件」两种来源 -->
        <v-radio-group
          v-if="formData.type === 'TORRENT'"
          v-model="formData.torrentSource"
          inline
          hide-details
          class="mb-2"
        >
          <v-radio value="url" label=".torrent 文件地址" />
          <v-radio value="file" label="上传种子文件" />
        </v-radio-group>

        <!-- 除「种子文件上传」模式外都使用地址输入框 -->
        <v-text-field
          v-if="showUrlInput"
          v-model="formData.url"
          :label="urlField.label"
          :placeholder="urlField.placeholder"
          :hint="urlField.hint"
          persistent-hint
          clearable
          :rules="urlRules"
          @keypress.enter="emitSubmit"
        />

        <!-- 种子文件上传：读取为纯 Base64 后提交，体积上限 2MB -->
        <template v-else>
          <v-file-input
            v-model="torrentFile"
            label="种子文件"
            accept=".torrent,application/x-bittorrent"
            prepend-icon="mdi-file-upload-outline"
            show-size
            :loading="torrentReading"
          />
          <div v-if="formData.torrentFileName" class="text-caption text-medium-emphasis">
            已选择：{{ formData.torrentFileName }}（{{ formatSize(formData.torrentFileSize) }}）
          </div>
        </template>
      </v-col>
    </v-row>

    <!-- SSH 凭据：仅 Git SSH 地址需要（独占一行；提交时作为请求体顶层字段 sshCredentialId） -->
    <v-row v-if="showSshCredential" density="comfortable">
      <v-col cols="12">
        <SshCredentialSelect
          v-model="formData.sshCredentialId"
          :rules="sshCredentialRules"
          required
          @update:credential="onSshCredentialChange"
        />

        <!-- 用户名提前提示：地址与凭据都没有用户名时服务端会返回 400，这里只提示不阻止提交 -->
        <v-alert
          v-if="showSshUsernameWarning"
          type="warning"
          variant="tonal"
          density="compact"
          class="mt-2"
        >
          SSH 地址未携带用户名，请改用带用户名的地址，或选择配置了用户名的凭据
        </v-alert>
      </v-col>
    </v-row>

    <!-- 类型专属选项：由 capabilities 的 options 元数据动态渲染 -->
    <template v-if="currentOptions.length">
      <div class="text-subtitle-1 font-weight-bold text-primary mt-2">
        下载选项
      </div>
      <download-options-form
        v-model="formData.options"
        :options="currentOptions"
        :type="formData.type"
      />
    </template>

    <!-- 高级选项默认收起，避免低频配置干扰主流程 -->
    <v-expansion-panels class="mt-4">
      <v-expansion-panel>
        <v-expansion-panel-title>高级选项</v-expansion-panel-title>
        <v-expansion-panel-text>
          <!-- 代理：HTTP / MAGNET / TORRENT 均支持；GIT 的 HTTP(S) 与 SSH 克隆现在也支持（git:// 除外） -->
          <template v-if="supportsProxy && !isGitNative">
            <v-switch
              v-model="formData.useProxy"
              label="使用代理"
              color="primary"
              hide-details
              @update:model-value="onUseProxyChange"
            />
            <v-select
              v-if="formData.useProxy"
              v-model="formData.proxy"
              :items="proxyList"
              item-title="name"
              item-value="name"
              label="代理节点"
              :loading="proxyLoading"
              :rules="proxyRules"
              no-data-text="暂无可用代理节点"
            />
          </template>
          <!-- git:// 原生协议不支持代理：隐藏代理开关与下拉，并提示改用其他地址形式 -->
          <v-alert
            v-else-if="formData.type === 'GIT' && isGitNative"
            type="info"
            variant="tonal"
            class="mt-2"
          >
            git:// 协议不支持代理，请改用 http(s) 或 ssh 地址
          </v-alert>

          <!-- HTTP 专属参数 -->
          <template v-if="formData.type === 'HTTP'">
            <v-divider class="my-4" />
            <v-row density="comfortable">
              <v-col cols="12" md="4">
                <v-select v-model="formData.method" :items="methodOptions" label="请求方法" />
              </v-col>
              <v-col cols="12" md="4">
                <v-text-field
                  v-model="formData.connectTimeout"
                  type="number"
                  min="1"
                  label="连接超时"
                  placeholder="默认 10000"
                  suffix="毫秒"
                />
              </v-col>
              <v-col cols="12" md="4">
                <v-text-field
                  v-model="formData.readTimeout"
                  type="number"
                  min="1"
                  label="读取超时"
                  placeholder="默认 60000"
                  suffix="毫秒"
                />
              </v-col>
            </v-row>
            <div class="text-subtitle-2 font-weight-bold mt-2">
              附加请求头
            </div>
            <v-row
              v-for="(header, index) in formData.headers"
              :key="index"
              density="comfortable"
              align="center"
            >
              <v-col cols="12" md="5">
                <v-text-field v-model="header.key" label="请求头名称" placeholder="如 Referer" />
              </v-col>
              <v-col cols="12" md="5">
                <v-text-field v-model="header.value" label="请求头值" />
              </v-col>
              <v-col cols="12" md="2" class="d-flex justify-end">
                <v-btn icon="mdi-delete-outline" variant="text" color="error" @click="removeHeader(index)" />
              </v-col>
            </v-row>
            <v-btn variant="text" color="primary" size="small" prepend-icon="mdi-plus" @click="addHeader">
              添加请求头
            </v-btn>
          </template>
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import type { IdType } from 'sfc-common/model'
import type { DownloadCapability, DownloadOptionMeta, DownloadTypeCode, ProxyInfo, SshCredentialVO } from '../model'
import type { DownloadTaskCreateOpt, RequestMethod } from '../api'
import { downloadApi } from '../api'
import { toErrorMessage } from '../utils/error'
import { formatSize, getDownloadTypeMeta } from '../utils/downloadType'
import { hasSshUsername, isGitNativeUrl, isSshGitUrl } from '../utils/ssh'
import { PathSelector } from 'sfc-common/components'
import DownloadOptionsForm from './DownloadOptionsForm.vue'
import SshCredentialSelect from './SshCredentialSelect.vue'

const SfcUtils = window.SfcUtils

/** 种子文件体积上限（2MB，与后端 `download.aria2.torrent-max-size` 默认值一致） */
const MAX_TORRENT_SIZE = 2 * 1024 * 1024

/** 地址变化后调用 detect-type 的防抖时长（毫秒） */
const DETECT_TYPE_DEBOUNCE = 400

/** HTTP 默认连接超时（毫秒） */
const DEFAULT_CONNECT_TIMEOUT = 10000

/** HTTP 默认读取超时（毫秒） */
const DEFAULT_READ_TIMEOUT = 60000

/** aria2 选项非法时的提示文案 */
const ARIA2_OPTIONS_INVALID_MSG = 'aria2 选项必须是合法的 JSON 对象文本，例如 {"split":"16"}'

/**
 * 创建下载任务表单 Props
 */
const props = defineProps({
  /**
   * 目标用户id，0 表示公共网盘（仅管理员可写）
   */
  uid: {
    type: [Number, String],
    default: 0
  },

  /**
   * 默认保存路径（父组件当前浏览的目录）
   */
  savePath: {
    type: String,
    default: '/'
  }
})

/**
 * 组件事件
 */
const emit = defineEmits<{
  /** 用户敲回车请求提交（父组件据此触发对话框确认，保持既有约定） */
  (e: 'submit'): void
}>()

/**
 * 表单数据（提交时按当前下载类型裁剪字段）
 */
const formData = reactive({
  /** 选中的下载类型；空串表示尚未选择 */
  type: '' as DownloadTypeCode | '',

  /** 下载地址（TORRENT 文件上传模式时为空） */
  url: '',

  /** 文件保存的网盘目录 */
  savePath: props.savePath,

  /** 类型专属选项键值（由 DownloadOptionsForm 维护） */
  options: {} as Record<string, unknown>,

  /** TORRENT 来源：url（.torrent 地址）/ file（上传种子文件） */
  torrentSource: 'url' as 'url' | 'file',

  /** 种子文件 Base64 内容（纯 Base64，不含 data URL 前缀） */
  torrentBase64: '',

  /** 已选择种子文件的文件名（仅用于展示） */
  torrentFileName: '',

  /** 已选择种子文件的体积（字节，仅用于展示） */
  torrentFileSize: 0,

  /** 是否使用代理 */
  useProxy: false,

  /** 代理节点名称（创建任务时按名称指定） */
  proxy: '',

  /**
   * SSH 凭据 id（字符串，空串表示未选择）。
   *
   * 仅当下载类型为 `GIT` 且地址是 SSH 形式时提交到请求体顶层 `sshCredentialId`；
   * 非 SSH 地址携带该字段会被后端拒绝（400「仅 SSH 地址支持选择 SSH 凭据」）。
   */
  sshCredentialId: '',

  /** HTTP 请求方法 */
  method: 'GET' as RequestMethod,

  /** HTTP 附加请求头（键值行，提交时过滤空名称行） */
  headers: [] as Array<{ key: string, value: string }>,

  /** HTTP 连接超时（毫秒）；输入框绑定字符串，提交时归一化为数字 */
  connectTimeout: String(DEFAULT_CONNECT_TIMEOUT),

  /** HTTP 读取超时（毫秒）；输入框绑定字符串，提交时归一化为数字 */
  readTimeout: String(DEFAULT_READ_TIMEOUT)
})

/** 本实例的下载类型能力声明（GET /capabilities） */
const capabilities = ref<DownloadCapability[]>([])

/** 能力声明是否正在加载 */
const capsLoading = ref(false)

/** 能力声明是否已成功加载过（用于区分「加载中」与「加载成功但为空」） */
const capabilitiesLoaded = ref(false)

/** 能力声明加载失败文案 */
const capabilitiesError = ref('')

/** 当前用户可用的代理节点（GET /proxy） */
const proxyList = ref<ProxyInfo[]>([])

/** 代理节点列表是否加载中 */
const proxyLoading = ref(false)

/**
 * 当前选中的 SSH 凭据完整信息。
 *
 * 由 SshCredentialSelect 的 `update:credential` 事件同步，用于提示「地址未带用户名且凭据未配置用户名」
 * 这类服务端会拒绝的组合；不参与提交，提交只使用 {@link formData.sshCredentialId}。
 */
const selectedSshCredential = ref<SshCredentialVO | null>(null)

/** 用户选择的种子文件 */
const torrentFile = ref<File | null>(null)

/** 种子文件是否正在读取 */
const torrentReading = ref(false)

/** 提交中标记，防止重复提交 */
const submitting = ref(false)

/** 用户是否手动选择过下载类型（手动选择后 detect-type 不再覆盖，地址清空后恢复） */
let manualTypeSelected = false

/** 是否处于 detect-type 自动选型过程中（避免类型变更 watch 误判为用户手动修改） */
let autoSelectingType = false

/** detect-type 的防抖定时器 */
let detectTimer: ReturnType<typeof setTimeout> | null = null

/**
 * 判断是否为 http(s) 地址
 * @param url 待判断的地址
 * @returns 是 http(s) 地址返回 true
 */
const isHttpUrl = (url: string): boolean => {
  return /^https?:\/\/[^\s]+$/i.test(url.trim())
}

/**
 * 判断是否为 Git 支持的仓库地址（http(s) / git:// / ssh:// / git@host:path）
 * @param url 待判断的地址
 * @returns 命中任一 Git 地址形式返回 true
 */
const isGitAddress = (url: string): boolean => {
  const value = url.trim()
  if (isHttpUrl(value) || /^git:\/\/[^\s]+$/i.test(value) || /^ssh:\/\/[^\s]+$/i.test(value)) {
    return true
  }
  // scp 风格地址：git@github.com:owner/repo.git
  return /^[\w.-]+@[\w.-]+:[^\s]+$/.test(value)
}

/**
 * 判断是否为 SSH 形式的 Git 地址。
 *
 * 统一复用 T1 的 {@link isSshGitUrl}（与后端判定口径一致：`ssh://` 或 SCP 风格 `user@host:path`），
 * 用于控制 SSH 凭据下拉、用户名提示与代理可用性。
 * @param url 待判断的地址
 * @returns 是 SSH 形式返回 true
 */
const isGitSshAddress = (url: string): boolean => isSshGitUrl(url)

/**
 * 按下载类型校验下载地址格式
 * @param url 下载地址
 * @param type 下载类型
 * @returns 校验通过返回空串，否则返回可直接展示的提示文案
 */
const validateUrl = (url: string, type: DownloadTypeCode | ''): string => {
  const value = url.trim()
  if (!value) {
    return '请输入下载地址'
  }
  switch (type) {
    case 'HTTP':
      return isHttpUrl(value) ? '' : 'HTTP 下载地址必须以 http:// 或 https:// 开头'
    case 'GIT':
      return isGitAddress(value) ? '' : 'Git 仓库地址必须是 http(s)://、git://、ssh:// 或 git@host:path 形式'
    case 'MAGNET':
      return /^magnet:\?/i.test(value) ? '' : '磁力链必须以 magnet:? 开头'
    case 'TORRENT':
      return isHttpUrl(value) ? '' : '种子文件地址必须以 http:// 或 https:// 开头'
    case 'ED2K':
      return /^ed2k:\/\//i.test(value) ? '' : 'ed2k 链接必须以 ed2k:// 开头'
    default:
      return ''
  }
}

/**
 * 把本地 .torrent 文件读取为纯 Base64 字符串。
 *
 * 不能使用 FileReader.readAsDataURL：它带 `data:...;base64,` 前缀，后端只接受纯 Base64 内容。
 * @param file 用户选择的种子文件
 * @returns 纯 Base64 内容
 */
const readTorrentAsBase64 = async (file: File): Promise<string> => {
  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  let binary = ''
  // 分块转换，避免一次性传参过多导致 String.fromCharCode 栈溢出
  const CHUNK_SIZE = 0x8000
  for (let index = 0; index < bytes.length; index += CHUNK_SIZE) {
    binary += String.fromCharCode(...bytes.subarray(index, index + CHUNK_SIZE))
  }
  return btoa(binary)
}

/**
 * 尝试把文本解析为普通 JSON 对象
 * @param text 待解析文本
 * @returns 解析成功返回对象，失败（含数组、原始值、非法 JSON）返回 null
 */
const tryParseJsonObject = (text: string): Record<string, unknown> | null => {
  try {
    const parsed = JSON.parse(text)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null
    }
    return parsed as Record<string, unknown>
  } catch {
    return null
  }
}

/**
 * 把超时输入框的文本归一化为正整数毫秒值
 * @param value 输入框内容
 * @param fallback 数值非法时使用的默认值
 * @returns 合法的超时毫秒数
 */
const toTimeoutValue = (value: string, fallback: number): number => {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback
}

/**
 * 归一化提交用的 uid。
 *
 * 用户 id 为雪花id，超出 Number.MAX_SAFE_INTEGER，转成 Number 会丢精度（后端会提示「任务归属用户不存在」）；
 * 因此只有安全整数范围（如公共网盘的 0）才用 number，其余保持字符串提交（后端可正常反序列化为 Long）。
 * @param uid 表单传入的用户id
 * @returns 提交用的 uid
 */
const toPayloadUid = (uid: number | string): IdType => {
  const text = String(uid).trim()
  const numeric = Number(text)
  if (/^\d+$/.test(text) && Number.isSafeInteger(numeric)) {
    return numeric
  }
  return text
}

/**
 * 下载类型下拉项的附加属性：不可用类型灰态禁用并展示不可用原因
 * @param item 下拉项对应的能力声明
 * @returns v-list-item 的附加属性
 */
const typeItemProps = (item: Record<string, unknown>) => {
  const capability = item as unknown as DownloadCapability
  return {
    // 前置图标与任务列表的类型标签保持一致
    prependIcon: getDownloadTypeMeta(capability.type).icon,
    // 不可用类型可见但不可选，避免用户误选后提交才失败
    disabled: !capability.available,
    subtitle: capability.available ? undefined : (capability.reason || '当前不可用')
  }
}

/** 下载类型必填校验规则 */
const typeRules = [
  (value: unknown) => !!value || '请选择下载类型'
]

/** 保存路径必填校验规则 */
const savePathRules: Array<(value: string) => true | string> = [
  (value: string) => (value && value.trim() ? true : '保存路径不能为空')
]

/** HTTP 请求方法下拉项 */
const methodOptions: Array<{ title: string, value: RequestMethod }> = [
  { title: 'GET', value: 'GET' },
  { title: 'POST', value: 'POST' }
]

/** 当前选中的下载类型能力声明 */
const currentCapability = computed<DownloadCapability | null>(() => {
  return capabilities.value.find(item => item.type === formData.type) ?? null
})

/** 当前类型下发的专属选项元数据 */
const currentOptions = computed<DownloadOptionMeta[]>(() => {
  return currentCapability.value?.options || []
})

/** 是否存在可用的下载类型 */
const hasAvailableCapability = computed(() => {
  return capabilities.value.some(item => item.available)
})

/**
 * 当前表单是否为 Git SSH 地址（决定是否展示 SSH 凭据下拉并执行必填校验）。
 *
 * 与后端 `isSshGitUrl` 口径一致：`ssh://...` 或 SCP 风格 `user@host:path`；
 * `http(s)://` / `git://` 均视为非 SSH。
 */
const showSshCredential = computed(() => {
  return formData.type === 'GIT' && isSshGitUrl(formData.url)
})

/**
 * 当前地址是否为 Git 原生协议（`git://`）。
 *
 * `git://` 不支持代理（后端返回 400），也不需要 SSH 凭据，表单据此禁用代理开关与下拉。
 */
const isGitNative = computed(() => {
  return formData.type === 'GIT' && isGitNativeUrl(formData.url)
})

/**
 * 当前类型是否支持代理。
 *
 * HTTP / MAGNET / TORRENT 与 GIT 均支持（GIT 的 HTTP(S) 克隆与 SSH 克隆都可走 HTTP / SOCKS 代理）；
 * `git://` 地址是例外，模板与提交逻辑通过 {@link isGitNative} 额外拦截。
 */
const supportsProxy = computed(() => {
  if (formData.type === 'GIT') {
    return true
  }
  return formData.type === 'HTTP' || formData.type === 'MAGNET' || formData.type === 'TORRENT'
})

/** 当前是否处于 TORRENT 文件上传模式 */
const isTorrentFileMode = computed(() => {
  return formData.type === 'TORRENT' && formData.torrentSource === 'file'
})

/** 是否展示下载地址输入框（TORRENT 文件上传模式改为上传种子文件） */
const showUrlInput = computed(() => !isTorrentFileMode.value)

/** 下载地址输入框文案（label / placeholder / hint 随下载类型变化） */
const urlField = computed(() => {
  switch (formData.type) {
    case 'GIT':
      return {
        label: '仓库地址',
        placeholder: 'https://github.com/example/project.git',
        hint: isGitSshAddress(formData.url)
          ? '当前为 SSH 克隆地址，请在下方选择 SSH 凭据；地址未携带用户名时需在凭据中配置用户名'
          : '支持 http(s)://、git://、ssh:// 与 git@host:path；SSH 地址需选择 SSH 凭据，git:// 不支持代理'
      }
    case 'MAGNET':
      return {
        label: '磁力链接',
        placeholder: 'magnet:?xt=urn:btih:...',
        hint: '请粘贴完整磁力链，缺少可用节点时下载速度可能较慢'
      }
    case 'TORRENT':
      return {
        label: '.torrent 文件地址',
        placeholder: 'https://example.com/example.torrent',
        hint: '仅支持 http(s) 地址；无法提供可访问地址时可切换为「上传种子文件」'
      }
    case 'ED2K':
      return {
        label: 'ed2k 链接',
        placeholder: 'ed2k://|file|...',
        hint: 'ed2k 引擎尚未接入，提交会被服务端拒绝'
      }
    case 'HTTP':
    default:
      return {
        label: '下载地址',
        placeholder: 'https://example.com/example.zip',
        hint: '仅支持 http:// 或 https:// 直链'
      }
  }
})

/**
 * 下载地址输入框的实时校验规则。
 *
 * 空值统一在提交时提示，这里只校验非空值的格式，避免表单刚打开就出现红色错误。
 */
const urlRules = computed<Array<(value: string) => true | string>>(() => {
  if (!formData.type) {
    return []
  }
  return [
    (value: string) => {
      if (!value || !value.trim()) {
        return true
      }
      const message = validateUrl(value, formData.type)
      return message || true
    }
  ]
})

/** 代理节点必填校验规则（仅在使用代理时生效） */
const proxyRules = computed<Array<(value: string) => true | string>>(() => {
  if (!formData.useProxy) {
    return []
  }
  return [
    (value: string) => (value ? true : '请选择代理节点')
  ]
})

/**
 * SSH 凭据必填校验规则（仅 SSH 地址生效）。
 *
 * 服务端对 SSH 地址的 `sshCredentialId` 是条件必填（否则返回 400），
 * 这里在表单层提前拦截，避免用户填写完整表单后才收到错误。
 */
const sshCredentialRules = computed<Array<(value: unknown) => true | string>>(() => {
  if (!showSshCredential.value) {
    return []
  }
  return [
    (value: unknown) => {
      if (value === null || value === undefined) {
        return 'SSH 地址必须选择 SSH 凭据'
      }
      return String(value).trim() ? true : 'SSH 地址必须选择 SSH 凭据'
    }
  ]
})

/**
 * 是否需要提示用户补充 SSH 用户名。
 *
 * 私钥认证时 SSH 会话用户名来自仓库地址；地址未携带用户名（如 `ssh://host/owner/repo.git`）时，
 * 必须在凭据中配置 `username`，否则后端返回 400「SSH 地址未携带用户名」。
 * 该提示只做提醒，不阻止提交（密码方式的凭据在服务端仍可能校验通过）。
 */
const showSshUsernameWarning = computed(() => {
  if (!showSshCredential.value || !selectedSshCredential.value) {
    return false
  }
  // 地址自带用户名时无需要求凭据再配置用户名
  if (hasSshUsername(formData.url)) {
    return false
  }
  // 凭据列表只返回元信息（含 username），可据此判断是否配置了用户名
  return !(selectedSshCredential.value.username || '').trim()
})

/**
 * 加载本实例的下载类型能力声明
 * @param refresh 是否强制刷新服务端的统一配置快照
 */
const loadCapabilities = async (refresh = false) => {
  capsLoading.value = true
  capabilitiesError.value = ''
  try {
    const res = await SfcUtils.request(downloadApi.getCapabilities(refresh))
    // 响应体为 {code, businessCode, msg, data} 信封，能力列表在 data 中
    capabilities.value = res.data.data || []
    capabilitiesLoaded.value = true
    // 默认选中第一个可用类型（数组顺序通常为 HTTP 在前）
    pickDefaultType()
  } catch (err) {
    console.error(err)
    capabilities.value = []
    capabilitiesLoaded.value = false
    capabilitiesError.value = toErrorMessage(err, '获取下载类型失败')
  } finally {
    capsLoading.value = false
  }
}

/**
 * 默认选中第一个可用的下载类型（用户已有选择时保持不变）
 */
const pickDefaultType = () => {
  if (formData.type) {
    return
  }
  const firstAvailable = capabilities.value.find(item => item.available)
  if (!firstAvailable) {
    return
  }
  // 标记为自动选型，避免类型变更 watch 把默认值当成用户手动选择
  autoSelectingType = true
  formData.type = firstAvailable.type
  autoSelectingType = false
}

/**
 * 加载当前用户可见的代理节点列表（失败时静默降级为空列表）
 */
const loadProxyList = async () => {
  proxyLoading.value = true
  try {
    const res = await SfcUtils.request(downloadApi.getProxy())
    proxyList.value = res.data.data || []
  } catch (err) {
    console.error(err)
    proxyList.value = []
  } finally {
    proxyLoading.value = false
  }
}

/**
 * 按下载地址推导下载类型并自动选中。
 *
 * 无法识别（data=null）与请求失败都静默处理：自动选型只是体验增强，不应打断用户。
 * @param url 下载地址
 */
const detectDownloadType = async (url: string) => {
  try {
    const res = await SfcUtils.request(downloadApi.detectType(url))
    const detected = res.data.data
    // 无法识别不是错误，保持用户当前选择
    if (!detected) {
      return
    }
    // 请求返回时地址已变化（或已切到种子文件模式），丢弃过期结果
    if (url !== formData.url.trim() || isTorrentFileMode.value) {
      return
    }
    // 用户手动改过类型后不再自动覆盖
    if (manualTypeSelected) {
      return
    }
    // 只自动选择 capabilities 中确实可用的类型
    const capability = capabilities.value.find(item => item.type === detected)
    if (!capability || !capability.available) {
      return
    }
    if (formData.type === detected) {
      return
    }
    // 标记自动选型，让类型变更 watch 不记录为「用户手动修改」
    autoSelectingType = true
    formData.type = detected
    autoSelectingType = false
  } catch (err) {
    console.debug('[CreateDownloadForm] detect-type 调用失败，保持当前类型选择', err)
  }
}

/**
 * 收集类型专属选项。
 *
 * 只提交 capabilities 中声明过的键，避免把表单残留值传给后端；
 * aria2 选项需要提前校验 JSON 合法性，gitDepth 需要转换为 number。
 * @returns 收集到的选项与错误提示（error 非空表示校验失败）
 */
const collectOptions = (): { options: Record<string, unknown>, error: string } => {
  const options: Record<string, unknown> = {}
  for (const meta of currentOptions.value) {
    const rawValue = formData.options[meta.name]
    // 开关类选项无论用户是否修改都提交当前布尔值，保证后端拿到明确取值
    if (meta.inputType === 'switch') {
      options[meta.name] = rawValue === true || rawValue === 'true'
      continue
    }
    const text = rawValue === undefined || rawValue === null ? '' : String(rawValue).trim()
    // 文本类选项留空表示使用后端默认值，直接省略该键
    if (!text) {
      continue
    }
    // 克隆深度后端要求 number，整数形式的文本在这里转换，非整数交给后端报错
    if (meta.name === 'gitDepth') {
      options[meta.name] = /^-?\d+$/.test(text) ? Number(text) : text
      continue
    }
    // aria2 选项必须是 JSON 对象文本，提前校验避免提交后才收到 400
    if (meta.name === 'aria2Options') {
      if (tryParseJsonObject(text) === null) {
        return { options: {}, error: ARIA2_OPTIONS_INVALID_MSG }
      }
      options[meta.name] = text
      continue
    }
    options[meta.name] = text
  }
  return { options, error: '' }
}

/**
 * 收集附加请求头，过滤掉名称为空的行
 * @returns 请求头键值对象
 */
const collectHeaders = (): Record<string, string> => {
  const headers: Record<string, string> = {}
  for (const header of formData.headers) {
    const key = (header.key || '').trim()
    if (!key) {
      continue
    }
    headers[key] = (header.value || '').trim()
  }
  return headers
}

/**
 * 代理开关变化：关闭时清空已选代理，避免残留值被提交
 * @param enabled 是否开启代理
 */
const onUseProxyChange = (enabled: boolean | null) => {
  if (!enabled) {
    formData.proxy = ''
  }
}

/**
 * SSH 凭据选择变化：同步当前选中的凭据完整信息。
 *
 * 提交只使用 `formData.sshCredentialId`；这里保存完整信息仅为「地址/凭据都没有用户名」的提示。
 * @param credential 选中的凭据信息；清空选择或凭据已不存在时为 null
 */
const onSshCredentialChange = (credential: SshCredentialVO | null) => {
  selectedSshCredential.value = credential
}

/**
 * 新增一行附加请求头
 */
const addHeader = () => {
  formData.headers.push({ key: '', value: '' })
}

/**
 * 删除指定行的附加请求头
 * @param index 行下标
 */
const removeHeader = (index: number) => {
  formData.headers.splice(index, 1)
}

/**
 * 校验表单并提交创建下载任务
 * @returns 提交结果，success 为 true 表示后端已接受任务
 */
const submit = async (): Promise<{ success: boolean }> => {
  // 防止重复提交，同时避免能力列表仍在加载时提交
  if (submitting.value) {
    return { success: false }
  }
  if (capsLoading.value) {
    SfcUtils.snackbar('正在获取下载类型，请稍候')
    return { success: false }
  }
  if (capabilitiesError.value) {
    SfcUtils.snackbar('获取下载类型失败，请点击「重试」后再提交')
    return { success: false }
  }
  if (capabilities.value.length === 0) {
    SfcUtils.snackbar('当前实例没有可用的下载引擎')
    return { success: false }
  }
  const capability = currentCapability.value
  if (!formData.type || !capability) {
    SfcUtils.snackbar('请选择下载类型')
    return { success: false }
  }
  if (!capability.available) {
    SfcUtils.snackbar(`该下载类型当前不可用：${capability.reason || '未知原因'}`)
    return { success: false }
  }
  const savePath = (formData.savePath || '').trim()
  if (!savePath) {
    SfcUtils.snackbar('保存路径不能为空')
    return { success: false }
  }

  const payload: DownloadTaskCreateOpt = {
    type: formData.type,
    uid: toPayloadUid(props.uid),
    savePath
  }

  // 种子文件模式只提交 Base64 内容；地址模式按当前类型校验地址格式
  if (isTorrentFileMode.value) {
    if (!formData.torrentBase64) {
      SfcUtils.snackbar('请选择 .torrent 种子文件')
      return { success: false }
    }
    payload.torrentBase64 = formData.torrentBase64
  } else {
    const urlMessage = validateUrl(formData.url, formData.type)
    if (urlMessage) {
      SfcUtils.snackbar(urlMessage)
      return { success: false }
    }
    payload.url = formData.url.trim()

    // SSH 克隆必须选择 SSH 凭据（后端返回 400「SSH 地址必须选择 SSH 凭据（sshCredentialId）」）
    if (showSshCredential.value) {
      const credentialId = formData.sshCredentialId.trim()
      if (!credentialId) {
        SfcUtils.snackbar('SSH 地址必须选择 SSH 凭据')
        return { success: false }
      }
      // sshCredentialId 是请求体顶层字段（不是 options 键），且仅 SSH 地址携带
      payload.sshCredentialId = credentialId
    }
  }

  // 类型专属选项按 capabilities 元数据收集
  const optionResult = collectOptions()
  if (optionResult.error) {
    SfcUtils.snackbar(optionResult.error)
    return { success: false }
  }
  if (Object.keys(optionResult.options).length > 0) {
    payload.options = optionResult.options
  }

  // 代理对 HTTP / MAGNET / TORRENT / GIT 生效；git:// 地址不支持代理，不提交（后端会返回 400）
  if (supportsProxy.value && !isGitNative.value && formData.useProxy && formData.proxy) {
    payload.proxy = formData.proxy
  }

  // HTTP 专属参数：请求方法、附加请求头与超时
  if (formData.type === 'HTTP') {
    payload.method = formData.method
    const headers = collectHeaders()
    if (Object.keys(headers).length > 0) {
      payload.headers = headers
    }
    // 非法或空的超时输入回落到后端默认值
    payload.connectTimeout = toTimeoutValue(formData.connectTimeout, DEFAULT_CONNECT_TIMEOUT)
    payload.readTimeout = toTimeoutValue(formData.readTimeout, DEFAULT_READ_TIMEOUT)
  }

  submitting.value = true
  try {
    await SfcUtils.request(downloadApi.create(payload))
    SfcUtils.snackbar('创建下载任务成功')
    return { success: true }
  } catch (err) {
    // 后端业务失败是 HTTP200 + 信封 code，全局 axios 拦截器已 reject 出 msg 字符串，这里统一取文案展示
    console.error(err)
    SfcUtils.snackbar(toErrorMessage(err, '创建下载任务失败'))
    return { success: false }
  } finally {
    submitting.value = false
  }
}

/**
 * 回车快捷提交：已填写地址或种子内容时通知父组件触发对话框确认
 */
const emitSubmit = () => {
  if (formData.url.trim() || formData.torrentBase64) {
    emit('submit')
  }
}

/**
 * 监听下载类型变化：重置类型专属选项并记录「用户手动选择」状态
 */
watch(() => formData.type, (type) => {
  // 切换类型后清空旧类型选项，由 DownloadOptionsForm 按新类型的元数据补齐默认值
  formData.options = {}
  // TORRENT 之外的任何类型都使用地址输入，避免残留文件模式
  if (type !== 'TORRENT') {
    formData.torrentSource = 'url'
  }
  if (!autoSelectingType) {
    manualTypeSelected = true
  }
}, { flush: 'sync' })

/**
 * 监听下载类型 / 地址变化，联动清理不再适用的 SSH 凭据与代理配置。
 *
 * - 不再满足 SSH 条件（类型不是 GIT、地址不是 ssh:// 或 user@host:path 形式）时清空已选凭据，
 *   避免把失效的 sshCredentialId 提交给后端（非 SSH 地址携带会被拒绝）；
 * - 地址进入 git:// 原生协议时关闭代理开关并清空代理（该协议不支持代理）。
 */
watch([() => formData.type, () => formData.url], () => {
  if (!showSshCredential.value && (formData.sshCredentialId || selectedSshCredential.value)) {
    formData.sshCredentialId = ''
    selectedSshCredential.value = null
  }
  if (isGitNative.value && (formData.useProxy || formData.proxy)) {
    formData.useProxy = false
    formData.proxy = ''
  }
})

/**
 * 监听 TORRENT 来源切换：清空另一侧数据，避免提交时带上无效来源
 */
watch(() => formData.torrentSource, (source) => {
  if (source === 'file') {
    formData.url = ''
  } else {
    torrentFile.value = null
  }
})

/**
 * 监听下载地址变化：防抖后调用 detect-type 自动选型
 */
watch(() => formData.url, (url) => {
  if (detectTimer) {
    clearTimeout(detectTimer)
    detectTimer = null
  }
  const value = (url || '').trim()
  if (!value) {
    // 地址被清空后恢复可自动选型状态
    manualTypeSelected = false
    return
  }
  // TORRENT 文件上传模式不参与地址推导
  if (isTorrentFileMode.value) {
    return
  }
  // 用户手动改过类型后不再发起自动选型请求
  if (manualTypeSelected) {
    return
  }
  detectTimer = setTimeout(() => {
    detectDownloadType(value)
  }, DETECT_TYPE_DEBOUNCE)
})

/**
 * 监听种子文件选择：校验体积并读取为 Base64
 */
watch(torrentFile, async (file) => {
  // 重新选择文件时先清空上一次的内容
  formData.torrentBase64 = ''
  formData.torrentFileName = ''
  formData.torrentFileSize = 0
  if (!file) {
    return
  }
  // 前端预校验体积，避免用户上传后才被服务端拒绝
  if (file.size > MAX_TORRENT_SIZE) {
    SfcUtils.snackbar('种子文件大小不能超过 2MB，请改用 .torrent 文件地址')
    torrentFile.value = null
    return
  }
  try {
    torrentReading.value = true
    formData.torrentBase64 = await readTorrentAsBase64(file)
    formData.torrentFileName = file.name
    formData.torrentFileSize = file.size
  } catch (err) {
    console.error(err)
    SfcUtils.snackbar('读取种子文件失败，请重新选择')
    torrentFile.value = null
  } finally {
    torrentReading.value = false
  }
})

/**
 * 父组件的保存路径变化时同步到表单（值不同才写入，避免覆盖用户编辑）
 */
watch(() => props.savePath, (savePath) => {
  if (savePath !== formData.savePath) {
    formData.savePath = savePath
  }
})

/**
 * 组件挂载后初始化表单与异步数据
 */
onMounted(() => {
  formData.savePath = props.savePath
  loadCapabilities()
  loadProxyList()
})

/**
 * 组件卸载时清理防抖定时器，避免异步回调访问已卸载的组件
 */
onUnmounted(() => {
  if (detectTimer) {
    clearTimeout(detectTimer)
    detectTimer = null
  }
})

defineExpose({ submit, formData })
</script>

<script lang="ts">
import { defineComponent } from 'vue'

export default defineComponent({
  name: 'CreateDownloadForm'
})
</script>

<style lang="scss" scoped>
.create-download-form {
  // 表单内容较长，限制高度并允许内部滚动（对话框标题与底部按钮保持可见）
  max-height: 70vh;
  overflow-y: auto;
  // 预留滚动条宽度，避免滚动条出现时内容横向抖动
  padding-right: 4px;
}
</style>
