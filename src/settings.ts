export type Pattern = 'none' | 'snow' | 'drift' | 'rings' | 'lattice';

export interface Settings {
  seed: string;
  /** cells from centre to arm tip */ res: number;
  /** line half-width in cells */ wt: number;
  /** gap between hexagons, percent */ gap: number;
  ink: string;
  paper: string;
  /** flake width in mm, tip to tip */ mm: number;
  dither: number;
  shade: number;
  fade: number;
  /** "WxH" in mm, or "only" for the flake without a card */ fmt: string;
  pat: Pattern;
  dens: number;
  /** clear cells around flake and text */ clear: number;
  /** flake centre, fraction down the card */ pos: number;
  bleed: boolean;
  /** card text; {name} becomes the seed */ greet: string;
  /** sender's text, at the bottom of the card */ from: string;
  /** shown mid-loop, in the centre, while the flake is gone */ message: string;
  play: boolean;
}

export const DEFAULTS: Settings = {
  seed: 'Aunt May', res: 56, wt: 0.7, gap: 12, ink: '#16294a', paper: '#cfe4f7', mm: 100,
  dither: 0.8, shade: 1, fade: 0.6, fmt: '127x159', pat: 'snow', dens: 1, clear: 3, pos: 0.5,
  bleed: false, greet: 'Merry Christmas\n{name}', from: '', message: 'For you only', play: true,
};

/** Card text exactly as typed, with {name} filled in. */
export function greetingLines(st: Settings): string[] {
  return typedLines(st.greet.replaceAll('{name}', () => st.seed));
}

export const typedLines = (text: string): string[] => (text.trim() ? text.split('\n') : []);
