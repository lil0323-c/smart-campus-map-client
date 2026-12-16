# AGENTS.md

本文件面向在本仓库工作的 AI agent 与开发者，说明项目约束与硬性规则。子目录可有各自的 AGENTS.md，在其范围内与本文叠加生效、**就近优先**；改动任何子目录前先读其 AGENTS.md。

**速览（三条最高频红线）**

1. git 只读：任何写操作需开发者逐次明确指示；
2. 样式值只用 design token，禁止写死；
3. 交付前 `check:design` / `lint` / `typecheck` / `build` 四条全绿。

## 项目概述

智慧校园（河中医）客户端 monorepo，仓库分三层：`sites/`（各站点应用）、`apps/`（移动端）、`packages/`（共享层）。模块明细与启动方式见根 README（改某个模块时，其技术栈以该模块的 package.json 与代码为准）。

### 新增代码归属

| 代码类型 | 去向 |
| --- | --- |
| 通用基础组件（无业务语义，有封装价值） | `packages/web-shared/ui/`（`@smart-campus-map/web-ui`） |
| 图标（iconfont 源 + Icon 组件） | `packages/web-shared/icon/`（`@smart-campus-map/web-icon`） |
| sites 下 web 和 admin 通用的业务组件 | `packages/web-shared/components/`（`@smart-campus-map/web-components`，首个业务组件出现时再建包） |
| 只在单个应用使用的组件/逻辑 | 该应用的 `src/` 内 |
| 设计值（颜色/间距等） | `packages/design/`（规范修改流程见其 AGENTS.md） |
| 移动端代码 | `apps/`（Flutter/原生端），当前勿写入 |

## 构建与测试命令

以下命令覆盖 JS/TS 工作区（`sites/` + `packages/` + `scripts/`）；`apps/` 移动端尚未接入工具链，接入时须在本节补充对应命令（构建 / 静态检查 / 测试）并纳入下方验证组合：

```bash
pnpm install           # 安装依赖
pnpm build             # 生产构建（tokens → web → admin）
pnpm test:hooks        # scripts/ 约束体系脚本单测（vitest）
pnpm test:web          # sites/web 业务测试（vitest + jsdom + Testing Library）
```

提交前必须通过的验证组合（JS/TS 工作区；任一失败：修到全绿再交付，修不好就停下报告，不得绕过闸门带病交付）：

```bash
pnpm check:design      # design 约束
pnpm lint              # eslint（规则见根 .eslintrc.cjs）
pnpm typecheck         # 全部包类型检查
pnpm build             # 生产构建（tokens → web → admin）
```

日常开发命令（`dev:*` / `preview:*` 等）见根 `package.json` 的 scripts，此处不另维护清单。分支命名、提交信息、`check:design`、`check:structure` 等另有机器校验在提交与回合链路自动执行（规则分见「分支与提交规范」「design 约束」），无需手动运行。

## 代码风格

通用风格交给 lint 管，此处只列项目特有约定：

- TypeScript strict 模式；代码风格遵循根 `.eslintrc.cjs`；
- 代码注释、提交信息、PR 描述一律使用中文；
- 样式值只用 design token（CSS 变量 `--campus-*` 或 TS 常量），禁止写死，禁令与豁免见「design 约束」；
- sites 下前端另有目录组织、样式、图标、命名、导入路径、网络请求分工等项目特有约定，见 `sites/AGENTS.md`（就近优先）。

## 测试说明

- **新功能与缺陷修复必须随交付补行为测试**，与代码同 PR 入库；
- `scripts/` 约束体系脚本的行为单测统一用 vitest，属约束体系自身；
- sites/web 已建立业务测试基建（vitest + jsdom + Testing Library）；测试与源码同目录、断言面向行为等组织约定见 `sites/AGENTS.md`「测试」；
- 其他子站/包如需测试基础设施，按「依赖新增需先报告」确认后引入；
- 跑测试的命令见「构建与测试命令」，此处不重复。

## 安全注意事项

「不准做什么」——泄密、不可逆操作等违反即事故的禁令：

### Git 操作红线（AI agent 必须遵守）

AI agent **禁止主动执行任何改写 git 状态或历史的命令**，包括但不限于：`git add`、`git commit`、`git push`、`git pull`、`git reset`、`git rebase`、`git checkout --`、`git restore`、`git stash`、`git merge`、`git clean`、`git rm`、`git mv`、`git config`、`git tag`、分支的创建/删除/切换。

**唯一例外：开发者在当前对话中明确指示执行某个具体命令时，才可执行那一个命令；执行完即恢复禁令，不连带执行其他 git 操作。**

`git add` / `git commit` 已放开弹窗限制（`permissions.allow`，其余 git 写操作仍需确认），但仍受本条红线约束：仅开发者提出时执行，不主动操作。

允许自由使用的只读命令：`git status`、`git log`、`git diff`、`git show`、`git branch --show-current` 等查询类操作。

通用高危操作同样适用此例外原则：`rm -rf` 等不可逆删除，必须先向开发者说明影响范围并获得明确同意；`./dist`、`node_modules` 等可重建产物的常规清理不在此列。文件修改默认放开，不受本条限制。

### 敏感文件

- 不读取、不展示密钥内容；
- `.env`、`.env.local`、`.env.*.local` 等本地私密文件不入库（已在 `.gitignore` 拦截），AI 用 Read 工具读取这三类文件由 `permissions.deny` 机械拦截（`cat` 等命令行读法靠本条软规则）；
- `.env.development` / `.env.production` 只放可公开的非机密配置（如 `VITE_USE_MOCK`）。

## 工程与环境约定

- 包管理只用 **pnpm**（根与各 workspace 包的 `preinstall` 钩子用 only-allow 拦截 npm/yarn 安装；注意 npm 7+ 会先把文件解压进 `node_modules` 再运行 preinstall，拦截报错退出后删除残留重装即可），`package-lock.json` / `yarn.lock` 已在 `.gitignore` 拦截入库；
- **Node 版本锚定 22**：`.nvmrc` 声明版本，依赖的 Node 兼容性由 lockfile 锁定与「依赖新增需先报告」把关；不开 `engine-strict`——它会在依赖解析阶段抢先报错，盖掉 preinstall 的 pnpm 拦截提示；
- 包间依赖一律用 `workspace:*` 协议；
- `packages/web-shared/` 下含 react / react-dom / antd 依赖的包，必须将其声明为 peerDependencies，由应用安装，禁止重复打包；
- **依赖新增需先报告**：发现需要新增依赖时，向开发者说明名称、用途与备选方案，获得确认后再添加；禁止擅自安装，也不得为避免确认而默默绕开或降级实现；

## 分支与提交规范（GitHub Flow + Conventional Commits）

- `master/main` 是唯一主干，永远处于可构建可运行状态，**受保护，禁止直接 push**；
- 所有工作在短期分支进行，切分支前先同步最新 master/main，完成后通过 Pull Request 合回（PR 描述模板见根目录 `PULL_REQUEST_TEMPLATE.md`），合入后删除分支；
- 一个分支只做一件事，保持 PR 粒度可评审、可回滚；合并方式 **squash merge**，保持 master/main 线性历史；
- 规范/token 变更走 `docs/` 或 `chore/` 分支（产物同步要求见「design 约束」）。

分支命名（全词前缀 + 短横线描述）：`feature/` 新功能、`bugfix/` 修复缺陷、`hotfix/` 线上紧急修复、`chore/` 工程依赖、`docs/` 纯文档、`refactor/` 重构，如 `feature/map-search`。机器校验：`scripts/husky/check-branch-name.mjs`（pre-commit / pre-push 钩子）。

提交信息：`<type>: <中文描述>`，type 取值 `feat` / `fix` / `chore` / `docs` / `refactor` / `test` / `build` / `ci`，如 `feat: 地图页增加关键词搜索`。机器校验：`scripts/husky/check-commit-msg.mjs`（commit-msg 钩子）；需要更细规则时整体迁移 commitlint 并删除自写脚本。

## 文档同步义务

技术栈、目录、命令、规则等任何使本文内容与现实不符的变更，AGENTS.md 必须随代码**同 PR 更新**，禁止留下过期描述；其他改动同步更新对应包的 README 即可。指向其他文档时只指文档本身、不枚举其章节内容（防目标文档调整后指针过期）。

分层原则（决策依据见 `docs/adr/0001-docs-division-and-drift.md`）：规则就近归层——端无关的通用规则留本文，端特有规则只活在该层 AGENTS.md，同一条规则不双写；新层（如 `apps/`）接入 = 新建该层 AGENTS.md + 本文加一行指针，不向本文堆叠端特有细则。

## 强约束机制（拦截即停止）

本仓的质量保障分四层。核心心智：**agent 工具钩子只是提效层（fail-fast），可被绕过是设计使然；不可绕过的闸门在工具无关的 git 钩子与仓库平台/CI。**

| 层 | 机制 | 时机 | 管什么 |
| --- | --- | --- | --- |
| 1 约定 | AGENTS.md（本文档，跨 agent 工具通用） | AI/人阅读时 | 软约束：规则、流程、被拦后的动作 |
| 2 提效 | 钩子脚本 `scripts/agent/`（两层：`judges/` 纯判定 + `claude/` 协议适配；PreToolUse / PostToolUse / SessionStart / Stop / TaskCompleted 五处挂载，注册见「Agent 工具接入」，职责见 AGENT-HOOKS.md） | AI 写文件/执行命令/会话开始/回合结束/任务完成瞬间 | 文件修改默认放开；例外：弹确认（清单见「Agent 工具接入」）、硬拦（产物区禁写、钩子绕过与高危 rm -rf）、即时报告（只报告不自动修复）、回合门禁（检查项见 scripts/README.md）；TaskCompleted 仅做系统通知，不参与判定 |
| 3 提交 | husky（`.husky/`） | commit / push 时 | 本地闸门，工具无关（检查链见 HUSKY-HOOKS.md） |
| 4 合入 | GitHub 分支保护 + CI（main 均已启用：禁直推、须走 PR，CI 重跑六条检查） | PR 合入时 | 终极闸门：master/main 禁止直推、仅管理员可合并；CI（`.github/workflows/ci.yml`）重跑同一套检查，堵住 `--no-verify` 等本地绕过 |

**被拦截时的标准动作：不要换路径重试或绕过（例如 Edit 被拦截后改用 Bash 写文件），应停止该操作，向开发者报告拦截原因并按指引改用正确方式。**

### Agent 工具接入

第 2 层通过 Claude Code 注册；未接入的其他工具不削弱底线（第 3、4 层兜底）：

- **Claude Code**：`.claude/settings.json` 配置 `hooks.PreToolUse / PostToolUse / SessionStart / Stop / TaskCompleted`（前四处为同一套约束脚本，TaskCompleted 为任务完成系统通知脚本 `notify-task-completed.mjs`）+ `permissions.ask`（除 add / commit 外的 git 写操作 + 需确认文件；其余文件默认放开）+ `permissions.allow` 放开 `git add` / `git commit`（仍受「Git 操作红线」软约束）+ `permissions.deny`（拦截 `.env` / `.env.local` / `.env.*.local` 的读取）。
- **需确认的文件**：`scripts/**/*.mjs（不含 .test.mjs）`、`.husky/`、`AGENTS.md`、`.claude/settings*.json`——即「AI 自身的约束规则与执法层」，Edit/Write 与命令行写这些路径，统一由 pre-tool-guard 钩子返回 ask 弹确认（任意权限模式下生效；permissions.ask 同名条目兜底，仅非 acceptEdits 模式有效）。其余文件（含 `.claude/` 下其他内容、`packages/design/`、`scripts/` 下的文档与 `.test.mjs`、工具链配置）默认放开，由机器校验与提交前 diff 把关。

钩子机制详见 `scripts/AGENT-HOOKS.md`。

### design 约束（必须遵守）

设计值的唯一源文件是 `packages/design/tokens/tokens.json`；整个 `packages/design/` 目录（tokens.json、SPEC、preview 等）AI 可直接修改、无需逐项确认，修改须走 `packages/design/AGENTS.md` 的规范修改流程。

机制保障（细节见对应脚本头注释）：design 文件改动后 design-watch 即时校验 SPEC↔tokens 一致性与产物同步、源码写入色值字面值时即时提醒、会话开始时检测漂移；`packages/web-shared/tokens/dist/`（tokens 产物区）写入由 pre-tool-guard 硬拦；回合结束与提交时 `pnpm check:design` 硬拦（pre-commit 自动执行）。本仓禁令：

1. 源码中禁止写死设计值（hex、rgb/hsl 等颜色函数、CSS 颜色关键字等），一律使用 token（CSS 变量 `--campus-*` 或 TS 常量）；特例在行尾加 `// design-allow` 注释豁免；
2. token 产物区只由 `pnpm build:tokens` 生成，**禁止修改**（具体产物路径见对应包的 README）。

#### AI 行为指引

1. **缺 token 时停下来**：不得自行用字面值兜底——向开发者报告场景并给出建议的 token 键名，由开发者决定新增 token 还是 `// design-allow` 豁免；design-watch 报告同样只转达、不自动修复，等待开发者确认后再处理。

## Agent skills

### Issue tracker

Issues and specs live as local markdown files under `.scratch/<feature>/` in this repo. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`), recorded as a `Status:` line in each issue file. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.
