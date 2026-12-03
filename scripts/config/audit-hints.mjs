/**
 * audit 修复指引表：按问题类型给出中文修复路径。
 * 输出层用法：issues 汇总后按实际出现的类型追加打印对应指引；
 * 各 add() 调用自带的 fix 参数保持「逐条精确建议」，本表提供「类型级通用路径」，
 * 两层互补（逐条建议说改哪里，类型指引说整体怎么修）。
 */

export const HINTS = {
  格式: '结构不完整（缺 frontmatter / ::: 不配对）：不要手改 docs/ 生成产物，回写 src 源数据后重跑 parse-wiki.mjs',
  frontmatter: '必填字段缺失或非法：优先重跑 parse-wiki.mjs；白名单覆盖页需手工补齐完整 frontmatter（name/group/faction/factionLabel/status）',
  语法残留: '源数据中的 Obsidian 语法（[[双链]]、> [!]callout、mio/ 相对路径）未被转换：检查 convertLinks/callout 解析是否覆盖该写法，修正应在生成脚本或源数据，而非生成产物',
  路径: '图片引用应为站内绝对路径 /mio/…：重跑 parse-wiki.mjs 自动重写',
  组件: 'Vue 组件 props JSON 解析失败：核对源数据表格该行单元格内容，回写生成脚本',
  资源缺失: '图片文件不存在：把素材放入 docs/public/mio/ 对应子目录（源归档同步放 src/RXSEND MIO服 WIKI/mio/），文件名与引用逐字一致',
  大小写错误: '图片引用大小写与磁盘实际文件不符：重跑 parse-wiki.mjs 自动校正（Windows 本地看不出，dev/生产环境均会 404）',
  内容偏差: '生成页与源数据内容不一致：重跑 parse-wiki.mjs；持续偏差说明解析器漏了该写法，回写生成脚本',
  对照失败: '生成页在源数据中找不到对应角色节：多为重名或「单个角色列表」H3 被转换所致，人工确认归属',
  遗漏: '源数据条目没有生成页面：先重跑 parse-wiki.mjs，仍缺失则检查层级结构（H2/H3/H4）或重名覆盖',
  重名: '同名条目在源数据出现多次：生成时已加 -1 后缀，站内链接 first-wins，需人工确认是否刻意同名或合并条目',
  死链: '站内链接目标不存在：核对目标页面是否生成（阵营/角色重命名后老引用会失效），回写源数据或映射表',
  未收录标签: '阵营关系 #标签 未配置映射：在 scripts/config/faction-tags.mjs 的 FACTION_TAG_LINKS 补充，或加入 FACTION_TAG_NO_LINK 免链接清单',
  非法标签链接: '阵营关系小节出现未授权标签链接：核对 faction-tags.mjs 映射与免链接清单是否覆盖该标签',
  转换遗漏: '源数据出现的 #标签没有生成任何链接：核对 FACTION_TAG_LINKS 映射的目标阵营 label 是否与 factionIndex 一致',
  数量偏差: '事件分类页行数与源数据实测不符：重跑 parse-wiki.mjs，持续偏差说明解析丢行（多为表格列数变体），回写生成脚本',
  注记偏差: '事件分类标题「（N）」注记与源数据实测行数不符：修正源文档分类标题中的计数注记',
  锚点错位: '/items/#、/events/# 锚点无法命中：核对物品名/事件名与 slugify 结果（全角括号会归一化为 -），必要时回写源数据条目名',
  链接格式: '物品跳转必须是一览页锚点格式 /items/#锚点：重跑 parse-wiki.mjs 统一',
  统计过期: '首页统计数字与实测不符：数字由 parse-wiki.mjs 自动注入，重跑即可，禁止在 index.md 手改数字',
  行尾符: '生成产物应为 LF 行尾（CRLF 多为手工编辑引入）：重跑 parse-wiki.mjs；白名单覆盖页手工编辑时注意保存为 LF',
  白名单: '整页覆盖注册不一致：登记必须配源文件、覆盖文件必须登记（特例显式注册），见 scripts/config/whitelist.mjs',
};
