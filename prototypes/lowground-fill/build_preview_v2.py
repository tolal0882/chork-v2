"""Self-contained preview for fill_v2.py: street map + 5 depth overlays, no network needed.

Run: uv run --no-project --with pillow python build_preview_v2.py   -> preview_v2.html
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


meta = json.loads((D / "v2_bounds.json").read_text())
w, h = round(meta["w"] * SCALE), round(meta["h"] * SCALE)
base = Image.open(D / "v2_basemap.jpg").resize((w, h), Image.LANCZOS)
night_full = night_basemap(meta)
night_full.save(D / "v2_basemap_night.jpg", quality=88)
night = night_full.resize((w, h), Image.LANCZOS)
day_full = [Image.open(D / f"v2_depth_step{i}.png") for i in range(5)]
layers = [l.resize((w, h), Image.LANCZOS) for l in day_full]
night_layers = [night_overlay(l).resize((w, h), Image.LANCZOS) for l in day_full]
# Quick-look sheet of night mode at +30 and +60 for checking without a browser.
sheet = Image.new("RGB", (w * 2 + 10, h), "black")
for k, i in enumerate((2, 4)):
    sheet.paste(Image.alpha_composite(night.convert("RGBA"), night_layers[i]).convert("RGB"), (k * (w + 10), 0))
sheet.resize((sheet.width // 2, sheet.height // 2), Image.LANCZOS).save(D / "v2_night_check.png")
sx, sy = (v * SCALE for v in meta["seed_px"])
ax, ay = (v * SCALE for v in meta["app_px"])

imgs = "\n".join(
    f'<img class="w day" data-step="{i}" alt="" src="data:image/png;base64,{b64(l, "PNG", optimize=True)}">'
    for i, l in enumerate(layers)
) + "\n" + "\n".join(
    f'<img class="w night" data-step="{i}" alt="" src="data:image/png;base64,{b64(l, "PNG", optimize=True)}">'
    for i, l in enumerate(night_layers)
)
html = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Prototype v2: street-level flood shape, Phsar Depot</title>
<style>
body{{margin:0;font-family:system-ui,sans-serif;background:var(--bg);color:var(--ink);transition:background .25s,color .25s;
  --bg:#f4f5f7;--ink:#1c2330;--mute:#5a6474;--card:#fff;--edge:#0001}}
body.dark{{--bg:#060D18;--ink:#E4ECF9;--mute:#A7BCD9;--card:#0F1C31;--edge:#1C2F4B}}
body.dark .day, body:not(.dark) .night{{display:none !important}}
.wrap{{max-width:{w}px;margin:0 auto;padding:16px}}
h1{{font-size:17px;margin:0 0 4px}}
p{{margin:0 0 12px;font-size:13px;color:var(--mute);line-height:1.45}}
.map{{position:relative;width:100%;aspect-ratio:{w}/{h};border-radius:12px;overflow:hidden;box-shadow:0 2px 12px #0002}}
.map img,.map svg{{position:absolute;inset:0;width:100%;height:100%}}
.w{{display:none}}
.ctrl{{position:sticky;top:8px;z-index:5;margin-bottom:12px;background:var(--card);border-radius:12px;padding:12px 14px;box-shadow:0 2px 10px #0003;border:1px solid var(--edge)}}
.top{{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:6px}}
.seg{{display:inline-flex;border:1px solid var(--edge);border-radius:999px;padding:2px;background:var(--bg)}}
.seg button{{border:0;background:none;color:var(--mute);font:600 12px system-ui;padding:5px 12px;border-radius:999px;cursor:pointer}}
.seg button[aria-pressed=true]{{background:#2F6FD0;color:#fff}}
input[type=range]{{width:100%}}
.ticks{{display:flex;justify-content:space-between;font-size:11px;color:var(--mute)}}
.row{{display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:13px;gap:12px;flex-wrap:wrap}}
.key{{display:flex;gap:14px;font-size:12px;color:var(--mute);align-items:center}}
.dot{{display:inline-block;width:11px;height:11px;border-radius:50%;vertical-align:-1px;margin-right:4px}}
small{{display:block;margin-top:10px;font-size:11px;color:var(--mute);opacity:.8}}
</style></head><body><div class="wrap">
<h1>Prototype v2: street-level flood shape · Phsar Depot</h1>
<p>Water runs along streets first, buildings stay dry, and it grows in patches from the market.
Darker blue means deeper. The colours are only for this preview; the shape is what's being tested.</p>
<div class="ctrl">
<div class="top"><b id="info"></b>
<span class="seg" role="group" aria-label="Map theme"><button id="dayBtn" type="button">Day</button><button id="nightBtn" type="button">Night</button></span></div>
<input id="step" type="range" min="0" max="4" value="2" aria-label="Timeline step">
<div class="ticks"><span>Now</span><span>+15</span><span>+30</span><span>+45</span><span>+60</span></div>
<div class="row">
<span class="key"><span><span class="dot" style="background:#dc3232"></span>Phsar Depot (OSM)</span>
<span><span class="dot" style="border:3px solid #dc3232;width:6px;height:6px"></span>App's current point</span></span></div>

</div>
<div class="map">
<img class="day" alt="Street map around Phsar Depot" src="data:image/jpeg;base64,{b64(base, "JPEG", quality=82)}">
<img class="night" alt="Night map around Phsar Depot" src="data:image/jpeg;base64,{b64(night, "JPEG", quality=85)}">
{imgs}
<svg viewBox="0 0 {w} {h}" preserveAspectRatio="none">
<circle cx="{ax:.1f}" cy="{ay:.1f}" r="7" fill="none" stroke="#ff4d4d" stroke-width="3"/>
<circle cx="{sx:.1f}" cy="{sy:.1f}" r="7" fill="#ff4d4d" stroke="#fff" stroke-width="2"/>
</svg>
</div>
<small>Day map © OpenStreetMap contributors · Buildings/roads: OpenStreetMap via OpenFreeMap · Elevation: Copernicus GLO-30 · Night map drawn in Chrok Midnight Monsoon colours (no labels)</small>
</div>
<script>
const step = document.getElementById('step'), info = document.getElementById('info'),
      dayBtn = document.getElementById('dayBtn'), nightBtn = document.getElementById('nightBtn');
function apply() {{
  const s = +step.value;
  document.querySelectorAll('.w').forEach(el => el.style.display = +el.dataset.step === s ? 'block' : 'none');
  info.textContent = (s ? '+' + s * 15 + ' min' : 'Now') + ' · flood forecast';
}}
function setTheme(dark) {{
  document.body.classList.toggle('dark', dark);
  dayBtn.setAttribute('aria-pressed', String(!dark));
  nightBtn.setAttribute('aria-pressed', String(dark));
}}
dayBtn.onclick = () => setTheme(false);
nightBtn.onclick = () => setTheme(true);
step.oninput = apply;
setTheme(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
apply();
</script></body></html>"""
(HERE / "preview_v2.html").write_text(html)
print(f"{w}x{h}, {len(html) // 1024} KB")
