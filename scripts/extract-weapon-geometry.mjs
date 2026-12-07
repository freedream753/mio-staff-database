// 从创意工坊 GMA 中提取每款武器的真实三角网格（MDL + VVD + VTX，GMod v49 布局）
// 输出：建模数据/models/<id>.js（视角模型）、<id>_world.js（世界模型）、manifest.js（清单）
// JSONP 形式（window.WEAPON_GEO 赋值），3d.html 可直接通过 file:// 打开加载。
//
// 已验证的二进制布局（以 v_ak74 为基准逆向）：
// - MDL：bodypart 偏移式 16B（sznameindex/nummodels/base/modelindex 相对）；model 内联名 104B
//   （nummeshes@72、meshindex@76 相对 model、numvertices@80）；mesh 步长 116（material@0、
//   numvertices@8、vertexoffset@12）
// - VVD：魔数 IDSV，头部 64B，numVertices@16，vertexDataOffset@52，顶点 48B（position@16、normal@28）
// - VTX：层级全部相对父结构 bodypart{numModels,modelOffset}→model{numLODs,lodOffset}→
//   LOD{numMeshes,meshOffset,switchPoint}→mesh{numStripGroups,stripGroupHeaderOffset,flags}→
//   group{numVerts,vertOffset,numIndices,indexOffset,numStrips,stripOffset,flags}；
//   顶点记录 9B（origMeshVertId u16 @+4）；索引 u16 为三角条带（flags 含 2），退化三角形跳过
import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'D:/gm/steam/steamapps/workshop/content/4000';
const OUT_DIR = path.resolve('src/RXSEND MIO服 WIKI/mio/武器/建模数据');
const MODELS_DIR = path.join(OUT_DIR, 'models');
const collection = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'collection.json'), 'utf8'));

// 与 extract-weapon-models.mjs 保持一致的插件清单（RXSEND Content 系列 + MIO 服专属，排除白藏服干扰项）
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

// ---------- GMA 读取 ----------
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

// ---------- MDL 结构解析 ----------
const ascii = (buf, off, n) => buf.toString('utf8', off, off + n).split('\0')[0].trim();
const printable = (s) => /^[\x20-\x7e]{2,}$/.test(s);

function parseTextures(buf, shifted) {
  const num = buf.readInt32LE(shifted ? 204 : 180);
  const idx = buf.readInt32LE(shifted ? 208 : 184);
  if (!(num > 0 && num < 4096 && idx > 0 && idx < buf.length)) return [];
  const styles = shifted
    ? [{ off: true, strides: [24, 32, 40, 48, 56, 64, 72, 80, 88] }, { off: false, strides: [64, 72, 80, 88, 96, 104] }]
    : [{ off: false, strides: [64, 72, 80, 88, 96, 104] }, { off: true, strides: [24, 32, 40, 48, 56, 64, 72, 80, 88] }];
  for (const st of styles) {
    for (const stride of st.strides) {
      const out = [];
      let ok = true;
      for (let i = 0; i < Math.min(num, 128); i++) {
        const base = idx + i * stride;
        let s = '';
        if (st.off) {
          if (base + 4 > buf.length) { ok = false; break; }
          s = ascii(buf, base + buf.readInt32LE(base), 64);
        } else {
          s = ascii(buf, base, 64);
        }
        if (!printable(s)) { ok = false; break; }
        out.push(s);
      }
      if (ok && out.length) return out.slice(0, num);
    }
  }
  return [];
}

// 组合探测：bodypart 布局（偏移式/内联式）× modelindex 语义（相对 bodypart/绝对）
function parseMdlGeom(buf) {
  const id = buf.toString('ascii', 0, 4);
  if (id !== 'IDST' && id !== 'IDSQ') throw new Error('非 MDL 头部: ' + id);
  const b132 = buf.readInt32LE(132);
  const detectShifted = !(b132 > 0 && b132 < 4096);
  const errors = [];
  for (const shifted of [detectShifted, !detectShifted]) {
    for (const relIndex of [true, false]) {
      try {
        return tryParseMdlGeom(buf, shifted, relIndex);
      } catch (e) {
        errors.push((shifted ? '偏移式' : '内联式') + (relIndex ? '/相对' : '/绝对') + ': ' + e.message);
      }
    }
  }
  throw new Error('MDL 结构解析失败 [' + errors.join(' | ') + ']');
}

function tryParseMdlGeom(buf, shifted, relIndex) {
  const checksum = buf.readUInt32LE(8);
  const numTextures = buf.readInt32LE(shifted ? 204 : 180);
  const textures = parseTextures(buf, shifted);
  const numBodyParts = buf.readInt32LE(shifted ? 232 : 208);
  const bodyPartIndex = buf.readInt32LE(shifted ? 236 : 212);
  if (!(numBodyParts > 0 && numBodyParts < 256 && bodyPartIndex > 0 && bodyPartIndex < buf.length)) {
    throw new Error('bodyparts 无效');
  }
  // bodypart：偏移布局 16B（sznameindex/nummodels/base/modelindex），标准布局 76B（64B 内联名）
  const bpStride = shifted ? 16 : 76;
  const numModelsOff = shifted ? 4 : 64;
  const modelIndexOff = shifted ? 12 : 72;
  const flatMeshes = []; // { material, numVertices, vertexOffset, vertexBase, modelNum, bp, modelIdx, meshIdx, gi }
  let totalVerts = 0;
  for (let i = 0; i < numBodyParts; i++) {
    const bpBase = bodyPartIndex + i * bpStride;
    const numModels = buf.readInt32LE(bpBase + numModelsOff);
    const rawIndex = buf.readInt32LE(bpBase + modelIndexOff);
    const modelBase = relIndex ? rawIndex + bpBase : rawIndex; // SDK: pModel = (byte*)pBodyPart + modelindex
    if (!(numModels >= 0 && numModels < 64 && modelBase > 0 && modelBase + 104 < buf.length)) {
      throw new Error('models 无效');
    }
    // model 结构步长探测：104（v49 常规）或 148（旧式编译器，首 model 可为空占位）
    // 字段一致：64B 内联名 + nummeshes@72 + meshindex@76(相对) + numvertices@80
    // 探测包含各 model 的 mesh 步长校验（Σmesh 顶点数 == model.numvertices），全部通过才算候选成立
    let chosen = null;
    outerModels:
    for (const mStride of [104, 148, 96, 112, 120, 128, 144, 152, 100, 108]) {
      let ok = true;
      const list = [];
      for (let m = 0; m < numModels; m++) {
        const mb = modelBase + m * mStride;
        if (mb + 104 > buf.length) { ok = false; break; }
        const numMeshes = buf.readInt32LE(mb + 72);
        const numVertices = buf.readInt32LE(mb + 80);
        if (!(numMeshes >= 0 && numMeshes < 512 && numVertices >= 0 && numVertices < (1 << 22))) { ok = false; break; }
        if (numMeshes === 0) { list.push({ numMeshes, numVertices, meshBase: 0, meshes: [] }); continue; }
        const meshBase = buf.readInt32LE(mb + 76) + mb; // meshindex 相对 model 结构
        if (!(meshBase > 0 && meshBase + numMeshes * 116 <= buf.length)) { ok = false; break; }
        // mesh 步长探测：material@0、numvertices@8、vertexoffset@12，且各 mesh 顶点数之和 == model.numvertices
        let meshes = null;
        for (const stride of [116, 100, 104, 88, 96, 72, 80, 76, 64, 56, 48, 44, 40, 36, 108, 112, 120, 128]) {
          let mok = true;
          const mlist = [];
          let sum = 0, prevVo = -1;
          for (let k = 0; k < numMeshes; k++) {
            const base = meshBase + k * stride;
            if (base + stride > buf.length) { mok = false; break; }
            const matIdx = buf.readInt32LE(base);
            const nv = buf.readInt32LE(base + 8);
            const vo = buf.readInt32LE(base + 12);
            if (!(matIdx >= 0 && matIdx < Math.max(numTextures, 1) + 64)) { mok = false; break; }
            if (!(nv >= 0 && nv < 65536 && vo >= 0 && vo < (1 << 24) && vo > prevVo)) { mok = false; break; }
            prevVo = vo;
            sum += nv;
            mlist.push({ material: matIdx, numVertices: nv, vertexOffset: vo });
          }
          if (mok && sum === numVertices) { meshes = mlist; break; }
        }
        if (!meshes) { ok = false; break; }
        list.push({ numMeshes, numVertices, meshBase, meshes });
      }
      if (ok) { chosen = list; break outerModels; }
    }
    if (!chosen) throw new Error('model 步长探测失败');
    for (let m = 0; m < numModels; m++) {
      const { numVertices, meshes } = chosen[m];
      if (!meshes.length) continue; // 空占位 model（旧式编译器 LOD 占位）
      for (let k = 0; k < meshes.length; k++) {
        flatMeshes.push({
          ...meshes[k],
          vertexBase: totalVerts, modelNum: numVertices,
          bp: i, modelIdx: m, meshIdx: k, gi: flatMeshes.length,
        });
      }
      totalVerts += numVertices;
    }
  }
  if (!flatMeshes.length) throw new Error('无网格');
  return { checksum, textures, numTextures, meshes: flatMeshes, totalVerts };
}

// ---------- VVD（顶点数据）解析（v49：IDSV，头部 64B，步长 48，pos@16，normal@28）----------
function parseVvd(buf, expectChecksum) {
  if (buf.length < 64 || buf.toString('ascii', 0, 4) !== 'IDSV') throw new Error('非 VVD 头部');
  const version = buf.readInt32LE(4);
  const checksum = buf.readUInt32LE(8);
  if (checksum !== expectChecksum) throw new Error('VVD 校验不匹配');
  const fieldCount = buf.readInt32LE(16);
  const vertexDataOffset = buf.readInt32LE(52);
  const tangentDataOffset = buf.readInt32LE(60);
  if (!(fieldCount > 0 && fieldCount < (1 << 22))) throw new Error('VVD numVertices 无效');
  if (!(vertexDataOffset > 0 && vertexDataOffset < buf.length)) throw new Error('VVD vertexDataOffset 无效');
  // 强校验：切线数据紧随顶点数据（48B/顶点）；顶点数以切线区起点反推（部分文件 @16 计数偏少）
  const derived = (tangentDataOffset - vertexDataOffset) / 48;
  if (!Number.isInteger(derived) || derived <= 0 || derived >= (1 << 22)) {
    throw new Error(`VVD 布局不匹配（tangent=${tangentDataOffset} 期望=${vertexDataOffset + fieldCount * 48}）`);
  }
  const numVertices = derived;
  const positions = new Float32Array(numVertices * 3);
  for (let i = 0; i < numVertices; i++) {
    const b = vertexDataOffset + i * 48 + 16;
    positions[i * 3] = buf.readFloatLE(b);
    positions[i * 3 + 1] = buf.readFloatLE(b + 4);
    positions[i * 3 + 2] = buf.readFloatLE(b + 8);
  }
  for (let i = 0; i < positions.length; i++) {
    if (!Number.isFinite(positions[i]) || Math.abs(positions[i]) > 100000) {
      throw new Error('VVD 顶点数据异常');
    }
  }
  return { numVertices, positions };
}

// ---------- VTX（索引数据）解析（层级相对偏移 + 三角条带）----------
function parseVtx(buf, expectChecksum, numVerticesTotal) {
  // VTX 版本：常规 7，L4D2 系旧编译器为 24（头部后续字段布局一致）
  if (buf.length < 40) throw new Error('VTX 过小');
  const vtxVersion = buf.readInt32LE(0);
  if (!(vtxVersion === 7 || vtxVersion === 24)) throw new Error('非 VTX 头部 (version=' + vtxVersion + ')');
  // 校验非致命：部分文件校验字段位置不同，交由后续结构校验把关
  const checksum16 = buf.readInt32LE(16);
  const checksum4 = buf.readInt32LE(4);
  const checksumOk = checksum16 === expectChecksum || checksum4 === expectChecksum;
  const numBodyParts = buf.readInt32LE(28);
  const bodyPartOffset = buf.readInt32LE(32);
  if (!(numBodyParts > 0 && numBodyParts < 256 && bodyPartOffset > 0 && bodyPartOffset < buf.length)) {
    throw new Error('VTX bodyparts 无效');
  }
  const i32 = (o) => buf.readInt32LE(o);
  const u16 = (o) => buf.readUInt16LE(o);
  const groups = []; // { vertBase, numVerts, indices: [group 局部顶点 id...], strip: bool }
  const seen = new Set();

  const collectGroup = (gPos, tag, meta) => {
    if (gPos < 0 || gPos + 28 > buf.length || seen.has(gPos)) return false;
    const numVerts = i32(gPos);
    const vertOffset = i32(gPos + 4);
    const numIndices = i32(gPos + 8);
    const indexOffset = i32(gPos + 12);
    const numStrips = i32(gPos + 16);
    const stripOffset = i32(gPos + 20);
    const flags = i32(gPos + 24);
    if (!(numVerts > 0 && numVerts <= numVerticesTotal && numIndices >= 3 && numIndices < (1 << 21))) return false;
    if (!(vertOffset > 0 && indexOffset > 0)) return false;
    const vertBase = gPos + vertOffset;
    const indexBase = gPos + indexOffset;
    if (!(vertBase + 4 + numVerts * 9 <= buf.length && indexBase + numIndices * 2 <= buf.length)) return false;
    if (vertBase + numVerts * 9 > indexBase) return false; // 顶点区应在索引区之前
    // 与已收集组重叠检测（顶点区/索引区互不交叠）
    const vertEnd = vertBase + numVerts * 9;
    const indexEnd = indexBase + numIndices * 2;
    for (const g2 of groups) {
      const v2s = g2.vertBase, v2e = v2s + g2.numVerts * 9;
      const i2off = i32(g2.gPos + 12), i2s = g2.gPos + i2off, i2e = i2s + i32(g2.gPos + 8) * 2;
      const vOverlap = vertBase < v2e && v2s < vertEnd;
      const iOverlap = indexBase < i2e && i2s < indexEnd;
      if (vOverlap || iOverlap) return false;
    }
    // 校验顶点记录 orig 与索引范围
    for (let k = 0; k < Math.min(numVerts, 32); k++) {
      if (u16(vertBase + 4 + k * 9) >= numVerticesTotal) return false;
    }
    for (let k = 0; k < Math.min(numIndices, 32); k++) {
      if (u16(indexBase + k * 2) >= numVerts) return false;
    }
    // 展开索引（按条带 / 三角列表）
    const expand = (list) => {
      const tris = [];
      for (let t = 2; t < list.length; t++) {
        const a = list[t - 2], b = list[t - 1], c = list[t];
        if (a === b || b === c || a === c) continue;
        tris.push(a, b, c);
      }
      return tris;
    };
    let indices = [];
    if (flags & 0x1 && numStrips > 0 && stripOffset > 0) {
      // 多条带：条带头步长探测（numIndices/indexOffset 相对组）
      let stride = null;
      for (const st of [36, 40, 44, 48, 56, 64, 32, 28]) {
        let ok = true, sum = 0;
        for (let s = 0; s < numStrips; s++) {
          const sBase = gPos + stripOffset + s * st;
          if (sBase + st > buf.length) { ok = false; break; }
          const si = i32(sBase), sio = i32(sBase + 4);
          if (!(si >= 0 && sio >= 0 && sio + si <= numIndices)) { ok = false; break; }
          sum += si;
        }
        if (ok && sum === numIndices) { stride = st; break; }
      }
      if (stride !== null) {
        for (let s = 0; s < numStrips; s++) {
          const sBase = gPos + stripOffset + s * stride;
          const si = i32(sBase), sio = i32(sBase + 4);
          const list = [];
          for (let k = 0; k < si; k++) list.push(u16(indexBase + (sio + k) * 2));
          indices.push(...expand(list));
        }
      } else {
        const list = [];
        for (let k = 0; k < numIndices; k++) list.push(u16(indexBase + k * 2));
        indices = expand(list);
      }
    } else {
      const list = [];
      for (let k = 0; k < numIndices; k++) list.push(u16(indexBase + k * 2));
      indices = (flags & 0x2) ? expand(list) : (() => {
        // 三角列表：直接按三元组取用
        const tris = [];
        for (let t = 0; t + 2 < list.length; t += 3) {
          const a = list[t], b = list[t + 1], c = list[t + 2];
          if (a === b || b === c || a === c) continue;
          tris.push(a, b, c);
        }
        return tris;
      })();
    }
    if (indices.length < 3) return false;
    seen.add(gPos);
    groups.push({ vertBase, numVerts, indices, gPos, tag: tag || 'scan', ...meta });
    return true;
  };

  // 层级遍历：bodypart→model→LOD0→mesh→group
  const bpStride = 8;
  for (let bp = 0; bp < numBodyParts; bp++) {
    const bpBase = bodyPartOffset + bp * bpStride;
    const numModels = i32(bpBase);
    const modelOffset = i32(bpBase + 4);
    if (!(numModels > 0 && numModels < 64 && modelOffset > 0)) continue;
    for (let mo = 0; mo < numModels; mo++) {
      const mBase = bpBase + modelOffset + mo * 8;
      const numLODs = i32(mBase);
      const lodOffset = i32(mBase + 4);
      if (!(numLODs >= 1 && numLODs <= 8 && lodOffset > 0 && mBase + lodOffset < buf.length)) continue;
      const lodBase = mBase + lodOffset; // LOD0 在前
      const numMeshes = i32(lodBase);
      const meshOffset = i32(lodBase + 4);
      if (!(numMeshes > 0 && numMeshes < 512 && meshOffset > 0)) continue;
      for (let me = 0; me < numMeshes; me++) {
        const meBase = lodBase + meshOffset + me * 12; // mesh 头：{numStripGroups, stripGroupHeaderOffset, flags}
        const numStripGroups = i32(meBase);
        const sgo = i32(meBase + 4);
        if (!(numStripGroups >= 0 && numStripGroups <= 64 && sgo > 0)) continue;
        for (let g = 0; g < numStripGroups; g++) {
          collectGroup(meBase + sgo + g * 28, 'lod0', { vbp: bp, vmodel: mo, vmesh: me });
        }
      }
    }
  }

  // 补充扫描：层级遗漏的组（如部分 mesh 头解析失败）通过签名搜索补齐
  for (let o = 32; o + 28 <= buf.length; o += 4) {
    if (seen.has(o)) continue;
    const numVerts = i32(o);
    if (!(numVerts > 0 && numVerts <= numVerticesTotal)) continue;
    // 粗筛后再精细校验
    collectGroup(o);
  }
  // 去重：同一顶点区只保留一个组（避免误报重复）
  groups.sort((a, b) => a.vertBase - b.vertBase || a.numVerts - b.numVerts);
  const uniq = [];
  for (const g of groups) {
    if (uniq.length && g.vertBase === uniq[uniq.length - 1].vertBase && g.numVerts === uniq[uniq.length - 1].numVerts) continue;
    uniq.push(g);
  }
  if (!uniq.length) throw new Error('VTX 未找到有效网格组');
  return { groups: uniq, lod0: uniq.filter(g => g.tag === 'lod0') };
}

// ---------- 几何文件解析（mdl → 所在目录找 .vvd/.vtx，缺失时降级匹配）----------
function findWithBase(gma, baseLower) {
  const map = gmaFileMap(gma);
  const vvd = map.get(baseLower + '.vvd');
  const vtx = map.get(baseLower + '.dx90.vtx') || map.get(baseLower + '.vtx') || map.get(baseLower + '.dx80.vtx') || map.get(baseLower + '.sw.vtx');
  return (vvd && vtx) ? { vvd, vtx } : null;
}
function resolveGeom(gma, mdlPath, stem) {
  const map = gmaFileMap(gma);
  const mdlLower = mdlPath.toLowerCase();
  const mdlEntry = map.get(mdlLower);
  if (!mdlEntry) return null;
  const dir = mdlLower.slice(0, mdlLower.lastIndexOf('/'));
  const exact = findWithBase(gma, mdlLower.replace(/\.mdl$/, ''));
  if (exact) return { mdl: mdlEntry, ...exact, picked: 'exact' };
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
    if (found) return { mdl: cand, ...found, picked: 'dir-fallback' };
  }
  // 全插件内按词干匹配
  const re = new RegExp('(^|[\\/_])' + stemNorm + '([\\/_\\.])');
  const globalMdl = gma.files.filter(f => {
    const p = f.path.toLowerCase();
    return /\.mdl$/.test(p) && !/_anims\.mdl$/.test(p) && re.test(p);
  });
  for (const cand of globalMdl) {
    const found = findWithBase(gma, cand.path.toLowerCase().replace(/\.mdl$/, ''));
    if (found) return { mdl: cand, ...found, picked: 'global-fallback' };
  }
  return null;
}

// ---------- 提取单个模型 ----------
const r3 = (v) => Math.round(v * 1000) / 1000;
function extractModel(gma, mdlPath, stem) {
  const resolved = resolveGeom(gma, mdlPath, stem);
  if (!resolved) return { error: 'GMA 内未找到可用的 mdl+vvd+vtx' };
  const mdlBuf = readGmaFile(gma, resolved.mdl);
  const mdl = parseMdlGeom(mdlBuf);
  const vvdBuf = readGmaFile(gma, resolved.vvd);
  const vvd = parseVvd(vvdBuf, mdl.checksum);
  const vtxBuf = readGmaFile(gma, resolved.vtx);
  const vtxData = parseVtx(vtxBuf, mdl.checksum, Math.max(vvd.numVertices, mdl.totalVerts));
  let useGroups = vtxData.groups;
  if (vvd.numVertices !== mdl.totalVerts) {
    if (vvd.numVertices < mdl.totalVerts) {
      throw new Error(`顶点数不一致 vvd=${vvd.numVertices} mdl=${mdl.totalVerts}`);
    }
    // 三级回退：① 层级定位的 LOD0 组总和 == VVD（MDL 少解析网格，VTX 完整）
    // ② 全组按 orig<mdl 过滤后总和 == MDL（MDL 权威，VTX 层级遗漏靠扫描补齐）
    // ③ 全组总和 == VVD（尽力提取，可能混入高 LOD 壳层）
    const origOk = (g, limit) => {
      for (let k = 0; k < g.numVerts; k++) {
        if (vtxBuf.readUInt16LE(g.vertBase + 4 + k * 9) >= limit) return false;
      }
      return true;
    };
    const sum = (arr) => arr.reduce((s, g) => s + g.numVerts, 0);
    const h = vtxData.lod0;
    const fMdl = vtxData.groups.filter(g => origOk(g, mdl.totalVerts));
    const all = vtxData.groups;
    if (sum(h) === vvd.numVertices) useGroups = h;
    else if (sum(fMdl) === mdl.totalVerts) useGroups = fMdl;
    else if (sum(all) === vvd.numVertices) useGroups = all;
    else throw new Error(`组覆盖校验失败 lod0=${sum(h)} mdl匹配=${sum(fMdl)} mdl=${mdl.totalVerts} vvd=${vvd.numVertices}`);
  }
  const vtx = vtxBuf;
  // 组 ↔ mesh 匹配：优先 VTX 层级定位（bp/model/mesh 索引对齐 MDL），否则按顶点数回退
  const meshes = mdl.meshes;
  const used = new Set();
  const meshOfGroup = (g) => {
    if (g.tag === 'lod0' && g.vbp != null) {
      const m = meshes.find(x => x.bp === g.vbp && x.modelIdx === g.vmodel && x.meshIdx === g.vmesh);
      if (m && !used.has(m.gi)) { used.add(m.gi); return m; }
    }
    for (const m of meshes) {
      if (!used.has(m.gi) && m.numVertices === g.numVerts) { used.add(m.gi); return m; }
    }
    return null;
  };
  // 顶点映射自适应：vertexOffset 模型局部（新式，VVD=vertexBase+局部id）或 VVD 全局（旧式）
  const vvdIndexOf = (mesh, orig) => {
    const local = mesh.vertexOffset + orig;
    if (local >= 0 && local < mesh.modelNum) return mesh.vertexBase + local;
    const global = mesh.vertexOffset + orig;
    if (global >= 0 && global < mdl.totalVerts) return global;
    return -1;
  };
  const byMaterial = new Map();
  let triCount = 0;
  let vertTotal = 0;
  const bmin = [Infinity, Infinity, Infinity], bmax = [-Infinity, -Infinity, -Infinity];
  for (const g of useGroups) {
    const mesh = meshOfGroup(g);
    const matName = mesh && mesh.material < mdl.textures.length
      ? mdl.textures[mesh.material]
      : (mesh ? 'mesh_' + mesh.material : 'submesh');
    let grp = byMaterial.get(matName);
    if (!grp) { grp = { pos: [], idx: [], map: new Map() }; byMaterial.set(matName, grp); }
    for (let t = 0; t + 2 < g.indices.length; t += 3) {
      const out = [];
      let bad = false;
      for (let j = 0; j < 3; j++) {
        const id = g.indices[t + j];
        if (id < 0 || id >= g.numVerts) { bad = true; break; }
        const orig = vtx.readUInt16LE(g.vertBase + 4 + id * 9);
        const vIdx = mesh ? vvdIndexOf(mesh, orig) : (orig < vvd.numVertices ? orig : -1);
        if (vIdx < 0 || vIdx >= vvd.numVertices) { bad = true; break; }
        let ni = grp.map.get(vIdx);
        if (ni === undefined) {
          ni = grp.pos.length / 3;
          grp.map.set(vIdx, ni);
          const px = vvd.positions[vIdx * 3], py = vvd.positions[vIdx * 3 + 1], pz = vvd.positions[vIdx * 3 + 2];
          grp.pos.push(r3(px), r3(py), r3(pz));
          for (let d = 0; d < 3; d++) {
            const v = [px, py, pz][d];
            if (v < bmin[d]) bmin[d] = v;
            if (v > bmax[d]) bmax[d] = v;
          }
        }
        out.push(ni);
      }
      if (bad) continue;
      grp.idx.push(out[0], out[1], out[2]);
      triCount++;
    }
  }
  const outMeshes = [];
  for (const [mat, g] of byMaterial) {
    if (!g.idx.length) continue;
    vertTotal += g.pos.length / 3;
    outMeshes.push({ m: mat, p: g.pos, i: g.idx });
  }
  if (!outMeshes.length) throw new Error('无有效三角形');
  return {
    meshes: outMeshes,
    stats: {
      verts: vertTotal,
      tris: triCount,
      meshCount: outMeshes.length,
      size: [r3(bmax[0] - bmin[0]), r3(bmax[1] - bmin[1]), r3(bmax[2] - bmin[2])],
      sizeMeters: [r3((bmax[0] - bmin[0]) * 0.0254), r3((bmax[1] - bmin[1]) * 0.0254), r3((bmax[2] - bmin[2]) * 0.0254)],
    },
    bounds: { min: bmin.map(r3), max: bmax.map(r3) },
    src: { mdl: resolved.mdl.path, picked: resolved.picked, vvd: resolved.vvd.path, vtx: resolved.vtx.path },
    addonId: gma.id,
  };
}

// ---------- 主流程 ----------
fs.mkdirSync(MODELS_DIR, { recursive: true });
// 清理旧数据文件
for (const f of fs.readdirSync(MODELS_DIR)) if (f.endsWith('.js')) fs.unlinkSync(path.join(MODELS_DIR, f));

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

const list = [];
const failures = [];
for (const album of collection.albums) {
  const entry = { id: album.id, title: album.title, kind: album.kind, cover: album.cover, slots: {} };
  for (const [slot, key, model] of [
    ['view', album.id, album.model.viewmodel],
    ['world', album.id + '_world', album.model.worldmodel],
  ]) {
    if (!model || !model.file) continue;
    const gma = addons.get(model.addonId);
    if (!gma) continue;
    try {
      const geo = extractModel(gma, model.file, album.match && album.match.resolved ? album.match.resolved : album.id);
      const js = `// 自动生成：${album.title}（${slot === 'view' ? '视角模型' : '世界模型'}）Source MDL/VVD/VTX 几何提取\nWEAPON_GEO[${JSON.stringify(key)}] = `;
      fs.writeFileSync(path.join(MODELS_DIR, key + '.js'), js + JSON.stringify(geo) + ';\n', 'utf8');
      entry.slots[slot] = { verts: geo.stats.verts, tris: geo.stats.tris, meshes: geo.stats.meshCount };
    } catch (e) {
      failures.push({ id: album.id, slot, reason: e.message, file: model.file });
    }
  }
  if (Object.keys(entry.slots).length) list.push(entry);
}

// 清单（含武器列表与提取结果），供 3d.html 通过 script 标签加载
const manifest = {
  date: new Date().toISOString().slice(0, 10),
  total: list.length,
  list,
  failures,
};
fs.writeFileSync(path.join(MODELS_DIR, 'manifest.js'),
  '// 自动生成：武器几何数据清单\nWEAPON_MANIFEST = ' + JSON.stringify(manifest) + ';\n', 'utf8');

console.error(`几何提取完成：${list.length} 款武器，失败明细 ${failures.length} 项`);
for (const f of failures) console.error(`  [${f.id}/${f.slot}] ${f.reason} :: ${f.file}`);
console.log('输出目录: ' + MODELS_DIR);
