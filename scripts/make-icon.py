"""Near Client app icon generator (Pillow + numpy).
Draws the orbit-N mark: dusk tile, ember orbit with a beacon dot, ivory N.
Run:  python scripts/make-icon.py
Outputs build/icon.png, build/icon.ico and .tmp/icon-sheet.png
"""
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
import os, math

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TMP = os.path.join(ROOT, ".tmp")
os.makedirs(TMP, exist_ok=True)

OUT = 1024
S = 4
N = OUT * S
K = N / 512.0  # design coordinate (512 box) -> supersampled pixels


def lerp(a, b, t):
    return a + (b - a) * t


def colorize_mask(mask, rgb, alpha=1.0):
    """Turn an L mask at size N into an RGBA layer filled with a colour."""
    arr = np.asarray(mask, dtype=np.float32) / 255.0
    h, w = arr.shape
    out = np.zeros((h, w, 4), dtype=np.uint8)
    out[..., 0], out[..., 1], out[..., 2] = rgb
    out[..., 3] = np.clip(arr * 255.0 * alpha, 0, 255).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def gradient_layer(mask, color_at, alpha=1.0):
    """mask: L at N; color_at(x,y)->(r,g,b) receives normalised coords."""
    arr = np.asarray(mask, dtype=np.float32) / 255.0
    ys, xs = np.mgrid[0:N, 0:N].astype(np.float32)
    xs /= (N - 1)
    ys /= (N - 1)
    cols = color_at(xs, ys)
    out = np.zeros((N, N, 4), dtype=np.uint8)
    out[..., 0] = np.clip(cols[..., 0], 0, 255).astype(np.uint8)
    out[..., 1] = np.clip(cols[..., 1], 0, 255).astype(np.uint8)
    out[..., 2] = np.clip(cols[..., 2], 0, 255).astype(np.uint8)
    out[..., 3] = np.clip(arr * 255.0 * alpha, 0, 255).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def make_background():
    """Smooth gradient tile at 1024 px."""
    yy, xx = np.mgrid[0:OUT, 0:OUT].astype(np.float32) / (OUT - 1)
    t = np.clip(xx * 0.55 + yy * 0.45, 0, 1)
    c0 = np.array([40, 28, 61], dtype=np.float32)
    c1 = np.array([21, 17, 33], dtype=np.float32)
    c2 = np.array([9, 8, 16], dtype=np.float32)
    a = np.clip(t / 0.46, 0, 1)[..., None]
    b = np.clip((t - 0.46) / 0.54, 0, 1)[..., None]
    col = np.where(t[..., None] <= 0.46, lerp(c0, c1, a), lerp(c1, c2, b))

    def glow(cx, cy, radius, color, stops):
        d = np.clip(np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) / radius, 0, 1)
        al = np.interp(d, [p for p, _ in stops], [v for _, v in stops]).astype(np.float32)
        return color, al

    for cx, cy, rad, color, stops in [
        (0.19, 0.88, 0.68, np.array([255, 122, 69], dtype=np.float32), [(0, 0.42), (0.52, 0.14), (1, 0.0)]),
        (0.82, 0.12, 0.70, np.array([124, 92, 255], dtype=np.float32), [(0, 0.40), (0.50, 0.12), (1, 0.0)]),
    ]:
        c, al = glow(cx, cy, rad, color, stops)
        col = col + (c[None, None, :] - col) * al[..., None] * 0.94
    arr = np.clip(col, 0, 255).astype(np.uint8)
    return Image.fromarray(arr, "RGB").convert("RGBA")


def draw_polyline_mask(points, width):
    """Round-capped, round-joined polyline mask at N."""
    m = Image.new("L", (N, N), 0)
    d = ImageDraw.Draw(m)
    pts = [(x * K, y * K) for x, y in points]
    d.line(pts, fill=255, width=int(round(width * K)), joint="curve")
    r = width * K / 2.0
    for x, y in pts:
        d.ellipse((x - r, y - r, x + r, y + r), fill=255)
    return m


def arc_mask(cx, cy, radius, width, start, end):
    m = Image.new("L", (N, N), 0)
    d = ImageDraw.Draw(m)
    outer = (radius + width / 2.0) * K
    box = (cx * K - outer, cy * K - outer, cx * K + outer, cy * K + outer)
    d.arc(box, start=start, end=end, fill=255, width=int(round(width * K)))
    cap = width * K / 2.0
    for ang in (start, end):
        a = math.radians(ang)
        px = (cx + radius * math.cos(a)) * K
        py = (cy + radius * math.sin(a)) * K
        d.ellipse((px - cap, py - cap, px + cap, py + cap), fill=255)
    return m


def main():
    base = make_background()
    vec = Image.new("RGBA", (N, N), (0, 0, 0, 0))

    # far orbit arcs
    for (cx, cy, r, w, a0, a1, col, op) in [
        (256, 256, 180, 8, 210, 250, (167, 139, 250), 0.45),
        (256, 256, 186, 7, 20, 55, (255, 196, 125), 0.40),
    ]:
        m = arc_mask(cx, cy, r, w, a0, a1)
        vec.alpha_composite(colorize_mask(m, col, op))

    # main orbit: gradient gold -> ember
    ring = arc_mask(256, 256, 144, 24, -12, 288)
    p1 = np.array([392.0, 140.0]) / 512.0
    p2 = np.array([122.0, 404.0]) / 512.0
    dv = p2 - p1
    denom = float(dv @ dv)

    def orbit_color(xs, ys):
        t = np.clip(((xs - p1[0]) * dv[0] + (ys - p1[1]) * dv[1]) / denom, 0, 1)
        c_a = np.array([255, 211, 143], dtype=np.float32)
        c_b = np.array([255, 154, 90], dtype=np.float32)
        c_c = np.array([255, 104, 50], dtype=np.float32)
        u = np.clip(t / 0.48, 0, 1)[..., None]
        v = np.clip((t - 0.48) / 0.52, 0, 1)[..., None]
        return np.where(t[..., None] <= 0.48, lerp(c_a, c_b, u), lerp(c_b, c_c, v))

    vec.alpha_composite(gradient_layer(ring, orbit_color))

    # beacon glow + bead (design centre 363,160)
    bx, by = 363 * K, 160 * K
    glow = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gr = 46 * K
    gd.ellipse((bx - gr, by - gr, bx + gr, by + gr), fill=(255, 138, 70, 120))
    glow = glow.filter(ImageFilter.GaussianBlur(20 * K))
    vec.alpha_composite(glow)

    bead_r = 20 * K
    bead_mask = Image.new("L", (N, N), 0)
    ImageDraw.Draw(bead_mask).ellipse((bx - bead_r, by - bead_r, bx + bead_r, by + bead_r), fill=255)

    def bead_color(xs, ys):
        dx = xs - 363 / 512.0
        dy = ys - 160 / 512.0
        d = np.clip(np.sqrt(dx * dx + dy * dy) / (20 / 512.0), 0, 1)
        c_a = np.array([255, 251, 240], dtype=np.float32)
        c_b = np.array([255, 213, 150], dtype=np.float32)
        c_c = np.array([255, 154, 77], dtype=np.float32)
        u = np.clip(d / 0.52, 0, 1)[..., None]
        v = np.clip((d - 0.52) / 0.48, 0, 1)[..., None]
        return np.where(d[..., None] <= 0.52, lerp(c_a, c_b, u), lerp(c_b, c_c, v))

    vec.alpha_composite(gradient_layer(bead_mask, bead_color))
    # dark rim around bead
    rim_mask = Image.new("L", (N, N), 0)
    rd = ImageDraw.Draw(rim_mask)
    rr = 20 * K
    rd.ellipse((bx - rr, by - rr, bx + rr, by + rr), outline=255, width=int(round(3 * K)))
    # keep only the outer half? simple subtle ring drawn under bead edge
    vec.alpha_composite(colorize_mask(rim_mask, (30, 16, 24), 0.42))

    # N shadow and glyph
    pts = [(182, 340), (182, 176), (330, 340), (330, 172)]
    shadow = Image.new("L", (N, N), 0)
    sd = ImageDraw.Draw(shadow)
    sp = [(x * K, (y + 10) * K) for x, y in pts]
    sd.line(sp, fill=255, width=int(round(48 * K)), joint="curve")
    sr = 48 * K / 2.0
    for x, y in sp:
        sd.ellipse((x - sr, y - sr, x + sr, y + sr), fill=255)
    shadow = shadow.filter(ImageFilter.GaussianBlur(4 * K))
    vec.alpha_composite(colorize_mask(shadow, (4, 3, 9), 0.5))

    glyph = draw_polyline_mask(pts, 48)

    def glyph_color(xs, ys):
        t = np.clip((ys - 146 / 512.0) / ((368 - 146) / 512.0), 0, 1)
        c_a = np.array([255, 251, 245], dtype=np.float32)
        c_b = np.array([255, 238, 219], dtype=np.float32)
        c_c = np.array([246, 211, 180], dtype=np.float32)
        u = np.clip(t / 0.55, 0, 1)[..., None]
        v = np.clip((t - 0.55) / 0.45, 0, 1)[..., None]
        return np.where(t[..., None] <= 0.55, lerp(c_a, c_b, u), lerp(c_b, c_c, v))

    vec.alpha_composite(gradient_layer(glyph, glyph_color))

    # inner rim
    rim = Image.new("L", (N, N), 0)
    ImageDraw.Draw(rim).rounded_rectangle((1.5 * K, 1.5 * K, N - 1.5 * K, N - 1.5 * K), radius=114.5 * K, outline=255, width=int(round(3 * K)))
    vec.alpha_composite(colorize_mask(rim, (255, 228, 205), 0.3))

    # downsample vectors, composite over background
    vec_small = vec.resize((OUT, OUT), Image.LANCZOS)
    icon = base.copy()
    icon.alpha_composite(vec_small)

    # rounded tile mask
    m = Image.new("L", (N, N), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, N - 1, N - 1), radius=116 * K, fill=255)
    m = m.resize((OUT, OUT), Image.LANCZOS)
    icon.putalpha(m)

    icon.save(os.path.join(ROOT, "build", "icon.png"), optimize=True)
    sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    icon.save(os.path.join(ROOT, "build", "icon.ico"), format="ICO", sizes=sizes)
    print("icon.png", os.path.getsize(os.path.join(ROOT, "build", "icon.png")), icon.size)
    print("icon.ico", os.path.getsize(os.path.join(ROOT, "build", "icon.ico")))

    # ---------- contact sheet ----------
    sheet = Image.new("RGBA", (1560, 1000), "#14121d")
    band = ImageDraw.Draw(sheet)
    band.rectangle((0, 330, 1560, 660), fill="#f2ede7")
    band.rectangle((0, 660, 1560, 1000), fill="#221d33")
    for bi, bg in enumerate(["#14121d", "#f2ede7", "#221d33"]):
        x = 44
        y = 44 + bi * 330
        for s in [256, 128, 64, 48, 32, 24, 16]:
            ic = icon.resize((s, s), Image.LANCZOS)
            if bg == "#f2ede7":
                sh = Image.new("RGBA", (s + 28, s + 28), (0, 0, 0, 0))
                ImageDraw.Draw(sh).rounded_rectangle((10, 12, s + 14, s + 16), radius=max(2, s // 5), fill=(25, 20, 35, 55))
                sh = sh.filter(ImageFilter.GaussianBlur(5))
                sheet.alpha_composite(sh, (x - 14, y - 14))
            sheet.alpha_composite(ic, (x, y))
            x += s + 38
    sheet.save(os.path.join(TMP, "icon-sheet.png"))

    # zoomed small sizes
    zoom = Image.new("RGBA", (1160, 420), "#14121d")
    zd = ImageDraw.Draw(zoom)
    zd.rectangle((0, 210, 1160, 420), fill="#f2ede7")
    for bi, bg in enumerate(["#14121d", "#f2ede7"]):
        x = 34
        for s in [32, 24, 16]:
            ic = icon.resize((s, s), Image.LANCZOS)
            big = ic.resize((s * 9, s * 9), Image.NEAREST)
            zoom.alpha_composite(big, (x, 24 + bi * 210))
            x += s * 9 + 40
    zoom.save(os.path.join(TMP, "icon-zoom.png"))
    print("sheets saved")


if __name__ == "__main__":
    main()
