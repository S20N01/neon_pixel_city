import Phaser from 'phaser';
import { GAME, BUILDINGS } from '../config/game';

export interface Door { id: string; name: string; x: number; y: number; color: number; }
export class MapFactory {
  static build(scene: Phaser.Scene): { doors: Door[]; walls: Phaser.Physics.Arcade.StaticGroup } {
    const { tile, mapWidth: w, mapHeight: h, palette: p } = GAME;
    const ground = scene.add.graphics().setDepth(0);
    const roads = scene.add.graphics().setDepth(1);
    // City blocks are laid out on a coarse grid; broad cross streets keep navigation legible.
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const road = x % 16 < 4 || y % 16 < 4;
      ground.fillStyle(road ? p.pavement : p.asphalt); ground.fillRect(x * tile, y * tile, tile, tile);
      if (road && (x + y) % 7 === 0) { roads.fillStyle(p.wall, 0.45); roads.fillRect(x * tile + 6, y * tile + 6, 2, 2); }
      if (!road && (x * 3 + y * 7) % 41 === 0) { ground.fillStyle(p.navy); ground.fillRect(x * tile + 3, y * tile + 3, 2, 2); }
    }
    const walls = scene.physics.add.staticGroup();
    const doors: Door[] = [];
    for (const b of BUILDINGS) {
      const bx = b.x * tile; const by = b.y * tile;
      ground.fillStyle(p.roof); ground.fillRect(bx, by, 7 * tile, 5 * tile);
      ground.fillStyle(p.deep); ground.fillRect(bx + 3, by + 3, 7 * tile - 6, 5 * tile - 6);
      ground.fillStyle(p.wall); ground.fillRect(bx + 5, by + 5, 7 * tile - 10, 5 * tile - 10);
      const color = p[b.color];
      ground.fillStyle(color); ground.fillRect(bx + 16, by + 8, 5 * tile - 16, 3);
      ground.fillStyle(p.deep); ground.fillRect(bx + 16, by + 13, 5 * tile - 16, 10);
      ground.fillStyle(p.cyan); ground.fillRect(bx + 12, by + 29, 16, 2);
      const doorX = bx + 3 * tile; const doorY = by + 5 * tile - 3;
      ground.fillStyle(color); ground.fillRect(doorX, doorY, 16, 3);
      // Four static collision strips leave a real opening at the south-facing door.
      const addBlocker = (x: number, y: number, width: number, height: number): void => {
        const blocker = walls.create(x, y, 'wall') as Phaser.Physics.Arcade.Sprite;
        blocker.setVisible(false).setDisplaySize(width, height);
        blocker.refreshBody();
      };
      addBlocker(bx + 3.5 * tile, by + 8, 7 * tile, 16);
      addBlocker(bx + 8, by + 2.5 * tile, 16, 5 * tile);
      addBlocker(bx + 7 * tile - 8, by + 2.5 * tile, 16, 5 * tile);
      addBlocker(bx + 1.5 * tile, by + 5 * tile - 8, 3 * tile, 16);
      addBlocker(bx + 5.5 * tile, by + 5 * tile - 8, 3 * tile, 16);
      doors.push({ id: b.id, name: b.name, x: doorX + 8, y: doorY + 12, color });
      const sign = scene.add.text(bx + 56, by + 15, b.name, { fontFamily: 'Press Start 2P', fontSize: '5px', color: `#${color.toString(16).padStart(6, '0')}`, align: 'center' }).setOrigin(0.5).setDepth(3);
      scene.tweens.add({ targets: sign, alpha: { from: 0.55, to: 1 }, duration: 850 + (b.x * 13), yoyo: true, repeat: -1 });
    }
    // Decorative props placed along sidewalks, never on door thresholds.
    for (let i = 0; i < 95; i++) {
      const x = ((i * 37 + 11) % w) * tile + 8; const y = ((i * 19 + 7) % h) * tile + 8;
      if (doors.some(d => Phaser.Math.Distance.Between(x, y, d.x, d.y) < 42)) continue;
      if (i % 3 === 0) scene.add.image(x, y, 'vending').setDepth(2);
      else if (i % 3 === 1) scene.add.image(x, y, 'prop').setDepth(2).setAlpha(0.8);
    }
    return { doors, walls };
  }
}
