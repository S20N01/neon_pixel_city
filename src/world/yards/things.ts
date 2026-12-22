/** Who builds what in the yards. */
import { octopus, sandbox, springKoi, sunflowers, laundry, tomatoes, tree } from './apartment';
import { booth, capsules, claw, dance } from './arcade';
import { noParking, queue, scooter, speakers } from './club';
import { fence, generator, keepOut, mast, racks, screens, sofa } from './hacker';
import type { Maker } from '../parts';
import type { ThingKind } from './layout';
import { canopy, cart, supplies, table } from './noodle';
import { bikeShed, lockers, trolley } from './shop';

export const THINGS: Record<ThingKind, Maker> = {
  capsules, claw, dance, booth,
  canopy, table, cart, supplies,
  scooter, noParking, speakers, queue,
  bikeShed, lockers, trolley,
  octopus, springKoi, sandbox, tree, laundry, sunflowers, tomatoes,
  screens, sofa, racks, mast, generator, fence, keepOut,
};
