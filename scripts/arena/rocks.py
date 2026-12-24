"""Packs three scanned boulders (shape and pictures), and the pictures for hewn stone and bark."""

import cv2, numpy as np, json, os, struct, glob
from PIL import Image
from where import WORK, OUT

# boulders
import py7zr

if not os.path.exists(WORK + "rk/3/Test - Photogrammetric ClusterRock"):
    with py7zr.SevenZipFile(WORK + "oga/rock3.7z") as z:
        z.extract(WORK + "rk/3", targets=[f for f in z.getnames() if "/LOD5" in f or f.endswith("LOD5")])
R = [
    (WORK + "rk/1/Test - Photogrammetric Rock/LOD4/Rock_LOD4", "-2k.obj"),
    (WORK + "rk/2/Rock2_LOD_2k/Rock2_LOD_2k", ".obj"),
    (WORK + "rk/3/Test - Photogrammetric ClusterRock/LOD5/ClusterRock_LOD5", "-2k.obj"),
]


def obj(p):
    v = []
    t = []
    f = []
    for l in open(p):
        s = l.split()
        if not s:
            continue
        if s[0] == "v":
            v.append([float(x) for x in s[1:4]])
        elif s[0] == "vt":
            t.append([float(x) for x in s[1:3]])
        elif s[0] == "f":
            q = [tuple(int(y) if y else 0 for y in x.split("/")[:2]) for x in s[1:]]
            for k in range(1, len(q) - 1):
                f.append([q[0], q[k], q[k + 1]])
    return np.array(v), np.array(t), f


Q = 1024
dif = np.zeros((Q, Q * 3, 3), np.uint8)
nor = np.full((Q, Q * 3, 3), (128, 128, 255), np.uint8)
parts = []
blob = b""
for k, (b, e) in enumerate(R):
    p = b + e if os.path.exists(b + e) else sorted(glob.glob(glob.escape(b) + "*.obj"))[0]
    v, t, f = obj(p)
    d = b + "_diffuse.tga"
    n = [x for x in (b + "_normals.tga", b + "_normal.tga") if os.path.exists(x)][0]
    o = b + "_occlusion.tga"
    D = np.asarray(Image.open(d).convert("RGB").resize((Q, Q), Image.LANCZOS)).astype(np.float32)
    O = np.asarray(Image.open(o).convert("L").resize((Q, Q))).astype(np.float32) / 255
    dif[:, k * Q : k * Q + Q] = (D * (0.35 + 0.65 * O[..., None])).clip(0, 255)
    nor[:, k * Q : k * Q + Q] = np.asarray(Image.open(n).convert("RGB").resize((Q, Q), Image.LANCZOS))
    # which way is up, and its size
    ext = v.max(0) - v.min(0)
    print(os.path.basename(p), len(v), len(t), len(f), v.min(0).round(2), v.max(0).round(2))
    idx = {}
    V = []
    U = []
    F = []
    for tri in f:
        for a, b_ in tri:
            if (a, b_) not in idx:
                idx[(a, b_)] = len(V)
                V.append(v[a - 1])
                U.append(t[b_ - 1])
            F.append(idx[(a, b_)])
    parts.append((np.array(V), np.array(U), np.array(F, np.uint16), p))
head = []
body = b""
for k, (v, u, f, p) in enumerate(parts):
    cov = np.zeros((Q, Q), np.uint8)
    q = np.stack([u[:, 0] * Q, (1 - u[:, 1]) * Q], 1)
    for t in f.reshape(-1, 3):
        cv2.fillConvexPoly(cov, np.round(q[t]).astype(np.int32), 255)
    a = (cov > 0).astype(np.float32)
    for im in (dif, nor):
        c = im[:, k * Q : k * Q + Q].astype(np.float32)
        e = cv2.erode(a, np.ones((3, 3)))
        out = c * e[..., None]
        w = e.copy()
        for s in (1.5, 5, 18, 60, 200):
            b = cv2.GaussianBlur(c * e[..., None], (0, 0), s)
            bw = cv2.GaussianBlur(e, (0, 0), s)
            m = (w == 0) & (bw > 1e-3)
            out[m] = b[m] / bw[m][:, None]
            w[m] = 1
        im[:, k * Q : k * Q + Q] = out.clip(0, 255)
    lo, hi = v.min(0), v.max(0)
    size = max(hi[0] - lo[0], hi[2] - lo[2])
    v = (v - [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]) / size
    print(v.min(0).round(2), v.max(0).round(2), cov.mean() / 255)
    head.append(dict(points=len(v), corners=len(f)))
    body += (
        (v * 16000).round().astype("<i2").tobytes()
        + (np.stack([(u[:, 0].clip(0, 1) + k) / 3, u[:, 1].clip(0, 1)], 1) * 65535).round().astype("<u2").tobytes()
        + f.astype("<u2").tobytes()
    )
h = json.dumps(head).encode()
h += b" " * ((-len(h)) % 4)
open(OUT + "rocks.bin", "wb").write(struct.pack("<I", len(h)) + h + body)
Image.fromarray(dif).save(OUT + "rocks.webp", quality=80, method=6)
Image.fromarray(nor).save(OUT + "rocks-n.webp", quality=82, method=6)
A = WORK + "npm/env/package/asset/"


def t(src, name, n, q):
    cv2.imwrite(OUT + name + ".webp", cv2.resize(cv2.imread(A + src), (n, n), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, q])


t("mossy_rock_2k_jpg/mossy_rock_diff_2k.jpg", "stone", 1024, 78)
t("mossy_rock_2k_jpg/mossy_rock_nor_2k.jpg", "stone-n", 1024, 78)
t("bark_brown_02_2k_jpg/bark_brown_02_diff_2k.jpg", "bark", 512, 80)
t("bark_brown_02_2k_jpg/bark_brown_02_nor_2k.jpg", "bark-n", 512, 80)
