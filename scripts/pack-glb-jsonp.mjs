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
  // 纯动画模型无可见几何体（反编译无 reference SMD），不作为失败记录
  if (/(_anims|\.ani)\.mdl$/i.test(info.mdlGmaPath || '')) continue;
  const glbPath = path.join(GLB_DIR, key + '.glb');
  if (!fs.existsSync(glbPath)) continue;
  const b64 = fs.readFileSync(glbPath).toString('base64');
  const name = info.slot === 'view' ? '视角模型' : info.slot === 'world' ? '世界模型' : '可选文件 ' + info.label;
  fs.writeFileSync(path.join(MODELS_DIR, key + '.js'),
    `// 自动生成：${info.title}（${name}）Crowbar+Blender 官方流水线 glTF\nWEAPON_GLB[${JSON.stringify(key)}] = "${b64}";\n`, 'utf8');
  packed.add(key);
}

// 清理旧数据文件（不在本次打包范围内的 .js）
for (const f of fs.readdirSync(MODELS_DIR)) {
  if (!f.endsWith('.js') || f === 'manifest.js') continue;
  if (!packed.has(f.slice(0, -3))) fs.unlinkSync(path.join(MODELS_DIR, f));
}

// 清单：按武器 id 聚合槽位（视角/世界 → slots；可选文件 → variants）
const list = [];
const failList = [];
const byId = new Map();
for (const [key, info] of Object.entries(weaponMap)) {
  // 纯动画模型无可见几何体，不聚合进清单
  if (/(_anims|\.ani)\.mdl$/i.test(info.mdlGmaPath || '')) continue;
  const id = info.albumId || (info.slot === 'world' ? key.replace(/_world$/, '') : key);
  if (!byId.has(id)) {
    byId.set(id, {
      id, title: info.title, kind: info.kind, cover: info.cover, slots: {}, variants: [],
    });
  }
  const entry = byId.get(id);
  const st = stats[key];
  if (st) {
    if (info.slot === 'variant') entry.variants.push({ key, label: info.label, verts: st.verts, tris: st.tris, meshes: st.meshes });
    else entry.slots[info.slot] = { verts: st.verts, tris: st.tris, meshes: st.meshes };
  } else {
    failList.push({ id, slot: info.slot === 'variant' ? info.label : info.slot, reason: 'GLB 导出失败', file: key });
  }
}
// 可选文件按键名排序，保证清单稳定
for (const entry of byId.values()) entry.variants.sort((a, b) => a.key.localeCompare(b.key));
for (const entry of byId.values()) if (Object.keys(entry.slots).length || entry.variants.length) list.push(entry);
for (const f of failures) {
  failList.push({
    id: f.key.replace(/_world$/, ''),
    slot: f.key.endsWith('_world') ? 'world' : 'view',
    reason: f.error, file: f.key,
  });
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
