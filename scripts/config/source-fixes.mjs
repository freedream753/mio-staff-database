/**
 * 源数据已知错误的集中修正表（纯数据，被 parse-wiki.mjs 引用）。
 * 修复一律写在这里，源数据本体不改动；audit 对修正结果有守护。
 */

/* /mio/ 图片引用路径修正表（fixImg 使用）：源路径 → 实际路径 */
export const IMG_FIX = {
  '/mio/武器/famas%20(2).webp': '/mio/武器/famas.webp',
  '/mio/武器/famas%20(2': '/mio/武器/famas.webp',
};

/* 源文本替换表（read 使用）：[from, to] 数组，按顺序对全文应用。
   famas 两条为源引用错误（URL 缺闭合括号、以 (2 结尾）；
   弯引号两条为站务指定：展示层中文弯引号统一替换为英文引号
   （仅正文展示层，标题行无弯引号，不影响页面路径与锚点） */
export const SOURCE_TEXT_FIXES = [
  ['mio/武器/famas%20(2).webp', 'mio/武器/famas.webp'],
  ['mio/武器/famas%20(2)', 'mio/武器/famas.webp'],
  ['“', '"'],
  ['”', '"'],
];
