# AGENTS.md

本文件面向在本目录工作的 AI agent 与开发者，说明本目录的边界与硬性规则。

> **AI 协作机制**：本目录文件（含 tokens.json）AI 可直接修改、无需逐项确认；修改后的即时校验、报告纪律（只报告、不自动修复、等开发者确认）与漂移检测见根 AGENTS.md「design 约束」与「AI 行为指引」。

## 项目定位

`packages/design/` 是智慧校园地图项目的**设计规范与 design token 唯一源头**，为 Web 与 Flutter 两端产出：

- 设计规范文档（`docs/`：DESIGN-SPEC、DESIGN-SPEC-APP、各维度 preview）
- design token 源文件与生成器（`tokens/`：tokens.json → build.mjs → 输出至消费方：web → packages/web-shared/tokens/dist；flutter → apps/flutter/lib/gen，flutter 端待建立，现输出到临时文件）

本目录位于 smart-campus-map-client monorepo 内，各端（sites / apps）同仓直接消费，不涉及跨仓分发。

## 命令与验证

```bash
pnpm build:tokens    # 仓库根执行：由 tokens.json 重新生成全部产物
pnpm check:design    # 校验产物与源同步、SPEC↔tokens 一致（pre-commit 钩子自动执行）
```

## 约定

### token 工作流

1. 修改 `tokens/tokens.json`（唯一源文件；规范数值变更须先走下方「规范修改流程」的 SPEC 步骤）
2. 新增 token 维度时，同步更新 `tokens/build.mjs` 的生成逻辑（CSS 变量 / TS 导出 / Dart 三处映射）
3. 重新生成产物并验证与源同步（命令见「命令与验证」）；
4. 本目录（源）与产物同一次提交

### 文档维护约定

- token 键的删改为破坏性变更，需在 README.md 变更记录中说明，并知会 Web / Flutter 两端。
- 目录结构、生成器、工作流等任何使本文内容与现实不符的变更，本文件（AGENTS.md）必须随代码**同 PR 更新**，禁止留下过期描述。

## 红线

### 边界规则（必须遵守）

本目录**只包含规范与 token/变量**，以下内容一律不得加入：

1. **组件实现**：不写任何组件代码（React/Vue/Flutter widget 等），不存放组件库（如 `@smart-campus-map/components`）的实现、用法文档或 API 说明。组件实现归各消费方（web 端：`packages/web-shared/components`；Flutter 端：`apps/flutter` 工程）。
2. **产品文档**：不放 PRD、需求文档、页面线框、功能清单等产品层内容（PRD 归产品侧管理，不入本仓）。
3. **业务/技术实现**：不放后端设计、数据库 schema、接口定义、加密方案等实现细节。
4. **token 产物对具体组件库的耦合**：`tokens/` 只产出与框架无关的变量（CSS 变量、TS 常量、Dart 常量）。针对具体组件库的 token 级映射（如 antd `ThemeConfig` 的 `token` 部分）可作为便利产物保留，但组件级覆盖（`components` 级定制）不应新增，应下沉到消费方的组件库。

允许保留的灰色地带：规范文档中描述"组件如何使用 token"的使用规则（如 DESIGN-SPEC 的组件规范章节）属于规范本身；preview HTML 是规范数值的可视化，可保留。

新增内容前自问：这是"规范/变量的定义"，还是"实现/产品需求"？后者一律不进本仓库。

### 规范修改流程（必须遵守）

任何规范数值/规则的修改，**必须先改 `docs/DESIGN-SPEC.md`（唯一基准），再同步所有关联内容**，禁止只改下游不改 SPEC、或各处单独改导致不一致：

1. 先修改 `docs/DESIGN-SPEC.md`（App 端差异项同步改 `docs/DESIGN-SPEC-APP.md`）；
2. 同步修改受影响的 preview HTML（`docs/` 下各维度预览页）——demo 以 SPEC 为唯一基准，不得出现规范之外的取值；
3. 同步修改 README.md / README-WEB.md / README-FLUTTER.md 中引用了该数值或规则的位置（示例代码、变量名清单、档位说明等）；
4. 若涉及 token 键值：按上方「token 工作流」改 `tokens/tokens.json` 并重新生成 `dist/`；
5. 章节增删、改名、调序时，同步更新 SPEC 目录。

提交前自查：全仓 grep 修改的数值/键名，确认无遗漏的旧值残留。
