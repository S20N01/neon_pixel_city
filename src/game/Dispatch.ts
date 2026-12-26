/** The courier's work: which parcel is next, and how far it has got. Pure logic. */
import type { Errand, Spot } from '../world/parcels';
import type { Found } from './Found';

export class Dispatch {
  /** The parcel is in the box. */
  carrying = false;
  private at: number;

  /** @param done the ids of the parcels that have arrived */
  constructor(private readonly errands: readonly Errand[], private readonly done: Found<string>) {
    this.at = this.next(errands.length - 1);
  }

  get errand(): Errand {
    return this.errands[this.at]!;
  }

  /** Where to go: to the parcel first, then to the customer. */
  get goal(): Spot {
    return this.carrying ? this.errand.customer : this.errand.parcelAt;
  }

  take(): void {
    this.carrying = true;
  }

  /** The customer has it, and the next parcel is waiting. Returns whether it is the first time that this one arrives. */
  handOver(): boolean {
    if (!this.carrying) return false;
    this.carrying = false;
    const first = this.done.add(this.errand.parcel.id);
    this.at = this.next(this.at);
    return first;
  }

  /** The next parcel after number `from` that never arrived. Once all have, simply the next one. */
  private next(from: number): number {
    const n = this.errands.length;
    for (let i = 1; i <= n; i++) {
      const at = (from + i) % n;
      if (!this.done.all.has(this.errands[at]!.parcel.id)) return at;
    }
    return (from + 1) % n;
  }
}
