import fs from 'node:fs';
import path from 'node:path';
// 【已归档】旧版覆盖对照工具：旧版单文件 HTML 已于 2026-11-29 移出仓库与部署产物，
// 本地归档于 local-archive/legacy/index.html（gitignore），需要对照时手动运行本脚本
const ROOT = path.resolve(import.meta.dirname, '..');
const legacy = fs.readFileSync(path.join(ROOT, 'local-archive/legacy/index.html'), 'utf8');
// 提取正则与 audit.mjs 原「第 6 节」一致（D8）：class="ol-char" 双引号精确匹配，
// audit 中该节已随旧版文件移除，本脚本为唯一存活副本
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
