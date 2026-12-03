"""
Generator PowerPoint Eksekutif (100% Native Editable & Interaktif)
Infografis Detail Mitra Makloon Pengolahan GKP 2026 per Wilayah
Perum BULOG Kantor Cabang Bojonegoro

Fitur utama:
- 13 Slide 16:9 Widescreen bergaya korporat Perum BULOG
- 7 Variasi Native PowerPoint Charts (Doughnut, Clustered Column, Horizontal Bar,
  100% Stacked Bar, XY Scatter, Line with Markers, Pie) — semua bisa diklik & Edit Data!
- 5 Peta Interaktif: basemap asli CartoDB Voyager + setiap pin Mitra & Gudang adalah
  Native PowerPoint Vector Shape (bisa diklik, digeser, diedit) + Hyperlink Google Maps!
- Navigasi interaktif antar-slide (klik Kartu Wilayah / tombol navigasi langsung loncat slide)
"""

import json
import math
import os
import sqlite3
import urllib.request
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw
from pptx import Presentation
from pptx.chart.data import CategoryChartData, XyChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE, XL_LABEL_POSITION, XL_LEGEND_POSITION
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.oxml.xmlchemy import OxmlElement
from pptx.util import Inches, Pt

ROOT = Path(__file__).resolve().parent.parent
SCRATCH_DIR = Path(r"C:\Users\Sulthon Arif I\.gemini\antigravity\brain\e979338f-c3e4-473f-b551-77ec9a4daaed\scratch")
DATA_JSON = SCRATCH_DIR / "regional_data.json"
TILE_CACHE = SCRATCH_DIR / "tiles"
MAP_OUT_DIR = SCRATCH_DIR / "maps"
LOGO_PATH = ROOT / "public" / "bulog-logo.png"
OUTPUT_PPTX = ROOT / "Infografis_Mitra_Makloon_Per_Wilayah_2026.pptx"

TILE_CACHE.mkdir(parents=True, exist_ok=True)
MAP_OUT_DIR.mkdir(parents=True, exist_ok=True)

# Corporate BULOG Color Palette
C_NAVY = RGBColor(0x0C, 0x26, 0x47)
C_BLUE = RGBColor(0x18, 0x4E, 0x8E)
C_BLUE_SOFT = RGBColor(0xED, 0xF4, 0xFC)
C_GREEN = RGBColor(0x1B, 0x7A, 0x44)
C_GREEN_SOFT = RGBColor(0xEA, 0xF6, 0xEF)
C_GOLD = RGBColor(0xD9, 0x8A, 0x0B)
C_GOLD_BRIGHT = RGBColor(0xEF, 0xA2, 0x24)
C_GOLD_SOFT = RGBColor(0xFF, 0xF6, 0xE3)
C_PURPLE = RGBColor(0x6B, 0x4C, 0x9A)
C_PURPLE_SOFT = RGBColor(0xF3, 0xEF, 0xFA)
C_AZURE = RGBColor(0x4D, 0x8E, 0xCC)
C_CHAF = RGBColor(0xCB, 0xD8, 0xE6)
C_BG = RGBColor(0xF3, 0xF6, 0xFA)
C_WHITE = RGBColor(0xFF, 0xFF, 0xFF)
C_BORDER = RGBColor(0xD6, 0xE2, 0xF0)
C_INK = RGBColor(0x0E, 0x29, 0x4B)
C_TEXT = RGBColor(0x28, 0x3F, 0x5A)
C_MUTED = RGBColor(0x5E, 0x79, 0x97)
C_RED = RGBColor(0xC0, 0x39, 0x2B)
C_ROW_ALT = RGBColor(0xF7, 0xFA, 0xFE)

REGION_STYLE = {
    "Bojonegoro": {"color": C_BLUE, "soft": C_BLUE_SOFT, "hex": "#184E8E", "short": "BJN"},
    "Lamongan": {"color": C_GREEN, "soft": C_GREEN_SOFT, "hex": "#1B7A44", "short": "LMG"},
    "Tuban": {"color": C_GOLD, "soft": C_GOLD_SOFT, "hex": "#D98A0B", "short": "TBN"},
    "Luar Wilayah": {"color": C_PURPLE, "soft": C_PURPLE_SOFT, "hex": "#6B4C9A", "short": "LUAR"},
}

FONT_MAIN = "Segoe UI"


# ---------------------------------------------------------------------------
# Formatting helpers
# ---------------------------------------------------------------------------
def fmt_id(val, decimals=0):
    if val is None:
        return "—"
    s = f"{float(val):,.{decimals}f}"
    return s.replace(",", "_").replace(".", ",").replace("_", ".")


def fmt_ton(kg, decimals=0):
    if kg is None:
        return "—"
    return fmt_id(float(kg) / 1000.0, decimals)


def fmt_pct(val, decimals=2):
    if val is None:
        return "—"
    return fmt_id(val, decimals) + "%"


def short_name(name, limit=28):
    s = str(name or "").strip()
    if len(s) <= limit:
        return s
    return s[: limit - 1].rstrip() + "…"


# ---------------------------------------------------------------------------
# Web Mercator Basemap Stitcher (CartoDB Voyager -> fallback OSM)
# ---------------------------------------------------------------------------
def latlng_to_world_px(lat, lng, zoom):
    n = 256.0 * (2 ** zoom)
    lat = max(-85.05112878, min(85.05112878, lat))
    rad = math.radians(lat)
    wx = (lng + 180.0) / 360.0 * n
    wy = (1.0 - math.log(math.tan(rad) + 1.0 / math.cos(rad)) / math.pi) / 2.0 * n
    return wx, wy


def fetch_tile(z, x, y):
    cache_file = TILE_CACHE / f"esri_{z}_{x}_{y}.png"
    if cache_file.exists() and cache_file.stat().st_size > 200:
        return Image.open(cache_file).convert("RGBA")
    urls = [
        f"https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
        f"https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    ]
    for url in urls:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "GKP-Monitor-BULOG/2.0"})
            with urllib.request.urlopen(req, timeout=12) as resp:
                data = resp.read()
                img = Image.open(BytesIO(data)).convert("RGBA")
                cache_file.write_bytes(data)
                return img
        except Exception:
            continue
    # Clean fallback tile if offline
    img = Image.new("RGBA", (256, 256), (235, 241, 248, 255))
    draw = ImageDraw.Draw(img)
    for step in range(0, 256, 32):
        draw.line([(step, 0), (step, 256)], fill=(218, 228, 240, 255), width=1)
        draw.line([(0, step), (256, step)], fill=(218, 228, 240, 255), width=1)
    return img


def build_basemap(points, width_in, height_in, name_slug, min_zoom=8, max_zoom=12):
    """
    Stitches CartoDB Voyager tiles to exact aspect ratio of the PowerPoint map box,
    returning (png_path, projected_pin_positions_in_relative_uv).
    """
    dpi = 160
    px_w = max(480, int(round(width_in * dpi)))
    px_h = max(320, int(round(height_in * dpi)))

    lats = [p["lat"] for p in points]
    lngs = [p["lng"] for p in points]

    # Pick highest zoom where all points fit within 76% of the box
    chosen_z = min_zoom
    for z in range(max_zoom, min_zoom - 1, -1):
        wxs, wys = zip(*(latlng_to_world_px(lat, lng, z) for lat, lng in zip(lats, lngs)))
        span_x = max(wxs) - min(wxs)
        span_y = max(wys) - min(wys)
        if span_x <= px_w * 0.76 and span_y <= px_h * 0.76:
            chosen_z = z
            break

    wxs, wys = zip(*(latlng_to_world_px(lat, lng, chosen_z) for lat, lng in zip(lats, lngs)))
    cx = (min(wxs) + max(wxs)) / 2.0
    cy = (min(wys) + max(wys)) / 2.0
    origin_x = cx - px_w / 2.0
    origin_y = cy - px_h / 2.0

    tx_min = int(math.floor(origin_x / 256.0))
    tx_max = int(math.floor((origin_x + px_w) / 256.0))
    ty_min = int(math.floor(origin_y / 256.0))
    ty_max = int(math.floor((origin_y + px_h) / 256.0))

    canvas = Image.new("RGBA", ((tx_max - tx_min + 1) * 256, (ty_max - ty_min + 1) * 256), (236, 242, 248, 255))
    max_t = 2 ** chosen_z
    for tx in range(tx_min, tx_max + 1):
        for ty in range(ty_min, ty_max + 1):
            if ty < 0 or ty >= max_t:
                continue
            tile = fetch_tile(chosen_z, tx % max_t, ty)
            canvas.paste(tile, ((tx - tx_min) * 256, (ty - ty_min) * 256))

    crop_x = int(round(origin_x - tx_min * 256))
    crop_y = int(round(origin_y - ty_min * 256))
    cropped = canvas.crop((crop_x, crop_y, crop_x + px_w, crop_y + px_h))

    # Add crisp subtle border & attribution pill
    draw = ImageDraw.Draw(cropped)
    draw.rectangle([0, 0, px_w - 1, px_h - 1], outline=(198, 214, 232, 255), width=2)
    out_path = MAP_OUT_DIR / f"map_{name_slug}.png"
    cropped.convert("RGB").save(out_path, "PNG", optimize=True)

    # Project each point into normalized (u, v) in [0..1]
    projected = []
    for p in points:
        wx, wy = latlng_to_world_px(p["lat"], p["lng"], chosen_z)
        u = (wx - origin_x) / px_w
        v = (wy - origin_y) / px_h
        projected.append({**p, "u": u, "v": v})
    return out_path, projected, chosen_z


def resolve_pin_overlaps(pins, map_w_in, map_h_in, min_dist_in=0.22):
    """Gentle spring separation so overlapping pins remain individually clickable & legible."""
    coords = [[p["u"] * map_w_in, p["v"] * map_h_in] for p in pins]
    n = len(coords)
    for _ in range(28):
        moved = False
        for i in range(n):
            for j in range(i + 1, n):
                dx = coords[j][0] - coords[i][0]
                dy = coords[j][1] - coords[i][1]
                dist = math.hypot(dx, dy)
                if dist < min_dist_in:
                    if dist < 1e-5:
                        angle = (i * 1.7 + j * 2.3) % (2 * math.pi)
                        dx, dy = math.cos(angle) * 0.01, math.sin(angle) * 0.01
                        dist = 0.01
                    push = (min_dist_in - dist) * 0.52
                    ux, uy = dx / dist, dy / dist
                    coords[i][0] -= ux * push
                    coords[i][1] -= uy * push
                    coords[j][0] += ux * push
                    coords[j][1] += uy * push
                    moved = True
        for k in range(n):
            coords[k][0] = max(0.18, min(map_w_in - 0.18, coords[k][0]))
            coords[k][1] = max(0.18, min(map_h_in - 0.24, coords[k][1]))
        if not moved:
            break
    out = []
    for p, (x, y) in zip(pins, coords):
        out.append({**p, "x_in": x, "y_in": y})
    return out


# ---------------------------------------------------------------------------
# PowerPoint Native Styling Helpers
# ---------------------------------------------------------------------------
def set_slide_bg(slide, color):
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = color


def add_rect(slide, left, top, width, height, fill_color, border_color=None, border_pt=0.75, shape_type=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.06):
    shp = slide.shapes.add_shape(shape_type, Inches(left), Inches(top), Inches(width), Inches(height))
    if shape_type == MSO_SHAPE.ROUNDED_RECTANGLE and hasattr(shp, "adjustments") and len(shp.adjustments) > 0:
        shp.adjustments[0] = radius
    shp.fill.solid()
    shp.fill.fore_color.rgb = fill_color
    if border_color is not None:
        shp.line.color.rgb = border_color
        shp.line.width = Pt(border_pt)
    else:
        shp.line.fill.background()
    shp.shadow.inherit = False
    return shp


def add_textbox(slide, left, top, width, height, text="", font_size=11, bold=False, color=C_TEXT, align=PP_ALIGN.LEFT, valign=MSO_ANCHOR.TOP, font_name=FONT_MAIN):
    tb = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = valign
    tf.margin_left = Inches(0.03)
    tf.margin_right = Inches(0.03)
    tf.margin_top = Inches(0.02)
    tf.margin_bottom = Inches(0.02)
    p = tf.paragraphs[0]
    p.alignment = align
    run = p.add_run()
    run.text = str(text)
    run.font.name = font_name
    run.font.size = Pt(font_size)
    run.font.bold = bold
    run.font.color.rgb = color
    return tb


def set_cell_border(cell, color_hex="D6E2F0", width_emu="6350"):
    tcPr = cell._tc.get_or_add_tcPr()
    for edge in ("lnL", "lnR", "lnT", "lnB"):
        for existing in tcPr.findall(qn(f"a:{edge}")):
            tcPr.remove(existing)
        ln = OxmlElement(f"a:{edge}")
        ln.set("w", width_emu)
        ln.set("cap", "flat")
        ln.set("cmpd", "sng")
        ln.set("algn", "ctr")
        solidFill = OxmlElement("a:solidFill")
        srgbClr = OxmlElement("a:srgbClr")
        srgbClr.set("val", color_hex)
        solidFill.append(srgbClr)
        ln.append(solidFill)
        tcPr.append(ln)


def style_cell(cell, text, font_size=8.5, bold=False, color=C_TEXT, fill_color=None, align=PP_ALIGN.LEFT):
    cell.vertical_anchor = MSO_ANCHOR.MIDDLE
    cell.margin_left = Inches(0.06)
    cell.margin_right = Inches(0.06)
    cell.margin_top = Inches(0.03)
    cell.margin_bottom = Inches(0.03)
    if fill_color is not None:
        cell.fill.solid()
        cell.fill.fore_color.rgb = fill_color
    tf = cell.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.alignment = align
    run = p.add_run()
    run.text = str(text)
    run.font.name = FONT_MAIN
    run.font.size = Pt(font_size)
    run.font.bold = bold
    run.font.color.rgb = color
    set_cell_border(cell)


def add_header(slide, kicker, title, accent_color=C_BLUE, page_num=None, nav_targets=None, active_nav=None):
    # Top navy accent bar
    add_rect(slide, 0, 0, 13.333, 0.08, accent_color, shape_type=MSO_SHAPE.RECTANGLE)
    # Header white strip
    add_rect(slide, 0, 0.08, 13.333, 0.78, C_WHITE, border_color=C_BORDER, border_pt=0.5, shape_type=MSO_SHAPE.RECTANGLE)
    if LOGO_PATH.exists():
        slide.shapes.add_picture(str(LOGO_PATH), Inches(0.24), Inches(0.16), height=Inches(0.58))
    add_textbox(slide, 1.85, 0.14, 6.45, 0.22, kicker.upper(), font_size=8.0, bold=True, color=accent_color)
    add_textbox(slide, 1.85, 0.35, 6.45, 0.42, title, font_size=14.8, bold=True, color=C_NAVY)

    # Interactive quick-navigation pills (clickable slide jumps!)
    if nav_targets:
        nav_items = [
            ("Overview", "overview", C_NAVY),
            ("Peta", "peta", C_BLUE),
            ("Bojonegoro", "Bojonegoro", C_BLUE),
            ("Lamongan", "Lamongan", C_GREEN),
            ("Tuban", "Tuban", C_GOLD),
            ("Luar", "Luar Wilayah", C_PURPLE),
        ]
        pill_x = 8.42
        for label, key, col in nav_items:
            w = 0.78 if len(label) <= 6 else (0.94 if len(label) <= 9 else 1.02)
            if label == "Bojonegoro":
                w = 0.92
            elif label == "Lamongan":
                w = 0.86
            elif label == "Overview":
                w = 0.76
            elif label == "Peta":
                w = 0.56
            elif label == "Tuban":
                w = 0.62
            elif label == "Luar":
                w = 0.54
            is_active = (active_nav == key)
            shp = add_rect(
                slide,
                pill_x,
                0.28,
                w,
                0.34,
                col if is_active else C_BG,
                border_color=col if is_active else C_BORDER,
                border_pt=0.75,
                radius=0.25,
            )
            tf = shp.text_frame
            tf.vertical_anchor = MSO_ANCHOR.MIDDLE
            tf.margin_left = tf.margin_right = Inches(0.02)
            p = tf.paragraphs[0]
            p.alignment = PP_ALIGN.CENTER
            r = p.add_run()
            r.text = label
            r.font.name = FONT_MAIN
            r.font.size = Pt(8)
            r.font.bold = True
            r.font.color.rgb = C_WHITE if is_active else C_TEXT
            if key in nav_targets and not is_active:
                shp.click_action.target_slide = nav_targets[key]
            pill_x += w + 0.06

    # Footer
    add_textbox(
        slide,
        0.35,
        7.18,
        10.5,
        0.24,
        "PERUM BULOG KANTOR CABANG BOJONEGORO · Monitoring Pengolahan GKP 2026 (41 Mitra Makloon) · Sumber: Live Google Sheets Master Data",
        font_size=7.5,
        color=C_MUTED,
    )
    if page_num is not None:
        add_textbox(slide, 11.9, 7.18, 1.1, 0.24, f"Hal. {page_num}", font_size=8, bold=True, color=C_NAVY, align=PP_ALIGN.RIGHT)


def add_kpi_card(slide, left, top, width, height, label, value, sub="", accent=C_BLUE):
    add_rect(slide, left, top, width, height, C_WHITE, border_color=C_BORDER, border_pt=0.75, radius=0.08)
    add_rect(slide, left, top, width, 0.06, accent, shape_type=MSO_SHAPE.RECTANGLE)
    add_textbox(slide, left + 0.12, top + 0.10, width - 0.24, 0.22, label, font_size=8.0, bold=True, color=C_MUTED)
    val_sz = 15.5 if len(str(value)) <= 14 else (13.0 if len(str(value)) <= 18 else 11.5)
    add_textbox(slide, left + 0.12, top + 0.33, width - 0.24, 0.34, value, font_size=val_sz, bold=True, color=C_INK)
    if sub:
        add_textbox(slide, left + 0.12, top + height - 0.28, width - 0.24, 0.24, sub, font_size=7.6, color=accent)


def add_interactive_map(slide, points, left, top, width, height, slug, min_zoom=8, max_zoom=12, show_labels=False, pin_size=0.26):
    """
    Renders a crisp stitched basemap + native PowerPoint vector pins (clickable Google Maps hyperlinks
    and 100% movable/editable in PowerPoint).
    """
    png_path, projected, zoom = build_basemap(points, width, height, slug, min_zoom=min_zoom, max_zoom=max_zoom)
    # Card frame behind map
    add_rect(slide, left - 0.03, top - 0.03, width + 0.06, height + 0.06, C_WHITE, border_color=C_BORDER, border_pt=0.9, radius=0.03)
    pic = slide.shapes.add_picture(str(png_path), Inches(left), Inches(top), width=Inches(width), height=Inches(height))
    pic.name = f"Basemap - {slug} (z{zoom})"

    spaced = resolve_pin_overlaps(projected, width, height, min_dist_in=pin_size * 0.92)

    placed_labels = []
    for p in spaced:
        cx = left + p["x_in"]
        cy = top + p["y_in"]
        is_wh = (p["kind"] == "gudang")
        w = pin_size * (1.02 if is_wh else 1.0)
        h = pin_size * (0.88 if is_wh else 1.0)
        shp_type = MSO_SHAPE.ROUNDED_RECTANGLE if is_wh else MSO_SHAPE.OVAL
        fill_col = C_NAVY if is_wh else REGION_STYLE[p["region"]]["color"]
        border_col = C_GOLD_BRIGHT if is_wh else C_WHITE

        pin = add_rect(slide, cx - w / 2, cy - h / 2, w, h, fill_col, border_color=border_col, border_pt=1.3 if is_wh else 1.1, shape_type=shp_type, radius=0.22)
        pin.name = f"Pin - {p['label']} ({p['name']})"
        tf = pin.text_frame
        tf.vertical_anchor = MSO_ANCHOR.MIDDLE
        tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = Inches(0)
        para = tf.paragraphs[0]
        para.alignment = PP_ALIGN.CENTER
        run = para.add_run()
        run.text = p["pin_text"]
        run.font.name = FONT_MAIN
        run.font.size = Pt(6.2 if len(p["pin_text"]) >= 4 else 6.8)
        run.font.bold = True
        run.font.color.rgb = C_GOLD_BRIGHT if is_wh else C_WHITE

        # Clickable Google Maps hyperlink!
        maps_url = p.get("maps_url") or f"https://www.google.com/maps/search/?api=1&query={p['lat']},{p['lng']}"
        pin.click_action.hyperlink.address = maps_url

        if show_labels:
            lw, lh = 1.52, 0.23
            # Try candidate placements (right, left, top-right, bottom-right, top-left, bottom-left, below, above)
            candidates = [
                (cx + w / 2 + 0.05, cy - lh / 2),
                (cx - w / 2 - lw - 0.05, cy - lh / 2),
                (cx + w / 2 + 0.05, cy - lh - 0.06),
                (cx + w / 2 + 0.05, cy + 0.08),
                (cx - w / 2 - lw - 0.05, cy - lh - 0.06),
                (cx - w / 2 - lw - 0.05, cy + 0.08),
                (cx - lw / 2, cy + h / 2 + 0.05),
                (cx - lw / 2, cy - h / 2 - lh - 0.05),
                (cx + w / 2 + 0.05, cy + 0.34),
                (cx - w / 2 - lw - 0.05, cy + 0.34),
            ]
            chosen = None
            for cand_x, cand_y in candidates:
                cand_x = max(left + 0.05, min(left + width - lw - 0.05, cand_x))
                cand_y = max(top + 0.05, min(top + height - lh - 0.26, cand_y))
                # Check overlap with existing labels AND other pins
                hit = False
                for bx, by, bw, bh in placed_labels:
                    if not (cand_x + lw + 0.03 < bx or cand_x > bx + bw + 0.03 or cand_y + lh + 0.03 < by or cand_y > by + bh + 0.03):
                        hit = True
                        break
                if not hit:
                    chosen = (cand_x, cand_y)
                    break
            if chosen is None:
                lx = max(left + 0.05, min(left + width - lw - 0.05, cx + w / 2 + 0.05))
                ly = max(top + 0.05, min(top + height - lh - 0.26, cy - lh / 2 + len(placed_labels) * 0.26))
                chosen = (lx, ly)
            lx, ly = chosen
            placed_labels.append((lx, ly, lw, lh))

            lbl = add_rect(slide, lx, ly, lw, lh, C_WHITE, border_color=fill_col, border_pt=0.75, radius=0.18)
            lbl.name = f"Label - {p['name']}"
            ltf = lbl.text_frame
            ltf.vertical_anchor = MSO_ANCHOR.MIDDLE
            ltf.margin_left = Inches(0.05)
            ltf.margin_right = Inches(0.04)
            lp = ltf.paragraphs[0]
            lr = lp.add_run()
            lr.text = short_name(p["name"], 21)
            lr.font.name = FONT_MAIN
            lr.font.size = Pt(6.6)
            lr.font.bold = True
            lr.font.color.rgb = C_NAVY
            lbl.click_action.hyperlink.address = maps_url

    # Attribution badge (editable)
    attr = add_rect(slide, left + width - 2.38, top + height - 0.23, 2.33, 0.19, C_WHITE, border_color=C_BORDER, border_pt=0.5, radius=0.1)
    atf = attr.text_frame
    atf.vertical_anchor = MSO_ANCHOR.MIDDLE
    ap = atf.paragraphs[0]
    ap.alignment = PP_ALIGN.CENTER
    ar = ap.add_run()
    ar.text = "Klik pin → Google Maps · © Esri & OSM"
    ar.font.name = FONT_MAIN
    ar.font.size = Pt(6.4)
    ar.font.color.rgb = C_MUTED


def style_chart_fonts(chart, font_size=8.5):
    chart.font.name = FONT_MAIN
    chart.font.size = Pt(font_size)
    chart.font.color.rgb = C_TEXT


def set_series_color(series, rgb_color):
    series.format.fill.solid()
    series.format.fill.fore_color.rgb = rgb_color


def build_partner_table(slide, partners, region_meta, left, top, width, start_idx=1, include_subtotal=False, region_totals=None):
    rows_count = len(partners) + 1 + (1 if include_subtotal else 0)
    cols = 9
    row_h = 0.34 if rows_count <= 12 else 0.295
    total_h = min(5.4, rows_count * row_h)

    tbl_shape = slide.shapes.add_table(rows_count, cols, Inches(left), Inches(top), Inches(width), Inches(total_h))
    tbl = tbl_shape.table

    col_widths = [0.40, 0.62, 2.65, 1.55, 1.72, 1.38, 0.90, 1.35, 1.08, 1.00][:cols]
    # Exact width distribution summing to width (12.63")
    col_props = [0.38, 0.62, 2.78, 1.65, 1.85, 1.32, 0.85, 1.30, 0.95]
    # Scale to exact width
    scale = width / sum(col_props)
    for i, cw in enumerate(col_props):
        tbl.columns[i].width = Inches(cw * scale)

    headers = [
        ("No", PP_ALIGN.CENTER),
        ("Kode", PP_ALIGN.CENTER),
        ("Nama Mitra Makloon", PP_ALIGN.LEFT),
        ("Kecamatan / Kab.", PP_ALIGN.LEFT),
        ("Kapasitas (Dry / Giling)", PP_ALIGN.LEFT),
        ("GKP Pengadaan (Ton)", PP_ALIGN.RIGHT),
        ("% Olah", PP_ALIGN.RIGHT),
        ("HGL Masuk (Ton)", PP_ALIGN.RIGHT),
        ("Rend. HGL", PP_ALIGN.RIGHT),
    ]
    accent = REGION_STYLE[region_meta["key"]]["color"]
    soft = REGION_STYLE[region_meta["key"]]["soft"]

    for c_idx, (h_text, align) in enumerate(headers):
        style_cell(tbl.cell(0, c_idx), h_text, font_size=8, bold=True, color=C_WHITE, fill_color=accent, align=align)

    for r_i, p in enumerate(partners):
        row = r_i + 1
        bg = C_WHITE if r_i % 2 == 0 else C_ROW_ALT
        an = p.get("analytics", {})
        rend = an.get("rendemenHgl", 0)
        rend_col = C_GREEN if rend >= 52 else (C_RED if rend < 51 else C_BLUE)
        loc_str = f"Kec. {p['kecamatan']}" if p.get("kecamatan") else "—"
        if region_meta["key"] == "Luar Wilayah":
            loc_str = f"Kab. {p.get('kabupaten', '')} ({p.get('kecamatan', '')})"
        dry = (p.get("profile", {}).get("drying") or {}).get("raw") or "—"
        mill = (p.get("profile", {}).get("milling") or {}).get("raw") or "—"
        cap_str = f"{dry} / {mill}"

        vals = [
            (str(start_idx + r_i), PP_ALIGN.CENTER, False, C_MUTED),
            (p["code"], PP_ALIGN.CENTER, True, accent),
            (p["name"], PP_ALIGN.LEFT, True, C_INK),
            (loc_str, PP_ALIGN.LEFT, False, C_TEXT),
            (cap_str, PP_ALIGN.LEFT, False, C_TEXT),
            (fmt_ton(p["metrics"]["gkp_procured"]["value"], 1), PP_ALIGN.RIGHT, False, C_TEXT),
            (fmt_pct(an.get("millingRate", 0), 1), PP_ALIGN.RIGHT, False, C_GOLD if an.get("unmilledGkp", 0) > 0 else C_TEXT),
            (fmt_ton(p["metrics"]["hgl_in"]["value"], 1), PP_ALIGN.RIGHT, True, C_INK),
            (fmt_pct(rend, 2), PP_ALIGN.RIGHT, True, rend_col),
        ]
        for c_idx, (val, align, bld, col) in enumerate(vals):
            style_cell(tbl.cell(row, c_idx), val, font_size=8.0 if rows_count <= 12 else 7.4, bold=bld, color=col, fill_color=bg, align=align)

    if include_subtotal and region_totals:
        row = len(partners) + 1
        sub_vals = [
            ("", PP_ALIGN.CENTER, True, C_NAVY),
            ("TOTAL", PP_ALIGN.CENTER, True, accent),
            (f"SUBTOTAL {region_meta['label'].upper()} ({region_totals['count']} MITRA)", PP_ALIGN.LEFT, True, C_NAVY),
            (region_meta["shortLabel"], PP_ALIGN.LEFT, False, C_MUTED),
            (f"{region_totals['dryingCap']['label']} / {region_totals['millingCap']['label']}", PP_ALIGN.LEFT, True, C_NAVY),
            (fmt_ton(region_totals["gkpProcured"], 1), PP_ALIGN.RIGHT, True, C_NAVY),
            (fmt_pct(region_totals["millingRate"], 1), PP_ALIGN.RIGHT, True, C_NAVY),
            (fmt_ton(region_totals["hglIn"], 1), PP_ALIGN.RIGHT, True, accent),
            (fmt_pct(region_totals["rendemenHgl"], 2), PP_ALIGN.RIGHT, True, accent),
        ]
        for c_idx, (val, align, bld, col) in enumerate(sub_vals):
            style_cell(tbl.cell(row, c_idx), val, font_size=8.0, bold=bld, color=col, fill_color=soft, align=align)

    return tbl_shape


def collect_map_points(groups, include_warehouses=True):
    pts = []
    for g in groups:
        p_by_id = {p["id"]: p for p in g["partners"]}
        for loc in g["partnerLocs"]:
            pid = loc.get("partnerId") or loc["id"]
            p = p_by_id.get(pid, {})
            pts.append({
                "kind": "mitra",
                "region": g["key"],
                "id": pid,
                "name": p.get("name") or loc["name"],
                "label": p.get("code") or pid,
                "pin_text": (p.get("code") or pid)[:4],
                "lat": loc["location"]["latitude"],
                "lng": loc["location"]["longitude"],
                "maps_url": loc["location"].get("googleMapsUrl"),
            })
        if include_warehouses:
            w_by_id = {w["id"]: w for w in g["warehouses"]}
            for wloc in g["warehouseLocs"]:
                wid = wloc.get("warehouseId") or wloc["id"]
                w = w_by_id.get(wid, {})
                pts.append({
                    "kind": "gudang",
                    "region": g["key"],
                    "id": wid,
                    "name": f"Gudang {w.get('name') or wloc['name']}",
                    "label": f"G-{w.get('name', wid)[:4]}",
                    "pin_text": "G",
                    "lat": wloc["location"]["latitude"],
                    "lng": wloc["location"]["longitude"],
                    "maps_url": wloc["location"].get("googleMapsUrl"),
                })
    return pts


# ---------------------------------------------------------------------------
# Main Presentation Builder
# ---------------------------------------------------------------------------
def build_presentation():
    raw = json.loads(DATA_JSON.read_text(encoding="utf-8"))
    model = raw["model"]
    groups = model["groups"]
    g_map = {g["key"]: g for g in groups}
    grand = model["grand"]

    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank = prs.slide_layouts[6]

    # Pre-create all 13 slides so we can wire internal slide-to-slide hyperlinks!
    slides = [prs.slides.add_slide(blank) for _ in range(13)]
    nav_targets = {
        "overview": slides[1],
        "peta": slides[4],
        "Bojonegoro": slides[5],
        "Lamongan": slides[8],
        "Tuban": slides[10],
        "Luar Wilayah": slides[11],
    }

    # =========================================================================
    # SLIDE 1: COVER EKSEKUTIF
    # =========================================================================
    s1 = slides[0]
    set_slide_bg(s1, C_NAVY)
    # Decorative geometric accents (editable vector shapes)
    add_rect(s1, 0, 0, 13.333, 0.14, C_GOLD_BRIGHT, shape_type=MSO_SHAPE.RECTANGLE)
    add_rect(s1, 9.6, 0.14, 3.733, 7.36, RGBColor(0x11, 0x35, 0x61), shape_type=MSO_SHAPE.RECTANGLE)
    add_rect(s1, 9.55, 0.14, 0.06, 7.36, C_GOLD_BRIGHT, shape_type=MSO_SHAPE.RECTANGLE)

    # Logo box
    add_rect(s1, 0.72, 0.72, 2.70, 0.95, C_WHITE, radius=0.14)
    if LOGO_PATH.exists():
        s1.shapes.add_picture(str(LOGO_PATH), Inches(0.92), Inches(0.84), height=Inches(0.70))

    add_textbox(s1, 0.72, 2.02, 8.4, 0.32, "PAPARAN EKSEKUTIF · PERUM BULOG KANTOR CABANG BOJONEGORO", font_size=11, bold=True, color=C_GOLD_BRIGHT)
    add_textbox(s1, 0.72, 2.40, 8.5, 1.55, "Infografis Detail Mitra Makloon\nPengolahan GKP 2026 per Wilayah", font_size=34, bold=True, color=C_WHITE)
    add_textbox(s1, 0.72, 4.08, 8.3, 0.70, "Pemetaan sebaran geografis, kapasitas pengeringan & penggilingan, realisasi pengolahan GKP, pemasukan HGL, serta efisiensi rendemen di Wilayah Bojonegoro, Lamongan, Tuban, dan Luar Wilayah.", font_size=12.5, color=RGBColor(0xC9, 0xDD, 0xF4))

    # 4 Executive metric tiles along bottom-left
    cover_kpis = [
        ("TOTAL MITRA MAKLOON", f"{grand['partners']} Mitra", "4 Kelompok Wilayah · 14 Gudang BULOG", C_GOLD_BRIGHT),
        ("GKP PENGADAAN", f"{fmt_ton(grand['gkpProcured'], 0)} Ton", f"Olah {fmt_pct(grand['millingRate'], 2)}", C_AZURE),
        ("HGL MASUK GUDANG", f"{fmt_ton(grand['hglIn'], 0)} Ton", f"Rendemen HGL {fmt_pct(grand['rendemenHgl'], 2)}", RGBColor(0x3B, 0xC4, 0x79)),
        ("KAPASITAS DRYING", grand["dryingCap"]["label"], f"Giling: {grand['millingCap']['label']}", C_GOLD_BRIGHT),
    ]
    for idx, (lbl, val, sub, acc) in enumerate(cover_kpis):
        x = 0.72 + idx * 2.15
        add_rect(s1, x, 5.15, 2.02, 1.38, RGBColor(0x13, 0x36, 0x62), border_color=RGBColor(0x27, 0x54, 0x8A), border_pt=0.9, radius=0.10)
        add_rect(s1, x, 5.15, 2.02, 0.06, acc, shape_type=MSO_SHAPE.RECTANGLE)
        add_textbox(s1, x + 0.12, 5.30, 1.78, 0.24, lbl, font_size=7.5, bold=True, color=RGBColor(0xA9, 0xC7, 0xE8))
        add_textbox(s1, x + 0.12, 5.56, 1.78, 0.42, val, font_size=15, bold=True, color=C_WHITE)
        add_textbox(s1, x + 0.12, 6.06, 1.78, 0.36, sub, font_size=7.8, color=acc)

    # Right column on Cover: 4 Regional quick cards (clickable!)
    add_textbox(s1, 9.95, 0.78, 3.1, 0.35, "CAKUPAN WILAYAH", font_size=10, bold=True, color=C_GOLD_BRIGHT)
    add_textbox(s1, 9.95, 1.08, 3.1, 0.35, "Klik kartu untuk langsung loncat ke slide wilayah (mode Slideshow)", font_size=8.5, color=RGBColor(0xB8, 0xD2, 0xEE))
    for i, g in enumerate(groups):
        y = 1.65 + i * 1.25
        st = REGION_STYLE[g["key"]]
        card = add_rect(s1, 9.95, y, 3.05, 1.08, RGBColor(0x0D, 0x29, 0x4C), border_color=st["color"], border_pt=1.5, radius=0.10)
        add_rect(s1, 9.95, y, 0.10, 1.08, st["color"], shape_type=MSO_SHAPE.RECTANGLE)
        add_textbox(s1, 10.18, y + 0.12, 1.85, 0.30, g["label"], font_size=13, bold=True, color=C_WHITE)
        add_textbox(s1, 10.18, y + 0.42, 1.95, 0.24, g["shortLabel"], font_size=8, color=RGBColor(0xA9, 0xC7, 0xE8))
        add_textbox(s1, 10.18, y + 0.70, 2.75, 0.28, f"GKP {fmt_ton(g['gkpProcured'], 0)} Ton · Rend. {fmt_pct(g['rendemenHgl'], 2)}", font_size=8.5, bold=True, color=C_GOLD_BRIGHT)
        add_textbox(s1, 12.10, y + 0.10, 0.80, 0.45, str(g["count"]), font_size=22, bold=True, color=C_WHITE, align=PP_ALIGN.RIGHT)
        add_textbox(s1, 12.10, y + 0.48, 0.80, 0.22, "Mitra", font_size=7.5, color=RGBColor(0xA9, 0xC7, 0xE8), align=PP_ALIGN.RIGHT)
        card.click_action.target_slide = nav_targets[g["key"]]

    add_textbox(s1, 0.72, 6.86, 8.5, 0.30, "Sumber Data: Live Google Sheets Master Data · WETTY & MAKLOON 2026 · Seluruh grafik & pin peta dapat diedit/diklik", font_size=8.5, color=RGBColor(0x8E, 0xB0, 0xD6))

    # =========================================================================
    # SLIDE 2: RINGKASAN EKSEKUTIF & 4 KARTU WILAYAH INTERAKTIF
    # =========================================================================
    s2 = slides[1]
    set_slide_bg(s2, C_BG)
    add_header(s2, "RINGKASAN EKSEKUTIF CABANG BOJONEGORO", "Gambaran Umum 41 Mitra Makloon & Pembagian 4 Wilayah", C_NAVY, 2, nav_targets, "overview")

    # 5 Grand KPI cards
    top_kpis = [
        ("TOTAL GKP PENGADAAN", f"{fmt_ton(grand['gkpProcured'], 0)} Ton", "41 Mitra Makloon Aktif", C_BLUE),
        ("GKP SUDAH DIOLAH", f"{fmt_ton(grand['gkpMilled'], 0)} Ton", f"Realisasi Olah: {fmt_pct(grand['millingRate'], 2)}", C_AZURE),
        ("HGL MASUK GUDANG", f"{fmt_ton(grand['hglIn'], 0)} Ton", f"Rendemen HGL: {fmt_pct(grand['rendemenHgl'], 2)}", C_GREEN),
        ("HASIL SAMPING MASUK", f"{fmt_ton(grand['byproductIn'], 0)} Ton", f"Total Rendemen: {fmt_pct(grand['rendemenTotal'], 2)}", C_GOLD),
        ("KAPASITAS DRYING & GILING", grand["dryingCap"]["label"], f"Giling: {grand['millingCap']['label']}", C_NAVY),
    ]
    for idx, (lbl, val, sub, acc) in enumerate(top_kpis):
        add_kpi_card(s2, 0.35 + idx * 2.55, 1.02, 2.43, 1.05, lbl, val, sub, acc)

    # 4 Interactive Region Detail Cards
    for idx, g in enumerate(groups):
        x = 0.35 + idx * 3.19
        y = 2.25
        w, h = 3.06, 3.62
        st = REGION_STYLE[g["key"]]
        card = add_rect(s2, x, y, w, h, C_WHITE, border_color=C_BORDER, border_pt=0.9, radius=0.06)
        add_rect(s2, x, y, w, 0.10, st["color"], shape_type=MSO_SHAPE.RECTANGLE)

        add_textbox(s2, x + 0.16, y + 0.18, 1.95, 0.34, g["label"], font_size=15, bold=True, color=C_NAVY)
        add_textbox(s2, x + 0.16, y + 0.50, 2.15, 0.24, g["shortLabel"], font_size=8.5, color=C_MUTED)
        badge = add_rect(s2, x + 2.22, y + 0.18, 0.70, 0.56, st["soft"], border_color=st["color"], border_pt=0.75, radius=0.14)
        add_textbox(s2, x + 2.22, y + 0.18, 0.70, 0.34, str(g["count"]), font_size=17, bold=True, color=st["color"], align=PP_ALIGN.CENTER)
        add_textbox(s2, x + 2.22, y + 0.49, 0.70, 0.22, "Mitra", font_size=7.5, bold=True, color=st["color"], align=PP_ALIGN.CENTER)

        # Stats rows inside card
        rows_info = [
            ("GKP Pengadaan", f"{fmt_ton(g['gkpProcured'], 0)} Ton ({g['shareGkp']:.1f}%)"),
            ("GKP Sudah Olah", f"{fmt_ton(g['gkpMilled'], 0)} Ton ({g['millingRate']:.1f}%)"),
            ("HGL Masuk Gudang", f"{fmt_ton(g['hglIn'], 0)} Ton"),
            ("Rendemen HGL", fmt_pct(g["rendemenHgl"], 2)),
            ("Hasil Samping", f"{fmt_ton(g['byproductIn'], 0)} Ton"),
            ("Kapasitas Drying", g["dryingCap"]["label"]),
            ("Kapasitas Giling", g["millingCap"]["label"]),
            ("Gudang BULOG", f"{g['warehouseCount']} Gudang" if g["warehouseCount"] else "Setor ke Gudang Cabang"),
        ]
        ry = y + 0.88
        for r_lbl, r_val in rows_info:
            add_textbox(s2, x + 0.16, ry, 1.18, 0.26, r_lbl, font_size=8.0, color=C_MUTED)
            add_textbox(s2, x + 1.24, ry, 1.68, 0.26, r_val, font_size=8.0, bold=True, color=st["color"] if r_lbl == "Rendemen HGL" else C_INK, align=PP_ALIGN.RIGHT)
            ry += 0.27

        # Clickable CTA pill at bottom of card
        cta = add_rect(s2, x + 0.16, y + h - 0.46, w - 0.32, 0.34, st["soft"], border_color=st["color"], border_pt=0.75, radius=0.22)
        tf = cta.text_frame
        tf.vertical_anchor = MSO_ANCHOR.MIDDLE
        p = tf.paragraphs[0]
        p.alignment = PP_ALIGN.CENTER
        r = p.add_run()
        r.text = f"Buka Detail & Peta {g['label']} →"
        r.font.name = FONT_MAIN
        r.font.size = Pt(8.5)
        r.font.bold = True
        r.font.color.rgb = st["color"]
        cta.click_action.target_slide = nav_targets[g["key"]]
        card.click_action.target_slide = nav_targets[g["key"]]

    # Bottom Executive Insights strip
    add_rect(s2, 0.35, 6.02, 12.63, 1.02, C_WHITE, border_color=C_BORDER, border_pt=0.75, radius=0.06)
    add_rect(s2, 0.35, 6.02, 0.08, 1.02, C_GOLD_BRIGHT, shape_type=MSO_SHAPE.RECTANGLE)
    add_textbox(s2, 0.56, 6.10, 12.2, 0.25, "SOROTAN UTAMA PER WILAYAH", font_size=9, bold=True, color=C_NAVY)
    insights = (
        "• Lamongan (14 mitra, 7 gudang) menyumbang volume pengadaan GKP terbesar yaitu 90.658 Ton (53,0% cabang) dengan realisasi olah 100%.\n"
        "• Bojonegoro (20 mitra, 5 gudang) memiliki basis jumlah mitra & kapasitas drying terbanyak (1.480 Ton/Hari) dengan rendemen HGL tinggi 52,05%.\n"
        "• Tuban (3 mitra, 2 gudang) mencatat efisiensi rendemen HGL tertinggi (52,07%), sedangkan 4 Mitra Luar Wilayah (Ngawi, Gresik, Probolinggo) menyumbang 15.862 Ton (9,3%)."
    )
    add_textbox(s2, 0.56, 6.34, 12.2, 0.66, insights, font_size=8.6, color=C_TEXT)

    # =========================================================================
    # SLIDE 3: PERBANDINGAN VOLUME & KAPASITAS (3 VARIASI GRAFIK NATIVE)
    # =========================================================================
    s3 = slides[2]
    set_slide_bg(s3, C_BG)
    add_header(s3, "ANALISIS KOMPARATIF · VARIASI GRAFIK NATIVE EDITABLE", "Perbandingan Porsi, Volume GKP/HGL & Kapasitas Antar Wilayah", C_BLUE, 3, nav_targets, "overview")

    # Panel 1 (Left): DOUGHNUT CHART — Porsi GKP Pengadaan per Wilayah
    add_rect(s3, 0.35, 1.02, 4.05, 5.98, C_WHITE, border_color=C_BORDER, border_pt=0.75, radius=0.06)
    add_textbox(s3, 0.53, 1.15, 3.70, 0.28, "1. Proporsi GKP Pengadaan (Doughnut)", font_size=11.5, bold=True, color=C_NAVY)
    add_textbox(s3, 0.53, 1.42, 3.70, 0.24, "Kontribusi volume pengadaan GKP (Ton) per wilayah", font_size=8.3, color=C_MUTED)

    cd_donut = CategoryChartData()
    cd_donut.categories = [f"{g['label']} ({g['count']})" for g in groups]
    cd_donut.add_series("GKP Pengadaan (Ton)", [round(g["gkpProcured"] / 1000.0, 1) for g in groups])
    ch_donut = s3.shapes.add_chart(XL_CHART_TYPE.DOUGHNUT, Inches(0.48), Inches(1.75), Inches(3.80), Inches(3.55), cd_donut).chart
    style_chart_fonts(ch_donut, 8.5)
    ch_donut.has_title = False
    ch_donut.has_legend = True
    ch_donut.legend.position = XL_LEGEND_POSITION.BOTTOM
    ch_donut.legend.include_in_layout = False
    plot_d = ch_donut.plots[0]
    plot_d.has_data_labels = True
    dl = plot_d.data_labels
    dl.show_percentage = True
    dl.show_value = False
    dl.font.size = Pt(8.5)
    dl.font.bold = True
    dl.font.color.rgb = C_WHITE
    for i, g in enumerate(groups):
        pt = ch_donut.series[0].points[i]
        pt.format.fill.solid()
        pt.format.fill.fore_color.rgb = REGION_STYLE[g["key"]]["color"]

    # Mini breakdown under doughnut
    add_rect(s3, 0.53, 5.42, 3.68, 1.38, C_BG, border_color=C_BORDER, border_pt=0.5, radius=0.08)
    add_textbox(s3, 0.65, 5.50, 3.45, 0.24, "Komposisi Jumlah Mitra vs Volume:", font_size=8.5, bold=True, color=C_NAVY)
    summary_d = "\n".join(
        f"• {g['label']}: {g['count']} mitra ({g['sharePartners']:.0f}%) → {fmt_ton(g['gkpProcured'], 0)} Ton ({g['shareGkp']:.1f}%)"
        for g in groups
    )
    add_textbox(s3, 0.65, 5.76, 3.45, 0.98, summary_d, font_size=8, color=C_TEXT)

    # Panel 2 (Top-Right): CLUSTERED COLUMN CHART — GKP Pengadaan vs Olah vs HGL Masuk
    add_rect(s3, 4.58, 1.02, 8.40, 3.05, C_WHITE, border_color=C_BORDER, border_pt=0.75, radius=0.06)
    add_textbox(s3, 4.76, 1.13, 8.0, 0.26, "2. Perbandingan GKP Pengadaan, GKP Olah & HGL Masuk (Clustered Column)", font_size=11.5, bold=True, color=C_NAVY)
    add_textbox(s3, 4.76, 1.38, 8.0, 0.22, "Satuan Ton · Klik grafik → Edit Data untuk melihat/mengubah angka sumber langsung di PowerPoint", font_size=8.2, color=C_MUTED)

    cd_col = CategoryChartData()
    cd_col.categories = [g["label"] for g in groups]
    cd_col.add_series("GKP Pengadaan (Ton)", [round(g["gkpProcured"] / 1000.0, 1) for g in groups])
    cd_col.add_series("GKP Sudah Olah (Ton)", [round(g["gkpMilled"] / 1000.0, 1) for g in groups])
    cd_col.add_series("HGL Masuk Gudang (Ton)", [round(g["hglIn"] / 1000.0, 1) for g in groups])
    ch_col = s3.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(4.72), Inches(1.62), Inches(8.12), Inches(2.36), cd_col).chart
    style_chart_fonts(ch_col, 8)
    ch_col.has_title = False
    ch_col.has_legend = True
    ch_col.legend.position = XL_LEGEND_POSITION.TOP
    ch_col.legend.include_in_layout = False
    set_series_color(ch_col.series[0], C_BLUE)
    set_series_color(ch_col.series[1], C_AZURE)
    set_series_color(ch_col.series[2], C_GREEN)
    ch_col.value_axis.has_major_gridlines = True
    ch_col.value_axis.tick_labels.number_format = "#,##0"
    ch_col.plots[0].has_data_labels = True
    ch_col.plots[0].data_labels.number_format = "#,##0"
    ch_col.plots[0].data_labels.font.size = Pt(7.5)

    # Panel 3 (Bottom-Right): CLUSTERED HORIZONTAL BAR — Kapasitas Drying vs Penggilingan
    add_rect(s3, 4.58, 4.22, 8.40, 2.78, C_WHITE, border_color=C_BORDER, border_pt=0.75, radius=0.06)
    add_textbox(s3, 4.76, 4.33, 8.0, 0.26, "3. Perbandingan Kapasitas Drying vs Penggilingan (Horizontal Bar)", font_size=11.5, bold=True, color=C_NAVY)
    add_textbox(s3, 4.76, 4.57, 8.0, 0.22, "Basis Ton/Hari (tambahan Ton/Jam: Bojonegoro +11 Ton/Jam, Tuban +2 Ton/Jam tidak dikonversi paksa)", font_size=8.0, color=C_MUTED)

    cd_cap = CategoryChartData()
    cd_cap.categories = [g["label"] for g in groups]
    cd_cap.add_series("Kapasitas Drying (Ton/Hari)", [g["dryingCap"]["hari"] for g in groups])
    cd_cap.add_series("Kapasitas Giling (Ton/Hari)", [g["millingCap"]["hari"] for g in groups])
    ch_cap = s3.shapes.add_chart(XL_CHART_TYPE.BAR_CLUSTERED, Inches(4.72), Inches(4.80), Inches(8.12), Inches(2.12), cd_cap).chart
    style_chart_fonts(ch_cap, 8)
    ch_cap.has_title = False
    ch_cap.has_legend = True
    ch_cap.legend.position = XL_LEGEND_POSITION.TOP
    ch_cap.legend.include_in_layout = False
    set_series_color(ch_cap.series[0], C_GOLD_BRIGHT)
    set_series_color(ch_cap.series[1], C_NAVY)
    ch_cap.value_axis.tick_labels.number_format = "#,##0"
    ch_cap.plots[0].has_data_labels = True
    ch_cap.plots[0].data_labels.number_format = "#,##0"
    ch_cap.plots[0].data_labels.font.size = Pt(7.5)

    # =========================================================================
    # SLIDE 4: ANALISIS RENDEMEN & MATRIKS EFISIENSI 41 MITRA (3 VARIASI GRAFIK)
    # =========================================================================
    s4 = slides[3]
    set_slide_bg(s4, C_BG)
    add_header(s4, "ANALISIS EFISIENSI PENGOLAHAN · 3 JENIS GRAFIK NATIVE", "Komposisi Rendemen & Matriks Sebaran Efisiensi 41 Mitra", C_GREEN, 4, nav_targets, "overview")

    # Left-Top: 100% STACKED BAR — Komposisi Rendemen Produk per Wilayah
    add_rect(s4, 0.35, 1.02, 5.85, 2.95, C_WHITE, border_color=C_BORDER, border_pt=0.75, radius=0.06)
    add_textbox(s4, 0.53, 1.13, 5.50, 0.26, "1. Komposisi Hasil Giling per Wilayah (100% Stacked Bar)", font_size=11, bold=True, color=C_NAVY)
    add_textbox(s4, 0.53, 1.37, 5.50, 0.20, "Proporsi Beras HGL, Bekatul, Menir & Susut/Sekam terhadap GKP Olah", font_size=8, color=C_MUTED)

    cd_stk = CategoryChartData()
    cd_stk.categories = [g["label"] for g in groups]
    cd_stk.add_series("Beras HGL", [round(g["rendemenHgl"] / 100.0, 4) for g in groups])
    cd_stk.add_series("Bekatul", [round(g["rendemenBran"] / 100.0, 4) for g in groups])
    cd_stk.add_series("Menir", [round(g["rendemenRice"] / 100.0, 4) for g in groups])
    cd_stk.add_series("Susut/Sekam", [round(max(0.0, 100.0 - g["rendemenTotal"]) / 100.0, 4) for g in groups])
    ch_stk = s4.shapes.add_chart(XL_CHART_TYPE.BAR_STACKED_100, Inches(0.46), Inches(1.60), Inches(5.60), Inches(2.28), cd_stk).chart
    style_chart_fonts(ch_stk, 8)
    ch_stk.has_title = False
    ch_stk.has_legend = True
    ch_stk.legend.position = XL_LEGEND_POSITION.BOTTOM
    ch_stk.legend.include_in_layout = False
    set_series_color(ch_stk.series[0], C_BLUE)
    set_series_color(ch_stk.series[1], C_GOLD_BRIGHT)
    set_series_color(ch_stk.series[2], C_AZURE)
    set_series_color(ch_stk.series[3], C_CHAF)
    for si, (show_lbl, lbl_col) in enumerate([(True, C_WHITE), (False, C_INK), (False, C_INK), (True, C_INK)]):
        s_obj = ch_stk.series[si]
        s_obj.has_data_labels = show_lbl
        if show_lbl:
            s_obj.data_labels.number_format = "0.0%"
            s_obj.data_labels.font.size = Pt(7.5)
            s_obj.data_labels.font.bold = True
            s_obj.data_labels.font.color.rgb = lbl_col

    # Left-Bottom: LINE WITH MARKERS — Tren Rendemen HGL vs Total Rendemen Produk
    add_rect(s4, 0.35, 4.12, 5.85, 2.88, C_WHITE, border_color=C_BORDER, border_pt=0.75, radius=0.06)
    add_textbox(s4, 0.53, 4.23, 5.50, 0.26, "2. Perbandingan Rendemen HGL & Total Produk (Line Chart)", font_size=11, bold=True, color=C_NAVY)
    add_textbox(s4, 0.53, 4.47, 5.50, 0.20, "Tuban & Bojonegoro unggul di efisiensi rendemen HGL di atas 52%", font_size=8, color=C_MUTED)

    cd_line = CategoryChartData()
    cd_line.categories = [g["label"] for g in groups]
    cd_line.add_series("Rendemen HGL (%)", [round(g["rendemenHgl"], 2) for g in groups])
    cd_line.add_series("Total Rendemen Produk (%)", [round(g["rendemenTotal"], 2) for g in groups])
    ch_line = s4.shapes.add_chart(XL_CHART_TYPE.LINE_MARKERS, Inches(0.46), Inches(4.70), Inches(5.60), Inches(2.20), cd_line).chart
    style_chart_fonts(ch_line, 8)
    ch_line.has_title = False
    ch_line.has_legend = True
    ch_line.legend.position = XL_LEGEND_POSITION.BOTTOM
    ch_line.legend.include_in_layout = False
    ch_line.series[0].format.line.color.rgb = C_GREEN
    ch_line.series[0].format.line.width = Pt(2.2)
    ch_line.series[1].format.line.color.rgb = C_NAVY
    ch_line.series[1].format.line.width = Pt(2.2)
    ch_line.value_axis.minimum_scale = 50.0
    ch_line.value_axis.maximum_scale = 60.0
    ch_line.value_axis.tick_labels.number_format = '0.0"%"'
    ch_line.plots[0].has_data_labels = True
    ch_line.plots[0].data_labels.number_format = '0.00"%"'
    ch_line.plots[0].data_labels.font.size = Pt(7.5)
    ch_line.plots[0].data_labels.position = XL_LABEL_POSITION.ABOVE

    # Right (Full height): XY SCATTER CHART — Volume GKP vs Rendemen HGL (41 Mitra, 4 Seri Warna!)
    add_rect(s4, 6.38, 1.02, 6.60, 5.98, C_WHITE, border_color=C_BORDER, border_pt=0.75, radius=0.06)
    add_textbox(s4, 6.56, 1.13, 6.25, 0.26, "3. Matriks Sebaran Efisiensi 41 Mitra (XY Scatter Chart)", font_size=11.5, bold=True, color=C_NAVY)
    add_textbox(s4, 6.56, 1.38, 6.25, 0.24, "Sumbu X: Volume GKP Pengadaan (Ton) · Sumbu Y: Rendemen HGL (%) · Warna = Wilayah", font_size=8.2, color=C_MUTED)

    xy_data = XyChartData()
    for g in groups:
        ser = xy_data.add_series(f"{g['label']} ({g['count']})")
        for p in g["partners"]:
            x_ton = round(float(p["metrics"]["gkp_procured"]["value"] or 0) / 1000.0, 1)
            y_rend = round(float(p["analytics"]["rendemenHgl"] or 0), 2)
            ser.add_data_point(x_ton, y_rend)

    ch_xy = s4.shapes.add_chart(XL_CHART_TYPE.XY_SCATTER, Inches(6.50), Inches(1.66), Inches(6.35), Inches(4.25), xy_data).chart
    style_chart_fonts(ch_xy, 8)
    ch_xy.has_title = False
    ch_xy.has_legend = True
    ch_xy.legend.position = XL_LEGEND_POSITION.TOP
    ch_xy.legend.include_in_layout = False
    ch_xy.category_axis.tick_labels.number_format = "#,##0"
    ch_xy.value_axis.minimum_scale = 50.0
    ch_xy.value_axis.maximum_scale = 53.5
    ch_xy.value_axis.tick_labels.number_format = '0.0"%"'
    for idx, g in enumerate(groups):
        ser = ch_xy.series[idx]
        ser.marker.size = 8
        ser.marker.format.fill.solid()
        ser.marker.format.fill.fore_color.rgb = REGION_STYLE[g["key"]]["color"]
        ser.marker.format.line.color.rgb = C_WHITE

    # Interpretation note under scatter
    add_rect(s4, 6.56, 6.02, 6.24, 0.84, C_BLUE_SOFT, border_color=C_BORDER, border_pt=0.6, radius=0.08)
    add_textbox(
        s4,
        6.68,
        6.08,
        6.00,
        0.72,
        "Cara Membaca Matriks:\n• Kuadran Kanan-Atas (Volume besar & Rendemen ≥52%): Mitra unggulan seperti CV 44 Dewi Sri (13.268 Ton · 52,87%) & UD Mitra Makmur (11.265 Ton · 51,91%).\n• Perlu Tinjau (<51%): hanya 2 mitra yaitu UD Kautsar Lestari (50,50%) & SPP Bojonegoro (50,63%).",
        font_size=7.8,
        color=C_INK,
    )

    # =========================================================================
    # SLIDE 5: PETA SEBARAN INTERAKTIF — SELURUH WILAYAH (41 MITRA + 14 GUDANG)
    # =========================================================================
    s5 = slides[4]
    set_slide_bg(s5, C_BG)
    add_header(s5, "PETA SEBARAN GEOGRAFIS · PIN NATIVE CLICKABLE & EDITABLE", "Peta Sebaran 41 Mitra Makloon & 14 Gudang BULOG", C_BLUE, 5, nav_targets, "peta")

    all_pts = collect_map_points(groups, include_warehouses=True)
    # Main overview map focused on core Bojonegoro-Lamongan-Tuban-Ngawi-Gresik (exclude far Probolinggo from zoom calc or include all)
    # Let's include ALL 55 points so every single partner + warehouse is visible and clickable!
    add_interactive_map(s5, all_pts, left=0.35, top=1.04, width=8.75, height=5.94, slug="all_regions", min_zoom=8, max_zoom=10, show_labels=False, pin_size=0.25)

    # Right Legend & Interactive Guide Panel
    add_rect(s5, 9.28, 1.04, 3.70, 5.94, C_WHITE, border_color=C_BORDER, border_pt=0.75, radius=0.06)
    add_textbox(s5, 9.46, 1.18, 3.35, 0.28, "Legenda & Navigasi Peta", font_size=12.5, bold=True, color=C_NAVY)
    add_textbox(s5, 9.46, 1.46, 3.35, 0.42, "Setiap pin di peta adalah objek vector asli PowerPoint: dapat digeser/diedit dan diklik (Slide Show) untuk membuka Google Maps.", font_size=8.2, color=C_MUTED)

    # Legend items
    ly = 1.98
    legend_rows = [
        (C_BLUE, MSO_SHAPE.OVAL, "Mitra Bojonegoro", "20 Mitra · 5 Gudang", "Bojonegoro"),
        (C_GREEN, MSO_SHAPE.OVAL, "Mitra Lamongan", "14 Mitra · 7 Gudang", "Lamongan"),
        (C_GOLD, MSO_SHAPE.OVAL, "Mitra Tuban", "3 Mitra · 2 Gudang", "Tuban"),
        (C_PURPLE, MSO_SHAPE.OVAL, "Mitra Luar Wilayah", "4 Mitra (Ngawi, Gresik, Probolinggo)", "Luar Wilayah"),
        (C_NAVY, MSO_SHAPE.ROUNDED_RECTANGLE, "Gudang BULOG (G)", "14 Kompleks Pergudangan Berkoordinat", None),
    ]
    for col, shp_t, title_l, sub_l, target_k in legend_rows:
        row_box = add_rect(s5, 9.46, ly, 3.34, 0.62, C_BG, border_color=C_BORDER, border_pt=0.6, radius=0.10)
        dot = add_rect(s5, 9.58, ly + 0.16, 0.30, 0.30, col, border_color=C_GOLD_BRIGHT if shp_t == MSO_SHAPE.ROUNDED_RECTANGLE else C_WHITE, border_pt=1.2, shape_type=shp_t, radius=0.2)
        if shp_t == MSO_SHAPE.ROUNDED_RECTANGLE:
            dtf = dot.text_frame
            dtf.vertical_anchor = MSO_ANCHOR.MIDDLE
            dp = dtf.paragraphs[0]
            dp.alignment = PP_ALIGN.CENTER
            dr = dp.add_run()
            dr.text = "G"
            dr.font.name = FONT_MAIN
            dr.font.size = Pt(8)
            dr.font.bold = True
            dr.font.color.rgb = C_GOLD_BRIGHT
        add_textbox(s5, 9.98, ly + 0.08, 2.75, 0.24, title_l, font_size=9.5, bold=True, color=C_NAVY)
        add_textbox(s5, 9.98, ly + 0.32, 2.75, 0.24, sub_l, font_size=7.8, color=C_MUTED)
        if target_k:
            row_box.click_action.target_slide = nav_targets[target_k]
        ly += 0.72

    add_rect(s5, 9.46, 5.66, 3.34, 1.16, C_BLUE_SOFT, border_color=C_BLUE, border_pt=0.6, radius=0.08)
    add_textbox(s5, 9.58, 5.74, 3.10, 0.24, "Catatan Cakupan Geografis", font_size=8.8, bold=True, color=C_BLUE)
    add_textbox(
        s5,
        9.58,
        5.98,
        3.10,
        0.78,
        "• 41/41 mitra monitoring & 14/14 profil gudang memiliki koordinat GPS terverifikasi sumber.\n• Klik baris wilayah di atas untuk melihat peta zoom detail per kabupaten.",
        font_size=7.8,
        color=C_INK,
    )

    # =========================================================================
    # SLIDE 6: WILAYAH BOJONEGORO — PROFIL, PETA ZOOM & GRAFIK (20 MITRA)
    # =========================================================================
    bjn = g_map["Bojonegoro"]
    s6 = slides[5]
    set_slide_bg(s6, C_BG)
    add_header(s6, "DETAIL WILAYAH 1 · KABUPATEN BOJONEGORO (20 MITRA · 5 GUDANG)", "Wilayah Bojonegoro — Peta Sebaran, Kapasitas & Top Mitra", C_BLUE, 6, nav_targets, "Bojonegoro")

    bjn_kpis = [
        ("JUMLAH MITRA", f"{bjn['count']} Mitra", "5 Gudang BULOG · 9 Kec.", C_BLUE),
        ("GKP PENGADAAN", f"{fmt_ton(bjn['gkpProcured'], 0)} Ton", f"Porsi {bjn['shareGkp']:.1f}% Cabang", C_BLUE),
        ("GKP SUDAH OLAH", f"{fmt_ton(bjn['gkpMilled'], 0)} Ton", f"Realisasi {fmt_pct(bjn['millingRate'], 2)}", C_AZURE),
        ("HGL MASUK GUDANG", f"{fmt_ton(bjn['hglIn'], 0)} Ton", f"Rendemen HGL {fmt_pct(bjn['rendemenHgl'], 2)}", C_GREEN),
        ("KAPASITAS DRYING", bjn["dryingCap"]["label"], "Terbesar dari 4 wilayah", C_GOLD),
        ("KAPASITAS GILING", f"{fmt_id(bjn['millingCap']['hari'], 0)} Ton/Hari", f"+ {fmt_id(bjn['millingCap']['jam'], 0)} Ton/Jam · Rend. {fmt_pct(bjn['rendemenTotal'], 2)}", C_NAVY),
    ]
    for i, (l, v, sb, ac) in enumerate(bjn_kpis):
        add_kpi_card(s6, 0.35 + i * 2.12, 1.00, 2.02, 0.96, l.replace("OLHA", "OLAH"), v, sb, ac)

    # Left: Zoomed Interactive Map Bojonegoro (20 Mitra + 5 Gudang)
    bjn_pts = collect_map_points([bjn], include_warehouses=True)
    add_interactive_map(s6, bjn_pts, left=0.35, top=2.10, width=6.15, height=4.90, slug="bojonegoro", min_zoom=10, max_zoom=12, show_labels=False, pin_size=0.27)

    # Right-Top: Horizontal Bar Chart — Top 8 Mitra Bojonegoro
    add_rect(s6, 6.68, 2.10, 6.30, 2.86, C_WHITE, border_color=C_BORDER, border_pt=0.75, radius=0.06)
    add_textbox(s6, 6.84, 2.18, 6.0, 0.25, "Top 8 Mitra Terbesar Bojonegoro — GKP Pengadaan (Ton)", font_size=10.5, bold=True, color=C_NAVY)

    top8_bjn = list(reversed(bjn["partners"][:8]))
    cd_bjn_bar = CategoryChartData()
    cd_bjn_bar.categories = [f"{p['code']} · {short_name(p['name'].replace('CV ', '').replace('UD ', '').replace('PT ', ''), 17)}" for p in top8_bjn]
    cd_bjn_bar.add_series("GKP Pengadaan (Ton)", [round(float(p["metrics"]["gkp_procured"]["value"] or 0) / 1000.0, 1) for p in top8_bjn])
    ch_bjn_bar = s6.shapes.add_chart(XL_CHART_TYPE.BAR_CLUSTERED, Inches(6.78), Inches(2.44), Inches(6.10), Inches(2.46), cd_bjn_bar).chart
    style_chart_fonts(ch_bjn_bar, 7.5)
    ch_bjn_bar.has_title = False
    ch_bjn_bar.has_legend = False
    set_series_color(ch_bjn_bar.series[0], C_BLUE)
    ch_bjn_bar.value_axis.tick_labels.number_format = "#,##0"
    ch_bjn_bar.plots[0].has_data_labels = True
    ch_bjn_bar.plots[0].data_labels.number_format = "#,##0"
    ch_bjn_bar.plots[0].data_labels.font.size = Pt(7.2)

    # Right-Bottom Left: PIE CHART — Sebaran Kecamatan Bojonegoro
    add_rect(s6, 6.68, 5.08, 3.05, 1.92, C_WHITE, border_color=C_BORDER, border_pt=0.75, radius=0.06)
    add_textbox(s6, 6.80, 5.15, 2.85, 0.22, "Sebaran Mitra per Kecamatan (Pie)", font_size=9, bold=True, color=C_NAVY)
    top_kec = bjn["kecamatanBreakdown"][:4]
    other_kec = sum(c for _, c in bjn["kecamatanBreakdown"][4:])
    kec_labels = [k for k, _ in top_kec] + (["Lainnya"] if other_kec else [])
    kec_vals = [c for _, c in top_kec] + ([other_kec] if other_kec else [])
    cd_bjn_pie = CategoryChartData()
    cd_bjn_pie.categories = kec_labels
    cd_bjn_pie.add_series("Mitra", kec_vals)
    ch_bjn_pie = s6.shapes.add_chart(XL_CHART_TYPE.PIE, Inches(6.76), Inches(5.38), Inches(2.90), Inches(1.56), cd_bjn_pie).chart
    style_chart_fonts(ch_bjn_pie, 7)
    ch_bjn_pie.has_title = False
    ch_bjn_pie.has_legend = True
    ch_bjn_pie.legend.position = XL_LEGEND_POSITION.RIGHT
    ch_bjn_pie.legend.include_in_layout = False
    ch_bjn_pie.plots[0].has_data_labels = True
    ch_bjn_pie.plots[0].data_labels.show_value = True
    ch_bjn_pie.plots[0].data_labels.show_percentage = False
    ch_bjn_pie.plots[0].data_labels.font.size = Pt(7)
    pie_cols = [C_BLUE, C_AZURE, C_GREEN, C_GOLD_BRIGHT, C_MUTED]
    for i in range(len(kec_vals)):
        pt = ch_bjn_pie.series[0].points[i]
        pt.format.fill.solid()
        pt.format.fill.fore_color.rgb = pie_cols[i % len(pie_cols)]

    # Right-Bottom Right: 5 Gudang BULOG Bojonegoro Card
    add_rect(s6, 9.85, 5.08, 3.13, 1.92, C_WHITE, border_color=C_BORDER, border_pt=0.75, radius=0.06)
    add_textbox(s6, 9.98, 5.15, 2.90, 0.24, "5 Gudang BULOG Kab. Bojonegoro", font_size=9, bold=True, color=C_NAVY)
    wh_lines = "\n".join(
        f"• Gudang {w['name']} (Kec. {w.get('kecamatan') or '—'}) — HGL: {fmt_ton(w['totals']['hgl']['in']['value'], 0)} Ton"
        for w in bjn["warehouses"]
    )
    add_textbox(s6, 9.98, 5.42, 2.92, 1.50, wh_lines, font_size=7.6, color=C_TEXT)

    # =========================================================================
    # SLIDE 7: TABEL DETAIL BOJONEGORO (1/2: MITRA 1–10)
    # =========================================================================
    s7 = slides[6]
    set_slide_bg(s7, C_BG)
    add_header(s7, "DETAIL WILAYAH BOJONEGORO · BAGIAN 1 DARI 2", "Daftar Detail Mitra Makloon Bojonegoro (Mitra 1–10 dari 20)", C_BLUE, 7, nav_targets, "Bojonegoro")
    build_partner_table(s7, bjn["partners"][:10], bjn, left=0.35, top=1.06, width=12.63, start_idx=1, include_subtotal=False)
    add_rect(s7, 0.35, 5.20, 12.63, 1.65, C_WHITE, border_color=C_BORDER, border_pt=0.75, radius=0.06)
    add_rect(s7, 0.35, 5.20, 0.08, 1.65, C_BLUE, shape_type=MSO_SHAPE.RECTANGLE)
    add_textbox(s7, 0.56, 5.30, 12.2, 0.26, "CATATAN KINERJA TOP 10 MITRA BOJONEGORO", font_size=9.5, bold=True, color=C_NAVY)
    add_textbox(
        s7,
        0.56,
        5.60,
        12.2,
        1.15,
        "• Diurutkan dari volume pengadaan GKP terbesar. CV 44 Dewi Sri (DS · Kec. Ngasem) memimpin volume Bojonegoro sebesar 13.268,3 Ton dengan rendemen tertinggi 52,87%.\n"
        "• Konsentrasi sentra penggilingan berada di Kecamatan Balen (6 mitra: AI, BDW, SD, BAS, 9B, JUN) dan Kecamatan Baureno (3 mitra: LT, BS, S).\n"
        "• Seluruh baris tabel di atas adalah Native Table PowerPoint yang dapat diklik, diedit, dan disalin langsung.",
        font_size=8.8,
        color=C_TEXT,
    )

    # =========================================================================
    # SLIDE 8: TABEL DETAIL BOJONEGORO (2/2: MITRA 11–20 + SUBTOTAL)
    # =========================================================================
    s8 = slides[7]
    set_slide_bg(s8, C_BG)
    add_header(s8, "DETAIL WILAYAH BOJONEGORO · BAGIAN 2 DARI 2", "Daftar Detail Mitra Makloon Bojonegoro (Mitra 11–20 & Subtotal)", C_BLUE, 8, nav_targets, "Bojonegoro")
    build_partner_table(s8, bjn["partners"][10:], bjn, left=0.35, top=1.06, width=12.63, start_idx=11, include_subtotal=True, region_totals=bjn)
    add_rect(s8, 0.35, 5.45, 12.63, 1.48, C_WHITE, border_color=C_BORDER, border_pt=0.75, radius=0.06)
    add_textbox(s8, 0.55, 5.55, 12.2, 0.25, "REKAP SINGKAT 5 GUDANG BULOG KAB. BOJONEGORO", font_size=9.5, bold=True, color=C_NAVY)
    for i, w in enumerate(bjn["warehouses"]):
        wx = 0.55 + i * 2.48
        add_rect(s8, wx, 5.88, 2.36, 0.90, C_BLUE_SOFT, border_color=C_BORDER, border_pt=0.6, radius=0.08)
        add_textbox(s8, wx + 0.10, 5.93, 2.16, 0.24, f"Gudang {w['name']}", font_size=8.8, bold=True, color=C_NAVY)
        add_textbox(s8, wx + 0.10, 6.16, 2.16, 0.20, f"Kec. {w.get('kecamatan') or '—'}", font_size=7.5, color=C_MUTED)
        add_textbox(s8, wx + 0.10, 6.40, 2.16, 0.28, f"HGL Masuk: {fmt_ton(w['totals']['hgl']['in']['value'], 0)} Ton", font_size=8.2, bold=True, color=C_BLUE)

    # =========================================================================
    # SLIDE 9: WILAYAH LAMONGAN — PROFIL, PETA ZOOM & GRAFIK (14 MITRA)
    # =========================================================================
    lmg = g_map["Lamongan"]
    s9 = slides[8]
    set_slide_bg(s9, C_BG)
    add_header(s9, "DETAIL WILAYAH 2 · KABUPATEN LAMONGAN (14 MITRA · 7 GUDANG)", "Wilayah Lamongan — Peta Sebaran, Kapasitas & Top Mitra", C_GREEN, 9, nav_targets, "Lamongan")

    lmg_kpis = [
        ("JUMLAH MITRA", f"{lmg['count']} Mitra", "7 Gudang BULOG · 10 Kec.", C_GREEN),
        ("GKP PENGADAAN", f"{fmt_ton(lmg['gkpProcured'], 0)} Ton", f"Terbesar: {lmg['shareGkp']:.1f}% Cabang", C_GREEN),
        ("GKP SUDAH OLAH", f"{fmt_ton(lmg['gkpMilled'], 0)} Ton", "Realisasi 100,00% Selesai", C_BLUE),
        ("HGL MASUK GUDANG", f"{fmt_ton(lmg['hglIn'], 0)} Ton", f"Rendemen HGL {fmt_pct(lmg['rendemenHgl'], 2)}", C_GREEN),
        ("KAPASITAS DRYING", lmg["dryingCap"]["label"], f"Skala: {lmg['scaleCounts']['Menengah']} Menengah · {lmg['scaleCounts']['Kecil']} Kecil", C_GOLD),
        ("KAPASITAS GILING", lmg["millingCap"]["label"], f"Total Rend. {fmt_pct(lmg['rendemenTotal'], 2)}", C_NAVY),
    ]
    for i, (l, v, sb, ac) in enumerate(lmg_kpis):
        add_kpi_card(s9, 0.35 + i * 2.12, 1.00, 2.02, 0.96, l, v, sb, ac)

    # Left: Zoomed Interactive Map Lamongan (14 Mitra + 7 Gudang)
    lmg_pts = collect_map_points([lmg], include_warehouses=True)
    add_interactive_map(s9, lmg_pts, left=0.35, top=2.10, width=6.15, height=4.90, slug="lamongan", min_zoom=10, max_zoom=12, show_labels=False, pin_size=0.27)

    # Right-Top: Horizontal Bar — Top 8 Mitra Lamongan
    add_rect(s9, 6.68, 2.10, 6.30, 2.86, C_WHITE, border_color=C_BORDER, border_pt=0.75, radius=0.06)
    add_textbox(s9, 6.84, 2.18, 6.0, 0.25, "Top 8 Mitra Terbesar Lamongan — GKP Pengadaan (Ton)", font_size=10.5, bold=True, color=C_NAVY)

    top8_lmg = list(reversed(lmg["partners"][:8]))
    cd_lmg_bar = CategoryChartData()
    cd_lmg_bar.categories = [f"{p['code']} · {short_name(p['name'].replace('CV ', '').replace('UD ', '').replace('PT ', ''), 17)}" for p in top8_lmg]
    cd_lmg_bar.add_series("GKP Pengadaan (Ton)", [round(float(p["metrics"]["gkp_procured"]["value"] or 0) / 1000.0, 1) for p in top8_lmg])
    ch_lmg_bar = s9.shapes.add_chart(XL_CHART_TYPE.BAR_CLUSTERED, Inches(6.78), Inches(2.44), Inches(6.10), Inches(2.46), cd_lmg_bar).chart
    style_chart_fonts(ch_lmg_bar, 7.5)
    ch_lmg_bar.has_title = False
    ch_lmg_bar.has_legend = False
    set_series_color(ch_lmg_bar.series[0], C_GREEN)
    ch_lmg_bar.value_axis.tick_labels.number_format = "#,##0"
    ch_lmg_bar.plots[0].has_data_labels = True
    ch_lmg_bar.plots[0].data_labels.number_format = "#,##0"
    ch_lmg_bar.plots[0].data_labels.font.size = Pt(7.2)

    # Right-Bottom Left: DOUGHNUT CHART — Skala Kapasitas Mitra Lamongan
    add_rect(s9, 6.68, 5.08, 3.05, 1.92, C_WHITE, border_color=C_BORDER, border_pt=0.75, radius=0.06)
    add_textbox(s9, 6.80, 5.15, 2.85, 0.22, "Komposisi Skala Mitra (Doughnut)", font_size=9, bold=True, color=C_NAVY)
    cd_lmg_sc = CategoryChartData()
    sc_items = [(k, v) for k, v in lmg["scaleCounts"].items() if v > 0]
    cd_lmg_sc.categories = [k for k, _ in sc_items]
    cd_lmg_sc.add_series("Mitra", [v for _, v in sc_items])
    ch_lmg_sc = s9.shapes.add_chart(XL_CHART_TYPE.DOUGHNUT, Inches(6.76), Inches(5.38), Inches(2.90), Inches(1.56), cd_lmg_sc).chart
    style_chart_fonts(ch_lmg_sc, 7)
    ch_lmg_sc.has_title = False
    ch_lmg_sc.has_legend = True
    ch_lmg_sc.legend.position = XL_LEGEND_POSITION.RIGHT
    ch_lmg_sc.legend.include_in_layout = False
    ch_lmg_sc.plots[0].has_data_labels = True
    ch_lmg_sc.plots[0].data_labels.show_value = True
    ch_lmg_sc.plots[0].data_labels.show_percentage = False
    ch_lmg_sc.plots[0].data_labels.font.size = Pt(7.5)
    sc_cols = [C_GREEN, C_BLUE, C_GOLD_BRIGHT]
    for i in range(len(sc_items)):
        pt = ch_lmg_sc.series[0].points[i]
        pt.format.fill.solid()
        pt.format.fill.fore_color.rgb = sc_cols[i % len(sc_cols)]

    # Right-Bottom Right: 7 Gudang BULOG Lamongan
    add_rect(s9, 9.85, 5.08, 3.13, 1.92, C_WHITE, border_color=C_BORDER, border_pt=0.75, radius=0.06)
    add_textbox(s9, 9.98, 5.15, 2.90, 0.24, "7 Gudang BULOG Kab. Lamongan", font_size=9, bold=True, color=C_NAVY)
    lmg_wh_lines = "\n".join(
        f"• {w['name']} ({w.get('kecamatan') or '—'}) — HGL: {fmt_ton(w['totals']['hgl']['in']['value'], 0)} Ton"
        for w in lmg["warehouses"]
    )
    add_textbox(s9, 9.98, 5.38, 2.94, 1.56, lmg_wh_lines, font_size=7.0, color=C_TEXT)

    # =========================================================================
    # SLIDE 10: TABEL DETAIL LENGKAP 14 MITRA LAMONGAN + SUBTOTAL
    # =========================================================================
    s10 = slides[9]
    set_slide_bg(s10, C_BG)
    add_header(s10, "DETAIL WILAYAH LAMONGAN · LENGKAP 14 MITRA", "Daftar Detail Seluruh Mitra Makloon Lamongan & Subtotal", C_GREEN, 10, nav_targets, "Lamongan")
    build_partner_table(s10, lmg["partners"], lmg, left=0.35, top=1.02, width=12.63, start_idx=1, include_subtotal=True, region_totals=lmg)
    add_rect(s10, 0.35, 6.18, 12.63, 0.86, C_GREEN_SOFT, border_color=C_GREEN, border_pt=0.6, radius=0.06)
    add_textbox(
        s10,
        0.52,
        6.26,
        12.3,
        0.70,
        "Ringkasan Wilayah Lamongan: Kontributor pengadaan terbesar cabang (90.658 Ton / 53,0%) dengan 100% realisasi pengolahan. "
        "4 mitra raksasa (>10.000 Ton) berada di Lamongan: CV As Surya Abadi Putra Mandiri (22.026 Ton), PT Aneka Tani Sejahtera (14.654 Ton), UD Mitra Makmur (11.265 Ton), dan CV Al Jazeera Harvest (10.380 Ton).",
        font_size=8.4,
        color=C_INK,
    )

    # =========================================================================
    # SLIDE 11: WILAYAH TUBAN — PROFIL, PETA ZOOM, GRAFIK & DETAIL 3 MITRA
    # =========================================================================
    tbn = g_map["Tuban"]
    s11 = slides[10]
    set_slide_bg(s11, C_BG)
    add_header(s11, "DETAIL WILAYAH 3 · KABUPATEN TUBAN (3 MITRA · 2 GUDANG)", "Wilayah Tuban — Peta Sebaran, Grafik & Detail Lengkap 3 Mitra", C_GOLD, 11, nav_targets, "Tuban")

    tbn_kpis = [
        ("JUMLAH MITRA", f"{tbn['count']} Mitra", "2 Gudang BULOG (Semanding)", C_GOLD),
        ("GKP PENGADAAN", f"{fmt_ton(tbn['gkpProcured'], 0)} Ton", f"Porsi {tbn['shareGkp']:.1f}% Cabang", C_GOLD),
        ("GKP SUDAH OLAH", f"{fmt_ton(tbn['gkpMilled'], 0)} Ton", "Realisasi 100,00% Selesai", C_BLUE),
        ("HGL MASUK GUDANG", f"{fmt_ton(tbn['hglIn'], 0)} Ton", f"Tertinggi: {fmt_pct(tbn['rendemenHgl'], 2)}", C_GREEN),
        ("KAPASITAS DRYING", tbn["dryingCap"]["label"], "Didominasi CV Barokah (170 T/H)", C_GOLD),
        ("KAPASITAS GILING", f"{fmt_id(tbn['millingCap']['hari'], 0)} Ton/Hari", f"+ {fmt_id(tbn['millingCap']['jam'], 0)} Ton/Jam · Rend. {fmt_pct(tbn['rendemenTotal'], 2)}", C_NAVY),
    ]
    for i, (l, v, sb, ac) in enumerate(tbn_kpis):
        add_kpi_card(s11, 0.35 + i * 2.12, 1.00, 2.02, 0.94, l, v, sb, ac)

    # Left: Zoomed Interactive Map Tuban (3 Mitra + 2 Gudang WITH EDITABLE CALLOUT LABELS!)
    tbn_pts = collect_map_points([tbn], include_warehouses=True)
    add_interactive_map(s11, tbn_pts, left=0.35, top=2.06, width=5.60, height=3.15, slug="tuban", min_zoom=10, max_zoom=11, show_labels=True, pin_size=0.28)

    # Right: Clustered Column Chart comparing 3 Tuban partners + 2 Warehouse cards
    add_rect(s11, 6.12, 2.06, 6.86, 2.18, C_WHITE, border_color=C_BORDER, border_pt=0.75, radius=0.06)
    add_textbox(s11, 6.28, 2.13, 6.50, 0.24, "Perbandingan GKP Pengadaan vs HGL Masuk — 3 Mitra Tuban (Column Chart)", font_size=10, bold=True, color=C_NAVY)
    cd_tbn = CategoryChartData()
    cd_tbn.categories = [f"{p['code']} · {p['name']}" for p in tbn["partners"]]
    cd_tbn.add_series("GKP Pengadaan (Ton)", [round(float(p["metrics"]["gkp_procured"]["value"] or 0) / 1000.0, 1) for p in tbn["partners"]])
    cd_tbn.add_series("HGL Masuk (Ton)", [round(float(p["metrics"]["hgl_in"]["value"] or 0) / 1000.0, 1) for p in tbn["partners"]])
    ch_tbn = s11.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(6.22), Inches(2.38), Inches(6.65), Inches(1.80), cd_tbn).chart
    style_chart_fonts(ch_tbn, 7.5)
    ch_tbn.has_title = False
    ch_tbn.has_legend = True
    ch_tbn.legend.position = XL_LEGEND_POSITION.TOP
    ch_tbn.legend.include_in_layout = False
    set_series_color(ch_tbn.series[0], C_GOLD_BRIGHT)
    set_series_color(ch_tbn.series[1], C_GREEN)
    ch_tbn.plots[0].has_data_labels = True
    ch_tbn.plots[0].data_labels.number_format = "#,##0"
    ch_tbn.plots[0].data_labels.font.size = Pt(7.5)

    # 2 Warehouse Cards under chart
    for i, w in enumerate(tbn["warehouses"]):
        wx = 6.12 + i * 3.49
        add_rect(s11, wx, 4.34, 3.37, 0.87, C_GOLD_SOFT, border_color=C_GOLD, border_pt=0.75, radius=0.08)
        add_textbox(s11, wx + 0.14, 4.41, 3.10, 0.24, f"Gudang {w['name']} (Kec. {w.get('kecamatan') or 'Semanding'})", font_size=9, bold=True, color=C_NAVY)
        add_textbox(s11, wx + 0.14, 4.66, 3.10, 0.45, f"HGL Masuk: {fmt_ton(w['totals']['hgl']['in']['value'], 0)} Ton · Sisa Bekatul: {fmt_ton(w['totals']['bran']['stock']['value'], 1)} Ton", font_size=8, color=C_TEXT)

    # Bottom: Full Table 3 Tuban Partners + Subtotal
    build_partner_table(s11, tbn["partners"], tbn, left=0.35, top=5.32, width=12.63, start_idx=1, include_subtotal=True, region_totals=tbn)

    # =========================================================================
    # SLIDE 12: MITRA LUAR WILAYAH — NGAWI, GRESIK & PROBOLINGGO (4 MITRA)
    # =========================================================================
    luar = g_map["Luar Wilayah"]
    s12 = slides[11]
    set_slide_bg(s12, C_BG)
    add_header(s12, "DETAIL WILAYAH 4 · MITRA LUAR WILAYAH KERJA (NGAWI · GRESIK · PROBOLINGGO)", "Mitra Luar Wilayah — Peta Sebaran, Grafik & Detail 4 Mitra", C_PURPLE, 12, nav_targets, "Luar Wilayah")

    luar_kpis = [
        ("JUMLAH MITRA", f"{luar['count']} Mitra", "Ngawi (2) · Gresik (1) · Probolinggo (1)", C_PURPLE),
        ("GKP PENGADAAN", f"{fmt_ton(luar['gkpProcured'], 0)} Ton", f"Porsi {luar['shareGkp']:.1f}% Cabang", C_PURPLE),
        ("GKP SUDAH OLAH", f"{fmt_ton(luar['gkpMilled'], 0)} Ton", "Realisasi 100,00% Selesai", C_BLUE),
        ("HGL MASUK GUDANG", f"{fmt_ton(luar['hglIn'], 0)} Ton", f"Rendemen HGL {fmt_pct(luar['rendemenHgl'], 2)}", C_GREEN),
        ("KAPASITAS DRYING", luar["dryingCap"]["label"], "Data CV JBU belum terisi di master", C_GOLD),
        ("KAPASITAS GILING", luar["millingCap"]["label"], f"Total Rend. {fmt_pct(luar['rendemenTotal'], 2)}", C_NAVY),
    ]
    for i, (l, v, sb, ac) in enumerate(luar_kpis):
        add_kpi_card(s12, 0.35 + i * 2.12, 1.00, 2.02, 0.94, l, v, sb, ac)

    # Left: Zoomed Map Jawa Timur covering Ngawi, Gresik, Probolinggo WITH CALLOUT LABELS!
    luar_pts = collect_map_points([luar], include_warehouses=False)
    add_interactive_map(s12, luar_pts, left=0.35, top=2.06, width=5.60, height=2.92, slug="luar_wilayah", min_zoom=8, max_zoom=9, show_labels=True, pin_size=0.28)

    # Right: Horizontal Bar Chart comparing 4 Luar Wilayah partners
    add_rect(s12, 6.12, 2.06, 6.86, 2.12, C_WHITE, border_color=C_BORDER, border_pt=0.75, radius=0.06)
    add_textbox(s12, 6.28, 2.13, 6.50, 0.24, "Perbandingan Volume GKP & HGL — 4 Mitra Luar Wilayah (Horizontal Bar)", font_size=10, bold=True, color=C_NAVY)
    cd_luar = CategoryChartData()
    cd_luar.categories = [f"{p['code']} ({p['kabupaten']})" for p in reversed(luar["partners"])]
    cd_luar.add_series("GKP Pengadaan (Ton)", [round(float(p["metrics"]["gkp_procured"]["value"] or 0) / 1000.0, 1) for p in reversed(luar["partners"])])
    cd_luar.add_series("HGL Masuk (Ton)", [round(float(p["metrics"]["hgl_in"]["value"] or 0) / 1000.0, 1) for p in reversed(luar["partners"])])
    ch_luar = s12.shapes.add_chart(XL_CHART_TYPE.BAR_CLUSTERED, Inches(6.22), Inches(2.38), Inches(6.65), Inches(1.74), cd_luar).chart
    style_chart_fonts(ch_luar, 7.5)
    ch_luar.has_title = False
    ch_luar.has_legend = True
    ch_luar.legend.position = XL_LEGEND_POSITION.TOP
    ch_luar.legend.include_in_layout = False
    set_series_color(ch_luar.series[0], C_PURPLE)
    set_series_color(ch_luar.series[1], C_GREEN)
    ch_luar.plots[0].has_data_labels = True
    ch_luar.plots[0].data_labels.number_format = "#,##0"
    ch_luar.plots[0].data_labels.font.size = Pt(7.5)

    # Note card
    add_rect(s12, 6.12, 4.26, 6.86, 0.72, C_PURPLE_SOFT, border_color=C_PURPLE, border_pt=0.7, radius=0.08)
    add_textbox(
        s12,
        6.26,
        4.32,
        6.60,
        0.60,
        "Catatan Pemisahan Wilayah: Keempat mitra ini beralamat fisik di luar Bojonegoro/Lamongan/Tuban (Kab. Ngawi, Gresik, Probolinggo), "
        "namun tetap tercatat dalam kontrak pengolahan KC Bojonegoro dengan total kontribusi 15.862 Ton GKP (9,3%).",
        font_size=7.8,
        color=C_INK,
    )

    # Bottom: Full Table 4 Luar Wilayah Partners + Subtotal
    build_partner_table(s12, luar["partners"], luar, left=0.35, top=5.08, width=12.63, start_idx=1, include_subtotal=True, region_totals=luar)

    # =========================================================================
    # SLIDE 13: REKAPITULASI KONSOLIDASI & KESIMPULAN EKSEKUTIF
    # =========================================================================
    s13 = slides[12]
    set_slide_bg(s13, C_BG)
    add_header(s13, "PENUTUP · KONSOLIDASI 41 MITRA MAKLOON KC BOJONEGORO", "Rekapitulasi Konsolidasi 4 Wilayah & Kesimpulan Eksekutif", C_NAVY, 13, nav_targets, "overview")

    # Consolidated Native Table (4 Regions + Grand Total)
    tbl_s = s13.shapes.add_table(6, 9, Inches(0.35), Inches(1.06), Inches(12.63), Inches(2.55))
    t13 = tbl_s.table
    c_props = [1.85, 0.78, 0.85, 1.55, 1.45, 0.90, 1.40, 1.00, 2.85]
    sc13 = 12.63 / sum(c_props)
    for i, cw in enumerate(c_props):
        t13.columns[i].width = Inches(cw * sc13)

    h13 = [
        ("Wilayah", PP_ALIGN.LEFT),
        ("Mitra", PP_ALIGN.CENTER),
        ("Gudang", PP_ALIGN.CENTER),
        ("GKP Pengadaan (Ton)", PP_ALIGN.RIGHT),
        ("GKP Olah (Ton)", PP_ALIGN.RIGHT),
        ("% Olah", PP_ALIGN.RIGHT),
        ("HGL Masuk (Ton)", PP_ALIGN.RIGHT),
        ("Rend. HGL", PP_ALIGN.RIGHT),
        ("Total Kapasitas (Drying / Giling)", PP_ALIGN.LEFT),
    ]
    for ci, (ht, al) in enumerate(h13):
        style_cell(t13.cell(0, ci), ht, font_size=8.5, bold=True, color=C_WHITE, fill_color=C_NAVY, align=al)

    for ri, g in enumerate(groups):
        r = ri + 1
        st = REGION_STYLE[g["key"]]
        bg = C_WHITE if ri % 2 == 0 else C_ROW_ALT
        vals = [
            (g["label"], PP_ALIGN.LEFT, True, st["color"]),
            (str(g["count"]), PP_ALIGN.CENTER, True, C_INK),
            (str(g["warehouseCount"]) if g["warehouseCount"] else "—", PP_ALIGN.CENTER, False, C_MUTED),
            (f"{fmt_ton(g['gkpProcured'], 0)} ({g['shareGkp']:.1f}%)", PP_ALIGN.RIGHT, True, C_INK),
            (fmt_ton(g["gkpMilled"], 0), PP_ALIGN.RIGHT, False, C_TEXT),
            (fmt_pct(g["millingRate"], 2), PP_ALIGN.RIGHT, False, C_TEXT),
            (fmt_ton(g["hglIn"], 0), PP_ALIGN.RIGHT, True, C_INK),
            (fmt_pct(g["rendemenHgl"], 2), PP_ALIGN.RIGHT, True, st["color"]),
            (f"{g['dryingCap']['label']}  |  {g['millingCap']['label']}", PP_ALIGN.LEFT, False, C_TEXT),
        ]
        for ci, (v, al, bld, col) in enumerate(vals):
            style_cell(t13.cell(r, ci), v, font_size=8.5, bold=bld, color=col, fill_color=bg, align=al)

    # Grand total row
    gvals = [
        ("TOTAL CABANG BOJONEGORO", PP_ALIGN.LEFT, True, C_WHITE),
        (str(grand["partners"]), PP_ALIGN.CENTER, True, C_GOLD_BRIGHT),
        (str(grand["warehouses"]), PP_ALIGN.CENTER, True, C_GOLD_BRIGHT),
        (f"{fmt_ton(grand['gkpProcured'], 0)} (100%)", PP_ALIGN.RIGHT, True, C_WHITE),
        (fmt_ton(grand["gkpMilled"], 0), PP_ALIGN.RIGHT, True, C_WHITE),
        (fmt_pct(grand["millingRate"], 2), PP_ALIGN.RIGHT, True, C_GOLD_BRIGHT),
        (fmt_ton(grand["hglIn"], 0), PP_ALIGN.RIGHT, True, C_WHITE),
        (fmt_pct(grand["rendemenHgl"], 2), PP_ALIGN.RIGHT, True, C_GOLD_BRIGHT),
        (f"{grand['dryingCap']['label']}  |  {grand['millingCap']['label']}", PP_ALIGN.LEFT, True, C_WHITE),
    ]
    for ci, (v, al, bld, col) in enumerate(gvals):
        style_cell(t13.cell(5, ci), v, font_size=8.5, bold=bld, color=col, fill_color=C_NAVY, align=al)

    # 4 Strategic Takeaway Cards
    takeaways = [
        ("1. Pusat Volume di Lamongan", C_GREEN,
         "14 mitra Lamongan mengolah 53,0% total GKP cabang (90.658 Ton) dengan realisasi 100% dan didukung 7 kompleks gudang BULOG strategis."),
        ("2. Basis Kapasitas di Bojonegoro", C_BLUE,
         "20 mitra Bojonegoro menopang kapasitas drying terbesar (1.480 Ton/Hari) dengan rendemen HGL 52,05%. Sisa belum olah 1.297 Ton terfokus di Bojonegoro."),
        ("3. Efisiensi Tertinggi di Tuban", C_GOLD,
         "Meski hanya 3 mitra (5.749 Ton), Tuban mencatat rendemen HGL tertinggi (52,07%) dan total rendemen produk 58,19%, didukung Gudang Gedongombo & Wire."),
        ("4. Penguatan Mitra Luar Wilayah", C_PURPLE,
         "4 mitra dari Ngawi, Gresik & Probolinggo menyumbang 15.862 Ton (9,3%) dengan realisasi 100%. Disarankan melengkapi profil kapasitas CV JBU (Probolinggo)."),
    ]
    for idx, (head, col, body) in enumerate(takeaways):
        x = 0.35 + idx * 3.19
        add_rect(s13, x, 3.84, 3.06, 3.12, C_WHITE, border_color=C_BORDER, border_pt=0.75, radius=0.06)
        add_rect(s13, x, 3.84, 3.06, 0.10, col, shape_type=MSO_SHAPE.RECTANGLE)
        add_textbox(s13, x + 0.16, 4.06, 2.74, 0.48, head, font_size=11.5, bold=True, color=col)
        add_textbox(s13, x + 0.16, 4.62, 2.74, 2.15, body, font_size=9.5, color=C_TEXT)

    prs.save(str(OUTPUT_PPTX))
    print(f"BERHASIL membuat PPTX: {OUTPUT_PPTX} ({OUTPUT_PPTX.stat().st_size:,} bytes)")
    print(f"Total slide: {len(prs.slides)}")


if __name__ == "__main__":
    build_presentation()

