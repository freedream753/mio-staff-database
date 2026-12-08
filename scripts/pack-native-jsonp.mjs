// 将原生视图 GLB 打包为 JSONP（models_native/<key>.js）+ manifest_native.js（完整原生目录树）
// 输入：D:/gm/mio_glb_work/native_map.json + native_tree.json
//       D:/gm/mio_glb_work/glb_out/*.glb（新 key）+ glb_stats_native.json（新 key 统计）
//       复用 key 从 weapon_map 对应槽位的 glb_out/<reusedFrom>.glb 与 glb_stats.json 继承
// 输出：建模数据/models_native/<key>.js + manifest_native.js（清理旧的无主 .js）
import fs from 'node:fs';
import path from 'node:path';

const WORK = 'D:/gm/mio_glb_work';
const GLB_DIR = path.join(WORK, 'glb_out');
const OUT_DIR = path.resolve('src/RXSEND MIO服 WIKI/mio/武器/建模数据');
const MODELS_DIR = path.join(OUT_DIR, 'models_native');

const nativeMap = JSON.parse(fs.readFileSync(path.join(WORK, 'native_map.json'), 'utf8'));
const tree = JSON.parse(fs.readFileSync(path.join(WORK, 'native_tree.json'), 'utf8'));
const newStats = JSON.parse(fs.readFileSync(path.join(WORK, 'glb_stats_native.json'), 'utf8'));
const oldStats = JSON.parse(fs.readFileSync(path.join(WORK, 'glb_stats.json'), 'utf8'));

fs.mkdirSync(MODELS_DIR, { recursive: true });

// key → {verts, tris, meshes}；GLB 文件来源优先级：新导出 > 复用
const statsByKey = {};
const glbSourceByKey = {};
for (const [key, info] of Object.entries(nativeMap)) {
  const newGlb = path.join(GLB_DIR, key + '.glb');
  const newSt = newStats.stats[key];
  if (fs.existsSync(newGlb)) {
    statsByKey[key] = newSt || null;
    glbSourceByKey[key] = newGlb;
    continue;
  }
  if (info.reusedFrom) {
    const oldGlb = path.join(GLB_DIR, info.reusedFrom + '.glb');
    const oldSt = oldStats.stats[info.reusedFrom];
    if (fs.existsSync(oldGlb)) {
      statsByKey[key] = oldSt || null;
      glbSourceByKey[key] = oldGlb;
    }
  }
}

// 打包 JSONP
const packed = new Set();
for (const [key, glbPath] of Object.entries(glbSourceByKey)) {
  const info = nativeMap[key];
  const b64 = fs.readFileSync(glbPath).toString('base64');
  fs.writeFileSync(path.join(MODELS_DIR, key + '.js'),
    `// 自动生成：${info.addonId} ${info.mdlGmaPath}（插件原生文件）Crowbar+Blender 官方流水线 glTF\nWEAPON_GLB[${JSON.stringify(key)}] = "${b64}";\n`, 'utf8');
  packed.add(key);
}

// 清理旧数据文件（不在本次打包范围内的 .js）
for (const f of fs.readdirSync(MODELS_DIR)) {
  if (!f.endsWith('.js') || f === 'manifest_native.js') continue;
  if (!packed.has(f.slice(0, -3))) fs.unlinkSync(path.join(MODELS_DIR, f));
}

// 清单：完整目录树 + 统计
let convertedN = 0, noStats = 0;
const failures = [];
for (const addon of tree.addons) {
  for (const d of addon.dirs) {
    for (const f of d.files) {
      const st = statsByKey[f.key];
      if (glbSourceByKey[f.key]) {
        convertedN++;
        f.state = 'converted';
        if (st) {
          f.verts = st.verts; f.tris = st.tris; f.meshes = st.meshes;
          f.materials = newStats.stats[f.key] ? newStats.stats[f.key].materials_textured : undefined;
        } else noStats++;
      } else if (f.state === 'converted') {
        // 标记为可复用但 GLB 缺失（理论不该发生）
        f.state = 'glb-missing';
        failures.push({ key: f.key, reason: '复用 GLB 缺失', file: f.path });
      }
    }
  }
}
for (const f of newStats.failures || []) {
  failures.push({ key: f.key, reason: f.error, file: (nativeMap[f.key] || {}).mdlGmaPath || '' });
}

const manifest = {
  date: tree.date,
  total: tree.total,
  converted: convertedN,
  addons: tree.addons,
  failures,
};
fs.writeFileSync(path.join(MODELS_DIR, 'manifest_native.js'),
  '// 自动生成：插件原生目录树清单（全部 mdl 按插件原样分组）\nWEAPON_NATIVE_MANIFEST = ' + JSON.stringify(manifest) + ';\n', 'utf8');

console.error(`原生打包完成：${packed.size} 个数据文件，可点击 ${convertedN}，无统计 ${noStats}，失败 ${failures.length} 项`);
