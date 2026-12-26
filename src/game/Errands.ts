/**
 * Deliveries as the player meets them: dispatch calls, a parcel waits beside
 * a door, the courier takes it along and hands it to whoever is waiting for
 * it. Which parcel is next is up to Dispatch, and how all of this looks is up
 * to the street.
 */
import type { Reaction } from '../courier/Motion';
import { LOOKS, UMBRELLA_COLORS } from '../render/sprites';
import type { CityLevel } from '../world/CityLevel';
import { findAddresses, PARCELS, type Spot } from '../world/parcels';
import { shopDef } from '../world/shops/catalogue';
import { Dispatch } from './Dispatch';
import type { Found } from './Found';
import type { Interactable } from './Level';

/** Where to go now. */
export interface Goal extends Spot {
  /** What it says over the door. */
  readonly name: string;
  /** With the parcel, or still without. */
  readonly carrying: boolean;
}

export interface ErrandHooks {
  say(text: string, seconds: number): void;
  title(name: string, line: string, color: number, badge: string): void;
  sfx(kind: 'call' | 'parcel' | 'thanks'): void;
  react(to: Reaction, at: Spot): void;
  /** For everything that shows the way. Null while there is nowhere to go. */
  goal(goal: Goal | null): void;
  /** A parcel arrived that never did before. */
  arrived(): void;
}

/** Seconds until dispatch calls: after the start, and after a delivery. */
const CALL = { first: 8.5, next: 6 } as const;
/** From how far away a parcel can be taken, and handed over. */
const REACH = { parcel: 2, customer: 2.4 } as const;

/** What it needs from the city. */
export type Workplace = Pick<CityLevel, 'layout' | 'interactables'> & {
  readonly street: Pick<CityLevel['street'], 'customer' | 'parcel'>;
  readonly delivery: Pick<CityLevel['delivery'], 'lay' | 'take' | 'give'>;
};

export class Errands {
  goal: Goal | null = null;
  private readonly work: Dispatch;
  private call: number = CALL.first;
  /** What the courier can do about it. Out of reach while there is nothing to do. */
  private readonly offer: Interactable = { x: Infinity, z: Infinity, y: 0.5, radius: 0, label: '', use: () => this.use() };

  constructor(private readonly city: Workplace, private readonly done: Found<string>, private readonly hooks: ErrandHooks) {
    this.work = new Dispatch(findAddresses(city.layout), done);
    city.interactables.push(this.offer);
  }

  update(dt: number): void {
    if (this.call <= 0) return;
    this.call -= dt;
    if (this.call > 0) return;
    const { errand } = this.work;
    this.city.delivery.lay(errand);
    this.city.street.parcel = errand.parcelAt;
    this.hooks.sfx('call');
    this.hooks.say(this.news, 6);
    this.send(this.place, 'TAKE THE PARCEL', REACH.parcel, 0.5);
  }

  /** What dispatch has to say. */
  get news(): string {
    const { parcel, shop } = this.work.errand;
    return this.work.carrying ? `DISPATCH · ${shopDef(shop.id).sign!.name} IS ASKING FOR ${parcel.what}.` : `DISPATCH · ${parcel.what} IS WAITING AT ${this.place}.`;
  }

  /** The name of the place the parcel comes from. */
  private get place(): string {
    return this.city.layout.landmarks.find(l => l.def.id === this.work.errand.parcel.from)!.def.name;
  }

  private use(): void {
    if (this.work.carrying) this.handOver();
    else this.take();
  }

  private take(): void {
    const { city, hooks, work } = this;
    const { errand } = work;
    const { parcel, shop, customer, parcelAt } = errand;
    work.take();
    // Another face and another umbrella each time.
    const i = PARCELS.indexOf(parcel);
    city.street.customer = { ...customer, row: 1 + ((i * 3) % (LOOKS.length - 1)), umbrella: 1 + (i % (UMBRELLA_COLORS.length - 1)), glad: null };
    city.street.parcel = null;
    city.delivery.take(errand);
    hooks.react('take', parcelAt);
    hooks.sfx('parcel');
    const { name } = shopDef(shop.id).sign!;
    hooks.say(`${parcel.what} · ${parcel.note} · TO ${name}`, 6.5);
    this.send(name, 'HAND IT OVER', REACH.customer, 1.3);
  }

  private handOver(): void {
    const { city, hooks, work } = this;
    const { parcel, shop, customer } = work.errand;
    const first = work.handOver();
    if (city.street.customer) city.street.customer.glad = 0;
    city.delivery.give();
    hooks.react('cheer', customer);
    hooks.sfx('thanks');
    if (first) hooks.arrived();
    const badge = !first ? 'DELIVERED · ONCE MORE' : this.done.complete ? 'EVERY PARCEL HAS ARRIVED · YOU GET NEW SHOES' : `DELIVERED · ${this.done.tally}`;
    hooks.title(shopDef(shop.id).sign!.name, parcel.thanks, parcel.ribbon, badge);
    this.call = CALL.next;
    this.offer.x = this.offer.z = Infinity;
    this.goal = null;
    hooks.goal(null);
  }

  /** Sends the courier to where the work goes on. */
  private send(name: string, label: string, radius: number, y: number): void {
    const { goal: { x, z }, carrying } = this.work;
    Object.assign(this.offer, { x, z, y, radius, label });
    this.goal = { x, z, name, carrying };
    this.hooks.goal(this.goal);
  }
}
