/**
 * The six rooms behind the doors. Their code is a separate download that
 * starts after the street is up, and each room is built on the first visit.
 */
import type { LandmarkId } from '../config';
import type { InteriorHooks, InteriorLevel } from '../interiors/InteriorLevel';
import type { StreetMirror } from '../render/StreetMirror';

type RoomCode = typeof import('../interiors/InteriorLevel');

export class Rooms {
  private readonly built = new Map<LandmarkId, InteriorLevel>();
  private code: Promise<RoomCode> | null = null;

  constructor(
    private readonly mirror: StreetMirror,
    private readonly hooks: (id: LandmarkId) => InteriorHooks,
  ) {}

  /** Fetches the code for the rooms. */
  load(): Promise<RoomCode> {
    this.code ??= import('../interiors/InteriorLevel').catch((err: unknown) => {
      this.code = null; // allow a retry
      throw err;
    });
    return this.code;
  }

  async get(id: LandmarkId): Promise<InteriorLevel> {
    const { InteriorLevel } = await this.load();
    let room = this.built.get(id);
    if (!room) {
      room = new InteriorLevel(id, this.hooks(id), this.mirror);
      this.built.set(id, room);
    }
    return room;
  }
}
