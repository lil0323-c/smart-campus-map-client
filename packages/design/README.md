# packages/design

智慧校园项目的**设计规范与 design token 唯一源头**，位于 `smart-campus-map-client` monorepo 内，各端（sites / apps）同仓直接消费。

> 项目边界（不含组件实现、产品文档等）与协作规则见 [AGENTS.md](./AGENTS.md)，agent 与贡献者均需遵守。

## 目录结构

```
packages/design/
├── docs/               # 设计规范文档（DESIGN-SPEC、各维度 preview）
└── tokens/
    ├── tokens.json     # 设计 token 唯一源文件（所有产物由它生成）
    └── build.mjs       # 生成器（Node >= 18，零依赖）
```

> 本目录不存产物。产物由生成器直接输出到消费方：Web → `packages/web-shared/tokens/dist/`；Flutter → `apps/flutter/lib/gen/`（flutter 建立后启用）。

## 生成器 CLI

```bash
node tokens/build.mjs --web-out <dir>        # web 产物（css/js/d.ts）输出到指定目录
node tokens/build.mjs --dart-out <file>      # Dart 产物输出到指定文件
```

日常使用不直接调用，走仓库根命令 `pnpm build:tokens`。

## 各端消费指南

| 端 | 文档 | 说明 |
| --- | --- | --- |
| Web（sites/web、sites/admin） | [README-WEB.md](./README-WEB.md) | `@smart-campus-map/web-tokens` 三层消费（CSS 变量 / campusTheme / TS 常量） |
| Flutter（apps/flutter，待建立） | [README-FLUTTER.md](./README-FLUTTER.md) | `app_tokens.dart` 的取用方式与 Dart 使用示例 |

设计规范的背景与数值定义见 [docs/](./docs/)（DESIGN-SPEC 等）。

## token 修改与同步工作流

1. 按 AGENTS.md 的规范修改流程修改 `tokens/tokens.json`（先改 SPEC 再改源）；
2. 仓库根执行 `pnpm build:tokens` 重新生成各端产物；
3. **源（本目录）与产物（各消费方）同一次提交**。

## 版本与变更说明

token 键的删改属破坏性变更（记录与知会义务见 [AGENTS.md](./AGENTS.md)「文档维护约定」），各端同步升级时的检查项：

- Web 端：检查 `tokens.css` 变量名、`@smart-campus-map/web-tokens` 导出的常量结构是否被组件包（components）/应用引用；
- Flutter 端：检查 Dart 类字段名是否被业务代码引用（删字段是编译错误，改色值是无感变化，需人工评估）。
