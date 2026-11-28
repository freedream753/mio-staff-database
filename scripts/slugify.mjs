/**
 * 与 VitePress 内置 slugify 逐字一致的共享实现。
 * 页面标题锚点由 VitePress 渲染（NFKD 归一化后剥离特殊字符），
 * 侧边栏与物品跳转链接必须使用同一算法，否则锚点无法命中目标。
 * 参照: node_modules/vitepress/dist/node/chunk-D3CUZ4fa.js 的 slugify
 */
const rControl = /[\u0000-\u001f]/g;
const rSpecial = /[\s~`!@#$%^&*()\-_+=[\]{}|\\;:"'"“”‘’<>,.?/]+/g;
const rCombining = /[\u0300-\u036F]/g;

export const slugify = (str) =>
  str
    .normalize('NFKD')
    .replace(rCombining, '')
    .replace(rControl, '')
    .replace(rSpecial, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/^(\d)/, '_$1')
    .toLowerCase();
