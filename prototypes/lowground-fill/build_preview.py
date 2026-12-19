"""Build a self-contained preview: street map baked in as an image, water as SVG.

The first preview loaded MapLibre and map tiles from the internet, which
sandboxed viewers block. This one needs no network when opened.

Run:
  uv run --no-project --with pillow python build_preview.py
Outputs preview.html and data/depo_preview.png.
"""

import base64
import io
import json
import math
import urllib.request
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
GEOJSON = HERE / "data" / "depo_fill.geojson"
TILE_CACHE = HERE / "data" / "tiles"
OUT_HTML = HERE / "preview.html"
OUT_PNG = HERE / "data" / "depo_preview.png"

ZOOM = 16
PAD_DEG = 0.0015
SEED = (11.5665, 104.9055)
UA = "chrok-prototype/0.1 (one-off preview render)"


def world_px(lat: float, lng: float) -> tuple[float, float]:
    n = 256 * 2**ZOOM
    x = (lng + 180) / 360 * n
    s = math.sin(math.radians(lat))
    y = (0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * n
    return x, y


def tile(x: int, y: int) -> Image.Image:
    TILE_CACHE.mkdir(parents=True, exist_ok=True)
    path = TILE_CACHE / f"{ZOOM}_{x}_{y}.png"
    if not path.exists():
        req = urllib.request.Request(f"https://tile.openstreetmap.org/{ZOOM}/{x}/{y}.png", headers={"User-Agent": UA})
        path.write_bytes(urllib.request.urlopen(req, timeout=20).read())
    return Image.open(path).convert("RGB")


def main() -> None:
    data = json.loads(GEOJSON.read_text())
    lngs, lats = [], []
    for f in data["features"]:
        for lng, lat in f["geometry"]["coordinates"][0]:
            lngs.append(lng)
            lats.append(lat)
    x0, y0 = world_px(max(lats) + PAD_DEG, min(lngs) - PAD_DEG)
    x1, y1 = world_px(min(lats) - PAD_DEG, max(lngs) + PAD_DEG)

    tx0, ty0, tx1, ty1 = int(x0 // 256), int(y0 // 256), int(x1 // 256), int(y1 // 256)
    mosaic = Image.new("RGB", ((tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256))
    for tx in range(tx0, tx1 + 1):
        for ty in range(ty0, ty1 + 1):
            mosaic.paste(tile(tx, ty), ((tx - tx0) * 256, (ty - ty0) * 256))
    ox, oy = x0 - tx0 * 256, y0 - ty0 * 256
    base = mosaic.crop((int(ox), int(oy), int(ox + x1 - x0), int(oy + y1 - y0)))
    w, h = base.size

    def to_img(lng: float, lat: float) -> tuple[float, float]:
        x, y = world_px(lat, lng)
        return x - int(x0) , y - int(y0)

    # SVG paths per step, smallest last so it draws on top.
    feats = sorted(data["features"], key=lambda f: f["properties"]["step"])
    paths = []
    for f in feats:
        pts = [to_img(lng, lat) for lng, lat in f["geometry"]["coordinates"][0]]
        d = "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts) + " Z"
        paths.append((f["properties"], d, pts))

    # Static PNG with every step layered, for viewers that don't run scripts.
    png = base.convert("RGBA")
    for props, _, pts in reversed(paths):
        layer = Image.new("RGBA", png.size, (0, 0, 0, 0))
        ImageDraw.Draw(layer).polygon(pts, fill=(47, 111, 208, 60), outline=(27, 78, 155, 230))
        png = Image.alpha_composite(png, layer)
    sx, sy = to_img(SEED[1], SEED[0])
    ImageDraw.Draw(png).ellipse((sx - 6, sy - 6, sx + 6, sy + 6), fill=(220, 50, 50, 255), outline="white", width=2)
    png.convert("RGB").save(OUT_PNG)

    buf = io.BytesIO()
    base.save(buf, format="JPEG", quality=85)
    img_b64 = base64.b64encode(buf.getvalue()).decode()

    svg_paths = "\n".join(
        f'<path class="w" data-step="{p["step"]}" d="{d}"/>' for p, d, _ in reversed(paths)
    )
    areas = json.dumps({p["step"]: p["area_ha"] for p, _, _ in paths})
    html = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Prototype: low-ground flood shape, Phsar Depo</title>
<style>
body{{margin:0;font-family:system-ui,sans-serif;background:#f4f5f7;color:#1c2330}}
.wrap{{max-width:{w}px;margin:0 auto;padding:16px}}
h1{{font-size:17px;margin:0 0 4px}}
p{{margin:0 0 12px;font-size:13px;color:#5a6474}}
.map{{position:relative;width:100%;aspect-ratio:{w}/{h};border-radius:12px;overflow:hidden;box-shadow:0 2px 12px #0002}}
.map img,.map svg{{position:absolute;inset:0;width:100%;height:100%}}
.w{{fill:#2F6FD0;fill-opacity:.42;stroke:#1B4E9B;stroke-width:1.6;display:none}}
.all .w{{fill-opacity:.16}}
.ctrl{{margin-top:12px;background:#fff;border-radius:12px;padding:12px 14px;box-shadow:0 1px 6px #0001}}
input[type=range]{{width:100%}}
.ticks{{display:flex;justify-content:space-between;font-size:11px;color:#6b7482}}
.row{{display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:13px}}
small{{display:block;margin-top:10px;font-size:11px;color:#8a93a0}}
</style></head><body><div class="wrap">
<h1>Prototype: low-ground flood shape · Phsar Depo</h1>
<p>Water grows from Depo (red dot) into nearby low ground over the timeline. The colour is only for this preview; the shape is what's being tested.</p>
<div class="map" id="map">
<img alt="Street map around Phsar Depo" src="data:image/jpeg;base64,{img_b64}">
<svg viewBox="0 0 {w} {h}" preserveAspectRatio="none">
{svg_paths}
<circle cx="{sx:.1f}" cy="{sy:.1f}" r="6" fill="#dc3232" stroke="#fff" stroke-width="2"/>
</svg>
</div>
<div class="ctrl">
<input id="step" type="range" min="0" max="4" value="4" aria-label="Timeline step">
<div class="ticks"><span>Now</span><span>+15</span><span>+30</span><span>+45</span><span>+60</span></div>
<div class="row"><span id="info"></span><label><input id="all" type="checkbox"> Show all steps</label></div>
<small>Map © OpenStreetMap contributors · Elevation: Copernicus GLO-30</small>
</div>
</div>
<script>
const AREAS = {areas};
const step = document.getElementById('step'), all = document.getElementById('all'),
      info = document.getElementById('info'), map = document.getElementById('map');
function apply() {{
  const s = +step.value;
  map.classList.toggle('all', all.checked);
  document.querySelectorAll('.w').forEach(p => {{
    const k = +p.dataset.step;
    p.style.display = (all.checked ? k <= s : k === s) ? 'inline' : 'none';
  }});
  info.textContent = (s ? '+' + s * 15 + ' min' : 'Now') + ' · ' + AREAS[s] + ' ha of water';
}}
step.oninput = apply; all.onchange = apply; apply();
</script>
</body></html>
"""
    OUT_HTML.write_text(html)
    print(f"map {w}x{h}px, {(tx1 - tx0 + 1) * (ty1 - ty0 + 1)} tiles, html {len(html) // 1024} KB")


if __name__ == "__main__":
    main()
