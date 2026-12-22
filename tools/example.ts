/**
 * The example from docs/3d-models.md: a phone booth, from the first brush
 * stroke to the finished model. It is not in the city yet. That part is yours.
 */
import { bevel, paint } from '../src/render/brushes';
import { Modeller, type Model } from '../src/render/Modeller';
import { darker, lighter } from '../src/render/picture';

export function phoneBoothModel(): Model {
  const BLUE = 0x3a4fb0;
  const GLASS = 0x9fe8ff;
  const DARK = 0x10142e;

  // 1. Paint. A wall of 1 × 2.25 m is 16 × 36 texels. x counts from the left, y from the bottom.
  const wall = paint(1, 2.25, (p, w, h) => {
    bevel(p, 0, 0, w, h, BLUE); //                        a panel with a light and a dark edge
    p.rect(2, 4, 12, 22, GLASS, 0.5); //                  glass; the last number makes it glow
    for (const y of [11, 18]) p.rect(2, y, 12, 1, BLUE); // two bars across it
    p.rect(1, 28, 14, 7, DARK); //                        the sign
    p.text(3, 29, 'TEL', 0xffffff, 1.4); //               letters are 3 × 5 texels
  });
  // The front is the same wall, with a phone behind the glass and a door handle.
  const front = paint(1, 2.25, p => {
    p.blit(0, 0, wall);
    p.rect(8, 12, 4, 6, DARK);
    p.rect(9, 13, 2, 2, 0xf04fa8, 1.2);
    p.rect(3, 13, 1, 4, 0xf8df5b);
  });

  // 2. Build. Sizes are metres: width, height, depth, then where it stands.
  const m = new Modeller();
  m.box(1, 2.25, 1, 0, 0, 0, { front, all: wall });
  m.box(1.16, 0.12, 1.16, 0, 2.25, 0, { all: darker(BLUE, 0.3), top: lighter(BLUE, 0.1) });
  m.limb([0.3, 2.37, -0.3], [0.3, 2.9, -0.3], 0.03, 0.02, DARK);
  m.box(0.1, 0.1, 0.1, 0.3, 2.9, -0.3, { all: [0xf05d6c, 2] });

  // 3. All pictures go on one sheet, all faces into one mesh.
  return m.model();
}
