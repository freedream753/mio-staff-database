<script setup>
/**
 * 武器图鉴展示页（站务指定：武器板块独立头部栏页面）
 *
 * 交互参照 dmtrbrl/discography 的专辑页：3D 模型居中悬浮显示（缓慢自转 +
 * 鼠标视差倾斜），底部横向武器条 + 左右切换（按钮 / 键盘方向键 / 触屏滑动）。
 *
 * 渲染核心移植自 建模数据/3d.html 的零依赖 WebGL 管线（轻量 GLB 解析器 +
 * 半兰伯特光照），不引入 three.js，控制包体积。
 *
 * 性能策略（生产级可用性，站务指定重点）：
 *   - 数据与模型全部按需加载：页面只拉取 manifest（武器清单），单个模型经
 *     JSONP <script> 注入按需下载（每件武器仅 1~2MB，gzip 后更低），杜绝全量加载；
 *   - 邻位预取：当前模型就绪后利用 requestIdleCallback 预取左右相邻武器主模型，
 *     命中率与流量开销平衡；已加载模型保留 HTTP 缓存，回切零下载；
 *   - 内存上限：WEAPON_GLB 缓存超上限时按 LRU 淘汰 base64 数据（UI 已显示过的
 *     模型回切时走 HTTP 缓存重新解析，不重复下载）；
 *   - 渲染节流：devicePixelRatio 上限 1.5；标签页隐藏或组件卸载立即暂停渲染循环；
 *     WebGL 上下文随卸载销毁，避免泄漏；
 *   - 布局稳定：封面图全部注入宽高占位（卡片固定尺寸），无懒加载抖动。
 */
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue';

/* ---------------- 常量 ---------------- */
const DATA_URL = '/mio/武器/建模数据/manifest.js';
const MODEL_URL = '/mio/武器/建模数据/models/';
const GLB_CACHE_MAX = 6; // 内存中保留的已解析模型数据上限（LRU 淘汰）

/* ---------------- 页面状态 ---------------- */
const dataReady = ref(false);
const loadFailed = ref(false);
const weapons = ref([]);
const kindFilter = ref('全部');
const curIdx = ref(0);
const skinIdx = ref(0);
const loading = ref(false);
const loadError = ref(false);
const statsText = ref('');

const filtered = computed(() =>
  weapons.value.filter((w) => kindFilter.value === '全部' || w.kind === kindFilter.value)
);
const cur = computed(() => filtered.value[curIdx.value] ?? { skins: [] });
const skin = computed(() => cur.value.skins[skinIdx.value] ?? null);
const kinds = computed(() => {
  const s = new Set();
  for (const w of weapons.value) s.add(w.kind || '未分类');
  return ['全部', ...s];
});
const idxLabel = computed(() => {
  const n = filtered.value.length;
  if (!n) return '';
  return `${String(curIdx.value + 1).padStart(3, '0')} / ${String(n).padStart(3, '0')}`;
});

/* ---------------- 数据加载 ---------------- */
function injectScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error('加载失败: ' + src));
    document.head.appendChild(s);
  });
}
onMounted(async () => {
  // WEAPON_GLB 容器必须先于模型 JSONP 存在（模型文件执行 WEAPON_GLB[key]=...）
  if (!window.WEAPON_GLB) {
    const s = document.createElement('script');
    s.textContent = 'window.WEAPON_GLB = window.WEAPON_GLB || {};';
    document.head.appendChild(s);
  }
  try {
    await injectScript(DATA_URL);
    const data = window.WEAPON_PAGE_DATA;
    if (!data?.weapons?.length) throw new Error('清单数据为空');
    weapons.value = data.weapons;
    dataReady.value = true;
    await nextTick();
    engineInit();
    loadCurrent();
  } catch {
    loadFailed.value = true;
  }
});

/* ---------------- 切换逻辑 ---------------- */
function step(dir) {
  const n = filtered.value.length;
  if (!n) return;
  curIdx.value = (curIdx.value + dir + n) % n;
}
watch(curIdx, () => { skinIdx.value = 0; loadCurrent(); syncRail(); });
watch(kindFilter, () => { curIdx.value = 0; skinIdx.value = 0; loadCurrent(); });
watch(skinIdx, () => loadCurrent());

/* ---------------- JSONP 模型按需加载（带 LRU 与预取） ---------------- */
let loadToken = 0;
const glbOrder = []; // LRU 淘汰顺序（已加载的数据键）
function evictFar(key) {
  while (glbOrder.length >= GLB_CACHE_MAX) {
    const old = glbOrder.shift();
    if (old !== key) delete window.WEAPON_GLB[old];
  }
}
function loadGlb(key) {
  if (window.WEAPON_GLB[key] != null) return Promise.resolve();
  if (document.querySelector(`script[data-glb="${key}"]`)) {
    // 同键脚本已注入但尚未完成：等待其 onload（轮询数据出现，脚本体积小等待成本可忽略）
    return new Promise((resolve, reject) => {
      const q = document.querySelector(`script[data-glb="${key}"]`);
      q.addEventListener('load', resolve, { once: true });
      q.addEventListener('error', reject, { once: true });
    });
  }
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = MODEL_URL + encodeURIComponent(key) + '.js';
    s.dataset.glb = key;
    s.onload = () => { glbOrder.push(key); resolve(); };
    s.onerror = () => { s.remove(); reject(new Error('模型加载失败: ' + key)); };
    document.head.appendChild(s);
  });
}
async function loadCurrent() {
  const w = cur.value;
  const sk = skin.value;
  const token = ++loadToken;
  loading.value = false;
  loadError.value = false;
  statsText.value = '';
  if (!w || !sk) { engineClear(); return; }
  loading.value = true;
  try {
    evictFar(sk.key);
    await loadGlb(sk.key);
    if (token !== loadToken) return;
    const b64 = window.WEAPON_GLB[sk.key];
    if (b64 == null) throw new Error('数据缺失');
    engineLoad(b64, sk);
    loading.value = false;
    schedulePrefetch();
  } catch {
    if (token !== loadToken) return;
    loading.value = false;
    loadError.value = true;
    engineClear();
  }
}
// 邻位预取：当前模型就绪后，空闲时预取左右相邻武器的主模型（各一件，封顶两条）
function schedulePrefetch() {
  const run = (w) => {
    if (!w?.skins?.length) return;
    const k = w.skins[0].key;
    if (window.WEAPON_GLB[k] == null) loadGlb(k).catch(() => {});
  };
  const n = filtered.value.length;
  const i = curIdx.value;
  const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 400));
  idle(() => run(filtered.value[(i + 1) % n]));
  idle(() => run(filtered.value[(i - 1 + n) % n]));
}

/* ---------------- WebGL 引擎（移植自 3d.html 零依赖管线） ---------------- */
const stage = ref(null);
const cv = ref(null);
let gl = null, loc = {}, gpuPrims = [], gridVbo = null, gridCount = 0, curBounds = null;
let rafId = 0, running = false;
const cam = { az: Math.PI * 0.5, el: Math.PI * 0.26, dist: 1, target: [0, 0, 0], dist0: 1, target0: [0, 0, 0] };
// 悬浮动画状态：自转相位 + 鼠标视差倾斜（缓动逼近）
const float = { az: 0, tiltX: 0, tiltY: 0, hoverX: 0, hoverY: 0, dragging: false, idleAt: 0 };
let curSkinRef = null;
let lastFrame = 0;

const VS = `attribute vec3 aPos;attribute vec3 aNormal;attribute vec2 aUV;uniform mat4 uMVP;varying vec3 vNormal;varying vec2 vUV;
void main(){vNormal=aNormal;vUV=aUV;gl_Position=uMVP*vec4(aPos,1.0);}`;
const FS = `precision mediump float;varying vec3 vNormal;varying vec2 vUV;uniform sampler2D uTex;uniform float uUseTex;uniform vec3 uColor;uniform float uUnlit;
void main(){vec3 base=uColor;if(uUseTex>0.5){vec4 t=texture2D(uTex,vUV);base=t.rgb;base=pow(base,vec3(0.72));}
if(uUnlit>0.5){gl_FragColor=vec4(base,1.0);return;}
vec3 n=normalize(vNormal);float diff=max(dot(n,normalize(vec3(0.35,-0.5,0.8))),0.0);diff=diff*0.5+0.5;float shade=0.84+0.16*diff;gl_FragColor=vec4(base*shade,1.0);}`;

const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
function mat4Mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}
function mat4Perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2), nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
}
function mat4LookAt(eye, target, up) {
  const z = norm3(sub3(eye, target));
  const x = norm3(cross3(up, z));
  const y = cross3(z, x);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot3(x, eye), -dot3(y, eye), -dot3(z, eye), 1]);
}
function mat4Identity() { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; }
function hashColor(name) {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) { h ^= name.charCodeAt(i); h = Math.imul(h, 16777619); }
  h = (h >>> 0) / 4294967295;
  const hue = (h * 360 + 26) % 360;
  const f = (n) => { const k = (n + hue / 60) % 6; return 0.78 - 0.38 * Math.max(Math.min(k, 4 - k, 1), 0); };
  return [f(5), f(3), f(1)];
}

function engineInit() {
  const canvas = cv.value;
  gl = canvas.getContext('webgl', { antialias: true });
  if (!gl) return;
  gl.getExtension('OES_element_index_uint');
  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  loc = {
    aPos: gl.getAttribLocation(prog, 'aPos'),
    aNormal: gl.getAttribLocation(prog, 'aNormal'),
    aUV: gl.getAttribLocation(prog, 'aUV'),
    uMVP: gl.getUniformLocation(prog, 'uMVP'),
    uTex: gl.getUniformLocation(prog, 'uTex'),
    uUseTex: gl.getUniformLocation(prog, 'uUseTex'),
    uColor: gl.getUniformLocation(prog, 'uColor'),
    uUnlit: gl.getUniformLocation(prog, 'uUnlit'),
  };
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.cullFace(gl.BACK);
  bindInteractions();
  running = true;
  lastFrame = performance.now();
  rafId = requestAnimationFrame(tick);
}
function engineDestroy() {
  running = false;
  cancelAnimationFrame(rafId);
  engineClear();
  if (gl) {
    const ext = gl.getExtension('WEBGL_lose_context');
    ext?.loseContext();
    gl = null;
  }
}
function engineClear() {
  for (const m of gpuPrims) { gl?.deleteBuffer(m.vbo); gl?.deleteBuffer(m.ibo); }
  gpuPrims = [];
  if (gridVbo && gl) { gl.deleteBuffer(gridVbo); gridVbo = null; }
  curBounds = null;
  curSkinRef = null;
  statsText.value = '';
}
function engineLoad(b64, sk) {
  if (!gl) return;
  let glb;
  try { glb = parseGLB(base64ToBytes(b64)); } catch { loadError.value = true; return; }
  engineClear();
  curSkinRef = sk;
  uploadGLB(glb);
}

function parseGLB(data) {
  const dv = new DataView(data);
  if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('非 GLB 文件');
  const jsonLen = dv.getUint32(12, true);
  const jsonBytes = new Uint8Array(data, 20, jsonLen);
  const json = JSON.parse(new TextDecoder().decode(jsonBytes));
  const binStart = 20 + jsonLen + 8;
  const binBytes = new Uint8Array(data, binStart, dv.getUint32(20 + jsonLen, true));
  const CT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  function accessor(idx) {
    const a = json.accessors[idx];
    const bv = json.bufferViews[a.bufferView];
    const off = binStart + (bv.byteOffset || 0) + (a.byteOffset || 0);
    const arr = new CT[a.componentType](data, off, a.count * NC[a.type]);
    return { arr, min: a.min, max: a.max };
  }
  const bufferViewBytes = (idx) => {
    const bv = json.bufferViews[idx];
    return binBytes.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
  };
  const mats = (json.materials || []).map((m, mi) => {
    let texSrc = null;
    const bct = (m.pbrMetallicRoughness || {}).baseColorTexture;
    if (bct != null) {
      const texObj = json.textures[bct.index];
      const imgObj = json.images[texObj.source];
      if (imgObj && imgObj.bufferView != null) texSrc = bufferViewBytes(imgObj.bufferView);
    }
    const color = (m.pbrMetallicRoughness || {}).baseColorFactor || [1, 1, 1, 1];
    const fallback = (color[0] > 0.95 && color[1] > 0.95 && color[2] > 0.95 && m.name?.length)
      ? hashColor(m.name || '材质' + mi)
      : [color[0], color[1], color[2]];
    return { name: m.name || '材质' + mi, color: fallback, doubleSided: !!m.doubleSided, texSrc, tex: null, ready: false };
  });
  for (const m of mats) if (!m.texSrc) m.color = hashColor(m.name);
  const out = [];
  const rootScene = json.scenes[json.scene || 0];
  function mat4TRS(t, r, s) {
    const q = r || [0, 0, 0, 1];
    const [x, y, z, w] = q;
    const m = mat4Identity();
    m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y + w * z); m[2] = 2 * (x * z - w * y);
    m[4] = 2 * (x * y - w * z); m[5] = 1 - 2 * (x * x + z * z); m[6] = 2 * (y * z + w * x);
    m[8] = 2 * (x * z + w * y); m[9] = 2 * (y * z - w * x); m[10] = 1 - 2 * (x * x + y * y);
    if (s) { for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m[i * 4 + j] *= s[i]; }
    if (t) { m[12] = t[0]; m[13] = t[1]; m[14] = t[2]; }
    return m;
  }
  function visit(node, parentMat) {
    let local = mat4Identity();
    if (node.matrix) local = new Float32Array(node.matrix);
    else if (node.translation || node.rotation || node.scale) local = mat4TRS(node.translation, node.rotation, node.scale);
    const world = parentMat ? mat4Mul(parentMat, local) : local;
    if (node.mesh != null) {
      for (const prim of json.meshes[node.mesh].primitives) {
        out.push({ prim, mat: mats[prim.material] || { name: '未命名', color: hashColor('submesh'), tex: null, ready: false, doubleSided: false }, matrix: world });
      }
    }
    for (const c of node.children || []) visit(json.nodes[c], world);
  }
  for (const ni of rootScene.nodes) visit(json.nodes[ni], null);
  return { mats, items: out, accessor };
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

function uploadGLB(glb) {
  const bmin = [Infinity, Infinity, Infinity], bmax = [-Infinity, -Infinity, -Infinity];
  for (const it of glb.items) {
    const { prim, mat, matrix } = it;
    const pos = glb.accessor(prim.attributes.POSITION);
    const nor = prim.attributes.NORMAL != null ? glb.accessor(prim.attributes.NORMAL).arr : null;
    const uv = prim.attributes.TEXCOORD_0 != null ? glb.accessor(prim.attributes.TEXCOORD_0).arr : null;
    const idxAcc = glb.accessor(prim.indices);
    const n = pos.arr.length / 3;
    const data = new Float32Array(n * 8);
    if (pos.min && pos.max) {
      for (let cx = 0; cx < 2; cx++) for (let cy = 0; cy < 2; cy++) for (let cz = 0; cz < 2; cz++) {
        const p = [cx ? pos.max[0] : pos.min[0], cy ? pos.max[1] : pos.min[1], cz ? pos.max[2] : pos.min[2]];
        const v = [0, 0, 0];
        for (let d = 0; d < 3; d++) v[d] = matrix[d] * p[0] + matrix[4 + d] * p[1] + matrix[8 + d] * p[2] + matrix[12 + d];
        // 统一姿态：长度轴→水平 X，厚度→水平 Y，上方向→竖直 Z
        const r = [v[2], v[0], v[1]];
        for (let d = 0; d < 3; d++) {
          if (r[d] < bmin[d]) bmin[d] = r[d];
          if (r[d] > bmax[d]) bmax[d] = r[d];
        }
      }
    }
    for (let i = 0; i < n; i++) {
      const px = pos.arr[i * 3], py = pos.arr[i * 3 + 1], pz = pos.arr[i * 3 + 2];
      const nx = nor ? nor[i * 3] : 0, ny = nor ? nor[i * 3 + 1] : 1, nz = nor ? nor[i * 3 + 2] : 0;
      data[i * 8] = pz; data[i * 8 + 1] = px; data[i * 8 + 2] = py;
      data[i * 8 + 3] = nz; data[i * 8 + 4] = nx; data[i * 8 + 5] = ny;
      data[i * 8 + 6] = uv ? uv[i * 2] : 0; data[i * 8 + 7] = uv ? uv[i * 2 + 1] : 0;
    }
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idxAcc.arr, gl.STATIC_DRAW);
    gpuPrims.push({ vbo, ibo, count: idxAcc.arr.length, type: idxAcc.arr instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, mat });
  }
  curBounds = { min: bmin, max: bmax };
  // 尺寸信息（GLB 已换算为米）
  const sz = [bmax[0] - bmin[0], bmax[1] - bmin[1], bmax[2] - bmin[2]].map((v) => v.toFixed(2)).join(' × ');
  const st = curSkinRef?.stats;
  statsText.value = (st ? `顶点 ${st.verts} ｜ 三角形 ${st.tris}　` : '') + `外形尺寸 ${sz} 米`;
  // 纹理异步解码（Blob URL，同源安全）
  let pending = 0;
  for (const m of glb.mats) {
    if (!m.texSrc) continue;
    pending++;
    const blob = new Blob([m.texSrc], { type: 'image/png' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      m.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, m.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.generateMipmap(gl.TEXTURE_2D);
      m.ready = true;
      URL.revokeObjectURL(url);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  }
  buildGrid();
  fitCamera();
}

function buildGrid() {
  const min = curBounds.min, max = curBounds.max;
  const size = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) || 1;
  const step = Math.pow(10, Math.floor(Math.log10(size / 2)));
  const z = min[2] - size * 0.08;
  const ext = Math.max(max[0] - min[0], max[1] - min[1]) * 1.6 + step * 4;
  const cx = (min[0] + max[0]) / 2, cy = (min[1] + max[1]) / 2;
  const g = [0.28, 0.28, 0.3];
  const verts = [];
  for (let d = -ext; d <= ext + 0.001; d += step) {
    verts.push(cx + d, cy - ext, z, ...g, cx + d, cy + ext, z, ...g);
    verts.push(cx - ext, cy + d, z, ...g, cx + ext, cy + d, z, ...g);
  }
  gridCount = verts.length / 6;
  gridVbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, gridVbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
}

function fitCamera() {
  const b = curBounds;
  const cx = (b.min[0] + b.max[0]) / 2, cy = (b.min[1] + b.max[1]) / 2, cz = (b.min[2] + b.max[2]) / 2;
  const size = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]) || 0.5;
  cam.target = [cx, cy, cz]; cam.target0 = [cx, cy, cz];
  cam.dist = size * 2.1; cam.dist0 = cam.dist;
  cam.az = Math.PI * 0.5; cam.el = Math.PI * 0.26;
}

function resize() {
  const canvas = cv.value;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5); // DPR 上限：高倍屏渲染开销减半
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  gl.viewport(0, 0, canvas.width, canvas.height);
}

function renderFrame() {
  resize();
  gl.clearColor(0.09, 0.094, 0.11, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  if (!gpuPrims.length && !gridVbo) return;
  const eye = [
    cam.target[0] + cam.dist * Math.cos(cam.el + float.tiltY) * Math.cos(cam.az + float.az + float.tiltX),
    cam.target[1] + cam.dist * Math.cos(cam.el + float.tiltY) * Math.sin(cam.az + float.az + float.tiltX),
    cam.target[2] + cam.dist * Math.sin(cam.el + float.tiltY),
  ];
  const proj = mat4Perspective(Math.PI / 5, cv.value.width / Math.max(1, cv.value.height), cam.dist * 0.01, cam.dist * 20);
  const view = mat4LookAt(eye, cam.target, [0, 0, 1]);
  gl.uniformMatrix4fv(loc.uMVP, false, mat4Mul(proj, view));
  gl.uniform1f(loc.uUnlit, 1);
  if (gridVbo) {
    gl.bindBuffer(gl.ARRAY_BUFFER, gridVbo);
    gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, 24, 0);
    gl.disableVertexAttribArray(loc.aNormal);
    gl.disableVertexAttribArray(loc.aUV);
    gl.vertexAttrib3f(loc.aNormal, 0, 0, 1);
    gl.vertexAttrib2f(loc.aUV, 0, 0);
    gl.enableVertexAttribArray(loc.aPos);
    gl.drawArrays(gl.LINES, 0, gridCount);
  }
  gl.uniform1f(loc.uUnlit, 0);
  gl.vertexAttrib3f(loc.aNormal, 0, 0, 1);
  gl.vertexAttrib2f(loc.aUV, 0, 0);
  for (const p of gpuPrims) {
    gl.bindBuffer(gl.ARRAY_BUFFER, p.vbo);
    gl.enableVertexAttribArray(loc.aPos);
    gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(loc.aNormal);
    gl.vertexAttribPointer(loc.aNormal, 3, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(loc.aUV);
    gl.vertexAttribPointer(loc.aUV, 2, gl.FLOAT, false, 32, 24);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, p.ibo);
    gl.uniform1f(loc.uUseTex, p.mat.ready ? 1 : 0);
    gl.uniform3f(loc.uColor, p.mat.color[0], p.mat.color[1], p.mat.color[2]);
    if (p.mat.ready) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, p.mat.tex);
      gl.uniform1i(loc.uTex, 0);
    }
    if (p.mat.doubleSided) gl.disable(gl.CULL_FACE); else gl.enable(gl.CULL_FACE);
    gl.drawElements(gl.TRIANGLES, p.count, p.type, 0);
  }
  gl.enable(gl.CULL_FACE);
}

// 帧循环：自转 + 视差缓动始终进行（悬浮显示），页面隐藏时整体暂停
function tick(now) {
  if (!running) return;
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (!float.dragging) float.az += dt * 0.45; // 缓慢自转
  // 视差倾斜缓动逼近目标（悬停越偏，倾斜越大）
  const ease = 1 - Math.exp(-dt * 6);
  float.tiltX += (float.hoverX - float.tiltX) * ease;
  float.tiltY += (float.hoverY - float.tiltY) * ease;
  renderFrame();
  rafId = requestAnimationFrame(tick);
}
function pauseLoop() { running = false; cancelAnimationFrame(rafId); }
function resumeLoop() {
  if (running || !gl) return;
  running = true;
  lastFrame = performance.now();
  rafId = requestAnimationFrame(tick);
}

/* ---------------- 交互 ---------------- */
function bindInteractions() {
  const canvas = cv.value;
  let lastX = 0, lastY = 0, pinchDist = 0;
  canvas.addEventListener('mousedown', (e) => { float.dragging = true; lastX = e.clientX; lastY = e.clientY; });
  const onUp = () => { float.dragging = false; };
  window.addEventListener('mouseup', onUp);
  const onMove = (e) => {
    if (!float.dragging) return;
    cam.az -= (e.clientX - lastX) * 0.008;
    cam.el = Math.min(Math.PI / 2 - 0.01, Math.max(0.05, cam.el + (e.clientY - lastY) * 0.008));
    lastX = e.clientX; lastY = e.clientY;
  };
  window.addEventListener('mousemove', onMove);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    cam.dist = Math.min(cam.dist0 * 12, Math.max(cam.dist0 * 0.12, cam.dist * Math.exp(e.deltaY * 0.0012)));
  }, { passive: false });
  canvas.addEventListener('dblclick', () => {
    cam.az = Math.PI * 0.5; cam.el = Math.PI * 0.26;
    cam.dist = cam.dist0; cam.target = cam.target0.slice();
  });
  // 触屏：单指旋转，双指缩放；横向快速滑动切换武器
  let touchStartX = 0;
  canvas.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1) { lastX = touchStartX = e.touches[0].clientX; lastY = e.touches[0].clientY; }
    else if (e.touches.length === 2) pinchDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  }, { passive: true });
  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (e.touches.length === 1) {
      const t = e.touches[0];
      cam.az -= (t.clientX - lastX) * 0.008;
      cam.el = Math.min(Math.PI / 2 - 0.01, Math.max(0.05, cam.el + (t.clientY - lastY) * 0.008));
      lastX = t.clientX; lastY = t.clientY;
    } else if (e.touches.length === 2 && pinchDist > 0) {
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      cam.dist = Math.min(cam.dist0 * 12, Math.max(cam.dist0 * 0.12, cam.dist * pinchDist / d));
      pinchDist = d;
    }
  }, { passive: false });
  canvas.addEventListener('touchend', (e) => {
    const dx = (e.changedTouches[0]?.clientX ?? touchStartX) - touchStartX;
    if (Math.abs(dx) > 60) step(dx > 0 ? -1 : 1);
  });
  // 鼠标视差：指针在舞台内的相对位置决定倾斜目标（悬出回正）
  stage.value.addEventListener('mousemove', (e) => {
    const r = stage.value.getBoundingClientRect();
    float.hoverX = ((e.clientX - r.left) / r.width - 0.5) * 0.5;
    float.hoverY = ((e.clientY - r.top) / r.height - 0.5) * -0.3;
  });
  stage.value.addEventListener('mouseleave', () => { float.hoverX = 0; float.hoverY = 0; });
  // 键盘左右切换
  const onKey = (e) => {
    if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
  };
  window.addEventListener('keydown', onKey);
  // 标签页隐藏暂停渲染（省电，回切自动恢复）
  const onVis = () => (document.hidden ? pauseLoop() : resumeLoop());
  document.addEventListener('visibilitychange', onVis);
  // 尺寸变化重绘（窗口 / 侧边栏折叠）
  const ro = new ResizeObserver(() => { if (running) renderFrame(); });
  ro.observe(stage.value);
  cleanupFns.push(() => {
    window.removeEventListener('mouseup', onUp);
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onVis);
    ro.disconnect();
  });
}
const cleanupFns = [];
onBeforeUnmount(() => {
  cleanupFns.splice(0).forEach((fn) => fn());
  engineDestroy();
});

/* ---------------- 底部横向武器条 ---------------- */
const rail = ref(null);
function syncRail() {
  nextTick(() => {
    const el = rail.value?.querySelector('.ws-card.on');
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  });
}
function pickFiltered(i) { curIdx.value = i; }
// 封面缺失占位：固定尺寸避免懒加载抖动
const cardErr = new Set();
</script>

<template>
  <div class="wshow">
    <div v-if="loadFailed" class="ws-failed">图鉴数据加载失败，请刷新重试。</div>

    <template v-else-if="dataReady">
      <!-- 顶部：序号 / 名称 / 类别筛选 / 档案入口 -->
      <header class="ws-head">
        <div class="ws-idx">{{ idxLabel }}</div>
        <div class="ws-title-block">
          <h2 class="ws-title">{{ cur.title }}</h2>
          <div class="ws-sub">
            {{ cur.kind || '武器' }}<span v-if="cur.name !== cur.title"> · {{ cur.name }}</span>
          </div>
        </div>
        <nav class="ws-kinds">
          <button
            v-for="k in kinds" :key="k" type="button"
            :class="['ws-kind', { on: kindFilter === k }]"
            @click="kindFilter = k"
          >{{ k }}</button>
        </nav>
        <a v-if="cur.link" class="ws-archive" :href="cur.link">武器档案</a>
      </header>

      <!-- 舞台：3D 模型悬浮显示 -->
      <div class="ws-stage" ref="stage">
        <canvas ref="cv" class="ws-canvas" :class="{ hidden: !cur.skins.length }"></canvas>
        <img
          v-if="cur.skins.length === 0"
          class="ws-cover" :src="cur.cover || ''" :alt="cur.title"
        >
        <div v-if="cur.skins.length === 0" class="ws-missing">
          <div>该武器暂未收录 3D 模型数据</div>
          <div v-if="cur.cover" class="ws-missing-note">以上为 WIKI 缩略图</div>
        </div>
        <div v-else-if="loadError" class="ws-missing">模型加载失败，请重试或切换其他武器</div>
        <div v-else-if="loading" class="ws-loading">模型载入中</div>

        <div v-if="statsText" class="ws-stats">{{ statsText }}</div>
        <div class="ws-hint">拖拽旋转 · 滚轮缩放 · 双击复位 · 方向键切换</div>

        <button type="button" class="ws-arrow left" aria-label="上一件" @click="step(-1)">‹</button>
        <button type="button" class="ws-arrow right" aria-label="下一件" @click="step(1)">›</button>
      </div>

      <!-- 皮肤切换（一对多模型保留为不同皮肤） -->
      <div v-if="cur.skins.length > 1" class="ws-skins">
        <button
          v-for="(s, i) in cur.skins" :key="s.key" type="button"
          :class="['ws-skin', { on: i === skinIdx }]"
          :title="s.tip"
          @click="skinIdx = i"
        >{{ s.label }}</button>
      </div>

      <!-- 底部横向武器条：横向切换 -->
      <div class="ws-rail">
        <div class="ws-rail-track" ref="rail">
          <button
            v-for="(w, i) in filtered" :key="w.id || w.name" type="button"
            :class="['ws-card', { on: i === curIdx }]"
            @click="pickFiltered(i)"
          >
            <img
              v-if="w.cover && !cardErr.has(w.id + w.name)"
              class="ws-thumb" :src="w.cover" :alt="w.title"
              loading="lazy" decoding="async" width="72" height="48"
              @error="cardErr.add(w.id + w.name)"
            >
            <span v-else class="ws-thumb ws-thumb-blank"></span>
            <span class="ws-card-name">{{ w.title }}</span>
          </button>
        </div>
      </div>
    </template>

    <div v-else class="ws-failed">图鉴数据载入中</div>
  </div>
</template>

<style scoped>
/* 纯色扁平风格（站务指定：无渐变 / 无投影 / 无立体装饰），全站微软雅黑 */
.wshow {
  font-family: "Microsoft YaHei", 微软雅黑, sans-serif;
  color: #dfe1e5;
  background: #17191d;
  border: 1px solid #2c2f36;
  display: flex;
  flex-direction: column;
  gap: 0;
  height: calc(100vh - var(--vp-nav-height, 64px) - 48px);
  min-height: 520px;
  user-select: none;
}
.ws-failed {
  padding: 48px 24px;
  text-align: center;
  color: #9aa0a8;
  font-size: 14px;
}

/* ---------- 顶部信息 ---------- */
.ws-head {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 14px 20px;
  border-bottom: 1px solid #2c2f36;
  flex-wrap: wrap;
}
.ws-idx {
  font-size: 13px;
  color: #8b909a;
  font-family: Consolas, monospace;
  letter-spacing: 1px;
  white-space: nowrap;
}
.ws-title {
  font-size: 20px;
  margin: 0;
  color: #f2f3f5;
  line-height: 1.3;
}
.ws-sub { font-size: 12px; color: #8b909a; margin-top: 2px; }
.ws-title-block { margin-right: auto; }
.ws-kinds { display: flex; flex-wrap: wrap; gap: 6px; }
.ws-kind {
  font-family: inherit;
  font-size: 12px;
  padding: 4px 12px;
  background: #1f2228;
  color: #a7acb6;
  border: 1px solid #34383f;
  cursor: pointer;
}
.ws-kind.on { background: #e8eaee; color: #17191d; border-color: #e8eaee; }
.ws-archive {
  font-size: 13px;
  color: #dfe1e5;
  border: 1px solid #4a4f58;
  padding: 5px 14px;
  text-decoration: none;
  white-space: nowrap;
}
.ws-archive:hover { border-color: #e8eaee; color: #ffffff; }

/* ---------- 舞台 ---------- */
.ws-stage {
  position: relative;
  flex: 1;
  min-height: 300px;
  overflow: hidden;
  cursor: grab;
}
.ws-stage:active { cursor: grabbing; }
.ws-canvas { width: 100%; height: 100%; display: block; }
.ws-canvas.hidden { display: none; }
.ws-cover {
  position: absolute;
  inset: 0;
  margin: auto;
  max-width: 46%;
  max-height: 62%;
  object-fit: contain;
}
.ws-loading,
.ws-missing {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  text-align: center;
  font-size: 13px;
  color: #9aa0a8;
  pointer-events: none;
  line-height: 2;
}
.ws-missing-note { font-size: 11px; color: #6d727b; }
.ws-stats {
  position: absolute;
  left: 20px;
  bottom: 14px;
  font-size: 12px;
  color: #8b909a;
  font-family: Consolas, monospace;
  pointer-events: none;
}
.ws-hint {
  position: absolute;
  right: 20px;
  bottom: 14px;
  font-size: 11px;
  color: #5c616b;
  pointer-events: none;
}
.ws-arrow {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 44px;
  height: 72px;
  background: #1f2228;
  border: 1px solid #34383f;
  color: #c9cdd4;
  font-size: 26px;
  line-height: 1;
  cursor: pointer;
  font-family: inherit;
}
.ws-arrow:hover { background: #2a2d34; color: #ffffff; }
.ws-arrow.left { left: 14px; }
.ws-arrow.right { right: 14px; }

/* ---------- 皮肤切换 ---------- */
.ws-skins {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 10px 20px 0;
}
.ws-skin {
  font-family: inherit;
  font-size: 12px;
  padding: 4px 14px;
  background: #1f2228;
  color: #a7acb6;
  border: 1px solid #34383f;
  cursor: pointer;
}
.ws-skin.on { background: #4d5563; color: #ffffff; border-color: #4d5563; }

/* ---------- 底部横向武器条 ---------- */
.ws-rail { border-top: 1px solid #2c2f36; }
.ws-rail-track {
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding: 12px 20px;
  scrollbar-width: thin;
  scrollbar-color: #34383f transparent;
}
.ws-rail-track::-webkit-scrollbar { height: 6px; }
.ws-rail-track::-webkit-scrollbar-thumb { background: #34383f; }
.ws-card {
  flex: none;
  width: 96px;
  background: #1f2228;
  border: 1px solid #34383f;
  padding: 8px 6px;
  cursor: pointer;
  font-family: inherit;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}
.ws-card:hover { border-color: #4d5563; }
.ws-card.on { border-color: #e8eaee; background: #262a31; }
.ws-thumb {
  width: 72px;
  height: 48px;
  object-fit: contain;
  display: block;
}
.ws-thumb-blank { background: #17191d; }
.ws-card-name {
  font-size: 11px;
  color: #a7acb6;
  line-height: 1.3;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ws-card.on .ws-card-name { color: #f2f3f5; }

/* 移动端：压缩头部与箭头占用 */
@media (max-width: 720px) {
  .ws-head { gap: 10px; padding: 10px 14px; }
  .ws-title { font-size: 16px; }
  .ws-kinds { display: none; }
  .ws-archive { display: none; }
  .ws-arrow { width: 34px; height: 56px; }
  .ws-stats { display: none; }
  .ws-hint { display: none; }
}
</style>
