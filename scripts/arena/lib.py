"""Shared Blender helpers for painting the duel backdrops. Scene units are metres; Blender is Z up.
The game is Y up: game (x, y, z) = Blender (x, -y, z) swapped, i.e. blender (X, Y, Z) = game (x, -z, y)."""

import bpy, json, math, numpy as np, os, time
from where import WORK

EN = WORK + "npm/env/package/asset/"
EZ = WORK + "npm/ez/package/src/lib/assets/"
PL = WORK + "pl/"


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    c = sc.cycles
    c.device = "CPU"
    c.use_denoising = True
    c.denoiser = "OPENIMAGEDENOISE"
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.05
    c.max_bounces = 5
    c.diffuse_bounces = 2
    c.glossy_bounces = 2
    c.transmission_bounces = 3
    c.transparent_max_bounces = 24
    c.caustics_reflective = c.caustics_refractive = False
    c.sample_clamp_indirect = 4
    sc.render.use_persistent_data = False
    sc.view_settings.view_transform = "Standard"
    sc.render.film_transparent = True
    return sc


_im = {}


def image(path, data=False):
    k = (path, data)
    if k not in _im:
        im = bpy.data.images.load(path, check_existing=False)
        if data:
            im.colorspace_settings.name = "Non-Color"
        _im[k] = im
    return _im[k]


class M:
    """Tiny helper to wire materials."""

    def __init__(s, name):
        s.m = bpy.data.materials.new(name)
        s.m.use_nodes = True
        s.t = s.m.node_tree
        s.t.nodes.clear()
        s.out = s.n("OutputMaterial")

    def n(s, kind, **kw):
        x = s.t.nodes.new("ShaderNode" + kind)
        for k, v in kw.items():
            if k in ("i",):
                for a, b in v.items():
                    s.set(x, a, b)
            else:
                setattr(x, k, v)
        return x

    def set(s, x, a, b):
        sock = x.inputs[a]
        if isinstance(b, bpy.types.NodeSocket):
            s.t.links.new(b, sock)
        elif isinstance(b, bpy.types.Node):
            s.t.links.new(b.outputs[0], sock)
        else:
            sock.default_value = b

    def tex(s, path, uv=None, data=False, ext="REPEAT", proj=None):
        x = s.n("TexImage")
        x.image = image(path, data)
        x.extension = ext
        if proj:
            x.projection = "BOX"
            x.projection_blend = proj
        if uv is not None:
            s.set(x, "Vector", uv)
        return x

    def mix(s, f, a, b, mode="MIX"):
        x = s.n("MixRGB")
        x.blend_type = mode
        s.set(x, 0, f)
        s.set(x, 1, a)
        s.set(x, 2, b)
        return x

    def math(s, op, a, b=0.0, c=None, clamp=False):
        x = s.n("Math")
        x.operation = op
        x.use_clamp = clamp
        s.set(x, 0, a)
        s.set(x, 1, b)
        if c is not None:
            s.set(x, 2, c)
        return x

    def ramp(s, f, stops):
        x = s.n("ValToRGB")
        s.set(x, 0, f)
        r = x.color_ramp
        while len(r.elements) < len(stops):
            r.elements.new(0.5)
        for e, (p, c) in zip(r.elements, stops):
            e.position = p
            e.color = c if len(c) == 4 else (*c, 1)
        return x

    def noise(s, scale, vec=None, detail=4, rough=0.55):
        x = s.n("TexNoise")
        s.set(x, "Scale", scale)
        s.set(x, "Detail", detail)
        s.set(x, "Roughness", rough)
        if vec is not None:
            s.set(x, "Vector", vec)
        return x

    def surface(s, x):
        s.t.links.new(x.outputs[0], s.out.inputs[0])
        return s.m


def leaf(name, path, tint=(1, 1, 1), bright=1.0, trans=0.35, hue=0.0, rand=0.25, alpha_from=None):
    m = M(name)
    t = m.tex(path, ext="CLIP")
    col = m.mix(1, t, (*[c * bright for c in tint], 1), "MULTIPLY")
    info = m.n("ObjectInfo")
    hs = m.n("HueSaturation")
    m.set(hs, "Color", col)
    m.set(hs, "Value", m.math("ADD", m.math("MULTIPLY", info.outputs["Random"], rand), 1 - rand / 2))
    hs.inputs["Hue"].default_value = 0.5 + hue
    d = m.n("BsdfPrincipled")
    m.set(d, "Base Color", hs)
    d.inputs["Roughness"].default_value = 0.6
    d.inputs["Specular IOR Level"].default_value = 0.25
    tr = m.n("BsdfTranslucent")
    m.set(tr, "Color", hs)
    mx = m.n("MixShader")
    m.set(mx, 0, trans)
    m.t.links.new(d.outputs[0], mx.inputs[1])
    m.t.links.new(tr.outputs[0], mx.inputs[2])
    tp = m.n("BsdfTransparent")
    mo = m.n("MixShader")
    m.set(mo, 0, m.math("GREATER_THAN", t.outputs["Alpha"], 0.4))
    m.t.links.new(tp.outputs[0], mo.inputs[1])
    m.t.links.new(mx.outputs[0], mo.inputs[2])
    return m.surface(mo)


def bark(name, path, tint=(1, 1, 1), scale=(1, 1, 1)):
    m = M(name)
    tc = m.n("TexCoord")
    mp = m.n("Mapping")
    m.set(mp, "Vector", tc.outputs["UV"])
    mp.inputs["Scale"].default_value = scale
    t = m.tex(path, mp)
    d = m.n("BsdfPrincipled")
    m.set(d, "Base Color", m.mix(1, t, (*tint, 1), "MULTIPLY"))
    d.inputs["Roughness"].default_value = 0.9
    b = m.n("Bump")
    m.set(b, "Height", t)
    b.inputs["Strength"].default_value = 0.5
    b.inputs["Distance"].default_value = 0.05
    m.set(d, "Normal", b)
    return m.surface(d)


def mesh(name, verts, faces, uv=None, mats=(), smooth=True, matidx=None, normals=None):
    me = bpy.data.meshes.new(name)
    v = np.asarray(verts, np.float32).reshape(-1, 3)
    f = np.asarray(faces, np.int32)
    kept = f != np.roll(f, 1, 1)  # a corner named twice makes a triangle
    corners = f[kept]
    me.vertices.add(len(v))
    me.vertices.foreach_set("co", v.ravel())
    me.loops.add(len(corners))
    me.loops.foreach_set("vertex_index", corners)
    me.polygons.add(len(f))
    me.polygons.foreach_set("loop_start", np.concatenate([[0], np.cumsum(kept.sum(1))[:-1]]).astype(np.int32))
    if uv is not None:
        l = me.uv_layers.new(name="uv")
        l.data.foreach_set("uv", np.asarray(uv, np.float32).reshape(-1, 2)[corners].ravel())
    for m in mats:
        me.materials.append(m)
    if matidx is not None:
        me.polygons.foreach_set("material_index", np.asarray(matidx, np.int32))
    me.update(calc_edges=True)
    me.validate()
    me.polygons.foreach_set("use_smooth", np.full(len(f), bool(smooth)))
    return me


def obj(name, me, coll=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
    o = bpy.data.objects.new(name, me)
    o.location = loc
    o.rotation_euler = rot
    o.scale = (scale,) * 3 if np.isscalar(scale) else scale
    (coll or bpy.context.scene.collection).objects.link(o)
    return o


def coll(name):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c


def tree(name, file, leafmat, barkmat, height):
    """ez-tree geometry, scaled to a height in metres, standing on the ground."""
    j = json.load(open(WORK + "trees/" + file + ".json"))
    vs = []
    fs = []
    us = []
    mi = []
    off = 0
    for k, part in enumerate(("branches", "leaves")):
        p = np.array(j[part]["p"], np.float32).reshape(-1, 3)
        vs.append(np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1))
        us.append(np.array(j[part]["uv"], np.float32).reshape(-1, 2))
        i = np.array(j[part]["i"], np.int32).reshape(-1, 3)
        fs.append(i + off)
        mi.append(np.full(len(i), k))
        off += len(p)
    v = np.concatenate(vs)
    s = height / v[:, 2].max()
    return mesh(name, v * s, np.concatenate(fs), np.concatenate(us), (barkmat, leafmat), True, np.concatenate(mi))


def world(hdr, az_turn=0.0, strength=1.0, tint=(1, 1, 1), sky=None, cam_visible=False):
    w = bpy.data.worlds.new("w")
    bpy.context.scene.world = w
    w.use_nodes = True
    t = w.node_tree
    t.nodes.clear()
    o = t.nodes.new("ShaderNodeOutputWorld")
    b = t.nodes.new("ShaderNodeBackground")
    b.inputs[1].default_value = strength
    e = t.nodes.new("ShaderNodeTexEnvironment")
    e.image = image(hdr)
    tc = t.nodes.new("ShaderNodeTexCoord")
    mp = t.nodes.new("ShaderNodeMapping")
    mp.inputs["Rotation"].default_value = (0, 0, az_turn)
    mx = t.nodes.new("ShaderNodeMixRGB")
    mx.blend_type = "MULTIPLY"
    mx.inputs[0].default_value = 1
    mx.inputs[2].default_value = (*tint, 1)
    l = t.links
    l.new(tc.outputs["Generated"], mp.inputs[0])
    l.new(mp.outputs[0], e.inputs[0])
    l.new(e.outputs[0], mx.inputs[1])
    l.new(mx.outputs[0], b.inputs[0])
    l.new(b.outputs[0], o.inputs[0])
    return w


KEY = 0.9  # the game's key light stands at this compass angle: game direction (cos KEY, height, sin KEY)


def sun(height, color, power, size=1.0):
    """height is the game's key-light height (y before normalising)."""
    import mathutils

    d = mathutils.Vector((math.cos(KEY), -math.sin(KEY), height))
    L = bpy.data.lights.new("sun", "SUN")
    L.color = color
    L.energy = power
    L.angle = math.radians(size)
    o = bpy.data.objects.new("sun", L)
    o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


SUN_U = (math.atan2(math.cos(KEY), -math.sin(KEY)) / (2 * math.pi) + 0.5) % 1  # where the key light sits across a panorama, 0..1


def pano(path, width, e0, e1, samples, eye=1.6):
    """Render a full turn between elevations e0..e1 (degrees). u=0.5 looks along Blender +Y (game -Z)."""
    sc = bpy.context.scene
    cam = bpy.data.cameras.new("p")
    cam.type = "PANO"
    cam.panorama_type = "EQUIRECTANGULAR"
    cam.clip_start = 0.05
    cam.clip_end = 60000
    o = bpy.data.objects.new("p", cam)
    o.location = (0, 0, eye)
    o.rotation_euler = (math.pi / 2, 0, 0)
    sc.collection.objects.link(o)
    sc.camera = o
    r = sc.render
    r.resolution_x = width
    r.resolution_y = width // 2
    r.resolution_percentage = 100
    r.use_border = True
    r.use_crop_to_border = True
    r.border_min_x = 0
    r.border_max_x = 1
    r.border_min_y = (e0 + 90) / 180
    r.border_max_y = (e1 + 90) / 180
    return shoot(path, samples)


def shoot(path, samples):
    sc = bpy.context.scene
    sc.cycles.samples = samples
    sc.view_layers[0].use_pass_z = True
    f = sc.render.image_settings
    f.media_type = "MULTI_LAYER_IMAGE" if hasattr(f, "media_type") else None
    f.file_format = "OPEN_EXR_MULTILAYER"
    f.color_depth = "16"
    sc.render.filepath = path
    t = time.time()
    bpy.ops.render.render(write_still=True)
    print("RENDER", path, round(time.time() - t), "s", flush=True)


def persp(path, w, h, eye, look, fov, samples):
    import mathutils

    sc = bpy.context.scene
    cam = bpy.data.cameras.new("c")
    cam.angle = math.radians(fov)
    cam.clip_end = 60000
    o = bpy.data.objects.new("c", cam)
    o.location = eye
    o.rotation_euler = (mathutils.Vector(look) - mathutils.Vector(eye)).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(o)
    sc.camera = o
    r = sc.render
    r.use_border = False
    r.resolution_x = w
    r.resolution_y = h
    r.resolution_percentage = 100
    shoot(path, samples)
