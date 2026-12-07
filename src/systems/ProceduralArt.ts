import Phaser from 'phaser';
import { GAME } from '../config/game';

/** Generates all starter textures at runtime; replace this layer with atlas loading later. */
export class ProceduralArt {
  static create(scene: Phaser.Scene): void {
    const p = GAME.palette;
    const g = scene.make.graphics({ x: 0, y: 0 });
    const tile = (key: string, color: number, detail?: number): void => {
      g.clear(); g.fillStyle(color); g.fillRect(0, 0, 16, 16);
      if (detail !== undefined) { g.fillStyle(detail); g.fillRect(2, 2, 3, 2); g.fillRect(10, 9, 4, 2); }
      g.generateTexture(key, 16, 16);
    };
    tile('floor', p.asphalt, p.navy); tile('road', p.pavement, p.deep); tile('sidewalk', p.wall, p.muted);
    tile('grass', p.darkGreen, p.green); tile('water', p.water, p.blue); tile('wall', p.deep, p.purple);
    tile('neon-floor', p.deep, p.cyan);
    // Tiny two-frame directional walk cycle, generated without a sprite-sheet file.
    for (const direction of ['down', 'up', 'left', 'right'] as const) for (let frame = 0; frame < 2; frame++) {
      g.clear();
      g.fillStyle(p.skin); g.fillRect(direction === 'left' ? 4 : direction === 'right' ? 6 : 5, 2, 6, 5);
      g.fillStyle(p.deep); g.fillRect(5, 2, 1, 2); g.fillRect(10, 2, 1, 2);
      if (direction === 'up') { g.fillStyle(p.purple); g.fillRect(4, 2, 8, 5); }
      g.fillStyle(p.cyan); g.fillRect(4, 7, 8, 7);
      g.fillStyle(p.blue); g.fillRect(5, 8, 6, 2);
      g.fillStyle(p.white);
      if (frame === 0) { g.fillRect(4, 14, 3, 2); g.fillRect(9, 13, 3, 3); }
      else { g.fillRect(5, 13, 3, 3); g.fillRect(8, 14, 3, 2); }
      g.generateTexture(`player-${direction}-${frame}`, 16, 16);
    }
    g.clear(); g.fillStyle(p.deep); g.fillRect(1, 1, 14, 14); g.fillStyle(p.magenta); g.fillRect(2, 2, 12, 2); g.fillStyle(p.cyan); g.fillRect(3, 6, 10, 7); g.generateTexture('vending', 16, 16);
    g.clear(); g.fillStyle(p.wall); g.fillRect(0, 0, 16, 16); g.fillStyle(p.cyan); g.fillRect(2, 2, 12, 7); g.fillStyle(p.deep); g.fillRect(4, 4, 8, 3); g.fillStyle(p.magenta); g.fillRect(2, 11, 12, 3); g.generateTexture('prop', 16, 16);
    g.destroy();
  }
}
