<template>
  <v-chip
    :color="meta.color"
    :size="size"
    :prepend-icon="meta.icon"
    variant="tonal"
    label
    class="download-type-tag"
  >
    {{ meta.label }}
  </v-chip>
</template>

<script setup lang="ts">
import { computed, type PropType } from 'vue'
import type { DownloadTypeCode } from '../model'
import { getDownloadTypeMeta } from '../utils/downloadType'

/**
 * 下载类型标签组件 Props
 */
const props = defineProps({
  /**
   * 下载类型编码。
   *
   * 允许为 null / undefined（升级前创建的历史任务 `type` 为 null）或后端新增的未知编码，
   * 此时统一展示「未知类型」通用标签。
   */
  type: {
    type: String as PropType<DownloadTypeCode | string | null | undefined>,
    default: null
  },

  /** 标签尺寸（Vuetify v-chip 的 size 取值） */
  size: {
    type: String as PropType<'x-small' | 'small' | 'default' | 'large' | 'x-large'>,
    default: 'small'
  }
})

/**
 * 类型展示元数据（名称 / 图标 / 颜色）
 */
const meta = computed(() => getDownloadTypeMeta(props.type))
</script>

<style scoped>
.download-type-tag {
  max-width: 100%;
}
</style>
