# 站点维护手册

本手册面向站点维护者与投稿协作者，说明本站「源数据驱动」流水线的正确使用方式。全部约定以 scripts/ 内脚本实际逻辑为准，脚本与手册不一致时以脚本为准并修订本手册。

## 核心原则

- **src 是唯一数据源**：`src/RXSEND MIO服 WIKI/` 下的 4 个源数据 MD + `mio/` 图片归档是全部内容的来源
- **docs 下的生成目录禁止手改**：角色页、阵营页、事件页、物品页、5K 页全部由 `parse-wiki.mjs` 生成，手工改动会在下次重跑时被覆盖丢失
- **特例必须显式注册**：任何「这个页面要不一样」的需求都走第 3 节的三种合法通道，不允许暗改产物

## 1. 日常修改数据

改任意字段（技能数值、描述、物品条目等）：

1. 编辑 `src/RXSEND MIO服 WIKI/` 下对应的源数据 MD
2. 跑 `node scripts/parse-wiki.mjs` 重新生成
3. 跑 `node scripts/audit.mjs`，确认 0 问题
4. git 新提交（不 amend）

日常大量编辑时推荐挂监听：`npm run parse:watch`（另开终端），改完源数据保存即自动重建，配合 `npm run docs:dev` 实时预览。注意：增删页面改变侧边栏结构时需重启 dev 服务器（侧边栏在 config 加载时生成）。

## 2. 新增或修改图片

- 格式统一 WebP；文件名与引用的大小写必须完全一致（本地 Windows 看不出差别，线上和 dev 都会 404，audit 会拦截）
- 放两个位置（当前无自动同步）：
  - `src/RXSEND MIO服 WIKI/mio/` 对应子目录——数据源归档
  - `docs/public/mio/` 对应子目录——实际部署引用，audit 按这里校验
- 源数据里的已知错误引用（如错误大小写、错误路径）不要直接改源数据原样，修正表维护在 `scripts/config/source-fixes.mjs`

## 3. 加特例的三种方式

特例按「表达成本」从小到大选通道：

### 通道一：声明式配置（优先，不动代码逻辑）

`scripts/config/` 下的纯数据映射表，加一条表项即可：

| 文件 | 内容 |
|---|---|
| `icons.mjs` | 阵营/角色标识映射、外围战事双 logo（FACTION_EXTRA_ICONS）、阵营标题换行（TITLE_BREAKS） |
| `source-fixes.mjs` | 源数据已知错误修正（图片路径 IMG_FIX、源文本替换 SOURCE_TEXT_FIXES） |
| `doc-aliases.mjs` | 文档别名、事件键名回退、解析器结构标记（「事件特殊角色」「单个角色列表」） |
| `faction-tags.mjs` | 阵营关系 #标签 的链接映射与免链接清单 |

### 通道二：逻辑规则表（需要小段处理逻辑时）

某角色的表格形态特殊（表头变体、顺序重排、特殊分组），在 `scripts/config/char-rules.mjs` 加一条规则：

- `when: (c, t) => ...` 守卫条件（用 c.name / c.factionLabel 精确限定，不做全量泛化）
- `handle: (c, t, ctx) => ...` 处理逻辑；解析工具（convertLinks / fixImg / tblMd / tblNoHeaderMd）从 `ctx.helpers` 取，本模块不写 import

### 通道三：白名单整页覆盖（逃生舱，通用模板完全表达不了时）

1. 在 `src/overrides/pages/` 下按 docs 相对路径镜像放置手工页（如 `characters/科研部门/X.md`）
2. 在 `scripts/config/whitelist.mjs` 的 `WHITELIST_PAGES` 登记该路径
3. 重跑 parse-wiki：生成顺序为「清空 → 常规生成 → 拷贝覆盖」，覆盖页不会被清掉

覆盖页约定：

- **必须带完整 frontmatter**：`name / group / faction / factionLabel / status`（缺 name 会被 gen-sidebar 排除出侧边栏）
- 命名空间限定 `characters / factions / events / items / 5k` 之一；落地页（各目录 `index.md`）在禁覆盖名单，登记即报错
- 覆盖页仍是正式页面：语法残留、图片存在性、行尾符（必须 LF）等守护照常生效；源数据交叉比对跳过
- 文件放了但没登记 → audit 直接拦截（特例必须显式注册）

## 4. 改生成脚本前的护栏

任何可能影响生成结果的脚本改动（改解析逻辑、迁移映射、加规则）：

1. 改之前基线已在 `scripts/golden/baseline/`（git 跟踪）
2. 改完跑 `npm run golden`——输出必须与基线逐字节一致；有差异则逐条核对是否为预期
3. 预期的产物变化：改基线 `npm run golden:update`，人工审查 `git diff` 后提交基线
4. 意外的产物变化：回滚脚本修正

## 5. 校验与部署

- `node scripts/audit.mjs`：全站交叉校验，输出末尾按问题类型附中文修复指引；0 问题才能提交
- `npm run docs:build`：严格构建（死链检查开启），重大改动后必须跑
- 部署由 GitHub Actions 自动完成，push 即部署，无需手动操作

## 6. Issue 投稿处理

站内开通三个投稿模板（图片粘贴进 Issue 自动变附件）：

| 模板 | 处理方式 |
|---|---|
| 新增角色 | 下载附件图 → 按第 2 节入库 → 源数据对应阵营下新增条目 → 重跑生成 → 回复并关闭 Issue |
| 补充资料 | 源数据里找到对应角色条目排进内容 → 重跑生成 |
| 报告错误 | 修正 src 源数据（不是修正成页）→ 重跑生成 |

## 7. 目录清单：哪里能改，哪里不能改

**禁止手改（生成产物，重跑覆盖）：**

- `docs/characters/`、`docs/factions/`、`docs/events/`、`docs/items/`、`docs/5k/`
- `docs/.vitepress/factions.json`

**手工维护（可以改）：**

- `src/RXSEND MIO服 WIKI/`——唯一数据源
- `src/overrides/pages/`——白名单覆盖页（须登记）
- `docs/index.md`（首页）、`docs/maintenance.md`（本手册）、`docs/meta/`、`docs/guides/`
- `docs/public/mio/`——素材部署副本（与 src 归档同步）
- `scripts/config/`——特例声明层

## 8. 常用命令速查

| 命令 | 作用 |
|---|---|
| `npm run parse` | 重新生成全站页面 |
| `npm run audit` | 全站交叉校验 |
| `npm run parse:watch` | 监听源数据自动重建（配合 dev 使用） |
| `npm run golden` | 与基线快照比对（改脚本后必跑） |
| `npm run golden:update` | 重建基线（确认差异为预期后） |
| `npm run docs:dev` | 本地预览（启动前自动生成一次） |
| `npm run docs:build` | 严格构建（含死链检查） |
