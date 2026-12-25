"""Cuts the duel sounds in src/sound/assets out of free recordings (listed, with links, in src/sound/CREDITS.md).

    pip install numpy ; ffmpeg on the path
    python3 scripts/sound/build.py <folder with the unpacked downloads>

Each download is unpacked into a folder with the name of its archive. Loose files lie in the folder itself.
Nothing here is needed to run the game: the finished sounds are in the repository.
"""
import glob, os, subprocess, sys
import numpy as np

SR, H = 44100, 220
SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), "../../src/sound/assets")
rng = np.random.default_rng(7)
cache = {}


def load(name, start=None, length=None):
    """A recording as numbers, mono. `name` may hold * and must match one file."""
    key = (name, start, length)
    if key not in cache:
        found = sorted(glob.glob(os.path.join(SRC, name)))
        if len(found) != 1:
            raise SystemExit(f"{name}: found {len(found)} files")
        cut = (["-ss", str(start)] if start is not None else []) + (["-t", str(length)] if length else [])
        raw = subprocess.run(["ffmpeg", "-v", "error", *cut, "-i", found[0], "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
        cache[key] = np.frombuffer(raw, np.float32).astype(np.float64)
    return cache[key]


def envelope(x):
    n = len(x) // H
    return 20 * np.log10(np.sqrt((x[: n * H].reshape(n, H) ** 2).mean(1)) + 1e-9)


def band(x, low=None, high=None):
    """Keep only what is above `low` and below `high` (Hz)."""
    X, f = np.fft.rfft(x, len(x) + 4096), np.fft.rfftfreq(len(x) + 4096, 1 / SR)
    if low: X = X / (1 + (low / np.maximum(f, 1)) ** 4)
    if high: X = X / (1 + (f / high) ** 4)
    return np.fft.irfft(X)[: len(x)]


def speed(x, rate):
    """Played slower (below 1) it is deeper and longer: a bigger thing."""
    return x if rate == 1 else np.interp(np.arange(0, len(x) - 1, rate), np.arange(len(x)), x)


def level(x):
    return x / (np.abs(x).max() + 1e-9)


def onset(x, drop=26):
    """The sound from just before it starts."""
    e = envelope(x)
    first = int(np.argmax(e > e.max() - drop))
    return x[max(0, first * H - 90):]


def fade(x, secs):
    x = x.copy()
    n, k = min(len(x), int(secs * SR)), 60
    x[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    x[:k] *= np.linspace(0, 1, k)
    return x


def mix(*layers):
    """Layers of (sound, how loud) or (sound, how loud, seconds late)."""
    out = np.zeros(max(len(l[0]) + int((l[2] if len(l) > 2 else 0) * SR) for l in layers))
    for l in layers:
        at = int((l[2] if len(l) > 2 else 0) * SR)
        out[at : at + len(l[0])] += l[0] * l[1]
    return out


def hits(name, n, longest=1.1, low=None):
    """The `n` cleanest single blows in a recording of many: loud, and with the longest quiet spell after them."""
    x = load(name)
    e = envelope(x)
    noise, top, found, i = np.percentile(e, 10), e.max(), [], 4
    while i < len(e):
        if e[i] > max(noise + 18, top - 22) and e[i] > e[i - 4 : i].min() + 12:
            k = i + 6
            peak = e[i:k].max()
            while k < len(e) and k - i < longest * SR / H and e[k] > max(noise + 4, peak - 50) and not e[k] > e[k - 4 : k].min() + 10:
                k += 1
            found.append((min(k - i, 60) + (peak - top) * 2, i, k))
            i = k
        i += 1
    best = sorted(sorted(found, reverse=True)[:n], key=lambda f: f[1])
    if len(best) < n: raise SystemExit(f"{name}: only {len(best)} blows")
    return [fade(level(band(x[max(0, a * H - 160) : b * H], low)), min(0.12, (b - a) * H / SR * 0.5)) for _, a, b in best]


def heard(x):
    """How loud it is at its loudest, over a twentieth of a second (decibels, 0 = as loud as can be)."""
    return 10 * np.log10(np.convolve(x**2, np.ones(2205) / 2205, "same").max() + 1e-9)


made = {}


def save(name, x, quality=3, loud=0.0):
    """`loud` squashes a gun's peaks, so that it sounds louder at the same height."""
    x = level(x)
    gun = name.startswith("gun")
    if gun: x = np.tanh(x * (1 + loud)) / np.tanh(1 + loud)
    else:
        # Everything about as loud as everything else (how loud each kind is played is in src/sound/levels.ts).
        y, push = x, 0.0
        while heard(y) < -15 and push < 3:
            push += 0.4
            y = np.tanh(x * (1 + push)) / np.tanh(1 + push)
        x = y * min(1, 10 ** ((-12 - heard(y)) / 20))
    made[name] = made.get(name, 0) + 1
    path = os.path.join(OUT, f"{name}-{made[name]}.ogg")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact", "-c:a", "libvorbis", "-q:a", str(quality), path], input=(x * 0.89).astype(np.float32).tobytes(), check=True)


for old in glob.glob(os.path.join(OUT, "*.ogg")): os.remove(old)

W1, W2 = "medieval_sfx_weapon_on_weapon_*/", "medieval_sfx_textures_*/"
MISC, FALLS, WOODMETAL, MORE = "sfx_100_v2/sfx100v2_", "sfx_breaking_and_falling/bfh1_", "100-CC0-wood-metal-SFX/", "weapons-apparel/sfx/"

# ── Weapon against weapon ──
for name, files in {
    "clash-blade": [("Norse Sword Katana Blade on Blade", 3), ("Sabre Norse Sword Blade on Blade", 3), ("Sabre Katana Blade on Blade", 2)],
    "clash-heavy": [("Axe Norse Sword Blade on Blade", 2), ("Axe Sabre Blade on Blade", 3), ("Spear Norse Sword Blade on Blade", 2)],
    "clash-light": [("Dagger Norse Sword Blade on Blade", 2), ("Seax Norse Sword Blade on Blade", 2), ("Seax Katana Blade on Blade", 2)],
    "clash-mace": [("Mace Norse Sword Blade", 2), ("Mace Katana Blade", 2), ("Mace Sabre Blade", 1)],
    "clash-haft": [("Seax Spear Blade on Haft", 2), ("Axe Spear Blade on haft", 2), ("Spear Spear Blade on Haft", 2)],
    "clash-wood": [("Spear Spear Haft on Haft", 3), ("Axe Spear Haft on Haft", 2), ("Spear Norse Sword Haft on Blade", 2)],
}.items():
    for file, n in files:
        for x in hits(f"{W1}{file}.wav", n): save(name, x, 4)

# ── Swings (the loudest moment is always 0.12 seconds in) ──
def swing(name, file, peaks, low, rate=1.0):
    x = load(f"{W2}{file}.wav")
    for p in peaks:
        y = band(x[int((p - 0.2) * SR) : int((p + 0.3) * SR)], low)
        y = speed(y, rate)
        mid = int(0.2 * SR / rate)
        y = y[mid - int(0.12 * SR) : mid + int(0.2 * SR)]
        y[: int(0.05 * SR)] *= np.linspace(0, 1, int(0.05 * SR))
        save(name, fade(y, 0.1))
swing("swing-blade", "Katana Swing", [0.38, 2.32, 4.58, 5.8, 7.03], 260)
swing("swing-blade", "Sabre Swing", [8.42, 13.35], 260)
swing("swing-light", "Dagger Swing", [0.54, 1.05, 1.59, 2.21], 300)
swing("swing-light", "Seax Swing", [2.48, 3.34], 300)
swing("swing-heavy", "Axe Swing", [0.78, 1.63, 3.5, 4.25, 5.23], 140, 0.85)
swing("swing-spear", "Spear Swing", [0.89, 1.57, 2.37, 3.21, 4.14], 180)

# ── Blows that land ──
punch = [level(load(f"qubodupPunch/qubodupPunch/qubodupPunch0{i}.flac")) for i in (1, 2, 3, 4, 5)]
splat = [level(onset(load(f"independent_nu_ljudbank-wet_squish_slurp_impacts/impsplat/impactsplat0{i}.mp3.flac"), 16)) for i in (1, 2, 3, 6, 8)]
card = [level(onset(load(f"impact_-_starninjas/impact.{i}.ogg"), 16)) for i in (2, 3, 7, 10)]
knock = [level(onset(load(f"{WOODMETAL}wood_hit_0{i}.ogg"))) for i in (1, 2, 3, 4, 8)]
mace = [h for f in ("Mace Norse Sword Blade", "Mace Spear Blade", "Mace Sabre Blade") for h in hits(f"{W1}{f}.wav", 2)]
haft = [h for f in ("Axe Spear Haft on Haft", "Spear Spear Blade on Haft") for h in hits(f"{W1}{f}.wav", 3)]
for i in range(5): save("hit-cut", fade(mix((punch[i], 0.75), (band(splat[i][: int(0.4 * SR)], 250), 0.6, 0.012)), 0.2))
for i in range(4): save("hit-blunt", fade(mix((punch[i], 1), (speed(card[i], 0.8)[: int(0.3 * SR)], 0.45), (speed(knock[i], 0.7), 0.25)), 0.15))
for i in range(5): save("hit-metal", fade(mix((speed(mace[i], 0.72)[: int(0.5 * SR)], 0.8), (punch[i], 0.7), (band(splat[i][: int(0.25 * SR)], 250), 0.2, 0.02)), 0.25), 4)
for i in range(4): save("hit-bullet", fade(mix((speed(punch[i], 1.35), 0.9), (speed(card[i], 1.3)[: int(0.15 * SR)], 0.5), (band(splat[i][: int(0.2 * SR)], 400), 0.35, 0.01)), 0.12))
for i in range(5): save("shield-wood", fade(mix((speed(knock[i], 0.62), 1), (speed(haft[i], 0.7), 0.7), (punch[(i + 1) % 5][: int(0.2 * SR)], 0.4)), 0.12))
for i in range(5): save("shield-metal", fade(mix((speed(mace[i], 0.55), 0.9), (speed(knock[i], 0.6), 0.6)), 0.3), 4)
for i in range(4): save("shield-hide", fade(mix((speed(card[i], 0.75)[: int(0.35 * SR)], 0.8), (punch[i + 1], 0.8)), 0.12))

# ── Bows, arrows and things thrown ──
def bits(name, file, starts, long, low=80):
    x = load(file)
    for s in starts: save(name, fade(level(band(x[int((s - 0.01) * SR) : int((s + long) * SR)], low)), long * 0.4))
bits("bow", f"{W2}English Longbow Shoot.wav", [0.106, 0.451, 0.78, 3.209], 0.3)
bits("bow", f"{W2}Scythian Recurve Shoot.wav", [0.216, 1.912, 2.441, 3.404], 0.26)
bits("nock", f"{W2}English Longbow Nock Arrow.wav", [0.046, 0.74, 1.423], 0.25)
bits("arrow-pass", f"{W2}Scythian Recurve Arrow Passby.wav", [0.755, 1.269, 1.862, 2.351], 0.34, 300)
bits("bullet-pass", f"{W2}Crossbow Bolt Pass.wav", [0.56, 1.423, 2.341], 0.12, 500)
for i in range(4): save("arrow-stick", fade(mix((speed(knock[i], 1.1), 0.8), (speed(haft[i], 1.15)[: int(0.2 * SR)], 0.6)), 0.1))
bits("draw-blade", f"{W2}Sabre Draw Fast.wav", [2.62, 5.03, 9.5], 0.42, 300)
bits("draw-knife", f"{W2}Dagger Draw Fast.wav", [0.5, 1.87, 3.49], 0.2, 300)

# ── Guns, recorded near the shooter ──
G = "guns/Prepared SFX Library/"
def shots(name, file, starts, long, rate=1.0, high=None, loud=1.6, extra=0.0):
    x = load(f"{G}{file}.wav")
    for s in starts:
        y = speed(level(onset(x[int((s - 0.06) * SR) : int((s + long * rate) * SR)], 20)), rate)
        if high: y = band(y, None, high)
        if extra: y = mix((y, 1), (band(speed(y, 0.6), None, 220)[: len(y)], extra))
        # (Squash it, and let the echo come up a little: a gun is all peak.)
        save(name, fade(y, long * 0.6), 3, loud)
shots("gun-smg", "Carl Gustav M45/G_31P", [0.31, 3.5, 6.72], 1.3)
shots("gun-ppsh", "PPSh/P_30P", [0.97, 4.39, 8.24], 1.2)
shots("gun-thompson", "1911/A_42P", [0.94, 5.0], 1.2, 0.94)
shots("gun-45", "1911/A_42P", [0.94, 5.0], 1.6)
shots("gun-9mm", "Walther PPQ/X_39P", [1.41, 6.44, 10.66], 1.6)
shots("gun-revolver", "Smith & Wesson 642/V_27P", [0.8, 6.22], 1.8, 0.82)
shots("gun-ak", "AK-47/C_28P", [0.61, 3.25, 6.02], 1.6)
shots("gun-ar", "AR-15/D_32P", [0.7, 5.65], 1.6)
shots("gun-sks", "SKS/U_14P", [3.58, 6.75, 10.21], 2.0)
shots("gun-rifle", "1917/B_24P", [1.31, 6.73], 2.3)
shots("gun-mosin", "Mosin Nagant/M_21P", [1.03, 5.02, 9.15], 2.3)
shots("gun-arisaka", "Arisaka/E_25P", [0.52, 4.03], 2.1)
shots("gun-lever", "Model 1894/L_23P", [0.57, 4.12], 2.1)
shots("gun-shotgun", "Model 12/K_22P", [0.84, 7.44], 2.3)
# No black powder in the library: a shotgun, slower and duller, with more boom under it.
shots("gun-musket", "Model 12/K_22P", [0.84, 7.44], 2.4, 0.74, 3800, 1.8, 0.7)
shots("gun-musket", "Nova/O_21P", [0.43], 2.4, 0.76, 3800, 1.8, 0.7)
shots("gun-riflemusket", "Model 12/K_22P", [0.84, 7.44], 2.4, 0.86, 5200, 1.8, 0.45)
shots("gun-blackpistol", "Smith & Wesson 642/V_27P", [0.8, 6.22], 1.6, 0.66, 4200, 1.8, 0.5)
shots("gun-silenced", "Ruger Mark III/R_30P", [0.45, 3.87], 0.35, 0.9, 1500, 0.4)

# ── Working and loading them ──
def one(name, file, start, long, rate=1.0, low=120):
    x = load(file)
    save(name, fade(speed(level(band(x[int(start * SR) : int((start + long) * SR)], low)), rate), long * 0.35))
one("mag-out", "assaultriflereload1_0.wav", 0.13, 0.35)
one("mag-out", "gunreload1.wav", 0.06, 0.25)
one("mag-in", "assaultriflereload1_0.wav", 1.02, 0.22)
one("mag-in", "gunreload1.wav", 0.67, 0.28)
one("slide", "assaultriflereload1_0.wav", 1.26, 0.28)
one("slide", "reload.wav", 1.01, 0.3)
one("pump", "shotguncock_0.wav", 0.03, 0.4)
one("pump", "shotgunsounds/ShotgunSounds/Rack.mp3", 0.58, 0.5)
one("bolt-open", "gunreload1.wav", 0.67, 0.12, 0.85)
one("bolt-open", f"{WOODMETAL}metal_open_01.ogg", 0.0, 0.3)
one("bolt-close", "gunreload1.wav", 0.79, 0.2, 0.85)
one("bolt-close", "shotguncock_0.wav", 0.1, 0.18, 0.9)
one("cock", f"{MISC}switch_01.ogg", 0, 0.22, 0.8)
one("cock", f"{MISC}switch_02.ogg", 0, 0.22, 0.8)
one("cock", f"{W2}Crossbow Lever Trigger.wav", 0.7, 0.15)
for h in hits("shotgunsounds/ShotgunSounds/Subsequent Shells.mp3", 3, 0.3): save("shell-in", h)
for s in (0.52, 2.7, 4.1): one("ramrod", f"{W2}Dagger Sheath Fast.wav", s, 0.22, 0.75, 300)
one("butt-down", f"{WOODMETAL}wood_hit_03.ogg", 0, 0.35, 0.8, 60)

# ── What a bullet strikes ──
for i in ("01", "03", "04"): save("strike-wood", fade(mix((level(onset(load(f"{FALLS}wood_breaking_{i}.ogg"))), 0.9), (speed(knock[int(i) - 1], 1.2), 0.6)), 0.1))
for i in ("04", "05", "06"): save("strike-stone", fade(mix((level(onset(load(f"{FALLS}rock_falling_{i}.ogg"))), 0.8), (level(onset(load(f"{FALLS}rock_hit_01.ogg"))), 0.7)), 0.1))
for i in (0, 1, 2): save("strike-dirt", fade(mix((speed(punch[i + 2], 1.2)[: int(0.2 * SR)], 0.8), (band(level(onset(load(f"{FALLS}rock_falling_0{i + 7}.ogg"))), 300, 3500), 0.5, 0.02)), 0.12))

# ── Feet, and men going down ──
F = "Fantozzi-footsteps/Fantozzi-footsteps/flac/Fantozzi-"
leaves = [level(load(f"kdd_DifferentSteps_0/leaves0{i}.ogg")) for i in (1, 2)]
for i, s in enumerate(("L1", "L2", "L3", "R1", "R2", "R3")):
    sand, stone = level(onset(load(f"{F}Sand{s}.flac"))), level(onset(load(f"{F}Stone{s}.flac")))
    save("step-dirt", fade(sand, 0.1), 2)
    save("step-stone", fade(stone, 0.1), 2)
    save("step-grass", fade(mix((band(sand, None, 2600), 0.8), (band(leaves[i % 2], 500), 0.35)), 0.12), 2)
    save("step-leaves", fade(mix((band(sand, None, 3000), 0.5), (leaves[i % 2], 0.9), (speed(leaves[1 - i % 2], 0.9), 0.4, 0.03)), 0.12), 2)
for i in (2, 4, 5, 8, 10, 13): save("step-snow", fade(level(load(f"corsica_s*/Corsica*/Corsica_S-Walking_on_snow_covered_gravel_{i:02d}.flac")), 0.15), 2)
for i in (1, 2, 3): save("step-mud", fade(level(onset(load(f"{MISC}footstep_wet_0{i}.ogg"))), 0.1), 2)
for i, f in enumerate(("hit_02", "hit_07", "hit_06")): save("body-fall", fade(mix((level(onset(load(f"{FALLS}{f}.ogg"))), 0.8), (speed(punch[i + 1], 0.8), 0.8), (band(leaves[i % 2], 300), 0.12, 0.03)), 0.2))
for f in ("metal_falling_01", "metal_falling_02"): save("drop-metal", fade(level(onset(load(f"{WOODMETAL}{f}.ogg"))), 0.2))
save("drop-metal", fade(level(onset(load(f"{FALLS}metal_falling_02.ogg"))), 0.2))
for i in ("01", "02", "05"): save("drop-wood", fade(level(onset(load(f"{WOODMETAL}wood_falling_{i}.ogg"))), 0.15))

# ── Voices: four men. Efforts, hurt, dying, shouting ──
Y = "yelling_sounds/yelling sounds/"
for man, kinds in {
    "a": {"effort": "1yell1 1yell15 1yell9 1yell7", "hurt": "1yell10 1yell8 1yell14 1yell16", "die": "1yell3 1yell5 1yell11", "shout": "1yell4 1yell12"},
    "b": {"effort": "2yell1 2yell9", "hurt": "2yell7 2yell2 2yell10", "die": "2yell8 2yell5 2yell4", "shout": "2yell3 2yell11"},
    "c": {"effort": "3grunt1 3grunt3 3grunt4 3grunt5", "hurt": "3yell8 3yell12 3yell7 3yell5", "die": "3yell1 3yell10 3yell11", "shout": "3yell14 3yell2"},
    "d": {"effort": "yell13 yell12 yell7", "hurt": "yell3 yell8", "die": "yell2 yell5 yell4", "shout": "yell1 yell11"},
}.items():
    for kind, files in kinds.items():
        for f in files.split():
            x = onset(band(load(f"{Y}{f}.wav"), 90), 24)
            e = envelope(x)
            last = int(np.nonzero(e > e.max() - 34)[0][-1] + 8) * H
            save(f"{kind}-{man}", fade(x[:last], 0.08))

# ── Before and after the fight: armour and leather that shift as a man moves, and his breath ──
steps = "footsteps/footsteps/step_"
for i, f in enumerate(("metal", "metal (2)", "metal (3)", "metal (4)")):
    save("gear-metal", fade(mix((band(level(onset(load(f"{steps}{f}.ogg"))), 250), 0.9), (level(onset(load(f"{MORE}belt-buckle-0{i + 1}.wav"))), 0.35, 0.07)), 0.15), 2)
for i, f in enumerate(("lth1", "lth2", "lth33", "lth4")):
    save("gear-cloth", fade(mix((band(level(onset(load(f"{steps}{f}.ogg"))), 200), 0.7), (level(onset(load(f"{MORE}quiver-leather-squeeze-0{i * 2 + 1}.wav"))), 0.5, 0.05)), 0.15), 2)
for start, long in ((0.02, 0.5), (1.2, 0.5), (2.42, 0.58)):
    x = band(load("breathing.wav", start, long), 250, 5000)
    swell = np.interp(np.arange(len(x)), [0, 0.12 * SR, len(x) - 0.25 * SR, len(x)], [0, 1, 0.8, 0]) ** 2 # (the hiss of the recording goes with it)
    save("breath", x * swell, 2)

print(sum(made.values()), "sounds,", sum(os.path.getsize(p) for p in glob.glob(os.path.join(OUT, "*.ogg"))) // 1024, "KB")
