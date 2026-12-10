"""
Blender 5.3 Headless 3D VFX Sprite Generator for 《折昼残章 · Shattered Solstice》.
Generates semi-realistic luminous 3D VFX sprites matching rougework/art-review/2026-12-04/vfx/.

Usage:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --python rougework/tools/render_vfx_blender.py
"""
import math
import os
import random
import bpy
import bmesh
from mathutils import Vector, Matrix
from mathutils.noise import noise

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROUGEWORK_DIR = os.path.dirname(SCRIPT_DIR)
OUT_DIR = os.path.join(ROUGEWORK_DIR, "art-review", "2026-12-05", "blender-vfx")
os.makedirs(OUT_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Scene Setup (Standard color management so emissive VFX stay saturated!)
# ---------------------------------------------------------------------------

def reset_scene(res_x=256, res_y=256, samples=24):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.color_depth = '8'
    if hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = samples

    # Standard transform preserves rich saturated neon/fire/violet/cyan hues!
    scene.view_settings.view_transform = 'Standard'
    try:
        scene.view_settings.look = 'None'
    except Exception:
        pass
    scene.view_settings.exposure = 0.0

    world = bpy.data.worlds.new("VFXWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.0, 0.0, 0.0, 1.0)
        bg.inputs[1].default_value = 0.0
    return scene


def add_camera(location, target=(0, 0, 0), ortho=True, ortho_scale=4.2, top_down=False):
    cam_data = bpy.data.cameras.new("VFXCam")
    cam_data.type = 'ORTHO' if ortho else 'PERSP'
    if ortho:
        cam_data.ortho_scale = ortho_scale
    cam_obj = bpy.data.objects.new("VFXCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = Vector(location)
    if top_down:
        # Exact top-down: +X is RIGHT, +Y is UP, -Z is view direction
        cam_obj.rotation_euler = (0.0, 0.0, 0.0)
    else:
        direction = Vector(target) - cam_obj.location
        cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = cam_obj
    return cam_obj


def add_light(name, ltype, loc, energy, color=(1, 1, 1), size=2.0, target=None):
    ldata = bpy.data.lights.new(name, type=ltype)
    ldata.energy = energy
    ldata.color = color
    if ltype == 'AREA':
        ldata.size = size
    elif ltype == 'POINT':
        ldata.shadow_soft_size = size
    lobj = bpy.data.objects.new(name, ldata)
    bpy.context.collection.objects.link(lobj)
    lobj.location = Vector(loc)
    if target is not None:
        d = Vector(target) - lobj.location
        lobj.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return lobj


def render_to(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print(f"Rendered: {path}")


# ---------------------------------------------------------------------------
# Procedural Material Builders (tuned for rich Standard-space saturation)
# ---------------------------------------------------------------------------

def make_emission_alpha_mat(name, color_stops, strength=1.5, noise_scale=6.0,
                            noise_detail=6.0, coord='UV', axis='X',
                            fade_u=True, fade_v=True, alpha_boost=1.2,
                            distortion=0.6, seed=0.0):
    mat = bpy.data.materials.new(name)
    if hasattr(mat, "blend_method"):
        mat.blend_method = 'BLEND'
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    mix = nt.nodes.new("ShaderNodeMixShader")
    trans = nt.nodes.new("ShaderNodeBsdfTransparent")
    emis = nt.nodes.new("ShaderNodeEmission")
    emis.inputs["Strength"].default_value = strength

    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    src_out = tc.outputs["UV"] if coord == 'UV' else tc.outputs["Generated"]
    nt.links.new(src_out, sep.inputs["Vector"])

    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Location"].default_value = (seed * 3.7, seed * 1.9, seed * 2.3)
    if axis == 'X':
        mapping.inputs["Scale"].default_value = (1.0, 3.2, 1.0)
    else:
        mapping.inputs["Scale"].default_value = (3.2, 1.0, 1.0)
    nt.links.new(src_out, mapping.inputs["Vector"])

    n_tex = nt.nodes.new("ShaderNodeTexNoise")
    n_tex.inputs["Scale"].default_value = noise_scale
    n_tex.inputs["Detail"].default_value = noise_detail
    n_tex.inputs["Roughness"].default_value = 0.62
    n_tex.inputs["Distortion"].default_value = distortion
    nt.links.new(mapping.outputs["Vector"], n_tex.inputs["Vector"])

    ramp_c = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp_c.color_ramp
    while len(cr.elements) > 2:
        cr.elements.remove(cr.elements[-1])
    for idx, (pos, rgba) in enumerate(color_stops):
        el = cr.elements[idx] if idx < 2 else cr.elements.new(pos)
        el.position = pos
        el.color = rgba

    math_mix = nt.nodes.new("ShaderNodeMath")
    math_mix.operation = 'MULTIPLY_ADD'
    math_mix.inputs[1].default_value = 0.72
    nt.links.new(sep.outputs["Y" if axis == 'X' else "X"], math_mix.inputs[0])

    n_mul = nt.nodes.new("ShaderNodeMath")
    n_mul.operation = 'MULTIPLY'
    n_mul.inputs[1].default_value = 0.35
    nt.links.new(n_tex.outputs["Fac"], n_mul.inputs[0])
    nt.links.new(n_mul.outputs[0], math_mix.inputs[2])
    nt.links.new(math_mix.outputs[0], ramp_c.inputs["Fac"])
    nt.links.new(ramp_c.outputs["Color"], emis.inputs["Color"])

    # Alpha envelope: 0.45 + 0.55*noise so ribbons stay lush without holes
    n_base = nt.nodes.new("ShaderNodeMath")
    n_base.operation = 'MULTIPLY_ADD'
    n_base.inputs[1].default_value = 0.65
    n_base.inputs[2].default_value = 0.35
    nt.links.new(n_tex.outputs["Fac"], n_base.inputs[0])
    alpha_node = n_base.outputs[0]

    if fade_u:
        u_inv = nt.nodes.new("ShaderNodeMath")
        u_inv.operation = 'SUBTRACT'
        u_inv.inputs[0].default_value = 1.0
        nt.links.new(sep.outputs["X"], u_inv.inputs[1])
        u_bell = nt.nodes.new("ShaderNodeMath")
        u_bell.operation = 'MULTIPLY'
        nt.links.new(sep.outputs["X"], u_bell.inputs[0])
        nt.links.new(u_inv.outputs[0], u_bell.inputs[1])
        u_scale = nt.nodes.new("ShaderNodeMath")
        u_scale.operation = 'MULTIPLY'
        u_scale.inputs[1].default_value = 4.0
        u_scale.use_clamp = True
        nt.links.new(u_bell.outputs[0], u_scale.inputs[0])
        a1 = nt.nodes.new("ShaderNodeMath")
        a1.operation = 'MULTIPLY'
        nt.links.new(alpha_node, a1.inputs[0])
        nt.links.new(u_scale.outputs[0], a1.inputs[1])
        alpha_node = a1.outputs[0]

    if fade_v:
        v_inv = nt.nodes.new("ShaderNodeMath")
        v_inv.operation = 'SUBTRACT'
        v_inv.inputs[0].default_value = 1.0
        nt.links.new(sep.outputs["Y"], v_inv.inputs[1])
        v_bell = nt.nodes.new("ShaderNodeMath")
        v_bell.operation = 'MULTIPLY'
        nt.links.new(sep.outputs["Y"], v_bell.inputs[0])
        nt.links.new(v_inv.outputs[0], v_bell.inputs[1])
        v_scale = nt.nodes.new("ShaderNodeMath")
        v_scale.operation = 'MULTIPLY'
        v_scale.inputs[1].default_value = 4.0
        v_scale.use_clamp = True
        nt.links.new(v_bell.outputs[0], v_scale.inputs[0])
        a2 = nt.nodes.new("ShaderNodeMath")
        a2.operation = 'MULTIPLY'
        nt.links.new(alpha_node, a2.inputs[0])
        nt.links.new(v_scale.outputs[0], a2.inputs[1])
        alpha_node = a2.outputs[0]

    a_boost = nt.nodes.new("ShaderNodeMath")
    a_boost.operation = 'MULTIPLY'
    a_boost.inputs[1].default_value = alpha_boost
    a_boost.use_clamp = True
    nt.links.new(alpha_node, a_boost.inputs[0])

    nt.links.new(a_boost.outputs[0], mix.inputs["Fac"])
    nt.links.new(trans.outputs["BSDF"], mix.inputs[1])
    nt.links.new(emis.outputs["Emission"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    return mat


def make_solid_glow_mat(name, color, strength=1.4, alpha=1.0):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emis = nt.nodes.new("ShaderNodeEmission")
    emis.inputs["Color"].default_value = (*color, 1.0)
    emis.inputs["Strength"].default_value = strength
    if alpha < 0.999:
        if hasattr(mat, "blend_method"):
            mat.blend_method = 'BLEND'
        mix = nt.nodes.new("ShaderNodeMixShader")
        mix.inputs["Fac"].default_value = alpha
        trans = nt.nodes.new("ShaderNodeBsdfTransparent")
        nt.links.new(trans.outputs["BSDF"], mix.inputs[1])
        nt.links.new(emis.outputs["Emission"], mix.inputs[2])
        nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    else:
        nt.links.new(emis.outputs["Emission"], out.inputs["Surface"])
    return mat


def make_fire_shader(name, seed=0.0, strength=1.35):
    """Rich saturated volumetric fire shader: deep crimson -> blazing orange -> golden yellow -> white core."""
    mat = bpy.data.materials.new(name)
    if hasattr(mat, "blend_method"):
        mat.blend_method = 'BLEND'
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    mix = nt.nodes.new("ShaderNodeMixShader")
    trans = nt.nodes.new("ShaderNodeBsdfTransparent")
    emis = nt.nodes.new("ShaderNodeEmission")
    emis.inputs["Strength"].default_value = strength

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Location"].default_value = (seed * 4.1, seed * 2.7, seed * 1.3)
    mapping.inputs["Scale"].default_value = (1.6, 2.4, 2.4)
    nt.links.new(tc.outputs["Object"], mapping.inputs["Vector"])

    n_tex = nt.nodes.new("ShaderNodeTexNoise")
    n_tex.inputs["Scale"].default_value = 3.0
    n_tex.inputs["Detail"].default_value = 8.0
    n_tex.inputs["Roughness"].default_value = 0.68
    n_tex.inputs["Distortion"].default_value = 1.4
    nt.links.new(mapping.outputs["Vector"], n_tex.inputs["Vector"])

    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.42
    inv_f = nt.nodes.new("ShaderNodeMath")
    inv_f.operation = 'SUBTRACT'
    inv_f.inputs[0].default_value = 1.0
    nt.links.new(lw.outputs["Facing"], inv_f.inputs[1])

    m1 = nt.nodes.new("ShaderNodeMath")
    m1.operation = 'MULTIPLY'
    m1.inputs[1].default_value = 0.52
    nt.links.new(inv_f.outputs[0], m1.inputs[0])

    m2 = nt.nodes.new("ShaderNodeMath")
    m2.operation = 'MULTIPLY'
    m2.inputs[1].default_value = 0.68
    nt.links.new(n_tex.outputs["Fac"], m2.inputs[0])

    heat = nt.nodes.new("ShaderNodeMath")
    heat.operation = 'ADD'
    heat.use_clamp = True
    nt.links.new(m1.outputs[0], heat.inputs[0])
    nt.links.new(m2.outputs[0], heat.inputs[1])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.22
    cr.elements[0].color = (0.38, 0.025, 0.004, 1.0)  # Deep crimson
    cr.elements[1].position = 0.94
    cr.elements[1].color = (1.0, 0.96, 0.68, 1.0)    # White-gold core
    e1 = cr.elements.new(0.46)
    e1.color = (0.92, 0.14, 0.01, 1.0)               # Blazing red-orange
    e2 = cr.elements.new(0.72)
    e2.color = (1.0, 0.52, 0.04, 1.0)                # Rich golden orange
    nt.links.new(heat.outputs[0], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], emis.inputs["Color"])

    aramp = nt.nodes.new("ShaderNodeValToRGB")
    ar = aramp.color_ramp
    ar.elements[0].position = 0.26
    ar.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ar.elements[1].position = 0.68
    ar.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(heat.outputs[0], aramp.inputs["Fac"])

    nt.links.new(aramp.outputs["Color"], mix.inputs["Fac"])
    nt.links.new(trans.outputs["BSDF"], mix.inputs[1])
    nt.links.new(emis.outputs["Emission"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    return mat


def make_smoke_shader(name, seed=0.0, color=(0.05, 0.035, 0.04), opacity=0.78):
    mat = bpy.data.materials.new(name)
    if hasattr(mat, "blend_method"):
        mat.blend_method = 'BLEND'
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    mix = nt.nodes.new("ShaderNodeMixShader")
    trans = nt.nodes.new("ShaderNodeBsdfTransparent")
    emis = nt.nodes.new("ShaderNodeEmission")
    emis.inputs["Color"].default_value = (*color, 1.0)
    emis.inputs["Strength"].default_value = 0.9

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Location"].default_value = (seed * 2.1, seed * 3.3, seed * 1.7)
    nt.links.new(tc.outputs["Object"], mapping.inputs["Vector"])

    n_tex = nt.nodes.new("ShaderNodeTexNoise")
    n_tex.inputs["Scale"].default_value = 3.0
    n_tex.inputs["Detail"].default_value = 6.0
    n_tex.inputs["Distortion"].default_value = 0.95
    nt.links.new(mapping.outputs["Vector"], n_tex.inputs["Vector"])

    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.48
    inv_f = nt.nodes.new("ShaderNodeMath")
    inv_f.operation = 'SUBTRACT'
    inv_f.inputs[0].default_value = 1.0
    nt.links.new(lw.outputs["Facing"], inv_f.inputs[1])

    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = 'MULTIPLY'
    nt.links.new(inv_f.outputs[0], mul.inputs[0])
    nt.links.new(n_tex.outputs["Fac"], mul.inputs[1])

    mul2 = nt.nodes.new("ShaderNodeMath")
    mul2.operation = 'MULTIPLY'
    mul2.inputs[1].default_value = opacity * 1.9
    mul2.use_clamp = True
    nt.links.new(mul.outputs[0], mul2.inputs[0])

    nt.links.new(mul2.outputs[0], mix.inputs["Fac"])
    nt.links.new(trans.outputs["BSDF"], mix.inputs[1])
    nt.links.new(emis.outputs["Emission"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    return mat


def make_ice_crystal_mat(name):
    """Crisp faceted sapphire-diamond 3D ice crystal shader."""
    mat = bpy.data.materials.new(name)
    if hasattr(mat, "blend_method"):
        mat.blend_method = 'BLEND'
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (0.18, 0.62, 1.0, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.06
    bsdf.inputs["IOR"].default_value = 1.35
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 1.0
    bsdf.inputs["Alpha"].default_value = 0.92

    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.32
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.12
    ramp.color_ramp.elements[0].color = (0.04, 0.22, 0.65, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (0.85, 0.98, 1.0, 1.0)
    nt.links.new(lw.outputs["Fresnel"], ramp.inputs["Fac"])

    if "Emission Color" in bsdf.inputs:
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = 0.95

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


# ---------------------------------------------------------------------------
# Geometry Helpers
# ---------------------------------------------------------------------------

def create_ribbon_mesh(name, points, widths, twist_fn=None, mat=None):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    n = len(points)
    verts_l = []
    verts_r = []
    for i, p in enumerate(points):
        u = i / max(1, n - 1)
        if i == 0:
            tangent = (points[1] - points[0]).normalized()
        elif i == n - 1:
            tangent = (points[-1] - points[-2]).normalized()
        else:
            tangent = (points[i + 1] - points[i - 1]).normalized()

        up = Vector((0, 0, 1))
        if abs(tangent.dot(up)) > 0.95:
            up = Vector((1, 0, 0))
        side = tangent.cross(up).normalized()
        if twist_fn is not None:
            rot = Matrix.Rotation(twist_fn(u), 3, tangent)
            side = rot @ side

        w = widths[i] * 0.5
        verts_l.append(bm.verts.new(p - side * w))
        verts_r.append(bm.verts.new(p + side * w))

    for i in range(n - 1):
        u0 = i / (n - 1)
        u1 = (i + 1) / (n - 1)
        f = bm.faces.new((verts_l[i], verts_l[i + 1], verts_r[i + 1], verts_r[i]))
        f.smooth = True
        for loop, uv in zip(f.loops, [(u0, 0.0), (u1, 0.0), (u1, 1.0), (u0, 1.0)]):
            loop[uv_layer].uv = uv

    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    return obj


def create_jagged_bolt(name, p0, p1, segments=14, jitter=0.18, radius=0.032,
                       seed=1, mat=None, branches=2):
    rng = random.Random(seed)
    p0, p1 = Vector(p0), Vector(p1)
    if (p1 - p0).length < 1e-4:
        return None
    curve_data = bpy.data.curves.new(name + "_curve", type='CURVE')
    curve_data.dimensions = '3D'
    curve_data.bevel_depth = radius
    curve_data.bevel_resolution = 2
    curve_data.use_fill_caps = True

    def add_spline(start, end, segs, jit, rad_scale, depth):
        spline = curve_data.splines.new('POLY')
        spline.points.add(segs)
        pts = []
        d = end - start
        up = Vector((0, 0, 1)) if abs(d.normalized().dot(Vector((0, 0, 1)))) < 0.9 else Vector((1, 0, 0))
        side1 = d.cross(up).normalized()
        side2 = d.cross(side1).normalized()
        for i in range(segs + 1):
            t = i / segs
            env = math.sin(t * math.pi)
            pt = start.lerp(end, t) + (side1 * rng.uniform(-jit, jit) + side2 * rng.uniform(-jit, jit)) * env
            pts.append(pt)
            spline.points[i].co = (pt.x, pt.y, pt.z, 1.0)
            spline.points[i].radius = rad_scale * (1.0 - 0.55 * t)
        if depth > 0:
            for _ in range(branches):
                idx = rng.randint(max(1, segs // 4), max(2, int(segs * 0.72)))
                bp0 = pts[idx]
                spread = side1 * rng.uniform(-0.75, 0.75) + side2 * rng.uniform(-0.75, 0.75)
                bp1 = bp0 + (d.normalized() * 0.55 + spread).normalized() * (d.length * rng.uniform(0.28, 0.48))
                add_spline(bp0, bp1, max(4, segs // 2), jit * 0.65, rad_scale * 0.52, depth - 1)

    add_spline(p0, p1, segments, jitter, 1.0, 1 if branches > 0 else 0)
    obj = bpy.data.objects.new(name, curve_data)
    bpy.context.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    return obj


def create_displaced_sphere(name, loc=(0, 0, 0), scale=(1, 1, 1), subdiv=4,
                            noise_scale=2.2, strength=0.35, seed=0, mat=None):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    rng = random.Random(seed)
    ox, oy, oz = rng.uniform(-10, 10), rng.uniform(-10, 10), rng.uniform(-10, 10)
    for v in bm.verts:
        p = v.co * noise_scale + Vector((ox, oy, oz))
        v.co += v.normal * ((noise(p) + 0.5 * noise(p * 2.1)) * strength)
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = Vector(loc)
    obj.scale = Vector(scale)
    if mat:
        obj.data.materials.append(mat)
    return obj


# ---------------------------------------------------------------------------
# 1. Crescent Slash (01-vfx-crescent-slash.png)
# ---------------------------------------------------------------------------

def render_crescent_slash(evolved=False, filename="01_slash_moon.png"):
    reset_scene(256, 256, samples=24)
    add_camera((0, 0, 6.0), top_down=True, ortho=True, ortho_scale=3.85)

    arc_start = math.radians(-122)
    arc_end = math.radians(122)
    steps = 56

    def arc_points(r_base, z=0.0):
        pts = []
        for i in range(steps + 1):
            u = i / steps
            ang = arc_start + (arc_end - arc_start) * u
            r = r_base * (0.86 + 0.14 * math.sin(u * math.pi * 0.72))
            pts.append(Vector((math.cos(ang) * r, math.sin(ang) * r, z)))
        return pts

    # 1. Rich deep amethyst-violet volumetric aura
    halo_mat = make_emission_alpha_mat(
        "SlashHalo",
        [(0.0, (0.28, 0.04, 0.78, 1.0)),
         (0.55, (0.52, 0.12, 0.96, 1.0)),
         (1.0, (0.78, 0.45, 1.0, 1.0))],
        strength=0.95, noise_scale=7.0, alpha_boost=1.4, distortion=0.9, seed=1.1
    )
    widths_halo = [0.82 * (math.sin(i / steps * math.pi) ** 0.62) for i in range(steps + 1)]
    create_ribbon_mesh("SlashHalo", arc_points(1.32, z=-0.06), widths_halo, mat=halo_mat)

    # 2. Main brushed liquid-silver & amethyst crescent blade
    body_stops = [
        (0.0, (0.36, 0.08, 0.88, 1.0)),
        (0.42, (0.58, 0.22, 0.98, 1.0)),
        (0.78, (0.86, 0.80, 1.0, 1.0)),
        (1.0, (1.0, 1.0, 1.0, 1.0)),
    ]
    if evolved:
        body_stops = [
            (0.0, (0.44, 0.10, 0.92, 1.0)),
            (0.45, (0.76, 0.30, 0.96, 1.0)),
            (0.76, (1.0, 0.78, 0.26, 1.0)),
            (1.0, (1.0, 0.95, 0.72, 1.0)),
        ]
    body_mat = make_emission_alpha_mat(
        "SlashBody", body_stops, strength=1.05, noise_scale=12.0,
        noise_detail=8.0, alpha_boost=1.8, distortion=0.45, seed=2.4
    )
    widths_body = [0.46 * (math.sin(i / steps * math.pi) ** 0.70) for i in range(steps + 1)]
    create_ribbon_mesh("SlashBody", arc_points(1.34, z=0.02), widths_body, mat=body_mat)

    # 3. Razor-sharp white-hot leading outer rim
    rim_color = (1.0, 0.88, 0.45) if evolved else (1.0, 0.97, 1.0)
    rim_mat = make_emission_alpha_mat(
        "SlashRim", [(0.0, (*rim_color, 1.0)), (1.0, (1.0, 1.0, 1.0, 1.0))],
        strength=1.35, noise_scale=5.0, alpha_boost=2.4, distortion=0.15, seed=3.1
    )
    widths_rim = [0.09 * (math.sin(i / steps * math.pi) ** 0.58) for i in range(steps + 1)]
    create_ribbon_mesh("SlashRim", arc_points(1.48, z=0.06), widths_rim, mat=rim_mat)

    # 4. Translucent pale-blue air-shear wisps inside & outside
    wisp_mat = make_emission_alpha_mat(
        "SlashWisp",
        [(0.0, (0.38, 0.55, 0.98, 1.0)), (1.0, (0.88, 0.94, 1.0, 1.0))],
        strength=1.3, noise_scale=9.0, alpha_boost=1.1, distortion=1.2, seed=4.5
    )
    widths_w1 = [0.18 * (math.sin(i / steps * math.pi) ** 0.9) for i in range(steps + 1)]
    create_ribbon_mesh("WispIn", arc_points(1.02, z=0.04), widths_w1, mat=wisp_mat)
    widths_w2 = [0.065 * (math.sin(i / steps * math.pi) ** 0.7) for i in range(steps + 1)]
    create_ribbon_mesh("WispOut", arc_points(1.60, z=0.03), widths_w2, mat=wisp_mat)

    # 5. Blade-tip metallic sparks
    spark_mat = make_solid_glow_mat("Spark", (1.0, 0.88, 0.52) if evolved else (0.94, 0.88, 1.0), strength=2.4)
    rng = random.Random(101 if not evolved else 202)
    for k in range(16):
        ang = arc_end - rng.uniform(0.0, 1.25)
        r = rng.uniform(1.16, 1.68)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1.0,
                                              location=(math.cos(ang) * r, math.sin(ang) * r, 0.1))
        sp = bpy.context.active_object
        sp.scale = (rng.uniform(0.05, 0.15), 0.018, 0.018)
        sp.rotation_euler = (0, 0, ang + math.pi * 0.5 + rng.uniform(-0.22, 0.22))
        sp.data.materials.append(spark_mat)

    render_to(filename)


# ---------------------------------------------------------------------------
# 2. Star Arrow & Giant Mach-Cone Arrow (02-vfx-star-arrow.png)
# ---------------------------------------------------------------------------

def render_star_arrow(giant=False, filename="02_star_arrow.png"):
    reset_scene(256, 128, samples=24)
    add_camera((-0.15, 0, 5.0), top_down=True, ortho=True, ortho_scale=4.2 if giant else 3.5)
    add_light("Key", 'AREA', (1.2, 1.5, 3.5), 140, (0.85, 0.98, 1.0), size=2.5, target=(0, 0, 0))

    # Points +X (RIGHT)! Tip at x = +1.45, tail trailing to x = -2.1
    shaft_mat = make_solid_glow_mat("Shaft", (0.94, 0.74, 0.36), strength=1.15)
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.06 if giant else 0.045, depth=1.65,
                                        location=(0.15, 0, 0.02), rotation=(0, math.pi * 0.5, 0))
    bpy.context.active_object.data.materials.append(shaft_mat)

    head_color = (1.0, 0.74, 0.18) if giant else (0.18, 0.90, 1.0)
    head_mat = make_solid_glow_mat("ArrowHead", head_color, strength=1.15)
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.22 if giant else 0.16, depth=0.66,
                                    location=(1.18, 0, 0.04), rotation=(0.0, math.pi * 0.5, 0.0))
    bpy.context.active_object.data.materials.append(head_mat)

    # Teal luminous fletching feathers
    fletch_mat = make_solid_glow_mat("Fletch", (0.12, 0.82, 0.84), strength=1.05)
    for side in (-1, 1):
        create_ribbon_mesh(f"Fletch_{side}", [Vector((-0.25, 0, 0.02)), Vector((-0.82, side * 0.28, 0.02))],
                           [0.12, 0.18], mat=fletch_mat)

    # Luminous electric cyan plasma slipstream cone
    trail_stops = [
        (0.0, (0.04, 0.45, 0.95, 1.0)),
        (0.50, (0.12, 0.82, 1.0, 1.0)),
        (1.0, (0.88, 0.99, 1.0, 1.0)),
    ]
    trail_mat = make_emission_alpha_mat(
        "ArrowTrail", trail_stops, strength=1.05,
        noise_scale=6.0, alpha_boost=1.6, distortion=0.35, seed=5.2
    )
    tpts = [Vector((-2.1 + i * 0.115, 0, -0.05)) for i in range(30)]
    tw = [0.02 + (i / 29) ** 1.15 * (0.68 if giant else 0.38) * (1.0 if i < 25 else (29 - i) / 4) for i in range(30)]
    create_ribbon_mesh("Slipstream", tpts, tw, mat=trail_mat)

    if giant:
        mach1_mat = make_emission_alpha_mat(
            "MachGold", [(0.0, (1.0, 0.68, 0.15, 1.0)), (1.0, (1.0, 0.95, 0.72, 1.0))],
            strength=1.9, noise_scale=8.0, alpha_boost=1.8, fade_u=False, fade_v=True
        )
        mach2_mat = make_emission_alpha_mat(
            "MachCyan", [(0.0, (0.08, 0.78, 1.0, 1.0)), (1.0, (0.72, 0.98, 1.0, 1.0))],
            strength=1.65, noise_scale=8.0, alpha_boost=1.55, fade_u=False, fade_v=True
        )
        for idx, (cx, rad, mmat) in enumerate([(0.88, 0.64, mach1_mat), (0.36, 0.94, mach2_mat)]):
            pts, ws = [], []
            for k in range(25):
                u = k / 24
                ang = (u - 0.5) * math.pi * 0.92
                pts.append(Vector((cx - (1.0 - math.cos(ang)) * rad * 1.12, math.sin(ang) * rad, 0.08)))
                ws.append(0.15 * math.sin(u * math.pi) ** 0.5)
            create_ribbon_mesh(f"MachCone_{idx}", pts, ws, mat=mmat)

        flare_mat = make_solid_glow_mat("NoseFlare", (1.0, 0.96, 0.78), strength=2.4)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.16, location=(1.48, 0, 0.12))
        bpy.context.active_object.data.materials.append(flare_mat)

    render_to(filename)


# ---------------------------------------------------------------------------
# 3. Ember Halo Fireball & Explosion (03-vfx-ember-halo.png)
# ---------------------------------------------------------------------------

def render_ember_fireball(frame_idx=0, filename="03_ember_orb_0.png"):
    reset_scene(160, 160, samples=20)
    add_camera((-0.18, 0, 5.0), top_down=True, ortho=True, ortho_scale=3.2)

    seed = 10.0 + frame_idx * 3.7
    # Swept blazing crimson-orange-gold flame tongues trailing along -X
    tail_mat = make_emission_alpha_mat(
        "EmberTail",
        [(0.0, (0.58, 0.04, 0.005, 1.0)),
         (0.38, (0.96, 0.24, 0.02, 1.0)),
         (0.75, (1.0, 0.68, 0.08, 1.0)),
         (1.0, (1.0, 0.96, 0.65, 1.0))],
        strength=1.6, noise_scale=5.5, noise_detail=8.0, alpha_boost=2.0, distortion=1.4, seed=seed
    )
    rng = random.Random(300 + frame_idx * 17)
    for k in range(5):
        y_off = (k - 2) * 0.16
        pts, ws = [], []
        for i in range(18):
            u = i / 17
            x = -1.48 + u * 1.94
            wob = math.sin(u * 6.5 + k * 1.8 + frame_idx * 2.1) * 0.14 * (1.0 - u)
            pts.append(Vector((x, y_off * (1.0 - u * 0.5) + wob, -0.05 + k * 0.012)))
            ws.append(0.42 * (math.sin(u * math.pi) ** 0.72) * (0.65 + 0.35 * u))
        create_ribbon_mesh(f"FlameTongue_{k}", pts, ws, mat=tail_mat)

    # Swirling mid-layer turbulent orange-red flame body
    mid_mat = make_fire_shader("EmberMid", seed=seed, strength=0.95)
    create_displaced_sphere("FlameMid", loc=(0.24, 0, 0.02), scale=(0.76, 0.58, 0.52),
                            subdiv=4, noise_scale=2.6, strength=0.34, seed=frame_idx + 20, mat=mid_mat)

    # Incandescent white-gold inner core
    core_mat = make_solid_glow_mat("EmberCore", (1.0, 0.95, 0.68), strength=2.2)
    create_displaced_sphere("Core", loc=(0.38, 0, 0.12), scale=(0.34, 0.30, 0.30),
                            subdiv=3, noise_scale=3.0, strength=0.10, seed=frame_idx + 1, mat=core_mat)

    # Flying orange-gold embers
    sp_mat = make_solid_glow_mat("EmberSpark", (1.0, 0.62, 0.12), strength=2.2)
    for k in range(12):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.032,
                                              location=(rng.uniform(-1.35, 0.6), rng.uniform(-0.68, 0.68), 0.2))
        s = bpy.context.active_object
        s.scale = (rng.uniform(1.4, 2.8), 0.7, 0.7)
        s.data.materials.append(sp_mat)

    render_to(filename)


def render_ember_blast(frame_idx=0, filename="03_ember_blast_0.png"):
    reset_scene(256, 256, samples=24)
    add_camera((0, -2.2, 4.6), (0, 0, 0.25), ortho=True, ortho_scale=4.4)

    seed = 50.0 + frame_idx * 4.3
    # 1. Translucent golden-orange heatwave shock ring
    dome_mat = make_emission_alpha_mat(
        "HeatDome",
        [(0.0, (0.95, 0.36, 0.08, 1.0)), (1.0, (1.0, 0.84, 0.52, 1.0))],
        strength=1.55, noise_scale=4.0, alpha_boost=1.35, fade_u=False, fade_v=True
    )
    r_pts = [Vector((math.cos(i / 48 * math.tau) * 1.56, math.sin(i / 48 * math.tau) * 1.56, 0.05)) for i in range(49)]
    create_ribbon_mesh("ShockRing", r_pts, [0.22] * 49, mat=dome_mat)

    # 2. Billowing dark volcanic smoke plume behind flame
    smoke_mat = make_smoke_shader("BlastSmoke", seed=seed, color=(0.06, 0.03, 0.025), opacity=0.82)
    for k in range(5):
        create_displaced_sphere(
            f"Smoke_{k}",
            loc=(math.sin(k * 1.7 + frame_idx) * 0.35, 0.15 + k * 0.18, 0.55 + k * 0.26),
            scale=(0.68 - k * 0.05, 0.62 - k * 0.04, 0.55),
            subdiv=3, noise_scale=2.2, strength=0.38, seed=70 + k + frame_idx * 10, mat=smoke_mat
        )

    # 3. Central rising volumetric orange-red fire blast
    fire_mat = make_fire_shader("BlastFire", seed=seed, strength=0.95)
    for k in range(4):
        create_displaced_sphere(
            f"FirePlume_{k}",
            loc=(math.cos(k * 2.1 + frame_idx) * 0.22, math.sin(k * 2.1) * 0.18, 0.18 + k * 0.24),
            scale=(0.78 - k * 0.12, 0.72 - k * 0.10, 0.62),
            subdiv=4, noise_scale=2.6, strength=0.36, seed=90 + k + frame_idx * 11, mat=fire_mat
        )

    # Incandescent crater core
    core_mat = make_solid_glow_mat("BlastCore", (1.0, 0.92, 0.55), strength=2.2)
    create_displaced_sphere("CraterCore", loc=(0, 0, 0.08), scale=(0.38, 0.38, 0.20),
                            subdiv=3, noise_scale=3.5, strength=0.16, seed=frame_idx, mat=core_mat)

    # Flying glowing ember streaks
    sp_mat = make_solid_glow_mat("BlastSpark", (1.0, 0.62, 0.12), strength=2.2)
    rng = random.Random(400 + frame_idx * 23)
    for k in range(20):
        ang = rng.uniform(0, math.tau)
        rad = rng.uniform(0.55, 1.52)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.036,
                                              location=(math.cos(ang) * rad, math.sin(ang) * rad, rng.uniform(0.1, 1.0)))
        s = bpy.context.active_object
        s.scale = (rng.uniform(2.2, 4.0), 0.55, 0.55)
        s.rotation_euler = (0, -0.45, ang)
        s.data.materials.append(sp_mat)

    render_to(filename)


# ---------------------------------------------------------------------------
# 4. Storm Lightning Orb (04-vfx-storm-lightning.png)
# ---------------------------------------------------------------------------

def render_storm_orb(frame_idx=0, filename="04_storm_orb_0.png"):
    reset_scene(256, 256, samples=24)
    add_camera((0, -1.6, 5.0), (0, 0, 0.1), ortho=True, ortho_scale=4.2)

    # 1. White-cyan hot plasma core
    core_mat = make_solid_glow_mat("StormCore", (0.85, 0.99, 1.0), strength=2.4)
    create_displaced_sphere("Core", loc=(0, 0, 0.2), scale=(0.40, 0.40, 0.40),
                            subdiv=3, noise_scale=3.0, strength=0.10, seed=frame_idx, mat=core_mat)

    # 2. Translucent vibrant electric-cyan outer plasma shell
    shell_mat = make_emission_alpha_mat(
        "StormShell",
        [(0.0, (0.04, 0.42, 0.98, 1.0)), (0.55, (0.10, 0.82, 1.0, 1.0)), (1.0, (0.72, 0.96, 1.0, 1.0))],
        strength=1.0, noise_scale=5.0, coord='GENERATED', alpha_boost=1.25, fade_u=False, fade_v=False, seed=frame_idx * 2.1
    )
    create_displaced_sphere("Shell", loc=(0, 0, 0.2), scale=(0.82, 0.82, 0.82),
                            subdiv=4, noise_scale=3.5, strength=0.18, seed=frame_idx + 5, mat=shell_mat)

    # 3. Concentric electric-cyan & neon-violet shockwave rings
    ring1_mat = make_emission_alpha_mat(
        "RingCyan", [(0.0, (0.04, 0.72, 1.0, 1.0)), (1.0, (0.65, 0.96, 1.0, 1.0))],
        strength=1.05, noise_scale=7.0, alpha_boost=1.55, fade_u=False, fade_v=True
    )
    ring2_mat = make_emission_alpha_mat(
        "RingViolet", [(0.0, (0.38, 0.16, 1.0, 1.0)), (1.0, (0.62, 0.68, 1.0, 1.0))],
        strength=1.0, noise_scale=6.0, alpha_boost=1.45, fade_u=False, fade_v=True
    )
    for r, w, m, z in [(1.35, 0.16, ring1_mat, 0.04), (1.66, 0.13, ring2_mat, 0.02)]:
        pts = [Vector((math.cos(i / 48 * math.tau) * r, math.sin(i / 48 * math.tau) * r, z)) for i in range(49)]
        create_ribbon_mesh(f"StormRing_{r}", pts, [w] * 49, mat=m)

    # 4. 12 Branched 3D jagged electric-cyan/white lightning tendrils
    bolt_outer = make_solid_glow_mat("BoltCyan", (0.20, 0.88, 1.0), strength=2.0)
    bolt_core = make_solid_glow_mat("BoltWhite", (0.90, 0.99, 1.0), strength=2.4)
    rng = random.Random(500 + frame_idx * 31)
    for k in range(12):
        ang = k * math.tau / 12 + rng.uniform(-0.18, 0.18)
        r_end = rng.uniform(1.42, 1.85)
        p0 = Vector((math.cos(ang) * 0.22, math.sin(ang) * 0.22, 0.20))
        p1 = Vector((math.cos(ang) * r_end, math.sin(ang) * r_end, rng.uniform(0.0, 0.45)))
        create_jagged_bolt(f"Arc_{k}", p0, p1, segments=10, jitter=0.14, radius=0.028,
                           seed=600 + k + frame_idx * 20, mat=bolt_outer if k % 2 else bolt_core, branches=1)

    render_to(filename)


# ---------------------------------------------------------------------------
# 5. Nova Meteor & Impact (05-vfx-nova-meteor.png)
# ---------------------------------------------------------------------------

def render_nova_meteor(filename="05_nova_meteor.png"):
    reset_scene(256, 160, samples=24)
    add_camera((-0.32, 0, 5.2), top_down=True, ortho=True, ortho_scale=4.5)
    add_light("LavaLight", 'POINT', (0.8, 0.4, 2.0), 140, (1.0, 0.55, 0.18), size=1.0)

    # Points +X (RIGHT)! Meteor rock at x = +0.85, fire & smoke wake trailing to -2.2
    rock_mat = bpy.data.materials.new("ObsidianMagma")
    nt = rock_mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (0.04, 0.02, 0.02, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.88

    tc = nt.nodes.new("ShaderNodeTexCoord")
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.feature = 'DISTANCE_TO_EDGE'
    vor.inputs["Scale"].default_value = 3.2
    nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = (1.0, 0.82, 0.25, 1.0)
    cr.elements[1].position = 0.10
    cr.elements[1].color = (0.0, 0.0, 0.0, 1.0)
    e1 = cr.elements.new(0.05)
    e1.color = (1.0, 0.28, 0.02, 1.0)
    nt.links.new(vor.outputs["Distance"], ramp.inputs["Fac"])

    if "Emission Color" in bsdf.inputs:
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = 2.2
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    create_displaced_sphere("MeteorRock", loc=(0.82, 0, 0.12), scale=(0.56, 0.42, 0.40),
                            subdiv=4, noise_scale=2.5, strength=0.28, seed=77, mat=rock_mat)

    # Atmospheric entry incandescent white-gold bow-shock shell
    bow_mat = make_emission_alpha_mat(
        "BowShock", [(0.0, (1.0, 0.48, 0.08, 1.0)), (0.65, (1.0, 0.88, 0.42, 1.0)), (1.0, (1.0, 0.98, 0.88, 1.0))],
        strength=2.0, noise_scale=7.0, alpha_boost=2.2, distortion=0.35
    )
    bpts, bw = [], []
    for i in range(29):
        u = i / 28
        ang = (u - 0.5) * math.pi * 1.15
        bpts.append(Vector((1.48 - (1.0 - math.cos(ang)) * 0.95, math.sin(ang) * 0.72, 0.25)))
        bw.append(0.22 * math.sin(u * math.pi) ** 0.55)
    create_ribbon_mesh("BowShock", bpts, bw, mat=bow_mat)

    # Blazing orange-red flame wake
    flame_mat = make_emission_alpha_mat(
        "MeteorFlame",
        [(0.0, (0.58, 0.04, 0.005, 1.0)), (0.38, (0.96, 0.24, 0.02, 1.0)),
         (0.75, (1.0, 0.68, 0.10, 1.0)), (1.0, (1.0, 0.95, 0.65, 1.0))],
        strength=1.65, noise_scale=4.5, noise_detail=8.0, alpha_boost=2.0, distortion=1.5, seed=8.3
    )
    for k in range(5):
        y0 = (k - 2) * 0.18
        pts = [Vector((-2.15 + i / 21 * 3.1, y0 * (1.0 - i / 21 * 0.45) + math.sin(i * 0.6 + k) * 0.1, -0.05 + k * 0.01)) for i in range(22)]
        ws = [0.46 * (math.sin(i / 21 * math.pi) ** 0.65) for i in range(22)]
        create_ribbon_mesh(f"MeteorFlame_{k}", pts, ws, mat=flame_mat)

    # Dark volcanic smoke column trailing behind
    smoke_mat = make_smoke_shader("MeteorSmoke", seed=19.2, color=(0.06, 0.035, 0.03), opacity=0.84)
    for k in range(6):
        create_displaced_sphere(
            f"MeteorSmoke_{k}",
            loc=(-0.35 - k * 0.34, math.sin(k * 1.4) * 0.18, -0.25),
            scale=(0.55 + k * 0.06, 0.48 + k * 0.05, 0.35),
            subdiv=3, noise_scale=2.4, strength=0.38, seed=120 + k, mat=smoke_mat
        )

    render_to(filename)


def render_nova_impact(frame_idx=0, filename="05_nova_impact_0.png"):
    reset_scene(256, 256, samples=24)
    add_camera((0, -1.8, 5.0), (0, 0, 0.1), ortho=True, ortho_scale=4.5)

    seed = 70.0 + frame_idx * 5.1
    # 1. Glowing magma ground fissure cracks
    crack_mat = make_solid_glow_mat("MagmaCrack", (1.0, 0.36, 0.03), strength=1.8)
    rng = random.Random(700 + frame_idx * 19)
    for k in range(12):
        ang = k * math.tau / 12 + rng.uniform(-0.14, 0.14)
        p0 = Vector((math.cos(ang) * 0.2, math.sin(ang) * 0.2, 0.0))
        p1 = Vector((math.cos(ang) * rng.uniform(1.35, 1.85), math.sin(ang) * rng.uniform(1.35, 1.85), 0.0))
        create_jagged_bolt(f"Crack_{k}", p0, p1, segments=8, jitter=0.14, radius=0.034,
                           seed=720 + k + frame_idx * 10, mat=crack_mat, branches=1)

    # 2. Outer warm volcanic dust/smoke clouds
    smoke_mat = make_smoke_shader("ImpactSmoke", seed=seed, color=(0.14, 0.055, 0.03), opacity=0.78)
    for k in range(7):
        ang = k * math.tau / 7 + frame_idx * 0.5
        create_displaced_sphere(
            f"ImpSmoke_{k}",
            loc=(math.cos(ang) * 0.85, math.sin(ang) * 0.78, 0.22),
            scale=(0.62, 0.58, 0.42),
            subdiv=3, noise_scale=2.3, strength=0.38, seed=750 + k, mat=smoke_mat
        )

    # 3. Rich volumetric fiery explosion burst
    fire_mat = make_fire_shader("ImpFire", seed=seed, strength=0.98)
    for k in range(6):
        ang = k * math.tau / 6 + 0.3
        create_displaced_sphere(
            f"ImpFire_{k}",
            loc=(math.cos(ang) * 0.48, math.sin(ang) * 0.45, 0.28 + (k % 2) * 0.15),
            scale=(0.68, 0.64, 0.55),
            subdiv=4, noise_scale=2.8, strength=0.38, seed=780 + k + frame_idx * 7, mat=fire_mat
        )

    # White-gold blast center
    core_mat = make_solid_glow_mat("ImpCore", (1.0, 0.94, 0.65), strength=2.4)
    create_displaced_sphere("ImpCore", loc=(0, 0, 0.34), scale=(0.44, 0.42, 0.34),
                            subdiv=3, noise_scale=3.0, strength=0.20, seed=frame_idx, mat=core_mat)

    # Flying dark obsidian rock chunks
    rock_mat = make_solid_glow_mat("Debris", (0.12, 0.04, 0.02), strength=0.9)
    for k in range(14):
        ang = rng.uniform(0, math.tau)
        r = rng.uniform(0.55, 1.55)
        create_displaced_sphere(
            f"Debris_{k}",
            loc=(math.cos(ang) * r, math.sin(ang) * r, rng.uniform(0.35, 1.15)),
            scale=(rng.uniform(0.06, 0.13), rng.uniform(0.05, 0.10), rng.uniform(0.05, 0.10)),
            subdiv=2, noise_scale=3.0, strength=0.35, seed=800 + k, mat=rock_mat
        )

    render_to(filename)


# ---------------------------------------------------------------------------
# 6. Frost Sigil Shard & 3D Ice Crystal Cluster (06-vfx-frost-sigil.png)
# ---------------------------------------------------------------------------

def render_frost_shard(filename="06_frost_shard.png"):
    reset_scene(128, 128, samples=24)
    add_camera((0, 0, 5.0), top_down=True, ortho=True, ortho_scale=3.0)
    add_light("Key", 'AREA', (1.5, 1.5, 3.0), 260, (0.85, 0.96, 1.0), size=2.0, target=(0, 0, 0))
    add_light("Rim", 'AREA', (-1.8, -1.2, 2.0), 180, (0.25, 0.72, 1.0), size=2.0, target=(0, 0, 0))

    ice_mat = make_ice_crystal_mat("FrostShardIce")
    for i in range(6):
        ang = i * math.tau / 6
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.26, depth=1.22,
                                        location=(math.cos(ang) * 0.56, math.sin(ang) * 0.56, 0),
                                        rotation=(0, math.pi * 0.5, ang))
        obj = bpy.context.active_object
        obj.scale = (1.0, 0.72, 1.0)
        obj.data.materials.append(ice_mat)

    core_mat = make_solid_glow_mat("ShardCore", (0.82, 0.98, 1.0), strength=2.2)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.24, location=(0, 0, 0.12))
    bpy.context.active_object.data.materials.append(core_mat)

    render_to(filename)


def render_frost_cluster(filename="06_frost_cluster.png"):
    reset_scene(256, 256, samples=24)
    add_camera((0, -2.5, 4.3), (0, 0, 0.35), ortho=True, ortho_scale=4.5)
    add_light("Key", 'AREA', (2.5, -2.0, 4.5), 360, (0.88, 0.98, 1.0), size=3.0, target=(0, 0, 0.3))
    add_light("Back", 'AREA', (-2.5, 2.5, 3.0), 240, (0.18, 0.62, 1.0), size=2.5, target=(0, 0, 0.3))

    # 1. Crisp glowing frost rune ring & radial ice cracks
    ring_mat = make_emission_alpha_mat(
        "FrostRing", [(0.0, (0.18, 0.68, 1.0, 1.0)), (1.0, (0.82, 0.97, 1.0, 1.0))],
        strength=1.55, noise_scale=6.0, alpha_boost=1.6, fade_u=False, fade_v=True
    )
    pts = [Vector((math.cos(i / 48 * math.tau) * 1.62, math.sin(i / 48 * math.tau) * 1.62, 0.02)) for i in range(49)]
    create_ribbon_mesh("FrostOuterRing", pts, [0.13] * 49, mat=ring_mat)

    crack_mat = make_solid_glow_mat("FrostCrack", (0.45, 0.88, 1.0), strength=1.5)
    rng = random.Random(606)
    for k in range(10):
        ang = k * math.tau / 10 + rng.uniform(-0.12, 0.12)
        create_jagged_bolt(f"IceCrack_{k}", (0, 0, 0.01),
                           (math.cos(ang) * 1.56, math.sin(ang) * 1.56, 0.01),
                           segments=7, jitter=0.12, radius=0.020, seed=620 + k, mat=crack_mat, branches=1)

    # 2. Subtle translucent cryo mist (low opacity so 3D spires pop!)
    mist_mat = make_emission_alpha_mat(
        "CryoMist", [(0.0, (0.12, 0.55, 0.96, 1.0)), (1.0, (0.70, 0.94, 1.0, 1.0))],
        strength=1.1, noise_scale=3.5, coord='GENERATED', alpha_boost=0.32, fade_u=False, fade_v=False
    )
    create_displaced_sphere("CryoMist", loc=(0, 0, 0.04), scale=(1.45, 1.45, 0.12),
                            subdiv=3, noise_scale=2.2, strength=0.22, seed=65, mat=mist_mat)

    # 3. 16 Multi-faceted 3D sapphire-diamond ice crystal spires
    ice_mat = make_ice_crystal_mat("FrostSpireIce")
    spire_specs = [
        (0.0, 0.05, 1.62, 0.26, 0.06, -0.05),
        (-0.34, -0.18, 1.32, 0.22, -0.18, -0.12),
        (0.38, -0.10, 1.26, 0.21, 0.20, -0.10),
        (0.08, 0.36, 1.20, 0.20, 0.08, 0.22),
        (-0.28, 0.32, 1.08, 0.19, -0.18, 0.18),
    ]
    for k in range(11):
        ang = k * math.tau / 11 + 0.22
        r = rng.uniform(0.86, 1.38)
        spire_specs.append((math.cos(ang) * r, math.sin(ang) * r,
                            rng.uniform(0.74, 1.24), rng.uniform(0.16, 0.24),
                            math.cos(ang) * 0.26, math.sin(ang) * 0.26))

    for x, y, h, w, tx, ty in spire_specs:
        bpy.ops.mesh.primitive_cone_add(vertices=5, radius1=w, depth=h,
                                        location=(x, y, h * 0.44),
                                        rotation=(ty, tx, rng.uniform(0, math.tau)))
        bpy.context.active_object.data.materials.append(ice_mat)

    shard_mat = make_solid_glow_mat("IceSpark", (0.78, 0.97, 1.0), strength=1.8)
    for k in range(18):
        ang = rng.uniform(0, math.tau)
        r = rng.uniform(0.5, 1.65)
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.05, depth=0.14,
                                        location=(math.cos(ang) * r, math.sin(ang) * r, rng.uniform(0.4, 1.45)),
                                        rotation=(rng.uniform(0, 3), rng.uniform(0, 3), rng.uniform(0, 3)))
        bpy.context.active_object.data.materials.append(shard_mat)

    render_to(filename)


# ---------------------------------------------------------------------------
# 7. Skybolt Thunder Pillar (07-vfx-skybolt-thunder.png)
# ---------------------------------------------------------------------------

def render_skybolt_pillar(frame_idx=0, filename="07_skybolt_0.png"):
    reset_scene(256, 384, samples=24)
    add_camera((0, -5.2, 2.7), (0, 0, 1.85), ortho=True, ortho_scale=5.8)

    seed = 80.0 + frame_idx * 3.9
    # 1. Central towering white-hot plasma core (sleek so blue sheath shines around it!)
    core_mat = make_solid_glow_mat("SkyCore", (0.94, 0.99, 1.0), strength=2.6)
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.15, depth=5.2, location=(0, 0, 2.6))
    bpy.context.active_object.data.materials.append(core_mat)

    # 2. Vivid sapphire-blue & electric-cyan outer plasma sheath
    sheath_mat = make_emission_alpha_mat(
        "SkySheath",
        [(0.0, (0.08, 0.24, 1.0, 1.0)), (0.5, (0.16, 0.68, 1.0, 1.0)), (1.0, (0.75, 0.95, 1.0, 1.0))],
        strength=1.05, noise_scale=4.5, coord='GENERATED', alpha_boost=1.35, fade_u=False, fade_v=False, seed=seed
    )
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.46, depth=5.2, location=(0, 0, 2.6))
    bpy.context.active_object.data.materials.append(sheath_mat)

    # 3. Spiraling vertical lightning bolts + outward striking ground arcs
    bolt_blue = make_solid_glow_mat("SkyArcBlue", (0.28, 0.78, 1.0), strength=2.2)
    bolt_white = make_solid_glow_mat("SkyArcWhite", (0.88, 0.98, 1.0), strength=2.5)
    rng = random.Random(880 + frame_idx * 29)
    for k in range(6):
        ang = k * math.tau / 6 + frame_idx * 0.8
        create_jagged_bolt(
            f"VertBolt_{k}",
            (math.cos(ang) * 0.38, math.sin(ang) * 0.38, 4.8),
            (math.cos(ang + 1.1) * 0.25, math.sin(ang + 1.1) * 0.25, 0.05),
            segments=16, jitter=0.30, radius=0.042, seed=900 + k + frame_idx * 10,
            mat=bolt_blue if k % 2 else bolt_white, branches=1
        )
    for k in range(12):
        ang = k * math.tau / 12 + rng.uniform(-0.18, 0.18)
        r = rng.uniform(1.15, 1.95)
        create_jagged_bolt(
            f"GroundArc_{k}", (0, 0, 0.22),
            (math.cos(ang) * r, math.sin(ang) * r, rng.uniform(0.0, 0.55)),
            segments=10, jitter=0.16, radius=0.028, seed=940 + k + frame_idx * 13,
            mat=bolt_blue if k % 2 else bolt_white, branches=1
        )

    # 4. Ionized blue-violet smoke plumes around impact
    ion_smoke = make_smoke_shader("IonSmoke", seed=seed, color=(0.14, 0.18, 0.42), opacity=0.62)
    for k in range(6):
        ang = k * math.tau / 6 + 0.4
        create_displaced_sphere(
            f"IonSmoke_{k}",
            loc=(math.cos(ang) * 0.78, math.sin(ang) * 0.65, 0.48 + (k % 2) * 0.32),
            scale=(0.62, 0.55, 0.52),
            subdiv=3, noise_scale=2.4, strength=0.36, seed=960 + k, mat=ion_smoke
        )

    # 5. Concentric electric-blue shockwave rings + hot orange-scorched core crack
    em_ring = make_emission_alpha_mat(
        "EMRing", [(0.0, (0.14, 0.58, 1.0, 1.0)), (1.0, (0.78, 0.96, 1.0, 1.0))],
        strength=1.8, noise_scale=6.0, alpha_boost=1.8, fade_u=False, fade_v=True
    )
    for r, w in [(1.12, 0.16), (1.58, 0.12)]:
        pts = [Vector((math.cos(i / 48 * math.tau) * r, math.sin(i / 48 * math.tau) * r, 0.04)) for i in range(49)]
        create_ribbon_mesh(f"EMRing_{r}", pts, [w] * 49, mat=em_ring)

    scorch_mat = make_solid_glow_mat("ScorchOrange", (1.0, 0.44, 0.08), strength=1.9)
    for k in range(6):
        ang = k * math.tau / 6 + 0.2
        create_jagged_bolt(f"Scorch_{k}", (0, 0, 0.02),
                           (math.cos(ang) * 0.80, math.sin(ang) * 0.80, 0.02),
                           segments=5, jitter=0.08, radius=0.028, seed=990 + k, mat=scorch_mat, branches=0)

    create_displaced_sphere("ImpactFlash", loc=(0, 0, 0.14), scale=(0.40, 0.40, 0.22),
                            subdiv=3, noise_scale=3.0, strength=0.14, seed=frame_idx, mat=core_mat)

    render_to(filename)


# ---------------------------------------------------------------------------
# 8. Gale Vortex Cyclone (08-vfx-gale-vortex.png)
# ---------------------------------------------------------------------------

def render_gale_vortex(frame_idx=0, filename="08_gale_vortex_0.png"):
    reset_scene(256, 256, samples=24)
    add_camera((0, -2.9, 4.0), (0, 0, 0.65), ortho=True, ortho_scale=4.4)

    phase = frame_idx * (math.tau / 3.0)
    eye_mat = make_smoke_shader("VortexEye", seed=phase, color=(0.04, 0.12, 0.16), opacity=0.48)
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=0.25, radius2=0.88, depth=1.65, location=(0, 0, 0.85))
    bpy.context.active_object.data.materials.append(eye_mat)

    wind_mat1 = make_emission_alpha_mat(
        "WindBright",
        [(0.0, (0.38, 0.86, 0.88, 1.0)), (0.5, (0.78, 0.97, 0.96, 1.0)), (1.0, (0.98, 1.0, 1.0, 1.0))],
        strength=1.45, noise_scale=7.5, alpha_boost=1.55, distortion=0.55, seed=frame_idx * 1.9
    )
    wind_mat2 = make_emission_alpha_mat(
        "WindCyan",
        [(0.0, (0.20, 0.72, 0.78, 1.0)), (1.0, (0.72, 0.96, 0.95, 1.0))],
        strength=1.25, noise_scale=6.0, alpha_boost=1.25, distortion=0.7, seed=frame_idx * 2.7
    )

    for r_idx in range(10):
        pts, ws = [], []
        turns = 2.1 + (r_idx % 3) * 0.45
        ang0 = phase + r_idx * (math.tau / 10.0)
        z_start = 0.04 + (r_idx % 4) * 0.08
        z_end = 1.65 + (r_idx % 3) * 0.16
        r_scale = 0.88 + (r_idx % 3) * 0.15
        steps = 44
        for i in range(steps + 1):
            u = i / steps
            z = z_start + (z_end - z_start) * u
            r = (0.34 + 1.05 * (u ** 0.82)) * r_scale
            ang = ang0 + u * math.tau * turns
            sway_x = math.sin(u * math.pi + phase) * 0.10
            pts.append(Vector((math.cos(ang) * r + sway_x, math.sin(ang) * r, z)))
            ws.append((0.11 + 0.14 * u) * (math.sin(u * math.pi) ** 0.55))
        create_ribbon_mesh(f"WindRibbon_{r_idx}", pts, ws,
                           mat=wind_mat1 if r_idx % 2 == 0 else wind_mat2)

    for r, w in [(1.18, 0.12), (1.52, 0.09)]:
        pts = [Vector((math.cos(i / 48 * math.tau + phase) * r, math.sin(i / 48 * math.tau + phase) * r, 0.04)) for i in range(49)]
        create_ribbon_mesh(f"GroundWind_{r}", pts, [w] * 49, mat=wind_mat2)

    leaf_mat = make_solid_glow_mat("WindLeaf", (0.58, 0.94, 0.78), strength=1.5)
    rng = random.Random(1000 + frame_idx * 13)
    for k in range(16):
        u = rng.uniform(0.08, 0.96)
        ang = phase + rng.uniform(0, math.tau)
        r = (0.55 + 1.05 * (u ** 0.8)) * rng.uniform(0.95, 1.25)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.04,
                                              location=(math.cos(ang) * r, math.sin(ang) * r, u * 1.75))
        lf = bpy.context.active_object
        lf.scale = (2.1, 0.75, 0.25)
        lf.rotation_euler = (rng.uniform(0, 2), rng.uniform(0, 2), ang + 1.2)
        lf.data.materials.append(leaf_mat)

    render_to(filename)


def main():
    print("=== Rendering Blender 3D VFX Sprites (v2 Saturated) ===")
    render_crescent_slash(evolved=False, filename="01_slash_moon.png")
    render_crescent_slash(evolved=True, filename="01_slash_moon_evolved.png")
    render_star_arrow(giant=False, filename="02_star_arrow.png")
    render_star_arrow(giant=True, filename="02_star_arrow_giant.png")
    for i in range(3):
        render_ember_fireball(frame_idx=i, filename=f"03_ember_orb_{i}.png")
    for i in range(2):
        render_ember_blast(frame_idx=i, filename=f"03_ember_blast_{i}.png")
    for i in range(2):
        render_storm_orb(frame_idx=i, filename=f"04_storm_orb_{i}.png")
    render_nova_meteor(filename="05_nova_meteor.png")
    for i in range(2):
        render_nova_impact(frame_idx=i, filename=f"05_nova_impact_{i}.png")
    render_frost_shard(filename="06_frost_shard.png")
    render_frost_cluster(filename="06_frost_cluster.png")
    for i in range(2):
        render_skybolt_pillar(frame_idx=i, filename=f"07_skybolt_{i}.png")
    for i in range(3):
        render_gale_vortex(frame_idx=i, filename=f"08_gale_vortex_{i}.png")
    print("=== All 21 Blender VFX sprites rendered successfully! ===")


if __name__ == "__main__":
    main()
