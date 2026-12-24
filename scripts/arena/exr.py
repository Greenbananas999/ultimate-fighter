import OpenEXR, numpy as np


def load(p):
    """-> rgba (premultiplied, linear), depth"""
    ch = {}
    for part in OpenEXR.File(p).parts:
        ch.update({k: v.pixels for k, v in part.channels.items()})
    c = next(v for k, v in ch.items() if k.endswith("Combined"))
    z = next((v for k, v in ch.items() if "Depth" in k), None)
    return np.asarray(c, np.float32), None if z is None else np.asarray(z, np.float32)
