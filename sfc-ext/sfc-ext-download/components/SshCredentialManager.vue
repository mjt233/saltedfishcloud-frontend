<template>
  <div class="ssh-credential-manager">
    <!-- 内部小标题：嵌在页签等已有标题的容器中时默认不展示，避免标题重复 -->
    <div v-if="props.title" class="text-subtitle-1 font-weight-bold text-primary mb-3">
      我的 SSH 凭据
    </div>

    <!-- 工具栏：新增 / 刷新 -->
    <div class="d-flex flex-wrap align-center mb-3">
      <VBtn
        color="primary"
        prepend-icon="mdi-plus"
        class="mr-2 mb-2"
        :disabled="loading"
        @click="openCreateDialog"
      >
        新增凭据
      </VBtn>
      <VBtn
        variant="text"
        prepend-icon="mdi-refresh"
        class="mb-2"
        :loading="loading"
        @click="loadCredentials"
      >
        刷新
      </VBtn>
    </div>

    <!-- 错误态：展示后端返回的可读文案并提供重试 -->
    <VAlert v-if="loadError" type="error" variant="tonal" class="mb-3">
      <div>{{ loadError }}</div>
      <VBtn
        class="mt-2"
        size="small"
        variant="text"
        color="error"
        :loading="loading"
        @click="loadCredentials"
      >
        重试
      </VBtn>
    </VAlert>

    <!-- 加载态：首次加载时展示骨架屏，避免空白闪烁 -->
    <VCard v-if="loading && credentials.length === 0">
      <VCardText>
        <VSkeletonLoader type="list-item-three-line@3" />
      </VCardText>
    </VCard>

    <!-- 空态：还没有任何凭据时引导用户新增 -->
    <VCard v-else-if="credentials.length === 0 && !loadError">
      <VCardText class="text-center text-medium-emphasis py-8">
        <VIcon icon="mdi-key-outline" size="48" class="mb-2" />
        <div class="text-body-1">
          还没有 SSH 凭据
        </div>
        <div class="text-caption mt-1 mb-4">
          SSH 克隆需要先创建凭据（私钥或密码）
        </div>
        <VBtn color="primary" prepend-icon="mdi-plus" @click="openCreateDialog">
          新增凭据
        </VBtn>
      </VCardText>
    </VCard>

    <!-- 凭据列表 -->
    <VCard v-else>
      <VTable density="comfortable">
        <thead>
          <tr>
            <th class="text-left">
              名称
            </th>
            <th class="text-left">
              认证方式
            </th>
            <th class="text-left">
              用户名
            </th>
            <th class="text-left">
              指纹
            </th>
            <th class="text-left">
              创建时间
            </th>
            <th class="text-left" style="width: 72px;">
              操作
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="credential in credentials" :key="credential.id">
            <td class="font-weight-medium">
              {{ credential.name }}
            </td>
            <td>
              <VChip
                size="small"
                variant="tonal"
                :color="getSshAuthTypeMeta(credential.authType).color"
              >
                <VIcon :icon="getSshAuthTypeMeta(credential.authType).icon" start size="small" />
                {{ getSshAuthTypeMeta(credential.authType).label }}
              </VChip>
            </td>
            <td>{{ credential.username || '-' }}</td>
            <td>
              <div v-if="credential.fingerprint" class="d-flex align-center">
                <code class="text-caption text-no-wrap">{{ shortFingerprint(credential.fingerprint) }}</code>
                <VBtn
                  icon="mdi-content-copy"
                  size="x-small"
                  variant="text"
                  density="comfortable"
                  class="ml-1"
                  title="复制完整指纹"
                  @click="copyFingerprint(credential)"
                />
              </div>
              <span v-else>-</span>
            </td>
            <td class="text-no-wrap">
              {{ formatDateTime(credential.createAt) || '-' }}
            </td>
            <td>
              <VBtn
                icon="mdi-delete"
                size="small"
                variant="text"
                color="error"
                title="删除该 SSH 凭据"
                :loading="deletingId === credential.id"
                @click="deleteCredential(credential)"
              />
            </td>
          </tr>
        </tbody>
      </VTable>
    </VCard>
  </div>
</template>

<script setup lang="ts">
/**
 * SSH 凭据管理列表。
 *
 * 供下载页「SSH 凭据」入口与后台插件配置模板组件复用：
 * - 挂载即拉取当前登录用户的凭据列表，包含加载 / 空 / 错误（展示后端 msg + 重试）三种状态；
 * - 新增通过 `SfcUtils.openComponentDialog(SshCredentialForm, ...)` 打开表单对话框；
 * - 删除前使用 `SfcUtils.confirm` 二次确认，成功后刷新列表并 emit `change`。
 */
import { onMounted, ref } from 'vue'
import type { IdType } from 'sfc-common/model'
import type { SshCredentialAuthType, SshCredentialVO } from '../model'
import { sshCredentialApi } from '../api/ssh'
import { getSshAuthTypeMeta, shortFingerprint } from '../utils/ssh'
import { formatDateTime } from '../utils/downloadType'
import { toErrorMessage } from '../utils/error'
import SshCredentialForm from './SshCredentialForm.vue'

const SfcUtils = window.SfcUtils

/**
 * SshCredentialManager 组件 Props。
 */
interface Props {
  /**
   * 凭据接口路径（后端 config params 下发的值可能带有 `/api` 网关前缀）。
   *
   * 缺省时使用 `DEFAULT_SSH_CREDENTIAL_API`。
   */
  credentialApi?: string

  /**
   * 新增表单的默认认证方式，默认 `PRIVATE_KEY`（私钥）。
   *
   * 不在 `authTypes` 中时由表单自动回退到第一项。
   */
  defaultAuthType?: SshCredentialAuthType

  /**
   * 新增表单允许选择的认证方式列表，默认同时支持私钥与密码。
   */
  authTypes?: SshCredentialAuthType[]

  /**
   * 是否显示组件内部的小标题（默认 `false`）。
   *
   * 嵌在页签等已有标题的容器中时保持默认即可，避免出现重复标题。
   */
  title?: boolean
}

/**
 * 组件 Props（含默认值）。
 */
const props = withDefaults(defineProps<Props>(), {
  defaultAuthType: 'PRIVATE_KEY',
  authTypes: () => ['PRIVATE_KEY', 'PASSWORD'],
  title: false
})

/**
 * 组件事件定义。
 */
const emit = defineEmits<{
  /**
   * 凭据列表发生变化（新增 / 删除成功）时触发，供父组件刷新依赖该列表的数据。
   */
  (e: 'change'): void
}>()

/**
 * SshCredentialForm 暴露的实例能力（本组件只使用其中的 submit）。
 */
interface SshCredentialFormInstance {
  /**
   * 提交新增表单。
   * @returns `success` 表示是否创建成功；成功时 `data` 为新创建的凭据信息
   */
  submit: () => Promise<{ success: boolean; data?: SshCredentialVO }>
}

/**
 * 当前登录用户的 SSH 凭据列表（不包含私钥 / 口令 / 密码）。
 */
const credentials = ref<SshCredentialVO[]>([])

/**
 * 列表加载状态（首次加载时展示骨架屏，刷新时复用按钮 loading）。
 */
const loading = ref(false)

/**
 * 列表加载错误文案（空串表示当前无错误），展示后端返回的可读原因。
 */
const loadError = ref('')

/**
 * 正在删除的凭据 id（用于行内删除按钮的 loading 状态，后端 id 为字符串）。
 */
const deletingId = ref<IdType | null>(null)

/**
 * 加载当前登录用户的 SSH 凭据列表。
 *
 * 失败时保留列表现状并把后端 `msg` 写入 `loadError`，由页面内的错误提示 + 重试按钮展示。
 */
const loadCredentials = async(): Promise<void> => {
  loading.value = true
  try {
    const res = await SfcUtils.request(sshCredentialApi.list(props.credentialApi))
    credentials.value = res.data.data || []
    loadError.value = ''
  } catch (err) {
    // 错误态保留后端 msg，页面内展示并提供重试
    loadError.value = toErrorMessage(err, '加载 SSH 凭据列表失败')
  } finally {
    loading.value = false
  }
}

/**
 * 打开新增 SSH 凭据对话框。
 *
 * 表单内部会处理校验与请求，成功时刷新列表并通知父组件；失败时保持对话框打开以便用户修改。
 */
const openCreateDialog = (): void => {
  const dialog = SfcUtils.openComponentDialog(SshCredentialForm, {
    title: '新增 SSH 凭据',
    props: {
      defaultAuthType: props.defaultAuthType,
      authTypes: props.authTypes,
      credentialApi: props.credentialApi
    },
    extraDialogOptions: {
      maxWidth: '720px'
    },
    // 表单内含私钥 / 密码等内容，禁止点击外部或按 ESC 误关闭导致输入丢失
    persistent: true,
    async onConfirm() {
      const form = dialog.getInstAsForm() as unknown as SshCredentialFormInstance
      dialog.beginLoading()
      try {
        const result = await form.submit()
        if (!result.success) {
          return false
        }
        // 新增成功后刷新列表，并通知父组件（例如凭据下拉、任务创建表单）
        await loadCredentials()
        emit('change')
        return true
      } finally {
        dialog.closeLoading()
      }
    }
  })
}

/**
 * 删除指定 SSH 凭据。
 *
 * 删除后，已创建但尚未执行的 SSH 克隆任务会失败；正在执行的任务不受影响。
 * @param credential 待删除的凭据
 */
const deleteCredential = async(credential: SshCredentialVO): Promise<void> => {
  try {
    // 用户取消时 confirm 的 Promise 不会返回，后续删除逻辑不会执行
    await SfcUtils.confirm(
      `确定删除 SSH 凭据「${credential.name}」吗？\n\n删除后，已创建但尚未执行的 SSH 克隆任务会失败；正在执行的任务不受影响。`,
      '删除 SSH 凭据'
    )
  } catch {
    // 确认框异常或用户取消，直接结束
    return
  }

  deletingId.value = credential.id
  try {
    await SfcUtils.request(sshCredentialApi.delete(credential.id, props.credentialApi))
    SfcUtils.snackbar('SSH 凭据已删除')
    // 删除成功后刷新列表，并通知父组件
    await loadCredentials()
    emit('change')
  } catch (err) {
    SfcUtils.snackbar(toErrorMessage(err, '删除 SSH 凭据失败'))
  } finally {
    deletingId.value = null
  }
}

/**
 * 复制凭据完整指纹到剪贴板。
 * @param credential 需要复制指纹的凭据（无指纹时忽略）
 */
const copyFingerprint = async(credential: SshCredentialVO): Promise<void> => {
  const fingerprint = credential.fingerprint?.trim()
  if (!fingerprint) {
    return
  }
  try {
    await SfcUtils.copyToClipboard(fingerprint)
    SfcUtils.snackbar('指纹已复制')
  } catch (err) {
    SfcUtils.snackbar(toErrorMessage(err, '复制失败，请手动选择复制'))
  }
}

onMounted(() => {
  // 组件挂载后立即拉取凭据列表
  loadCredentials()
})
</script>
