import Phaser from 'phaser';
import { ProceduralArt } from '../systems/ProceduralArt';
export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  create(): void { ProceduralArt.create(this); this.scene.start('City'); }
}
