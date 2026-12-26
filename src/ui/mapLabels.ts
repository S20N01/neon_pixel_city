/**
 * Where the names on the big map go. Every name looks for the free spot
 * nearest to where it would like to be, so none of them covers a place, a
 * door, a cat or another name. Pure module.
 */
import { CITY, NEON, type LandmarkId } from '../config';
import { textWidth } from '../render/picture';
import { GATE_POST, type CityLayout, type Gate, type GateId } from '../world/cityLayout';
import { STRAYS } from '../world/strays';
import { onMap, type MapView } from './cityPlan';
import { PIN } from './marks';

/** In map pixels, from the top left corner of the map. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface StreetLabel {
  readonly name: string;
  readonly color: number;
  /** With an edge before the first letter and after the last. */
  readonly box: Box;
  /** Reads from the bottom up, because the street runs north. */
  readonly up: boolean;
}

export interface PlaceLabel {
  readonly id: LandmarkId;
  readonly name: string;
  /** The name as it is written: in one line, or in two where one is too long. */
  readonly lines: readonly string[];
  readonly color: number;
  readonly box: Box;
}

export interface CatLabel {
  readonly name: string;
  readonly box: Box;
  /** Where its face is, outline and all. */
  readonly face: Box;
}

/** Where the courier has to go, in metres. Somebody who waits for a parcel has a name, a parcel has none. */
export interface MapGoal {
  readonly x: number;
  readonly z: number;
  readonly name: string | null;
}

export interface GoalLabel {
  readonly name: string | null;
  /** The name on its plate. */
  readonly box: Box | null;
  /** The pin (see marks.ts). */
  readonly pin: Box;
}

export interface MapLabels {
  readonly streets: readonly StreetLabel[];
  readonly places: readonly PlaceLabel[];
  readonly cats: readonly CatLabel[];
  readonly goal: GoalLabel | null;
}

/** What the four gates say, short enough for a map. */
export const STREETS: Record<GateId, { readonly name: string; readonly color: number }> = {
  neon: { name: 'NEON ST', color: NEON.magenta },
  cat: { name: 'CAT ST', color: NEON.cyan },
  rain: { name: 'RAIN ST', color: NEON.blue },
  star: { name: 'STAR ST', color: NEON.yellow },
};

/** Around the letters of a place's name on its plate, and around those of the other names. */
export const PLATE = 2;
export const EDGE = 1;
const LETTERS = 5;
/** From one line to the next. */
export const LINE = 7;
/** Between a name and what it belongs to. */
const GAP = 1;
/** A cat's face with its outline. */
const FACE = { w: 9, h: 8 } as const;
/** Half a door mark at its biggest (see marks.ts). */
const DOOR = 4;
/** How far a name may move away from where it would like to be. */
const FAR = 24;
/** A name breaks into two lines if that saves it this much of the way. */
const BREAK = 6;
/** How far a pin hops, in map pixels. */
export const PIN_HOP = 2;

/** Every way to move, the shortest first. Up and down count double, because names are wide and low. */
const MOVES = Array.from({ length: (FAR * 2 + 1) ** 2 }, (_, i) => ({ x: (i % (FAR * 2 + 1)) - FAR, y: Math.floor(i / (FAR * 2 + 1)) - FAR }))
  .map(m => ({ ...m, cost: Math.abs(m.x) + Math.abs(m.y) * 2 }))
  .sort((a, b) => a.cost - b.cost);

const touch = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** The free box nearest to one of the wishes, and how far away that is. The first wish wins a draw. With a `view`, it stays on the map. */
function settle(wishes: readonly Box[], taken: readonly Box[], view?: MapView): { box: Box; cost: number } {
  for (const move of MOVES) {
    for (const wish of wishes) {
      const box = { ...wish, x: wish.x + move.x, y: wish.y + move.y };
      if (view && (box.x < 0 || box.y < 0 || box.x + box.w > view.width || box.y + box.h > view.height)) continue;
      if (!taken.some(t => touch(box, t))) return { box, cost: move.cost };
    }
  }
  return { box: wishes[0]!, cost: Infinity };
}

export function mapLabels(layout: CityLayout, view: MapView, goal: MapGoal | null = null): MapLabels {
  const around = (x: number, z: number, w: number, d: number): Box => {
    const [a, b] = [onMap(view, x - w / 2, z - d / 2), onMap(view, x + w / 2, z + d / 2)];
    const [left, top] = [Math.floor(a.x), Math.floor(a.y)];
    return { x: left, y: top, w: Math.ceil(b.x) - left, h: Math.ceil(b.y) - top };
  };
  const spot = (x: number, z: number): { x: number; y: number } => {
    const at = onMap(view, x, z);
    return { x: Math.round(at.x), y: Math.round(at.y) };
  };

  const faces = STRAYS.map((_, i): Box => {
    const at = spot(layout.strays[i]!.x, layout.strays[i]!.z);
    return { x: at.x - 4, y: at.y - 4, ...FACE };
  });
  const roofs = layout.landmarks.map(({ x, z, w, d }) => around(x, z, w, d));
  const doors = layout.landmarks.map(({ door }): Box => {
    const at = spot(door.x, door.z);
    return { x: at.x - DOOR, y: at.y - DOOR, w: DOOR * 2 + 1, h: DOOR * 2 + 1 };
  });
  const gates = layout.gates.map(({ x, z, rotY }) => (rotY ? around(x, z, 1.4, GATE_POST * 2) : around(x, z, GATE_POST * 2, 1.4)));
  const streets = layout.gates.map((g): StreetLabel => {
    const label = street(g, layout, view);
    return { ...label, box: settle([label.box], [...doors, ...gates]).box };
  });
  const taken: Box[] = [...streets.map(s => s.box), ...faces, ...roofs, ...doors, ...gates];

  const places = layout.landmarks.map(({ def, front, block }, i): PlaceLabel => {
    const roof = roofs[i]!;
    const { minX, maxX } = layout.blocks[block]!;
    const write = (lines: readonly string[]): { lines: readonly string[]; box: Box; cost: number } => {
      const [w, h] = [Math.max(...lines.map(l => textWidth(l))) + PLATE * 2, LINE * lines.length - LINE + LETTERS + PLATE * 2];
      const x = spot((minX + maxX) / 2, 0).x - Math.floor(w / 2);
      // Behind the building, and never in front of its entrance.
      const wishes: Box[] = [];
      if (front.z >= 0) wishes.push({ x, y: roof.y - GAP - h, w, h });
      if (front.z <= 0) wishes.push({ x, y: roof.y + roof.h + GAP, w, h });
      return { lines, ...settle(wishes, taken) };
    };
    const [one, two] = [write([def.name]), write(def.name.split(/ (?=\S+$)/))];
    const { lines, box } = one.cost - two.cost > BREAK ? two : one;
    taken.push(box);
    return { id: def.id, name: def.name, lines, color: NEON[def.color], box };
  });

  const cats = STRAYS.map(({ name }, i): CatLabel => {
    const face = faces[i]!;
    const [w, h] = [textWidth(name) + EDGE * 2, LETTERS + EDGE * 2];
    const x = face.x + Math.floor((face.w - w) / 2);
    const beside = face.y + Math.floor((face.h - h) / 2);
    const wishes = [
      { x, y: face.y + face.h, w, h },
      { x, y: face.y - h, w, h },
      { x: face.x + face.w, y: beside, w, h },
      { x: face.x - w, y: beside, w, h },
    ];
    const { box } = settle(wishes, taken);
    taken.push(box);
    return { name, box, face };
  });
  return { streets, places, cats, goal: goal && point(goal, spot(goal.x, goal.z), taken, view) };
}

/** The pin stands on its spot, whatever is there. The name next to it looks for a free place. */
function point({ name }: MapGoal, at: { x: number; y: number }, taken: readonly Box[], view: MapView): GoalLabel {
  const [pw, ph] = [PIN[0].length, PIN.length];
  const pin = { x: at.x - (pw - 1) / 2, y: at.y - ph + 1, w: pw, h: ph };
  if (!name) return { name, box: null, pin };
  const [w, h] = [textWidth(name) + PLATE * 2, LETTERS + PLATE * 2];
  const [x, y] = [pin.x + Math.floor((pw - w) / 2), pin.y];
  const wishes = [
    { x: pin.x + pw + GAP, y, w, h },
    { x: pin.x - w - GAP, y, w, h },
    { x, y: pin.y + ph + GAP, w, h },
    { x, y: pin.y - PIN_HOP - h - GAP, w, h },
  ];
  return { name, pin, box: settle(wishes, [...taken, { ...pin, y: pin.y - PIN_HOP, h: ph + PIN_HOP }], view).box };
}

/** On the road, as far behind the gate as the block goes: right before the next crossing. */
function street({ id, x, z, rotY }: Gate, { plaza, pitch }: CityLayout, view: MapView): StreetLabel {
  const { name, color } = STREETS[id];
  const long = textWidth(name) + EDGE * 2;
  const end = pitch * 1.5 - CITY.roadWidth / 2 - CITY.sidewalk - (textWidth(name) / 2) * (CITY.sidewalk / view.unit) - 0.5;
  const up = !rotY;
  const at = up ? onMap(view, x, plaza.z + Math.sign(z - plaza.z) * end) : onMap(view, plaza.x + Math.sign(x - plaza.x) * end, z);
  const [w, h] = up ? [LETTERS, long] : [long, LETTERS];
  return { name, color, up, box: { x: Math.round(at.x - w / 2), y: Math.round(at.y - h / 2), w, h } };
}
