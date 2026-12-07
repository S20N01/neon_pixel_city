export const GAME = {
  width: 320, height: 180, tile: 16, mapWidth: 64, mapHeight: 64,
  targetFps: 60, dayCycleMs: 240_000, maxRainParticles: 90,
  playerSpeed: 72, playerFrameMs: 150, interactionRange: 22,
  palette: {
    void: 0x090b20, deep: 0x11152e, navy: 0x1b2142, pavement: 0x252747,
    wall: 0x34365c, muted: 0x66658a, white: 0xe4e6f5, cyan: 0x42e8e0,
    blue: 0x3979d8, magenta: 0xf04fa8, purple: 0x9b5de5, yellow: 0xf8df5b,
    orange: 0xff955c, red: 0xf05d6c, green: 0x65d68a, darkGreen: 0x28665d,
    water: 0x244c70, glass: 0x37617d, skin: 0xe7a77c, asphalt: 0x191d38,
    shadow: 0x0d1026, lamp: 0xffc86b, roof: 0x45476d
  }
} as const;
export type PaletteKey = keyof typeof GAME.palette;
export const BUILDINGS = [
  { id: 'noodle', name: 'NEON NOODLES', x: 9, y: 10, color: 'orange', subtitle: 'HOT BROTH · OPEN LATE' },
  { id: 'arcade', name: 'PIXEL PALACE', x: 26, y: 8, color: 'magenta', subtitle: 'INSERT COIN · STAY AWHILE' },
  { id: 'hacker', name: 'NULL SPACE', x: 47, y: 12, color: 'cyan', subtitle: 'ACCESS GRANTED' },
  { id: 'shop', name: '24/7 MART', x: 12, y: 35, color: 'yellow', subtitle: 'EVERYTHING YOU NEED' },
  { id: 'apartment', name: 'HOME / 08', x: 34, y: 37, color: 'purple', subtitle: 'YOUR LITTLE CORNER' },
  { id: 'club', name: 'AFTERGLOW', x: 51, y: 48, color: 'magenta', subtitle: 'TONIGHT IS YOURS' }
] as const;
export type BuildingId = typeof BUILDINGS[number]['id'];
