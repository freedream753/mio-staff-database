# -*- coding: utf-8 -*-
# 批量转换 VTF 纹理为 PNG（使用 vtf2img + Pillow）
# 用法：python scripts/vtf2png.py [工作目录]
# 输入：D:/gm/mio_glb_work/textures/**/*.vtf
# 输出：同名 .png；失败记录到 D:/gm/mio_glb_work/vtf2png_failures.json
import json
import os
import sys

WORK = sys.argv[1] if len(sys.argv) > 1 else "D:/gm/mio_glb_work"
TEX_DIR = os.path.join(WORK, "textures")

from vtf2img import Parser

failures = []
count = 0
for root, _dirs, files in os.walk(TEX_DIR):
    for name in files:
        if not name.lower().endswith(".vtf"):
            continue
        src = os.path.join(root, name)
        dst = os.path.join(root, name[:-4] + ".png")
        if os.path.exists(dst):
            count += 1
            continue
        try:
            image = Parser(src).get_image()
            image.save(dst)
            count += 1
        except Exception as e:
            failures.append({"file": src, "error": str(e)})

with open(os.path.join(WORK, "vtf2png_failures.json"), "w", encoding="utf8") as f:
    json.dump(failures, f, ensure_ascii=False, indent=1)
print("PNG 转换完成：成功 %d，失败 %d" % (count, len(failures)))
