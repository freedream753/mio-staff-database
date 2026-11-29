/**
 * 【已归档，勿执行】一次性迁移脚本：docs/public/legacy/index.html → docs/characters/**.md
 * 迁移早已完成，且其产物格式已过期（factions.json 缺 group/type 字段，
 * 会破坏 gen-sidebar 与 config.mts 构建）——误执行会用旧版 HTML 数据覆盖
 * parse-wiki 生成的角色页。仅作历史参考保留。
 * 历史用法: npm run migrate（该 npm 脚本已移除）
 */
import * as cheerio from 'cheerio';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, 'docs/public/legacy/index.html');
const OUT = path.join(ROOT, 'docs/characters');

// Windows/Linux 文件名非法字符 + 空白
const sanitize = (s) => s.replace(/[\\/:*?"<>|\s]+/g, '').replace(/^[.]+/, '');

const $ = cheerio.load(fs.readFileSync(SRC, 'utf8'), { decodeEntities: false });

// ---- 1. 从大纲栏提取 阵营→角色 映射（顺序即侧边栏顺序） ----
const groups = $('.ol-group').map((_, g) => {
  const $g = $(g);
  return {
    faction: $g.find('.ol-faction').clone().children().remove().end().text().trim(),
    chars: $g.find('.ol-char').map((_, a) => ({
      id: $(a).attr('href').slice(1),
      name: $(a).text().trim(),
    })).get(),
  };
}).get();

console.log(`解析到 ${groups.length} 个阵营 / ${groups.reduce((n, g) => n + g.chars.length, 0)} 个角色`);

const esc = (s) => JSON.stringify(s ?? null).replace(/'/g, '&#39;');
let written = 0, warnings = [];

for (const g of groups) {
  const fdir = sanitize(g.faction);
  for (const ch of g.chars) {
    const card = $(`#${ch.id}`);
    if (!card.length) { warnings.push(`${ch.id} 未找到卡片`); continue; }

    const fm = {
      name: card.find('.doc-name').first().text().trim() || ch.name,
      faction: fdir,
      factionLabel: g.faction,
      level: card.find('.badge-lv b').first().text().trim(),
      roleType: card.find('.badge-role b').first().text().trim() || undefined,
      scpClass: card.find('.badge-scp b').first().text().trim() || undefined,
      mode: card.find('.doc-chips .chip-mode').first().text().trim() || undefined,
      image: undefined,
      status: 'draft',
    };

    // 立绘图
    const img = card.find('figure.portrait img').first();
    if (img.length) {
      const src = img.attr('src') || '';
      fm.image = src.replace(/^.*attachments\//, '/images/') || undefined;
    }

    // 简介
    const desc = card.find('.desc-text').first().text().trim();

    // 技能
    const abilities = card.find('.ability').map((_, a) => {
      const $a = $(a);
      const cdText = $a.find('.chip-cd').first().text().trim();
      return {
        name: $a.find('.ability-name').first().text().trim() || null,
        cd: cdText.match(/\d+/) ? Number(cdText.match(/\d+/)[0]) : null,
        desc: $a.find('.ability-desc').first().text().trim() || null,
      };
    }).get();

    // 补充说明
    const notes = card.find('.notes li').map((_, li) => $(li).text().trim()).get();

    // 基础数据（收集所有 stat 键值对，覆盖 hp/外号/出生地及额外字段）
    const stats = {};
    card.find('.stat').each((_, s) => {
      const $s = $(s);
      const k = $s.find('.stat-k').first().text().trim();
      const v = $s.find('.stat-v').first().text().trim();
      if (k) stats[k] = v || null;
    });

    // ---- 生成 Markdown ----
    const lines = ['---'];
    for (const [k, v] of Object.entries(fm)) {
      if (v === undefined || v === '') continue;
      lines.push(`${k}: ${JSON.stringify(v)}`);
    }
    lines.push('---', '');

    lines.push('<DossierHeader />', '');

    if (desc) {
      lines.push('## 简介', '', desc, '');
    } else {
      warnings.push(`${fm.name}(${ch.id}) 缺少简介`);
    }

    if (abilities.length) {
      lines.push('## 技能', '', `<AbilityList :abilities='${esc(abilities)}' />`, '');
    } else {
      warnings.push(`${fm.name}(${ch.id}) 缺少技能`);
    }

    if (notes.length) {
      lines.push('## 补充说明', '');
      notes.forEach((n, i) => lines.push(`${i + 1}. ${n}`));
      lines.push('');
    }

    if (Object.keys(stats).length) {
      lines.push('## 基础数据', '', `<StatGrid :stats='${esc(stats)}' />`, '');
    } else {
      warnings.push(`${fm.name}(${ch.id}) 缺少基础数据`);
    }

    const fileDir = path.join(OUT, fdir);
    fs.mkdirSync(fileDir, { recursive: true });
    const fname = `${ch.id}-${sanitize(fm.name)}.md`;
    fs.writeFileSync(path.join(fileDir, fname), lines.join('\n'), 'utf8');
    written++;
  }
}

// ---- 阵营顺序清单（供 gen-sidebar 使用，保持与旧站一致的分组顺序） ----
const vpDir = path.join(ROOT, 'docs/.vitepress');
fs.mkdirSync(vpDir, { recursive: true });
fs.writeFileSync(
  path.join(vpDir, 'factions.json'),
  JSON.stringify(groups.map((g) => ({ label: g.faction, dir: sanitize(g.faction), count: g.chars.length })), null, 2),
  'utf8'
);

// ---- 阵营索引页 ----
const facDir = path.join(ROOT, 'docs/factions');
fs.mkdirSync(facDir, { recursive: true });
const toc = groups.map((g) => {
  const d = sanitize(g.faction);
  return `- [${g.faction}](/factions/${encodeURIComponent(d)}) <span class="mono">(${g.chars.length})</span>`;
});
fs.writeFileSync(
  path.join(facDir, 'index.md'),
  `---\ntitle: 阵营总览\n---\n\n# 阵营总览\n\n共 ${groups.length} 个大类 / ${written} 条档案：\n\n${toc.join('\n')}\n`
);
for (const g of groups) {
  const fdir = sanitize(g.faction);
  const items = g.chars.map((c) => {
    const slug = `${c.id}-${sanitize(c.name)}`;
    return `- [${c.name}](/characters/${encodeURIComponent(fdir)}/${encodeURIComponent(slug)})`;
  });
  fs.writeFileSync(
    path.join(facDir, `${fdir}.md`),
    `---\ntitle: ${JSON.stringify(g.faction)}\n---\n\n# ${g.faction}\n\n共 ${g.chars.length} 名角色：\n\n${items.join('\n')}\n`,
    'utf8'
  );
}

console.log(`写入 ${written} 个角色页 + ${groups.length} 个阵营索引页`);
if (warnings.length) {
  console.log(`\n${warnings.length} 条警告:`);
  warnings.forEach((w) => console.log('  ⚠ ' + w));
}
