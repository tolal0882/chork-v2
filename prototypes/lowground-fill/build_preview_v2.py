"""Animated, self-contained preview for fill_v2.py. No network needed when opened.

The water is drawn live on the GPU (WebGL) from two small data images:
when each pixel floods, and how deep it is at each timeline step. That lets the
page show water flowing outward along streets, a moving surface that bends the
map beneath it, light glints, rain ripples and a bright edge where water advances.
The page itself is preview_anim_template.html; this script fills in the data.

Run: uv run --no-project --with pillow --with numpy --with scipy python build_preview_v2.py
     -> preview_v2.html
"""
import base64
import io
import json
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
D = HERE / "data"
SCALE = 0.75  # shrink images to keep the file light


def b64(img: Image.Image, fmt: str, **kw) -> str:
    buf = io.BytesIO()
    img.save(buf, format=fmt, **kw)
    return base64.b64encode(buf.getvalue()).decode()


# Chrok "Midnight Monsoon" colours, copied from frontend/src/lib/map/customStyle.ts (dark theme).
NIGHT = {
    "background": "#0C1728", "buildingFill": "#132136", "buildingOutline": "#1C2F4B",
    "roads": {  # class: (fill, casing, width in metres)
        "motorway": ("#314B73", "#060D18", 20), "trunk": ("#314B73", "#060D18", 20),
        "primary": ("#283E61", "#070F1C", 18), "secondary": ("#203351", "#08111F", 14),
        "tertiary": ("#203351", "#08111F", 11), "minor": ("#192942", "#0A1424", 8),
        "service": ("#142238", "#0B1526", 5), "path": ("#1D304D", None, 2), "track": ("#1D304D", None, 2),
    },
}
ZOOM = 17


def world_px(lat, lng):
    import math
    n = 256 * 2**ZOOM
    s_ = math.sin(math.radians(lat))
    return (lng + 180) / 360 * n, (0.5 - math.log((1 + s_) / (1 - s_)) / (4 * math.pi)) * n


def night_basemap(meta) -> Image.Image:
    """Draw roads and buildings from the downloaded OSM data in the app's night colours."""
    import math
    from PIL import ImageDraw
    x0, y0, W, H = meta["x0"], meta["y0"], meta["w"], meta["h"]
    mpp = 156543.03392 * math.cos(math.radians(11.564)) / 2**ZOOM
    img = Image.new("RGB", (W, H), NIGHT["background"])
    d = ImageDraw.Draw(img)
    els = json.loads((D / "osm" / "depo_osm.json").read_text())["elements"]

    def pts(e):
        return [(world_px(g["lat"], g["lon"])[0] - x0, world_px(g["lat"], g["lon"])[1] - y0) for g in e["geometry"]]

    for e in els:
        if "building" in e["tags"] and len(e["geometry"]) >= 3:
            d.polygon(pts(e), fill=NIGHT["buildingFill"], outline=NIGHT["buildingOutline"])
    order = ["path", "track", "service", "minor", "tertiary", "secondary", "primary", "trunk", "motorway"]
    roads = [e for e in els if e["tags"].get("highway") in NIGHT["roads"]]
    roads.sort(key=lambda e: order.index(e["tags"]["highway"]))
    for casing_pass in (True, False):
        for e in roads:
            fill, casing, wm = NIGHT["roads"][e["tags"]["highway"]]
            wpx = max(1, round(wm / mpp))
            if casing_pass:
                if casing:
                    d.line(pts(e), fill=casing, width=wpx + 3, joint="curve")
            else:
                d.line(pts(e), fill=fill, width=wpx, joint="curve")
    return img


def night_overlay(day: Image.Image) -> Image.Image:
    """Recolour a day overlay for a navy map: deeper water glows brighter, not darker.

    fill_v2.py encodes depth in alpha (95 + 140 * t), so t can be read back from it.
    """
    import numpy as np
    a = np.asarray(day)[..., 3].astype("float64")
    wet = a > 0
    t = np.clip((a - 95) / 140, 0, 1)
    shallow, deep = np.array([38, 92, 178]), np.array([120, 200, 255])
    rgb = shallow[None, None, :] * (1 - t[..., None]) + deep[None, None, :] * t[..., None]
    out = np.zeros(a.shape + (4,), "uint8")
    out[..., :3] = rgb.astype("uint8")
    out[..., 3] = np.where(wet, 120 + 120 * t, 0).astype("uint8")
    return Image.fromarray(out, "RGBA")




# ---------- flow timing: when does each pixel first get wet? ----------
#
# The page animates a continuous time T from -1 (before the rain) to 4 (+60 min).
# Pixels wet at step k start flooding during (k-1, k]. Inside each new band the
# water arrives in order of distance from the water that was already there, so
# the edge creeps outward along the streets instead of fading in everywhere.
# Step 0's water appears deepest-first during (-1, 0].
ARRIVAL_MIN, ARRIVAL_MAX = -1.0, 4.2  # 4.2 = "never floods" (T never gets there)


def flood_fields(alphas: list) -> tuple:
    import numpy as np
    from scipy import ndimage

    wet = [a > 0 for a in alphas]
    depth = [np.clip((a - 95) / 140, 0, 1) * (a > 0) for a in alphas]  # fill_v2 put depth in alpha
    arrival = np.full(alphas[0].shape, ARRIVAL_MAX)
    arrival[wet[0]] = -1 + 0.95 * (1 - depth[0][wet[0]]) ** 1.3
    for k in range(1, 5):
        new = wet[k] & ~wet[k - 1]
        if not new.any():
            continue
        dist = ndimage.distance_transform_edt(~wet[k - 1])
        far = max(1.0, float(np.percentile(dist[new], 97)))
        arrival[new] = (k - 1) + 0.97 * np.clip(dist[new] / far, 0, 1) ** 0.85
    return arrival, depth


def to_channel(arr, lo, hi, size):
    import numpy as np
    v = np.clip((arr - lo) / (hi - lo), 0, 1)
    return Image.fromarray((v * 255).round().astype("uint8"), "L").resize(size, Image.BILINEAR)


if __name__ == "__main__":
    import numpy as np

    meta = json.loads((D / "v2_bounds.json").read_text())
    w, h = round(meta["w"] * SCALE), round(meta["h"] * SCALE)
    base = Image.open(D / "v2_basemap.jpg").resize((w, h), Image.LANCZOS)
    night_full = night_basemap(meta)
    night_full.save(D / "v2_basemap_night.jpg", quality=88)
    night = night_full.resize((w, h), Image.LANCZOS)

    alphas = [np.asarray(Image.open(D / f"v2_depth_step{i}.png").convert("RGBA"))[..., 3].astype("float64") for i in range(5)]
    arrival, depth = flood_fields(alphas)
    # Two RGB textures, no alpha (browsers premultiply alpha, which would corrupt the data):
    #   A = arrival time, depth at Now, depth at +15;  B = depth at +30, +45, +60.
    tex_a = Image.merge("RGB", [to_channel(arrival, ARRIVAL_MIN, ARRIVAL_MAX, (w, h)),
                                to_channel(depth[0], 0, 1, (w, h)), to_channel(depth[1], 0, 1, (w, h))])
    tex_b = Image.merge("RGB", [to_channel(depth[2], 0, 1, (w, h)), to_channel(depth[3], 0, 1, (w, h)),
                                to_channel(depth[4], 0, 1, (w, h))])
    sx, sy = (v * SCALE for v in meta["seed_px"])
    ax, ay = (v * SCALE for v in meta["app_px"])

    page = (HERE / "preview_anim_template.html").read_text()
    for key, val in {
        "__W__": str(w), "__H__": str(h),
        "__BASE_DAY__": b64(base, "JPEG", quality=84),
        "__BASE_NIGHT__": b64(night, "JPEG", quality=86),
        "__TEX_A__": b64(tex_a, "PNG", optimize=True),
        "__TEX_B__": b64(tex_b, "PNG", optimize=True),
        "__SX__": f"{sx:.1f}", "__SY__": f"{sy:.1f}", "__AX__": f"{ax:.1f}", "__AY__": f"{ay:.1f}",
        "__ARR_MIN__": str(ARRIVAL_MIN), "__ARR_MAX__": str(ARRIVAL_MAX),
    }.items():
        page = page.replace(key, val)
    (HERE / "preview_v2.html").write_text(page)
    print(f"{w}x{h}, {len(page) // 1024} KB")
