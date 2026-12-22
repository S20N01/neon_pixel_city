/**
 * Every shop in town: how wide it is, who paints it, what its sign says and
 * which light falls out of its door. Pure module.
 *
 * To open a new one, write a painter (see kit.ts) and add a line here: the
 * street planner, the signs and the lights all work from this list.
 */
import { Rng } from '../../core/rng';
import type { ClutterKind } from '../clutterLayout';
import * as closed from './closed';
import * as food from './food';
import { Shop, SHOP, SHOP_LIVE } from './kit';
import * as services from './services';
import * as wares from './wares';

/** What is written over the door. */
export interface ShopSign {
  /** Katakana, or one kanji (see kana.ts). */
  kana: string;
  name: string;
  board: number;
  ink: number;
  /** Lettered in glowing tubes on a dark board; otherwise it is a box with a lamp inside. */
  neon?: boolean;
}

export interface ShopDef {
  /** In texels: SHOP.small, medium or large. */
  w: number;
  paint(s: Shop): void;
  /** Colours of the woodwork; which one a shop gets is up to the street planner. */
  paints?: readonly number[];
  sign?: ShopSign;
  /** Colour of a striped awning over the window. */
  awning?: number;
  /** Light on the pavement in front, and how much of it (0..1). */
  light?: readonly [color: number, strength: number];
  /** What its LIVE texels do (SHOP_LIVE). */
  live?: number;
  /** No glass between the shop and the street. */
  open?: boolean;
  /** What it puts out on the pavement. */
  outside?: readonly ClutterKind[];
}

const { small, medium, large } = SHOP;

export const SHOPS = {
  catCafe: {
    w: large, paint: food.catCafe, paints: [0xa87048, 0x5a8a7a, 0x9a5a6a],
    sign: { kana: 'ネコカフェ', name: 'CAT CAFE', board: 0xfff0d4, ink: 0x8a4426 }, awning: 0xc8584a, light: [0xffc080, 0.9],
    outside: ['menu', 'plant', 'flowers'],
  },
  sushi: {
    w: medium, paint: food.sushi, paints: [0xd0a070, 0x9a7050],
    sign: { kana: 'スシ', name: 'SUSHI BAR', board: 0x2a58b0, ink: 0xffffff }, light: [0xffd0a0, 0.8],
    outside: ['lantern', 'boxes', 'beerFlag'],
  },
  curry: {
    w: medium, paint: food.curry, paints: [0xf0a030, 0xd05030],
    sign: { kana: 'カレー', name: 'CURRY', board: 0xf8c02a, ink: 0xa8281e }, awning: 0xd0402f, light: [0xffb840, 1],
    outside: ['curryFlag', 'menu', 'plant'],
  },
  bakery: {
    w: medium, paint: food.bakery, paints: [0xf8ecd4, 0x8ac8c0, 0xf0b8a8],
    sign: { kana: 'パン', name: 'NIGHT BREAD', board: 0x2a8a80, ink: 0xfff4e0 }, awning: 0x2f9088, light: [0xffd090, 1],
    outside: ['menu', 'flowers', 'plant'],
  },
  sake: {
    w: medium, paint: food.sake, paints: [0x6a4430, 0x44506a],
    sign: { kana: '酒', name: 'SAKE HOUSE', board: 0x6a3a20, ink: 0xffdc98 }, light: [0xffb870, 0.7],
    outside: ['lantern', 'crates', 'beerFlag'],
  },
  grill: {
    w: medium, paint: food.grill, paints: [0x6a3830, 0x4a3a44],
    sign: { kana: '肉', name: 'GRILL 29', board: 0xc82a22, ink: 0xfff0d0 }, light: [0xff7040, 1],
    outside: ['lantern', 'crates', 'beerFlag'],
  },
  records: {
    w: medium, paint: wares.records, paints: [0x7a4488, 0x2f7a88, 0xb0503a],
    sign: { kana: 'レコード', name: 'SIDE B', board: 0x1e1430, ink: 0xf8df5b, neon: true }, light: [0xf080c0, 0.7],
    outside: ['menu', 'crates', 'saleFlag'],
  },
  televisions: {
    w: medium, paint: wares.televisions, paints: [0x4a8090, 0x8a7050],
    sign: { kana: 'テレビ', name: 'TV DOCTOR', board: 0x1f6a90, ink: 0xfff4d0 }, awning: 0x2a7a9a, light: [0x80c8ff, 0.8], live: SHOP_LIVE.screens,
    outside: ['saleFlag', 'boxes'],
  },
  bookshop: {
    w: medium, paint: wares.bookshop, paints: [0x3f7a62, 0x7a4038, 0x44588a],
    sign: { kana: '本', name: 'USED BOOKS', board: 0x1f4a3a, ink: 0xf4dc90 }, awning: 0x2f6a50, light: [0xffcc88, 0.7],
    outside: ['menu', 'plant', 'saleFlag'],
  },
  flowers: {
    w: medium, paint: wares.flowers,
    sign: { kana: '花', name: 'FLOWERS', board: 0xffe8f2, ink: 0xd03a84 }, awning: 0xf08ab8, light: [0xffc0e0, 0.9], open: true,
    outside: ['flowers', 'plant'],
  },
  pharmacy: {
    w: medium, paint: wares.pharmacy, paints: [0xf0fcf4, 0xa8dcc0],
    sign: { kana: 'クスリ', name: 'PHARMACY', board: 0xf4fff8, ink: 0x148a44 }, light: [0xd0ffe4, 1],
    outside: ['saleFlag', 'umbrellas', 'menu'],
  },
  capsuleToys: {
    w: medium, paint: wares.capsuleToys,
    sign: { kana: 'ガチャ', name: 'LUCKY BALL', board: 0x5a3aa8, ink: 0xf8e45b }, light: [0xd0b0ff, 1], open: true,
    outside: ['menu', 'saleFlag'],
  },
  aquarium: {
    w: medium, paint: wares.aquarium, paints: [0x2f64a0, 0x3a4a78],
    sign: { kana: 'アクア', name: 'AQUARIUM', board: 0x0e2a56, ink: 0x42e8e0, neon: true }, light: [0x50b0ff, 1], live: SHOP_LIVE.tanks,
    outside: ['plant', 'menu'],
  },
  neonWorkshop: {
    w: medium, paint: services.neonWorkshop, paints: [0x443570, 0x5a2a56],
    sign: { kana: 'ネオン', name: 'WE BEND IT', board: 0x181028, ink: 0xf04fa8, neon: true }, light: [0xe070f0, 0.8],
    outside: ['plant', 'crates'],
  },
  mechanic: {
    w: medium, paint: services.mechanic, paints: [0x446878, 0x787050],
    sign: { kana: 'メカ', name: 'SPARE ARMS', board: 0xf09028, ink: 0x20303c }, light: [0x80f0e8, 0.8],
    outside: ['crates', 'boxes'],
  },
  capsules: {
    w: medium, paint: services.capsules, paints: [0x3f3270, 0x2c3a6a],
    sign: { kana: 'ホテル', name: 'CAPSULES', board: 0x1e1238, ink: 0xf07ad8, neon: true }, light: [0xc8a0ff, 0.9],
    outside: ['menu', 'plant', 'umbrellas'],
  },
  laundry: {
    w: large, paint: services.laundry, paints: [0x5a9ac8, 0xf0b84a, 0x6ab89a],
    sign: { kana: 'ランドリー', name: 'WASH ALL NIGHT', board: 0x2478c8, ink: 0xffffff }, light: [0xd8f4ff, 1], live: SHOP_LIVE.drums,
    outside: ['plant', 'umbrellas', 'menu'],
  },
  garage: {
    w: large, paint: services.garage,
    sign: { kana: 'バイク', name: 'RED MOTOR', board: 0x2a2632, ink: 0xff5a44, neon: true }, light: [0xffc070, 0.9], open: true,
    outside: ['crates', 'boxes'],
  },
  bar: {
    w: small, paint: food.bar,
    sign: { kana: 'バー', name: 'LAST CALL', board: 0x1a1028, ink: 0xf04fa8, neon: true }, light: [0xff8a50, 0.4],
    outside: ['lantern', 'beerFlag', 'crates'],
  },
  iceCream: {
    w: small, paint: food.iceCream,
    sign: { kana: 'アイス', name: 'ICE', board: 0xf47ab4, ink: 0xffffff }, awning: 0x7ad8c8, light: [0xffc0e0, 1], open: true,
    outside: ['menu', 'flowers'],
  },
  clocks: {
    w: small, paint: wares.clocks, paints: [0x5a4870, 0x7a5038],
    sign: { kana: 'トケイ', name: 'CLOCKS', board: 0x3a2850, ink: 0xf8d070 }, light: [0xffc880, 0.7],
    outside: ['plant', 'menu'],
  },
  clinic: {
    w: small, paint: services.clinic, paints: [0xe8f4f8],
    sign: { kana: 'サイバー', name: 'EYES', board: 0xe4fffc, ink: 0x10888a }, light: [0xb0fff8, 0.9],
    outside: ['plant', 'umbrellas'],
  },
  karaoke: {
    w: small, paint: services.karaoke,
    sign: { kana: 'カラオケ', name: 'SING', board: 0xd8207e, ink: 0xffffff }, light: [0xff70d8, 0.9], open: true,
    outside: ['menu', 'saleFlag'],
  },
  shutterKoi: { w: large, paint: closed.shutterKoi, outside: ['bicycle', 'stools', 'bags'] },
  shutterCat: { w: medium, paint: closed.shutterCat, outside: ['bicycle', 'stools', 'bags'] },
  shutterTags: { w: medium, paint: closed.shutterTags, outside: ['bags', 'bicycle', 'stools'] },
  houseDoor: { w: small, paint: closed.houseDoor, light: [0xffd090, 0.5], outside: ['plant', 'flowers', 'umbrellas'] },
  machines: { w: small, paint: closed.machines, light: [0xc0d8ff, 0.8], open: true, outside: ['crates'] },
  backDoor: { w: small, paint: closed.backDoor, outside: ['crates', 'boxes'] },
} as const satisfies Record<string, ShopDef>;

export type ShopId = keyof typeof SHOPS;
export const SHOP_IDS = Object.keys(SHOPS) as ShopId[];
export const shopDef = (id: ShopId): ShopDef => SHOPS[id];

/** Paints a shop. The same one always looks the same. */
export function paintShop(id: ShopId): Shop {
  const def = shopDef(id);
  const shop = new Shop(def.w, new Rng([...id].reduce((h, c) => h * 31 + c.charCodeAt(0), 7)));
  def.paint(shop);
  return shop;
}
