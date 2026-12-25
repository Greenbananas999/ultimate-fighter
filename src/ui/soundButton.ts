import { getVolume, setVolume } from "../sound/mixer";
import { el } from "./dom";

/** The speaker button with its volume slider. What is chosen is remembered for the next fight. */
export function soundButton(): HTMLElement {
  const btn = el("button", { title: "Sound on or off" }), slider = el("input", { type: "range", min: "0", max: "100", title: "Volume", "aria-label": "Volume" }) as HTMLInputElement;
  const show = () => {
    const { on, loud } = getVolume(), silent = !on || loud === 0;
    btn.textContent = silent ? "🔇 SOUND" : "🔊 SOUND";
    btn.classList.toggle("on", !silent);
    btn.setAttribute("aria-pressed", String(!silent));
    slider.value = String(on ? Math.round(loud * 100) : 0);
  };
  btn.addEventListener("click", () => {
    const { on, loud } = getVolume();
    setVolume(on && loud > 0 ? { on: false } : { on: true, loud: loud || 0.7 });
    show();
    btn.blur(); // (so that the space bar pauses the fight again)
  });
  slider.addEventListener("input", () => {
    setVolume({ on: true, loud: Number(slider.value) / 100 });
    show();
  });
  slider.addEventListener("change", () => slider.blur());
  show();
  return el("div", { class: "sound" }, btn, slider);
}
