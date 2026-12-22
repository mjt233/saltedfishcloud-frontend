<template>
  <v-row class="download-options-form" density="comfortable">
    <v-col
      v-for="node in configNodes"
      :key="props.type + ':' + node.name"
      cols="12"
      :md="isFullWidthNode(node) ? 12 : 6"
    >
      <config-node
        :node="node"
        dense
        :show-change="false"
        :show-describe="false"
        :use-inner-label="false"
        @change="val => onChange(node.name, val)"
      />
    </v-col>
  </v-row>
</template>

<script setup lang="ts">
import { computed, watch, type PropType } from 'vue'
import type { ConfigNodeInputType, ConfigNodeModel } from 'sfc-common/model'
import { ConfigNode } from 'sfc-common/components'
import type { DownloadOptionMeta } from '../model'

/**
 * 下载类型专属选项表单 Props
 */
const props = defineProps({
  /**
   * 选项元数据列表，来自 `GET /capabilities` 响应里对应类型的 `options` 字段
   */
  options: {
    type: Array as PropType<DownloadOptionMeta[]>,
    default: () => []
  },

  /**
   * 当前选项键值对象（配合 v-model 使用），键为选项名，值为选项当前值
   */
  modelValue: {
    type: Object as PropType<Record<string, unknown>>,
    default: () => ({})
  },

  /**
   * 当前下载类型编码。
   *
   * 仅用于在切换类型时通过 `:key` 强制重建 ConfigNode 控件：
   * ConfigNode 内部会把节点值缓存到局部状态，不重建会残留上一个类型的选项值。
   */
  type: {
    type: String,
    default: ''
  }
})

/**
 * 组件事件
 */
const emit = defineEmits<{
  /** 选项值整体更新事件（单值变更也会合并后整体回传，简化父组件处理） */
  (e: 'update:modelValue', value: Record<string, unknown>): void
}>()

/**
 * 把后端下发的选项控件类型映射为 ConfigNode 支持的输入类型。
 *
 * 后端当前只会下发 text / textarea / switch，未识别的取值统一退化为单行文本，
 * 避免渲染出空白节点导致用户看不到该选项。
 * @param inputType 后端下发的控件类型
 * @returns ConfigNode 的输入类型
 */
const toConfigNodeInputType = (inputType: string): ConfigNodeInputType => {
  if (inputType === 'switch') {
    return 'switch'
  }
  if (inputType === 'textarea') {
    return 'textarea'
  }
  return 'text'
}

/**
 * 把字符串形式的默认值按控件类型转换为实际值。
 *
 * 后端 `defaultValue` 统一以字符串下发（如 `"0"`、`"false"`），
 * 开关需要布尔值，文本类保持字符串。
 * @param meta 选项元数据
 * @returns 转换后的默认值
 */
const toDefaultValue = (meta: DownloadOptionMeta): string | boolean => {
  if (meta.inputType === 'switch') {
    return meta.defaultValue === 'true'
  }
  return meta.defaultValue ?? ''
}

/**
 * 计算选项排序权重。
 *
 * 后端把 long 类型的 `sort` 序列化为字符串，缺失或非法时按 0 处理，保证排序稳定。
 * @param meta 选项元数据
 * @returns 排序权重
 */
const toSortWeight = (meta: DownloadOptionMeta): number => {
  const weight = Number(meta.sort)
  return Number.isFinite(weight) ? weight : 0
}

/**
 * 过滤掉 hide 的选项并按 sort 升序排列后的选项元数据
 */
const visibleOptions = computed<DownloadOptionMeta[]>(() => {
  return props.options
    .filter(meta => !meta.hide)
    .slice()
    .sort((a, b) => toSortWeight(a) - toSortWeight(b))
})

/**
 * 按选项元数据计算默认值对象（切换下载类型时用于重置表单）
 * @returns 选项名 → 默认值
 */
const computeDefaults = (): Record<string, unknown> => {
  const defaults: Record<string, unknown> = {}
  for (const meta of visibleOptions.value) {
    defaults[meta.name] = toDefaultValue(meta)
  }
  return defaults
}

/**
 * 渲染用的 ConfigNode 模型列表（当前值与默认值合并）
 */
const configNodes = computed<ConfigNodeModel[]>(() => {
  return visibleOptions.value.map(meta => {
    const defaultValue = toDefaultValue(meta)
    const currentValue = props.modelValue[meta.name]
    return {
      name: meta.name,
      title: meta.title || meta.name,
      inputType: toConfigNodeInputType(meta.inputType),
      describe: meta.describe || '',
      defaultValue,
      // 表单不展示「值是否被修改」的标记，这里无需记录原值
      originValue: '',
      // 父组件已填过值时优先使用，缺失时回落到元数据默认值
      value: currentValue === undefined || currentValue === null ? defaultValue : currentValue,
      mask: !!meta.mask,
      required: !!meta.required,
      readonly: !!meta.readonly,
      disabled: !!meta.disabled
    }
  })
})

/**
 * 判断配置节点是否独占一行。
 *
 * 多行文本（含 aria2 选项）内容较长，占满整行可读性更好，其余选项按两列排布。
 * @param node 配置节点模型
 * @returns 需要独占一行返回 true
 */
const isFullWidthNode = (node: ConfigNodeModel): boolean => {
  return node.inputType === 'textarea' || node.name === 'aria2Options'
}

/**
 * 单个选项值变更处理：与现有值合并后整体回传父组件
 * @param name 选项键名
 * @param value 新值
 */
const onChange = (name: string, value: unknown) => {
  emit('update:modelValue', { ...props.modelValue, [name]: value })
}

/**
 * 按当前选项元数据重置选项值。
 *
 * 下载类型变化时由父组件清空 options，这里再按新类型的元数据补齐默认值；
 * 与当前值完全一致时跳过，避免无意义的父子组件循环更新。
 */
const resetToDefaults = () => {
  const defaults = computeDefaults()
  const currentKeys = Object.keys(props.modelValue)
  const defaultKeys = Object.keys(defaults)
  const isSame = currentKeys.length === defaultKeys.length &&
    defaultKeys.every(key => props.modelValue[key] === defaults[key])
  if (isSame) {
    return
  }
  emit('update:modelValue', defaults)
}

/**
 * 监视下载类型与选项元数据变化：切换类型或选项集合变化时重建控件并重置默认值
 */
watch([() => props.type, () => props.options], () => {
  resetToDefaults()
}, { immediate: true, deep: false })
</script>

<script lang="ts">
import { defineComponent } from 'vue'

export default defineComponent({
  name: 'DownloadOptionsForm'
})
</script>
