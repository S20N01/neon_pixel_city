import Phaser from 'phaser';
import { GAME, BUILDINGS, type BuildingId } from '../config/game';

export class InteriorScene extends Phaser.Scene {
  private buildingId: BuildingId = 'noodle';
  constructor() { super('Interior'); }
  init(data: { buildingId: BuildingId }): void { this.buildingId = data.buildingId; }
  create(): void {
    const b = BUILDINGS.find(item => item.id === this.buildingId) ?? BUILDINGS[0];
    const p = GAME.palette; this.cameras.main.setBackgroundColor(p.deep);
    const g = this.add.graphics(); g.fillStyle(p.wall); g.fillRect(0, 0, 320, 180); g.fillStyle(p.deep); g.fillRect(8, 8, 304, 164);
    g.fillStyle(p.pavement); g.fillRect(8, 112, 304, 60); g.fillStyle(p.roof); g.fillRect(8, 8, 304, 12);
    g.fillStyle(p[b.color]); g.fillRect(26, 34, 268, 3); g.fillStyle(p.navy); g.fillRect(26, 42, 268, 34);
    g.fillStyle(p.cyan); g.fillRect(36, 52, 8, 8); g.fillRect(56, 52, 8, 8); g.fillRect(76, 52, 8, 8);
    for (let i = 0; i < 7; i++) { g.fillStyle(i % 2 ? p.magenta : p.yellow); g.fillRect(30 + i * 38, 128, 20, 5); }
    this.add.text(160, 29, b.name, { fontFamily: 'Press Start 2P', fontSize: '9px', color: `#${p[b.color].toString(16).padStart(6, '0')}` }).setOrigin(0.5);
    this.add.text(160, 91, b.subtitle, { fontFamily: 'Press Start 2P', fontSize: '5px', color: '#e4e6f5' }).setOrigin(0.5);
    this.add.text(160, 153, 'A QUIET PLACE IN THE CITY', { fontFamily: 'Press Start 2P', fontSize: '5px', color: '#66658a' }).setOrigin(0.5);
    this.add.rectangle(160, 176, 32, 5, p.cyan).setDepth(2);
    this.add.text(160, 164, 'E / SPACE  TO LEAVE', { fontFamily: 'Press Start 2P', fontSize: '5px', color: '#42e8e0' }).setOrigin(0.5);
    this.input.keyboard?.on('keydown-E', () => this.exit()); this.input.keyboard?.on('keydown-SPACE', () => this.exit());
    this.input.once('pointerdown', () => { /* first gesture unlocks browser audio policy for later */ });
    this.cameras.main.fadeIn(250, 9, 11, 32);
  }
  interact(): void { this.exit(); }
  private exit(): void { this.cameras.main.fadeOut(180, 9, 11, 32); this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('City', { returnFrom: this.buildingId })); }
}
