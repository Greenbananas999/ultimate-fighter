"""
Packs the free MakeHuman body into the small files the duel fighters are built from.
You only need this to add another hairstyle, skin or face shape; the results are already in src/render/human/.

  1. In an empty folder:  npm pack ara3d-data@1.4.0  and unpack it (CC0 public domain, see src/render/human/CREDITS.md)
  2. python3 scripts/human/bake.py <that folder>/package/assets

Writes human.bin.gz (body, face shapes, skeleton weights, hair and eyes) plus the skin and hair pictures.
"""
import gzip, json, os, struct, sys
import numpy as np
from PIL import Image

SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), "../../src/render/human/assets")
BODY = 13380  # the vertices after this are helpers, not skin

TYPES = {"Uint32Array": np.uint32, "Float32Array": np.float32, "Uint8Array": np.uint8, "Uint16Array": np.uint16}


def load(name):
    raw = gzip.open(os.path.join(SRC, name)).read()
    n = struct.unpack("<I", raw[4:8])[0]
    head = json.loads(raw[8 : 8 + n])
    return head["meta"], {a["name"]: np.frombuffer(raw, TYPES[a["type"]], a["length"], 8 + n + a["offset"]) for a in head["arrays"]}


# ── The fighters' own skeleton, and which MakeHuman bones feed each of its bones ──
SIDE = ["shoulder", "upper", "fore", "twist", "hand", "thigh", "shin", "foot"]
BONES = ["hips", "spine", "chest", "neck", "head"] + [f"{b}.{s}" for s in "RL" for b in SIDE] + [f"finger{f}-{k}.{s}" for s in "RL" for f in range(1, 6) for k in range(1, 4)]
ID = {b: i for i, b in enumerate(BONES)}


def target_bones(name):
    base, _, side = name.partition(".")
    s = "." + side
    if base.startswith("finger"):
        return {name: 1}
    if base.startswith("metacarpal") or base == "wrist":
        return {"hand" + s: 1}
    if base.startswith("toe") or base == "foot":
        return {"foot" + s: 1}
    if base in ("spine04", "spine03"):
        return {"spine": 1}
    if base in ("spine02", "spine01", "breast"):
        return {"chest": 1}
    if base == "neck01":
        return {"neck": 0.6, "chest": 0.4}
    if base.startswith("neck"):
        return {"neck": 0.7, "head": 0.3} if base == "neck03" else {"neck": 1}
    fixed = {"root": "hips", "spine05": "hips", "pelvis": "hips", "upperarm01": "upper", "upperarm02": "upper", "lowerarm01": "fore", "lowerarm02": "twist",
             "upperleg01": "thigh", "upperleg02": "thigh", "lowerleg01": "shin", "lowerleg02": "shin"}
    if base == "clavicle":
        return {"chest": 0.65, "shoulder" + s: 0.35}
    if base == "shoulder01":
        return {"shoulder" + s: 1}
    if base in fixed:
        t = fixed[base]
        return {t if t in ID else t + s: 1}
    return {"head": 1}  # jaw, lips, eyelids and so on all ride on the head


# ── Joints we need, as extra points that morph along with the body ──
JOINTS = {"root": "upperleg01.{}____head", "spine": "spine04____head", "chest": "spine02____head", "neck": "neck01____head", "head": "head____head", "crown": "head____tail"}
for s in "RL":
    JOINTS |= {f"clavicle.{s}": f"clavicle.{s}____head", f"upper.{s}": f"upperarm01.{s}____head", f"fore.{s}": f"lowerarm01.{s}____head", f"hand.{s}": f"wrist.{s}____head",
               f"thigh.{s}": f"upperleg01.{s}____head", f"shin.{s}": f"lowerleg01.{s}____head", f"foot.{s}": f"foot.{s}____head", f"toe.{s}": f"toe1-1.{s}____head", f"eye.{s}": f"eye.{s}____head"}
    for f in range(1, 6):
        for k in range(1, 4):
            JOINTS[f"finger{f}-{k}.{s}"] = f"finger{f}-{k}.{s}____head"
        JOINTS[f"finger{f}-4.{s}"] = f"finger{f}-3.{s}____tail"
del JOINTS["root"]

# ── Body shapes kept (short name: MakeHuman targets added together) ──
MACRO = "macrodetails/"
UNI = MACRO + "universal-male-"
UNI_F = MACRO + "universal-female-"
FACE = "expression/units/caucasian/"
both = lambda p: [p.format("l"), p.format("r")]
lr = lambda p: [p.format("left"), p.format("right")]
SHAPES = {
    **{f"{r}-{a}": [f"{MACRO}{r}-male-{a}"] for r in ("caucasian", "african", "asian") for a in ("young", "old")},
    "young-average": [UNI + "young-averagemuscle-averageweight"], "young-lean": [UNI + "young-averagemuscle-minweight"], "young-heavy": [UNI + "young-averagemuscle-maxweight"],
    "young-strong": [UNI + "young-maxmuscle-averageweight"], "young-stronglean": [UNI + "young-maxmuscle-minweight"], "young-strongheavy": [UNI + "young-maxmuscle-maxweight"],
    "old-average": [UNI + "old-averagemuscle-averageweight"], "old-strong": [UNI + "old-maxmuscle-averageweight"],
    # women (young only; the game's women are all in their twenties)
    **{f"woman-{r}": [f"{MACRO}{r}-female-young"] for r in ("caucasian", "african", "asian")},
    "woman-average": [UNI_F + "young-averagemuscle-averageweight"], "woman-lean": [UNI_F + "young-averagemuscle-minweight"], "woman-strong": [UNI_F + "young-maxmuscle-averageweight"],
    "ideal": [MACRO + "proportions/male-young-maxmuscle-averageweight-idealproportions"],
    "vshape": ["torso/torso-vshape-incr"], "pecs": ["torso/torso-muscle-pectoral-incr"],
    # face shapes: each fighter gets his own mix
    "square": ["head/head-square"], "rectangular": ["head/head-rectangular"], "oval": ["head/head-oval"], "gaunt": ["head/head-fat-decr"] + both("cheek/{}-cheek-inner-decr"), "full": ["head/head-fat-incr"],
    "cheekbones": both("cheek/{}-cheek-bones-incr"), "jaw": ["chin/chin-width-incr", "chin/chin-bones-incr"], "chin": ["chin/chin-prominent-incr"], "cleft": ["chin/chin-cleft-incr"], "longchin": ["chin/chin-height-incr"],
    "hump": ["nose/nose-hump-incr"], "greek": ["nose/nose-greek-incr"], "wide-nose": ["nose/nose-scale-horiz-incr"], "narrow-nose": ["nose/nose-scale-horiz-decr"], "big-nose": ["nose/nose-volume-incr"], "long-nose": ["nose/nose-scale-vert-incr"], "hooked": ["nose/nose-point-down"],
    "brow": ["forehead/forehead-trans-forward"], "low-brows": ["eyebrows/eyebrows-trans-down"], "wide-mouth": ["mouth/mouth-scale-horiz-incr"], "thin-lips": ["mouth/mouth-upperlip-volume-decr", "mouth/mouth-lowerlip-volume-decr"],
    "folds": ["mouth/mouth-laugh-lines-in"], "bags": both("eyes/{}-eye-bag-incr"), "small-eyes": both("eyes/{}-eye-scale-decr"), "thick-neck": ["neck/neck-scale-horiz-incr", "neck/neck-scale-depth-incr"],
    # expressions
    "scowl": lr(FACE + "eyebrows-{}-down") + [FACE + "mouth-compression"], "squint": lr(FACE + "eye-{}-slit"), "closed": lr(FACE + "eye-{}-closure"), "shout": [FACE + "mouth-open", FACE + "mouth-upward-retraction"], "grimace": [FACE + "mouth-retraction", FACE + "mouth-parling"],
}

HAIR = ["short02", "ponytail01"]
BROWS = ["eyebrow001", "eyebrow007", "eyebrow010"]
SKINS = {"caucasian": "skin_middleage_caucasian_male_bare.jpg", "weathered": "skin_old_caucasian_male_bare.jpg", "african": "skin_middleage_african_male_bare.jpg", "asian": "skin_middleage_asian_male_bare.jpg",
         "woman-caucasian": "skin_young_caucasian_female_bare.jpg", "woman-asian": "skin_young_asian_female_bare.jpg", "woman-african": "skin_young_african_female_bare.jpg"}

meta, base = load("base.pack")
tmeta, tdata = load("targets.pack")
P = base["positions"].reshape(-1, 3)
cubes = [meta["joints"][j] for j in JOINTS.values()]


# Hair, eyes and lashes are pinned partly to MakeHuman's invisible helper points, so keep those they use.
FITS = [(kind, n, load(f"proxies/{folder}{n}.pack")) for kind, folder, names in (("eyes", "eyes_", ["low-poly"]), ("brows", "eyebrows_", BROWS), ("lashes", "eyelashes_", ["eyelashes02"]), ("hair", "hair_", HAIR)) for n in names]
helpers = np.unique(np.concatenate([a["refs"][a["refs"] >= BODY] for _, _, (_, a) in FITS]))
keep = np.concatenate([np.arange(BODY), helpers])
slot = np.zeros(len(P), np.uint16)
slot[keep] = np.arange(len(keep))


def with_joints(v):
    return np.concatenate([v[keep], np.array([v[c].mean(0) for c in cubes])])


def shape(names):
    d = np.zeros_like(P)
    for n in names:
        at, count, scale = tmeta["targets"][n]
        cut = slice(at, at + count)
        for k, axis in enumerate("xyz"):
            steps = tdata[axis + "lo"][cut].astype(np.uint16) | (tdata[axis + "hi"][cut].astype(np.uint16) << 8)
            v = np.cumsum(steps, dtype=np.uint16).astype(np.int16)  # stored as differences from one point to the next
            np.add.at(d[:, k], np.cumsum(tdata["idx"][cut].astype(int)), v * scale)
    return with_joints(d)


arrays, header = [], {"bones": BONES, "joints": list(JOINTS), "body": BODY, "points": len(keep), "shapes": {}, "fits": {}, "arrays": {}}


def put(name, a):
    header["arrays"][name] = [a.dtype.name, len(a.ravel())]
    arrays.append((name, a))


# Body: positions (3000 steps to the MakeHuman decimetre), faces, texture layout, weights.
put("base", np.round(with_joints(P) * 3000).astype(np.int16))
faces, face_uv = base["faceVerts"].reshape(-1, 4), base["faceUVs"].reshape(-1, 4)
put("faces", faces.astype(np.uint16))
put("faceUV", face_uv.astype(np.uint16))
put("uv", np.round(base["uvs"].clip(0, 1) * 65535).astype(np.uint16))
idx, val = np.zeros((BODY, 4), np.uint8), np.zeros((BODY, 4), np.uint8)
for v in range(BODY):
    w = {}
    for k in range(base["wOff"][v], base["wOff"][v + 1]):
        for b, share in target_bones(meta["bones"][base["wBone"][k]]["name"]).items():
            w[ID[b]] = w.get(ID[b], 0) + share * base["wVal"][k]
    top = sorted(w.items(), key=lambda x: -x[1])[:4]
    total = sum(x[1] for x in top)
    for k, (b, x) in enumerate(top):
        idx[v, k], val[v, k] = b, round(x / total * 255)
put("bone", idx)
put("weight", val)

# Shapes, stored as sparse moves from the base body.
for name, parts in SHAPES.items():
    d = np.round(shape(parts) * 3000).astype(np.int16)
    moved = np.nonzero(np.abs(d).max(1) > 1)[0]
    header["shapes"][name] = len(moved)
    put(f"{name}.i", np.diff(moved, prepend=0).astype(np.uint16))
    put(f"{name}.d", np.diff(d[moved], axis=0, prepend=np.zeros((1, 3), np.int16)).T.astype(np.int16).copy())  # differences; x's, then y's, then z's: packs smaller

# Things fitted onto the body: each point is pinned to three skin points plus an offset.
for kind, n, (m, a) in FITS:
    key = f"{kind}/{n}"
    header["fits"][key] = {"scale": m["scale"], "count": m["vertexCount"]}
    put(key + ".refs", slot[a["refs"]])
    put(key + ".w", a["weights"].astype(np.float32))
    put(key + ".off", a["offsets"].astype(np.float32))
    sizes = a["faceSizes"]
    start = np.concatenate([[0], np.cumsum(sizes)])
    # faceVerts are padded to four per face
    step = len(a["faceVerts"]) // len(sizes)
    tri, tri_uv = [], []
    for f, size in enumerate(sizes):
        fv, fu = a["faceVerts"][f * step : f * step + step], a["faceUVs"][f * step : f * step + step]
        for q in ([0, 1, 2], [0, 2, 3]) if size == 4 else ([0, 1, 2],):
            tri.append(fv[q]); tri_uv.append(fu[q])
    put(key + ".tri", np.array(tri).astype(np.uint16))
    put(key + ".triUV", np.array(tri_uv).astype(np.uint16))
    put(key + ".uv", a["uvs"].astype(np.float32))

blob = b""
for name, a in arrays:
    blob += b"\0" * (-len(blob) % 4)
    header["arrays"][name].append(len(blob))
    blob += a.tobytes()
head = json.dumps(header, separators=(",", ":")).encode()
head += b" " * (-len(head) % 4)
os.makedirs(OUT, exist_ok=True)
with open(os.path.join(OUT, "human.bin.gz"), "wb") as f:
    f.write(gzip.compress(struct.pack("<I", len(head)) + head + blob, 9, mtime=0))

# Pictures.
tex = lambda n: Image.open(os.path.join(SRC, "textures", n))
for name, f in SKINS.items():
    tex(f).convert("RGB").save(os.path.join(OUT, f"skin-{name}.jpg"), quality=84)
for n in HAIR:
    tex(f"hair_{n}_dye.png").convert("RGBA").resize((1024, 1024), Image.LANCZOS).save(os.path.join(OUT, f"hair-{n}.webp"), quality=80)
for n in BROWS:
    tex(f"eyebrows_{n}.png").convert("RGBA").resize((256, 256), Image.LANCZOS).save(os.path.join(OUT, f"brows-{n}.webp"), quality=85)
tex("eyelashes_eyelashes02.png").convert("RGBA").resize((256, 256), Image.LANCZOS).save(os.path.join(OUT, "lashes.webp"), quality=85)
for n in ("brown", "blue"):
    tex(f"eyes_{n}.png").convert("RGB").resize((512, 512), Image.LANCZOS).save(os.path.join(OUT, f"eyes-{n}.jpg"), quality=88)
for f in sorted(os.listdir(OUT)):
    print(f"{os.path.getsize(os.path.join(OUT, f)) // 1024:6} KB  {f}")
