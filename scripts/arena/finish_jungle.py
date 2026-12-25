from comp import *
from clouds import *

W = int(sys.argv[1])
H, e, u = grid(W)
EL = 30.0
S = clear_sky("jungle", W)
S = sat(S * 1.3 / (1 + 0.9 * lum(S)), 0.75) * np.array([1.02, 1.03, 0.98])
m = angle(e, u, EL, SUN_U)[..., None]
glow = np.exp(-m / 34)
hz = np.array([0.40, 0.47, 0.44]) * (1 - glow) + np.array([0.96, 0.90, 0.68]) * glow
c = cumulus(W, 0.75, base=900, top=2800, cover=0.62, size=2600, at=(14000, 33000))
S = over(S, c, (0.62, 0.55, 0.42), (0.36, 0.40, 0.40), hz * 1.15, 12000)
low = np.exp(-np.maximum(e, 0) / 16)[..., None]
S = S * (1 - low * 0.7) + hz * 1.25 * low * 0.7
S = S + np.exp(-m / 7) * np.array([0.5, 0.44, 0.28])
rgb, a, z = layer(WORK + "jungle_far.exr", W, 44)
f = 1 - np.exp(-np.maximum(0, z - 34) / 130)
f = np.clip(f * 0.92 + 0.30 * np.exp(-(((e - 1.0) / 4.0) ** 2))[..., None] * smooth(36, 110, z) * (1 - f), 0, 0.95)
far = S * (1 - a) + sat(rgb, 0.85) * np.array([1.05, 1.04, 0.90]) * 1.5 * (1 - f) + hz * f * a
far = far + shafts(far, m, EL, 0.6) * np.array([0.95, 0.88, 0.60]) * 0.8
far = shoulder(far, 0.72)
save(far, OUT + "jungle-far.webp", 93)
top = int((E1 - 42) / (E1 - E0) * H)


def humid(n, z):
    n = sat(n, 0.85)
    k = 0.035
    g = glow[top : top + n.shape[0]]
    g = np.concatenate([g, np.repeat(g[-1:], n.shape[0] - g.shape[0], 0)]) if g.shape[0] < n.shape[0] else g
    return n * np.array([1.05, 1.04, 0.90]) * 1.5 * (1 - k * (1 + g)) + (np.array([0.42, 0.50, 0.44]) * (1 - g) + np.array([0.98, 0.92, 0.66]) * g) * k * (1 + g) * 0.8


near_ring("jungle", W, far, humid)
