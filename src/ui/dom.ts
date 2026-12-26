/** Small helpers for building the display out of HTML. */

export type Attrs = Record<string, string>;

/** An element with its attributes and what is inside it. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
}

/** 0xRRGGBB the way CSS writes it. */
export const css = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;
