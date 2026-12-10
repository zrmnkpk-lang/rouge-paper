"""Pack generated sheets on the ART_SPEC cell grid. Requires Pillow, NumPy and SciPy."""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

SHEETS = {
    "hero": (512, "hunter_idle hunter_walk_a hunter_walk_b hunter_shoot hunter_lantern hunter_dash hunter_kneel hunter_hurt"),
    "creatures": (512, "skitter_disguise skitter_idle skitter_walk skitter_attack prism_idle prism_float prism_attack prism_hurt shell_dormant shell_walk shell_shield shell_charge barghest_run_a barghest_leap boss_idle boss_cast"),
    "mechanisms": (512, "bone_pin crow_bell oilpaper_canopy herb_porch brazier_unlit brazier_flame totem_antlers totem_crescent hollow_door_l hollow_door_r blood_root breakable_wall witch_grimoire witcher_wagon rune_gate_arch rune_gate_swirl"),
    "icons": (256, "stamp_village stamp_mill stamp_weald stamp_ring stamp_altar stamp_portal pin_wolf_wax origami_array_seal item_swallow item_bolts item_incense item_herb_bundle item_nekker_claw item_rune_shard item_witch_notes item_leshen_heart"),
    "fx": (256, "fx_bolt_card fx_curse_wisp fx_hit_star fx_thorn_row fx_crow_flap_a fx_crow_flap_b fx_ogham_phases fx_rain_ring"),
}
parser = argparse.ArgumentParser()
parser.add_argument("sheet", type=Path)
parser.add_argument("kind", choices=SHEETS)
parser.add_argument("output", type=Path)
parser.add_argument("--original", type=Path, help="Earlier 4-by-2 hunter and bestiary source")
parser.add_argument("--original-actions", type=Path, help="Earlier 2-by-2 bestiary action source")
parser.add_argument("--action-sheet", type=Path, help="Second 2-by-2 sheet for the high resolution hero")
args = parser.parse_args()
if args.action_sheet and (args.kind != "hero" or args.original):
    parser.error("--action-sheet is for the illustrated hero pair")
if bool(args.original) != bool(args.original_actions) or (args.original and args.kind not in ("hero", "creatures")):
    parser.error("Supply both original cast sheets when restoring the hero or creatures")
cell, keys = SHEETS[args.kind]
names = keys.split()
cols, rows = 4,len(names)//4
def read_sheet(path):
    pixels = np.array(Image.open(path).convert("RGBA"))
    if np.percentile(pixels[:, :, 3], 10) > 225:
        color = pixels[:, :, :3].astype(float)
        pixels[:, :, 3] = np.clip((255-color.min(axis=2)-3)*32, 0, 255).astype("uint8")
    return pixels

def gutters(profile, count):
    size=len(profile)
    cuts=[0]
    for i in range(1,count):
        nominal=size*i/count
        span=size/count*.21
        lo,hi=round(nominal-span),round(nominal+span)
        weights=ndimage.uniform_filter1d(profile.astype(float),size=5)
        penalty=((np.arange(lo,hi)-nominal)/span)**2*.02*profile.max()
        cuts.append(lo+int(np.argmin(weights[lo:hi]+penalty)))
    return cuts+[size]

def exterior(mask):
    # Trace the outermost contours of the cut stock using marching-square edges.
    # Keep the principal connected component's perimeter; interior holes stay in the alpha.
    ys,xs=np.nonzero(mask)
    edges={}
    for y,x in zip(ys,xs):
        if y==0 or not mask[y-1,x]:edges[(x,y)]=(x+1,y)
        if x+1==mask.shape[1] or not mask[y,x+1]:edges[(x+1,y)]=(x+1,y+1)
        if y+1==mask.shape[0] or not mask[y+1,x]:edges[(x+1,y+1)]=(x,y+1)
        if x==0 or not mask[y,x-1]:edges[(x,y+1)]=(x,y)
    contours=[]
    while edges:
        p=next(iter(edges));loop=[]
        while p in edges:
            loop.append(p);p=edges.pop(p)
        if len(loop)>3:contours.append(loop)
    outline=max(contours,key=len)
    h,w=mask.shape
    return [[round(float(x/w),4),round(float(1-y/h),4)] for x,y in outline[::max(1,len(outline)//100)]]

def cells(pixels, cols, rows):
    mask = pixels[:, :, 3] > 177
    ys = gutters(mask.sum(axis=1), rows)
    for y0, y1 in zip(ys, ys[1:]):
        xs = gutters(mask[y0:y1].sum(axis=0), cols)
        for x0, x1 in zip(xs, xs[1:]):
            yield pixels[y0:y1, x0:x1]

def original_cast():
    pixels = read_sheet(args.original)
    height, width = pixels.shape[:2]
    frames = {}
    for (top, bottom), cuts, ids in [
        ((0, .451), [0, .253, .503, .742, 1], "hunter_idle hunter_walk_a skitter_idle skitter_attack"),
        ((.451, 1), [0, .25, .497, .72, 1], "prism_idle shell_walk boss_idle barghest_run_a"),
    ]:
        for name, left, right in zip(ids.split(), cuts, cuts[1:]):
            frames[name] = pixels[round(top*height):round(bottom*height), round(left*width):round(right*width)]
    alternate = read_sheet(args.original_actions)
    h, w = alternate.shape[:2]
    for i, name in enumerate("prism_attack shell_charge boss_cast barghest_leap".split()):
        r, c = divmod(i, 2)
        frames[name] = alternate[r*h//2:(r+1)*h//2, c*w//2:(c+1)*w//2]
    return frames

if args.action_sheet:
    cell = 640
sheet = Image.new("RGBA",(cols*cell,rows*cell))
frames={}
sources = original_cast() if args.original else {}
supplement = [key for key in names if key not in sources]
source_cols = 3 if args.original else cols
if args.action_sheet:
    sources.update(zip(names[:4], cells(read_sheet(args.sheet), 2, 2), strict=True))
    sources.update(zip(names[4:], cells(read_sheet(args.action_sheet), 2, 2), strict=True))
else:
    sources.update(zip(supplement, cells(read_sheet(args.sheet), source_cols, len(supplement)//source_cols), strict=True))
for i,name in enumerate(names):
    row,col=divmod(i,cols)
    pix=sources[name].copy()
    a=np.clip((pix[:,:,3].astype(float)-163)/65,0,1) if args.original else np.clip((pix[:,:,3].astype(float)-156)/72,0,1)
    labels,n=ndimage.label(a>.20)
    sizes=np.bincount(labels.ravel())
    keep=sizes>=max(12,.0015*sizes[1:].max())
    keep[0]=False
    a*=keep[labels]
    pix[:,:,3]=(255*a).astype('uint8')
    indices=ndimage.distance_transform_edt(a<.7,return_distances=False,return_indices=True)
    outside=a<.7
    pix[outside,:3]=pix[indices[0][outside],indices[1][outside],:3]
    tile=Image.fromarray(pix)
    tile=tile.crop(tile.getchannel("A").getbbox())
    max_height = cell-16
    if args.original and args.kind == "hero":
        max_height = {"hunter_walk_b":378, "hunter_shoot":364, "hunter_lantern":410,
                      "hunter_dash":276, "hunter_kneel":258, "hunter_hurt":359}.get(name, max_height)
    tile.thumbnail((cell-16,max_height),Image.Resampling.LANCZOS)
    w,h=tile.size
    x=col*cell+(cell-w)//2
    y=(row+1)*cell-8-h
    padded=np.pad(np.asarray(tile),((6,6),(6,6),(0,0)),mode="edge")
    padded[:6,:,3]=0;padded[-6:,:,3]=0;padded[:,:6,3]=0;padded[:,-6:,3]=0
    sheet.paste(Image.fromarray(padded),(x-6,y-6))
    silhouette=np.asarray(tile)[:,:,3]>120
    yy,xx=np.nonzero(silhouette)
    frames[name]=dict(x=x,y=y,w=w,h=h,ax=round(float(xx.mean()),1),footY=h,outline=exterior(silhouette))
    if args.action_sheet:
        frames[name]["worldScale"] = {"hunter_dash":.75,"hunter_kneel":.70,"hunter_hurt":.93,"hunter_lantern":1.09}.get(name,1.)
dest=args.output/("witcher_"+args.kind)
sheet.save(dest.with_suffix(".png"),optimize=True)
dest.with_suffix(".json").write_text(json.dumps(dict(size=sheet.size,frames=frames),separators=(",",":")),encoding="utf8")
