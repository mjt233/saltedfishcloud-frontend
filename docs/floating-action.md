# 右下角悬浮操作区（Floating Action）接入指南

## 1. 机制说明

### 1.1 为什么要统一悬浮操作区

多个模块如果各自用 `position: fixed; right: 24px; bottom: 24px` 渲染悬浮按钮（FAB），会出现在右下角互相重叠、点击被遮挡的问题（例如 AI 助手悬浮球曾完全遮挡管理后台的配置保存按钮）。

因此主应用提供**唯一的全局悬浮操作区**：

- 主应用 `App.vue` 中渲染唯一容器 `#sfc-floating-actions`（位于 `v-app` 内，使用 Vuetify 布局工具类）；
- 各模块（包括 `sfc-ext` 下的插件模块）通过 `FloatingAction` 组件，把悬浮按钮以 `Teleport` 方式挂载到该容器；
- 容器按 `order` 排序权重纵向堆叠所有悬浮按钮，由 Vuetify 的 flex/间距工具类统一负责定位与间距，**无需也不允许手写像素偏移**。

### 1.2 相关文件

| 文件 | 作用 |
| ---- | ---- |
| `sfc-common/components/common/FloatingActionArea.vue` | 全局悬浮操作区容器（`App.vue` 中只渲染一次） |
| `sfc-common/components/common/FloatingAction.vue` | 单个悬浮操作项：`Teleport` 到容器 + 排序 + 显隐过渡 |
| `sfc-common/components/common/floatingAction.ts` | 常量：`FLOATING_ACTION_AREA_ID`、`FLOATING_ACTION_ORDER` |
| `sfc-common/App.vue` | 渲染容器 `<FloatingActionArea />` |

容器关键信息：

- DOM id：`FLOATING_ACTION_AREA_ID = 'sfc-floating-actions'`（`FloatingAction` 内部 Teleport 目标即 `#sfc-floating-actions`）；
- 容器 class：`position-fixed right-0 bottom-0 pa-6 d-flex flex-column align-end ga-4 pointer-events-none`（全部为 Vuetify 官方工具类，无自定义定位样式）。

当前已接入的示例：

| 模块 | 按钮 | order |
| ---- | ---- | ----- |
| `sfc-common/components/common/btn/FixedBtn.vue` | 管理后台配置保存按钮 | `PAGE` |
| `sfc-common/components/common/FileExplorer/FileExplorer.vue` | 移动端 README / 新增按钮组 | `PAGE` |
| `sfc-ext/sfc-ext-ai/components/AiChatDialog.vue` | AI 助手悬浮球 | `GLOBAL` |

## 2. 快速接入

### 2.1 主模块（`sfc-common`）内接入

```vue
<template>
  <!-- 通过 FloatingAction 把按钮挂载到全局悬浮操作区，禁止自行 position: fixed 定位 -->
  <FloatingAction :order="FLOATING_ACTION_ORDER.PAGE">
    <VFab :icon="icon" :color="color" @click="onClick" />
  </FloatingAction>
</template>

<script setup lang="ts">
import FloatingAction from 'sfc-common/components/common/FloatingAction.vue'
import { FLOATING_ACTION_ORDER } from 'sfc-common/components/common/floatingAction'

/** 组件 props 定义 */
const props = defineProps({
  /** 悬浮按钮图标 */
  icon: {
    type: String,
    default: 'mdi-check'
  },
  /** 悬浮按钮颜色 */
  color: {
    type: String,
    default: 'primary'
  }
})

const emits = defineEmits<{
  (e: 'click'): void
}>()

/**
 * 点击悬浮按钮时向父组件抛出事件
 */
function onClick() {
  emits('click')
}
</script>
```

主模块内部也可以使用相对路径导入，例如 `import FloatingAction from '../FloatingAction.vue'`（参考 `FixedBtn.vue`）。

### 2.2 插件模块（`sfc-ext/*`）接入

插件对主模块的非 type 导入只能来自白名单路径（见 `build/extension/external-lib-paths.js`），悬浮操作区相关导出统一从 `sfc-common/components` 导入：

```vue
<template>
  <!-- AI 助手悬浮球：全局常驻操作使用 GLOBAL 排序 -->
  <FloatingAction :order="FLOATING_ACTION_ORDER.GLOBAL">
    <VFab
      color="primary"
      icon="mdi-robot-outline"
      size="large"
      @click="drawerOpen = !drawerOpen"
    />
  </FloatingAction>
</template>

<script setup lang="ts">
// FloatingAction、FLOATING_ACTION_ORDER 均在 sfc-common/components 的白名单导出中
import { FloatingAction, FLOATING_ACTION_ORDER } from 'sfc-common/components'
import { ref } from 'vue'

/** AI 抽屉是否打开（示例） */
const drawerOpen = ref(false)
</script>
```

> **版本要求**：插件构建时 `sfc-common` 会被外部化映射为宿主提供的 `window.Components`，因此使用本机制的插件必须与包含该导出的核心版本**同版本构建发布**。

### 2.3 `FloatingAction` 组件说明

| 属性 | 类型 | 默认值 | 说明 |
| ---- | ---- | ------ | ---- |
| `order` | `number` | `FLOATING_ACTION_ORDER.GLOBAL`（1） | 排序权重，数值越大越靠近屏幕右下角 |
| `visible` | `boolean` | `true` | 是否显示；为 `false` 时播放 Vuetify 官方 `fab-transition` 收起动画，且**不占用**悬浮操作区空间 |

- 默认插槽：放置 Vuetify `VFab`（推荐）或 `VBtn` 等按钮；一个 `FloatingAction` 内可以放多个按钮（内部为纵向 flex 列，例如移动端 README + 新增按钮组）。
- 组件内部已处理：`Teleport` 到 `#sfc-floating-actions`、鼠标事件（`pointer-events`）、排序 class（`order-*`）与显隐过渡。
- **不要在插槽内容上编写 `position: fixed` / `right` / `bottom` / `z-index` 等定位样式**，这些由统一容器负责。

## 3. 排序规则

`FLOATING_ACTION_ORDER` 定义了两档通用排序权重：

| 常量 | 值 | 用途 |
| ---- | - | ---- |
| `FLOATING_ACTION_ORDER.GLOBAL` | `1` | 全局常驻操作（如 AI 助手悬浮球），位于容器上方 |
| `FLOATING_ACTION_ORDER.PAGE` | `2` | 页面级操作（如管理后台保存按钮、移动端新增按钮），占据右下角 |

规则与建议：

- 容器是纵向 flex（`flex-column`），`order` 数值越大越靠下、越靠近屏幕右下角；多个 `order` 相同时按挂载顺序排列。
- 页面级/上下文相关的操作建议使用 `PAGE`，让它们出现在最易点击的角落；全局常驻操作使用 `GLOBAL`，自动让位到上方。
- 如需新增层级，使用大于 `2` 的数值即可（尽量在文档中说明用途，避免滥用）。
- 需要调整整体间距/边距时，优先改容器上的 Vuetify 工具类（如 `pa-6`、`ga-4`），**不要**给单个按钮写自定义像素偏移。

## 4. 显隐与过渡

- 使用 `visible` 属性控制显隐（例如管理后台保存按钮：`:visible="!hide"`），隐藏时不占用容器空间，并播放官方 `fab-transition`。
- 不要在 `FloatingAction` 外层用 `v-show` 控制显隐：`v-show` 会保留 flex 占位，导致其他悬浮按钮位置偏移。
- 不要自己编写 `.hide { opacity: 0; transform: scale(0) }` 之类的显隐样式。

## 5. 层级与鼠标事件

- 容器带有 `pointer-events-none`，`FloatingAction` 内部已带 `pointer-events-auto`，因此容器的空白区域不会拦截页面点击。
- 悬浮操作区容器不设置 `z-index`，会被 Vuetify 的覆盖层（`v-navigation-drawer`、`v-dialog`、`v-menu` 等）覆盖，这是**预期行为**（抽屉/弹层打开时不应再让悬浮按钮浮在上面）。
- **禁止**给悬浮按钮单独加超大 `z-index`（例如 `10000`）：不同挂载应用（插件通过 `SfcUtils.dyncmount` 独立挂载）存在各自的层叠上下文，超大 z-index 既不可靠，也会遮挡抽屉/对话框内容；如需调整层级，先与核心维护者确认。

## 6. 相关：插件全局覆盖层（抽屉/弹层）

插件若需要全局挂载抽屉、对话框等覆盖层组件，**不要 Teleport 到 `main`**：`main` 是路由视图渲染的 `v-main` 元素，客户端路由切换时会被销毁重建，`Teleport` 目标失效后组件将不再渲染（必须刷新页面才能恢复）。

应使用主应用提供的常驻覆盖层挂载点：

- 常量：`APP_OVERLAY_ROOT_ID`（位于 `sfc-common/components/common/appOverlay.ts`，值为 `'sfc-app-overlay-root'`），由 `App.vue` 在 `v-app` 内渲染，随 App 根组件常驻。
- 用法：

```vue
<template>
  <Teleport :to="`#${APP_OVERLAY_ROOT_ID}`">
    <v-navigation-drawer v-model="drawerOpen" location="right" :width="480">
      <!-- 抽屉内容 -->
    </v-navigation-drawer>
  </Teleport>
</template>

<script setup lang="ts">
// 插件从白名单路径导入常驻覆盖层容器 id
import { APP_OVERLAY_ROOT_ID } from 'sfc-common/components'
</script>
```

- 参考实现：`sfc-ext/sfc-ext-ai/components/AiChatDialog.vue`。
- 不要自行 Teleport 到 `body`：会丢失 `v-application` 上的字体、主题变量等继承样式。

## 7. 常见错误对照

| 错误做法 | 后果 | 正确做法 |
| ---- | ---- | ---- |
| 自己写 `position: fixed; right: 24px; bottom: 24px` | 与其它模块悬浮按钮互相遮挡、点击被拦截 | 使用 `FloatingAction` 挂载到统一容器 |
| 给悬浮按钮加 `z-index: 10000` | 在独立挂载应用的层叠上下文中不生效，或反过来遮挡抽屉/弹层 | 交由统一容器排布，不要单独设置 `z-index` |
| 用 `v-show` 控制悬浮按钮显隐 | 隐藏后仍占 flex 空间，导致其他按钮位置偏移 | 使用 `FloatingAction` 的 `visible` 属性 |
| 插件从 `sfc-common/core/...` 等非白名单路径导入悬浮操作区组件 | 构建/运行时不匹配（插件外部化依赖白名单限制） | 从 `sfc-common/components` 导入 |
| 插件把抽屉/弹层 `Teleport` 到 `main` | 客户端路由切换后目标 DOM 被销毁，组件不再渲染 | Teleport 到 `#sfc-app-overlay-root`（`APP_OVERLAY_ROOT_ID`） |
