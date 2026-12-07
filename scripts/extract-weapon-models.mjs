// RXSEND MIO 武器 3D 建模数据提取管线
// 流程：读取创意工坊 GMA 清单 → 按 WIKI 缩略图文件名匹配 v_/w_ 模型 → 解析 MDL 头部（studiohdr_t）
//      → 输出标准化 collection.json（对齐 dmtrbrl/discography 数据结构，CD 内容替换为武器内容）
// 仅读取 [RXSEND Content] 系列插件，排除"白藏服补充包"等干扰项。
import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'D:/gm/steam/steamapps/workshop/content/4000';
// 目标插件：RXSEND Content 全系列 + MIO 服专属插件。
// 干扰项排除：白藏服补充包×2 与 bzbreach_*（另一服务器内容）不在目标列表内。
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
  // MIO 服专属插件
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

// 阵营换皮/重复图/命名差异的手工别名（仅在有明确依据时使用）
const ALIAS = {
  goc_aug: 'aug', goc_m4a1: 'm4a1', goc_stonerlmg: 'stonerlmg',
  p90_ntf: 'p90', deagle_ntf: 'deagle', hk416_ntf: 'hk416d', hk416: 'hk416c',
  m18_smoke: 'm18', m18_smoke_grenade: 'm18', m67_frag_grenade: 'm67',
  f1_frag_grenade: 'f1', sterlng: 'sterling', saiga12: 'saiga',
  special_gaus: 'gaus', br_99: 'br99', galil2: 'galil', g36: 'g36c',
  syringe_poison: 'syringe', syringe_posion: 'syringe', syringe_heal: 'syringe',
  syringe_scarlet: 'syringe', syringe_speed: 'syringe', ck_115: 'ck115',
  rsh12: 'rsh', fn57: 'fiveseven', gloc_19: 'g19', pp19: 'vityaz',
  an94: 'abakan', vector: 'kriss',
  weird_500: '500', '38revolver': '38rev', fbi_revolver: '38rev',
  energysword: 'sword', item_doro: 'doro', wep_ebony_ivory: 'dual_pistol',
};
const WIKI_MD = 'src/RXSEND MIO服 WIKI/RXSEND MIO服 全物品文档WIKI（MarkDown草版）.md';
const WEAPON_DIR = 'src/RXSEND MIO服 WIKI/mio/武器';
const OUT_DIR = path.join(WEAPON_DIR, '建模数据');
const UNIT_TO_M = 0.0254; // Source 引擎 1 单位 ≈ 1 英寸

// ---------- GMA 清单解析 ----------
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

// ---------- MDL 头部解析（studiohdr_t）----------
function readMdl(gma, file) {
  // 文件内容在 GMA 中按清单顺序排列，先算偏移
  let pos = gma.listEnd;
  for (const f of gma.files) {
    if (f === file) break;
    pos += f.size;
  }
  const fd = fs.openSync(gma.gmaPath, 'r');
  const len = Math.min(file.size, 16 * 1048576);
  const buf = Buffer.alloc(len);
  fs.readSync(fd, buf, 0, len, pos);
  fs.closeSync(fd);
  return buf;
}
const ascii = (buf, off, n) => buf.toString('utf8', off, off + n).split('\0')[0].trim();
const printable = (s) => /^[\x20-\x7e]{2,}$/.test(s);
// v49（L4D2 系布局）：头部在 flags 后偏移 +24，名称字段为相对/绝对 int 偏移
const F49 = {
  numBones: 156, boneIndex: 160, numBoneControllers: 164, boneControllerIndex: 168,
  numHitboxSets: 172, hitboxSetIndex: 176, numLocalAnims: 180, localAnimIndex: 184,
  numLocalSeq: 188, localSeqIndex: 192,
  numTextures: 204, textureIndex: 208, numCdTextures: 212, cdTextureIndex: 216,
  numSkinRef: 220, numSkinFamilies: 224, skinIndex: 228,
  numBodyParts: 232, bodyPartIndex: 236, numLocalAttachments: 240, localAttachmentIndex: 244,
};
const F44 = {
  numBones: 132, boneIndex: 136, numBoneControllers: 140, boneControllerIndex: 144,
  numHitboxSets: 148, hitboxSetIndex: 152, numLocalAnims: 156, localAnimIndex: 160,
  numLocalSeq: 164, localSeqIndex: 168,
  numTextures: 180, textureIndex: 184, numCdTextures: 188, cdTextureIndex: 192,
  numSkinRef: 196, numSkinFamilies: 200, skinIndex: 204,
  numBodyParts: 208, bodyPartIndex: 212, numLocalAttachments: 216, localAttachmentIndex: 220,
};
function parseMdl(buf) {
  if (buf.length < 300) return null;
  const id = ascii(buf, 0, 4);
  if (id !== 'IDST' && id !== 'IDSQ') return null;
  const version = buf.readInt32LE(4);
  // 双布局探测：标准布局骨骼数在 132，L4D2 系偏移布局在 156（v48/v49 均可能使用偏移布局）
  const b132 = buf.readInt32LE(132);
  const shifted = !(b132 > 0 && b132 < 4096);
  const F = shifted ? F49 : F44;
  const h = {
    id, version, checksum: '0x' + buf.readUInt32LE(8).toString(16),
    name: ascii(buf, 12, 64), dataLength: buf.readInt32LE(76),
    eyeposition: [80, 84, 88].map(o => +buf.readFloatLE(o).toFixed(2)),
    bboxMin: [104, 108, 112].map(o => buf.readFloatLE(o)),
    bboxMax: [116, 120, 124].map(o => buf.readFloatLE(o)),
    flags: buf.readInt32LE(128),
    numBones: buf.readInt32LE(F.numBones),
    numBoneControllers: buf.readInt32LE(F.numBoneControllers),
    numHitboxSets: buf.readInt32LE(F.numHitboxSets),
    numLocalAnims: buf.readInt32LE(F.numLocalAnims),
    numLocalSeq: buf.readInt32LE(F.numLocalSeq),
    numTextures: buf.readInt32LE(F.numTextures),
    textureIndex: buf.readInt32LE(F.textureIndex),
    numCdTextures: buf.readInt32LE(F.numCdTextures),
    cdTextureIndex: buf.readInt32LE(F.cdTextureIndex),
    numSkinFamilies: buf.readInt32LE(F.numSkinFamilies),
    numBodyParts: buf.readInt32LE(F.numBodyParts),
    bodyPartIndex: buf.readInt32LE(F.bodyPartIndex),
    numLocalAttachments: buf.readInt32LE(F.numLocalAttachments),
    layout: shifted ? 'offset-names' : 'inline-names',
  };
  const guard = (n) => (Number.isFinite(n) && n >= 0 && n < 4096 ? n : null);
  h.numBones = guard(h.numBones);
  h.numLocalAnims = guard(h.numLocalAnims);
  h.numLocalSeq = guard(h.numLocalSeq);
  // 材质名：先试偏移式（名称相对结构起点），再试内嵌式（64 字节内联）
  h.textures = [];
  if (h.numTextures > 0 && h.numTextures < 4096 && h.textureIndex > 0 && h.textureIndex < buf.length) {
    const styles = shifted
      ? [{ off: true, strides: [24, 32, 40, 48, 56, 64, 72, 80, 88] }, { off: false, strides: [64, 72, 80, 88, 96, 104] }]
      : [{ off: false, strides: [64, 72, 80, 88, 96, 104] }, { off: true, strides: [24, 32, 40, 48, 56, 64, 72, 80, 88] }];
    for (const st of styles) {
      for (const stride of st.strides) {
        const names = [];
        let ok = true;
        for (let i = 0; i < Math.min(h.numTextures, 96); i++) {
          const base = h.textureIndex + i * stride;
          let s = '';
          if (st.off) {
            if (base + 4 > buf.length) { ok = false; break; }
            s = ascii(buf, base + buf.readInt32LE(base), 64);
          } else {
            s = ascii(buf, base, 64);
          }
          if (!printable(s)) { ok = false; break; }
          names.push(s);
        }
        if (ok && names.length) { h.textures = names.slice(0, h.numTextures); h.textureStride = stride; break; }
      }
      if (h.textures.length) break;
    }
  }
  // 材质搜索目录
  h.cdTextures = [];
  if (h.numCdTextures > 0 && h.numCdTextures < 64 && h.cdTextureIndex > 0 && h.cdTextureIndex < buf.length) {
    for (let i = 0; i < h.numCdTextures; i++) {
      let s = '';
      if (shifted) {
        const p = buf.readInt32LE(h.cdTextureIndex + i * 4); // 名称偏移（绝对）
        if (p > 0 && p < buf.length) s = ascii(buf, p, 128);
      } else {
        s = ascii(buf, h.cdTextureIndex + i * 64, 64);
      }
      if (s) h.cdTextures.push(s);
    }
    h.cdTextures = h.cdTextures.filter(printable);
  }
  // 网格统计：bodyparts → models → nummesh 求和（两种结构尺寸各试一次）
  // 偏移布局中 modelindex 相对 bodypart 结构、meshindex 相对 model 结构
  h.totalMeshes = null;
  for (const shiftedMode of shifted ? [true, false] : [false, true]) {
    const bpStride = shiftedMode ? 16 : 76;
    const mStride = shiftedMode ? 44 : 104;
    const numModelsOff = shiftedMode ? 8 : 68;
    const numMeshOff = shiftedMode ? 36 : 96;
    try {
      let sum = 0, ok = true;
      for (let bp = 0; bp < Math.min(h.numBodyParts, 8); bp++) {
        const bpBase = h.bodyPartIndex + bp * bpStride;
        const numModels = buf.readInt32LE(bpBase + numModelsOff);
        let modelIndex = buf.readInt32LE(bpBase + numModelsOff + 4);
        if (shiftedMode) modelIndex = bpBase + modelIndex; // 相对 bodypart 结构
        if (!(numModels > 0 && numModels < 64 && modelIndex > 0 && modelIndex < buf.length)) { ok = false; break; }
        for (let m = 0; m < numModels; m++) {
          const mb = modelIndex + m * mStride;
          const v = buf.readInt32LE(mb + numMeshOff);
          if (!(v >= 0 && v < 512)) { ok = false; break; }
          sum += v;
        }
        if (!ok) break;
      }
      if (ok && sum > 0 && sum <= 8192) { h.totalMeshes = sum; break; }
    } catch { /* 尝试下一种结构 */ }
  }
  return h;
}

// ---------- WIKI 武器名映射（缩略图 → 中文名）----------
function parseWikiNames() {
  const md = fs.readFileSync(WIKI_MD, 'utf8');
  const map = {};
  const re = /!\[([^\]|]+)(?:\|\d+)?\]\(mio\/武器\/([^)]+\.webp)\)/g;
  for (const m of md.matchAll(re)) {
    const title = m[1].replace(/\\+$/, '').trim(); // 去掉转义竖线残留的反斜杠
    const file = m[2].trim();
    if (!map[file]) map[file] = title; // 首个引用名作为展示名
  }
  return map;
}

// ---------- 武器分类推断 ----------
function classify(name) {
  const n = name;
  if (/冲锋枪|SMG/i.test(n)) return '冲锋枪';
  if (/狙击|SR|DMR|步枪.*狙击|marksman/i.test(n)) return '狙击/精确射手步枪';
  if (/霰弹|喷子/i.test(n)) return '霰弹枪';
  if (/手枪|左轮/i.test(n)) return '手枪';
  if (/机枪|LMG|MG$/i.test(n)) return '机枪';
  if (/榴弹发射器|MGL|M79|M32/.test(n)) return '榴弹发射器';
  if (/火箭筒|RPG|AT4|筒子/i.test(n)) return '火箭筒';
  if (/刀|剑|匕首|棒|斧|近战/i.test(n)) return '近战武器';
  if (/手雷|手榴弹|碎片|爆炸物|C4|炸弹/i.test(n)) return '投掷物/爆炸物';
  if (/烟雾|闪光|震撼/i.test(n)) return '战术投掷物';
  if (/注射器|针剂/i.test(n)) return '医疗/药剂';
  if (/盾|装备|工具|假人|多萝|道具|模型/i.test(n)) return '特殊装备';
  if (/步枪|CAR|AK|AR|AUG|FAMAS|L85|G36|M4|M16|SCAR|HK|ACR|FAL|GALIL|SG55|XM8|QBZ|法玛斯/i.test(n)) return '突击步枪';
  return '其他';
}

// ---------- 缩略图 → 模型匹配 ----------
function normalize(s) { return s.toLowerCase().replace(/[^a-z0-9_]/g, ''); }
// 词边界匹配：stem 后不能紧跟字母（避免 ak74 误配 ak74z）
function tokenMatch(pathLower, stem) {
  const re = new RegExp('(^|[\\/_\\.\\-])' + stem + '($|[\\/_\\.\\-0-9])');
  return re.test(pathLower);
}
// 变体名降级：m18_smoke→m18、cz75a→cz75、galil2→galil、hk416a5→hk416 等
function stemVariants(stem) {
  const base = normalize(stem);
  const list = [base];
  let s = base.replace(/_(\d+)$/, '');      // m39_2 → m39
  if (!list.includes(s)) list.push(s);
  const tailLetter = s.match(/([a-z]+)$/);  // cz75a → cz75、hk416a5(经数字剥离)→hk416
  if (tailLetter && tailLetter[1].length <= 3 && s.replace(tailLetter[1], '').length >= 4) {
    const cand = s.slice(0, s.length - tailLetter[1].length);
    if (!list.includes(cand)) list.push(cand);
  }
  const tailDigit = s.match(/(\d)$/);       // galil2 → galil（仅前一位是字母时）
  if (tailDigit && /[a-z]$/.test(s.slice(0, -1))) {
    const cand = s.slice(0, -1);
    if (!list.includes(cand)) list.push(cand);
  }
  // 全字母词干逐位截断：scarl → scar（剩余长度须 ≥4）
  if (/^[a-z]+$/.test(s)) {
    for (const k of [1, 2, 3]) {
      if (s.length - k < 4) break;
      const cand = s.slice(0, -k);
      if (!list.includes(cand)) list.push(cand);
    }
  }
  const parts = s.split('_');
  while (parts.length > 1) {
    parts.pop();
    const cand = parts.join('_');
    if (!list.includes(cand)) list.push(cand);
  }
  return list;
}
function matchWeapon(stem, mdlIndex) {
  // 几何体体积：.vvd（顶点数据）大小最贴近模型规模；缺失时退回 .mdl 本体大小
  const geomSize = (e) => {
    const base = e.pathLower.replace(/\.mdl$/, '');
    const vvd = e.gma.files.find(f => f.path.toLowerCase() === base + '.vvd');
    return vvd ? Number(vvd.size) : e.file.size;
  };
  const tryList = stemVariants(stem).concat(ALIAS[stem] ? [normalize(ALIAS[stem])] : []);
  for (const cand of tryList) {
    const cands = mdlIndex.filter(e => tokenMatch(e.pathLower, cand));
    if (!cands.length) continue;
    // v_/viewmodel/c_ 为视角模型，w_/worldmodel 为世界模型
    const v = cands.filter(e => /\/v_[^\/]*\.mdl$/.test(e.pathLower) || /\/viewmodel\.mdl$/.test(e.pathLower) || /\/c_[^\/]*\.mdl$/.test(e.pathLower) || /\/v_[^\/]*_anims\.mdl$/.test(e.pathLower));
    // 纯动画模型（*_anims.mdl）没有完整几何体，不作为世界模型候选
    const w = cands.filter(e => (/\/w_[^\/]*\.mdl$/.test(e.pathLower) || /\/worldmodel\.mdl$/.test(e.pathLower)) && !/_anims\.mdl$/.test(e.pathLower));
    const dirMatch = (list) => list.filter(e => e.pathLower.includes('/' + cand + '/'));
    const pick = (list) => {
      let r = dirMatch(list);
      if (!r.length) r = list.filter(e => e.pathLower.includes(cand));
      return r;
    };
    let vPick = pick(v);
    if (!vPick.length) vPick = v;
    let wPick = pick(w);
    if (!wPick.length) wPick = w;
    // 站务指定：世界模型取几何体最大的候选（完整枪械），避免误选弹匣/枪机等换弹动画部件
    wPick = wPick.slice().sort((a, b) => geomSize(b) - geomSize(a));
    // 站务指定：全部候选文件都作为可选槽位输出（用户逐个浏览），默认视角/世界槽仅是别名
    const seen = new Set();
    const variants = [];
    for (const e of [...vPick, ...wPick]) {
      // 纯动画模型（*_anims.mdl）无可见几何体，不作为可选槽位
      if (/_anims\.mdl$/i.test(e.pathLower)) continue;
      if (seen.has(e.file.path)) continue;
      seen.add(e.file.path);
      variants.push({ file: e.file, gma: e.gma, label: path.basename(e.file.path, '.mdl') });
    }
    if (vPick.length || wPick.length) {
      return { view: vPick[0] || null, world: wPick[0] || null, variants, stemUsed: cand, aliased: !!ALIAS[stem] && cand === normalize(ALIAS[stem]), candidates: cands.length };
    }
  }
  return { view: null, world: null, stemUsed: null, candidates: 0 };
}

// ---------- 主流程 ----------
const weaponFiles = fs.readdirSync(WEAPON_DIR).filter(f => f.endsWith('.webp'));
const wikiNames = parseWikiNames();
console.error(`缩略图 ${weaponFiles.length} 个，WIKI 名称命中 ${Object.keys(wikiNames).length}`);

const addons = [];
for (const a of ADDONS) {
  const dir = path.join(ROOT, a.id);
  const gmaFile = fs.readdirSync(dir).find(f => f.toLowerCase().endsWith('.gma'));
  const gma = parseGma(path.join(dir, gmaFile));
  gma.gmaPath = path.join(dir, gmaFile);
  gma.id = a.id; gma.label = a.label;
  const sum = gma.files.reduce((x, f) => x + f.size, 0);
  console.error(`[${a.id}] ${gma.name} | ${gma.files.length} 文件 | 清单校验:${Math.abs(sum - (gma.totalSize - gma.listEnd)) < gma.files.length * 4 ? '通过' : '失败'}`);
  addons.push(gma);
}

// 模型索引（全部 .mdl，标记所属插件）
const mdlIndex = [];
for (const gma of addons) {
  for (const f of gma.files) {
    if (f.path.endsWith('.mdl') && !/attachments|atts\//i.test(f.path) || f.path.endsWith('.mdl') && /\/v_[^\/]+\.mdl$/.test(f.path)) {
      const lower = f.path.toLowerCase();
      mdlIndex.push({ file: f, gma, pathLower: lower, dir: lower.slice(0, lower.lastIndexOf('/')) });
    }
  }
}
console.error(`模型索引 ${mdlIndex.length} 个 .mdl`);

const albums = [];
const unmatched = [];
for (const wf of weaponFiles) {
  const stem = wf.replace(/\.webp$/i, '').replace(/\s*\(\d+\)\s*$/, '').trim(); // 去掉重复图 " (2)" 后缀
  const title = wikiNames[wf] || stem;
  const m = matchWeapon(stem, mdlIndex);
  if (!m.view && !m.world) { unmatched.push({ file: wf, title }); continue; }
  const album = {
    id: stem,
    artist: 'RXSEND Content',
    title,
    year: 2026,
    kind: classify(title),
    cover: '../' + encodeURI(wf),
    match: { stem: stem, resolved: m.stemUsed, aliased: !!m.aliased },
    source: {},
    model: {},
    // 站务指定：除默认视角/世界槽外的全部候选文件（逐个浏览的选项）
    variants: (m.variants || [])
      .filter(e => e.file !== (m.view && m.view.file) && e.file !== (m.world && m.world.file))
      .map(e => ({ file: e.file.path, addonId: e.gma.id, label: e.label })),
    tracks: [],
  };
  for (const [slot, entry] of [['viewmodel', m.view], ['worldmodel', m.world]]) {
    if (!entry) continue;
    const buf = readMdl(entry.gma, entry.file);
    const h = parseMdl(buf);
    if (!h) continue;
    const dims = h.bboxMax.map((v, i) => +(v - h.bboxMin[i]).toFixed(1));
    album.model[slot] = {
      file: entry.file.path,
      addon: entry.gma.name,
      addonId: entry.gma.id,
      engineFormat: 'Source MDL v' + h.version,
      checksum: h.checksum,
      sizeKB: +(entry.file.size / 1024).toFixed(1),
      bounds: {
        min: h.bboxMin.map(v => +v.toFixed(1)),
        max: h.bboxMax.map(v => +v.toFixed(1)),
        size: dims,
        sizeMeters: dims.map(v => +(v * UNIT_TO_M).toFixed(2)),
      },
      counts: {
        bones: h.numBones, boneControllers: h.numBoneControllers,
        hitboxSets: h.numHitboxSets, bodyParts: h.numBodyParts,
        animations: h.numLocalAnims, sequences: h.numLocalSeq,
        textures: h.numTextures, skinFamilies: h.numSkinFamilies, attachments: h.numLocalAttachments,
      },
      layout: h.layout,
      textures: h.textures,
      textureDirs: h.cdTextures,
      eyeposition: h.eyeposition,
    };
    album.source = { addon: entry.gma.name, addonId: entry.gma.id, workshopCollection: 'RXSEND Content', gmaVersion: h.version };
    // 配件（tracks 对应原站音轨）：同目录其余模型 + 附件目录
    if (slot === 'viewmodel') {
      const dirMdl = mdlIndex.filter(e => e.dir === entry.dir && e !== entry);
      const attDir = mdlIndex.filter(e => e.dir.includes('/' + normalize(stem)) && e.dir !== entry.dir && /vm_|attachment|atts\//.test(e.pathLower));
      for (const e of [...dirMdl, ...attDir].slice(0, 40)) {
        album.tracks.push({ title: path.basename(e.file.path, '.mdl'), path: e.file.path });
      }
    }
  }
  albums.push(album);
}

// ---------- 输出 ----------
fs.mkdirSync(OUT_DIR, { recursive: true });
const collection = {
  name: 'RXSEND MIO 武器建模图鉴',
  theme: {
    description: '以 dmtrbrl/discography 站点数据结构为模板：专辑→武器，音轨→模型部件/配件，封面→WIKI 武器缩略图。model 字段为从创意工坊 GMA 中提取的 Source MDL 建模参数。',
    unit: 'Source 引擎单位（1 单位 ≈ 0.0254 米）',
    dataDate: '2026-12-07',
    workshopApp: 4000,
    excluded: ['白藏服补充包', '白藏服补充包2', 'bzbreach_*（其他服内容）'],
  },
  albums,
  unmatched,
};
const outJson = path.join(OUT_DIR, 'collection.json');
fs.writeFileSync(outJson, JSON.stringify(collection, null, 2), 'utf8');
console.error(`匹配 ${albums.length} / ${weaponFiles.length}，未匹配 ${unmatched.length}`);
console.error('未匹配清单: ' + unmatched.map(u => u.file).join(', '));
console.log('输出: ' + outJson);
