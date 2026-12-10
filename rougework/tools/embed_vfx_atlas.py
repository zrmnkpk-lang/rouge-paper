"""Embed combat-vfx-atlas.webp and atlas-meta.json into rougework/ashen-vigil.html."""
import base64
import json
import os
import re

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROUGEWORK_DIR = os.path.dirname(SCRIPT_DIR)
HTML_PATH = os.path.join(ROUGEWORK_DIR, "ashen-vigil.html")
ATLAS_PATH = os.path.join(ROUGEWORK_DIR, "assets", "combat-vfx-atlas.webp")
META_PATH = os.path.join(ROUGEWORK_DIR, "art-review", "2026-12-05", "blender-vfx", "atlas-meta.json")

with open(ATLAS_PATH, "rb") as f:
    b64 = base64.b64encode(f.read()).decode("ascii")
with open(META_PATH, "r", encoding="utf-8") as f:
    meta = json.load(f)["frames"]

data_url = f"data:image/webp;base64,{b64}"
meta_js = json.dumps(meta, separators=(",", ":"))

with open(HTML_PATH, "r", encoding="utf-8") as f:
    html = f.read()

anchor = "let heroAttackAtlasReady = false;"
assert anchor in html, "Anchor not found in ashen-vigil.html!"

block = (
    anchor + "\n"
    + f'const COMBAT_VFX_ATLAS_URL = "{data_url}";\n'
    + f"const COMBAT_VFX_META = {meta_js};\n"
    + "const combatVfxSprites = {};\n"
    + "let combatVfxReady = false;"
)

if "const COMBAT_VFX_ATLAS_URL =" in html:
    html = re.sub(
        r"let heroAttackAtlasReady = false;\r?\nconst COMBAT_VFX_ATLAS_URL = .*?let combatVfxReady = false;",
        block,
        html,
        count=1,
        flags=re.S,
    )
else:
    html = html.replace(anchor, block, 1)

with open(HTML_PATH, "w", encoding="utf-8") as f:
    f.write(html)

print(f"Embedded COMBAT_VFX_ATLAS_URL into ashen-vigil.html ({len(b64) // 1024} KB base64)")
