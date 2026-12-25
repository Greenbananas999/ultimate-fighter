/** Plays the sounds. Everything goes: sound, distance, left or right, (echo,) volume, and a limiter so that it never crackles. */
import { DULL, EASE_IN, EASE_OUT, fading, LOUD_ENOUGH, loudness, MEEK, MEEK_ECHO, MEEK_FOR, MEEK_SHARE, NEAR, VARY, VARY_LOUD, VOICES, WIDE, type Echo } from "./levels";

const files = import.meta.glob("./assets/*.ogg", { eager: true, query: "?url&no-inline", import: "default" }) as Record<string, string>;
/** The recordings of each sound: "gun-ak" has gun-ak-1, gun-ak-2 and so on. */
const takes = new Map<string, string[]>();
for (const [path, url] of Object.entries(files)) {
  const name = path.replace(/^.*\/|-\d+\.ogg$/g, "");
  takes.set(name, [...(takes.get(name) ?? []), url]);
}
export const exists = (sound: string) => takes.has(sound);

// ── The volume, remembered on this computer ──
const KEY = "sound";
interface Volume { on: boolean; loud: number }
let volume: Volume = { on: true, loud: 0.7 };
try {
  const kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as Volume | null;
  if (kept && typeof kept.on === "boolean" && kept.loud >= 0 && kept.loud <= 1) volume = { on: kept.on, loud: kept.loud };
} catch { /* nothing kept, or not readable: start from the usual volume */ }
export const getVolume = (): Readonly<Volume> => volume;
export function setVolume(v: Partial<Volume>) {
  volume = { ...volume, ...v };
  try {
    localStorage.setItem(KEY, JSON.stringify(volume));
  } catch { /* it just won't be remembered */ }
  if (desk) desk.out.gain.setTargetAtTime(heard(), desk.ctx.currentTime, 0.03);
}
/** (The ear hears half the power as only a little quieter, so the slider is bent.) */
const heard = () => (volume.on ? volume.loud ** 1.6 : 0);
/** Everything is turned up this much before the limiter, which then holds the loudest moments down. */
const DRIVE = 1.6;

// ── The mixing desk: one for the whole app ──
interface Desk { ctx: AudioContext; into: GainNode; out: GainNode }
let desk: Desk | null = null;
const recordings = new Map<string, Promise<AudioBuffer | null>>();
const ready = new Map<string, AudioBuffer>();

function open(): Desk | null {
  if (desk) return desk;
  try {
    const ctx = new AudioContext(), out = ctx.createGain(), soft = ctx.createGain(), limit = ctx.createDynamicsCompressor();
    soft.gain.value = 0.72;
    limit.threshold.value = -10;
    limit.ratio.value = 12;
    limit.attack.value = 0.002;
    limit.release.value = 0.18;
    out.gain.value = heard();
    // The limiter is a moment late for the crack of a gun. What slips past it is rounded off here.
    const round = ctx.createWaveShaper();
    round.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(((i - 512) / 512) * 1.6) / Math.tanh(1.6));
    limit.connect(soft).connect(round).connect(out).connect(ctx.destination);
    const into = ctx.createGain();
    into.gain.value = DRIVE;
    into.connect(limit);
    // Wireless headphones and some speakers doze off when they hear nothing at all, and then miss the next sound.
    // A hiss far too soft to hear keeps them awake.
    const hiss = ctx.createBufferSource(), noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    noise.getChannelData(0).forEach((_, i, d) => (d[i] = (Math.random() - 0.5) * 0.0002));
    hiss.buffer = noise;
    hiss.loop = true;
    hiss.connect(ctx.destination);
    hiss.start();
    desk = { ctx, into, out };
  } catch (e) {
    console.warn("This browser can't play sound:", e);
  }
  return desk;
}

// ── Keeping it running ──
/** The fights being heard (one, or two for a moment while the last one dies away). */
const fights = new Set<Mixer>();
/** A page nobody looks at is silent, and so is a paused fight. */
const wanted = () => fights.size > 0 && !document.hidden && ![...fights].some((f) => f.still);
/** Browsers hold all sound back until the person has clicked something, so this is tried again at every click. */
function settle() {
  if (!desk) return;
  const { ctx } = desk;
  if (!wanted()) void ctx.suspend().catch(() => {});
  else if (ctx.state !== "running") void ctx.resume().catch(() => {});
}
document.addEventListener("visibilitychange", settle);
window.addEventListener("pointerdown", settle);
window.addEventListener("keydown", settle);

/**
 * The browser's sound can stop by itself, for example when the headphones or the speakers change, and it may not even say so.
 * What gives it away is its clock standing still. So look twice a second: first push it, and if that doesn't help, build a new desk.
 */
let clock = -1, stuck = 0, rebuilt = 0;
function watch() {
  if (!desk || !wanted() || !(navigator.userActivation?.hasBeenActive ?? true)) {
    stuck = 0;
    return;
  }
  const { ctx } = desk;
  if (ctx.currentTime !== clock) {
    clock = ctx.currentTime;
    stuck = 0;
    if (ctx.state === "running") rebuilt = 0;
    return;
  }
  stuck++;
  if (stuck === 2) void ctx.suspend().then(settle, () => {});
  else if (stuck >= 4 && rebuilt < 5) {
    console.warn("The sound had stopped. Starting it again.");
    rebuilt++;
    stuck = 0;
    desk = null;
    void ctx.close().catch(() => {});
    for (const f of fights) f.join();
    settle();
  } else settle();
}
let watching = 0;

/** Fetch every recording of these sounds. One that fails is left out: a fight without a sound is still a fight. */
export async function fetchSounds(names: Iterable<string>): Promise<void> {
  const d = open();
  if (!d) return;
  await Promise.all([...names].flatMap((n) => takes.get(n) ?? []).map((url) => {
    let p = recordings.get(url);
    if (!p) {
      p = fetch(url).then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        const b = await d.ctx.decodeAudioData(await r.arrayBuffer());
        ready.set(url, b);
        return b;
      }).catch((e: unknown) => {
        console.warn(`Sound left out: ${url}`, e);
        recordings.delete(url);
        return null;
      });
      recordings.set(url, p);
    }
    return p;
  }));
}

/** Where a sound comes from, as the camera sees it. */
export interface From { far: number; side: number }
interface Voice { node: AudioBufferSourceNode; rate: number }

/** The sound of one fight. */
export class Mixer {
  private desk: Desk | null = null;
  private bus: GainNode | null = null;
  private echo: ConvolverNode | null = null;
  /** The quiet sounds (feet, cloth, breath), which make room for the loud ones; and the drum, which is there from the first moment to after the last. */
  private meek: GainNode | null = null;
  private drum: GainNode | null = null;
  private voices = new Set<Voice>();
  private last = new Map<string, number>();
  private count = 0;
  private film = 1;
  private leaving = false;
  /** The fight is paused. */
  still = false;
  private room: AudioBuffer | null = null;

  constructor(private place: Echo) {
    this.join();
    fights.add(this);
    watching ||= window.setInterval(watch, 500);
    settle();
  }

  /** Plug this fight into the mixing desk. Its sound swells up. */
  join() {
    this.voices.clear();
    this.desk = open();
    if (!this.desk) return;
    const { ctx, into } = this.desk, [secs, strong] = this.place.echo, wet = ctx.createGain();
    this.bus = ctx.createGain();
    this.bus.connect(into);
    this.bus.gain.setValueAtTime(0, ctx.currentTime);
    this.bus.gain.linearRampToValueAtTime(1, ctx.currentTime + EASE_IN);
    this.leaving = false;
    this.meek = ctx.createGain();
    this.meek.connect(this.bus);
    this.drum = ctx.createGain();
    this.drum.connect(into);
    if (this.room?.sampleRate !== ctx.sampleRate) this.room = ring(ctx, secs);
    this.echo = ctx.createConvolver();
    this.echo.buffer = this.room;
    wet.gain.value = strong;
    this.echo.connect(wet).connect(this.bus);
  }

  /** Stop the clock (the fight is paused), or let it run again: a shout that was cut off carries on. */
  pause(still: boolean) {
    if (still === this.still) return;
    this.still = still;
    settle();
  }

  /** How fast the film runs for the ear (1 = normal). Slow motion bends what is already sounding, too. */
  setFilm(rate: number) {
    if (!this.desk || Math.abs(rate - this.film) < 0.005) return;
    this.film = rate;
    for (const v of this.voices) v.node.playbackRate.setTargetAtTime(v.rate * rate, this.desk.ctx.currentTime, 0.02);
  }
  /** Seconds between playing a sound and hearing it. Wireless headphones can take a quarter of a second. */
  get delay() {
    const ctx = this.desk?.ctx;
    return Math.min(0.3, (ctx?.baseLatency || 0) + (ctx?.outputLatency || 0));
  }
  get filmRate() {
    return this.film;
  }

  /** `late` = seconds from now; `loud` and `rate` are on top of the usual (1 = usual). */
  play(sound: string, from: From, loud = 1, rate = 1, late = 0) {
    const list = takes.get(sound);
    if (!this.desk || !this.bus || !list || this.desk.ctx.state === "closed") return;
    const { ctx } = this.desk, n = ++this.count, far = Math.max(1, from.far / NEAR);
    const gain = loudness(sound) * loud * far ** -fading(sound);
    if (gain < 0.004 || this.voices.size >= VOICES || (this.voices.size > VOICES * 0.6 && gain < 0.08)) return;
    // Never the same recording twice running.
    const before = this.last.get(sound), step = 1 + (Math.imul(n, 2654435761) >>> 16) % Math.max(1, list.length - 1), take = before === undefined ? n % list.length : (before + step) % list.length;
    this.last.set(sound, take);
    const b = ready.get(list[take]);
    if (!b) return;
    const node = ctx.createBufferSource(), level = ctx.createGain(), pan = ctx.createStereoPanner();
    const voice: Voice = { node, rate: rate * (1 + VARY * ((((n * 37) % 21) - 10) / 10)) };
    node.buffer = b;
    node.playbackRate.value = voice.rate * this.film;
    level.gain.value = gain * 10 ** ((VARY_LOUD * ((((n * 53) % 21) - 10) / 10)) / 20);
    pan.pan.value = Math.max(-1, Math.min(1, from.side)) * WIDE;
    let end: AudioNode = node;
    if (from.far > NEAR * 2) {
      const dull = ctx.createBiquadFilter();
      dull.type = "lowpass";
      dull.frequency.value = 18000 * Math.exp(-from.far / DULL);
      end = node.connect(dull);
    }
    const kind = sound.split("-")[0], at = ctx.currentTime + Math.max(0, late);
    end.connect(level).connect(pan).connect((kind === "drum" ? this.drum : MEEK.includes(kind) ? this.meek : null) ?? this.bus);
    if (gain > LOUD_ENOUGH && kind !== "drum" && this.meek) {
      this.meek.gain.cancelScheduledValues(at);
      this.meek.gain.setTargetAtTime(MEEK_SHARE, at, 0.015);
      this.meek.gain.setTargetAtTime(1, at + MEEK_FOR, 0.2);
    }
    if (this.echo) {
      const send = ctx.createGain();
      send.gain.value = MEEK.includes(kind) ? MEEK_ECHO : 1;
      pan.connect(send).connect(this.echo);
    }
    this.voices.add(voice);
    node.onended = () => {
      this.voices.delete(voice);
      pan.disconnect();
    };
    node.start(at);
  }

  /** Resolves once sound is really coming out (or after a moment, if the browser holds it back). */
  async awake() {
    const ctx = this.desk?.ctx, from = ctx?.currentTime;
    for (let i = 0; i < 30 && ctx?.currentTime === from; i++) await new Promise((done) => setTimeout(done, 50));
  }

  /** The replay has jumped: what still sounds dies away quickly while the new part swells up. */
  cut() {
    this.leave(0.05);
    this.join();
  }
  /** The last picture is near. */
  dieAway() {
    if (this.leaving || !this.desk) return;
    this.leaving = true;
    this.bus?.gain.setTargetAtTime(0, this.desk.ctx.currentTime, EASE_OUT / 3);
  }
  private leave(softly: number) {
    if (!this.desk) return;
    const now = this.desk.ctx.currentTime;
    for (const out of [this.bus, this.drum]) {
      out?.gain.cancelScheduledValues(now);
      out?.gain.setTargetAtTime(0, now, softly);
      setTimeout(() => out?.disconnect(), softly * 7000);
    }
  }

  dispose() {
    // Let it die away instead of cutting it off.
    this.pause(false);
    this.leave(0.25);
    setTimeout(() => {
      fights.delete(this);
      settle();
      if (fights.size > 0) return;
      clearInterval(watching);
      watching = 0;
    }, 1800);
  }
}

/**
 * The echo of a place. First some thirty faint, dull reflections close together (few and clear ones would rattle after
 * every footstep), then a hiss that dies away over `secs` and gets duller as it does.
 */
function ring(ctx: AudioContext, secs: number): AudioBuffer {
  const rate = ctx.sampleRate, n = Math.ceil(secs * rate), b = ctx.createBuffer(2, n, rate);
  let seed = 12345;
  const chance = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let k = 0; k < 30; k++) {
      const at = 0.007 + 0.085 * ((k + chance()) / 30), how = (chance() < 0.5 ? -0.5 : 0.5) * Math.exp(-at / 0.045) * (0.5 + chance());
      for (let j = 0, wide = Math.round(rate * 0.0008), i = Math.floor(at * rate); j < wide && i + j < n; j++) d[i + j] += how * Math.sin((Math.PI * j) / wide) ** 2;
    }
    let soft = 0, softer = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n, dull = 0.4 - 0.33 * Math.sqrt(t);
      soft += ((chance() * 2 - 1) - soft) * dull;
      softer += (soft - softer) * dull;
      d[i] += softer * 0.5 * Math.min(1, i / rate / 0.03) * Math.exp(-6.9 * t) * (1 - t);
    }
  }
  return b;
}
