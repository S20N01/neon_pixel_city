/** How to play, in words: with keys and a mouse, or with two thumbs. */
export interface Controls {
  /** Under the buttons of the title screen. */
  readonly hint: string;
  /** The first thing the game tells you. */
  readonly intro: string;
  /** Options → controls. */
  readonly list: readonly (readonly [what: string, does: string])[];
}

const KEYS: Controls = {
  hint: 'WASD WALK · DRAG LOOK · E INTERACT',
  intro: 'WASD MOVE · DRAG LOOK · E INTERACT · ESC OPTIONS',
  list: [
    ['WASD / ARROWS', 'WALK'],
    ['SHIFT', 'RUN'],
    ['SPACE', 'JUMP'],
    ['DRAG / Q C', 'LOOK AROUND'],
    ['WHEEL', 'ZOOM'],
    ['E / ENTER', 'GO IN, INTERACT'],
    ['R / M', 'RAIN, SOUND'],
    ['P / V', 'PIXELS, ART STYLE'],
    ['ESC / O', 'OPTIONS'],
  ],
};

const THUMBS: Controls = {
  hint: 'LEFT THUMB WALKS · RIGHT THUMB LOOKS',
  intro: 'LEFT THUMB WALKS · RIGHT THUMB LOOKS · E INTERACTS',
  list: [
    ['LEFT THUMB', 'WALK'],
    ['PUSHED FAR', 'RUN'],
    ['RIGHT THUMB', 'LOOK AROUND'],
    ['TWO FINGERS', 'ZOOM'],
    ['↑', 'JUMP'],
    ['E', 'GO IN, INTERACT'],
  ],
};

export const isTouch = (): boolean => window.matchMedia('(pointer: coarse)').matches;
export const controls = (): Controls => (isTouch() ? THUMBS : KEYS);
