import { C, RAMP } from '../core/palette';
import type { Painter } from './painter';
import { netIcon, arrowHi } from './icons';

/**
 * Ikony 16×16 dla kart o unikalnych efektach (cd_<nazwa>) i ewolucji umiejętności (ab_<id>_evo).
 * Pozostałe karty używają pasujących ikon broni, pasywek i umiejętności (data/cards.ts CARD_ICONS).
 */
const TAU = Math.PI * 2;

/** Bagno dusz (E Morwena i ewolucja): czaszka i koścista dłoń wynurzają się z topieli; `ramp` = toń od cienia do brzegu, `glow` = oczy i bąble. */
export function bog(p: Painter, ramp: readonly number[], glow: number): void {
  p.sphere(8, 11.6, 7.6, 3.8, [ramp[2], ramp[2], ramp[3], ramp[3]]).sphere(8, 11.8, 6.6, 3, [ramp[0], ramp[1], ramp[1], ramp[2]]);
  p.sphere(6, 6.8, 3.9, 3.7, RAMP.bone).rect(4, 9, 4.2, 2.4, C.lgray);
  for (const x of [4.6, 7.4]) p.disc(x, 7.2, 1.1, C.black).dot(x - 0.2, 7, glow);
  p.rect(5.7, 8.6, 0.7, 0.8, C.black).thin(5.2, 10, 5.2, 11, C.dgray).thin(6.8, 10, 6.8, 11, C.dgray);
  p.stroke(12.4, 11.6, 12.2, 8, C.cream).disc(12.2, 7.6, 1.1, C.lgray);
  for (const [x, y] of [[10.4, 5], [12, 4.2], [13.6, 5]] as const) p.stroke(12.2 + (x - 12) * 0.5, 7, x, y, C.cream).dot(x, y, C.white);
  p.sphere(6, 11.6, 3.6, 0.9, [ramp[1], ramp[1], ramp[2], ramp[2]]).sphere(12.4, 11.8, 1.4, 0.6, [ramp[2], ramp[2], ramp[2], ramp[2]]);
  for (const [x, y] of [[3, 13], [9.6, 13.4], [14, 10.6]] as const) p.spot(x, y, glow);
}

export const CARD_ICONS_GFX: Record<string, (p: Painter) => void> = {
  // ---------------- karty ----------------
  cd_echo: (p) => {
    p.ring(8, 8, 7, 1, C.lavender).ring(8, 8, 4.5, 1, C.pink);
    p.sphere(8, 8, 2.2, 2.2, RAMP.purple).px(7, 7, C.white);
  },
  cd_bounce: (p) => {
    p.line(1, 14, 7, 3, C.lgray).line(7, 3, 14, 13, C.lgray).line(1, 15, 15, 15, C.slate);
    p.sphere(12.5, 10, 2.5, 2.5, RAMP.blue).px(12, 9, C.white).px(7, 2, C.yellow);
  },
  cd_explode: (p) => {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      p.line(8, 8, 8 + Math.cos(a) * 7, 8 + Math.sin(a) * 7, i % 2 ? C.orange : C.gold);
    }
    p.sphere(8, 8, 3.5, 3.5, RAMP.fire).px(7, 7, C.white);
  },
  cd_nova: (p) => {
    p.ring(8, 8, 7.5, 1, C.yellow).ring(8, 8, 5, 1, C.gold);
    p.sphere(8, 8, 3, 3, [C.gold, C.yellow, C.white, C.white]);
    p.px(8, 0, C.white).px(8, 15, C.white).px(0, 8, C.white).px(15, 8, C.white);
  },
  cd_phoenix: (p) => {
    // Feniks: ptak z ognia z rozłożonymi skrzydłami, trzy pióra ogona.
    for (const d of [-1, 1]) {
      const m = (pts: readonly (readonly [number, number])[]): [number, number][] => pts.map(([x, y]) => [8 + d * x, y]);
      p.poly(m([[0.8, 8.8], [2, 5], [5, 2.6], [7.6, 0.8], [7, 3.8], [7.8, 5.2], [6.2, 6.6], [6.4, 8.4], [4.4, 8.8], [3.6, 10.4]]), d < 0 ? C.red : C.dred);
      p.poly(m([[0.8, 8.4], [2.2, 5.6], [5, 3.6], [6.4, 2.8], [5.6, 5], [5.8, 6], [4.4, 6.8], [4.2, 8], [2.6, 9.2]]), C.orange).poly(m([[0.8, 7.8], [2.4, 6], [4.4, 4.8], [3.4, 6.8]]), C.gold);
      p.poly(m([[0.2, 10], [1.4, 11], [3.6, 15], [1.4, 13.4]]), C.orange);
    }
    p.poly([[7, 10], [9, 10], [8.6, 13], [8, 15.8], [7.4, 13]], C.gold);
    p.poly([[6.4, 5], [9.6, 5], [10, 8.6], [8, 11.6], [6, 8.6]], C.orange).poly([[7, 5], [8.8, 5], [9, 8.4], [8, 10], [7, 8.4]], C.yellow);
    p.sphere(8, 3.8, 1.8, 1.8, [C.orange, C.gold, C.yellow, C.yellow]).poly([[7, 2.4], [8, 0.2], [9, 2.4]], C.red).spot(7, 3.4, C.black).spot(8.6, 3.4, C.black).poly([[7.4, 4.4], [8.6, 4.4], [8, 5.8]], C.dbrown);
  },
  cd_shrapnel: (p) => {
    // Odłamki: osiem równych klinów-ostrzy wokół kuli (symetrycznie względem środka 8,8).
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + TAU / 16, c = Math.cos(a), s = Math.sin(a);
      p.poly([[8 + c * 3.6 - s * 1, 8 + s * 3.6 + c * 1], [8 + c * 7.2, 8 + s * 7.2], [8 + c * 3.6 + s * 1, 8 + s * 3.6 - c * 1]], i % 2 ? C.lavender : C.lgray);
    }
    p.sphere(8, 8, 2.7, 2.7, RAMP.stone);
  },
  cd_frost: (p) => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI;
      p.line(8 - Math.cos(a) * 7, 8 - Math.sin(a) * 7, 8 + Math.cos(a) * 7, 8 + Math.sin(a) * 7, C.cyan);
    }
    p.sphere(8, 8, 2.5, 2.5, [C.dblue, C.blue, C.cyan, C.white]).px(4, 3, C.white).px(12, 13, C.white);
  },
  cd_blood: (p) => {
    p.polyShade([[8, 1], [12.5, 8], [8, 14.5], [3.5, 8]], RAMP.red);
    p.sphere(8, 9.5, 4.4, 4.4, RAMP.red).px(6, 8, C.white);
    p.line(2, 14, 14, 2, C.black).line(3, 14, 14, 3, C.plum);
  },
  cd_tempest: (p) => {
    p.ring(8, 8, 7, 1.5, C.blue).ring(8, 8, 4, 1, C.cyan);
    p.poly([[9, 2], [5, 9], [8, 9], [6, 14], [11, 7], [8, 7], [10, 2]], C.yellow).px(8, 4, C.white);
  },
  cd_glass: (p) => {
    // Szklane działo: lufa z pękniętego szkła (jasne odblaski, rysy) na drewnianym kole, błysk wystrzału.
    p.polyShade([[2, 9], [11, 4.5], [13, 8], [4, 12.5]], [C.dblue, C.blue, C.cyan, C.white]);
    p.thin(3, 9.2, 11, 5.2, C.white).thin(6, 7.6, 7.5, 10.5, C.navy).thin(7.5, 10.5, 9, 9.5, C.navy);
    p.sphere(5, 12.5, 2.6, 2.6, RAMP.wood).px(5, 12.5, C.ddbrown);
    for (let k = 0; k < 5; k++) { const a = -1.2 + k * 0.3; p.thin(13, 6, 13 + Math.cos(a) * 3, 6 + Math.sin(a) * 3, C.yellow); }
    p.spot(13.2, 6, C.white);
  },
  cd_fever: (p) => {
    p.rect(7, 1, 3, 10, C.lgray).rect(8, 4, 1, 8, C.red);
    p.sphere(8.5, 12.5, 3, 3, RAMP.red).px(7, 11, C.white);
    p.px(12, 3, C.orange).px(13, 6, C.orange).px(3, 5, C.orange);
  },
  cd_gold: (p) => {
    // Chciwość: słupki złotych monet i jedna oparta o nie, z wybitym rombem.
    const pile = (x: number, y: number, n: number): void => {
      for (let k = 0; k < n; k++) p.sphere(x, y - k * 1.7, 3.3, 1.3, [C.dbrown, C.orange, C.orange, C.gold]).sphere(x, y - k * 1.7 - 0.6, 3.3, 1.2, [C.orange, C.gold, C.yellow, C.yellow]);
      p.sphere(x, y - (n - 1) * 1.7 - 0.6, 2, 0.6, [C.orange, C.orange, C.gold, C.gold]);
    };
    pile(5, 12, 6);
    pile(11.4, 12.4, 3);
    pile(7.4, 14.4, 1);
    p.sphere(12.4, 11.4, 3, 3.2, RAMP.gold).ring(12.4, 11.4, 2.6, 0.5, C.yellow).poly([[12.4, 9.8], [13.6, 11.4], [12.4, 13], [11.2, 11.4]], C.orange);
    p.thin(11, 3, 13.4, 3, C.white).thin(12.2, 1.8, 12.2, 4.2, C.white);
  },

  // ---------------- ewolucje umiejętności ----------------
  ab_k_volley_evo: (p) => {
    // Burza strzał: pięć strzał wachlarzem z jednego punktu (równe kąty).
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + 0.1 + (k / 4) * (Math.PI / 2 - 0.2);
      arrowHi(p, 1.6 + Math.cos(a) * 5, 14.4 + Math.sin(a) * 5, 1.6 + Math.cos(a) * 13.6, 14.4 + Math.sin(a) * 13.6, 0.6);
    }
  },
  ab_k_net_evo: (p) => {
    // Lodowa sieć: ta sama sieć w kolorach lodu, w środku kryształ.
    p.sphere(8, 9, 4.6, 3.8, RAMP.blue).px(6.5, 8, C.navy).px(9.5, 8, C.navy).px(6, 7, C.white);
    netIcon(p, [C.dblue, C.cyan, C.white, C.blue], C.lgray);
  },
  ab_k_rain_evo: (p) => {
    p.sphere(8, 3, 6, 2.5, RAMP.night).px(5, 2, C.slate);
    for (const x of [3, 6, 9, 12]) p.line(x, 6, x - 2, 14, C.yellow).px(x - 2, 14, C.white);
  },
  ab_b_charge_evo: (p) => {
    // Taran tytana: rogaty hełm w ogniu pędu, przed nim dwie fale uderzeniowe.
    p.poly([[0.4, 3], [7, 3.6], [7, 14], [0.4, 14.6], [3, 12.4], [0.2, 10.4], [3, 8.6], [0.2, 6.6], [3, 5]], C.rust).poly([[2.4, 4.6], [7, 5], [7, 12.6], [2.4, 13], [4.4, 10.8], [2.6, 8.8], [4.4, 6.8]], C.gold);
    p.sphere(8.4, 9, 4.6, 4.8, RAMP.stone).poly([[6.4, 8.6], [12.8, 8.6], [12.6, 10], [10.8, 10], [10.6, 13], [9.4, 13], [9.2, 10], [6.6, 10]], C.black).spot(8, 9, C.orange).spot(11.4, 9, C.orange);
    p.polyShade([[4.6, 7], [2.6, 3.4], [3.6, 0.6], [5, 3.4], [7.2, 5]], RAMP.gold).polyShade([[9.8, 4.6], [11.4, 2.8], [11.4, 0.4], [13, 3], [12, 6.4]], RAMP.gold).thin(5.4, 6, 8, 4.6, C.white);
    for (const [r, c] of [[4.8, C.white], [6.6, C.yellow]] as const) for (let a = -0.8; a <= 0.8; a += 0.06) p.spot(8.8 + Math.cos(a) * r, 9 + Math.sin(a) * r * 1.1, c);
  },
  ab_b_slam_evo: (p) => {
    p.ring(8, 9, 7.5, 1, C.brown).ring(8, 9, 5, 1, C.orange).ring(8, 9, 2.5, 1, C.yellow);
    p.line(8, 1, 8, 6, C.lgray).rect(6, 1, 5, 2, C.dgray);
  },
  ab_b_titan_evo: (p) => {
    p.ring(8, 8.5, 7.5, 1.5, C.gold);
    p.sphere(8, 9, 5, 5, RAMP.red).rect(5, 9, 7, 1, C.black).px(10, 9, C.yellow);
    p.line(4, 6, 2, 1, C.gold).px(2, 1, C.white).line(12, 6, 14, 1, C.gold).px(14, 1, C.white);
  },
  ab_i_fireball_evo: (p) => {
    p.ring(8, 8, 7, 1, C.gold);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      p.line(8 + Math.cos(a) * 5, 8 + Math.sin(a) * 5, 8 + Math.cos(a) * 7, 8 + Math.sin(a) * 7, C.yellow);
    }
    p.sphere(8, 8, 4, 4, [C.orange, C.gold, C.yellow, C.white]).px(7, 7, C.white);
  },
  ab_i_ring_evo: (p) => {
    p.ring(8, 8, 7, 1.5, C.orange).ring(8, 8, 5, 1, C.gold);
    p.polyShade([[5, 4], [11, 4], [11, 8], [8, 12], [5, 8]], RAMP.blue).px(7, 5, C.white);
  },
  ab_i_inferno_evo: (p) => {
    // Kataklizm: trzy meteory z ognistymi ogonami, pod nimi rozlana lawa.
    p.sphere(8, 14, 7.8, 2, [C.dred, C.rust, C.rust, C.orange]).sphere(7, 13.8, 4.4, 0.9, [C.orange, C.gold, C.gold, C.yellow]);
    for (const [x, y, r] of [[13, 4.4, 1.7], [4, 5.4, 1.7], [9.4, 9.4, 2.6]] as const) {
      const u = 0.6, v = -0.8, at = (k: number, s: number): [number, number] => [x - u * k * r - v * s * r, y + v * k * r + u * s * r];
      p.poly([at(0, 1), at(1.6, 1.2), at(3.8, 0.4), at(2.4, 0.1), at(3.2, -0.8), at(1.6, -1.1), at(0, -1)], C.orange).poly([at(0, 0.6), at(1.4, 0.6), at(2.6, 0.1), at(1.4, -0.6), at(0, -0.6)], C.yellow);
      p.sphere(x, y, r, r, [C.black, C.ddbrown, C.dbrown, C.brown]).spot(x - 0.3 * r, y + 0.3 * r, C.orange).spot(x + 0.3 * r, y - 0.2 * r, C.gold);
    }
  },
  ab_m_raise_evo: (p) => {
    for (const [x, y] of [[3, 8], [8, 5], [13, 8], [6, 12], [11, 12]] as const) {
      p.sphere(x, y, 2.2, 2.2, [C.slate, C.lavender, C.lgray, C.white]).px(x, y, C.lime);
    }
    p.ring(8, 9, 7.5, 1, C.pink);
  },
  ab_m_curse_evo: (p) => {
    // Przeklęta ziemia: to samo bagno zatrute fioletem, w środek uderza piorun.
    bog(p, [C.black, C.navy, C.plum, C.pink], C.lime);
    p.poly([[10.6, 0.4], [14, 0.4], [12, 4], [14.4, 4], [9.4, 11.4], [10.8, 6], [8.6, 6]], C.gold).poly([[11.2, 0.4], [12.6, 0.4], [10.8, 4.8], [12.8, 4.8], [10.2, 9], [11.4, 5.4], [9.6, 5.4]], C.yellow);
  },
  ab_m_legion_evo: (p) => {
    // Legion: sześć klinów (złote i różowe) symetrycznie wokół czaszki z koroną, oczy po obu stronach osi.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + Math.PI / 6, c = Math.cos(a), s = Math.sin(a);
      p.poly([[8 + c * 3 - s * 1.2, 8 + s * 3 + c * 1.2], [8 + c * 7.3, 8 + s * 7.3], [8 + c * 3 + s * 1.2, 8 + s * 3 - c * 1.2]], i % 2 ? C.pink : C.gold);
    }
    p.sphere(8, 8.5, 3.5, 3.3, [C.slate, C.lavender, C.lgray, C.white]);
    p.rect(5.67, 8, 1.33, 1.33, C.lime).rect(9, 8, 1.33, 1.33, C.lime);
    p.poly([[4.5, 5], [5.5, 2.5], [7, 4], [8, 1.8], [9, 4], [10.5, 2.5], [11.5, 5]], C.gold);
  },
};
