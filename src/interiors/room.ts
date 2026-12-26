/** What a venue provides: the size of its room and how to furnish it. */
import type { RoomKit, RoomShape } from './RoomKit';

export interface InteriorHooks {
  exit(): void;
  toast(text: string): void;
  sfx(kind: 'blip' | 'coin' | 'purr' | 'buy' | 'hack' | 'drop'): void;
  skipTime(hours: number): void;
  /** What dispatch has to say about the parcels. */
  news(): string;
}

export interface Room {
  shape: RoomShape;
  build(k: RoomKit, h: InteriorHooks): void;
}
