// 阵营图标瘦身（一次性批处理，可重复执行）：
// docs/public/mio 与 src 源数据中的阵营图标存在 512px/2048px 大图，实际显示仅 96px；
// 统一缩至 192×192（96px 显示位的 2 倍密度），文件名不变，audit 的大小写与存在性校验不受影响。
// 处理范围：src 源目录就地压缩，处理后逐文件镜像到 docs/public/mio，保持两侧一致。
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.join(import.meta.dirname, '..');
const SRC_DIR = path.join(ROOT, 'src/RXSEND MIO服 WIKI/mio/阵营图标');
const OUT_DIR = path.join(ROOT, 'docs/public/mio/阵营图标');
const MAX_DIM = 256;   // 超过此尺寸才压缩
const FIT = 192;       // 压缩目标（96px 显示 × 2 倍密度）
const QUALITY = 80;

let beforeBytes = 0, afterBytes = 0, processed = 0, skipped = 0;

async function walk(dir, rel = '') {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? `${rel}/${f.name}` : f.name;
    const p = path.join(dir, f.name);
    if (f.isDirectory()) { await walk(p, r); continue; }
    if (!f.name.toLowerCase().endsWith('.webp')) continue;
    const raw = fs.readFileSync(p); // 先读入内存，避免 sharp 读取句柄与写入冲突
    const size = raw.length;
    const meta = await sharp(raw).metadata();
    if (Math.max(meta.width, meta.height) <= MAX_DIM) { skipped++; continue; }
    const buf = await sharp(raw)
      .resize(FIT, FIT, { fit: 'inside', withoutEnlargement: false })
      .webp({ quality: QUALITY })
      .toBuffer();
    const after = buf.length < size ? buf : null; // 压缩不达标则保留原图
    if (!after) { skipped++; continue; }
    beforeBytes += size; afterBytes += after.length; processed++;
    fs.writeFileSync(p, after);
    const target = path.join(OUT_DIR, r);
    if (fs.existsSync(target)) fs.writeFileSync(target, after);
    console.log(`压缩 ${r}: ${meta.width}x${meta.height} ${Math.round(size / 1024)}KB → ${Math.round(after.length / 1024)}KB`);
  }
}

await walk(SRC_DIR);
console.log(`\n完成：压缩 ${processed} 个，跳过 ${skipped} 个（≤256px 或无法缩减）`);
console.log(`体积：${Math.round(beforeBytes / 1024)}KB → ${Math.round(afterBytes / 1024)}KB（省 ${Math.round((1 - afterBytes / beforeBytes) * 100)}%）`);
