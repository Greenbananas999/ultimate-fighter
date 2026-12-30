/** Tiny helper to build elements without a framework. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: (Node | string | null | undefined)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  for (const c of children) if (c != null) node.append(c);
  return node;
}

/** Puts words on the screen, but only if they have changed: writing the same words again still makes the browser lay out the page again. */
export function say(on: HTMLElement, words: string) {
  if (on.textContent !== words) on.textContent = words;
}
