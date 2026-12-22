/** Small things to do on the way: a drink, a timetable, a coin for the koi. */
import type { VendingKind } from './cityLayout';
import type { Stage } from './stage';

export type StreetSound = 'blip' | 'buy' | 'coin' | 'purr';

const MACHINES: Record<VendingKind, { label: string; sound: StreetSound; lines: readonly string[] }> = {
  cold: { label: 'BUY A DRINK', sound: 'buy', lines: ['ZAP LEMON. TASTES LIKE A BATTERY, IN A GOOD WAY.', 'MELON SODA. YOUR TONGUE IS GREEN NOW.', 'IT GAVE YOU TWO. NOBODY SAW.', 'BLACK COFFEE. IT LOOKS BACK AT YOU.'] },
  hot: { label: 'BUY SOMETHING HOT', sound: 'buy', lines: ['HOT CORN SOUP, IN A CAN. THE NIGHT IMPROVES.', 'RAMEN FROM A MACHINE. IT BOWED. YOU BOWED BACK.', 'COCOA. TOO HOT TO HOLD, TOO GOOD TO PUT DOWN.'] },
  rain: { label: 'BUY DRY SOCKS', sound: 'buy', lines: ['DRY SOCKS. ENJOY THE NEXT TWO MINUTES.', 'THE LEFT ONES ARE SOLD OUT.', 'ONE FREE UMBRELLA WITH EVERY THUNDERSTORM.'] },
  cats: { label: 'BUY A TIN OF TUNA', sound: 'purr', lines: ['SOMEWHERE, NINE CATS JUST SAT UP.', 'THE MACHINE MEOWED. THAT IS THE RECEIPT.', 'TUNA FOR ONE. THE BOX NEXT TO YOU DISAGREES.'] },
  ice: { label: 'BUY AN ICE CREAM', sound: 'coin', lines: ['ICE CREAM IN THE RAIN. IT IS GETTING LARGER.', 'STRAWBERRY. YOUR TEETH FILED A COMPLAINT.', 'TWO SCOOPS. ONE OF THEM IS MOSTLY WEATHER.'] },
  parts: { label: 'BUY A SPARE PART', sound: 'buy', lines: ['ONE LEFT EYE, BLUE. IT WINKED.', 'A BOLT. YOU FEEL MORE COMPLETE NOW.', 'HEARTS ARE SOLD OUT. BACK ON FRIDAY.'] },
};
const WISHES = ['ONE COIN, ONE WISH. THE KOI ARE CONSIDERING IT.', 'THE KOI REMEMBER YOU. THAT WAS YOUR LUNCH MONEY.', 'A THIRD COIN. NOW IT IS A SAVINGS PLAN.'];
const TIMETABLE = ['NIGHT BUS 7. EVERY 20 MINUTES, OR SO, OR NOT.', 'THE LAST BUS LEFT AT 23:58. THE NEXT LAST BUS IS DUE.', 'SOMEBODY DREW A CAT OVER THE ROUTE MAP.'];


export interface PastimeHooks {
  toast(text: string): void;
  sfx(kind: StreetSound): void;
  /** Somebody threw a coin into the pond. */
  wish(): void;
}

export function addPastimes({ layout, offer }: Stage, { toast, sfx, wish }: PastimeHooks): void {
  /** Something to stand in front of; every use says the next line. */
  const machine = (at: { x: number; z: number; rotY: number }, label: string, sound: StreetSound, lines: readonly string[]): void => {
    let n = Math.abs(Math.round(at.x + at.z));
    offer({
      x: at.x - Math.sin(at.rotY) * 0.9,
      z: at.z - Math.cos(at.rotY) * 0.9,
      radius: 1.5,
      label,
      use: () => {
        sfx(sound);
        toast(lines[n++ % lines.length]!);
      },
    });
  };
  let wishes = 0;
  offer({
    x: layout.plaza.x,
    y: 0.6,
    z: layout.plaza.z,
    radius: 5,
    label: 'MAKE A WISH',
    use: () => {
      wish();
      sfx('coin');
      toast(WISHES[wishes++ % WISHES.length]!);
    },
  });
  for (const v of layout.vending) {
    const { label, sound, lines } = MACHINES[v.kind];
    machine(v, label, sound, lines);
  }
  for (const p of layout.props) if (p.kind === 'shelter') machine(p, 'READ THE TIMETABLE', 'blip', TIMETABLE);
}
