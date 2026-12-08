// 从 collection.json 生成自包含展示页 index.html（数据内嵌，扁平样式，哈希路由 #/<id>）
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve('src/RXSEND MIO服 WIKI/mio/武器/建模数据');
const data = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'collection.json'), 'utf8'));
// 几何收录数（models/manifest.js 由 extract-weapon-geometry.mjs 生成，缺失时显示 0）
let geoReady = 0;
try {
  const manSrc = fs.readFileSync(path.join(OUT_DIR, 'models', 'manifest.js'), 'utf8');
  geoReady = JSON.parse(manSrc.match(/WEAPON_MANIFEST = (.*);/s)[1]).list.length;
} catch { /* 未生成几何数据 */ }
// 插件原生视图已转换数（models_native/manifest_native.js 由 pack-native-jsonp.mjs 生成，缺失时显示 0）
let nativeReady = 0;
try {
  const natSrc = fs.readFileSync(path.join(OUT_DIR, 'models_native', 'manifest_native.js'), 'utf8');
  nativeReady = JSON.parse(natSrc.match(/WEAPON_NATIVE_MANIFEST = (.*);/s)[1]).converted;
} catch { /* 未生成原生视图数据 */ }

const kinds = [...new Set(data.albums.map(a => a.kind))];

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>RXSEND MIO 武器建模图鉴</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: "Microsoft YaHei", 微软雅黑, sans-serif; background: #ffffff; color: #1a1a1a; padding: 32px; }
  h1 { font-size: 26px; margin-bottom: 8px; }
  .sub { color: #666; font-size: 13px; line-height: 1.7; max-width: 900px; }
  .stats { margin: 16px 0; font-size: 13px; color: #444; }
  .filters { margin: 16px 0 24px; display: flex; flex-wrap: wrap; gap: 8px; }
  .filters button { font-family: inherit; font-size: 13px; padding: 5px 14px; border: 1px solid #999; background: #fff; cursor: pointer; }
  .filters button.on { background: #1a1a1a; color: #fff; border-color: #1a1a1a; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 16px; }
  .card { border: 1px solid #ccc; padding: 12px; cursor: pointer; background: #fff; }
  .card:hover { border-color: #1a1a1a; }
  .card img { width: 100%; height: 110px; object-fit: contain; display: block; margin-bottom: 10px; }
  .card .t { font-size: 14px; font-weight: bold; margin-bottom: 4px; word-break: break-all; }
  .card .k { font-size: 12px; color: #777; }
  .back { display: inline-block; margin-bottom: 20px; font-size: 14px; border: 1px solid #999; padding: 6px 16px; cursor: pointer; background: #fff; }
  table { border-collapse: collapse; width: 100%; font-size: 13px; }
  th, td { border: 1px solid #ddd; padding: 6px 10px; text-align: left; }
  th { background: #f2f2f2; font-weight: bold; width: 160px; }
  h2 { font-size: 20px; margin: 8px 0 4px; }
  h3 { font-size: 15px; margin: 24px 0 10px; border-left: 4px solid #1a1a1a; padding-left: 10px; }
  .twocol { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
  @media (max-width: 900px) { .twocol { grid-template-columns: 1fr; } }
  .chips { margin: 8px 0 16px; }
  .chip { display: inline-block; border: 1px solid #bbb; padding: 2px 10px; margin: 0 6px 6px 0; font-size: 12px; color: #555; }
  .list { font-size: 13px; line-height: 1.9; }
  .cover { width: 260px; height: 180px; object-fit: contain; border: 1px solid #ddd; display: block; margin-bottom: 12px; }
  .unmatch td { color: #888; }
  code { font-family: Consolas, monospace; font-size: 12px; color: #444; word-break: break-all; }
</style>
</head>
<body>
<div id="app"></div>
<script>
const DATA = ${JSON.stringify(JSON.stringify(data))};
const D = JSON.parse(DATA);
const KINDS = ${JSON.stringify(kinds)};
const byId = {};
D.albums.forEach(a => byId[a.id] = a);

function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
let curKind = '全部';

function grid() {
  const list = D.albums.filter(a => curKind === '全部' || a.kind === curKind);
  return '<div class="filters">' + ['全部', ...KINDS].map(k =>
    '<button class="' + (k === curKind ? 'on' : '') + '" data-kind="' + esc(k) + '">' + esc(k) + '</button>').join('') + '</div>'
    + '<div class="grid">' + list.map(a =>
      '<div class="card" data-id="' + esc(a.id) + '">'
      + '<img src="' + a.cover + '" alt="' + esc(a.title) + '">'
      + '<div class="t">' + esc(a.title) + '</div>'
      + '<div class="k">' + esc(a.kind) + (a.match && a.match.aliased ? ' · 同源模型' : '') + '</div>'
      + '</div>').join('') + '</div>';
}

function modelTable(m, label) {
  if (!m) return '';
  const c = m.counts;
  const b = m.bounds;
  const rows = [
    ['模型文件', '<code>' + esc(m.file) + '</code>'],
    ['来源插件', esc(m.addon) + '（ID ' + esc(m.addonId) + '）'],
    ['引擎格式', esc(m.engineFormat) + ' · ' + esc(m.layout || '')],
    ['文件大小', m.sizeKB + ' KB'],
    ['包围盒最小点', b.min.join(' / ') + ' 单位'],
    ['包围盒最大点', b.max.join(' / ') + ' 单位'],
    ['外形尺寸', b.size.join(' / ') + ' 单位（' + b.sizeMeters.join(' / ') + ' 米）'],
    ['骨骼', c.bones], ['骨骼控制器', c.boneControllers],
    ['命中盒组', c.hitboxSets], ['模型部件', c.bodyParts],
    ['动画片段', c.animations], ['动作序列', c.sequences],
    ['材质数量', c.textures], ['皮肤方案', c.skinFamilies],
    ['挂点数量', c.attachments],
    ['眼位坐标', (m.eyeposition || []).join(' / ')],
  ];
  let s = '<h3>' + label + '</h3><table>';
  for (const [k, v] of rows) s += '<tr><th>' + k + '</th><td>' + v + '</td></tr>';
  s += '<tr><th>材质列表</th><td class="list">' + (m.textures || []).map(t => '<span class="chip">' + esc(t) + '</span>').join('') + '</td></tr>';
  s += '<tr><th>材质搜索目录</th><td class="list">' + (m.textureDirs || []).map(t => '<code>' + esc(t) + '</code>').join(' ') + '</td></tr>';
  s += '</table>';
  return s;
}

function detail(id) {
  const a = byId[id];
  if (!a) return home();
  let s = '<button class="back" data-home="1">返回图鉴</button>'
    + '<a class="back" href="3d.html#/' + esc(a.id) + '" style="text-decoration:none;color:inherit">查看 3D 模型</a>'
    + '<img class="cover" src="' + a.cover + '" alt="' + esc(a.title) + '">'
    + '<h2>' + esc(a.title) + '</h2>'
    + '<div class="chips"><span class="chip">' + esc(a.kind) + '</span><span class="chip">ID: ' + esc(a.id) + '</span>'
    + '<span class="chip">来源: ' + esc((a.model.viewmodel || a.model.worldmodel || {}).addon || '') + '</span>'
    + (a.match && a.match.aliased ? '<span class="chip">同源模型映射: ' + esc(a.match.resolved) + '</span>' : '')
    + '</div>';
  s += modelTable(a.model.viewmodel, '视角模型（第一人称）');
  s += modelTable(a.model.worldmodel, '世界模型（地面/手持展示）');
  s += '<h3>模型部件 / 配件（对应原站音轨）</h3><div class="list">'
    + (a.tracks.length ? a.tracks.map(t => '<div><code>' + esc(t.path) + '</code></div>').join('') : '无') + '</div>';
  return s;
}

function unmatched() {
  return '<h3>未匹配武器（' + D.unmatched.length + '）</h3>'
    + '<p class="sub">以下缩略图在 RXSEND Content 全系列与 MIO 服专属插件中未找到对应 MDL 模型；白藏服补充包与 bzbreach 系列已按约定排除，未参与检索。</p>'
    + '<table class="unmatch"><tr><th>缩略图</th><th>WIKI 名称</th></tr>'
    + D.unmatched.map(u => '<tr><td>' + esc(u.file) + '</td><td>' + esc(u.title) + '</td></tr>').join('') + '</table>';
}

function home() {
  const cats = {};
  D.albums.forEach(a => cats[a.kind] = (cats[a.kind] || 0) + 1);
  let s = '<h1>RXSEND MIO 武器建模图鉴</h1>'
    + '<p class="sub">' + esc(D.theme.description) + '</p>'
    + '<p><a href="3d.html" style="display:inline-block;border:1px solid #1a1a1a;padding:6px 18px;font-size:14px;text-decoration:none;color:inherit;background:#fff">打开 3D 模型查看器（可拖拽旋转/缩放，${geoReady} 款已收录几何）</a>　<a href="native.html" style="display:inline-block;border:1px solid #999;padding:6px 18px;font-size:14px;text-decoration:none;color:#555;background:#fff">打开插件原生视图（按插件目录原样分组，${nativeReady} 个模型已转换）</a></p>'
    + '<div class="stats">数据日期 ' + esc(D.theme.dataDate) + ' ｜ 收录武器 ' + D.albums.length + ' 款 ｜ 未匹配 ' + D.unmatched.length + ' 款 ｜ 单位: ' + esc(D.theme.unit)
    + ' ｜ 已排除: ' + esc(D.theme.excluded.join('、')) + ' ｜ 分类: ' + Object.entries(cats).map(([k, n]) => esc(k) + ' ' + n).join(' · ') + '</div>'
    + grid() + unmatched();
  return s;
}

function render() {
  const h = location.hash.replace(/^#\\/?/, '');
  const id = h ? decodeURIComponent(h.split('/')[0]) : '';
  document.getElementById('app').innerHTML = id && byId[id] ? detail(id) : home();
}
window.addEventListener('hashchange', render);
document.getElementById('app').addEventListener('click', e => {
  const card = e.target.closest('.card');
  if (card) { location.hash = '#/' + card.dataset.id; return; }
  const btn = e.target.closest('button');
  if (btn && btn.dataset.kind) { curKind = btn.dataset.kind; render(); return; }
  if (btn && btn.dataset.home) { location.hash = ''; return; }
});
render();
</script>
</body>
</html>
`;
const out = path.join(OUT_DIR, 'index.html');
fs.writeFileSync(out, html, 'utf8');
console.log('生成: ' + out + ' (' + (fs.statSync(out).size / 1024).toFixed(0) + ' KB)');
