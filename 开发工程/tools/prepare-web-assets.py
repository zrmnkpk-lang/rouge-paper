"""Export browser assets from the original paper atlases and glTF (requires Pillow)."""
import json
import io
import hashlib
import re
import struct
from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
ASSETS_SRC = ROOT / "assets-src"
PACK_DIRECTORY = PUBLIC / "assets" / "packs"
PIECE_SIZE = 640 * 1024
BUILDINGS = {
    "house": r"__house_",
    "village": r"__cottage_a_",
    "manor": r"__manor_",
    "church": r"__(nave_|steeple)",
    "village_b": r"__house_",
    "windmill": r"__mill",
}


def only_buildings(source):
    original = source.read_bytes()
    magic, version, _, json_size, json_type = struct.unpack_from("<5I", original)
    if (magic, version, json_type) != (0x46546C67, 2, 0x4E4F534A):
        raise ValueError("Expected a version 2 GLB")
    gltf = json.loads(original[20:20 + json_size])
    source_binary = memoryview(original)[28 + json_size:]
    output = {key: gltf[key] for key in ("asset", "extensionsUsed", "materials") if key in gltf}
    output.update(scene=0, scenes=[{"nodes": []}], nodes=[], meshes=[], bufferViews=[], accessors=[])
    binary = bytearray()
    accessor_indices = {}
    view_indices = {}
    mesh_indices = {}

    def index_view(index):
        if index not in view_indices:
            entry = dict(gltf["bufferViews"][index])
            begin = entry.get("byteOffset", 0)
            end = begin + entry["byteLength"]
            entry["byteOffset"] = len(binary)
            binary.extend(source_binary[begin:end])
            binary.extend(bytes(-len(binary) % 4))
            view_indices[index] = len(output["bufferViews"])
            output["bufferViews"].append(entry)
        return view_indices[index]

    def index_accessor(index):
        if index not in accessor_indices:
            entry = dict(gltf["accessors"][index])
            if "sparse" in entry:
                raise ValueError("Sparse accessors are unsupported by this exporter")
            entry["bufferView"] = index_view(entry["bufferView"])
            accessor_indices[index] = len(output["accessors"])
            output["accessors"].append(entry)
        return accessor_indices[index]

    def index_mesh(index):
        if index not in mesh_indices:
            mesh = dict(gltf["meshes"][index])
            parts = []
            for primitive in mesh["primitives"]:
                if "targets" in primitive or "extensions" in primitive:
                    raise ValueError("Unexpected primitive extensions or morph targets")
                part = dict(primitive)
                part["attributes"] = {name: index_accessor(accessor) for name, accessor in part["attributes"].items()}
                if "indices" in part:
                    part["indices"] = index_accessor(part["indices"])
                parts.append(part)
            mesh["primitives"] = parts
            mesh_indices[index] = len(output["meshes"])
            output["meshes"].append(mesh)
        return mesh_indices[index]

    def copy_node(index, pattern, root=False):
        node = dict(gltf["nodes"][index])
        children = [i for child in node.pop("children", []) if (i := copy_node(child, pattern)) is not None]
        keep_mesh = "mesh" in node and pattern.search(node.get("name", ""))
        if not (root or children or keep_mesh):
            return None
        if keep_mesh:
            node["mesh"] = index_mesh(node["mesh"])
        else:
            node.pop("mesh", None)
        if children:
            node["children"] = children
        output["nodes"].append(node)
        return len(output["nodes"]) - 1

    roots = {gltf["nodes"][i]["name"]: i for i in gltf["scenes"][gltf["scene"]]["nodes"]}
    for name, pattern in BUILDINGS.items():
        output["scenes"][0]["nodes"].append(copy_node(roots[name], re.compile(pattern), root=True))
    output["buffers"] = [{"byteLength": len(binary)}]
    manifest = json.dumps(output, separators=(",", ":")).encode()
    manifest += b" " * (-len(manifest) % 4)
    total = 28 + len(manifest) + len(binary)
    return (struct.pack("<5I", magic, version, total, len(manifest), json_type) +
            manifest + struct.pack("<2I", len(binary), 0x004E4942) + binary)


def pack_assets(name, entries):
    manifest = json.dumps([(path, len(data), mime) for path, data, mime in entries],
                          separators=(",", ":")).encode()
    packed = b"".join([struct.pack("<I", len(manifest)), manifest, *(data for _, data, _ in entries)])
    return pack_pieces(name, packed)


def pack_pieces(name, packed):
    PACK_DIRECTORY.mkdir(parents=True, exist_ok=True)
    files = []
    for offset in range(0, len(packed), PIECE_SIZE):
        piece = packed[offset:offset + PIECE_SIZE]
        digest = hashlib.sha256(piece).hexdigest()[:16]
        target = PACK_DIRECTORY / f"{name}-{offset // PIECE_SIZE}-{digest}.bin"
        target.write_bytes(piece)
        files.append([target.name, len(piece)])
    print(f"{name}: {len(packed):,} bytes across {len(files)} files")
    return files


def source_path(rel_path):
    candidate = ASSETS_SRC / rel_path
    return candidate if candidate.exists() else PUBLIC / rel_path


def write_pack_index(packs):
    target = ROOT / "src" / "core" / "web-asset-files.json"
    target.write_text(json.dumps(packs, indent=2) + "\n", encoding="utf-8")


def web_texture(path, limit=None, quality=91):
    with Image.open(source_path(path)) as image:
        if limit:
            image.thumbnail((limit, limit), Image.Resampling.LANCZOS)
        saved = io.BytesIO()
        image.save(saved, format="WEBP", quality=quality, alpha_quality=100, method=6, exact=True)
    return path, saved.getvalue(), "image/webp"


def atlas_entries(names, limit=None):
    for name in names:
        path = f"textures/art/{name}"
        yield web_texture(f"{path}.png", limit)
        yield f"{path}.json", source_path(f"{path}.json").read_bytes(), "application/json"


if __name__ == "__main__":
    journal = pack_assets("journal-art", list(atlas_entries(["witcher_creatures", "witcher_hero", "witcher_icons"])))
    scene = list(atlas_entries(["animals", "game_icons", "witcher_fx", "witcher_mechanisms"], 1536))
    scene.append(("models/weald-buildings.glb", only_buildings(source_path("models/tiles.glb")), "model/gltf-binary"))
    scene.append(web_texture("textures/art/atlas.webp", 2048))
    atlas_meta = "textures/art/atlas.json"
    scene.append((atlas_meta, source_path(atlas_meta).read_bytes(), "application/json"))
    for name in ["card_albedo.png", "card_normal.jpg", "page_albedo.png", "page_normal.jpg", "paper_rough.png"]:
        scene.append(web_texture(f"textures/paper/{name}", 512, 88))
    write_pack_index({"journal-art": journal, "weald-scene": pack_assets("weald-scene", scene)})
