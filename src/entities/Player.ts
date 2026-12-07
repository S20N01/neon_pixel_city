import Phaser from 'phaser';
import { GAME } from '../config/game';

export class Player extends Phaser.Physics.Arcade.Sprite {
  private keys: Record<string, Phaser.Input.Keyboard.Key>;
  private touch = { up: false, down: false, left: false, right: false };
  private lastDirection = 'down';
  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'player-down-0'); scene.add.existing(this); scene.physics.add.existing(this);
    this.setDepth(10); this.setCollideWorldBounds(true);
    const body = this.body as Phaser.Physics.Arcade.Body; body.setSize(9, 9); body.setOffset(3, 6);
    const keyboard = scene.input.keyboard;
    if (!keyboard) throw new Error('Keyboard input unavailable');
    this.keys = { up: keyboard.addKey('W'), down: keyboard.addKey('S'), left: keyboard.addKey('A'), right: keyboard.addKey('D'), upArrow: keyboard.addKey('UP'), downArrow: keyboard.addKey('DOWN'), leftArrow: keyboard.addKey('LEFT'), rightArrow: keyboard.addKey('RIGHT') };
  }
  setTouch(direction: keyof Player['touch'], pressed: boolean): void { this.touch[direction] = pressed; }
  update(): void {
    const left = this.keys.left.isDown || this.keys.leftArrow.isDown || this.touch.left;
    const right = this.keys.right.isDown || this.keys.rightArrow.isDown || this.touch.right;
    const up = this.keys.up.isDown || this.keys.upArrow.isDown || this.touch.up;
    const down = this.keys.down.isDown || this.keys.downArrow.isDown || this.touch.down;
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setVelocity((Number(right) - Number(left)) * GAME.playerSpeed, (Number(down) - Number(up)) * GAME.playerSpeed);
    body.velocity.normalize().scale(GAME.playerSpeed);
    if (Math.abs(body.velocity.x) > 0) this.lastDirection = body.velocity.x > 0 ? 'right' : 'left';
    else if (Math.abs(body.velocity.y) > 0) this.lastDirection = body.velocity.y > 0 ? 'down' : 'up';
    const moving = body.velocity.length() > 0;
    const frame = moving ? Math.floor(this.scene.time.now / GAME.playerFrameMs) % 2 : 0;
    this.setTexture(`player-${this.lastDirection}-${frame}`);
    this.setTint(moving ? GAME.palette.white : GAME.palette.cyan);
  }
}
