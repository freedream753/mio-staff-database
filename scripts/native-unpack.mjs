// 按插件原生目录解包全部武器模型（"原汁原味"视图流水线第一步）
// 与 unpack-weapon-gma.mjs 的区别：不做 wiki 别名匹配，直接遍历每个插件 GMA 内全部 .mdl，
// 原生 key = <插件id>__<模型路径规范化>，目录结构原样保留。
// 输出：D:/gm/mio_glb_work/native_map.json      （key → 模型信息，schema 与 weapon_map.json 兼容）
//       D:/gm/mio_glb_work/native_tree.json     （插件 → 目录 → 文件 的完整原生树，含未转换项）
//       D:/gm/mio_glb_work/decomp_in/<key>/     （新 key 的 mdl+vvd+vtx+phy+ani，供 Crowbar）
// 已转换复用：weapon_map.json 中指向同一 GMA 文件的槽位直接复用其 GLB 与统计，不重复转换。
import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'D:/gm/steam/steamapps/workshop/content/4000';
const WORK = 'D:/gm/mio_glb_work';
const DECOMP_IN = path.join(WORK, 'decomp_in');

// 与 unpack-weapon-gma.mjs 保持一致的插件清单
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
  { id: '3767574980', label: 'cw_kk_doi' },
];

// 站务指定：3767574980（cw_kk_doi）仅纳入指定武器文件（mg42/aks74uz/hk416 各 v+w；ak27 四候选 ak5d/ak12u/ak742/akmconc 各 v+w），其余按非武器排除
const LIMITED_FILES = new Set([
  '3767574980|models/weapons/v_mg42.mdl',
  '3767574980|models/weapons/w_mg42.mdl',
  '3767574980|models/weapons/ethereal/v_aks74uz.mdl',
  '3767574980|models/weapons/ethereal/w_aks74uz.mdl',
  '3767574980|models/weapons/ethereal/v_hk416.mdl',
  '3767574980|models/weapons/ethereal/w_hk416.mdl',
  '3767574980|models/weapons/ethereal/v_ak5d.mdl',
  '3767574980|models/weapons/ethereal/w_ak5d.mdl',
  '3767574980|models/weapons/ethereal/v_ak12u.mdl',
  '3767574980|models/weapons/ethereal/w_ak12u.mdl',
  '3767574980|models/weapons/ethereal/v_ak742.mdl',
  '3767574980|models/weapons/ethereal/w_ak742.mdl',
  '3767574980|models/weapons/ethereal/v_akmconc.mdl',
  '3767574980|models/weapons/ethereal/w_akmconc.mdl',
]);

// 仅转换武器相关插件（角色/头像/地图道具/动画等只进目录树，不转换）
const NO_CONVERT = new Set([
  '3431725973', // Breach Client
  '3432029797', // Breach Faces
  '3432033623', // Breach Heads
  '3432036871', // Breach Characters
  '3432040036', // Breach Misc
  '3432041172', // Breach SCP
  '3406224698', // Breach Items
  '3404471476', // Breach Map Props
  '3403962053', // New Map
  '3432028684', // Breach Animations
]);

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

// ---------- 虚拟编号（人工分类用） ----------
// 编号必须跨次生成保持稳定：优先从已提交的 manifest_native.js 读旧编号（插件id|路径 → n），
// 未知文件按遍历顺序（插件固定顺序 → 目录排序 → 文件排序）从现有最大号之后顺次分配。
const OUT_DIR = path.resolve('归档-非必要模型数据/建模数据');
const idMap = new Map();
let idCounter = 0;
try {
  const manSrc = fs.readFileSync(path.join(OUT_DIR, 'models_native', 'manifest_native.js'), 'utf8');
  const man = JSON.parse(manSrc.match(/WEAPON_NATIVE_MANIFEST = (.*);/s)[1]);
  for (const a of man.addons) for (const d of a.dirs) for (const f of d.files) {
    if (typeof f.n === 'number' && f.n > idCounter) idCounter = f.n;
    idMap.set(a.id + '|' + f.path, f.n);
  }
  console.error(`已从既有清单继承 ${idMap.size} 个编号（当前最大 ${idCounter}）`);
} catch { /* 首次生成，从 1 开始 */ }

// 已有 GLB 复用映射：插件id|mdl路径小写 → 槽位 key
const weaponMap = JSON.parse(fs.readFileSync(path.join(WORK, 'weapon_map.json'), 'utf8'));
const oldStats = JSON.parse(fs.readFileSync(path.join(WORK, 'glb_stats.json'), 'utf8'));
const reuseByFile = new Map();
for (const [key, info] of Object.entries(weaponMap)) {
  if (!info.mdlGmaPath || !oldStats.stats[key]) continue;
  const k = info.addonId + '|' + info.mdlGmaPath.toLowerCase();
  if (!reuseByFile.has(k)) reuseByFile.set(k, key);
}

// ---------- 构建原生树 + 解包 ----------
const nativeMap = {};
const usedKeys = new Set();
function uniqueKey(base) {
  let k = base, i = 2;
  while (usedKeys.has(k)) k = base + '_' + i++;
  usedKeys.add(k);
  return k;
}

const tree = [];
let totalMdl = 0, reusedN = 0, unpackN = 0, missingN = 0, skipAddonN = 0;

for (const a of ADDONS) {
  const gma = addons.get(a.id);
  const convertible = !NO_CONVERT.has(a.id);
  const mdlFiles = gma.files.filter(f => /\.mdl$/i.test(f.path) && !/_anims\.mdl$/i.test(f.path) && !/\.ani\.mdl$/i.test(f.path));
  // 按目录分组
  const dirs = new Map();
  for (const f of mdlFiles) {
    const dir = f.path.split('/').slice(0, -1).join('/');
    if (!dirs.has(dir)) dirs.set(dir, []);
    dirs.get(dir).push(f);
  }
  const dirEntries = [];
  for (const dir of [...dirs.keys()].sort()) {
    const files = [];
    for (const f of dirs.get(dir).sort((x, y) => x.path.localeCompare(y.path))) {
      totalMdl++;
      const baseLower = f.path.toLowerCase().replace(/\.mdl$/, '');
      const map = gmaFileMap(gma);
      const vvd = map.get(baseLower + '.vvd');
      const vtx = map.get(baseLower + '.dx90.vtx') || map.get(baseLower + '.vtx') || map.get(baseLower + '.dx80.vtx') || map.get(baseLower + '.sw.vtx');
      const stem = f.path.split('/').pop().replace(/\.mdl$/i, '');
      const key = uniqueKey(a.id + '__' + f.path.replace(/^models\//i, '').replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 96));
      const reuseKey = reuseByFile.get(a.id + '|' + f.path.toLowerCase());
      // 稳定虚拟编号：老文件继承，新文件追加
      const idKey = a.id + '|' + f.path;
      let n = idMap.get(idKey);
      if (n == null) { n = ++idCounter; idMap.set(idKey, n); }
      const entry = { path: f.path, key, stem, addon: a.id, n };
// 站务指定：非武器插件整包排除，但例外纳入转换——
// ① 武器流水线已转换过的文件（复用其 GLB）；② Breach Client（3431725973）内 rx_mio/ 以外的武器配件文件；
// ③ cw_kk_doi（3767574980）白名单 LIMITED_FILES 之外的文件按非武器排除；
// ④ Breach Items（3406224698）白名单 ITEM_WEAPON_FILES：「激素手枪」stim_pistol 三件（视角/世界/弹丸）
const ITEM_WEAPON_FILES = new Set([
  '3406224698|models/weapons/stim_pistol/c_stim_pistol.mdl',
  '3406224698|models/weapons/stim_pistol/w_stim_pistol.mdl',
  '3406224698|models/weapons/stim_pistol/stimpistol_dart.mdl',
]);
const skip = (!convertible && !reuseKey && !ITEM_WEAPON_FILES.has(a.id + '|' + f.path) && (a.id !== '3431725973' || /rx_mio\//i.test(f.path)))
  || (a.id === '3767574980' && !LIMITED_FILES.has(a.id + '|' + f.path) && !reuseKey);
      if (skip) {
        entry.state = 'non-weapon';
        skipAddonN++;
      } else if (!vvd || !vtx) {
        entry.state = 'missing-vvd-vtx';
        missingN++;
      } else if (reuseKey) {
        entry.state = 'converted';
        reusedN++;
        // 复用：GLB 与统计直接继承原槽位
        nativeMap[key] = {
          title: stem, kind: '原生文件', cover: '', slot: 'native',
          albumId: a.id, label: stem, addonId: a.id,
          mdlGmaPath: f.path, vtxGmaPath: vtx.path,
          picked: 'native', reusedFrom: reuseKey,
          outDir: path.join(DECOMP_IN, key).replace(/\\/g, '/'),
        };
      } else {
        entry.state = 'pending';
        unpackN++;
        nativeMap[key] = {
          title: stem, kind: '原生文件', cover: '', slot: 'native',
          albumId: a.id, label: stem, addonId: a.id,
          mdlGmaPath: f.path, vtxGmaPath: vtx.path,
          picked: 'native',
          outDir: path.join(DECOMP_IN, key).replace(/\\/g, '/'),
        };
        // 解包（幂等：已存在则跳过）
        const outDir = path.join(DECOMP_IN, key);
        if (!fs.existsSync(path.join(outDir, key + '.mdl'))) {
          fs.mkdirSync(outDir, { recursive: true });
          const phy = map.get(baseLower + '.phy');
          const ani = map.get(baseLower + '.ani');
          for (const [e, ext] of [
            [f, '.mdl'], [vvd, '.vvd'],
            [vtx, vtx.path.toLowerCase().endsWith('.dx90.vtx') ? '.dx90.vtx' : '.vtx'],
            [phy, '.phy'], [ani, '.ani'],
          ]) {
            if (!e) continue;
            fs.writeFileSync(path.join(outDir, key + ext), readGmaFile(gma, e));
          }
        }
      }
      files.push(entry);
    }
    dirEntries.push({ dir, files });
  }
  tree.push({ id: a.id, label: a.label, convertible, mdl: mdlFiles.length, dirs: dirEntries });
}

fs.writeFileSync(path.join(WORK, 'native_map.json'), JSON.stringify(nativeMap, null, 1));
fs.writeFileSync(path.join(WORK, 'native_tree.json'), JSON.stringify({ date: new Date().toISOString().slice(0, 10), total: totalMdl, addons: tree }, null, 1));
console.error(`原生解包完成：共 ${totalMdl} 个 mdl | 复用已有 ${reusedN} | 新解包 ${unpackN} | 缺 vvd/vtx ${missingN} | 非武器插件 ${skipAddonN}`);
console.error(`native_map 条目 ${Object.keys(nativeMap).length} 个`);
