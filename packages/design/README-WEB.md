# Web 端消费指南

本文面向 **smart-campus-map-client** monorepo 的 sites/web、sites/admin 应用开发者，介绍如何在前端消费 packages/design 产出的 design token。

## @smart-campus-map/web-tokens

`@smart-campus-map/web-tokens` 包（`packages/web-shared/tokens/`）的构建脚本是薄封装，实际调用 `packages/design/tokens/build.mjs --web-out <tokens包dist>`：

```bash
pnpm build:tokens   # 仓库根命令：从 packages/design 的 tokens.json 生成 tokens/dist/
```

token 包有三个消费层次，按需取用。

### a) CSS 变量：tokens.css

在应用入口引入一次：

```ts
import '@smart-campus-map/web-tokens/tokens.css';
```

所有变量挂在 `:root` 上，命名规律为 `--campus-<类别>-<名称>`，共 100+ 个。类别包括 `color`、`spacing`、`font-size`、`line-height`、`radius`、`shadow`、`control-height`、`motion-duration`、`z`、`breakpoint`、`modal-width`、`drawer-width`、`avatar-size`。颜色另有三态后缀（`-hover` / `-bg`）和 20% 透明度变体（`-a20`）。

自定义组件中直接用 `var(...)`：

```css
.poi-popup {
  padding: var(--campus-spacing-lg);            /* 16px */
  border-radius: var(--campus-radius-lg);       /* 12px */
  box-shadow: var(--campus-shadow-card);        /* 0 2px 12px rgba(0,0,0,.06) */
  z-index: var(--campus-z-drawer);              /* 1000 */
  background: var(--campus-color-bg-container); /* #FFFFFF */
  color: var(--campus-color-text-secondary);    /* #666666 */
}
```

### b) antd 主题：campusTheme

`campusTheme` 是一份完整的 antd v6 `ThemeConfig`（含 `token` 与 `components` 级覆盖），从 `./theme` 子路径导入：

```tsx
import { ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { campusTheme } from '@smart-campus-map/web-tokens/theme';

<ConfigProvider theme={campusTheme} locale={zhCN}>
  <App />
</ConfigProvider>
```

> 注意：若上层已有封装好的 ConfigProvider 组合（如 components 包提供的 CampusProvider），应用侧一般无需直接写这段；
> 这里仅说明原理，供不使用封装层的自定义场景（或调试主题映射）参考。

### c) TS 常量：JS 逻辑里读 token

从包根导入常量对象（`colors` / `spacing` / `font` / `radius` / `shadow` / `controlHeight` / `motion` / `zIndex` / `breakpoint` / `modalWidth` / `drawerWidth`），用于 CSS 管不着的 JS 逻辑——典型场景是 Leaflet 地图的 marker 配色与热力图 gradient 色带：

```ts
import { colors } from '@smart-campus-map/web-tokens';

// Leaflet 分类 marker 颜色
const markerColor = colors.category.landscape.default; // '#3FA692'

// 热力图色带（gradient 的 key 是 0-1 强度，value 是真实 token 色值）
const heatGradient = {
  0.2: colors.palette.teal,    // '#3FA692'
  0.5: colors.palette.apricot, // '#F2A65A'
  1.0: colors.palette.red,     // '#D9574E'
};
```

三态颜色挂在各自分组下：`colors.primary.default / .hover / .bg`，功能色（`success` / `warning` / `danger` / `info`）与分类色（`colors.category.landscape / academic / life / sport`）结构相同。

## Web 侧同步步骤

packages/design 源更新后，仓库根执行：

```bash
pnpm build:tokens   # 刷新 packages/web-shared/tokens/dist
```

源与产物需同一次提交；`pnpm check:design` 可校验同步状态。完整流程见 [README.md](./README.md)。
