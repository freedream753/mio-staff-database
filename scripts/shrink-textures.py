# -*- coding: utf-8 -*-
# 批量缩小纹理 PNG 到最大 512px（原地覆盖），供 GLB 嵌入（控制最终文件体积）
# 用法：python scripts/shrink-textures.py [最大边长]
import os
import sys

from PIL import Image

MAX = int(sys.argv[1]) if len(sys.argv) > 1 else 512
TEX_DIR = "D:/gm/mio_glb_work/textures"

count = 0
saved = 0
for root, _dirs, files in os.walk(TEX_DIR):
    for name in files:
        if not name.lower().endswith(".png"):
            continue
        p = os.path.join(root, name)
        count += 1
        try:
            img = Image.open(p)
            if img.width > MAX or img.height > MAX:
                img.thumbnail((MAX, MAX), Image.LANCZOS)
                img.save(p, optimize=True)
                saved += 1
        except Exception as e:
            print("失败", p, e)
print("共 %d 张，缩小 %d 张（上限 %dpx）" % (count, saved, MAX))
