# sites/AGENTS.md

本文件约定适用于 `sites/` 下全部前端子站（web、admin），与根 AGENTS.md 叠加生效、就近优先。

## 目录组织（src/ 归位规则）

| 目录 | 放什么 | 边界 |
| --- | --- | --- |
| `types/` | 类型定义 | 按业务域单文件（`types/auth.ts` ↔ `services/auth.ts` 一一对应）；params 与实体同域同文件；跨域复用时才提升到独立文件 |
| `enums/` | 值级枚举/常量（含派生类型） | 按业务域单文件，与 `types/` 同域同名；值级常量归 enums/，纯类型定义仍归 types/ |
| `services/` | IO 接口层 | `core/` 碰网络，业务域碰 core/，页面碰业务域 |
| `pages/` | 路由直接渲染的页面 | 每页一个目录（index.tsx + index.module.scss 同目录） |
| `layouts/` | 页面骨架/结构组合 | 含 `<Outlet/>` 或布局插槽；单用内部件（如 nav-bar）随父目录，不进 components |
| `components/` | 跨页面复用的组件 | 目录 + index.tsx；单用的不收 |
| `contexts/` | 全局状态 Provider | context 定义（context.ts）与 Provider（index.tsx）分文件（避开 react-refresh 规则） |
| `hooks/` | 自定义 hooks | |
| `utils/` | 纯函数（无 IO） | 与 services 的 IO 职责对切 |

## 样式

- sass + CSS Modules（index.module.scss 与组件同目录）；antd 组件吃 campusTheme 全局主题，不做视觉改造，自写样式只负责布局；
- 颜色/间距/圆角/阴影等一律 `var(--campus-*)` token（禁令与豁免见根 AGENTS.md「design 约束」）；
- 类名平铺为主（CSS Modules 局部作用域天然无需嵌套表达归属）；嵌套只用于状态伪类（`&:hover` 等）和一层结构关系，上限 2 层，3 层即拍平为同级类。

## 图标

- 图标统一经 `@smart-campus-map/web-icon` 的 Icon 组件消费（iconfont 源与更新流程见其 README）；禁止内联 SVG 图标、禁止引 `@ant-design/icons`（ESLint 机械拦截，含 `packages/web-shared` 共享层）；
- 图标命名：`icon-` 前缀 + 英文 kebab-case 语义名（如 `icon-logout`），同一图形多场景共用。

## 命名

- 目录/文件名 kebab-case；单文件组件用 PascalCase（文件名 = 组件名）；代码内组件 PascalCase、hook camelCase；
  例：`components/password-input/index.tsx` 导出 `PasswordInput`、`hooks/use-auth.ts` 导出 `useAuth`；
- 组件有样式或子文件 → 目录化；纯逻辑小组件可单文件（PascalCase），一旦出现样式须升级为目录。

## 导入路径

- 跨目录引用一律用别名 `@/`（指向 `src/`，在 tsconfig paths、vite.config.ts、vitest.config.ts 三处同步配置），禁止 `../` 上跳；
- 同目录文件保持 `./` 相对引用（如 `./index.module.scss`、`./context`）。

## 测试

- sites/web 已建立测试基建（vitest + jsdom + Testing Library，根命令 `pnpm test:web`）；测试与源码同目录（`*.test.ts(x)`），公共 stub 在 `src/test/setup.ts`；
- 断言面向行为（角色/文本/占位符），不断言实现细节；antd 按钮两个汉字间有自动空格（如「登 录」），按名称查询时用正则兼容（`/登\s*录/`）。

## 网络请求分工

见根 AGENTS.md「约定」中的网络请求分工条目（RPC 一律走 `services/core/request.ts`，`fetch` 仅允许在 `services/core/sse.ts`，ESLint 机械拦截）。
