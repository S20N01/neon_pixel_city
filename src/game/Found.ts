/** Things the courier has found, remembered between visits: the six places, and the street cats. */
import { browserStorage, type KeyValueStorage } from '../core/settings';

export class Found<Id extends string> {
  private readonly ids: Set<Id>;

  /** @param known everything there is to find; anything else in the storage is ignored */
  constructor(
    private readonly key: string,
    private readonly known: readonly Id[],
    private readonly storage: KeyValueStorage | null = browserStorage(),
  ) {
    let stored: unknown = null;
    try {
      stored = JSON.parse(storage?.getItem(key) ?? 'null');
    } catch {
      /* Corrupt entry: nothing found yet. */
    }
    const before = Array.isArray(stored) ? (stored as unknown[]) : [];
    this.ids = new Set(known.filter(id => before.includes(id)));
  }

  get all(): ReadonlySet<Id> {
    return this.ids;
  }

  get complete(): boolean {
    return this.ids.size === this.known.length;
  }

  /** "2/6" */
  get tally(): string {
    return `${this.ids.size}/${this.known.length}`;
  }

  /** Remembers something. Returns whether it is a new find. */
  add(id: Id): boolean {
    if (this.ids.has(id)) return false;
    this.ids.add(id);
    try {
      this.storage?.setItem(this.key, JSON.stringify([...this.ids]));
    } catch {
      /* Storage full or blocked: it just isn't remembered. */
    }
    return true;
  }
}
