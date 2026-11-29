import fs from 'node:fs';
import path from 'node:path';
// ROOT 由脚本自身位置推导（D5）：不再硬编码绝对路径，任意检出位置均可运行
const ROOT = path.resolve(import.meta.dirname, '..');
const legacy = fs.readFileSync(path.join(ROOT, 'docs/public/legacy/index.html'), 'utf8');
// 提取正则与 audit.mjs 第 6 节保持一致（D8）：class="ol-char" 双引号精确匹配，
// 两处并存易漂移，修改时需同步
const legacyChars = [...legacy.matchAll(/class="ol-char"[^>]*>([^<]+)<\/a>/g)].map((m) => m[1].trim());
const gen = [];
for (const d of fs.readdirSync(path.join(ROOT, 'docs/characters'))) {
  for (const f of fs.readdirSync(path.join(ROOT, 'docs/characters', d))) {
    const head = fs.readFileSync(path.join(ROOT, 'docs/characters', d, f), 'utf8').slice(0, 400);
    const m = head.match(/^name:\s*"(.*)"\s*$/m);
    if (m) gen.push(m[1].replaceAll('\\"', '"'));
  }
}
const loose = new Set(gen.map((n) => n.replace(/\s+/g, '')));
const missing = [...new Set(legacyChars.filter((n) => !loose.has(n.replace(/\s+/g, ''))))];
console.log(`旧版 ${legacyChars.length} 个角色，新站 ${gen.length} 个，缺失 ${missing.length} 个：`);
console.log(missing.join(' | '));
