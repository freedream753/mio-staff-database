// 从创意工坊 GMA 解包武器模型文件到 Crowbar 工作目录（官方路线第一步）
// 输出：D:/gm/mio_glb_work/decomp_in/<key>/（mdl+vvd+vtx+phy+ani，供 Crowbar 批量反编译）
//       D:/gm/mio_glb_work/weapon_map.json（武器映射表，供后续 Blender 流水线使用）
//       D:/gm/mio_glb_work/material_index.json（全部插件的 vmt/vtf 路径索引，按需提取纹理用）
// 仅解包必需文件，不整体解压 GMA（33 个插件约 40GB，按需提取）
import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'D:/gm/steam/steamapps/workshop/content/4000';
const WORK = 'D:/gm/mio_glb_work';
const DECOMP_IN = path.join(WORK, 'decomp_in');
const OUT_DIR = path.resolve('src/RXSEND MIO服 WIKI/mio/武器/建模数据');
const collection = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'collection.json'), 'utf8'));

// 与 extract-weapon-geometry.mjs 保持一致的插件清单（RXSEND Content 系列 + MIO 服专属，排除白藏服干扰项）
const ADDONS = [
  { id: '3392469139', label: 'Weapon Content' },
  { id: '3400209684', label: 'Weapon Material Content' },
  { id: '3432043114', label: 'Breach Weapons' },
  { id: '3381260982', label: 'Addon Material' },
  { id: '3381261468', label: 'Other Content' },
  { id: '3391091401', label: 'Festive Material' },
  { id: '3403967792', label: 'Model Content' },
  { id: '3422245477', label: 'SCP Model Content' },
  { id: '3431725973', label: 'Breach Client' },
  { id: '3432029797', label: 'Breach Faces' },
  { id: '3432033623', label: 'Breach Heads' },
  { id: '3432036871', label: 'Breach Characters' },
  { id: '3432040036', label: 'Breach Misc' },
  { id: '3432041172', label: 'Breach SCP' },
  { id: '3406224698', label: 'Breach Items' },
  { id: '3404471476', label: 'Breach Map Props' },
  { id: '3403962053', label: 'New Map' },
  { id: '3432028684', label: 'Breach Animations' },
  { id: '3698534099', label: 'server_model' },
  { id: '3664130960', label: 'Server_Model-goc_sr_model' },
  { id: '3712388966', label: 'rhd_mio_shard' },
  { id: '3744023797', label: 'nn7' },
  { id: '3748508610', label: 'nin' },
  { id: '3755460667', label: 'wf' },
  { id: '3763143616', label: 'xx8' },
  { id: '3769663442', label: 'DAS' },
  { id: '3772168638', label: 'server_files_uiu5andci' },
  { id: '3774454142', label: 'server_files_24newandsnake' },
  { id: '3777500133', label: 'server_files_maxituan' },
  { id: '3764672040', label: 'server_flies_gru7' },
  { id: '3766364920', label: 'server_files_ntf_head' },
  { id: '3820742739', label: '事件-CI-掠夺者' },
  { id: '3820743610', label: '事件-SCP基金会-快速反应特遣队（RTF）' },
];

// ---------- GMA 读取（与 extract-weapon-geometry.mjs 相同实现） ----------
function readCStr(buf, offset) {
  const end = buf.indexOf(0x00, offset);
  if (end === -1) throw new Error('字符串未终止');
  return { str: buf.toString('utf8', offset, end), next: end + 1 };
}
function parseGma(fp) {
  const fd = fs.openSync(fp, 'r');
  const size = fs.fstatSync(fd).size;
  const head = Buffer.alloc(Math.min(64 * 1048576, size));
  fs.readSync(fd, head, 0, head.length, 0);
  const version = head.readUInt8(4);
  let off = 5 + 16;
  for (;;) { const s = readCStr(head, off); off = s.next; if (s.str === '') break; }
  const name = readCStr(head, off); off = name.next;
  off = readCStr(head, off).next; // desc
  off = readCStr(head, off).next; // author
  off += 4; // addon version
  const files = [];
  for (;;) {
    if (version >= 3) {
      if (head.readUInt32LE(off) === 0) { off += 4; break; }
      off += 4;
    }
    const e = readCStr(head, off); off = e.next;
    if (e.str === '') break;
    const fsize = Number(head.readBigUInt64LE(off));
    off += 12;
    files.push({ path: e.str, size: fsize });
  }
  fs.closeSync(fd);
  return { name: name.str, version, listEnd: off, totalSize: size, files };
}
function readGmaFile(gma, file) {
  let pos = gma.listEnd;
  for (const f of gma.files) {
    if (f === file) break;
    pos += f.size;
  }
  const buf = Buffer.alloc(Number(file.size));
  const fd = fs.openSync(gma.gmaPath, 'r');
  fs.readSync(fd, buf, 0, buf.length, pos);
  fs.closeSync(fd);
  return buf;
}
function gmaFileMap(gma) {
  if (!gma._map) {
    gma._map = new Map();
    for (const f of gma.files) gma._map.set(f.path.toLowerCase(), f);
  }
  return gma._map;
}
function findWithBase(gma, baseLower) {
  const map = gmaFileMap(gma);
  const vvd = map.get(baseLower + '.vvd');
  const vtx = map.get(baseLower + '.dx90.vtx') || map.get(baseLower + '.vtx') || map.get(baseLower + '.dx80.vtx') || map.get(baseLower + '.sw.vtx');
  return (vvd && vtx) ? { mdl: map.get(baseLower + '.mdl'), vvd, vtx } : null;
}
function resolveGeom(gma, mdlPath, stem) {
  const map = gmaFileMap(gma);
  const mdlLower = mdlPath.toLowerCase();
  const mdlEntry = map.get(mdlLower);
  if (!mdlEntry) return null;
  const dir = mdlLower.slice(0, mdlLower.lastIndexOf('/'));
  const exact = findWithBase(gma, mdlLower.replace(/\.mdl$/, ''));
  if (exact) return { ...exact, picked: 'exact' };
  // 同目录其他非动画 mdl
  const stemNorm = stem.toLowerCase().replace(/[^a-z0-9_]/g, '');
  const dirMdl = gma.files.filter(f => {
    const p = f.path.toLowerCase();
    return p.startsWith(dir + '/') && /\.mdl$/.test(p) && !/_anims\.mdl$/.test(p);
  });
  dirMdl.sort((a, b) => {
    const sa = a.path.toLowerCase().includes(stemNorm) ? 0 : 1;
    const sb = b.path.toLowerCase().includes(stemNorm) ? 0 : 1;
    return sa - sb || a.path.length - b.path.length;
  });
  for (const cand of dirMdl) {
    const found = findWithBase(gma, cand.path.toLowerCase().replace(/\.mdl$/, ''));
    if (found) return { ...found, picked: 'dir-fallback' };
  }
  // 全插件内按词干匹配
  const re = new RegExp('(^|[\\/_])' + stemNorm + '([\\/_\\.])');
  const globalMdl = gma.files.filter(f => {
    const p = f.path.toLowerCase();
    return /\.mdl$/.test(p) && !/_anims\.mdl$/.test(p) && re.test(p);
  });
  for (const cand of globalMdl) {
    const found = findWithBase(gma, cand.path.toLowerCase().replace(/\.mdl$/, ''));
    if (found) return { ...found, picked: 'global-fallback' };
  }
  return null;
}

// ---------- 主流程 ----------
const addons = new Map();
for (const a of ADDONS) {
  const dir = path.join(ROOT, a.id);
  const gmaFile = fs.readdirSync(dir).find(f => f.toLowerCase().endsWith('.gma'));
  const gma = parseGma(path.join(dir, gmaFile));
  gma.gmaPath = path.join(dir, gmaFile);
  gma.id = a.id; gma.label = a.label;
  addons.set(a.id, gma);
}
console.error(`已加载 ${addons.size} 个插件`);

fs.rmSync(DECOMP_IN, { recursive: true, force: true });
fs.mkdirSync(DECOMP_IN, { recursive: true });

// 逐武器解包模型文件（key = 武器槽位，与 3d.html 路由一致）
const weaponMap = {};
const failures = [];
const usedKeys = new Set();
function uniqueKey(base) {
  let k = base, i = 2;
  while (usedKeys.has(k)) k = base + '_' + i++;
  usedKeys.add(k);
  return k;
}
function unpackSlot(album, key, slot, model, label) {
  if (!model || !model.file) return;
  const gma = addons.get(model.addonId);
  if (!gma) return;
  const stem = album.match && album.match.resolved ? album.match.resolved : album.id;
  try {
    const resolved = resolveGeom(gma, model.file, stem);
    if (!resolved) throw new Error('GMA 内未找到可用的 mdl+vvd+vtx');
    const outDir = path.join(DECOMP_IN, key);
    fs.mkdirSync(outDir, { recursive: true });
    // 每槽位文件以 key 命名，保证 Crowbar 反编译输出目录唯一（不同槽位可复用同一 mdl）
    const baseLower = resolved.mdl.path.toLowerCase().replace(/\.mdl$/, '');
    const baseName = key;
    const map = gmaFileMap(gma);
    for (const [entry, ext] of [
      [resolved.mdl, '.mdl'], [resolved.vvd, '.vvd'],
      [resolved.vtx, resolved.vtx.path.toLowerCase().endsWith('.dx90.vtx') ? '.dx90.vtx' : '.vtx'],
      [map.get(baseLower + '.phy'), '.phy'],
      [map.get(baseLower + '.ani'), '.ani'],
    ]) {
      if (!entry) continue;
      fs.writeFileSync(path.join(outDir, baseName + ext), readGmaFile(gma, entry));
    }
    weaponMap[key] = {
      title: album.title, kind: album.kind, cover: album.cover, slot,
      albumId: album.id,
      label: label || (slot === 'view' ? '视角模型' : '世界模型'),
      addonId: gma.id,
      mdlGmaPath: resolved.mdl.path,
      vtxGmaPath: resolved.vtx.path,
      picked: resolved.picked,
      outDir: outDir.replace(/\\/g, '/'),
      match: stem,
    };
  } catch (e) {
    failures.push({ key, slot, reason: e.message, file: model.file });
  }
}
for (const album of collection.albums) {
  unpackSlot(album, album.id, 'view', album.model.viewmodel);
  unpackSlot(album, album.id + '_world', 'world', album.model.worldmodel);
  // 站务指定：其余全部候选文件各自成为可选槽位（key = 武器id_文件名，去重）
  for (const v of album.variants || []) {
    const base = (album.id + '_' + v.label.toLowerCase().replace(/[^a-z0-9_]/g, '')).slice(0, 80);
    unpackSlot(album, uniqueKey(base), 'variant', { file: v.file, addonId: v.addonId }, v.label);
  }
}
fs.writeFileSync(path.join(WORK, 'weapon_map.json'), JSON.stringify(weaponMap, null, 2));
console.error(`模型解包完成：${Object.keys(weaponMap).length} 个槽位，失败 ${failures.length} 项`);
for (const f of failures) console.error(`  [${f.key}] ${f.reason} :: ${f.file}`);

// 材质索引：全部插件的 vmt/vtf 路径 → 插件 id（后续按需提取纹理）
const materialIndex = {};
for (const gma of addons.values()) {
  for (const f of gma.files) {
    if (/\.(vmt|vtf)$/i.test(f.path)) {
      const k = f.path.toLowerCase();
      if (!materialIndex[k]) materialIndex[k] = { addon: gma.id, size: Number(f.size) };
    }
  }
}
fs.writeFileSync(path.join(WORK, 'material_index.json'), JSON.stringify(materialIndex));
console.error(`材质索引完成：${Object.keys(materialIndex).length} 个 vmt/vtf 文件`);
console.log('工作目录: ' + WORK);
