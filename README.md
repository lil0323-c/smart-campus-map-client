# smart-campus-map-client

智慧校园（河中医）客户端 monorepo：`sites/`（站点应用）+ `apps/`（移动端应用）+ `packages/`（共享层）三层结构，统一消费同一份设计规范与 design token。

## 项目组成

| 模块 | 包名/标识 | 介绍 |
| --- | --- | --- |
| `sites/web/` | `@smart-campus-map/web` | 河中医智慧校园前台，面向师生的校园导览应用 |
| `sites/admin/` | `@smart-campus-map/admin` | 河中医智慧校园管理后台，面向运营/管理员的 POI 数据维护工具 |
| `sites/miniapp/` | （占位） | 小程序端，规划位，开工时建立 |
| `apps/flutter/` | `campus_map_app` | Flutter 移动端，规划位，开工时建立 |
| `apps/android/` | （占位） | 原生 Android，规划位，开工时建立 |
| `apps/ios/` | （占位） | 原生 iOS，规划位，开工时建立 |
| `packages/design/` | （规范源） | 设计规范与 design token 唯一源头（规范文档 + tokens.json + 生成器），全端共享，不存产物 |
| `packages/web-shared/ui/` | `@smart-campus-map/web-ui` | web 端 UI 基础库：antd 二次封装（主题注入 CampusProvider + 通用基础组件，无业务语义） |
| `packages/web-shared/components/` | `@smart-campus-map/web-components` | web / admin 通用业务组件（依赖 ui），规划位，首个业务组件出现时建立 |
| `packages/web-shared/icon/` | `@smart-campus-map/web-icon` | web 端图标包：iconfont 源（SVG symbol）+ Icon 组件，全站统一图标出口 |
| `packages/web-shared/tokens/` | `@smart-campus-map/web-tokens` | design token 封装包。dist 产物由 design 生成器产出，本包负责构建与分发 |
| `scripts/` | （仓库脚本） | 校验与守卫脚本，被 husky 钩子与 AI 约束层调用，清单见 [scripts/README.md](scripts/README.md) |

## 技术栈

- **sites/（web、admin）**：React 19 + TypeScript + antd v6（主题由 design token 驱动 `campusTheme`）+ Vite 5 + react-router-dom + sass；`/api` 请求由 Vite dev 代理转发直连后端；sites/web 业务测试用 vitest + jsdom + Testing Library（`pnpm test:web`）
- **apps/**：Flutter / 原生，规划位，开工时按需引入
- **工程化（全仓）**：pnpm workspace + eslint + lint-staged + husky 钩子链（详见下文「Git 钩子」）

## 快速开始

```bash
pnpm install
pnpm build:tokens                  # 首次必跑：从 packages/design 生成 token 产物
pnpm dev:web                       # 前台 http://localhost:5173
pnpm dev:admin                     # 后台 http://localhost:5174
```

| 命令 | 说明 |
| --- | --- |
| `pnpm build:tokens` | 从 packages/design 重新生成 token 产物（web 出口 → web-shared/tokens/dist） |
| `pnpm check:design` | design 约束校验（检查内容见 [scripts/README.md](scripts/README.md)） |
| `pnpm check:structure` | 结构一致性检查（sites 登记 / 引用路径 / 集合一致性 / 文档↔现实） |
| `pnpm check:confirm-set` | 确认集三处一致性（pre-tool-guard ↔ settings.ask ↔ AGENTS.md） |
| `pnpm test:hooks` | 钩子与校验脚本的行为单测（vitest） |
| `pnpm test:web` | sites/web 业务测试（vitest + jsdom + Testing Library） |
| `pnpm test:watch` | 单测 watch 模式（改动自动重跑，开发调试用） |
| `pnpm test:coverage` | 同上并输出覆盖率报告（V8 provider，HTML 报告在 `coverage/`）；husky 主流程走子进程验证，进程边界外不计入属正常 |
| `pnpm lint` | eslint 全仓校验（规则见根 `.eslintrc.cjs`） |
| `pnpm dev:web` / `pnpm dev:admin` | 启动前台 / 后台开发服务器 |
| `pnpm typecheck` | 全部包类型检查 |
| `pnpm build` | 生产构建（tokens → web → admin） |
| `pnpm build:web` / `pnpm build:admin` | 单独构建前台 / 后台 |
| `pnpm preview:web` / `pnpm preview:admin` | 本地预览前台 / 后台的生产构建产物 |

## Git 钩子（husky）

本仓用 husky 管理 git 钩子（`.husky/` 随仓库分发，`pnpm install` 时自动生效），commit / push 前自动跑分支命名、design 校验、lint、typecheck、build、提交信息等闸门。各钩子执行的检查链见 [scripts/HUSKY-HOOKS.md](scripts/HUSKY-HOOKS.md)；分支命名与提交信息规范等规则详见 [AGENTS.md](AGENTS.md)。

## 设计理念

视觉与交互规范由 `packages/design/` 统一定义：各端（Web / Flutter / 原生 / 小程序）消费同一份 token 产物（CSS 变量、TS 常量、antd ThemeConfig、Dart 常量等），保证跨端一致。组件实现归各端，规范定义归 `packages/design/`，边界清晰。

各模块的详细介绍见对应目录下的 README。
