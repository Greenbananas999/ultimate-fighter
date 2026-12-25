import sys
from ruin import *

# Only the nearer trees and undergrowth: the woods behind them are a photograph.
W = int(sys.argv[-2])
SP = int(sys.argv[-1])
LK = SUN_U * 2 * np.pi - np.pi
sc = reset()
H = lambda X, Y: 0 * X
g = mesh(
    "g",
    [(-300, -300, 0), (300, -300, 0), (300, 300, 0), (-300, 300, 0)],
    [[0, 1, 2, 3]],
    mats=(ground("leaves", EN + "forrest_ground_03_2k_jpg/forrest_ground_03_diff_2k.jpg", 0.3, (1.2, 0.8, 0.4)),),
)
land = obj("g", g)
land.is_holdout = True
nearc = coll("near")
ob = bark("oakb", EZ + "bark/oak_color_1k.jpg", (0.26, 0.25, 0.24))
bb = bark("birch", EZ + "bark/birch_color_1k.jpg", (0.8, 0.8, 0.78))
gold = leaf("gold", EZ + "leaves/aspen_color.png", (0.62, 0.50, 0.30), 1.0, 0.4, rand=0.5)
yel = leaf("yel", PL + "plant_12.png", (0.50, 0.42, 0.26), 1.0, 0.4, rand=0.5)
rus = leaf("rus", EZ + "leaves/oak_color.png", (0.95, 0.36, 0.16), 1.0, 0.35, rand=0.5)


def thin(me, keep, seed):
    """Autumn: most leaves are already down."""
    import bmesh

    r = np.random.default_rng(seed)
    n = len(me.polygons)
    mi = np.zeros(n, np.int32)
    me.polygons.foreach_get("material_index", mi)
    quad = np.arange(n) // 2
    drop = (mi == 1) & (r.random(quad.max() + 1)[quad] > keep)
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in np.where(drop)[0]], context="FACES")
    bm.to_mesh(me)
    bm.free()
    return me


T = [
    thin(tree("a", "ash1", gold, ob, 19), 0.05, 1),
    thin(tree("b", "oak1", rus, ob, 17), 0.09, 2),
    thin(tree("c", "ash1", yel, ob, 17), 0.0, 3),
    thin(tree("d", "oak1", rus, ob, 14), 0.05, 4),
    thin(tree("e", "ash1", rus, ob, 20), 0.03, 5),
    thin(tree("f", "oak1", gold, ob, 18), 0.0, 6),
]
clump = lambda x, y, q: (np.sin(lam(x, y) * 3 + 0.4) + 0.6 * np.sin(lam(x, y) * 7 + 1) + q * 0.9 > 0.75)
P = ring(20, 25, 35, int(8), clump, 0.7)
r = np.random.default_rng(5)
scatter(T, on(P, H, 0.1), r.random(len(P)) * 6.28, r.uniform(0.6, 1.05, len(P)), nearc, 0.04)
fe = leaf("fern", PL + "plant_25.png", (0.36, 0.2, 0.09))
fe2 = leaf("fern2", PL + "plant_34.png", (0.8, 0.46, 0.24))
dr = leaf("dry", PL + "plant_36.png", (0.6, 0.52, 0.36), 1.2)
dr2 = leaf("dry2", PL + "plant_37.png", (0.85, 0.78, 0.6))
br = leaf("bare", PL + "plant_38.png")
br2 = leaf("bare2", PL + "plant_54.png")
bu = leaf("bu", PL + "plant_09.png", (0.5, 0.42, 0.4))
gr = leaf("grn", PL + "plant_33.png", (0.8, 0.85, 0.6))
by = leaf("by", PL + "plant_12.png", (0.2, 0.17, 0.1))
U = [
    tuft("f1", 1, fe, 16, 0.8, 0.2, 1.1, 0.65, True),
    tuft("g1", 3, dr, 10, 0.7, 0.3, aspect=0.7),
    tuft("f2", 2, fe2, 15, 0.9, 0.2, 1.1, 0.75, True),
    tuft("b1", 6, br, 8, 2.4, 0.5, 0.5, 0.68),
    tuft("g3", 7, dr2, 9, 0.8, 0.3, aspect=0.6),
    tuft("b3", 8, gr, 26, 1.3, 0.5, 0.8, 0.24),
    tuft("b5", 12, br2, 9, 1.4, 0.5, 0.5, 1.5),
    tuft("b4", 9, by, 9, 1.4, 0.5, 0.6, 0.7),
    tuft("g2", 5, dr, 9, 0.55, 0.35, aspect=0.75),
    tuft("f3", 4, fe2, 13, 0.7, 0.2, 1.3, 0.75, True),
]
P = ring(760, 24.0, 36, 12, lambda x, y, q: fbm(x / 7, y / 7, 3, 77) + q * 0.25 > 0.52, 0.8)
r = np.random.default_rng(6)
scatter(U, on(P, H, 0.05), r.random(len(P)) * 6.28, r.uniform(0.5, 1.2, len(P)), nearc, 0.08)
world(EN + "hdris/autumn_hockey_2k.hdr", 0, 1.0, (1, 0.97, 0.92))
sun(0.5, (1, 0.86, 0.62), 2.2, 3.0)
pano(WORK + "woods_near.exr", W, -8, 42, SP)
