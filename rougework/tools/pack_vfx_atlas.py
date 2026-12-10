"""
Post-process Blender 3D VFX sprites with signature-hue luminous bloom,
generate a dark-background review contact sheet, and pack into a WebP atlas.
"""
import json
import os
from PIL import Image, ImageDraw, ImageFilter

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROUGEWORK_DIR = os.path.dirname(SCRIPT_DIR)
SRC_DIR = os.path.join(ROUGEWORK_DIR, "art-review", "2026-12-05", "blender-vfx")
OUT_ATLAS = os.path.join(ROUGEWORK_DIR, "assets", "combat-vfx-atlas.webp")
OUT_META = os.path.join(SRC_DIR, "atlas-meta.json")
OUT_CONTACT = os.path.join(SRC_DIR, "contact-sheet-bloomed.png")

# (key, filename, bloom_strength, bloom_tint_rgb)
SPRITES = [
    ("slash_moon", "01_slash_moon.png", 1.10, (0.58, 0.22, 1.00)),
    ("slash_moon_evolved", "01_slash_moon_evolved.png", 1.10, (0.88, 0.50, 1.00)),
    ("star_arrow", "02_star_arrow.png", 1.00, (0.15, 0.85, 1.00)),
    ("star_arrow_giant", "02_star_arrow_giant.png", 1.05, (0.35, 0.88, 1.00)),
    ("ember_orb_0", "03_ember_orb_0.png", 1.15, (1.00, 0.36, 0.04)),
    ("ember_orb_1", "03_ember_orb_1.png", 1.15, (1.00, 0.36, 0.04)),
    ("ember_orb_2", "03_ember_orb_2.png", 1.15, (1.00, 0.36, 0.04)),
    ("ember_blast_0", "03_ember_blast_0.png", 1.05, (1.00, 0.34, 0.04)),
    ("ember_blast_1", "03_ember_blast_1.png", 1.05, (1.00, 0.34, 0.04)),
    ("storm_orb_0", "04_storm_orb_0.png", 1.15, (0.14, 0.76, 1.00)),
    ("storm_orb_1", "04_storm_orb_1.png", 1.15, (0.14, 0.76, 1.00)),
    ("nova_meteor", "05_nova_meteor.png", 1.05, (1.00, 0.34, 0.04)),
    ("nova_impact_0", "05_nova_impact_0.png", 1.10, (1.00, 0.32, 0.04)),
    ("nova_impact_1", "05_nova_impact_1.png", 1.10, (1.00, 0.32, 0.04)),
    ("frost_shard", "06_frost_shard.png", 0.90, (0.25, 0.80, 1.00)),
    ("frost_cluster", "06_frost_cluster.png", 0.80, (0.22, 0.75, 1.00)),
    ("skybolt_0", "07_skybolt_0.png", 1.15, (0.20, 0.52, 1.00)),
    ("skybolt_1", "07_skybolt_1.png", 1.15, (0.20, 0.52, 1.00)),
    ("gale_vortex_0", "08_gale_vortex_0.png", 0.75, (0.50, 0.92, 0.92)),
    ("gale_vortex_1", "08_gale_vortex_1.png", 0.75, (0.50, 0.92, 0.92)),
    ("gale_vortex_2", "08_gale_vortex_2.png", 0.75, (0.50, 0.92, 0.92)),
]


def apply_luminous_bloom(im: Image.Image, strength: float = 1.0, tint=(1.0, 1.0, 1.0)) -> Image.Image:
    """Apply signature-tinted 2-radius optical bloom without desaturating the base render."""
    im = im.convert("RGBA")
    w, h = im.size
    px = im.load()
    tr, tg, tb = tint

    bright = Image.new("RGB", (w, h), (0, 0, 0))
    bpx = bright.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            af = a / 255.0
            pr, pg, pb = r * af, g * af, b * af
            luma = 0.2126 * pr + 0.7152 * pg + 0.0722 * pb
            if luma > 48.0:
                gain = min(1.0, (luma - 48.0) / 145.0) * strength
                bpx[x, y] = (
                    min(255, int((pr * 0.5 + luma * 0.5 * tr) * gain)),
                    min(255, int((pg * 0.5 + luma * 0.5 * tg) * gain)),
                    min(255, int((pb * 0.5 + luma * 0.5 * tb) * gain)),
                )

    g1 = bright.filter(ImageFilter.GaussianBlur(radius=3.5))
    g2 = bright.filter(ImageFilter.GaussianBlur(radius=11.0))
    g1p = g1.load()
    g2p = g2.load()

    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    opx = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            af = a / 255.0
            gr = g1p[x, y][0] * 0.42 + g2p[x, y][0] * 0.55
            gg = g1p[x, y][1] * 0.42 + g2p[x, y][1] * 0.55
            gb = g1p[x, y][2] * 0.42 + g2p[x, y][2] * 0.55

            # Soft-screen bloom on top of premultiplied base so saturated colors never wash out to white!
            br, bg_c, bb = r * af, g * af, b * af
            pr = br + gr * (1.0 - br / 340.0)
            pg = bg_c + gg * (1.0 - bg_c / 340.0)
            pb = bb + gb * (1.0 - bb / 340.0)

            bloom_a = min(255.0, max(gr, gg, gb) * 1.12)
            na = max(float(a), bloom_a)
            if na <= 0.5:
                opx[x, y] = (0, 0, 0, 0)
            else:
                naf = na / 255.0
                opx[x, y] = (
                    min(255, int(pr / naf)),
                    min(255, int(pg / naf)),
                    min(255, int(pb / naf)),
                    min(255, int(na)),
                )
    return out


def pack_atlas(items, max_width=1060, pad=4):
    ordered = sorted(items, key=lambda it: (-it[1].height, -it[1].width))
    x, y, row_h = pad, pad, 0
    placed = {}
    for key, im in ordered:
        w, h = im.size
        if x + w + pad > max_width:
            x = pad
            y += row_h + pad
            row_h = 0
        placed[key] = (x, y, w, h, im)
        x += w + pad
        row_h = max(row_h, h)
    atlas_h = y + row_h + pad
    atlas = Image.new("RGBA", (max_width, atlas_h), (0, 0, 0, 0))
    meta = {}
    for key, (px, py, w, h, im) in placed.items():
        atlas.paste(im, (px, py))
        meta[key] = {"x": px, "y": py, "w": w, "h": h}
    return atlas, meta


def main():
    bloomed = []
    for key, fname, bstr, tint in SPRITES:
        path = os.path.join(SRC_DIR, fname)
        im = Image.open(path).convert("RGBA")
        bim = apply_luminous_bloom(im, strength=bstr, tint=tint)
        bloomed.append((key, bim))

    cols = 5
    rows = (len(bloomed) + cols - 1) // cols
    cell = 260
    sheet = Image.new("RGBA", (cols * cell, rows * cell), (16, 20, 32, 255))
    draw = ImageDraw.Draw(sheet)
    for idx, (key, bim) in enumerate(bloomed):
        thumb = bim.copy()
        thumb.thumbnail((cell - 16, cell - 30), Image.LANCZOS)
        cx = (idx % cols) * cell + (cell - thumb.width) // 2
        cy = (idx // cols) * cell + 22 + (cell - 30 - thumb.height) // 2
        sheet.alpha_composite(thumb, (cx, cy))
        draw.rectangle(
            [(idx % cols) * cell, (idx // cols) * cell, (idx % cols + 1) * cell - 1, (idx // cols + 1) * cell - 1],
            outline=(48, 56, 78, 255),
        )
        draw.text(((idx % cols) * cell + 8, (idx // cols) * cell + 5), key, fill=(225, 235, 255, 255))
    sheet.save(OUT_CONTACT)
    print(f"Saved contact sheet: {OUT_CONTACT}")

    atlas, meta = pack_atlas(bloomed, max_width=1060, pad=4)
    os.makedirs(os.path.dirname(OUT_ATLAS), exist_ok=True)
    atlas.save(OUT_ATLAS, "WEBP", quality=86, method=6)
    size_kb = os.path.getsize(OUT_ATLAS) / 1024.0

    with open(OUT_META, "w", encoding="utf-8") as f:
        json.dump({"width": atlas.width, "height": atlas.height, "frames": meta}, f, indent=2)
    print(f"Saved WebP atlas: {OUT_ATLAS} ({atlas.width}x{atlas.height}, {size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
