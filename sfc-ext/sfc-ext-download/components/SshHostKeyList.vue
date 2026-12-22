<template>
  <div class="ssh-host-key-list">
    <!-- TOFU 说明：主机密钥的信任策略与常见处理方式 -->
    <VAlert type="info" variant="tonal" class="mb-3">
      <div class="font-weight-medium mb-1">
        SSH 主机信任记录（TOFU，首次使用即信任）
      </div>
      <div class="text-caption">
        首次连接未知主机时会自动信任并记录其主机密钥；若主机密钥变更导致指纹不一致，克隆会失败，
        需要删除该主机的旧记录，下一次连接会重新执行「首次信任」。
      </div>
    </VAlert>

    <!-- 过滤工具栏：connectAddress 为后端精确匹配，点击查询或回车后才生效 -->
    <div class="d-flex flex-wrap align-center mb-3">
      <VTextField
        v-model="connectAddressInput"
        label="按连接地址过滤"
        placeholder="如 github.com 或 git.example.com:2222"
        class="ssh-host-key-filter mr-2 mb-2"
        clearable
        hide-details
        @keydown.enter="applyFilter"
        @click:clear="clearFilter"
      />
      <VBtn color="primary" class="mr-2 mb-2" prepend-icon="mdi-magnify" @click="applyFilter">
        查询
      </VBtn>
      <VBtn variant="text" class="mr-2 mb-2" prepend-icon="mdi-filter-off-outline" @click="clearFilter">
        清空
      </VBtn>
      <VBtn variant="text" class="mb-2" prepend-icon="mdi-refresh" :loading="loading" @click="loadHostKeys">
        刷新
      </VBtn>
    </div>

    <!-- 加载进度：过滤 / 刷新时保持列表可见，仅在顶部展示进度条 -->
    <VProgressLinear v-if="loading" indeterminate color="primary" class="mb-3" />

    <!-- 错误态：展示后端返回的可读文案（403 时替换为权限提示）并提供重试 -->
    <VAlert v-if="loadError" type="error" variant="tonal" class="mb-3">
      <div>{{ loadError }}</div>
      <VBtn
        class="mt-2"
        size="small"
        variant="text"
        color="error"
        :loading="loading"
        @click="loadHostKeys"
      >
        重试
      </VBtn>
    </VAlert>

    <!-- 加载态：首次加载时展示骨架屏 -->
    <VCard v-if="loading && hostKeys.length === 0">
      <VCardText>
        <VSkeletonLoader type="list-item-three-line@3" />
      </VCardText>
    </VCard>

    <!-- 空态：没有匹配的信任记录 -->
    <VCard v-else-if="hostKeys.length === 0 && !loadError">
      <VCardText class="text-center text-medium-emphasis py-8">
        <VIcon icon="mdi-shield-key-outline" size="48" class="mb-2" />
        <div class="text-body-1">
          没有 SSH 主机信任记录
        </div>
        <div class="text-caption mt-1">
          使用 SSH 克隆首次连接未知主机后，会自动生成对应的信任记录
        </div>
      </VCardText>
    </VCard>

    <!-- 主机信任记录列表 -->
    <VCard v-else>
      <VTable density="comfortable">
        <thead>
          <tr>
            <th class="text-left">
              连接地址
            </th>
            <th class="text-left">
              算法类型
            </th>
            <th class="text-left">
              指纹
            </th>
            <th class="text-left">
              公钥
            </th>
            <th class="text-left">
              首次信任用户
            </th>
            <th class="text-left">
              首次信任时间
            </th>
            <th class="text-left" style="width: 72px;">
              操作
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="record in hostKeys" :key="record.id">
            <td class="font-weight-medium text-no-wrap">
              {{ record.connectAddress }}
            </td>
            <td class="text-no-wrap">
              {{ record.keyType }}
            </td>
            <td>
              <code class="text-caption">{{ shortFingerprint(record.fingerprint) }}</code>
            </td>
            <td>
              <div class="d-flex align-center">
                <code class="text-caption text-no-wrap">{{ truncateText(record.publicKey, 32, 12) }}</code>
                <VBtn
                  icon="mdi-content-copy"
                  size="x-small"
                  variant="text"
                  density="comfortable"
                  class="ml-1"
                  title="复制完整公钥"
                  @click="copyPublicKey(record)"
                />
              </div>
            </td>
            <td>{{ record.uid ?? '-' }}</td>
            <td class="text-no-wrap">
              {{ formatDateTime(record.createAt) || '-' }}
            </td>
            <td>
              <VBtn
                icon="mdi-delete"
                size="small"
                variant="text"
                color="error"
                title="删除该主机信任记录"
                :loading="deletingId === record.id"
                @click="deleteHostKey(record)"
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
 * 管理员：SSH 主机信任记录列表。
 *
 * - 主机密钥采用 TOFU 策略，首次连接未知主机时自动信任并全局记录；
 * - 支持按 `connectAddress` 精确过滤（后端查询参数）、删除旧记录以重新完成「首次信任」；
 * - 非管理员调用接口会返回信封 `code=403`，此处统一展示「仅管理员可管理 SSH 主机信任记录」。
 */
import { onMounted, ref } from 'vue'
import type { IdType } from 'sfc-common/model'
import type { SshHostKeyVO } from '../model'
import { sshHostKeyApi } from '../api/ssh'
import { shortFingerprint } from '../utils/ssh'
import { formatDateTime } from '../utils/downloadType'
import { toErrorMessage } from '../utils/error'

const SfcUtils = window.SfcUtils

/**
 * SshHostKeyList 组件 Props。
 */
interface Props {
  /**
   * 主机信任记录接口路径（后端 config params 下发的值可能带有 `/api` 网关前缀）。
   *
   * 缺省时使用 `DEFAULT_SSH_HOST_KEY_API`。
   */
  hostKeyApi?: string
}

/**
 * 组件 Props。
 */
const props = defineProps<Props>()

/**
 * SSH 主机信任记录列表。
 */
const hostKeys = ref<SshHostKeyVO[]>([])

/**
 * 列表加载状态（顶部进度条与按钮 loading 使用）。
 */
const loading = ref(false)

/**
 * 列表加载错误文案（空串表示当前无错误）。
 */
const loadError = ref('')

/**
 * 连接地址过滤输入框的内容（点击查询 / 回车后才生效）。
 *
 * `clearable` 输入框在点击清空时会把 v-model 置为 null，因此这里允许 null 并统一按空串处理。
 */
const connectAddressInput = ref<string | null>('')

/**
 * 当前生效的连接地址过滤条件（后端精确匹配，空串表示不过滤）。
 */
const activeConnectAddress = ref('')

/**
 * 正在删除的记录 id（用于行内删除按钮的 loading 状态，后端 id 为字符串）。
 */
const deletingId = ref<IdType | null>(null)

/**
 * 从请求异常中提取展示文案。
 *
 * 非管理员访问主机信任记录接口时后端返回信封 `code=403`，拦截器可能只保留含 `403` 的文案，
 * 此时统一替换为权限提示（不判断 HTTP status）。
 * @param err 请求异常
 * @param fallback 无法提取任何文案时的兜底提示
 * @returns 可直接展示的错误文案
 */
const resolveErrorMessage = (err: unknown, fallback: string): string => {
  const message = toErrorMessage(err, fallback)
  return message.includes('403') ? '仅管理员可管理 SSH 主机信任记录' : message
}

/**
 * 加载 SSH 主机信任记录列表。
 *
 * 只把「已提交」的过滤条件传给后端，输入框的实时输入不会触发请求。
 */
const loadHostKeys = async(): Promise<void> => {
  loading.value = true
  try {
    const res = await SfcUtils.request(sshHostKeyApi.list(activeConnectAddress.value || undefined, props.hostKeyApi))
    hostKeys.value = res.data.data || []
    loadError.value = ''
  } catch (err) {
    // 错误态保留后端 msg（403 时为权限提示），页面内展示并提供重试
    loadError.value = resolveErrorMessage(err, '加载 SSH 主机信任记录失败')
  } finally {
    loading.value = false
  }
}

/**
 * 应用输入框中的连接地址过滤条件（后端精确匹配），并重新加载列表。
 */
const applyFilter = (): void => {
  activeConnectAddress.value = (connectAddressInput.value || '').trim()
  loadHostKeys()
}

/**
 * 清空连接地址过滤条件并重新加载列表。
 */
const clearFilter = (): void => {
  connectAddressInput.value = ''
  activeConnectAddress.value = ''
  loadHostKeys()
}

/**
 * 删除指定的 SSH 主机信任记录。
 *
 * 删除后，下一次连接该主机会重新执行「首次信任」，仅在确认主机密钥确实已变更时使用。
 * @param record 待删除的信任记录
 */
const deleteHostKey = async(record: SshHostKeyVO): Promise<void> => {
  try {
    // 用户取消时 confirm 的 Promise 不会返回，后续删除逻辑不会执行
    await SfcUtils.confirm(
      `确定删除主机「${record.connectAddress}」的 SSH 主机信任记录吗？\n\n删除后，下一次连接该主机会重新执行「首次信任」。仅在确认主机密钥确实已变更时使用。`,
      '删除 SSH 主机信任记录'
    )
  } catch {
    // 确认框异常或用户取消，直接结束
    return
  }

  deletingId.value = record.id
  try {
    await SfcUtils.request(sshHostKeyApi.delete(record.id, props.hostKeyApi))
    SfcUtils.snackbar('SSH 主机信任记录已删除')
    // 删除成功后按当前过滤条件刷新列表
    await loadHostKeys()
  } catch (err) {
    SfcUtils.snackbar(resolveErrorMessage(err, '删除 SSH 主机信任记录失败'))
  } finally {
    deletingId.value = null
  }
}

/**
 * 复制主机公钥到剪贴板。
 * @param record 需要复制公钥的信任记录
 */
const copyPublicKey = async(record: SshHostKeyVO): Promise<void> => {
  try {
    await SfcUtils.copyToClipboard(record.publicKey)
    SfcUtils.snackbar('公钥已复制')
  } catch (err) {
    SfcUtils.snackbar(toErrorMessage(err, '复制失败，请手动选择复制'))
  }
}

/**
 * 截断过长的公钥文本，保留头尾便于人工核对。
 * @param text 原始文本
 * @param head 头部保留字符数
 * @param tail 尾部保留字符数
 * @returns 截断后的文本；原文为空时返回 `-`
 */
const truncateText = (text: string | null | undefined, head = 32, tail = 12): string => {
  const value = typeof text === 'string' ? text : ''
  if (!value) {
    return '-'
  }
  if (value.length <= head + tail) {
    return value
  }
  return `${value.slice(0, head)}...${value.slice(-tail)}`
}

onMounted(() => {
  // 组件挂载后立即拉取主机信任记录
  loadHostKeys()
})
</script>

<style scoped>
.ssh-host-key-filter {
  max-width: 360px;
  min-width: 220px;
  flex: 1 1 220px;
}
</style>
