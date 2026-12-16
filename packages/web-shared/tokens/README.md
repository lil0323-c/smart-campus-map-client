# @smart-campus-map/web-tokens

design token 封装包，是规范源目录 `packages/design/` 与 Web 各应用之间的桥梁。

## 定位

本包**不定义任何设计值**。所有 token 的唯一源文件是 `packages/design/tokens/tokens.json`（维度以源文件定义为准），本包只负责两件事：

1. 调用 packages/design 的生成器，产出 Web 端可用的产物；
2. 以 npm 包形式分发给本仓其他包使用。

**目录边界**：`packages/web-shared/tokens/dist/` 是生成产物区——只由 `pnpm build:tokens` 生成，**禁止修改**（AI 拦截与漂移检测机制见 `scripts/AGENT-HOOKS.md`）。手写内容只有封装层三件套（`package.json`、`scripts/build.mjs`、`README.md`）。

## 产物形态

同一份 token 源，三种消费层次：

- **`tokens.css`**：100+ 个 `--campus-*` CSS 变量，挂在 `:root`，供自定义样式使用；
- **TS 常量**：`colors` / `spacing` / `font` / `radius` 等对象，供 JS 逻辑使用（典型场景是 Leaflet marker 配色、热力图色带这类 CSS 管不到的场合）；
- **`campusTheme`**：完整的 antd v6 `ThemeConfig`，一键让 antd 组件符合设计规范。

## 为什么需要它

token 由设计规范统一维护，意味着改一次主色，前台、后台、组件库甚至 Flutter 端全部同步更新，各应用代码里不出现写死的色值。本包的存在让"规范 → 代码"的传递成为一条自动化的单行道。

更新与构建细节见根目录 README 与 `packages/design/README-WEB.md`
