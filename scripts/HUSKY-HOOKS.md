# HUSKY-HOOKS —— 提交期闸门说明

本文档说明 `.husky/` 下的 git 钩子与 `scripts/husky/` 下校验脚本的分工。AI 钩子机制见 [AGENT-HOOKS.md](./AGENT-HOOKS.md)，脚本索引见 [README.md](./README.md)。

## 1. git 钩子总览（.husky/）

| 钩子 | 触发时机 | 执行的检查 |
|---|---|---|
| `pre-commit` | 每次 commit | 分支命名校验 → `pnpm check:design` → `lint-staged`（staged 文件排版修复） |
| `commit-msg` | commit 提交信息生成后 | 提交信息格式校验（Conventional Commits） |
| `pre-push` | 每次 push | 分支命名 → `check:design` → 全量 `lint` → 全量 `typecheck` → 全量 `build` |
| `post-checkout` | 切换分支后 | 分支命名**提醒**（不拦截；git 无"创建分支"钩子，硬拦放在 pre-commit / pre-push） |

## 2. 校验脚本（scripts/husky/）

| 脚本 | 校验内容 |
|---|---|
| `check-design.mjs` | tokens 产物与 design 源同步（重建 diff）+ SPEC↔tokens 一致性 + src 写死色值扫描（`design-allow` 豁免） |
| `check-branch-name.mjs` | 分支前缀（`feature/`、`bugfix/` 等） |
| `check-commit-msg.mjs` | Conventional Commits 格式 |
| `design-consistency.mjs` | `check-design.mjs` 与 `agent/design-watch.mjs` 共用的校验逻辑（产物同步 + SPEC↔tokens + 写死色值扫描） |

## 3. 约定

- 零依赖：校验脚本只用 Node 内置模块；clone 后 `pnpm install` 即可运行（钩子里的 `pnpm check:design`、`lint-staged` 等命令依赖安装）；
- 闸门脚本以退出码表态：`exit 1` = 阻断提交/推送，stderr 写明原因与修复方式（通常是 `pnpm check:design` 或对应命令）;
- 分支命名是"提醒 + 硬拦"两段式：post-checkout 只提醒（`|| true` 不影响切换），硬拦在 pre-commit / pre-push;
- `lint-staged` 只修 staged 文件的排版（`--fix-type layout`），不改逻辑；
- 新增校验脚本放本目录并在 `scripts/README.md` 登记；修改本目录脚本需开发者确认（见根 AGENTS.md）。
