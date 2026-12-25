import { Painter, HI } from './painter';
import { C } from '../core/palette';
import { cap, clip, cut, ell, join, poly, type Shape } from './shapes';

/**
 * Wspólne części komiksowych postaci (heroes.ts, monsters.ts, bosses.ts): rampy [cień, baza, światło], oczy, nogi, płótno modelu.
 * Zasady: wielka głowa, wyraźne oczy, przesadzona broń, światło z lewej-góry, każda część z własnym konturem. Model patrzy w prawo.
 */
export type R3 = readonly [number, number, number];
export const GREEN: R3 = [C.dgreen, C.green, C.lime], SKIN: R3 = [C.skin, C.peach, C.cream], RED: R3 = [C.dred, C.red, C.salmon], STEEL: R3 = [C.lavender, C.lgray, C.white];
export const IRON: R3 = [C.slate, C.dgray, C.lavender], WOOD: R3 = [C.dbrown, C.brown, C.clay], GOLD: R3 = [C.orange, C.gold, C.yellow], BONE: R3 = [C.tan, C.cream, C.white];
export const HAIR: R3 = [C.rust, C.clay, C.gold], LEATHER: R3 = [C.ddbrown, C.dbrown, C.brown], PURPLE: R3 = [C.plum, C.pink, C.salmon], ROCK: R3 = [C.dgray, C.lavender, C.lgray];
export const FIRE: R3 = [C.red, C.orange, C.gold], NIGHT: R3 = [C.navy, C.plum, C.pink], DARK: R3 = [C.navy, C.slate, C.dgray], BLUE: R3 = [C.dblue, C.blue, C.cyan];
export const WHITE: R3 = [C.lgray, C.white, C.white], MOSS: R3 = [C.teal, C.dgreen, C.green], GINGER: R3 = [C.rust, C.orange, C.gold], ICE: R3 = [C.blue, C.cyan, C.white];

/** Pomniejszenie modeli (rysowane są z zapasem na detale); bossowie trochę większe. */
const SMALL = 0.88;
export const BOSS = 0.92;
export const model = (w: number, h: number, k = SMALL): Painter => new Painter(w, h, HI, k);

/** Podskok tułowia w kroku i kołysanie (peleryna, włosy) dla klatek chodu 0-3. */
export const bob = (f: number, a = 0.8): number => (f % 2 ? -a : 0);
export const sway = (f: number, a = 0.7): number => [0, a, 0, -a][f];

/** Pierścień (aureola, obręcz): elipsa z wyciętym środkiem. */
export const hoop = (cx: number, cy: number, rx: number, ry: number, w: number): Shape => cut(ell(cx, cy, rx, ry), ell(cx, cy, rx - w, Math.max(0.2, ry - w * 0.8)));

/** Oko bohatera: pionowy owal z odblaskiem. */
export function eye2(p: Painter, x: number, y: number, col: number, k = 1): void {
  p.flat(ell(x, y, 0.95 * k, 1.6 * k), C.black);
  p.flat(ell(x + 0.1, y + 0.7 * k, 0.6 * k, 0.65 * k), col);
  p.flat(ell(x - 0.25 * k, y - 0.7 * k, 0.45 * k, 0.5 * k), C.white);
}

/** Oko potwora: białko z konturem, źrenica przesunięta o `look`, gniewna brew (`brow` = nachylenie do środka twarzy, 0 = brak). */
export function eyeB(p: Painter, x: number, y: number, rx: number, ry: number, look: number, brow: number, white: number = C.white, pupil: number = C.black): void {
  const e = ell(x, y, rx, ry);
  p.cel(e, [white === C.white ? C.lgray : white, white, white], rx > 2 ? 0.6 : 0, 0);
  p.flat(clip(ell(x + look, y + 0.2, rx * 0.5, ry * 0.6), e), pupil);
  p.flat(ell(x + look - rx * 0.12, y - ry * 0.2, 0.42, 0.42), C.white);
  if (brow) p.stroke(x - rx - 0.2, y - ry * 0.55 - brow, x + rx + 0.2, y - ry * 0.55 + brow, C.black);
}

/** Świecące oko w cieniu kaptura albo hełmu: skośna szczelina ze światłem w środku (`s` = strona twarzy: -1 lewa, 1 prawa). */
export function glowEye(p: Painter, x: number, y: number, s: number, col: number, core: number = C.white, k = 1): void {
  p.flat(poly([[x - s * 1.7 * k, y - 0.1 * k], [x + s * 1.7 * k, y - 1.5 * k], [x + s * 1.5 * k, y + 1 * k], [x - s * 0.8 * k, y + 1.3 * k]]), col);
  p.flat(ell(x + s * 0.3 * k, y, 0.55 * k, 0.55 * k), core);
}

/** Dwie nogi w cyklu chodu: przesunięcia lewej i prawej oraz uniesienie stopy. */
export function legs(p: Painter, f: number, xl: number, xr: number, y: number, r: R3, w = 1.5, h = 2.2): void {
  const [a, b, la, lb] = [[0, 0, 0, 0], [-0.9, 0.9, 0, -0.9], [0, 0, 0, 0], [0.9, -0.9, -0.9, 0]][f];
  p.cel(join(cap(xl + a, y, xl + a, y + h + la, w), ell(xl + a + 0.6, y + h + la + 0.3, w + 0.7, w * 0.85)), r);
  p.cel(join(cap(xr + b, y, xr + b, y + h + lb, w), ell(xr + b + 0.6, y + h + lb + 0.3, w + 0.7, w * 0.85)), r);
}

/** Złota korona: środek dołu (x, y), szerokość `w`, klejnot. */
export function crown(p: Painter, x: number, y: number, w: number, gem: number = C.hotpink): void {
  const h = w * 0.62;
  p.cel(poly([[x - w / 2, y], [x - w * 0.58, y - h], [x - w * 0.24, y - h * 0.5], [x, y - h * 1.2], [x + w * 0.24, y - h * 0.5], [x + w * 0.58, y - h], [x + w / 2, y]]), GOLD, 0.8, 0.6);
  p.flat(ell(x, y - h * 0.34, 0.9, 0.9), gem, true).flat(ell(x - 0.25, y - h * 0.34 - 0.25, 0.3, 0.3), C.white);
}
