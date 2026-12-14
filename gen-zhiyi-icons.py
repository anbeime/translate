"""生成知易版图标（构建前置步骤）。

上游 logo 有 RGBA 与调色板(P)两种模式，纯 JS 解析调色板较繁琐，
这里用 PIL 统一处理，输出到 public/images-zhiyi/，供 brand-zhiyi.mjs 拷贝。
"""
import os
from PIL import Image

SRC = "public/images"
DST = "public/images-zhiyi"

DST_RGB = (124, 58, 237)  # 知易青紫

ICONS = [
    "logo16.png", "logo16_active.png",
    "logo32.png", "logo32_active.png",
    "logo48.png", "logo48_active.png",
    "logo128.png", "logo128_active.png",
    "logo192.png", "logo192_active.png",
]


def is_brand_blue(r, g, b):
    """上游品牌蓝 #009DF1 的判定：蓝通道高、显著高于红、绿为中高。"""
    return b > 120 and b - r > 40 and g > 60


def remap(path):
    im = Image.open(path).convert("RGBA")
    px = im.load()
    w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0 or not is_brand_blue(r, g, b):
                continue
            t = min(1.0, max(0.0, (r + g + b) / 765))
            k = 0.72 + 0.42 * min(1.0, max(0.0, (t - 0.25) / 0.45))
            px[x, y] = (
                min(255, int(DST_RGB[0] * k)),
                min(255, int(DST_RGB[1] * k)),
                min(255, int(DST_RGB[2] * k)),
                a,
            )
    return im


os.makedirs(DST, exist_ok=True)
for name in ICONS:
    src = os.path.join(SRC, name)
    if not os.path.exists(src):
        print("SKIP", name)
        continue
    out = remap(src).convert("RGBA")
    out.save(os.path.join(DST, name), "PNG", optimize=True)
    print("OK  ", name)

print("\n输出目录:", os.path.abspath(DST))
