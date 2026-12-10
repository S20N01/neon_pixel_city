/**
 * 2.5D static collision: axis-aligned boxes on the XZ plane with an optional
 * height (used only for camera occlusion). Boxes are bucketed in a uniform
 * grid so queries stay O(nearby) no matter how big the city gets.
 */
export interface Box {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  /** Top of the box; Infinity when omitted. */
  maxY?: number;
}

export interface Vec2Like {
  x: number;
  z: number;
}

export class CollisionWorld {
  private readonly boxes: Box[] = [];
  private readonly cells = new Map<number, number[]>();
  private readonly stamp: number[] = [];
  private query = 0;
  private readonly scratch: number[] = [];

  constructor(
    private readonly cellSize = 16,
    /** Walkable area; positions are clamped inside it. */
    public bounds: Box | null = null,
  ) {}

  get size(): number {
    return this.boxes.length;
  }

  add(box: Box): void {
    const index = this.boxes.push(box) - 1;
    this.stamp.push(0);
    this.forCells(box.minX, box.minZ, box.maxX, box.maxZ, key => {
      let bucket = this.cells.get(key);
      if (!bucket) this.cells.set(key, (bucket = []));
      bucket.push(index);
    });
  }

  /** Indices of boxes overlapping the given rect (deduplicated). Result array is reused. */
  private near(minX: number, minZ: number, maxX: number, maxZ: number): readonly number[] {
    const out = this.scratch;
    out.length = 0;
    const q = ++this.query;
    this.forCells(minX, minZ, maxX, maxZ, key => {
      const bucket = this.cells.get(key);
      if (!bucket) return;
      for (const i of bucket) {
        if (this.stamp[i] === q) continue;
        this.stamp[i] = q;
        out.push(i);
      }
    });
    return out;
  }

  /** Push a circle out of every box it overlaps. Mutates `p`. Returns true on contact. */
  resolveCircle(p: Vec2Like, radius: number): boolean {
    let hit = false;
    // Two passes settle corners where two boxes meet.
    for (let pass = 0; pass < 2; pass++) {
      for (const i of this.near(p.x - radius, p.z - radius, p.x + radius, p.z + radius)) {
        const b = this.boxes[i]!;
        const qx = Math.min(Math.max(p.x, b.minX), b.maxX);
        const qz = Math.min(Math.max(p.z, b.minZ), b.maxZ);
        const dx = p.x - qx;
        const dz = p.z - qz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= radius * radius) continue;
        hit = true;
        if (d2 > 1e-10) {
          const d = Math.sqrt(d2);
          p.x = qx + (dx / d) * radius;
          p.z = qz + (dz / d) * radius;
        } else {
          // Centre is inside the box: exit through the nearest face.
          const exits = [p.x - b.minX, b.maxX - p.x, p.z - b.minZ, b.maxZ - p.z];
          const m = Math.min(...exits);
          if (m === exits[0]) p.x = b.minX - radius;
          else if (m === exits[1]) p.x = b.maxX + radius;
          else if (m === exits[2]) p.z = b.minZ - radius;
          else p.z = b.maxZ + radius;
        }
      }
    }
    if (this.bounds) {
      const b = this.bounds;
      p.x = Math.min(Math.max(p.x, b.minX + radius), b.maxX - radius);
      p.z = Math.min(Math.max(p.z, b.minZ + radius), b.maxZ - radius);
    }
    return hit;
  }

  /** True if the point lies inside any box (ignoring height). */
  pointBlocked(x: number, z: number): boolean {
    for (const i of this.near(x, z, x, z)) {
      const b = this.boxes[i]!;
      if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) return true;
    }
    return false;
  }

  /**
   * Fraction (0..1) along segment a→b before it first enters a box, sampled at
   * `step` metres. Used to pull the camera in front of walls.
   */
  segmentFraction(ax: number, ay: number, az: number, bx: number, by: number, bz: number, step = 0.35): number {
    const len = Math.hypot(bx - ax, by - ay, bz - az);
    const steps = Math.max(1, Math.ceil(len / step));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t;
      const z = az + (bz - az) * t;
      for (const i of this.near(x, z, x, z)) {
        const b = this.boxes[i]!;
        if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && y <= (b.maxY ?? Infinity)) {
          return Math.max(0, (s - 1) / steps);
        }
      }
    }
    return 1;
  }

  private forCells(minX: number, minZ: number, maxX: number, maxZ: number, fn: (key: number) => void): void {
    const c = this.cellSize;
    const x0 = Math.floor(minX / c);
    const x1 = Math.floor(maxX / c);
    const z0 = Math.floor(minZ / c);
    const z1 = Math.floor(maxZ / c);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) fn((x + 4096) * 8192 + (z + 4096));
  }
}
