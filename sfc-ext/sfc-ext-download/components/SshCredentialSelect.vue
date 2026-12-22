<template>
  <div class="ssh-credential-select">
    <!-- 凭据下拉：数据源为当前登录用户的 SSH 凭据，v-model 始终是字符串 id -->
    <v-select
      v-model="selectedId"
      :items="credentialOptions"
      item-title="name"
      item-value="id"
      :loading="loading"
      :rules="props.rules"
      :required="props.required"
      :label="fieldLabel"
      :no-data-text="noDataText"
      :menu-props="{ maxHeight: 320 }"
      hide-details="auto"
    >
      <!-- 下拉项：名称 + 认证方式 chip + 用户名/指纹短串（便于区分同名凭据） -->
      <template #item="{ props: itemProps, item }">
        <v-list-item v-bind="itemProps" :subtitle="item.subtitle">
          <template #append>
            <v-chip size="small" variant="tonal" :color="item.authMeta.color">
              {{ item.authMeta.label }}
            </v-chip>
          </template>
        </v-list-item>
      </template>
    </v-select>

    <!-- 空态提示：列表加载完成且确实没有凭据时，引导用户直接新增 -->
    <v-alert
      v-if="isEmpty"
      type="info"
      variant="tonal"
      density="compact"
      class="mt-2"
    >
      <div class="d-flex align-center flex-wrap">
        <span>还没有 SSH 凭据</span>
        <v-btn class="ml-2" size="small" variant="text" color="primary" @click="openCreate">
          新增凭据
        </v-btn>
      </div>
    </v-alert>

    <!-- 常驻入口：新增（精简表单）/ 管理（完整管理弹窗） -->
    <div class="d-flex align-center flex-wrap mt-1">
      <v-btn
        size="small"
        variant="text"
        color="primary"
        prepend-icon="mdi-plus"
        @click="openCreate"
      >
        新增凭据
      </v-btn>
      <v-btn
        size="small"
        variant="text"
        color="primary"
        prepend-icon="mdi-cog-outline"
        @click="openManager"
      >
        管理凭据
      </v-btn>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { PropType } from 'vue'
import type { SshCredentialVO } from '../model'
import type { SshAuthTypeMeta } from '../utils/ssh'
import { sshCredentialApi } from '../api'
import { getSshAuthTypeMeta, shortFingerprint } from '../utils/ssh'
import { SshCredentialService } from '../service/SshCredentialService'

const SfcUtils = window.SfcUtils

/**
 * 下拉选项结构：把后端凭据转换为 v-select 需要的扁平结构。
 *
 * `id` 统一转成字符串，保证 v-model 始终是字符串（后端 Long 可能以字符串或数字下发）。
 */
interface SshCredentialOption {
  /** 凭据 id（字符串形式，作为 v-select 的 item-value） */
  id: string

  /** 凭据名称（作为 v-select 的 item-title） */
  name: string

  /** 认证方式的展示元数据（chip 文案与颜色） */
  authMeta: SshAuthTypeMeta

  /** 副标题：用户名与指纹短串，便于区分同名凭据 */
  subtitle: string
}

/**
 * SSH 凭据下拉组件 Props
 */
const props = defineProps({
  /**
   * 选中的凭据 id。
   *
   * 后端 `Long` 可能以字符串或数字下发，组件内部统一按字符串处理；空串表示未选择。
   */
  modelValue: {
    type: [String, Number] as PropType<string | number | null>,
    default: ''
  },

  /**
   * 凭据接口基址（后端 config params 下发）。
   *
   * 缺省时使用 {@link sshCredentialApi} 的默认基址。
   */
  credentialApi: {
    type: String,
    default: undefined
  },

  /**
   * 表单校验规则，原样透传给内部 v-select（如 SSH 地址下的必填规则）。
   */
  rules: {
    type: Array as PropType<Array<(value: unknown) => true | string>>,
    default: () => []
  },

  /**
   * 是否必填。
   *
   * 该属性有双重作用：
   * 1. 透传给内部 v-select 的原生 `required` 属性，提供无障碍语义；
   * 2. 控制标签文本是否追加视觉星号（Vuetify 3/4 已移除 `.v-label--required::after` 机制，
   *    仅传 `required` 不会显示 `*`，见 {@link fieldLabel}）。
   *
   * 默认 `false` 以保持组件通用性；创建下载任务表单在 SSH 地址下传入 `required`。
   * 真正的必填校验仍由 `rules` 提供。
   */
  required: {
    type: Boolean,
    default: false
  }
})

/**
 * 组件事件
 */
const emit = defineEmits<{
  /** 选中的凭据 id 变化（空串表示未选择） */
  (e: 'update:modelValue', value: string): void

  /** 选中凭据的完整信息变化（不存在 / 已清空时为 null），供父组件做用户名等提示 */
  (e: 'update:credential', value: SshCredentialVO | null): void
}>()

/** 当前登录用户的凭据列表（原始结构，用于回传完整凭据信息） */
const credentials = ref<SshCredentialVO[]>([])

/** 凭据列表是否正在加载 */
const loading = ref(false)

/** 凭据列表是否加载失败（用于空态文案区分「没有凭据」与「加载失败」） */
const loadFailed = ref(false)

/**
 * 列表请求序号。
 *
 * 用于丢弃过期响应（例如连续切换 credentialApi 或快速刷新时，只采用最后一次请求的结果）。
 */
let loadSeq = 0

/**
 * 选中的凭据 id（字符串）。
 *
 * 对外保持 v-model 语义：get 时把 null / number 统一成字符串，set 时回传字符串。
 */
const selectedId = computed<string>({
  get() {
    if (props.modelValue === null || props.modelValue === undefined) {
      return ''
    }
    return String(props.modelValue)
  },
  set(value) {
    // v-select 清空时可能传 null，这里统一归一化为空串
    emit('update:modelValue', value === null || value === undefined ? '' : String(value))
  }
})

/** 当前选中凭据的完整信息（找不到对应 id 时为 null） */
const selectedCredential = computed<SshCredentialVO | null>(() => {
  const id = selectedId.value
  if (!id) {
    return null
  }
  return credentials.value.find(item => String(item.id) === id) ?? null
})

/** 下拉选项（携带认证方式 chip 与指纹短串等展示信息） */
const credentialOptions = computed<SshCredentialOption[]>(() => {
  return credentials.value.map((credential) => {
    const authMeta = getSshAuthTypeMeta(credential.authType)
    // 副标题依次展示用户名、指纹短串；凭据既无用户名也无指纹（密码方式）时留空
    const subtitleParts: string[] = []
    if (credential.username) {
      subtitleParts.push(`用户：${credential.username}`)
    }
    const fingerprint = shortFingerprint(credential.fingerprint)
    if (fingerprint) {
      subtitleParts.push(`指纹：${fingerprint}`)
    }
    return {
      id: String(credential.id),
      name: credential.name,
      authMeta,
      subtitle: subtitleParts.join(' · ')
    }
  })
})

/** 是否处于「没有凭据」的空态（加载中或加载失败时不展示，避免误导用户去新增） */
const isEmpty = computed(() => !loading.value && !loadFailed.value && credentials.value.length === 0)

/** v-select 无数据时的提示文案（加载失败时如实告知，避免用户误以为没有凭据） */
const noDataText = computed(() => {
  if (loading.value) {
    return '正在加载 SSH 凭据...'
  }
  return loadFailed.value ? 'SSH 凭据加载失败，请稍后重试' : '还没有 SSH 凭据'
})

/**
 * 下拉框标签文本。
 *
 * Vuetify 3/4 已移除 `.v-label--required::after` 的必填星号机制，`required` 属性只会落到原生 input，
 * 因此这里在标签文本中显式追加 `*`，保证必填在视觉上可见；原生 `required` 语义由 v-select 保留。
 * 未必填时使用默认标签「SSH 凭据」。
 */
const fieldLabel = computed<string>(() => (props.required ? 'SSH 凭据 *' : 'SSH 凭据'))

/**
 * 校验当前选中的凭据是否仍存在。
 *
 * 典型场景：在管理弹窗中删除了正在使用的凭据，列表刷新后必须清空选择，
 * 否则会把已失效的 id 提交给后端（后端返回 400「无效的 SSH 凭据」）。
 */
const ensureSelectionValid = () => {
  const current = selectedId.value
  if (!current) {
    return
  }
  const exists = credentials.value.some(item => String(item.id) === current)
  if (!exists) {
    // 通过 computed setter 触发 update:modelValue，再由 selectedCredential 监听回传 null
    selectedId.value = ''
  }
}

/**
 * 拉取当前登录用户的 SSH 凭据列表。
 *
 * 加载失败只静默记录日志（console.error），并通过 no-data-text 提示用户，
 * 避免创建表单刚打开就弹错误提示。
 */
const loadCredentials = async (): Promise<void> => {
  const requestId = ++loadSeq
  loading.value = true
  loadFailed.value = false
  try {
    const res = await SfcUtils.request(sshCredentialApi.list(props.credentialApi))
    // 过期响应直接丢弃，避免旧结果覆盖新结果
    if (requestId !== loadSeq) {
      return
    }
    credentials.value = res.data.data || []
    // 列表变化后校验选中项是否仍存在
    ensureSelectionValid()
  } catch (err) {
    if (requestId !== loadSeq) {
      return
    }
    console.error('[SshCredentialSelect] 获取 SSH 凭据列表失败', err)
    credentials.value = []
    loadFailed.value = true
  } finally {
    // 只有最新一次请求负责结束加载态
    if (requestId === loadSeq) {
      loading.value = false
    }
  }
}

/**
 * 打开「新增 SSH 凭据」精简表单。
 *
 * 新增成功后刷新列表并自动选中新凭据（服务端返回的 id 一定在最新列表中，
 * 极端情况下列表未返回时直接把返回结果补进本地列表，保证可选中）。
 */
const openCreate = async (): Promise<void> => {
  const created = await SshCredentialService.openCreateCredentialDialog({
    credentialApi: props.credentialApi
  })
  // 用户取消或新增失败时保持原有选择不变
  if (!created) {
    return
  }
  await loadCredentials()
  const createdId = String(created.id)
  if (!credentials.value.some(item => String(item.id) === createdId)) {
    // 列表刷新存在竞态时兜底：把刚新增的凭据补进本地列表，避免出现「选不中」的空状态
    credentials.value = [...credentials.value, created]
  }
  selectedId.value = createdId
}

/**
 * 打开「SSH 凭据管理」弹窗。
 *
 * 弹窗关闭后重新拉取列表：凭据可能被删除，reload 内部会校验选中项并自动清空失效选择。
 */
const openManager = async (): Promise<void> => {
  await SshCredentialService.openManagerDialog({ credentialApi: props.credentialApi })
  await loadCredentials()
}

/**
 * 重新加载凭据列表并校验当前选中项是否仍存在。
 *
 * 通过 defineExpose 暴露给父组件（例如父组件在外部条件变化后强制刷新凭据列表）。
 */
const reload = async (): Promise<void> => {
  await loadCredentials()
}

/**
 * 选中凭据变化时向父组件回传完整凭据信息（用于用户名规则提示等）。
 */
watch(selectedCredential, (credential) => {
  emit('update:credential', credential)
})

/**
 * 凭据接口基址变化时重新拉取列表（通常来自后台配置变化）。
 */
watch(() => props.credentialApi, () => {
  void loadCredentials()
})

/**
 * 组件挂载后立即拉取当前用户的凭据列表。
 */
onMounted(() => {
  void loadCredentials()
})

defineExpose({ reload })
</script>

<style scoped>
.ssh-credential-select {
  width: 100%;
}
</style>
