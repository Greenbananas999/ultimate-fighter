from comp import *

# the cleaned photo sky as light for the painted landscape, already turned so its sun lines up with the game's
im = cv2.imread(WORK + "sky_sunset.png")[..., ::-1].astype(np.float32) / 255
h = 1024
im = cv2.resize(im, (2 * h, h), interpolation=cv2.INTER_AREA)
u = (np.arange(2 * h) + 0.5) / (2 * h)
mx = np.broadcast_to((((u - SUN_U) + 0.666) % 1 * 2 * h - 0.5)[None], (h, 2 * h)).astype(np.float32)
my = np.broadcast_to(np.arange(h)[:, None], (h, 2 * h)).astype(np.float32)
o = cv2.remap(im, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
l = lin(o)
l = l * (1 + 6 * np.clip(o.max(-1, keepdims=True) - 0.93, 0, 1) / 0.07 * 0.5)
l[h // 2 :] = np.array([0.05, 0.045, 0.05])
cv2.imwrite(WORK + "sunset_env.hdr", l[..., ::-1].astype(np.float32))
