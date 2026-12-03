# 内容流水线改造方案：特例声明化 + 白名单覆盖 + 反馈链路优化

> 状态：方案已定稿，**用户暂未批准实施**。批准后按第 6 节顺序逐提交执行。

## 一、背景（为什么改）

本项目是「源数据驱动」的 VitePress 内容站：`src/RXSEND MIO服 WIKI/` 4 个源数据 MD → `scripts/parse-wiki.mjs`（1239 行）生成 `docs/` 页面 → `scripts/audit.mjs`（501 行）守护 → CI 部署。与普通 Vite 项目的根本差异：**docs/ 下生成目录是产物，禁止手改**（重跑覆盖丢失）。

当前痛点：
1. **特例散装在脚本里**：`站务指定` 分支、映射表混在 parse-wiki.mjs 各处（L34-978），加特例必须改代码
2. **特例是单点风险**：解析器对源数据没料到的写法会静默出错，且无回归护栏
3. **反馈链路长**：改一个字段要手动跑 parse → audit 才能确认
4. **没有合法的特例逃生舱**：个别页面需要完全定制时，只能暗改产物（会被覆盖）或加代码分支

方案核心思想：**用一条明确的优先级合并链（白名单整页 > 字段级覆盖声明 > 通用模板）让「生成效率」与「特例灵活」共存**。

## 二、现状探明结论（改造可行性）

好消息：特例已经**部分声明化**，改造是「迁出 + 补机制」，不是重写：

| 现有映射 | 位置 | 形态 |
|---|---|---|
| `IMG_FIX` 图片引用修正 | parse-wiki.mjs L34 | 纯数据 |
| `read()` 源文本清洗（弯引号等） | L60-67 | 内嵌替换 |
| `DOC_ALIASES` 文档别名 | L349 | 纯数据 |
| `FACTION_ICONS`（约 60 条） | L357 | 纯数据 |
| `CHAR_ICONS`（3 条） | L420 | 纯数据 |
| `FACTION_EXTRA_ICONS` 外围战事双 logo | L433 | 纯数据 |
| `TITLE_BREAKS` 阵营标题换行 | L974（renderFaction 函数体内） | 纯数据 |
| `CHAR_LINE_PREPROCESSORS`（2 条） | L445 | 带逻辑（函数） |
| `FACTION_LINE_PREPROCESSORS`（1 条） | L451 | 带逻辑 |
| `CHAR_TABLE_RULES`（SCP-973、GOC 特工、通用技能表兜底等 5 条） | L474 | 带逻辑（when/handle） |
| `SPECIAL_H1='事件特殊角色'`、`单个角色列表` 结构特例 | L146-181 | 过程式分支（保留不动，仅常量化字面量） |

其他：`audit.mjs` 的 `add(loc, type, detail, fix)` 已有第 4 参修复建议参数；`scripts/archive/diff-legacy.mjs` 已改用 `import.meta.dirname`（遗留项已解决）；package.json 现有 `parse`/`audit`/`docs:*` 命令，无测试框架、无 chokidar；`faction-tags.mjs` 是现成的「独立映射模块双脚本共用」范例。

## 三、设计 1：覆盖层目录（特例声明化）

新建 `scripts/config/`，全部 `.mjs` 导出常量（仿 faction-tags.mjs，**不引入 YAML/JSON 解析依赖**）：

| 新文件 | 迁入内容 | 源位置 |
|---|---|---|
| `config/icons.mjs` | `FACTION_ICONS`、`CHAR_ICONS`、`FACTION_EXTRA_ICONS`、`TITLE_BREAKS`（迁出 renderFaction 函数体） | 纯数据 |
| `config/source-fixes.mjs` | `IMG_FIX` + 把 read() 内嵌替换改为 `SOURCE_TEXT_FIXES = [[from, to], ...]` 数组，read() 循环应用 | 数据 |
| `config/doc-aliases.mjs` | `DOC_ALIASES`、事件 slug 相关回退映射、`PARSER_MARKERS = { specialH1: '事件特殊角色', singleCharList: '单个角色列表' }`（结构分支逻辑不动，仅字面量外置） | 纯数据 |
| `config/char-rules.mjs` | 三张规则表：`CHAR_LINE_PREPROCESSORS`、`FACTION_LINE_PREPROCESSORS`、`CHAR_TABLE_RULES` | 带逻辑 |
| `config/whitelist.mjs` | 白名单注册表（见设计 2） | 纯数据 |
| `config/audit-hints.mjs` | audit 修复指引表（见设计 5） | 纯数据 |
| `config/faction-tags.mjs` | 原 `scripts/faction-tags.mjs` 移入（同步更新 parse-wiki L15、audit L8 两处 import） | 共用模块 |

**留在 parse-wiki 的运行时上下文**（依赖闭包/文件索引，不可迁）：`iconUrl`/`enc`/`factionIconOf`、`correctMioCase`+`mioFileIndex`、`convertLinks`/`fixImg`/`tblMd`。

规则表迁移用 **ctx 注入**：`handle(c, t, ctx)` 的 ctx 追加 `helpers: { convertLinks, fixImg, tblMd, tblNoHeaderMd }`，规则模块自身零 import。

## 四、设计 2：白名单整页覆盖（逃生舱）

- 手工页目录：`src/overrides/pages/` **镜像 docs 相对路径**（如 `src/overrides/pages/characters/科研部门/X.md`）
- 注册表：`config/whitelist.mjs` 导出 `WHITELIST_PAGES`（docs 相对路径数组）+ **禁覆盖保护名单**（`characters/index.md` 等落地页硬性拒绝，否则破坏「浏览档案」入口与统计守护）
- parse-wiki 写盘顺序调整为：**整目录清空 → 常规生成 → 遍历 `src/overrides/pages/` 拷贝覆盖**（保证覆盖页不被清掉）；注册表项缺源文件时报错退出
- audit 降级校验：白名单页只验「docs 下存在 + src/overrides 有源文件 + frontmatter 基本字段」，跳过源数据交叉比对与内容守护
- gen-sidebar 按磁盘文件扫描，覆盖页自动进侧边栏——**要求覆盖页必须带 `name:` frontmatter**（写入手册）；侧边栏结构变化仍需重启 dev

## 五、设计 3/4/5：反馈链路 + golden 测试 + 报错优化

**watch 模式**（推荐 `node:fs.watch(src, {recursive:true})`，不加 chokidar）：
- 监听对象仅 `src/`（源数据 + overrides），Windows 原生支持 recursive；CI 是 Linux 但不跑 watch，无兼容负担；parse-wiki 清空的是 docs，监听句柄不受影响
- 新文件 `scripts/watch.mjs`：过滤 `*.md`，500ms 防抖后整量重建（重建秒级，无增量必要），重建中再触发则置脏标志合并
- npm scripts：`"parse:watch": "node scripts/watch.mjs"`、`"predev": "node scripts/parse-wiki.mjs"`（dev 启动前自动生成一次；audit 不进 predev，避免告警阻塞 dev）
- 已知限制：增删页面改变侧边栏需重启 `docs:dev`（gen-sidebar 在 config 加载时运行）

**golden 快照测试**（改脚本前的回归护栏）：
- parse-wiki 加 `--out=<dir>`：`OUT` 五个目录与 factions.json 路径从单个 `outRoot` 派生（默认 docs）；`MIO_DIR` 大小写索引固定指向真实 `docs/public/mio` 不跟随；产出的是 URL 路径，快照可比
- 基线存 `scripts/golden/baseline/`（git 跟踪）；`golden:update` 重建基线后打印 git status 提示人工审查
- 比对脚本 `scripts/golden-check.mjs`：`--out scripts/golden/.current` 重建后递归比对路径集合 + 逐字节内容，`.current` 加入 .gitignore
- npm scripts：`"golden"`、`"golden:update"`

**audit 报错优化**：新增 `config/audit-hints.mjs`（按 issue type → 中文修复指引），audit 输出末尾按类型汇总打印；各 `add()` 的 `fix` 参数改为引用 HINTS 常量。

## 六、实施顺序（每步独立 git commit，不 amend；验证链 = parse → audit → docs:build 严格构建）

| # | 提交内容 | 验证 |
|---|---|---|
| 0 | 建 golden baseline 并提交（后续所有改动的回归护栏） | `golden:update` 后 docs 与 baseline 一致 |
| 1 | 迁纯数据映射（icons / source-fixes / doc-aliases + faction-tags 移位） | parse → audit 0 问题 → golden 零差异 |
| 2 | 迁三张逻辑规则表（ctx 注入 helpers） | 同上，golden 必须零差异 |
| 3 | 白名单机制（whitelist.mjs + parse-wiki 拷贝 + audit 降级校验 + 一个示例覆盖页） | 示例页正常展示、进侧边栏、audit 只做轻量校验 |
| 4 | `--out` 重构 + golden-check.mjs + npm scripts | `golden` 通过 |
| 5 | watch.mjs + predev | 改 src 某行 → 数秒后 docs 对应页自动更新 |
| 6 | audit-hints + 维护手册 `docs/maintenance.md`（待用户批准） | audit 故意制造一个错误，确认输出带指引 |

每步完成后 `git status` 确认 docs/ 产物 diff 仅含预期变化。

## 七、风险清单

1. **闭包依赖**：CHAR_TABLE_RULES 各 handler 引用 `convertLinks`/`fixImg`/`tblMd`，迁出必须 ctx 注入，逐 handler 核对标识符，否则运行时 ReferenceError
2. **TITLE_BREAKS 在函数体内**（L974）：只依赖 `f.label` 可干净迁出；勿连带搬走 yamlStr/escAttr
3. **FACTION_ICONS 值含 `5K/` 前缀**：`iconUrl` 分段编码逻辑留在 parse-wiki，只迁数据
4. **白名单镜像路径**必须与 `sanitize()` 产物逐字一致（Windows 大小写、全角括号），注册表加载时用 sanitize 反向校验
5. **落地页保护**：白名单覆盖 `*/index.md` 会破坏浏览入口与统计守护，硬性拒绝
6. **faction-tags.mjs 移位**：parse-wiki L15 与 audit L8 两处 import 必须同步更新，漏一处 CI 即挂

## 八、待用户决策

- [ ] 是否批准实施（当前：暂不实施）
- [ ] 维护手册 `docs/maintenance.md` 是否纳入提交 6（内容：改数据的正确路径、加特例的两种方式、白名单页 frontmatter 要求、禁止手改目录清单）
