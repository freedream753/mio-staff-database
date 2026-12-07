// 解析 GMA 文件清单（支持 v2/v3），输出 JSON：插件名、文件列表、内容区起点
import fs from 'node:fs';
import path from 'node:path';

const targets = process.argv.slice(2);
const root = 'D:/gm/steam/steamapps/workshop/content/4000';

function readCStr(buf, offset) {
  const end = buf.indexOf(0x00, offset);
  if (end === -1) throw new Error('字符串未终止');
  return { str: buf.toString('utf8', offset, end), next: end + 1 };
}

function listFiles(fp) {
  const fd = fs.openSync(fp, 'r');
  const size = fs.fstatSync(fd).size;
  const head = Buffer.alloc(Math.min(64 * 1048576, size));
  fs.readSync(fd, head, 0, head.length, 0);
  const version = head.readUInt8(4);
  let off = 5 + 16; // 跳过 magic(4)+version(1)+steamid(8)+timestamp(8)
  for (;;) { // 忽略 REQUIRED 列表
    const s = readCStr(head, off); off = s.next;
    if (s.str === '') break;
  }
  const name = readCStr(head, off); off = name.next;
  off = readCStr(head, off).next; // desc(JSON)
  off = readCStr(head, off).next; // author
  off += 4; // addon version (uint32)
  const files = [];
  for (;;) {
    if (version >= 3) {
      // v3: 每条目以递增序号 uint32 开头，序号为 0 即清单结束
      if (head.readUInt32LE(off) === 0) { off += 4; break; }
      off += 4;
    }
    const entry = readCStr(head, off); off = entry.next;
    if (entry.str === '') break;
    if (off + 12 > head.length) throw new Error('清单超出缓冲区');
    const fsize = Number(head.readBigUInt64LE(off));
    off += 12; // size(8) + crc(4)
    files.push({ path: entry.str, size: fsize });
  }
  const listEnd = off; // 文件内容区起点
  fs.closeSync(fd);
  return { name: name.str, version, listEnd, totalSize: size, files };
}

const out = [];
for (const id of targets) {
  const dir = path.join(root, id);
  const gmaFile = fs.readdirSync(dir).find(f => f.toLowerCase().endsWith('.gma'));
  if (!gmaFile) continue;
  try {
    const r = listFiles(path.join(dir, gmaFile));
    // 校验：文件内容总大小应等于 totalSize - listEnd
    const sum = r.files.reduce((a, f) => a + f.size, 0);
    const ok = Math.abs(sum - (r.totalSize - r.listEnd)) < r.files.length * 4;
    console.error(`[${id}] ${r.name} | v${r.version} | ${r.files.length} 文件 | 清单校验:${ok ? '通过' : '失败(sum=' + sum + ')'} | listEnd=${r.listEnd}`);
    out.push({ id, name: r.name, gma: path.join(dir, gmaFile), listEnd: r.listEnd, files: r.files });
  } catch (e) {
    console.error(`[${id}] 解析失败: ${e.message}`);
  }
}
console.log(JSON.stringify(out, null, 1));
