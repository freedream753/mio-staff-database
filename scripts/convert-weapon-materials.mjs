// 武器材质提取：解析 Crowbar 反编译产物（QC + reference SMD），定位 VMT/VTF 并从 GMA 按需提取
// 输出：D:/gm/mio_glb_work/textures/<key>/<材质名>.vtf（原始 VTF，供 vtf2png.py 转 PNG）
//       D:/gm/mio_glb_work/textures_meta.json（key → 材质列表与查找明细）
import fs from 'node:fs';
import path from 'node:path';

const WORK = 'D:/gm/mio_glb_work';
const ROOT = 'D:/gm/steam/steamapps/workshop/content/4000';
const DECOMP_OUT = path.join(WORK, 'decomp_out');
// 可选参数：--map <映射文件> --meta-out <元数据文件> --misses-out <缺失文件>（默认按 wiki 槽位流程）
const argvStr = process.argv.slice(2);
function argVal(name, def) {
  const i = argvStr.indexOf(name);
  return i !== -1 ? argvStr[i + 1] : def;
}
const MAP_FILE = argVal('--map', 'weapon_map.json');
const META_FILE = argVal('--meta-out', 'textures_meta.json');
const MISSES_FILE = argVal('--misses-out', 'textures_misses.json');
const TEXTURES = path.join(WORK, 'textures');

const weaponMap = JSON.parse(fs.readFileSync(path.join(WORK, MAP_FILE), 'utf8'));
const materialIndex = JSON.parse(fs.readFileSync(path.join(WORK, 'material_index.json'), 'utf8'));

// ---------- GMA 读取（与 unpack-weapon-gma.mjs 相同实现） ----------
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
  return { version, listEnd: off, files };
}
function readGmaFile(gmaPath, gma, file) {
  let pos = gma.listEnd;
  for (const f of gma.files) {
    if (f === file) break;
    pos += f.size;
  }
  const buf = Buffer.alloc(Number(file.size));
  const fd = fs.openSync(gmaPath, 'r');
  fs.readSync(fd, buf, 0, buf.length, pos);
  fs.closeSync(fd);
  return buf;
}
const gmaCache = new Map(); // addonId → { gmaPath, gma }
function getGma(addonId) {
  if (!gmaCache.has(addonId)) {
    const dir = path.join(ROOT, addonId);
    const gmaFile = fs.readdirSync(dir).find(f => f.toLowerCase().endsWith('.gma'));
    const gmaPath = path.join(dir, gmaFile);
    gmaCache.set(addonId, { gmaPath, gma: parseGma(gmaPath) });
  }
  return gmaCache.get(addonId);
}

// ---------- 解析 ----------
const norm = (s) => s.replace(/\\/g, '/').toLowerCase();

// QC 中的 $cdmaterials（按顺序）与 $texturegroup 材质组
function parseQc(text) {
  const cdmaterials = [];
  for (const m of text.matchAll(/\$cdmaterials\s+"([^"]+)"/gi)) cdmaterials.push(norm(m[1]));
  const texturegroups = [];
  for (const m of text.matchAll(/\$texturegroup\s+"?skinfamilies"?[\s\S]*?\{([\s\S]*?)\n\}/gi)) {
    const fams = [];
    for (const f of m[1].matchAll(/\{([^}]*)\}/g)) {
      fams.push([...f[1].matchAll(/"([^"]+)"/g)].map(x => x[1]));
    }
    texturegroups.push(fams);
  }
  return { cdmaterials, texturegroups };
}

// reference SMD 中的材质名（triangles 段内非数字行，去重）
function parseSmdMaterials(text) {
  const mats = [];
  let inTriangles = false;
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (t === 'triangles') { inTriangles = true; continue; }
    if (t === 'end') { inTriangles = false; continue; }
    if (!inTriangles || !t) continue;
    if (/^(version|nodes|skeleton|vertexanimation)$/.test(t)) continue;
    if (/^-?\d+(\s|$)/.test(t)) continue; // 顶点行
    if (!mats.includes(t)) mats.push(t);
  }
  return mats;
}

// VMT 文本解析（去掉 // 注释后在含 $basetexture 的行内取路径，忽略大小写与引号）
function parseVmtBasetexture(text) {
  const cleaned = text.replace(/\/\/[^\n]*/g, '');
  for (const line of cleaned.split(/\r?\n/)) {
    const i = line.toLowerCase().indexOf('$basetexture');
    if (i === -1) continue;
    const rest = line.slice(i + '$basetexture'.length).replace(/"/g, '').trim();
    if (rest) return norm(rest.split(/\s+/)[0]);
  }
  return null;
}

// QC 中各 $bodygroup 的默认网格（首个 studio 行，即 LOD0/默认状态）
function parseQcBodyMeshes(qcText) {
  const out = [];
  for (const m of qcText.matchAll(/\$(?:bodygroup|body)\s+"?[^"\n]*"?\s*\{([\s\S]*?)\n\}/g)) {
    const first = m[1].match(/studio\s+"([^"]+\.smd)"/i);
    if (first && !out.includes(first[1])) out.push(first[1]);
  }
  return out;
}

// 在材质索引中查找 VMT（索引键全小写）：依次尝试各 $cdmaterials 前缀，失败则全库后缀唯一匹配
function findVmt(name, cdmaterials) {
  const nameLower = name.toLowerCase();
  for (const cd of cdmaterials) {
    const k = 'materials/' + cd.replace(/\/$/, '') + '/' + nameLower + '.vmt';
    if (materialIndex[k]) return { path: k, how: 'cdmaterials:' + cd };
  }
  const hits = Object.keys(materialIndex).filter(k => k.endsWith('/' + nameLower + '.vmt'));
  if (hits.length === 1) return { path: hits[0], how: 'suffix-unique' };
  if (hits.length > 1) return { path: hits[0], how: 'suffix-multi(' + hits.length + ')' };
  return null;
}
// 查找 VTF：materials/<basetexture>.vtf；失败则后缀匹配
function findVtf(basetexture) {
  const k = 'materials/' + basetexture + '.vtf';
  if (materialIndex[k]) return { path: k, how: 'exact' };
  const stem = basetexture.replace(/.*\//, '');
  const hits = Object.keys(materialIndex).filter(x => x.endsWith('/' + stem + '.vtf'));
  if (hits.length >= 1) return { path: hits[0], how: 'suffix(' + hits.length + ')' };
  return null;
}

// ---------- 主流程 ----------
// 仅默认 wiki 流程清空纹理目录（原生流程与 wiki 共享 textures/，避免误删已有 PNG）
if (MAP_FILE === 'weapon_map.json') fs.rmSync(TEXTURES, { recursive: true, force: true });
fs.mkdirSync(TEXTURES, { recursive: true });

const meta = {};
const misses = [];
let totalMats = 0, okMats = 0;

// 在反编译输出中定位每个槽位的 qc + reference SMD（输出结构：decomp_out/**/<key>/...）
function findSlotOutputs(key) {
  const qc = [];
  const smds = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.toLowerCase().endsWith('.qc')) qc.push(p);
      else if (/reference\.smd$/i.test(e.name)) smds.push(p);
    }
  };
  // 优先精确匹配槽位目录名，否则全输出扫描（含目录名含 key）
  const cand = path.join(DECOMP_OUT, key);
  if (fs.existsSync(cand)) { walk(cand); return { qc, smds }; }
  for (const top of fs.readdirSync(DECOMP_OUT)) {
    const p = path.join(DECOMP_OUT, top);
    if (!fs.statSync(p).isDirectory()) continue;
    if (top.toLowerCase() === key.toLowerCase()) { walk(p); return { qc, smds }; }
  }
  return { qc, smds };
}

for (const [key, info] of Object.entries(weaponMap)) {
  const { qc, smds } = findSlotOutputs(key);
  if (!qc.length) {
    misses.push({ key, reason: '反编译产物缺失', qc: qc.length, smds: smds.length });
    continue;
  }
  const qcText = fs.readFileSync(qc[0], 'utf8');
  const { cdmaterials, texturegroups } = parseQc(qcText);
  // 网格 = QC 各 $bodygroup 的默认 studio 网格（解析失败时回退 *reference.smd）
  let bodyMeshes = parseQcBodyMeshes(qcText);
  let smdFiles = bodyMeshes.length
    ? bodyMeshes.map(f => path.join(path.dirname(qc[0]), f))
    : smds;
  smdFiles = smdFiles.filter(f => fs.existsSync(f));
  if (!smdFiles.length) {
    misses.push({ key, reason: 'QC 网格引用均不存在: ' + bodyMeshes.join(',') });
    continue;
  }
  let matNames = [];
  const seen = new Set();
  for (const smd of smdFiles) {
    const smdText = fs.readFileSync(smd, 'utf8');
    for (const m of parseSmdMaterials(smdText)) {
      if (!seen.has(m)) { seen.add(m); matNames.push(m); }
    }
  }
  // $texturegroup 仅纳入每个皮肤家族组的第一套（默认皮肤）
  for (const fam of texturegroups) {
    const list = fam[0] || [];
    for (const m of list) if (!seen.has(m)) { seen.add(m); matNames.push(m); }
  }
  const outDir = path.join(TEXTURES, key);
  const list = [];
  for (const name of matNames) {
    totalMats++;
    const vmtHit = findVmt(name, cdmaterials);
    if (!vmtHit) { list.push({ mat: name, vmt: null, vtf: null, error: 'VMT 未找到' }); misses.push({ key, mat: name, reason: 'VMT 未找到' }); continue; }
    const entry = materialIndex[vmtHit.path];
    const { gmaPath, gma } = getGma(entry.addon);
    const vmtEntry = gma.files.find(f => f.path.toLowerCase() === vmtHit.path);
    const vmtText = readGmaFile(gmaPath, gma, vmtEntry).toString('utf8');
    const basetexture = parseVmtBasetexture(vmtText);
    if (!basetexture) { list.push({ mat: name, vmt: vmtHit.path, vtf: null, error: 'VMT 无 $basetexture' }); misses.push({ key, mat: name, reason: 'VMT 无 $basetexture' }); continue; }
    const basetextureNorm = basetexture.replace(/\.vtf$/i, ''); // 站务指定：VMT 引用可能自带 .vtf 后缀，剥离后规范化
    const vtfHit = findVtf(basetextureNorm);
    if (!vtfHit) { list.push({ mat: name, vmt: vmtHit.path, vtf: null, error: 'VTF 未找到: ' + basetextureNorm }); misses.push({ key, mat: name, reason: 'VTF 未找到: ' + basetextureNorm }); continue; }
    const vtfEntry = materialIndex[vtfHit.path];
    const vtfGma = getGma(vtfEntry.addon);
    const vtfFile = vtfGma.gma.files.find(f => f.path.toLowerCase() === vtfHit.path);
    const vtfBuf = readGmaFile(vtfGma.gmaPath, vtfGma.gma, vtfFile);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, name + '.vtf'), vtfBuf);
    fs.writeFileSync(path.join(outDir, name + '.vmt.txt'), vmtText);
    okMats++;
    list.push({ mat: name, vmt: vmtHit.path, vtf: vtfHit.path, vtfSize: vtfBuf.length });
  }
  meta[key] = { title: info.title, qc: qc[0].replace(/\\/g, '/'), smds: smdFiles.map(s => s.replace(/\\/g, '/')), cdmaterials, materials: list };
}

fs.writeFileSync(path.join(WORK, META_FILE), JSON.stringify(meta, null, 1));
fs.writeFileSync(path.join(WORK, MISSES_FILE), JSON.stringify(misses, null, 1));
console.error(`材质提取完成：${Object.keys(meta).length} 个槽位，${totalMats} 个材质中 ${okMats} 个成功提取 VTF，${misses.length} 项缺失`);
console.log('输出目录: ' + TEXTURES);
