import Phaser from 'phaser';
import { GAME, type BuildingId } from '../config/game';
import { Player } from '../entities/Player';
import { MapFactory, type Door } from '../systems/MapFactory';
import { Ambience } from '../systems/Ambience';

export class CityScene extends Phaser.Scene {
  private player!: Player; private doors: Door[] = []; private ambience!: Ambience;
  private hud!: Phaser.GameObjects.Text; private hint!: Phaser.GameObjects.Text;
  private lastInteract = 0;
  constructor() { super('City'); }
  init(data: { returnFrom?: BuildingId }): void { this.registry.set('returnFrom', data.returnFrom ?? null); }
  create(): void {
    const world = MapFactory.build(this); this.doors = world.doors;
    this.physics.world.setBounds(0, 0, GAME.mapWidth * GAME.tile, GAME.mapHeight * GAME.tile);
    const returning = this.registry.get('returnFrom') as BuildingId | null;
    const door = returning ? this.doors.find(d => d.id === returning) : undefined;
    this.player = new Player(this, door?.x ?? 8 * GAME.tile, door ? door.y + 25 : 8 * GAME.tile);
    this.physics.add.collider(this.player, world.walls);
    this.cameras.main.setBounds(0, 0, GAME.mapWidth * GAME.tile, GAME.mapHeight * GAME.tile);
    this.cameras.main.startFollow(this.player, false, 1, 1); this.cameras.main.setRoundPixels(true);
    this.ambience = new Ambience(this); this.hud = this.add.text(5, 5, '', { fontFamily: 'Press Start 2P', fontSize: '5px', color: '#e4e6f5', backgroundColor: '#090b20' }).setScrollFactor(0).setDepth(100).setPadding(3);
    this.hint = this.add.text(160, 164, '', { fontFamily: 'Press Start 2P', fontSize: '5px', color: '#42e8e0', backgroundColor: '#090b20' }).setOrigin(0.5).setScrollFactor(0).setDepth(100).setPadding(3);
    this.input.keyboard!.on('keydown-SPACE', () => this.tryInteract()); this.input.keyboard!.on('keydown-E', () => this.tryInteract());
    this.input.on('pointerdown', () => { /* Audio starts only when the player explicitly enables it. */ });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.ambience.destroy());
    this.cameras.main.fadeIn(250, 9, 11, 32);
  }
  update(_time: number, delta: number): void {
    this.player.update(); this.ambience.update(delta);
    const nearest = this.nearestDoor();
    this.hint.setText(nearest ? `E / SPACE  ENTER ${nearest.name}` : 'WASD / ARROWS  MOVE');
    this.hud.setText(`${this.ambience.clockLabel}  ${this.ambience.rainOn ? 'RAIN ON' : 'RAIN OFF'}  ${this.ambience.audioOn ? 'AUDIO ON' : 'AUDIO OFF'}`);
    this.player.x = Math.round(this.player.x); this.player.y = Math.round(this.player.y);
  }
  private nearestDoor(): Door | undefined { return this.doors.find(d => Phaser.Math.Distance.Between(this.player.x, this.player.y, d.x, d.y) < GAME.interactionRange); }
  private tryInteract(): void {
    if (this.time.now - this.lastInteract < 250) return; this.lastInteract = this.time.now;
    const door = this.nearestDoor(); if (!door) return;
    this.cameras.main.fadeOut(180, 9, 11, 32);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Interior', { buildingId: door.id }));
  }
  setTouch(direction: 'up' | 'down' | 'left' | 'right', pressed: boolean): void { this.player.setTouch(direction, pressed); }
  interact(): void { this.tryInteract(); }
  toggleRain(): boolean { return this.ambience.toggleRain(); }
  toggleAudio(): boolean { return this.ambience.toggleAudio(); }
}
