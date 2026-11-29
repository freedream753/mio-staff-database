/**
 * v-html 描述字段消毒（注入面防护，B1）。
 * 数据源为站内维护的 wiki MD，正常不含危险 HTML；此工具作为兜底，
 * 防止外部投稿内容经源文档进入生成数据后在 AbilityList / UpgradeList
 * 的 v-html 渲染点执行脚本。采用黑名单中和策略，其余 HTML 原样保留。
 */
export function sanitizeDesc(s) {
  return String(s)
    // 危险容器标签整体剥除（含开闭与自闭合形式）
    .replace(/<\s*\/?\s*(?:script|iframe|object|embed|link|meta|base|frame|frameset)\b[^>]*>/gi, '')
    // 事件属性（on*）剥除
    .replace(/\son[\w-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    // href / src 的脚本协议替换为无效占位（data:image 不受限，仅拦可执行文档）
    .replace(
      /(href|src)\s*=\s*(?:"\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"]*"|'\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^']*'|(?:javascript|vbscript|data\s*:\s*text\/html)[^\s>]*)/gi,
      '$1="#"'
    );
}
