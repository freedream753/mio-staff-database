/**
 * 白名单整页覆盖注册表（逃生舱，站务指定机制）。
 *
 * 用途：个别页面需要完全定制（通用模板 + 覆盖声明都无法表达）时，
 * 在 src/overrides/pages/ 下按 docs 相对路径放置手工页，
 * 并在本表登记。parse-wiki 在常规生成后原样拷贝覆盖，audit 对其降级校验。
 *
 * 约定：
 *  - 路径格式与 docs 相对路径逐字一致（如 'characters/科研部门/X.md'），
 *    目录名/文件名必须等于 sanitize() 产物（Windows 大小写、全角括号敏感）
 *  - 覆盖角色页必须带完整 frontmatter（name/group/faction/factionLabel/status），
 *    否则 gen-sidebar 无法将其纳入侧边栏
 *  - 覆盖页仍是站点正式页面：语法残留、图片存在性、行尾符等质量守护照常生效
 */

/* 已登记的整页覆盖清单（docs 相对路径，正斜杠）
   武器图鉴页已脱离 VitePress 框架（站务指定）：独立静态页 docs/public/weapons.html
   直出，不经过构建打包，故不在覆盖清单中 */
export const WHITELIST_PAGES = [
  // /weapons/ 旧地址兜底重定向页（站务指定）：docs/weapons 重建时整体清空，
  // 该页必须经覆盖机制回拷，否则旧链接 404
  'weapons/index.md',
];

/* 禁覆盖保护名单：落地页与统计守护依赖脚本生成，登记即报错退出 */
export const PROTECTED_PAGES = [
  'characters/index.md',
  'factions/index.md',
  'events/index.md',
  'items/index.md',
  '5k/index.md',
  'weapons/archive.md',
];
