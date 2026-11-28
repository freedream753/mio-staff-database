import fs from 'node:fs';
import path from 'node:path';
const ROOT = 'e:/wujunze/美化2';
const legacy = fs.readFileSync(path.join(ROOT, 'docs/public/legacy/index.html'), 'utf8');
const legacyChars = [...legacy.matchAll(/class=.ol-char.[^>]*>([^<]+)<\/a>/g)].map((m) => m[1].trim());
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
