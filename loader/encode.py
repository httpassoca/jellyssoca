"""Crop the rendered Lottie frames to the area the animation uses, make it square, and write an
animated WebP for the Jellyfin loader.  python encode.py <frames_dir> <out.webp> <size> <every_nth>"""
import sys
from pathlib import Path

from PIL import Image

src, out, size, step = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
frames = [Image.open(p).convert("RGBA") for p in sorted(Path(src).glob("f*.png"))]

# union bounding box over every frame, then a square around its centre
boxes = [f.getbbox() for f in frames if f.getbbox()]
l = min(b[0] for b in boxes); t = min(b[1] for b in boxes)
r = max(b[2] for b in boxes); btm = max(b[3] for b in boxes)
side = max(r - l, btm - t) + 8
cx, cy = (l + r) // 2, (t + btm) // 2
box = (cx - side // 2, cy - side // 2, cx - side // 2 + side, cy - side // 2 + side)

kept = frames[::step]
out_frames = [f.crop(box).resize((size, size), Image.LANCZOS) for f in kept]
duration = round(1000 / 30 * step)  # source is 30 fps
out_frames[0].save(out, save_all=True, append_images=out_frames[1:], duration=duration, loop=0,
                   lossless=False, quality=82, method=6, minimize_size=True, allow_mixed=True)
print(f"crop {box} -> {size}px, {len(out_frames)} frames @ {duration}ms, {Path(out).stat().st_size} bytes")
