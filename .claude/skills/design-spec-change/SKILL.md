---
name: design-spec-change
description: 修改智慧校园仓设计规范数值或 design token 的标准流程（先 SPEC 后下游的同步顺序、产物重建、验证自查）。当用户要改颜色/间距/圆角/字号/阴影等设计值、新增或删改 token、调整 DESIGN-SPEC 内容时使用；即使用户只说"把主题色换成 xx""加个间距档位""调一下卡片圆角"这类没提"规范"二字的请求，也必须先用本技能。
---

# design-spec-change

## 两条不变量

本仓 design 体系建立在两条不变量上，流程的每一步都在保护它们：

1. **`docs/DESIGN-SPEC.md` 是规范的唯一基准**——preview、README、tokens 都是它的投影。绕过 SPEC 直接改下游，文档与实现就会漂移；`check:design` 在提交时会拦下不一致，但那时返工成本更高。
2. **`tokens/tokens.json` 是数值的唯一源文件**——产物只由 `pnpm build:tokens` 生成（web 产物输出到 `packages/web-shared/tokens/dist/`，写入有 pre-tool-guard 硬拦，禁止手改）。

权威规则原文见 `packages/design/AGENTS.md` 红线章；本手册负责"怎么做"。

## 判断改动类型

动手前先查现存：请求的键/档位/色值可能已存在。若已存在且全链一致，向开发者确认意图即可——不重复添加（tokens.json 里写重复键不会被 JSON.parse 报错，而是静默后者覆盖前者，造成难以察觉的丢值），也不擅自外推规律造数。

| 类型 | 例子 | 影响面 |
| --- | --- | --- |
| 规范数值调整 | 主色换值、圆角加大 | SPEC → preview → README → tokens.json → 产物 |
| 新增/删改 token 键 | 间距加新档 | 同上 + README 变量清单；**删改键属破坏性变更**（见下） |
| 新增 token 维度 | 新增阴影体系 | 同上 + `tokens/build.mjs` 各产物段（见流程「改 tokens」步） |
| 章节结构变更 | 字重章节拆分 | SPEC 目录同步 + preview 卡片标题同步 + 「基础色板」标题约束（见流程「目录」步） |

类型可以混合：例如主色换值常连带"色板新增键"（SPEC 规定新颜色必须先入色板），按各类影响面取并集执行；新增键的命名给出建议，但交开发者定夺。

**删改 token 键 = 破坏性变更**：除上述同步外，还需在 `packages/design/README.md`「版本与变更说明」中记录，并在交付说明中提醒知会 Web / Flutter 两端（删字段对 Flutter 是编译错误，改色值是无感变化，需人工评估）。

## 流程（严格按序）

1. **改 SPEC**：先改 `packages/design/docs/DESIGN-SPEC.md`；App 端有差异项的，同步改 `DESIGN-SPEC-APP.md`。SPEC 内部也有投影：同一数值常同时出现在正文章节与文末「Token 速查总表」（色彩还会出现在「透明度浅底」表、「热力图色带」、「控件状态总表」等处），正文改完务必同步这些位置，否则文档自相矛盾。引用一律按小节名定位，不记编号——编号会随章节调整变化；
2. **改 preview**：同步受影响的 preview HTML——demo 以 SPEC 为唯一基准，不得出现规范之外的取值。基础 token 各章各有一页预览（色彩/间距/字体/圆角阴影/组件尺寸 → color/spacing/typography/shape/size-preview.html），之后的章节无 preview。两个易漏点：preview 的卡片标题直接镜像小节名，章节改名/拆分时标题要跟着改；个别 demo 元素可能借用取值巧合相同的变量（如非主色元素用了 `var(--campus-color-primary)`），换值会造成误染，需逐一甄别；
3. **改 README**：同步 `packages/design/` 下 README.md / README-WEB.md / README-FLUTTER.md 中引用该数值/规则的位置（示例代码、变量名清单、档位说明）。README-WEB 的 CSS 变量类别是逐一枚举的，新增维度时要把新类别名补进去；
4. **改 tokens**：改 `packages/design/tokens/tokens.json`，在仓库根执行 `pnpm build:tokens` 重新生成产物。新增维度时先同步 `tokens/build.mjs`——它有四段产物逻辑，漏一段产物就不全：
   - cssVars 段（→ tokens.css 的 `--campus-*` 变量）；
   - `groups` 对象（→ index.js/.d.ts 的 TS 导出，**最易漏**：漏加后 TS 导出静默缺失）；
   - Dart 生成段（→ app_tokens.dart，注意 `dartName` 对 `2xl/3xl` 这类非法标识符的转换）；
   - theme.js 的 antd ThemeConfig 段——仅当新维度与 antd token 相关（颜色、字号、圆角、控件高度类）时才需要；
5. **改目录**：涉及章节增删/改名/调序时，同步更新 SPEC 目录。隐藏约束：`check:design` 靠「基础色板」的 ### 级标题名定位做 SPEC↔tokens 反向校验，该小节改名或删除会直接报错，而非静默跳过；
6. **同一次提交**：源与产物必须一起提交——分开提交会留下产物与源不一致的中间状态。

## 验证自查（交付前）

```bash
pnpm check:design    # 提交时 pre-commit 也会自动拦
```

`check:design` 共三项检查，知道覆盖面才知道哪里要自己兜底：

1. **产物↔源同步**：build.mjs 重建到临时目录后与 dist 逐文件 diff；
2. **SPEC↔tokens 色值双向**：tokens.json 的每个色值必须已在 DESIGN-SPEC.md / DESIGN-SPEC-APP.md 定义（防绕过 SPEC 定义颜色），SPEC 基础色板章节的色值必须已落地 tokens.json（防改了 SPEC 漏改 tokens）——只比对色值，间距/字号等非色 token 无机器校验，靠下面的 grep 自查兜底；
3. **源码写死色值扫描**：扫描源码中的 hex/颜色函数/CSS 颜色关键字（行尾 `// design-allow` 豁免）。

全仓 grep 确认无旧值/旧名残留，按改动类型选模式：

```bash
# 数值/键名变更：
grep -rn "旧值或旧键名" --include="*.md" --include="*.html" --include="*.json" --include="*.ts" --exclude-dir=node_modules .
# 章节结构变更（改小节名/编号/锚点）：
grep -rn "旧小节名\|旧锚点\|旧编号" --include="*.md" --include="*.html" --exclude-dir=node_modules .
```

grep 命中不等于都要改：旧值可能同时服务其他语义（如旧主色同时是某分类色），逐处确认语境，只清理属于本次改动目标的引用。产物目录（`packages/web-shared/tokens/dist/`）若命中旧值，说明 tokens 重建没做，而不是去手改产物。

收到 design-watch 的不一致/漂移报告时：**只转达给开发者，不擅自修复**，等确认后再处理。

## 缺 token 时

不得自行用字面值兜底（会立刻被写死色值扫描拦下）。向开发者报告使用场景并给出建议的 token 键名，由开发者决定新增 token 还是在行尾加 `// design-allow` 豁免。

## 场景示例

**例 1：改品牌主色**

改主色不是改一个值，而是改一串派生值。本仓色系统一**三态**：hover = 本色混入 20% 白（烘焙出的不透明纯色，按 SPEC 基础色板一节的公式计算，不自造）；bg = 本色 20% 透明度（alpha-20，tokens.json 里存 rgba 字符串）。步骤：

1. 若新色不在基础色板：先入色板（含"被谁引用"列），再改主题色一节的引用；换色则直接在色板改值；
2. SPEC 内同步涟漪面：主题色一节的三态值、「透明度浅底」表、「热力图色带」（若涉及）、引用了该色的分类色（如学术分类引用靛蓝）、控件状态里的 selection 色、文末速查总表；DESIGN-SPEC-APP 有差异项同步；
3. 同步 color-preview.html（hover 演示、聊天气泡等用到主色的 demo 都要过一遍）；
4. 同步 README 中的色值引用；
5. 改 tokens.json 对应键的 default/hover/bg 三态（及引用同色的 category 项）→ `pnpm build:tokens`；
6. `check:design` + grep 旧色值（注意旧色可能仍是分类色在用的值，按语境甄别）。

**例 2：间距新增档位**

属"新增 token 键"：动手前先查现存档位、确认目标键不存在；SPEC 间距章节加档 → spacing-preview → README 档位清单 → tokens.json 加键 → 重建 → 验证。取值沿用 SPEC 既定规律，拿不准与开发者确认。键名需同时是合法的 TS / Dart 标识符——避免连字符（TS 侧只能下标访问、Dart 侧要靠 `dartName` 转换兜底，等于给生成器加永久维护面），优先全小写无分隔的尺码式命名；命名给出建议，最终交开发者定夺。键名选得干净，就无需动 build.mjs（不是新维度）。

**例 3：新增阴影体系（新维度）**

除例 2 的全部动作外，先扩展 `tokens/build.mjs` 的四段产物逻辑（见流程「改 tokens」步）：cssVars 段、`groups` 对象、Dart 生成段必改；theme.js 段视维度与 antd 的相关性决定。

**例 4：删除/重命名 token 键（破坏性变更）**

除正常同步链外：先 grep 全仓确认该键在消费代码（web-shared、sites、apps）中的引用面，把影响清单交给开发者；确认后在 README「版本与变更说明」记录本次删改，交付说明中提醒知会 Web / Flutter 两端。
