/**
 * 扫描 docs/characters 与 factions.json，生成三级侧边栏：
 *   大类(开局阵营/基金会常规支援/…) → 阵营 → [阵营总览 + 角色页]
 * 外加 事件 / 物品 分组。由 docs/.vitepress/config.mts 调用。
 * scope: 'characters' | 'events' | 'items' | undefined(全量)
 *   按板块过滤，使各板块页面只挂载自己的导航分组。
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CHAR_DIR = path.join(ROOT, 'docs/characters');
const ITEMS_DIR = path.join(ROOT, 'docs/items');
const FACTIONS_JSON = path.join(ROOT, 'docs/.vitepress/factions.json');

function parseName(mdPath) {
  const head = fs.readFileSync(mdPath, 'utf8').slice(0, 300);
  const m = head.match(/^name:\s*"(.+?)"\s*$/m);
  return m ? m[1] : path.basename(mdPath, '.md');
}

const enc = (s) => encodeURIComponent(s);

function factionGroup(entry) {
  const dir = path.join(CHAR_DIR, entry.dir);
  const files = fs.readdirSync(dir).filter((n) => n.endsWith('.md'));
  const items = [
    { text: '阵营总览', link: `/factions/${enc(entry.dir)}` },
    ...files.map((n) => ({
      text: parseName(path.join(dir, n)),
      link: `/characters/${enc(entry.dir)}/${enc(n.slice(0, -3))}`,
    })),
  ];
  return { text: entry.label, collapsed: false, items };
}

function itemsGroup(entry) {
  // 类别目录下的角色页 + 类别索引页
  const dir = path.join(ITEMS_DIR, entry.dir);
  const files = fs.readdirSync(dir).filter((n) => n.endsWith('.md'));
  return {
    text: entry.label,
    collapsed: false,
    items: [
      { text: '分类总览', link: `/items/${enc(entry.dir)}` },
      ...files.map((n) => ({ text: n.slice(0, -3), link: `/items/${enc(entry.dir)}/${enc(n.slice(0, -3))}` })),
    ],
  };
}

export function buildSidebar(scope) {
  const manifest = JSON.parse(fs.readFileSync(FACTIONS_JSON, 'utf8'));
  const groups = new Map();
  for (const entry of manifest) {
    if (entry.type === 'faction') {
      const dir = path.join(CHAR_DIR, entry.dir);
      if (!fs.existsSync(dir)) continue;
      const g = groups.get(entry.group) ?? { text: entry.group, collapsed: false, items: [] };
      g.items.push(factionGroup(entry));
      groups.set(entry.group, g);
    } else if (entry.type === 'events') {
      const g = groups.get('事件') ?? { text: '事件', collapsed: false, items: [] };
      g.items.push({ text: entry.label, link: `/events/${enc(entry.dir)}` });
      groups.set('事件', g);
    } else if (entry.type === 'items') {
      const dir = path.join(ITEMS_DIR, entry.dir);
      if (!fs.existsSync(dir)) continue;
      const g = groups.get('物品') ?? { text: '物品', collapsed: false, items: [] };
      g.items.push(itemsGroup(entry));
      groups.set('物品', g);
    }
  }
  // 事件一览放最前
  const ev = groups.get('事件');
  if (ev) ev.items.unshift({ text: '事件一览', link: '/events/' });
  const all = [...groups.values()];
  if (scope === 'characters') return all.filter((g) => g.text !== '事件' && g.text !== '物品');
  if (scope === 'events') return all.filter((g) => g.text === '事件');
  if (scope === 'items') return all.filter((g) => g.text === '物品');
  return all;
}
