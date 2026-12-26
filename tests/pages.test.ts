import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe.each(['index.html', 'models/index.html'])('%s', page => {
  it('has an icon for the tab and a picture for shared links, and both exist', () => {
    const html = readFileSync(page, 'utf8');
    const links = [...html.matchAll(/(?:rel="(?:apple-touch-)?icon" href|property="og:image" content)="([^"]+)"/g)];
    // Only the picture has a full address: whoever shows it is on another site.
    const files = links.map(([, link]) => new URL(link!, 'https://neon-pixel-city.vercel.app').pathname);
    expect(files).toEqual(['/icon.svg', '/icon-180.png', '/share.jpg']);
    for (const file of files) expect(existsSync(`public${file}`), file).toBe(true);
  });
});
