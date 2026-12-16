# AGENTS.md

本文件面向在本仓库工作的 AI agent 与开发者。子目录可有各自的 AGENTS.md，在其范围内与本文叠加生效、**就近优先**；首次改动某个子目录前读一次其 AGENTS.md。

## 项目概述

智慧校园（河中医）客户端 monorepo：`sites/`（站点应用）、`apps/`（移动端，当前勿写入）、`packages/`（共享层）。模块明细、启动方式与新增代码归属表见根 README。

## 构建与测试命令

以下命令均在仓库根执行。

通用（packages/、scripts/、全仓）：

```bash
pnpm install       # 安装依赖
pnpm build         # 全量生产构建
pnpm build:tokens  # 由 tokens.json 生成 token 产物（首次必跑）
pnpm test:hooks    # scripts/ 约束体系单测
```

sites 前端：

```bash
pnpm build:web     # 只构建前台
pnpm build:admin   # 只构建后台
pnpm test:web      # sites/web 业务测试
```

apps 移动端：尚未接入工具链。

提交前必须通过的验证组合（pre-push 与 CI 会复跑，检查项全集以 `.husky/pre-push` 与 `.github/workflows/ci.yml` 为准）；任一失败：修到全绿再交付，修不好就停下报告，不带病交付：

```bash
pnpm check:design   # design 约束校验
pnpm lint           # eslint 全仓校验
pnpm typecheck      # 全部包类型检查
pnpm build          # 全量生产构建
```

## 代码风格

- 代码注释、提交信息、PR 描述一律使用中文；通用风格交给 lint；
- 样式值只用 design token（CSS 变量 `--campus-*` 或 TS 常量），禁止写死；缺 token 时停下报告并建议键名，不拿字面值兜底。

## 测试说明

- **新功能与缺陷修复必须随交付补行为测试**，与代码同 PR 入库。

## 安全注意事项

「不准做什么」——泄密、不可逆操作等违反即事故的禁令：

1. **git 写操作按需授权**：push、PR 创建（`gh pr create --web`）与不可逆 git 操作，仅在开发者当前对话明确要求时执行；哪些命令会弹确认以 `.claude/settings.json` 为准。
2. **不读取、不展示密钥**；`.env` 系列私密文件由 permissions.deny 拦截。
3. `rm -rf` 等不可逆删除先说明影响范围并获同意（可重建产物清理除外）。
4. **被拦截即停下报告**：被任何一层闸门拦截时不换路径重试、不绕过（如 Edit 被拦改用 Bash 写），向开发者说明原因并按指引处理。

## 工程与协作约定

- 包管理只用 pnpm、Node 版本以 `.nvmrc` 为准（均有机器锚点）；
- **依赖新增先报告**：说明名称、用途与备选，确认后再添加；禁止擅自安装，也不得为避免确认而默默绕开或降级实现；
- 分支前缀 `feature/ bugfix/ hotfix/ chore/ docs/ refactor/`（全集以 `scripts/husky/check-branch-name.mjs` 为准），提交信息 `<type>: <中文描述>`；主干禁直推、走 PR 合入——格式由 husky 机器校验；
- 修改闸门本体（`.claude/settings*.json`、`.husky/**`）前需先向开发者说明并获确认；
- 规则变更须随代码同 PR 更新对应文档，就近归层、不双写（依据见 `docs/adr/0001-docs-division-and-drift.md`）。

## 分层索引

- sites 前端约定 → `sites/AGENTS.md`
- 设计规范与 token 修改流程 → `packages/design/AGENTS.md`
- 约束体系机制 → `scripts/AGENT-HOOKS.md`
- issue tracker / triage 标签 / domain docs → `docs/agents/`

## Agent skills

### Issue tracker

Issues and specs live as local markdown files under `.scratch/<feature>/` in this repo. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`), recorded as a `Status:` line in each issue file. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.
