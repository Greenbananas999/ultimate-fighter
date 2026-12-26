"""Skies made from nothing: puffy clouds and northern lights, worked out ray by ray."""

import os
import cv2, numpy as np
from numba import njit, prange
from scipy.spatial import cKDTree
from comp import E0, E1, KEY, lum
from where import WORK

N = 96


def _worley(cells, seed):
    """Distance to the nearest of a few random points, in a block that repeats in every direction."""
    g = np.random.default_rng(seed)
    p = (np.stack(np.meshgrid(*[np.arange(cells)] * 3, indexing="ij"), -1).reshape(-1, 3) + g.random((cells**3, 3))) / cells
    q = (np.stack(np.meshgrid(*[np.arange(N)] * 3, indexing="ij"), -1).reshape(-1, 3) + 0.5) / N
    d = cKDTree(p, boxsize=1).query(q, workers=-1)[0] * cells
    return np.clip(1 - d, 0, 1).reshape(N, N, N)


def _soft(power, low, seed):
    """Smooth random lumps that repeat, with most of the change at large sizes."""
    f = np.fft.fftfreq(N) * N
    k = np.sqrt(f[:, None, None] ** 2 + f[None, :, None] ** 2 + f[None, None, :] ** 2)
    s = np.fft.fftn(np.random.default_rng(seed).normal(size=(N, N, N)))
    n = np.fft.ifftn(s * np.where(k >= low, 1 / np.maximum(k, 1) ** power, 0)).real
    n = (n - n.mean()) / n.std()
    return np.clip(n * 0.2 + 0.5, 0, 1)


def blocks():
    f = WORK + "cloud_blocks.npy"
    if not os.path.exists(f):
        body = 0.55 * _soft(2.6, 2, 1) + 0.45 * (_worley(5, 2) * 0.6 + _worley(10, 3) * 0.28 + _worley(20, 4) * 0.12)
        edge = _worley(6, 5) * 0.55 + _worley(12, 6) * 0.3 + _worley(24, 7) * 0.15
        np.save(f, np.stack([body, edge]).astype(np.float32))
    return np.load(f)


@njit(fastmath=True, inline="always")
def _look(t, x, y, z):
    x = (x - np.floor(x)) * N
    y = (y - np.floor(y)) * N
    z = (z - np.floor(z)) * N
    i, j, k = int(x), int(y), int(z)
    u, v, w = x - i, y - j, z - k
    i %= N
    j %= N
    k %= N
    a, b, c = (i + 1) % N, (j + 1) % N, (k + 1) % N
    return ((t[i, j, k] * (1 - u) + t[a, j, k] * u) * (1 - v) + (t[i, b, k] * (1 - u) + t[a, b, k] * u) * v) * (1 - w) + (
        (t[i, j, c] * (1 - u) + t[a, j, c] * u) * (1 - v) + (t[i, b, c] * (1 - u) + t[a, b, c] * u) * v
    ) * w


@njit(fastmath=True, inline="always")
def _thick(body, edge, x, y, z, base, top, cover, size, ragged, fine):
    h = (z - base) / (top - base)
    if h <= 0 or h >= 1:
        return 0.0
    # where there are clouds at all, and how tall each may grow
    big = _look(body, x / (size * 5.2) + 0.13, y / (size * 5.2) + 0.71, 0.37)
    room = (big - (1 - cover)) / 0.22
    if room <= 0:
        return 0.0
    room = min(1.0, room)
    shape = min(1.0, h / 0.07) * max(0.0, 1 - (h / (0.25 + 0.75 * room)) ** 2)
    d = _look(body, x / size, y / size, z / size * 1.15) * 1.25 - (1 - shape * (0.45 + 0.55 * room)) * 0.92
    # thin out towards the rim of a cloudy patch, or the patch would end in a straight cut
    d -= 0.9 * max(0.0, 1 - room / 0.4) ** 2
    if d <= 0:
        return 0.0
    if fine:
        e = _look(edge, x / (size * 0.24), y / (size * 0.24), z / (size * 0.24)) * 0.7 + _look(edge, x / (size * 0.07), y / (size * 0.07), z / (size * 0.07)) * 0.3
        d -= (1 - e) * ragged * (1 - min(1.0, d * 2.2))
    return max(0.0, d)


@njit(parallel=True, fastmath=True)
def _march(body, edge, W, H, sun, base, top, cover, size, ragged, dens, steps, far, ex, ey):
    """-> how sunlit, how lit by the sky, how solid, and how far away the cloud is, for each spot in the sky."""
    out = np.zeros((H, W, 4), np.float32)
    for r in prange(H):
        el = np.radians(E1 - (r + 0.5) / H * (E1 - E0))
        if el < 0.012:
            continue
        se, ce = np.sin(el), np.cos(el)
        t0, t1 = base / se, min(top / se, far)
        if t0 > far:
            continue
        for c in range(W):
            a = ((c + 0.5) / W - 0.5) * 2 * np.pi
            dx, dy, dz = np.sin(a) * ce, np.cos(a) * ce, se
            mu = dx * sun[0] + dy * sun[1] + dz * sun[2]
            ph = 0.75 * (1 - 0.72**2) / (1 + 0.72**2 - 2 * 0.72 * mu) ** 1.5 + 0.5 * (1 - 0.25**2) / (1 + 0.25**2 + 2 * 0.25 * mu) ** 1.5
            ph = min(ph, 5.0)
            n = steps
            st = (t1 - t0) / n
            g = 0.06711056 * c + 0.00583715 * r
            g = 52.9829189 * (g - np.floor(g))
            t = t0 + st * (g - np.floor(g))  # an uneven start hides the steps
            T, L, A, D, wsum = 1.0, 0.0, 0.0, 0.0, 0.0
            for i in range(n):
                x, y, z = dx * t + ex, dy * t + ey, dz * t
                d = _thick(body, edge, x, y, z, base, top, cover, size, ragged, True)
                if d > 0.002:
                    tau = 0.0
                    s = size * 0.035
                    q = s
                    for k in range(5):
                        tau += _thick(body, edge, x + sun[0] * q, y + sun[1] * q, z + sun[2] * q, base, top, cover, size, ragged, k < 2) * s
                        s *= 1.9
                        q += s
                    tau *= dens
                    # light that has bounced about inside reaches deeper than straight sunlight
                    lit = np.exp(-tau) * ph + 0.45 * np.exp(-tau * 0.28) + 0.2 * np.exp(-tau * 0.07)
                    h = (z - base) / (top - base)
                    a_ = 1 - np.exp(-d * dens * st)
                    L += T * a_ * lit
                    A += T * a_ * (0.45 + 0.55 * h)
                    D += T * a_ * t
                    wsum += T * a_
                    T *= 1 - a_
                    if T < 0.01:
                        break
                t += st
            if wsum > 0:
                out[r, c, 0] = L / wsum
                out[r, c, 1] = A / wsum
                out[r, c, 2] = 1 - T
                out[r, c, 3] = D / wsum
    return out


def cumulus(W, height, base=1300, top=2900, cover=0.5, size=2600, ragged=0.55, dens=0.012, steps=150, far=60000, at=(0, 0), work=4096):
    """Heaped clouds with flat bottoms. `height` is the game's key-light height. Returns (sunlit, skylit, solid, distance)."""
    d = np.array([np.cos(KEY), -np.sin(KEY), height])
    d /= np.linalg.norm(d)
    b, e = blocks()
    w = min(W, work)
    o = _march(b, e, w, int(w * (E1 - E0) / 360), d, base, top, cover, size, ragged, dens, steps, far, *[float(v) for v in at])
    # soften the speckle, keep the edges
    o[..., :3] = cv2.bilateralFilter(o[..., :3].copy(), 5, 0.12, 1.6) if w > 1500 else o[..., :3]
    H = int(W * (E1 - E0) / 360)
    return [cv2.resize(o[..., k], (W, H), interpolation=cv2.INTER_CUBIC)[..., None].astype(np.float32) for k in range(4)]


@njit(parallel=True, fastmath=True)
def _curtains(n1, W, H, ex, ey, jit):
    out = np.zeros((H, W, 3), np.float32)
    for r in prange(H):
        el = np.radians(E1 - (r + 0.5) / H * (E1 - E0))
        if el < 0.02:
            continue
        se, ce = np.sin(el), np.cos(el)
        for c in range(W):
            a = ((c + 0.5) / W - 0.5) * 2 * np.pi
            dx, dy = np.sin(a) * ce, np.cos(a) * ce
            g = v = p = 0.0
            steps = 130
            for i in range(steps):
                z = 95 + (i + jit[r % 256, c % 256]) / steps * 190  # kilometres up
                t = z / se
                if t > 1500:
                    continue
                x, y = dx * t + ex, dy * t + ey
                # ribbons: thin lines where a slowly winding value crosses its middle, combed by the magnetic field
                wx = x + 70 * (_look(n1, x / 520 + 0.2, y / 520, 0.1) - 0.5) + 16 * (_look(n1, x / 120, y / 120 + 0.4, 0.6) - 0.5)
                wy = y + 70 * (_look(n1, x / 520, y / 520 + 0.7, 0.8) - 0.5) + 16 * (_look(n1, x / 120 + 0.5, y / 120, 0.3) - 0.5)
                f = _look(n1, wx / 1500 + 0.05, wy / 560 + 0.31, 0.5) - 0.5
                line = np.exp(-((f / 0.014) ** 2)) + 0.18 * np.exp(-((f / 0.06) ** 2))
                if line < 0.004:
                    continue
                comb = 0.35 + 1.3 * _look(n1, x / 26, y / 26, 0.2) ** 2 + 0.5 * _look(n1, x / 9, y / 9, 0.9) ** 2
                on = max(0.0, _look(n1, x / 900 + 0.6, y / 900 + 0.2, 0.75) - 0.40) * 3.6
                up = min(1.0, (z - 95) / 6) * np.exp(-max(0.0, z - 104) / 42)
                e = line * comb * on
                fog = np.exp(-t / 900)
                g += e * up * fog
                v += e * np.exp(-(((z - 195) / 62) ** 2)) * 0.32 * fog
                p += e * np.exp(-(((z - 97) / 4.5) ** 2)) * fog
            out[r, c, 0] = g / steps
            out[r, c, 1] = v / steps
            out[r, c, 2] = p / steps
    return out


def aurora(W, at=(0, 0), work=4096):
    """Northern lights: green curtains with violet tops and a pink hem."""
    w = min(W, work)
    o = _curtains(blocks()[0], w, int(w * (E1 - E0) / 360), float(at[0]), float(at[1]), np.random.default_rng(3).random((256, 256)).astype(np.float32))
    H = int(W * (E1 - E0) / 360)
    o = cv2.resize(cv2.GaussianBlur(o, (0, 0), max(0.8, w / 4096 * 1.5)), (W, H), interpolation=cv2.INTER_CUBIC)
    g, v, p = [np.maximum(o[..., k : k + 1], 0) for k in range(3)]
    return g * np.array([0.10, 1.0, 0.46]) + v * np.array([0.42, 0.18, 0.72]) + p * np.array([1.0, 0.25, 0.55])


def over(sky, cloud, sunlight, skylight, haze, reach=26000):
    """Lay clouds over a sky. Far ones melt into the haze."""
    L, A, a, d = cloud
    c = L * np.array(sunlight) + A * np.array(skylight)
    f = 1 - np.exp(-d / reach)
    return sky * (1 - a) + (c * (1 - f) + haze * f) * a



__all__ = ["cumulus", "aurora", "over", "lum"]
