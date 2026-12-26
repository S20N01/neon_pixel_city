/**
 * The deliveries: what is in the parcels, where they wait, and who is waiting
 * for them. Pure module.
 *
 * To add one, add a line to PARCELS. It finds its address by itself: a shop of
 * the right kind, as far away as it should be, in a part of the city where
 * nobody else gets a parcel.
 */
import type { LandmarkId } from '../config';
import type { CityLayout, LandmarkPlacement } from './cityLayout';
import { shopWidth, type ShopPlace } from './shopLayout';
import type { ShopId } from './shops/catalogue';

export interface Parcel {
  /** Remembered between visits. */
  readonly id: string;
  /** The place it waits at, and the kind of shop it goes to. */
  readonly from: LandmarkId;
  readonly to: ShopId;
  readonly what: string;
  /** What there is to know about it on the way, and what the customer says. */
  readonly note: string;
  readonly thanks: string;
  /** Colour of the ribbon. */
  readonly ribbon: number;
}

/** In the order in which they come in. */
export const PARCELS: readonly Parcel[] = [
  { id: 'soup', from: 'noodle', to: 'clocks', ribbon: 0xf05d6c, what: 'SOUP FOR ONE', note: 'KEEP IT UPRIGHT. IT WILL KNOW.', thanks: 'STILL WARM. THE CLOCKS ARE IMPRESSED.' },
  { id: 'tuna', from: 'shop', to: 'catCafe', ribbon: 0x42e8e0, what: 'A BOX OF TUNA', note: 'FORTY TINS. SOMETHING IS FOLLOWING YOU.', thanks: 'THE CATS SIGNED FOR IT. ALL ELEVEN OF THEM.' },
  { id: 'letter', from: 'club', to: 'neonWorkshop', ribbon: 0xf04fa8, what: 'THE LETTER F', note: 'IT FELL OFF THE CLUB. TONIGHT IT SAYS A TERGLOW.', thanks: 'BENT, NOT BROKEN. IT WILL GLOW AGAIN.' },
  { id: 'sock', from: 'apartment', to: 'laundry', ribbon: 0x9b5de5, what: 'ONE SOCK', note: 'THE OTHER ONE HAS BEEN WAITING SINCE MAY.', thanks: 'A PAIR AGAIN. THE DRYER IS CRYING.' },
  { id: 'pixel', from: 'arcade', to: 'televisions', ribbon: 0x65d68a, what: 'ONE DEAD PIXEL', note: 'A MOMENT OF SILENCE, PLEASE.', thanks: 'WE CAN SAVE IT. IT MAY COME BACK GREEN.' },
  { id: 'wifi', from: 'hacker', to: 'aquarium', ribbon: 0x3979d8, what: 'WIFI FOR FISH', note: 'THE PASSWORD IS BLUB, WITH A CAPITAL B.', thanks: 'THE FISH ARE ONLINE. THEY LEFT YOU A REVIEW.' },
  { id: 'tea', from: 'noodle', to: 'karaoke', ribbon: 0xf8df5b, what: 'HOT LEMON TEA', note: 'FOR A VOICE THAT LEFT AROUND MIDNIGHT.', thanks: 'THE HIGH NOTE IS BACK. SORRY, NEIGHBOURS.' },
  { id: 'flour', from: 'shop', to: 'bakery', ribbon: 0xf4f0ff, what: 'A SACK OF FLOUR', note: 'YOUR BOX SNEEZED. TWICE.', thanks: 'BREAD AT FOUR. FOLLOW YOUR NOSE.' },
  { id: 'record', from: 'club', to: 'records', ribbon: 0x9b5de5, what: 'A MELTED RECORD', note: 'SOMEBODY LEFT IT ON THE AMPLIFIER.', thanks: 'IT ONLY PLAYS THE CHORUS NOW. PERFECT.' },
  { id: 'book', from: 'apartment', to: 'bookshop', ribbon: 0x65d68a, what: 'A BOOK, 40 YEARS LATE', note: 'NOBODY TALKS ABOUT THE FINE.', thanks: 'WE HAD JUST STOPPED WAITING. TYPICAL.' },
  { id: 'plush', from: 'arcade', to: 'capsuleToys', ribbon: 0xf04fa8, what: 'A PLUSH KOI', note: 'IT TOOK THE CLAW MACHINE 312 COINS TO LET GO.', thanks: 'THE LAST ONE OF THE SERIES. WE NEED A MOMENT.' },
  { id: 'horn', from: 'hacker', to: 'garage', ribbon: 0x42e8e0, what: 'A HORN THAT MEOWS', note: 'DO NOT PRESS IT. YOU WILL PRESS IT.', thanks: 'NOW THE BIKE PURRS AND MEOWS.' },
];

export interface Spot {
  readonly x: number;
  readonly z: number;
}

/** A parcel with an address. */
export interface Errand {
  readonly parcel: Parcel;
  /** Beside the door of the place it comes from. Turned so that local +z points out into the street. */
  readonly parcelAt: Spot & { readonly rotY: number };
  readonly shop: ShopPlace;
  /** Somebody who stands in front of the shop and looks at the street. Yaw 0 faces -z. */
  readonly customer: Spot & { readonly yaw: number };
}

/** Metres to walk with the first parcel, and how much further every next one goes. */
const WAY = { first: 60, more: 8 } as const;
/** Customers keep this far apart, if they can. */
const APART = 48;
/** Nobody waits for a parcel right at the fence. */
const EDGE = 100;
/** Where parcels stand: along the wall from the middle of the door, on either side, and out from it. */
const BESIDE = [3.4, -3.4, 4.2, -4.2, 5, -5, 5.8, -5.8] as const;
const PARCEL_OUT = 0.5;
/** Where customers stand: out from the shop, and how far the courier in front of them is from there. */
const CUSTOMER_OUT = [0.6, 0.75, 0.9] as const;
const COURIER_OUT = 1;

/** Metres on foot: streets run along x and z. */
const walk = (a: Spot, b: Spot): number => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);

export function findAddresses(layout: CityLayout): Errand[] {
  const { colliders, extent } = layout;
  const free = ({ x, z }: Spot, r: number): boolean => colliders.every(c => x < c.minX - r || x > c.maxX + r || z < c.minZ - r || z > c.maxZ + r);

  const beside = ({ door, front }: LandmarkPlacement): Spot => {
    // The door point is 1.2 m out from the wall.
    const spots = BESIDE.map(side => ({ x: door.x + front.x * (PARCEL_OUT - 1.2) - front.z * side, z: door.z + front.z * (PARCEL_OUT - 1.2) + front.x * side }));
    return spots.find(s => free(s, 0.34)) ?? spots[0]!;
  };
  /** Somewhere in front of this shop where one person fits, and another one in front of them. */
  const stand = (shop: ShopPlace): Spot | undefined => {
    const [sin, cos] = [Math.sin(shop.rotY), Math.cos(shop.rotY)];
    const room = shopWidth(shop.id) / 2 - 0.4;
    for (let side = 0; side <= room; side += 0.25) {
      for (const u of side ? [side, -side] : [0]) {
        for (const out of CUSTOMER_OUT) {
          const at = (d: number): Spot => ({ x: shop.x + u * cos + d * sin, z: shop.z - u * sin + d * cos });
          if (free(at(out), 0.34) && free(at(out + COURIER_OUT), 0.45)) return at(out);
        }
      }
    }
    return undefined;
  };

  const errands: Errand[] = [];
  PARCELS.forEach((parcel, i) => {
    const place = layout.landmarks.find(l => l.def.id === parcel.from)!;
    const from = beside(place);
    /** How far a shop is from being the right address. */
    const wrong = (s: ShopPlace): number => {
      const crowded = errands.reduce((sum, e) => sum + Math.max(0, APART - Math.hypot(e.shop.x - s.x, e.shop.z - s.z)), 0);
      const outside = Math.max(0, Math.max(Math.abs(s.x), Math.abs(s.z)) - Math.min(EDGE, extent / 2));
      return Math.abs(walk(from, s) - WAY.first - WAY.more * i) + crowded * 3 + outside * 15;
    };
    const shops = layout.shops.filter(s => s.id === parcel.to && !layout.towers[s.tower]!.backdrop).sort((a, b) => wrong(a) - wrong(b));
    const shop = shops.find(stand);
    if (!shop) throw new Error(`No address for the parcel "${parcel.id}"`);
    errands.push({
      parcel,
      parcelAt: { ...from, rotY: Math.atan2(place.front.x, place.front.z) },
      shop,
      customer: { ...stand(shop)!, yaw: shop.rotY + Math.PI },
    });
  });
  return errands;
}
