/**
 * 文档别名与解析器结构标记的站务指定映射表（纯数据，被 parse-wiki.mjs 引用）。
 */

/* 源数据文档名 → 类型（convertLinks 判定 [[引用]] 的目标命名空间） */
export const DOC_ALIASES = {
  'RXSEND MIO服 全角色文档WIKI（MarkDown草版）': 'chars',
  'RXSEND MIO服 全物品文档WIKI（MarkDown草版）': 'items',
  'RXSEND MIO服 全事件文档WIKI（MarkDown草版）': 'events',
};

/* 事件阵营页 label 与事件文档键名不一致的特例：事件「战术应对二部」对应
   事件文档中以阵营锚点（Site-19战术应对二部）收录的行 */
export const EVENT_FACTION_KEY_FALLBACK = { '事件「战术应对二部」': 'Site-19战术应对二部' };

/* 解析器结构标记（parseDoc 使用）：源数据用特殊标题名表达特殊结构，
   字面量外置便于集中维护，分支逻辑本身留在 parse-wiki.mjs */
export const PARSER_MARKERS = {
  // main 模式下该 H1 内没有 H2 阵营层，H2 直接是角色，H1 自身内容作为阵营页
  specialH1: '事件特殊角色',
  // 含该标记的 H3 节是「子阵营」而非角色，其后 #### 标题为具体角色
  singleCharList: '单个角色列表',
};
