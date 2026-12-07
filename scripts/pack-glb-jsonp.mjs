// 将 Blender 导出的 GLB 打包为 JSONP 数据文件（models/<key>.js，base64 内嵌，file:// 可直接打开）
// 同时生成 models/manifest.js（清单，格式与 extract-weapon-geometry.mjs 版本一致）
// 输入：D:/gm/mio_glb_work/glb_out/*.glb + glb_stats.json + weapon_map.json
// 输出：建模数据/models/<key>.js + manifest.js（并清理旧的无主 .js 文件）
import fs from 'node:fs';
import path from 'node:path';

const WORK = 'D:/gm/mio_glb_work';
const GLB_DIR = path.join(WORK, 'glb_out');
const OUT_DIR = path.resolve('src/RXSEND MIO服 WIKI/mio/武器/建模数据');
const MODELS_DIR = path.join(OUT_DIR, 'models');

const weaponMap = JSON.parse(fs.readFileSync(path.join(WORK, 'weapon_map.json'), 'utf8'));
const { stats, failures } = JSON.parse(fs.readFileSync(path.join(WORK, 'glb_stats.json'), 'utf8'));

fs.mkdirSync(MODELS_DIR, { recursive: true });

// 打包全部 GLB → JSONP
const packed = new Set();
for (const [key, info] of Object.entries(weaponMap)) {
  const glbPath = path.join(GLB_DIR, key + '.glb');
  if (!fs.existsSync(glbPath)) continue;
  const b64 = fs.readFileSync(glbPath).toString('base64');
  fs.writeFileSync(path.join(MODELS_DIR, key + '.js'),
    `// 自动生成：${info.title}（${info.slot === 'view' ? '视角模型' : '世界模型'}）Crowbar+Blender 官方流水线 glTF\nWEAPON_GLB[${JSON.stringify(key)}] = "${b64}";\n`, 'utf8');
  packed.add(key);
}

// 清理旧数据文件（不在本次打包范围内的 .js）
for (const f of fs.readdirSync(MODELS_DIR)) {
  if (!f.endsWith('.js') || f === 'manifest.js') continue;
  if (!packed.has(f.slice(0, -3))) fs.unlinkSync(path.join(MODELS_DIR, f));
}

// 清单：按武器 id 聚合双槽位统计
const list = [];
const failList = [];
const byId = new Map();
for (const [key, info] of Object.entries(weaponMap)) {
  const id = info.slot === 'world' ? key.replace(/_world$/, '') : key;
  if (!byId.has(id)) {
    byId.set(id, {
      id, title: info.title, kind: info.kind, cover: info.cover, slots: {},
    });
  }
  const entry = byId.get(id);
  const st = stats[key];
  if (st) entry.slots[info.slot] = { verts: st.verts, tris: st.tris, meshes: st.meshes };
  else failList.push({ id, slot: info.slot, reason: 'GLB 导出失败', file: key });
}
for (const entry of byId.values()) if (Object.keys(entry.slots).length) list.push(entry);
for (const f of failures) {
  failList.push({ id: f.key.replace(/_world$/, ''), slot: f.key.endsWith('_world') ? 'world' : 'view', reason: f.error, file: f.key });
}

const manifest = {
  date: new Date().toISOString().slice(0, 10),
  total: list.length,
  list,
  failures: failList,
};
fs.writeFileSync(path.join(MODELS_DIR, 'manifest.js'),
  '// 自动生成：武器 3D 模型清单（Crowbar 反编译 + Blender 导出 glTF）\nWEAPON_MANIFEST = ' + JSON.stringify(manifest) + ';\n', 'utf8');

console.error(`GLB 打包完成：${packed.size} 个槽位文件，${list.length} 款武器，失败明细 ${failList.length} 项`);
