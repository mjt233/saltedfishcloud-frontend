<template>
  <BaseForm ref="formRef" :model-value="formData" :submit-action="actions.submit">
    <!-- 基础信息：名称必填且不超过 128 字符 -->
    <VTextField
      v-model="formData.name"
      label="凭据名称"
      hint="用于在选择 SSH 凭据时区分不同凭据，允许与已有凭据重名"
      persistent-hint
      maxlength="128"
      counter="128"
      :rules="validators.name"
      class="mb-4"
      required
    />

    <!-- 认证方式：仅渲染 authTypes 中允许的项 -->
    <VRadioGroup
      v-model="formData.authType"
      label="认证方式"
      inline
      hide-details
      class="mb-4"
    >
      <VRadio
        v-for="authType in availableAuthTypes"
        :key="authType"
        :value="authType"
        :label="getSshAuthTypeMeta(authType).label"
      />
    </VRadioGroup>

    <!-- SSH 用户名：密码认证必填；私钥认证下地址未带用户名时必填 -->
    <VTextField
      :key="`ssh-username-${formData.authType}`"
      v-model="formData.username"
      :label="isPasswordMode ? 'SSH 用户名' : 'SSH 用户名（可选）'"
      :hint="isPasswordMode
        ? '密码认证必须填写 SSH 登录用户名'
        : '仓库地址已带用户名（如 git@host:...）时可留空，地址不带用户名时必须填写'"
      persistent-hint
      :rules="validators.username"
      :required="isPasswordMode"
      class="mb-4"
    />

    <!-- 私钥认证专属字段 -->
    <template v-if="!isPasswordMode">
      <VTextarea
        v-model="formData.privateKey"
        label="SSH 私钥"
        placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
        rows="4"
        auto-grow
        :hint="privateKeyHint"
        persistent-hint
        :rules="validators.privateKey"
        class="mb-4"
        required
      />

      <VTextField
        v-model="formData.passphrase"
        :type="showPassphrase ? 'text' : 'password'"
        :append-inner-icon="showPassphrase ? 'mdi-eye-off' : 'mdi-eye'"
        label="私钥口令（可选）"
        hint="加密私钥需要填写；内容按原样提交，不会去除首尾空格"
        persistent-hint
        class="mb-4"
        @click:append-inner="showPassphrase = !showPassphrase"
      />
    </template>

    <!-- 密码认证专属字段 -->
    <template v-else>
      <VTextField
        v-model="formData.password"
        :type="showPassword ? 'text' : 'password'"
        :append-inner-icon="showPassword ? 'mdi-eye-off' : 'mdi-eye'"
        label="SSH 登录密码"
        hint="内容按原样提交，不会去除首尾空格"
        persistent-hint
        :rules="validators.password"
        class="mb-4"
        required
        @click:append-inner="showPassword = !showPassword"
      />
    </template>

    <!-- 安全提示：凭据以明文保存在离线下载服务本地数据库 -->
    <VAlert type="info" variant="tonal" class="mt-2">
      <div class="font-weight-medium mb-1">
        安全提示
      </div>
      <div class="text-caption">
        私钥 / 口令 / 密码以明文保存在离线下载服务本地数据库（download.db），接口不会回显、日志已脱敏。
        建议使用仅授权必要仓库的部署密钥（Deploy Key），不要使用个人主密钥。
      </div>
    </VAlert>
  </BaseForm>
</template>

<script setup lang="ts">
/**
 * SSH 凭据新增表单。
 *
 * 供下载页「SSH 凭据」入口与后台插件配置模板组件复用：
 * - 使用 `BaseForm + defineForm + Validators` 实现表单校验与提交；
 * - 认证方式切换时只渲染并校验对应字段（私钥 / 密码）；
 * - `passphrase` / `password` 不做 trim，按用户输入原样提交。
 */
import { computed, reactive, ref, watch, type Ref } from 'vue'
import type { FormFieldType } from 'sfc-common'
import { defineForm, Validators } from 'sfc-common'
import type { CommonForm } from 'sfc-common'
import type { SshCredentialAuthType, SshCredentialCreateParam, SshCredentialVO } from '../model'
import { sshCredentialApi } from '../api/ssh'
import { getSshAuthTypeMeta } from '../utils/ssh'
import { toErrorMessage } from '../utils/error'

const SfcUtils = window.SfcUtils

/**
 * 私钥内容允许的最大字节数（UTF-8 编码后 32KB，与后端限制一致）。
 */
const MAX_PRIVATE_KEY_BYTES = 32 * 1024

/**
 * SshCredentialForm 组件 Props。
 */
interface Props {
  /**
   * 新增表单的默认认证方式，默认 `PRIVATE_KEY`（私钥）。
   *
   * 不在 `authTypes` 中时自动回退到 `authTypes` 的第一项。
   */
  defaultAuthType?: SshCredentialAuthType

  /**
   * 允许选择的认证方式列表，默认同时支持私钥（`PRIVATE_KEY`）与密码（`PASSWORD`）。
   */
  authTypes?: SshCredentialAuthType[]

  /**
   * 凭据接口路径（后端 config params 下发的值可能带有 `/api` 网关前缀）。
   *
   * 缺省时使用 `DEFAULT_SSH_CREDENTIAL_API`。
   */
  credentialApi?: string
}

/**
 * 组件 Props（含默认值）。
 */
const props = withDefaults(defineProps<Props>(), {
  defaultAuthType: 'PRIVATE_KEY',
  authTypes: () => ['PRIVATE_KEY', 'PASSWORD']
})

/**
 * 组件事件定义。
 */
const emit = defineEmits<{
  /**
   * 凭据创建成功事件。
   * @param credential 新增后的凭据信息（含指纹，不含私钥 / 口令 / 密码）
   */
  (e: 'success', credential: SshCredentialVO): void
}>()

/**
 * SSH 凭据新增表单数据。
 */
interface SshCredentialFormData {
  /** 凭据名称（必填，≤128 字符） */
  name: string

  /** 认证方式 */
  authType: SshCredentialAuthType

  /** SSH 登录用户名（密码认证必填；私钥认证可选） */
  username: string

  /** 私钥内容（私钥认证必填，提交时保持原文） */
  privateKey: string

  /** 私钥口令（私钥认证可选，**不 trim**） */
  passphrase: string

  /** 登录密码（密码认证必填，**不 trim**） */
  password: string
}

/**
 * 表单组件引用（BaseForm / CommonForm 实例）。
 */
const formRef = ref() as Ref<CommonForm>

/**
 * 可供选择的认证方式列表。
 *
 * 过滤掉非法取值并去重；结果为空时回退到两种内置认证方式，保证单选组始终有选项。
 */
const availableAuthTypes = computed<SshCredentialAuthType[]>(() => {
  const validTypes: SshCredentialAuthType[] = []
  // 兼容后端下发 null / 非数组等异常配置，回退到两种内置认证方式
  const configuredAuthTypes = Array.isArray(props.authTypes) ? props.authTypes : []
  for (const authType of configuredAuthTypes) {
    if ((authType === 'PRIVATE_KEY' || authType === 'PASSWORD') && !validTypes.includes(authType)) {
      validTypes.push(authType)
    }
  }
  return validTypes.length > 0 ? validTypes : ['PRIVATE_KEY', 'PASSWORD']
})

/**
 * 计算表单初始认证方式：优先使用 `defaultAuthType`，不在允许列表中时使用第一项。
 * @returns 表单初始认证方式
 */
const resolveInitialAuthType = (): SshCredentialAuthType => {
  const authTypes = availableAuthTypes.value
  return authTypes.includes(props.defaultAuthType) ? props.defaultAuthType : authTypes[0]
}

/**
 * 创建表单初始数据。
 * @returns 全新的表单数据对象
 */
const createDefaultFormData = (): SshCredentialFormData => ({
  name: '',
  authType: resolveInitialAuthType(),
  username: '',
  privateKey: '',
  passphrase: '',
  password: ''
})

/**
 * 表单数据对象（预先声明为 reactive，便于在校验规则中读取当前认证方式）。
 */
const formData = reactive<SshCredentialFormData>(createDefaultFormData())

/**
 * 是否处于密码认证模式（决定渲染私钥字段还是密码字段）。
 */
const isPasswordMode = computed<boolean>(() => formData.authType === 'PASSWORD')

/**
 * 计算字符串按 UTF-8 编码后的字节长度，用于校验私钥大小上限。
 * @param text 待计算的字符串
 * @returns UTF-8 字节数
 */
const getUtf8ByteLength = (text: string): number => new TextEncoder().encode(text).length

/**
 * 私钥输入框的提示文案（包含当前已输入内容的字节数，便于用户判断是否超限）。
 */
const privateKeyHint = computed<string>(() => {
  return `支持 OpenSSH / PEM 格式，UTF-8 编码最大 32KB（当前 ${getUtf8ByteLength(formData.privateKey)} 字节）`
})

/**
 * 提交新增凭据请求。
 *
 * 请求异常在此处捕获并展示 `toErrorMessage` 文案，返回 `null` 表示失败，
 * 避免调用方（CommonForm.submit）再次弹出一条重复的错误提示。
 * @returns 新增成功返回凭据信息，失败返回 `null`
 */
const submitCredential = async(): Promise<SshCredentialVO | null> => {
  // 每次提交前清空上一次的结果，避免复用旧凭据
  createdCredential = null
  try {
    const res = await SfcUtils.request(sshCredentialApi.create(buildCreateParam(), props.credentialApi))
    const credential = res.data.data
    createdCredential = credential

    // 展示后端计算出的指纹，便于用户确认私钥 / 口令被正确解析（无指纹时使用普通成功提示）
    const fingerprint = credential?.fingerprint?.trim()
    SfcUtils.snackbar(fingerprint ? `SSH 凭据创建成功，指纹：${fingerprint}` : 'SSH 凭据创建成功', 4000)
    emit('success', credential)
    return credential
  } catch (err) {
    // 请求失败：统一展示后端返回的可读文案
    SfcUtils.snackbar(toErrorMessage(err, '创建 SSH 凭据失败'))
    return null
  }
}

/**
 * 最近一次成功创建的凭据，供暴露给父组件的 `submit` 返回。
 */
let createdCredential: SshCredentialVO | null = null

/**
 * 组装新增凭据请求参数。
 *
 * 仅携带当前认证方式需要的字段；口令 / 密码按原样提交（不 trim），
 * 名称与用户名会去除首尾空白（空用户名不携带）。
 * @returns 新增凭据请求参数
 */
const buildCreateParam = (): SshCredentialCreateParam => {
  const param: SshCredentialCreateParam = {
    name: formData.name.trim(),
    authType: formData.authType
  }

  // 用户名在两种认证方式下都可能使用，统一 trim 后提交（空串时不携带）
  const username = formData.username.trim()
  if (username) {
    param.username = username
  }

  if (formData.authType === 'PRIVATE_KEY') {
    // 私钥保持原样提交，避免破坏 OpenSSH / PEM 格式
    param.privateKey = formData.privateKey
    // 口令不允许 trim，原样提交
    if (formData.passphrase) {
      param.passphrase = formData.passphrase
    }
  } else {
    // 密码不允许 trim，原样提交
    param.password = formData.password
  }
  return param
}

/**
 * 表单实例（BaseForm + defineForm 的标准表单）。
 */
const formInst = defineForm({
  actions: {
    /**
     * 表单提交动作：调用新增凭据接口。
     * @returns 新增成功返回凭据信息，失败返回 `null`
     */
    submit: submitCredential
  },
  formData,
  formRef,
  validators: {
    name: [
      // 名称必填（忽略首尾空白，避免只输入空格）
      (value: FormFieldType) => String(value ?? '').trim().length > 0 || '请输入 SSH 凭据名称',
      Validators.maxLen('SSH 凭据名称不能超过 128 个字符', 128)
    ],
    username: [
      // 仅密码认证要求用户名必填；私钥认证下用户名可选
      (value: FormFieldType) => !isPasswordMode.value || String(value ?? '').trim().length > 0 || '密码认证需要填写 SSH 用户名'
    ],
    privateKey: [
      // 私钥认证时私钥内容必填（提交时仍按原文提交）
      (value: FormFieldType) => String(value ?? '').trim().length > 0 || '请填写 SSH 私钥内容',
      // 前端预校验大小，避免超限请求被后端 422 拒绝
      (value: FormFieldType) => getUtf8ByteLength(String(value ?? '')) <= MAX_PRIVATE_KEY_BYTES || '私钥内容不能超过 32KB'
    ],
    password: [
      // 密码不允许 trim，仅判断是否为空串
      (value: FormFieldType) => String(value ?? '').length > 0 || '请填写 SSH 登录密码'
    ]
  },
  throwError: true
})

const { actions, validators } = formInst

/**
 * 私钥口令是否明文显示（默认隐藏，点击输入框图标切换）。
 */
const showPassphrase = ref(false)

/**
 * 登录密码是否明文显示（默认隐藏，点击输入框图标切换）。
 */
const showPassword = ref(false)

/**
 * 提交表单（前端校验 + 调用新增接口）。
 *
 * 供 `SfcUtils.openComponentDialog` 的 `onConfirm` 以及父组件直接调用；
 * 无论成功失败都会通过 snackbar 给出反馈，是否关闭对话框由父组件根据返回值决定。
 * @returns `success` 表示是否创建成功；成功时 `data` 为新创建的凭据信息
 */
const submit = async(): Promise<{ success: boolean; data?: SshCredentialVO }> => {
  // BaseForm 尚未挂载时无法校验 / 提交，直接返回失败
  if (!formRef.value) {
    SfcUtils.snackbar('表单尚未初始化，请稍后重试')
    return { success: false }
  }

  try {
    // showError:false 关闭 CommonForm 自带气泡，统一由本方法 / submitCredential 展示 toErrorMessage
    const result = await formInst.submit({ showError: false })
    if (!result.success) {
      // 表单校验未通过时展示具体校验错误
      SfcUtils.snackbar(toErrorMessage(result.err, '请检查 SSH 凭据表单'))
      return { success: false }
    }
    if (!createdCredential) {
      // 请求异常已在 submitCredential 内提示过，这里不再重复
      return { success: false }
    }
    return { success: true, data: createdCredential }
  } catch (err) {
    SfcUtils.snackbar(toErrorMessage(err, '创建 SSH 凭据失败'))
    return { success: false }
  }
}

/**
 * 监听认证方式变化：切换后立即隐藏口令 / 密码明文，避免切换后仍停留在明文展示状态。
 */
watch(() => formData.authType, () => {
  showPassphrase.value = false
  showPassword.value = false
})

/**
 * 暴露给父组件的方法：保留 CommonForm 标准能力（validate 等），
 * 并提供返回新凭据信息的 `submit`。
 */
defineExpose({ ...formInst, submit })
</script>
