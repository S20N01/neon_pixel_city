/**
 * The face on the delivery box: ten by eight LEDs that show what kind of night
 * the courier is having. Pure module.
 */
import { Rng } from '../core/rng';
import { Picture, type Swatch } from '../render/picture';

export type Mood =
  | 'hello'
  | 'calm'
  /** Something here can be used. */
  | 'hint'
  | 'dash'
  | 'love'
  | 'wow'
  | 'sleepy'
  /** There is a parcel in the box, and somebody waits for it over there. */
  | 'way';

export const LEDS = { wide: 10, tall: 8 } as const;

type Rows = readonly [string, string, string, string, string, string, string, string];

const EYES_OPEN = ['..........', '.##....##.', '.##....##.', '.##....##.'] as const;
const EYES_SHUT = ['..........', '..........', '..........', '.##....##.'] as const;
const SMILE = ['..........', '..#....#..', '...####...', '..........'] as const;

/** Every mood is a short loop of pictures, rows from the top. */
export const FACES: Record<Exclude<Mood, 'way'>, readonly Rows[]> = {
  hello: [
    ['..........', 'y.y.yyy.y.', 'y.y..y..y.', 'yyy..y..y.', 'y.y..y..y.', 'y.y..y....', 'y.y.yyy.y.', '..........'],
  ],
  calm: [[...EYES_OPEN, ...SMILE], [...EYES_SHUT, ...SMILE]],
  hint: [
    ['..........', '....yy....', '....yy....', '....yy....', '....yy....', '..........', '....yy....', '..........'],
    ['....yy....', '....yy....', '....yy....', '....yy....', '..........', '....yy....', '....yy....', '..........'],
  ],
  dash: [
    ['..........', '.##....##.', '..##..##..', '.##....##.', '..........', '...####...', '...#..#...', '...####...'],
    ['..........', '.##....##.', '..##..##..', '.##....##.', '..........', '...####...', '...####...', '..........'],
  ],
  love: [
    ['..........', '.p.p..p.p.', '.ppp..ppp.', '..p....p..', '..........', '..#....#..', '..######..', '...####...'],
    ['.p.p..p.p.', '.ppp..ppp.', '.ppp..ppp.', '..p....p..', '..........', '..#....#..', '..######..', '...####...'],
  ],
  wow: [
    ['.yy....yy.', 'yyyy..yyyy', 'yyyy..yyyy', '.yy....yy.', '..........', '....##....', '...#..#...', '....##....'],
    ['..........', '.yy....yy.', '.yy....yy.', '..........', '..........', '....##....', '...#..#...', '....##....'],
  ],
  sleepy: [
    ['..........', '..........', '..........', 'zz....zz..', '..........', '...zz.....', '..........', '..........'],
    ['..........', '.......zz.', '..........', 'zz....zz..', '..........', '...zz.....', '...zz.....', '..........'],
    ['.......zzz', '........z.', '.......zzz', 'zz....zz..', '..........', '...zz.....', '...zz.....', '..........'],
  ],
};

const AHEAD: Rows = ['....yy....', '...yyyy...', '..yyyyyy..', '.yy.yy.yy.', '....yy....', '....yy....', '....yy....', '..........'];
const HALF_RIGHT: Rows = ['..........', '...yyyyyy.', '.....yyyy.', '....yyyyy.', '...yyy.yy.', '..yyy...y.', '.yyy......', '..y.......'];
const RIGHT: Rows = ['.....y....', '.....yy...', '......yy..', '.yyyyyyyy.', '.yyyyyyyy.', '......yy..', '.....yy...', '.....y....'];
const flipped = (rows: Rows): Rows => [...rows].reverse() as unknown as Rows;
const mirrored = (rows: Rows): Rows => rows.map(r => [...r].reverse().join('')) as unknown as Rows;
/** Arrows, clockwise from straight ahead. */
const WAYS: readonly Rows[] = [AHEAD, HALF_RIGHT, RIGHT, flipped(HALF_RIGHT), flipped(AHEAD), mirrored(flipped(HALF_RIGHT)), mirrored(RIGHT), mirrored(HALF_RIGHT)];
/** How far past the middle between two arrows it goes before the next one takes over: a quarter of the way or so. */
const STICKY = 0.12;

/** Seconds each picture of a loop stays. Calm faces blink at their own times instead. */
const PACE: Record<Mood, number> = { hello: 1, calm: 0, hint: 0.45, dash: 0.16, love: 0.4, wow: 0.3, sleepy: 0.9, way: 0.5 };

const LIT: Readonly<Record<string, Swatch>> = {
  '#': [0x2eeadf, 1.25],
  y: [0xffcc30, 1.2],
  p: [0xff4a9a, 1.4],
  z: [0x7486ff, 1.15],
};
/** An arrow breathes, so that you notice it. */
const FAINT: Readonly<Record<string, Swatch>> = { y: [0xffcc30, 0.6] };
const OFF = [0x191630, 0x141126] as const;

export class PackFace {
  /** What the LEDs show right now. */
  readonly picture = new Picture(LEDS.wide, LEDS.tall);
  private readonly rng = new Rng(77);
  private mood: Mood = 'calm';
  private shown = '';
  private clock = 0;
  private blink = 2;
  /** Which arrow. */
  private aim = 0;

  constructor() {
    this.update(0, 'calm', 0);
  }

  /**
   * @param glance −1..1: where the eyes wander, left or right as you look at the box
   * @param way where an arrow points: 0 is straight ahead, and it turns clockwise
   * @returns whether the picture has changed
   */
  update(dt: number, mood: Mood, glance: number, way = 0): boolean {
    if (mood !== this.mood) {
      this.mood = mood;
      this.clock = 0;
    }
    this.clock += dt;
    this.blink -= dt;
    // Now and then it blinks twice.
    if (this.blink < -0.12) this.blink = this.rng.chance(0.25) ? 0.12 : this.rng.range(1.8, 5);

    if (mood === 'way') return this.point(way);
    const loop = FACES[mood];
    const frame = mood === 'calm' ? (this.blink < 0 ? 1 : 0) : Math.floor(this.clock / PACE[mood]) % loop.length;
    const aside = mood === 'calm' ? Math.round(Math.max(-1, Math.min(1, glance))) : 0;
    return this.show(`${mood}${frame}${aside}`, loop[frame]!, LIT, aside);
  }

  private point(way: number): boolean {
    const n = WAYS.length;
    const turn = (way / (Math.PI * 2)) * n;
    const off = turn - this.aim;
    if (Math.abs(off - Math.round(off / n) * n) > 0.5 + STICKY) this.aim = ((Math.round(turn) % n) + n) % n;
    const faint = Math.floor(this.clock / PACE.way) % 2 === 1;
    return this.show(`way${this.aim}${faint}`, WAYS[this.aim]!, faint ? FAINT : LIT);
  }

  /** @param key what makes this picture different from any other one */
  private show(key: string, rows: Rows, colors: Readonly<Record<string, Swatch>>, aside = 0): boolean {
    if (key === this.shown) return false;
    this.shown = key;
    for (let y = 0; y < LEDS.tall; y++) for (let x = 0; x < LEDS.wide; x++) this.picture.px(x, y, OFF[(x + y) % 2]!);
    this.picture.sprite(aside, 0, rows, colors);
    return true;
  }
}
