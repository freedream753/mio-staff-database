// WebP 尺寸解析（零依赖）：供 parse-wiki 注入 img 宽高属性与 audit 校验尺寸清单共用。
// 支持 VP8X（扩展）、VP8（有损）、VP8L（无损）三种块格式；解析失败返回 null。
import fs from 'node:fs';

export function webpSize(buf) {
  if (!buf || buf.length < 30) return null;
  if (buf.toString('latin1', 0, 4) !== 'RIFF' || buf.toString('latin1', 8, 12) !== 'WEBP') return null;
  let off = 12;
  while (off + 8 <= buf.length) {
    const fourcc = buf.toString('latin1', off, off + 4);
    const size = buf.readUInt32LE(off + 4);
    const p = off + 8;
    if (fourcc === 'VP8X') {
      // flags(1) + reserved(3) + 宽-1(3字节LE) + 高-1(3字节LE)
      const w = 1 + (buf[p + 4] | (buf[p + 5] << 8) | (buf[p + 6] << 16));
      const h = 1 + (buf[p + 7] | (buf[p + 8] << 8) | (buf[p + 9] << 16));
      return [w, h];
    }
    if (fourcc === 'VP8 ') {
      // 帧标签(3字节) + 同步码 9D 01 2A + 宽(14bit) + 高(14bit)
      if (buf[p + 3] === 0x9d && buf[p + 4] === 0x01 && buf[p + 5] === 0x2a) {
        return [buf.readUInt16LE(p + 6) & 0x3fff, buf.readUInt16LE(p + 8) & 0x3fff];
      }
      return null;
    }
    if (fourcc === 'VP8L') {
      // 首字节 0x2F 标志位，随后 4 字节位域：低14位宽-1，中14位高-1
      if (buf[p] !== 0x2f) return null;
      const bits = buf.readUInt32LE(p + 1);
      return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
    }
    off = p + size + (size % 2); // 块按偶数对齐
  }
  return null;
}

export function webpSizeOf(filePath) {
  return webpSize(fs.readFileSync(filePath));
}
