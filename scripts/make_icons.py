"""Vẽ biểu tượng app (mặt trời trên mặt nước) chỉ bằng thư viện có sẵn của Python."""
import math
import struct
import zlib
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "public" / "icons"
WATER, DEEP, SUN, PANEL = (11, 70, 80), (8, 52, 60), (245, 184, 31), (243, 251, 250)


def color(x, y):
    """x, y từ 0 đến 1. Hình chính nằm trong vùng an toàn của icon Android."""
    if y < 0.56 and math.hypot(x - 0.5, y - 0.45) < 0.19:
        return SUN
    if y >= 0.56:
        for base in (0.62, 0.71):
            if abs(y - base - 0.012 * math.sin(x * 22)) < 0.017 and 0.24 < x < 0.76:
                return PANEL
        return DEEP
    return WATER


def png(size):
    rows = bytearray()
    for j in range(size):
        rows.append(0)
        for i in range(size):
            px = [color((i + a) / size, (j + b) / size) for a in (0.25, 0.75) for b in (0.25, 0.75)]
            rows += bytes(sum(p[c] for p in px) // 4 for c in range(3))

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))

    head = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", head) + chunk(b"IDAT", zlib.compress(bytes(rows), 9)) + chunk(b"IEND", b"")


OUT.mkdir(parents=True, exist_ok=True)
for s in (192, 512):
    (OUT / f"icon-{s}.png").write_bytes(png(s))
