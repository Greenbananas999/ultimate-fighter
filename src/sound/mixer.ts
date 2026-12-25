/** Plays the sounds. Everything goes: sound, distance, left or right, (echo,) volume, and a limiter so that it never crackles. */
import { DULL, fading, loudness, NEAR, VARY, VOICES, WIDE, type Air } from "./levels";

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
const DRIVE = 2.2;

// ── The mixing desk: one for the whole app ──
interface Desk { ctx: AudioContext; out: GainNode }
let desk: Desk | null = null;
const recordings = new Map<string, Promise<AudioBuffer | null>>();
const ready = new Map<string, AudioBuffer>();

function open(): Desk | null {
  if (desk) return desk;
  try {
    const ctx = new AudioContext(), out = ctx.createGain(), soft = ctx.createGain(), limit = ctx.createDynamicsCompressor();
    soft.gain.value = 0.55;
    limit.threshold.value = -10;
    limit.ratio.value = 12;
    limit.attack.value = 0.002;
    limit.release.value = 0.18;
    out.gain.value = heard();
    // The limiter is a moment late for the crack of a gun. What slips past it is rounded off here.
    const round = ctx.createWaveShaper();
    round.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(((i - 512) / 512) * 1.6) / Math.tanh(1.6));
    limit.connect(soft).connect(round).connect(out).connect(ctx.destination);
    desk = { ctx, out };
    into = ctx.createGain();
    (into as GainNode).gain.value = DRIVE;
    into.connect(limit);
  } catch (e) {
    console.warn("This browser can't play sound:", e);
  }
  return desk;
}
let into: AudioNode;
/** How many fights are being heard (one, or two for a moment while the last one dies away). */
let playing = 0;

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
  private desk = open();
  private bus: GainNode | null = null;
  private echo: ConvolverNode | null = null;
  private voices = new Set<Voice>();
  private airs: { name: string; gain: GainNode; loud: number }[] = [];
  private last = new Map<string, number>();
  private count = 0;
  private film = 1;
  private still = false;

  constructor(private place: Air) {
    if (!this.desk) return;
    const { ctx } = this.desk;
    playing++;
    this.bus = ctx.createGain();
    this.bus.connect(into);
    const [secs, strong] = place.echo, wet = ctx.createGain();
    this.echo = ctx.createConvolver();
    this.echo.buffer = ring(ctx, secs);
    wet.gain.value = strong;
    this.echo.connect(wet).connect(this.bus);
    document.addEventListener("visibilitychange", this.wake);
    window.addEventListener("pointerdown", this.wake);
    window.addEventListener("keydown", this.wake);
    this.wake();
  }

  /** Browsers hold all sound back until the person has clicked something, and a page nobody looks at should be silent. */
  private wake = () => {
    if (!this.desk) return;
    const { ctx } = this.desk;
    if (this.still || document.hidden) void ctx.suspend();
    else if (ctx.state !== "running") void ctx.resume();
  };
  /** Stop the clock (the fight is paused), or let it run again: a shout that was cut off carries on. */
  pause(still: boolean) {
    if (still === this.still) return;
    this.still = still;
    this.wake();
  }

  /** The wind, the birds and the crowd. */
  startAir() {
    if (!this.desk || !this.bus || this.airs.length) return;
    const { ctx } = this.desk;
    for (const [name, loud] of this.place.air) {
      const b = ready.get(takes.get(`air-${name}`)?.[0] ?? "");
      if (!b) continue;
      const node = ctx.createBufferSource(), gain = ctx.createGain();
      node.buffer = b;
      node.loop = true;
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(loud, ctx.currentTime, 0.8);
      node.connect(gain).connect(this.bus);
      node.start(0, Math.random() * b.duration);
      this.airs.push({ name, gain, loud });
    }
  }
  /** One of them swells and dies down again. */
  swell(name: string, times: number, secs: number) {
    if (!this.desk) return;
    const now = this.desk.ctx.currentTime;
    for (const a of this.airs) if (a.name === name) {
      a.gain.gain.cancelScheduledValues(now);
      a.gain.gain.setTargetAtTime(a.loud * times, now, 0.15);
      a.gain.gain.setTargetAtTime(a.loud, now + 1, secs / 3);
    }
  }

  /** How fast the film runs for the ear (1 = normal). Slow motion bends what is already sounding, too. */
  setFilm(rate: number) {
    if (!this.desk || Math.abs(rate - this.film) < 0.005) return;
    this.film = rate;
    for (const v of this.voices) v.node.playbackRate.setTargetAtTime(v.rate * rate, this.desk.ctx.currentTime, 0.02);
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
    level.gain.value = gain;
    pan.pan.value = Math.max(-1, Math.min(1, from.side)) * WIDE;
    let end: AudioNode = node;
    if (from.far > NEAR * 2) {
      const dull = ctx.createBiquadFilter();
      dull.type = "lowpass";
      dull.frequency.value = 18000 * Math.exp(-from.far / DULL);
      end = node.connect(dull);
    }
    end.connect(level).connect(pan).connect(this.bus);
    if (this.echo) pan.connect(this.echo);
    this.voices.add(voice);
    node.onended = () => {
      this.voices.delete(voice);
      pan.disconnect();
    };
    node.start(ctx.currentTime + Math.max(0, late));
  }

  /** Cut everything short (the replay has been wound back). */
  hush() {
    for (const v of this.voices) v.node.stop();
  }

  dispose() {
    document.removeEventListener("visibilitychange", this.wake);
    window.removeEventListener("pointerdown", this.wake);
    window.removeEventListener("keydown", this.wake);
    if (!this.desk || !this.bus) return;
    // Let it die away instead of cutting it off.
    const { ctx } = this.desk, bus = this.bus;
    this.pause(false);
    bus.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
    setTimeout(() => {
      bus.disconnect();
      if (--playing === 0) void ctx.suspend();
    }, 900);
  }
}

/** The echo of a place: a hiss that dies away over `secs`, with a few plain reflections at the start. */
function ring(ctx: AudioContext, secs: number): AudioBuffer {
  const n = Math.ceil(secs * ctx.sampleRate), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let soft = 0, seed = 12345 + c * 999;
    for (let i = 0; i < n; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const t = i / n, dull = 0.55 - 0.45 * t; // (the longer it rings, the duller it gets)
      soft += (seed / 2147483648 - 1 - soft) * dull;
      d[i] = i < ctx.sampleRate * 0.012 ? 0 : soft * (1 - t) ** 3;
    }
    for (const [at, how] of [[0.035, 0.9], [0.061, 0.6], [0.097, 0.45]]) {
      const i = Math.floor((at + c * 0.004) * ctx.sampleRate);
      if (i < n) d[i] += how;
    }
  }
  return b;
}
