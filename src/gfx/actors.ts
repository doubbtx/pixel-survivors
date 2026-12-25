import { C, RAMP } from '../core/palette';
import type { Biome } from '../data/levels';
import { Painter, HI } from './painter';

/**
 * Postacie z klatkami animacji: bohaterowie (chód), wrogowie (pulsowanie, machanie skrzydłami,
 * mruganie, migotanie płomienia, obrót) i boss (oddech, pulsujące kule mocy).
 * Klatka `f` to parametr rysowania — kod gry wybiera ją przez animFrame().
 */

/** Śmierć według materiału (game/render.ts, efekt 'fade'): rozprysk, rozpad na spadające bryły, rozbicie na odłamki; reszta blednie. */
export type DeathStyle = 'fade' | 'splat' | 'crumble' | 'shatter';
export const DEATH_STYLE: Record<string, DeathStyle> = {
  slime: 'splat', goldslime: 'splat', toad: 'splat', toadqueen: 'splat', lurker: 'splat',
  golem: 'crumble', dungeonkeeper: 'crumble', shieldbearer: 'crumble', mimic: 'crumble',
  sentinel: 'shatter', vaultwarden: 'shatter', blinker: 'shatter', splitter: 'shatter', voidprism: 'shatter',
  mirror: 'shatter', shatterknight: 'shatter', spinner: 'shatter',
};

/** Sekwencja klatek i liczba kroków symulacji na klatkę. */
export const ANIM: Record<string, { seq: number[]; speed: number }> = {
  kestra: { seq: [0, 1, 2, 3], speed: 7 },
  borgun: { seq: [0, 1, 2, 3], speed: 8 },
  ignara: { seq: [0, 1, 2, 3], speed: 7 },
  morwen: { seq: [0, 1, 2, 3], speed: 8 },
  vesper: { seq: [0, 1, 2, 3], speed: 6 },
  takezo: { seq: [0, 1, 2, 3], speed: 7 },
  aurel: { seq: [0, 1, 2, 3], speed: 8 },
  angel: { seq: [0, 1, 2, 3], speed: 6 },
  angelbig: { seq: [0, 1, 2, 3], speed: 7 },
  wraith: { seq: [0, 1, 2, 3], speed: 6 },
  wraithbig: { seq: [0, 1, 2, 3], speed: 7 },
  slime: { seq: [0, 1, 2, 3], speed: 9 },
  goldslime: { seq: [0, 1, 2, 3], speed: 5 },
  bat: { seq: [0, 1, 0, 2], speed: 4 },
  golem: { seq: [0, 1, 2, 3], speed: 10 },
  eye: { seq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 1], speed: 6 },
  wisp: { seq: [0, 1, 2, 1], speed: 5 },
  spinner: { seq: [0, 1, 2, 3], speed: 4 },
  cultist: { seq: [0, 2, 0, 3, 0, 2, 0, 1], speed: 9 },
  sentinel: { seq: [0, 1, 2, 3], speed: 10 },
  boss: { seq: [0, 1, 2, 3], speed: 12 },
  mimic: { seq: [0, 1], speed: 8 },
  shieldbearer: { seq: [0, 1, 2, 1], speed: 9 },
  summoner: { seq: [0, 1, 2, 1], speed: 8 },
  kamikaze: { seq: [0, 1], speed: 4 },
  blinker: { seq: [0, 1, 2, 3], speed: 6 },
  weaver: { seq: [0, 1, 2, 3], speed: 6 },
  stag: { seq: [0, 1, 2, 3], speed: 5 },
  boar: { seq: [0, 1, 2, 3], speed: 6 },
  thornling: { seq: [0, 1, 0, 1, 2, 3], speed: 9 },
  toad: { seq: [0, 1, 2, 1, 0, 3], speed: 8 },
  lurker: { seq: [0, 1, 2, 3], speed: 8 },
  salamander: { seq: [0, 1, 2, 3], speed: 6 },
  scorpion: { seq: [0, 1, 2, 3], speed: 7 },
  splitter: { seq: [0, 1, 2, 3], speed: 7 },
  mirror: { seq: [0, 1, 2, 3], speed: 6 },
  boarking: { seq: [0, 1, 2, 3], speed: 7 },
  toadqueen: { seq: [0, 1, 2, 1, 0, 3], speed: 9 },
  sandtyrant: { seq: [0, 1, 2, 3], speed: 8 },
  shatterknight: { seq: [0, 1, 2, 3], speed: 7 },
  voidprism: { seq: [0, 1, 2, 3], speed: 8 },
  vaultwarden: { seq: [0, 1, 2, 3], speed: 11 },
  dungeonkeeper: { seq: [0, 1, 2, 3], speed: 11 },
};

/** Numer klatki dla czasu (kroki symulacji) z przesunięciem `seed`, żeby tłum nie ruszał się synchronicznie. */
export function animFrame(base: string, step: number, seed: number): number {
  const a = ANIM[base.startsWith('boss') ? 'boss' : base.split('~')[0]];
  if (!a) return 0;
  return a.seq[Math.floor((step + seed) / a.speed) % a.seq.length];
}

/** Nogi w cyklu chodu: [x lewej, wysokość lewej, x prawej, wysokość prawej] dla klatek 0-3. */
const STRIDE = [[0, 3, 0, 3], [-1, 3, 1, 2], [0, 3, 0, 3], [1, 2, -1, 3]];

/** Nogi w chodzie (STRIDE): nogawki szerokości `w` od `y` w dół, buty o jednostkę szersze z jasnym czubkiem. */
function legs(p: Painter, f: number, xl: number, xr: number, y: number, w: number, pants: number, boot: number): void {
  const [lx, lh, rx, rh] = STRIDE[f];
  p.rect(xl + lx, y, w, lh, pants).rect(xr + rx, y, w, rh, pants);
  p.rect(xl + lx, y + lh - 1, w + 0.5, 1, boot).rect(xr + rx, y + rh - 1, w + 1, 1, boot);
  p.dot(xl + lx + 0.5, y, darkerOf(pants)).dot(xr + rx + w - 0.5, y + rh - 1, C.lavender);
}

/** Ciemniejszy kolor nogawki (szew przy kolanie). */
const darkerOf = (c: number) => (c === C.dgray ? C.slate : c === C.dbrown ? C.ddbrown : C.black);

/** Odcinek kończyny: zwężający się pas od grubości 2·`w0` do 2·`w1`, cieniowany jak wielokąt. */
export function limb(p: Painter, x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, ramp: readonly number[]): Painter {
  const a = Math.atan2(y1 - y0, x1 - x0) + Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
  return p.polyShade([[x0 - c * w0, y0 - s * w0], [x0 + c * w0, y0 + s * w0], [x1 + c * w1, y1 + s * w1], [x1 - c * w1, y1 - s * w1]], ramp);
}

/** Oko z odblaskiem: górny piksel obrazu biały, dolny w kolorze źrenicy. */
function eyeAt(p: Painter, x: number, y: number, col: number = C.black): void {
  p.dot(x, y, C.white).dot(x, y + 0.5, col).dot(x + 0.5, y + 0.5, col);
}

/** Kestra: łuczniczka w zielonym płaszczu z kapturem, kołczan na plecach, łuk w prawej dłoni. */
function kestra(f: number): Painter {
  const p = new Painter(20, 20, HI);
  const o = f % 2 === 1 ? -1 : 0; // podskok tułowia w kroku
  legs(p, f, 7, 10, 15, 2, C.dbrown, C.ddbrown);
  // Kołczan ze strzałami (lotki czerwone i białe) i pasem przez pierś.
  p.block(2.5, 6.5 + o, 3, 7.5, RAMP.wood);
  p.thin(2.5, 9 + o, 5.5, 9 + o, C.gold).thin(2.5, 12 + o, 5.5, 12 + o, C.gold);
  for (const [x, col] of [[3, C.red], [4, C.white], [5, C.red]] as const) p.thin(x, 4.5 + o, x, 6.5 + o, C.lgray).dot(x, 3.5 + o, col).dot(x, 4 + o, col).dot(x - 0.5, 4 + o, col);
  // Płaszcz z fałdami i jaśniejszym brzegiem.
  p.polyShade([[5.5, 9 + o], [13.5, 9 + o], [14.5, 15.5], [4.5, 15.5]], RAMP.green);
  p.thin(7, 11 + o, 6.3, 15.4, C.dgreen).thin(12.2, 11 + o, 12.8, 15.4, C.dgreen).thin(4.6, 15.4, 14.4, 15.4, C.lime);
  // Skórzana kamizelka, pas z klamrą i pas kołczanu.
  p.sphere(9.5, 12 + o, 2.4, 2.8, RAMP.wood);
  p.thin(5, 9.5 + o, 12, 13.5 + o, C.dbrown);
  p.rect(5.5, 13 + o, 8.5, 1, C.ddbrown).rect(9, 13 + o, 1.5, 1, C.gold).dot(9, 13 + o, C.yellow);
  // Kaptur ze szpicem, cień wokół twarzy.
  p.polyShade([[5, 6 + o], [5.5, 2.5 + o], [8, 4 + o]], RAMP.green);
  p.sphere(9.5, 6.5 + o, 4.6, 4.4, RAMP.green);
  p.thin(7.5, 3.2 + o, 11.5, 2.8 + o, C.lime);
  p.sphere(10.8, 7.6 + o, 3, 2.8, [C.teal, C.teal, C.dgreen, C.dgreen]);
  // Twarz: cieniowana skóra, rude kosmyki, oczy z odblaskiem, usta.
  p.sphere(11, 8 + o, 2.3, 2.1, RAMP.skin);
  p.thin(9, 5.9 + o, 12.8, 6.4 + o, C.rust).dot(9, 6.5 + o, C.rust);
  eyeAt(p, 10, 7.5 + o, C.dgreen);
  eyeAt(p, 12, 7.5 + o, C.dgreen);
  p.dot(11, 9.5 + o, C.brown);
  // Łuk: wygięte ramię z owijką, cięciwa, dłoń.
  for (let y = 2.5; y < 16; y += 0.5) {
    const x = 15.4 + 1.5 * Math.sin((Math.PI * (y - 2.5)) / 13.5);
    p.rect(x, y + o, 1, 0.5, C.brown).dot(x, y + o, C.clay);
  }
  p.thin(15.2, 2.8 + o, 15.2, 15.7 + o, C.lgray);
  p.rect(16.4, 8.5 + o, 1, 1.5, C.dred).dot(15.3, 2.5 + o, C.white).dot(15.3, 15.5 + o, C.white);
  p.sphere(15.6, 10.6 + o, 1.1, 1, RAMP.skin);
  return p.outline();
}

/** Borgun: wojownik w rogatym hełmie i płytowej zbroi, czerwona peleryna, topór w prawej dłoni. */
function borgun(f: number): Painter {
  const p = new Painter(23, 20, HI);
  const o = f % 2 === 1 ? -1 : 0;
  const sway = f === 1 ? -1 : f === 3 ? 1 : 0;
  // Peleryna za plecami.
  p.polyShade([[4, 8 + o], [8.5, 8 + o], [8.5, 18], [2.8 + sway, 18]], RAMP.red);
  p.thin(5, 10 + o, 4 + sway, 17.5, C.dred).thin(6.8, 10 + o, 6.5, 17.5, C.dred);
  legs(p, f, 7, 11, 15, 3, C.dgray, C.ddbrown);
  // Kolczuga pod zbroją (ditherowany splot).
  p.rect(6.5, 13.5 + o, 8.5, 2, C.dgray);
  for (let x = 6.5; x < 15; x += 1) p.dot(x + ((x * 2) % 2 ? 0 : 0.5), 14 + o, C.lavender).dot(x, 15 + o, C.lavender);
  // Napierśnik, tabard z godłem, naramienniki z nitami.
  p.sphere(10.5, 11.5 + o, 5, 4.2, RAMP.stone);
  p.rect(9.5, 9.5 + o, 2, 4.5, C.dred).thin(9.5, 9.5 + o, 9.5, 14 + o, C.gold).thin(11.4, 9.5 + o, 11.4, 14 + o, C.gold);
  p.dot(10.5, 11 + o, C.gold).dot(10, 11.5 + o, C.gold).dot(11, 11.5 + o, C.gold).dot(10.5, 12 + o, C.gold);
  p.sphere(6.2, 9.6 + o, 2.3, 1.8, RAMP.stone).sphere(14.8, 9.6 + o, 2.3, 1.8, RAMP.stone);
  p.dot(5.5, 9.5 + o, C.white).dot(14.2, 9.3 + o, C.white).dot(6.5, 10.6 + o, C.dgray).dot(15.2, 10.6 + o, C.dgray);
  p.rect(6, 13.3 + o, 9.5, 1, C.dbrown).rect(10, 13.3 + o, 1.5, 1, C.gold).dot(10, 13.3 + o, C.yellow);
  // Broda.
  p.polyShade([[8.5, 8.5 + o], [12.5, 8.5 + o], [12.2, 10.5 + o], [10.5, 11.8 + o], [8.8, 10.5 + o]], [C.dbrown, C.rust, C.clay, C.tan]);
  p.thin(9.6, 9 + o, 9.8, 10.8 + o, C.rust).thin(11.4, 9 + o, 11.2, 10.8 + o, C.rust);
  // Rogi (zakrzywione, kościane).
  p.polyShade([[7.6, 5.5 + o], [5.2, 3.6 + o], [4.4, 0.6 + o], [6.3, 2.4 + o], [8.6, 4.2 + o]], RAMP.bone);
  p.polyShade([[13.4, 5.5 + o], [15.8, 3.6 + o], [16.6, 0.6 + o], [14.7, 2.4 + o], [12.4, 4.2 + o]], RAMP.bone);
  // Hełm: wizjer z żarzącymi się oczami, nosal, krawędź.
  p.sphere(10.5, 6 + o, 4.3, 4, RAMP.stone);
  p.rect(8.3, 6.5 + o, 4.5, 1, C.black);
  p.dot(9.3, 6.5 + o, C.hotpink).dot(11.5, 6.5 + o, C.hotpink).dot(9.3, 7 + o, C.dred).dot(11.5, 7 + o, C.dred);
  p.thin(10.5, 3.6 + o, 10.5, 8.4 + o, C.dgray).thin(6.6, 8 + o, 14.4, 8 + o, C.lavender);
  p.dot(8.5, 4 + o, C.white).dot(9, 3.5 + o, C.white);
  // Topór: stylisko z owijką, ostrze z wyostrzoną krawędzią, rękawica.
  p.line(17, 3.5 + o, 17, 18.5 + o, C.brown).thin(16.9, 4 + o, 16.9, 18 + o, C.clay);
  for (let y = 12; y < 15; y += 1) p.thin(17, y + o, 17.9, y + 0.5 + o, C.ddbrown);
  p.polyShade([[17.5, 2.5 + o], [21.4, 0.8 + o], [22.2, 5.5 + o], [21.4, 10.2 + o], [17.5, 8.5 + o]], RAMP.stone);
  p.thin(21.8, 1.4 + o, 22.1, 9.6 + o, C.white).thin(17.6, 3 + o, 17.6, 8 + o, C.dgray);
  p.dot(19, 5.5 + o, C.dgray).dot(19.5, 5.5 + o, C.dgray);
  p.sphere(16.6, 11 + o, 1.4, 1.2, RAMP.stone);
  return p.outline();
}

/** Ignara: czarodziejka ognia w czerwonej szacie ze złotym haftem, rude włosy, kostur z kulą ognia. */
function ignara(f: number): Painter {
  const p = new Painter(20, 21, HI);
  const o = f % 2 === 1 ? -1 : 0;
  const glow = f % 2 === 0 ? C.yellow : C.gold;
  legs(p, f, 7, 10, 16, 2, C.ddbrown, C.black);
  // Szata z haftem na środku i przy rąbku.
  p.polyShade([[5, 9.5 + o], [14, 9.5 + o], [15.5, 17.5], [3.5, 17.5]], RAMP.red);
  p.thin(9.5, 10 + o, 9.5, 17.4, C.gold).thin(3.6, 17.2, 15.4, 17.2, C.gold);
  for (const x of [5.5, 7.5, 11.5, 13.5]) p.dot(x, 16.5, C.gold);
  p.thin(7.2, 12 + o, 6.5, 17, C.dred).thin(11.8, 12 + o, 12.5, 17, C.dred);
  // Rękawy i szarfa z klejnotem.
  p.sphere(5.6, 12 + o, 1.6, 2, RAMP.red).sphere(13.6, 11.6 + o, 1.6, 1.8, RAMP.red);
  p.rect(6, 12.5 + o, 7, 1, C.dbrown).dot(9.5, 12.5 + o, C.yellow).dot(10, 12.5 + o, C.gold);
  // Kaptur ze szpicem.
  p.polyShade([[6, 5.5 + o], [8.6, 0.4 + o], [10.6, 4 + o]], RAMP.red);
  p.sphere(9.5, 7.5 + o, 4, 4, RAMP.red);
  p.sphere(10.2, 8.4 + o, 2.9, 2.6, [C.dred, C.dred, C.ddbrown, C.ddbrown]);
  // Rude włosy spod kaptura.
  p.polyShade([[6.4, 6 + o], [8.6, 5.6 + o], [8, 8 + o], [7.2, 11 + o], [6, 10 + o]], [C.rust, C.orange, C.gold, C.yellow]);
  p.thin(8.4, 6.6 + o, 12.6, 6.6 + o, C.orange).thin(8.4, 6.2 + o, 12.4, 6.1 + o, C.gold);
  p.thin(6.6, 7 + o, 5.8, 11 + o, C.orange);
  // Twarz.
  p.sphere(10.4, 8.4 + o, 2.2, 2, RAMP.skin);
  eyeAt(p, 9.5, 8 + o, C.rust);
  eyeAt(p, 11.5, 8 + o, C.rust);
  p.dot(10.5, 9.8 + o, C.dred);
  // Kostur z pazurem i kulą ognia; płomień migocze między klatkami.
  p.line(16.5, 5 + o, 16.5, 19.5 + o, C.dbrown).thin(16.3, 5.5 + o, 16.3, 19 + o, C.brown);
  p.thin(15.2, 4.8 + o, 16.5, 3.8 + o, C.gold).thin(17.8, 4.8 + o, 16.5, 3.8 + o, C.gold);
  p.sphere(16.5, 2.8 + o, 1.9, 1.9, RAMP.fire).dot(16, 2.3 + o, C.white).dot(16.5, 2.8 + o, glow);
  p.dot(16.5, 0.3 + o, f % 2 ? C.yellow : C.orange).dot(15.5, 0.8 + o, f % 2 ? C.orange : C.yellow).dot(17.5, 0.6 + o, C.gold);
  p.sphere(14.8, 11.6 + o, 1, 0.9, RAMP.skin);
  return p.outline();
}

/** Morwen: przywoływaczka w fioletowej, postrzępionej szacie, twarz w cieniu z zielonymi oczami, kostur z czaszką. */
function morwen(f: number): Painter {
  const p = new Painter(20, 21, HI);
  const o = f % 2 === 1 ? -1 : 0;
  legs(p, f, 7, 10, 16, 2, C.black, C.navy);
  // Szata z postrzępionym dołem i runami.
  p.polyShade([[5, 9.5 + o], [14, 9.5 + o], [15.5, 17.5], [3.5, 17.5]], RAMP.purple);
  for (let x = 4; x < 15.5; x += 1.5) p.dot(x, 17, C.black).dot(x + 0.5, 17, C.black).dot(x, 16.5, C.plum);
  p.thin(7, 12 + o, 6.4, 16.5, C.plum).thin(12, 12 + o, 12.6, 16.5, C.plum);
  p.dot(7, 14.5 + o, C.lime).dot(12, 14.5 + o, C.lime).dot(9.5, 15.5 + o, C.lime).dot(9.5, 15 + o, C.green);
  // Kołnierz, pas z kością i zielonym klejnotem.
  p.sphere(9.5, 10 + o, 4.2, 1.4, [C.black, C.navy, C.plum, C.plum]);
  p.rect(6, 12.5 + o, 7, 1, C.ddbrown).rect(9, 12.5 + o, 1.5, 1, C.lime).dot(9, 12.5 + o, C.white);
  // Kaptur z daszkiem i cień twarzy.
  p.polyShade([[7, 5 + o], [9.5, 2.2 + o], [12, 5 + o]], RAMP.purple);
  p.sphere(9.5, 7.5 + o, 4, 4, RAMP.purple);
  p.sphere(9.6, 8.2 + o, 2.7, 2.5, [C.black, C.black, C.navy, C.navy]);
  // Świecące oczy z poświatą.
  for (const x of [8.3, 10.8]) p.dot(x, 8 + o, C.white).dot(x + 0.5, 8 + o, C.lime).dot(x, 8.5 + o, C.lime).dot(x - 0.5, 8 + o, C.green).dot(x + 1, 8.5 + o, C.green);
  // Kostur z czaszką i płomieniem duszy.
  p.line(16, 5 + o, 16, 19 + o, C.ddbrown).thin(15.8, 5.5 + o, 15.8, 18.5 + o, C.dbrown);
  p.sphere(16, 3.2 + o, 2, 1.9, RAMP.bone);
  p.dot(15.2, 3 + o, C.black).dot(15.5, 3 + o, C.black).dot(16.5, 3 + o, C.black).dot(16.8, 3 + o, C.black).dot(16, 4 + o, C.dgray);
  p.thin(15.2, 4.6 + o, 16.8, 4.6 + o, C.lgray);
  p.dot(16, 0 + o, f % 2 ? C.lime : C.green).dot(15.5, 0.8 + o, C.green).dot(16.5, 0.6 + o, C.lime).dot(16, 0.5 + o, C.white);
  p.sphere(14.6, 11.6 + o, 1, 0.9, [C.slate, C.dgray, C.lavender, C.lgray]);
  return p.outline();
}

/** Duch-sługa (mały) i wojownik Armii umarłych (duży): blada zjawa z postrzępionym ogonem i świecącymi oczami. */
function wraithOf(f: number, big: boolean): Painter {
  const s = big ? 1.5 : 1;
  const w = Math.round(14 * s), h = Math.round(16 * s);
  const p = new Painter(w, h, HI);
  const cx = w / 2, sway = [0, 1, 0, -1][f] * s;
  const pale = [C.slate, C.lavender, C.lgray, C.white];
  // Postrzępiony całun z trzema językami, falującymi z klatką.
  p.polyShade([[cx - 4.4 * s, 6 * s], [cx + 4.4 * s, 6 * s], [cx + 3.4 * s + sway, 15 * s], [cx + 1.6 * s + sway, 12.6 * s], [cx + sway * 0.5, 15.6 * s], [cx - 1.6 * s + sway, 12.6 * s], [cx - 3.4 * s + sway, 15 * s]], pale);
  p.thin(cx - 1.6 * s, 9 * s, cx - 1.6 * s + sway, 12.2 * s, C.lavender).thin(cx + 1.6 * s, 9 * s, cx + 1.6 * s + sway, 12.2 * s, C.slate);
  p.thin(cx - 3.6 * s, 7 * s, cx - 2.8 * s + sway, 13.6 * s, C.white);
  // Rozwiane rękawy ze szponami.
  for (const d of [-1, 1]) {
    const tip: [number, number] = [cx + d * 6.4 * s, 10.4 * s - d * sway];
    p.polyShade([[cx + d * 3.6 * s, 6.4 * s], [cx + d * 4.6 * s, 9 * s], tip], pale);
    p.thin(tip[0], tip[1], tip[0] + d * 0.6 * s, tip[1] + 1.2 * s, C.lgray).thin(tip[0], tip[1], tip[0] - d * 0.2 * s, tip[1] + 1.4 * s, C.lgray);
  }
  // Kaptur ze szpicem i jasną krawędzią; twarz w głębokim cieniu.
  p.polyShade([[cx, 0.6 * s], [cx + 4.6 * s, 4.6 * s], [cx + 4 * s, 9 * s], [cx - 4 * s, 9 * s], [cx - 4.6 * s, 4.6 * s]], pale);
  p.thin(cx - 4.2 * s, 4.6 * s, cx - 0.4 * s, 1 * s, C.white);
  p.sphere(cx, 6 * s, 2.9 * s, 2.6 * s, [C.black, C.navy, C.navy, C.slate]);
  // Świecące oczy z poświatą (mrugają w klatce 2).
  const eye = f === 2 ? C.green : C.lime;
  for (const ex of [cx - 1.3 * s, cx + 1.1 * s]) p.rect(ex - 0.4 * s, 5.6 * s, 0.9 * s, 0.7 * s, eye).dot(ex, 5.6 * s, C.white);
  // Łańcuch z kajdanem na szyi.
  for (let k = 0; k < 4; k++) p.ring(cx - 2.4 * s + k * 1.6 * s, 9.6 * s + (k % 2) * 0.4, 0.6 * s, 0.3, C.dgray);
  if (big) {
    p.polyShade([[cx - 3.4 * s, 2.4 * s], [cx - 2.4 * s, 0.4], [cx - 1, 1.4 * s], [cx, 0], [cx + 1, 1.4 * s], [cx + 2.4 * s, 0.4], [cx + 3.4 * s, 2.4 * s], [cx, 3.2 * s]], RAMP.gold); // korona
    p.dot(cx, 1.8 * s, C.hotpink);
    p.line(w - 3, 4 * s, w - 3, h - 3, C.lgray).thin(w - 2.6, 4 * s, w - 2.6, h - 3.5, C.white).rect(w - 4, h - 4, 3, 0.5, C.gold).dot(w - 3, 4 * s - 1, C.white); // miecz
  }
  return p.outline(C.plum);
}
const wraith = (f: number) => wraithOf(f, false);
const wraithbig = (f: number) => wraithOf(f, true);

/** Vesper: skrytobójczyni w ciemnej kurtce i kapturze, czerwony szal i maska, sztylet w każdej dłoni. */
function vesper(f: number): Painter {
  const p = new Painter(20, 20, HI);
  const o = f % 2 === 1 ? -1 : 0;
  const flow = [0, 1, 0, -1][f];
  legs(p, f, 7, 10, 15, 2, C.black, C.slate);
  // Powiewający szal z frędzlami.
  p.polyShade([[5, 8 + o], [2 + flow, 10.5 + o], [1 + flow, 13 + o], [6, 11 + o]], RAMP.red);
  p.dot(1 + flow, 13.5 + o, C.red).dot(2 + flow, 13.3 + o, C.red).dot(1.5 + flow, 14 + o, C.dred);
  // Kurtka z pasami i pasem na noże.
  p.sphere(9.5, 12 + o, 4.2, 4, RAMP.night);
  p.thin(6.5, 10 + o, 12.5, 14 + o, C.slate).thin(12.5, 10 + o, 6.5, 14 + o, C.navy);
  p.rect(6, 13 + o, 8, 1, C.dbrown);
  for (const x of [7.5, 9.5, 11.5]) p.thin(x, 12.8 + o, x, 14.4 + o, C.lgray).dot(x, 12.8 + o, C.white);
  // Kaptur, wąski pas twarzy z oczami, maska.
  p.sphere(9.5, 7 + o, 4.2, 4.2, RAMP.night);
  p.thin(7, 3.5 + o, 11, 3.2 + o, C.slate);
  p.rect(8, 6 + o, 4, 2, C.tan).thin(8, 6 + o, 12, 6 + o, C.peach);
  eyeAt(p, 8.8, 6.5 + o, C.dred);
  eyeAt(p, 10.8, 6.5 + o, C.dred);
  p.rect(7.8, 8 + o, 4.5, 1.5, C.dred).thin(7.8, 8 + o, 12.3, 8 + o, C.red);
  // Sztylety: ostrza z połyskiem, jelce, dłonie.
  p.thin(3.2, 12.5 + o, 4.4, 8.5 + o, C.lgray).thin(3.6, 12.5 + o, 4.8, 8.6 + o, C.white).dot(4.6, 8.2 + o, C.white);
  p.rect(2.6, 12.6 + o, 2, 0.5, C.gold).rect(3, 13 + o, 1, 1, C.dbrown);
  p.thin(15.2, 9.8 + o, 17.4, 5.8 + o, C.lgray).thin(15.6, 9.9 + o, 17.8, 5.9 + o, C.white).dot(17.8, 5.4 + o, C.white);
  p.rect(14.6, 10 + o, 1.5, 0.5, C.gold).dot(15, 10.5 + o, C.dbrown);
  p.sphere(14.4, 10.4 + o, 0.9, 0.8, RAMP.skin).sphere(4.6, 12.4 + o, 0.8, 0.8, RAMP.skin);
  return p.outline();
}

/** Aurel: kapłan w białej szacie ze złotą stułą, siwy z brodą, aureola, kostur ze słońcem. */
function aurel(f: number): Painter {
  const p = new Painter(20, 22, HI);
  const o = f % 2 === 1 ? -1 : 0;
  const glow = f % 2 === 0 ? C.yellow : C.white;
  legs(p, f, 7, 10, 17, 2, C.dbrown, C.brown);
  // Szata z fałdami.
  p.polyShade([[5, 10 + o], [14, 10 + o], [15.5, 19], [3.5, 19]], RAMP.bone);
  p.thin(6.8, 12 + o, 6, 18.8, C.lgray).thin(12.2, 12 + o, 13, 18.8, C.lgray).thin(9.5, 15 + o, 9.5, 18.8, C.lavender);
  // Stuła z krzyżami, złoty pas.
  p.line(8, 10 + o, 7, 18.5, C.gold).line(11, 10 + o, 12, 18.5, C.gold);
  for (const [x, y] of [[7.5, 15], [11.5, 15]] as const) p.dot(x, y + o, C.yellow).dot(x, y - 0.5 + o, C.yellow).dot(x - 0.5, y - 0.25 + o, C.yellow).dot(x + 0.5, y - 0.25 + o, C.yellow);
  p.rect(6, 13 + o, 8, 1, C.gold).thin(6, 13 + o, 14, 13 + o, C.yellow);
  // Głowa: siwe włosy, broda, oczy.
  p.sphere(9.5, 8 + o, 3.6, 3.6, RAMP.skin);
  p.polyShade([[6.2, 7.5 + o], [6.8, 5 + o], [12.2, 5 + o], [12.8, 7.5 + o], [12, 6.2 + o], [7, 6.2 + o]], [C.lavender, C.lgray, C.cream, C.white]);
  p.polyShade([[7.6, 9.6 + o], [11.4, 9.6 + o], [11, 11.6 + o], [9.5, 12.4 + o], [8, 11.6 + o]], [C.lavender, C.lgray, C.cream, C.white]);
  eyeAt(p, 8.3, 8 + o, C.blue);
  eyeAt(p, 10.8, 8 + o, C.blue);
  p.dot(9.5, 9.2 + o, C.skin);
  // Aureola (elipsa świetlnych punktów).
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 10) p.dot(9.5 + Math.cos(a) * 3.6, 2.2 + o + Math.sin(a) * 0.9, Math.sin(a) > 0 ? C.gold : glow);
  // Kostur ze słońcem: promienie, złota tarcza, jasny środek.
  p.line(17, 5 + o, 17, 20.5 + o, C.brown).thin(16.8, 5.5 + o, 16.8, 20 + o, C.clay);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; p.thin(17 + Math.cos(a) * 1.8, 3 + o + Math.sin(a) * 1.8, 17 + Math.cos(a) * 2.8, 3 + o + Math.sin(a) * 2.8, k % 2 ? C.yellow : C.gold); }
  p.disc(17, 3 + o, 1.7, C.gold).dot(16.5, 2.5 + o, C.white).dot(17, 3 + o, glow);
  p.sphere(15.5, 12.4 + o, 1, 0.9, RAMP.skin);
  return p.outline();
}

/** Świetlisty strażnik (Aurel): biała postać ze skrzydłami z piór i aureolą; duży = Anielski zastęp, z mieczem. */
function angelOf(f: number, big: boolean): Painter {
  const s = big ? 1.5 : 1;
  const w = Math.round(16 * s), h = Math.round(16 * s);
  const p = new Painter(w, h, HI);
  const cx = w / 2, flap = [0, 1, 2, 1][f] * s;
  // Skrzydła: wachlarz osobnych lotek (każda cieniowana), na nich zaokrąglone pokrywy przy barku ze złotą krawędzią.
  for (const d of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const bx = cx + d * (2.8 + k * 0.5) * s, by = (6.6 + k * 1) * s;
      const tip: [number, number] = [cx + d * (7.6 - k * 0.5) * s, (2.6 + k * 2) * s - flap * (1 - k * 0.2)];
      p.polyShade([[bx - 0.9 * s, by], [bx + 0.9 * s, by], tip], k % 2 ? [C.lavender, C.lgray, C.white, C.white] : RAMP.bone);
    }
    p.sphere(cx + d * 4 * s, 7 * s - flap / 3, 2.2 * s, 1.6 * s, RAMP.bone);
    p.thin(cx + d * 2.2 * s, 8 * s, cx + d * 5.8 * s, 7.4 * s - flap / 3, C.gold);
  }
  // Szata ze złotym brzegiem.
  p.polyShade([[cx - 3 * s, 8 * s], [cx + 3 * s, 8 * s], [cx + 2.4 * s, 15 * s], [cx - 2.4 * s, 15 * s]], RAMP.bone);
  p.thin(cx - 2.4 * s, 14.6 * s, cx + 2.4 * s, 14.6 * s, C.gold).thin(cx, 9 * s, cx, 14.5 * s, C.yellow);
  p.sphere(cx, 5.5 * s, 2.8 * s, 2.8 * s, [C.tan, C.peach, C.peach, C.cream]);
  p.polyShade([[cx - 2.8 * s, 5 * s], [cx - 2 * s, 2.8 * s], [cx + 2 * s, 2.8 * s], [cx + 2.8 * s, 5 * s], [cx, 3.8 * s]], [C.orange, C.gold, C.yellow, C.cream]); // złote włosy
  eyeAt(p, cx - 1.2 * s, 5.5 * s, C.blue);
  eyeAt(p, cx + 0.8 * s, 5.5 * s, C.blue);
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) p.dot(cx + Math.cos(a) * 2.6 * s, 1.2 * s + Math.sin(a) * 0.6, f % 2 ? C.yellow : C.gold); // aureola
  if (big) {
    p.line(w - 3, 4 * s, w - 3, h - 4, C.lgray).thin(w - 2.6, 4 * s, w - 2.6, h - 4.5, C.white).dot(w - 3, 4 * s - 1, C.white); // miecz
    p.rect(w - 4.5, h - 4, 4, 1, C.gold).rect(w - 3, h - 3, 1, 2, C.brown);
  }
  return p.outline(C.gold);
}
const angel = (f: number) => angelOf(f, false);
const angelbig = (f: number) => angelOf(f, true);

/** Szlam w kolorach rampy (zielony zwykły, złoty — rzadki Złoty szlam): galareta z bąbelkami, odblaskiem i kroplą. */
function slimeOf(f: number, ramp: readonly number[], mouth: number, deco?: (p: Painter, cy: number, ry: number) => void): Painter {
  const p = new Painter(20, 17, HI);
  const rx = 7 + [0, 0.8, 0, -0.5][f], ry = 5.6 + [0, -0.8, 0, 0.6][f];
  const cy = 15 - ry;
  p.sphere(10, cy, rx, ry, ramp);
  // Ciemniejsza podstawa i kapiąca kropla.
  p.thin(10 - rx * 0.8, 14.6, 10 + rx * 0.8, 14.6, ramp[0]).sphere(14.5, 15.4, 0.8, 0.9, ramp);
  // Bąbelki w środku.
  for (const [x, y, r] of [[13.6, cy + 1.2, 0.7], [6.4, cy + 2.4, 0.5], [12, cy + 3, 0.45]] as const) p.ring(x, y, r + 0.5, 0.5, ramp[3]).dot(x - 0.3, y - 0.3, C.white);
  // Podłużny odblask u góry.
  p.thin(6.5, cy - ry * 0.55, 8.5, cy - ry * 0.75, C.white).dot(6.2, cy - ry * 0.35, C.white).dot(9.5, cy - ry * 0.8, ramp[3]);
  // Oczy z białkami i usta.
  const ey = cy - 0.6;
  for (const ex of [7.2, 12.2]) p.rect(ex, ey, 1.5, 2, C.white).rect(ex + 0.5, ey + 0.5, 1, 1.5, C.black).dot(ex + 0.5, ey + 0.5, C.white);
  p.rect(9.2, ey + 3, 2.5, 0.5, mouth).dot(9, ey + 2.5, mouth).dot(11.7, ey + 2.5, mouth);
  deco?.(p, cy, ry);
  return p.outline();
}

const slime = (f: number) => slimeOf(f, [C.dgreen, C.green, C.lime, C.lime], C.teal);
const goldslime = (f: number) => slimeOf(f, [C.dbrown, C.orange, C.gold, C.yellow], C.dbrown);

/** Nietoperz: błoniaste skrzydła z kośćmi palców, futrzane ciało, uszy, kły i żarzące się oczy. */
function bat(f: number, deco?: Deco): Painter {
  const p = new Painter(23, 17, HI);
  const lift = [0, -3, 2][f];
  const wing: [number, number][] = [[9, 7], [2, 3 + lift], [3, 7 + lift / 2], [1, 11 + lift], [4, 10], [5, 12.5], [7, 11]];
  const mirror = (pts: [number, number][]) => pts.map(([x, y]) => [22 - x, y] as [number, number]);
  p.polyShade(wing, [C.navy, C.plum, C.plum, C.pink]).polyShade(mirror(wing), [C.navy, C.plum, C.plum, C.pink]);
  // Kości palców w skrzydłach.
  for (const [x, y] of [[2, 3 + lift], [3, 7 + lift / 2], [1, 11 + lift], [5, 12.5]] as const) p.thin(8.5, 7.5, x, y, C.pink).thin(13.5, 7.5, 22 - x, y, C.pink);
  const by = f === 1 ? 1 : 0;
  // Uszy z różowym środkiem.
  p.polyShade([[8.6, 7.5 + by], [8.6, 2.8 + by], [11, 6 + by]], RAMP.purple).polyShade([[13.4, 7.5 + by], [13.4, 2.8 + by], [11, 6 + by]], RAMP.purple);
  p.thin(9.1, 4 + by, 9.6, 6 + by, C.salmon).thin(12.9, 4 + by, 12.4, 6 + by, C.salmon);
  p.sphere(11, 9 + by, 3.6, 3.6, RAMP.purple);
  for (const x of [9.5, 10.5, 11.5, 12.5]) p.dot(x, 11.8 + by, C.plum); // futro
  // Oczy z poświatą i kły.
  for (const ex of [9.6, 11.8]) p.dot(ex, 8.6 + by, C.white).dot(ex + 0.5, 8.6 + by, C.hotpink).dot(ex, 9.1 + by, C.hotpink).dot(ex + 0.5, 9.1 + by, C.dred);
  p.dot(10, 10.8 + by, C.white).dot(10, 11.3 + by, C.white).dot(12, 10.8 + by, C.white).dot(12, 11.3 + by, C.white);
  deco?.(p, f);
  return p.outline();
}

/** Golem: chodząca skała — bryły na masywnych nogach, pięści na zmianę do przodu, płyty na piersi, mech i świecący rdzeń (4 klatki). */
function golem(f: number, deco?: Deco): Painter {
  const p = new Painter(25, 25, HI);
  const bob = f % 2 === 1 ? -1 : 0;
  const swing = [0, 1, 0, -1][f];
  const [ll, rl] = [[5, 4], [5, 5], [4, 5], [5, 5]][f];
  const dark = [C.navy, C.slate, C.dgray, C.lavender];
  // Nogi-głazy wchodzące pod tułów, stopy szersze od nóg.
  for (const [x, l] of [[9.4, ll], [15.6, rl]] as const) {
    p.polyShade([[x - 2.4, 15.6], [x + 2.4, 15.6], [x + 2, 17.6 + l], [x - 2, 17.6 + l]], dark);
    p.polyShade([[x - 2.6, 16.4 + l], [x + 2, 16.2 + l], [x + 3, 18.4 + l], [x - 3.2, 18.4 + l]], RAMP.stone);
    p.thin(x - 0.8, 17.4 + l, x - 0.8, 18.2 + l, C.slate).thin(x + 0.9, 17.4 + l, x + 0.9, 18.2 + l, C.slate);
  }
  // Ramiona: bark-głaz i cięższa pięść z palcami.
  for (const [s, o] of [[-1, swing + bob], [1, bob - swing]] as const) {
    const x = 12.5 + s * 8;
    p.polyShade([[x - 2, 11 + o], [x + 2, 11 + o], [x + 1.8, 15 + o], [x - 1.8, 15 + o]], dark);
    p.polyShade([[x - 2.8, 14.4 + o], [x + 2.4, 14 + o], [x + 3, 17.4 + o], [x + 1.6, 19 + o], [x - 2, 19 + o], [x - 3.2, 17.2 + o]], RAMP.stone);
    p.thin(x - 0.9, 17 + o, x - 0.9, 18.8 + o, C.slate).thin(x + 0.9, 17 + o, x + 0.9, 18.8 + o, C.slate);
    p.polyShade([[x - 2.4, 7 + o], [x + 1.6, 6.4 + o], [x + 3.4, 9 + o], [x + 2.4, 12 + o], [x - 2.2, 12.4 + o], [x - 3.4, 9.6 + o]], RAMP.stone);
  }
  // Tułów: jedna wielka bryła z płytami.
  p.polyShade([[6, 9 + bob], [9, 6 + bob], [16.4, 6 + bob], [19, 9 + bob], [18.2, 14.6 + bob], [15.4, 18 + bob], [9.6, 18 + bob], [6.8, 14.6 + bob]], RAMP.stone);
  p.thin(6.8, 14 + bob, 10, 15.4 + bob, C.slate).thin(10, 15.4 + bob, 15, 15.4 + bob, C.slate).thin(15, 15.4 + bob, 18, 14 + bob, C.slate);
  p.thin(9.4, 7.4 + bob, 10.4, 10.4 + bob, C.dgray).thin(16.4, 7.4 + bob, 15, 10 + bob, C.slate).thin(15, 10 + bob, 16, 11.4 + bob, C.slate);
  p.thin(7.2, 8.6 + bob, 9.2, 6.8 + bob, C.white);
  // Rdzeń w oprawie z poświatą i żyłkami mocy.
  p.disc(12.5, 12 + bob, 2.2, C.slate).disc(12.5, 12 + bob, 1.7, C.dblue).disc(12.5, 12 + bob, 1.3, f % 2 ? C.cyan : C.blue).rect(11.8, 11.2 + bob, 1, 1, f % 2 ? C.white : C.cyan);
  p.thin(10.2, 12.6 + bob, 8.6, 13.4 + bob, C.cyan).thin(14.8, 12.6 + bob, 16.4, 13.4 + bob, C.cyan);
  // Głowa wciśnięta w barki: ciężki łuk brwiowy, oczy-żar w cieniu.
  p.polyShade([[9, 3.2 + bob], [11, 1.4 + bob], [14.6, 1.6 + bob], [16.2, 3.6 + bob], [16, 7 + bob], [14.4, 8.4 + bob], [10.4, 8.4 + bob], [8.8, 6.8 + bob]], RAMP.stone);
  p.rect(9.6, 4.8 + bob, 6, 1.4, C.navy).thin(9.4, 4.4 + bob, 15.8, 4.4 + bob, C.lgray);
  for (const ex of [10.4, 13.6]) p.rect(ex, 4.8 + bob, 1.3, 1.2, C.orange).dot(ex, 4.8 + bob, C.yellow).dot(ex + 0.4, 4.8 + bob, C.yellow);
  p.thin(11, 7.4 + bob, 14, 7.4 + bob, C.dgray);
  // Kępki mchu na barkach i głowie.
  for (const [x, y] of [[3, 6.6 + swing], [4, 6.2 + swing], [11.4, 1.4], [12.4, 1.2], [20, 6.2 - swing], [21, 6.6 - swing]] as const) p.spot(x, y + bob, C.green).dot(x, y + bob, C.lime);
  deco?.(p, f);
  return p.outline();
}

/** Oko: gałka z żyłkami, tęczówka z pierścieniem, źrenica i odblaski; powieka mruga (f=1 przymknięta, f=2 zamknięta). */
function eye(f: number, iris: readonly number[] = RAMP.blue, skin: readonly number[] = [C.plum, C.pink, C.salmon, C.salmon]): Painter {
  const p = new Painter(18, 18, HI);
  p.sphere(9, 9, 7, 7, RAMP.bone);
  // Żyłki z rozgałęzieniami.
  for (const [x0, y0, x1, y1] of [[2.5, 7, 5.5, 8.2], [5.5, 8.2, 6, 7], [14.5, 12.5, 12, 11], [12, 11, 12.5, 12.5], [4.5, 13.5, 6.2, 11.2], [13, 4, 11.8, 5.6]] as const) p.thin(x0, y0, x1, y1, C.salmon);
  p.sphere(10, 9, 3.6, 3.6, iris);
  p.ring(10, 9, 3.6, 0.5, iris[1]).ring(10, 9, 2.2, 0.5, iris[3]);
  p.disc(10.3, 9.2, 1.3, C.black);
  p.dot(8.6, 7.6, C.white).dot(9, 7.6, C.white).dot(8.6, 8, C.white).dot(11.5, 10.5, C.lgray);
  // Powieka (cieniowana jak skóra) z rzęsami.
  if (f > 0) {
    const edge = f === 1 ? 8 : 10;
    const lid = new Painter(18, 18, HI).sphere(9, 9, 7, 7, skin);
    // Kopiowanie powieki co drobny piksel (środki pikseli 1/HI): krok 0.5 zostawiał kratkę.
    const copy = (y0: number, y1: number) => {
      for (let j = Math.round(y0 * HI); j < y1 * HI; j++) for (let i = 0; i < 18 * HI; i++) {
        const x = (i + 0.5) / HI, y = (j + 0.5) / HI, c = lid.get(x, y);
        if (c >= 0) p.dot(x, y, c);
      }
    };
    copy(0, edge);
    p.thin(2.2, edge, 15.8, edge, C.black);
    if (f === 2) {
      copy(edge, 18);
      for (const x of [5, 8, 11, 13]) p.thin(x, edge + 0.5, x - 0.5, edge + 1.5, C.black);
    }
  }
  return p.outline(C.plum);
}

/** Ognik: płomień w trzech warstwach (zewnętrzna, środkowa, rdzeń), ramiona-języki, żarzące się oczy z ciemną paszczą i iskry unoszące się w górę (3 klatki migotania). */
function wisp(f: number): Painter {
  const p = new Painter(17, 19, HI);
  const tip = [0, -1.5, 1.5][f];
  p.polyShade([[8.5 + tip, 0.5], [2.5, 11], [14.5, 11]], [C.dred, C.rust, C.orange, C.orange]);
  p.polyShade([[3, 9], [0.8, 4 + f], [5, 10]], [C.dred, C.rust, C.rust, C.orange]).polyShade([[14, 9], [16.2, 6 - f], [12, 10]], [C.dred, C.rust, C.rust, C.orange]);
  p.polyShade([[8.5 + tip / 2, 3], [5.2, 11], [11.8, 11]], [C.orange, C.gold, C.gold, C.yellow]);
  p.sphere(8.5, 12, 5, 5, RAMP.fire);
  p.sphere(8.5, 12.6, 2.8, 2.6, [C.gold, C.yellow, C.yellow, C.white]);
  // Oczy-szparki z żarem i ciemna, migocząca paszcza.
  for (const ex of [6.3, 10.3]) p.rect(ex, 11.2, 1.2, 1.6, C.ddbrown).dot(ex + 0.2, 11.4, f === 1 ? C.white : C.yellow);
  p.rect(7.6, 14.2, 1.8, f === 2 ? 1.4 : 0.8, C.dred);
  // Iskry unoszące się w górę i drobne języki u dołu.
  for (let k = 0; k < 3; k++) p.dot(4 + k * 4 + tip * 0.3, 2.6 + ((k * 3 + f * 2) % 5), k % 2 ? C.yellow : C.gold);
  p.dot(8.5 + tip, 0.6, C.white);
  for (const x of [5.4, 8.5, 11.6]) p.polyShade([[x - 0.8, 16], [x + 0.8, 16], [x + (f - 1) * 0.4, 18.4]], [C.dred, C.rust, C.orange, C.orange]);
  return p.outline(C.dred);
}

/** Wirujący: demoniczny shuriken — pięć ostrzy z jasną krawędzią tnącą i ciemną bruzdą, pierścień z nitami, czerwone oko w środku (obrót w klatkach). */
function spinner(f: number): Painter {
  const p = new Painter(21, 21, HI);
  const rot = -Math.PI / 2 + f * (Math.PI / 20), c = 10.5;
  const at = (a: number, r: number): [number, number] => [c + Math.cos(a) * r, c + Math.sin(a) * r];
  // Ostrza: każde osobno (jasna strona wiodąca, ciemna spływowa), zakrzywione w kierunku obrotu.
  for (let k = 0; k < 5; k++) {
    const a = rot + (k * 2 * Math.PI) / 5;
    p.polyShade([at(a - 0.55, 3.6), at(a + 0.18, 9.8), at(a, 6)], [C.navy, C.plum, C.pink, C.salmon]);
    p.polyShade([at(a + 0.55, 3.6), at(a + 0.18, 9.8), at(a, 6)], [C.black, C.navy, C.plum, C.plum]);
    const [x0, y0] = at(a - 0.3, 4.4), [x1, y1] = at(a + 0.18, 9.4);
    p.thin(x0, y0, x1, y1, C.white);
    const [gx, gy] = at(a + 0.12, 5.6), [hx, hy] = at(a + 0.16, 7.6);
    p.thin(gx, gy, hx, hy, C.black);
  }
  // Pierścień z nitami i oko.
  p.sphere(c, c, 4, 4, [C.slate, C.dgray, C.lavender, C.lgray]);
  for (let k = 0; k < 5; k++) { const [x, y] = at(rot + 0.6 + (k * 2 * Math.PI) / 5, 3.2); p.dot(x, y, C.white); }
  p.sphere(c, c, 2.6, 2.6, [C.dred, C.red, C.red, C.salmon]);
  p.rect(c - 0.4, c - 1.6, 0.9, 3.2, C.black).dot(c - 1, c - 1, C.white);
  return p.outline();
}

/** Kultysta: zakapturzona postać w niebieskiej szacie z rozcięciem i złotym rąbkiem, oczy w cieniu kaptura i kula mocy w dłoniach (f=1: rozbłysk, f=2/3: szata faluje). */
function cultist(f: number): Painter {
  const p = new Painter(16, 19, HI);
  const sway = f === 2 ? -0.7 : f === 3 ? 0.7 : 0, flare = f === 1;
  // Szata: płaszcz rozszerzony ku dołowi, w rozcięciu ciemna suknia, złoty rąbek.
  p.polyShade([[8, 3], [12.6, 7], [14.6 + sway, 18], [1.4 + sway, 18], [3.4, 7]], RAMP.blue);
  p.polyShade([[8, 12], [10.4 + sway, 18], [5.6 + sway, 18]], [C.black, C.navy, C.navy, C.dblue]);
  p.thin(4.2, 9, 2.8 + sway, 16.6, C.cyan).thin(11.6, 9, 13.2 + sway, 16.6, C.navy).thin(6, 12, 5.2 + sway, 16.6, C.dblue);
  p.thin(1.8 + sway, 17.5, 14.2 + sway, 17.5, C.gold).thin(1.8 + sway, 18, 14.2 + sway, 18, C.dbrown);
  for (const x of [3.2, 12.8]) p.dot(x + sway, 16.8, C.gold).dot(x + sway, 16.2, C.orange);
  // Kaptur ze szpicem i jasną krawędzią, w środku głęboki cień.
  p.polyShade([[8, 0.4], [11.8, 3.6], [12.8, 8.6], [3.2, 8.6], [4.2, 3.6]], RAMP.blue);
  p.thin(4.4, 3.8, 7.8, 0.8, C.cyan).thin(3.6, 8.2, 4.4, 4, C.blue);
  p.sphere(8, 6.6, 3.1, 2.6, [C.black, C.black, C.navy, C.navy]);
  for (const ex of [6.4, 9.6]) p.rect(ex - 0.4, 6.2, 1.2, 0.8, C.cyan).dot(ex, 6.2, flare ? C.white : C.cyan).dot(ex, 6.9, C.dblue);
  // Rękawy zbiegające się przy kuli, blade dłonie.
  p.polyShade([[3.4, 8.4], [6.8, 11], [6.2, 13], [2.8, 10.6]], RAMP.blue).polyShade([[12.6, 8.4], [9.2, 11], [9.8, 13], [13.2, 10.6]], RAMP.blue);
  p.sphere(6.2, 12.4, 1, 0.8, RAMP.bone).sphere(9.8, 12.4, 1, 0.8, RAMP.bone);
  // Kula mocy: przy rozbłysku większa, z pierścieniem i iskrami.
  const orb = flare ? 2.6 : 2.1;
  if (flare) p.ring(8, 12.4, orb + 1.2, 0.5, C.cyan).dot(4.4, 10, C.white).dot(11.6, 10, C.white).dot(8, 8.8, C.cyan);
  p.sphere(8, 12.4, orb, orb, [C.dblue, C.blue, C.cyan, C.white]).dot(7.3, 11.6, C.white).dot(7.8, 11.6, C.white);
  return p.outline();
}

/** Strażnik: unoszący się kryształ z fasetami i okiem; runy krążą wokół (4 klatki), rdzeń pulsuje. */
function sentinel(f: number, deco?: Deco): Painter {
  const p = new Painter(20, 24, HI);
  const o = f % 2 ? 0 : 1;
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + f * (Math.PI / 6);
    const x = 10 + Math.cos(a) * 8.5, y = 10 + o + Math.sin(a) * 3.5, col = k === f % 3 ? C.white : C.cyan;
    p.dot(x, y, col).dot(x + 0.5, y, col).dot(x, y + 0.5, C.blue);
  }
  // Fasety: lewa jasna, prawa ciemna, dolne w półcieniu.
  p.polyShade([[10, 1 + o], [3, 9 + o], [10, 9 + o]], [C.blue, C.cyan, C.cyan, C.white]);
  p.polyShade([[10, 1 + o], [17, 9 + o], [10, 9 + o]], [C.dblue, C.blue, C.blue, C.cyan]);
  p.polyShade([[3, 9 + o], [10, 21 + o], [10, 9 + o]], [C.dblue, C.blue, C.blue, C.cyan]);
  p.polyShade([[17, 9 + o], [10, 21 + o], [10, 9 + o]], [C.navy, C.dblue, C.dblue, C.blue]);
  p.thin(10, 1.5 + o, 10, 20.5 + o, C.white).thin(3.5, 9 + o, 16.5, 9 + o, C.dblue);
  p.sphere(10, 10 + o, 2.8, 2.8, f % 2 ? [C.plum, C.pink, C.salmon, C.white] : RAMP.purple);
  p.disc(10.2, 10.2 + o, 0.9, C.black).dot(9.5, 9.5 + o, C.white);
  // Runiczny krąg pod kryształem.
  p.thin(5, 23, 15, 23, C.slate);
  for (const x of [4, 7, 10, 13, 16]) p.dot(x, 22.5, C.cyan);
  deco?.(p, f);
  return p.outline(C.navy);
}

/** Mimik: skrzynia z oczami na wieku i zębami w szparze; w klatce 1 paszcza rozwarta, język zwisa na front. */
function mimic(f: number): Painter {
  const p = new Painter(20, 18, HI);
  const open = f === 1 ? 3 : 0;
  // Skrzynia: deski, żelazne narożniki, nóżki-pazury.
  p.block(2, 10, 16, 7, RAMP.wood).thin(2.4, 13.4, 17.6, 13.4, C.ddbrown);
  for (const x of [2, 15.4]) p.block(x, 10, 2.6, 7, RAMP.stone).dot(x + 1, 11.6, C.white).dot(x + 1, 15, C.white);
  for (const x of [2.6, 15.6]) p.polyShade([[x, 16.8], [x + 1.8, 16.8], [x + 0.9, 18]], RAMP.bone);
  // Paszcza: czerń, przy otwartej czerwone dno.
  p.rect(2.6, 8 - open, 14.8, 2.4 + open, C.black);
  if (open) p.rect(3.4, 8, 13.2, 2.2, C.dred);
  // Wieko z zaokrągloną górą i okuciami.
  p.polyShade([[2, 8.4 - open], [2, 4.6 - open], [3.4, 3 - open], [16.6, 3 - open], [18, 4.6 - open], [18, 8.4 - open]], [C.ddbrown, C.dbrown, C.brown, C.clay]);
  p.thin(3.4, 3.4 - open, 16.6, 3.4 - open, C.tan);
  for (const x of [2, 15.4]) p.polyShade([[x, 8.4 - open], [x, 4.6 - open], [x + (x < 9 ? 1.4 : 0), 3 - open], [x + (x < 9 ? 2.6 : 1.2), 3 - open], [x + 2.6, x < 9 ? 8.4 - open : 4.6 - open], [x + 2.6, 8.4 - open]], RAMP.stone);
  // Zęby: górne z wieka, dolne ze skrzyni, na przemian.
  for (let k = 0; k < 6; k++) p.poly([[3.6 + k * 2.2, 8 - open], [5.4 + k * 2.2, 8 - open], [4.5 + k * 2.2, 9.9 - open]], C.white).thin(5 + k * 2.2, 8.2 - open, 4.7 + k * 2.2, 9.4 - open, C.lgray);
  for (let k = 0; k < 5; k++) p.poly([[4.8 + k * 2.2, 10.4], [6.4 + k * 2.2, 10.4], [5.6 + k * 2.2, 8.7]], C.cream);
  // Język zwisający na front skrzyni.
  if (open) p.polyShade([[8, 8], [12.6, 8], [12.8, 14], [11.4, 15.6], [9.6, 15.6], [8.6, 14]], [C.dred, C.red, C.salmon, C.salmon]).thin(10.6, 9, 10.7, 14, C.dred);
  // Gniewne oczy na wieku.
  for (const [ex, s] of [[6.6, 1], [13.4, -1]] as const) {
    p.sphere(ex, 5.8 - open, 1.7, 1.5, [C.orange, C.gold, C.yellow, C.yellow]).rect(ex - 0.3, 5 - open, 0.7, 1.8, C.black);
    p.line(ex - s * 1.6, 3.8 - open, ex + s * 1.4, 4.8 - open, C.ddbrown);
  }
  return p.outline();
}

/** Biały jeleń: duch lasu — zgrabna sylwetka w biegu, dalsze nogi ciemniejsze, gęsta grzywa na piersi, rozłożyste poroże z jarzącymi się końcami i smugi poświaty (4 klatki biegu). */
function stag(f: number): Painter {
  const p = new Painter(24, 22, HI);
  const bob = f % 2 ? -0.5 : 0;
  // Smugi ducha za zadem.
  for (let k = 0; k < 3; k++) p.spot(1.6 - k * 0.5 + (f % 2) * 0.5, 8.6 + k * 1.8 + bob, k % 2 ? C.cyan : C.lgray);
  // Nogi: udo, smukła goleń, kopyto; dalsza para w cieniu i w przeciwfazie.
  const leg = (x: number, phase: number, far: boolean): void => {
    const q = (f + phase) % 4, reach = [2, 0.6, -1.6, -0.4][q], lift = [0, 0, 0.4, 1.6][q], ramp = far ? RAMP.stone : RAMP.bone;
    const kx = x + reach * 0.7, ky = 16 - lift * 0.4, fx = x + reach * 0.8 - lift * 0.8, fy = 20.2 - lift;
    limb(p, x, 12.4 + bob, kx, ky, 1.3, 0.6, ramp);
    limb(p, kx, ky - 0.3, fx, fy, 0.55, 0.45, ramp);
    p.rect(fx - 0.6, fy - 0.1, 1.4, 1, C.dgray);
  };
  leg(7.4, 2, true);
  leg(16, 0, true);
  // Poroże dalsze (ciemniejsze) za głową.
  p.stroke(17.4, 3.6 + bob, 14.6, 1 + bob, C.lavender).thin(16, 2.2 + bob, 15.8, 0.4 + bob, C.lavender);
  // Tułów: zad, grzbiet, pierś.
  p.sphere(10.6, 10.6 + bob, 6.6, 3.2, RAMP.bone).sphere(6.4, 10.8 + bob, 3.2, 3.2, RAMP.bone).sphere(15, 10.6 + bob, 3.4, 3.6, RAMP.bone);
  p.polyShade([[4, 8.6 + bob], [2.6, 8 + bob], [3, 10.4 + bob], [4.4, 10.8 + bob]], RAMP.bone);
  leg(5.6, 0, false);
  leg(14.2, 2, false);
  // Szyja, grzywa na piersi, głowa z pyskiem i uchem.
  p.polyShade([[13.4, 9.6 + bob], [16, 4.4 + bob], [19.4, 5.6 + bob], [18.2, 11.4 + bob]], [C.lgray, C.cream, C.white, C.white]);
  for (const [x, y] of [[17.8, 8], [17, 9.8], [15.8, 11.2]] as const) p.polyShade([[x - 1.4, y - 1 + bob], [x + 0.8, y - 1 + bob], [x + 0.2, y + 2 + bob]], RAMP.bone);
  p.sphere(18.4, 5 + bob, 2.4, 2, RAMP.bone).polyShade([[18.6, 4 + bob], [21.6, 5.2 + bob], [23, 6.4 + bob], [22.6, 7.6 + bob], [19, 7.4 + bob]], RAMP.bone);
  p.spot(22.2, 6.2 + bob, C.dgray).thin(20.4, 7 + bob, 22, 7.2 + bob, C.lavender);
  p.polyShade([[17, 5 + bob], [14.4, 4.2 + bob], [16.8, 3.4 + bob]], RAMP.bone).dot(15.8, 4.1 + bob, C.salmon);
  p.rect(18.8, 4.6 + bob, 1, 1, C.dblue).dot(18.8, 4.6 + bob, C.cyan).dot(19.2, 4.6 + bob, C.cyan);
  // Poroże bliższe: gruba tyka z odnogami, końce jarzą się na zmianę.
  p.stroke(18, 3.4 + bob, 20.4, 0.4 + bob, C.cream).stroke(18.8, 2.4 + bob, 21.6, 2 + bob, C.cream).thin(18.4, 2.8 + bob, 17.4, 0.6 + bob, C.cream);
  for (const [x, y, k] of [[20.6, 0, 0], [22, 1.8, 1], [17.2, 0.2, 1], [14.4, 0.6, 0]] as const) p.spot(x, y + bob + 0.3, (f + k) % 2 ? C.cyan : C.white);
  return p.outline();
}

/** Tarczownik: zbrojny w hełmie z pióropuszem, czerwony wapenrok, buzdygan i pawęż z herbem (łuk tarczy w kierunku patrzenia rysuje render.ts). */
function shieldbearer(f: number): Painter {
  const p = new Painter(18, 20, HI);
  const [ll, rl] = [[4, 5], [5, 4], [4.5, 4.5]][f] ?? [4, 5], bob = f === 1 ? 0.5 : 0;
  // Nogi w nagolennikach, ciemne trzewiki.
  p.block(6, 15, 2.4, ll, RAMP.stone).block(10, 15, 2.4, rl, RAMP.stone);
  p.rect(5.6, 14 + ll, 3.2, 1, C.slate).rect(9.6, 14 + rl, 3.2, 1, C.slate);
  // Napierśnik, wapenrok z pasem i naramienniki.
  p.sphere(9, 11 + bob, 5, 4.6, RAMP.stone);
  p.polyShade([[7.4, 9 + bob], [10.6, 9 + bob], [11.2, 16 + bob], [6.8, 16 + bob]], RAMP.red);
  p.thin(9, 9.5 + bob, 9, 15.6 + bob, C.dred).thin(6.8, 15.8 + bob, 11.2, 15.8 + bob, C.gold);
  p.rect(4.6, 11.6 + bob, 8.8, 1, C.dbrown).rect(8.4, 11.4 + bob, 1.4, 1.4, C.gold).dot(8.6, 11.6 + bob, C.yellow);
  p.sphere(4.6, 8.4 + bob, 2, 1.5, RAMP.stone).sphere(13.4, 8.4 + bob, 2, 1.5, RAMP.stone).dot(3.8, 7.6 + bob, C.white).dot(12.6, 7.6 + bob, C.white);
  // Prawa ręka z buzdyganem.
  p.stroke(13.6, 12.4 + bob, 15.6, 6.4 + bob, C.brown).thin(13.6, 12.4 + bob, 15.6, 6.4 + bob, C.clay);
  p.sphere(15.8, 5.6 + bob, 1.6, 1.6, RAMP.stone).dot(15.2, 5 + bob, C.white);
  for (const [x, y] of [[15.8, 3.6], [17.4, 5.6], [14.2, 4.4]] as const) p.dot(x, y + bob, C.lgray);
  p.sphere(13.8, 12.6 + bob, 1.1, 1, RAMP.stone);
  // Hełm garnczkowy: wizjer z czerwonym żarem, nity, pióropusz.
  p.sphere(9, 5 + bob, 3.7, 3.7, RAMP.stone);
  p.rect(6.4, 4 + bob, 5.2, 1.1, C.black).dot(7.8, 4.2 + bob, C.red).dot(10.2, 4.2 + bob, C.red).dot(7.8, 4.7 + bob, C.dred).dot(10.2, 4.7 + bob, C.dred);
  p.thin(9, 5.4 + bob, 9, 8 + bob, C.dgray).thin(6, 6.6 + bob, 12, 6.6 + bob, C.lavender).dot(6.6, 2.6 + bob, C.white);
  p.polyShade([[8.4, 1.8 + bob], [9.6, 1.8 + bob], [10.6, -0.2 + bob], [12.4, 0.6 + bob], [10.2, 2.6 + bob]], RAMP.red);
  // Pawęż na lewym ramieniu: stalowa obwódka, niebieskie pole, złoty krzyż z guzem.
  const sy = bob;
  p.polyShade([[0.6, 7.6 + sy], [7.8, 7.6 + sy], [7.8, 13.6 + sy], [4.2, 18.4 + sy], [0.6, 13.6 + sy]], RAMP.stone);
  p.polyShade([[1.6, 8.6 + sy], [6.8, 8.6 + sy], [6.8, 13.2 + sy], [4.2, 17 + sy], [1.6, 13.2 + sy]], RAMP.blue);
  p.thin(4.2, 9 + sy, 4.2, 16.4 + sy, C.gold).thin(2, 11.6 + sy, 6.4, 11.6 + sy, C.gold);
  p.disc(4.2, 11.6 + sy, 1, C.yellow).dot(3.9, 11.3 + sy, C.white);
  p.thin(0.8, 7.8 + sy, 7.6, 7.8 + sy, C.white).thin(1.8, 9 + sy, 1.8, 12.6 + sy, C.cyan);
  return p.outline();
}

/** Przywoływacz: szaman w fioletowej szacie z płaszczem z piór i pasem z kości, kościana maska z rogami, kostur ze szponem trzymającym zieloną kulę (pulsuje przed przywołaniem). */
function summoner(f: number): Painter {
  const p = new Painter(18, 21, HI);
  const pulse = f % 2 === 1;
  // Szata: postrzępiony dół, ciemniejszy przód, runy przy rąbku.
  const hem: [number, number][] = [];
  for (let x = 14.6; x >= 3.4; x -= 1.4) hem.push([x, 19.6 + ((x * 5) % 2 > 1 ? 0.8 : 0)]);
  p.polyShade([[9, 5], [13.6, 9], [14.6, 19.6], ...hem, [3.4, 19.6], [4.4, 9]], RAMP.purple);
  p.polyShade([[9, 10], [11, 19.8], [7, 19.8]], [C.black, C.black, C.plum, C.plum]);
  p.thin(5, 11, 4, 19, C.salmon).thin(12.8, 11, 13.8, 19, C.black);
  for (const [x, y] of [[5, 18], [12.6, 18], [9, 16.4]] as const) p.dot(x, y, pulse ? C.white : C.lime).dot(x, y - 0.6, C.green);
  // Pas z kośćmi.
  p.thin(4.6, 13, 13.4, 13, C.ddbrown);
  for (const x of [6, 8, 10, 12]) p.sphere(x, 13.6, 0.6, 0.8, RAMP.bone);
  // Płaszcz z piór na ramionach.
  for (let k = 0; k < 7; k++) {
    const x = 4 + k * 1.65, y = 9 + Math.abs(k - 3) * 0.35;
    p.polyShade([[x - 0.9, y - 1], [x + 0.9, y - 1], [x, y + 1.8]], k % 2 ? [C.dbrown, C.tan, C.cream, C.white] : [C.dred, C.rust, C.salmon, C.peach]);
  }
  // Kościana maska: rogi, szpary oczu z zielonym żarem, zęby.
  p.polyShade([[6.2, 4.4], [4.2, 0.6], [5.2, 0.4], [7.4, 3.4]], RAMP.bone).polyShade([[11.8, 4.4], [13.8, 0.6], [12.8, 0.4], [10.6, 3.4]], RAMP.bone);
  p.sphere(9, 6, 3.6, 3.2, RAMP.bone);
  p.thin(9, 3, 9, 4.6, C.lavender).dot(7.2, 4, C.white);
  for (const ex of [7.6, 10.4]) p.rect(ex - 0.7, 5.4, 1.4, 1, C.black).dot(ex, 5.6, pulse ? C.white : C.lime);
  p.rect(7.6, 8, 2.8, 1, C.black);
  for (const x of [8, 9, 10]) p.dot(x, 8, C.cream);
  // Rękaw i dłoń przy kosturze.
  p.polyShade([[12.6, 9.6], [15, 11], [14.4, 12.6], [12.4, 11.6]], RAMP.purple).sphere(15, 11.8, 0.9, 0.8, RAMP.bone);
  // Kostur z sękami i szponem, kula z poświatą.
  p.stroke(15.2, 5, 15.2, 20.4, C.dbrown).thin(15.4, 5.5, 15.4, 20, C.brown);
  p.dot(15.6, 9, C.clay).dot(15.6, 16, C.clay);
  p.thin(13.6, 4.6, 14.8, 5.6, C.lgray).thin(16.8, 4.6, 15.6, 5.6, C.lgray);
  const rad = pulse ? 2.5 : 2;
  if (pulse) p.ring(15.2, 3, rad + 1.2, 0.5, C.lime).dot(12.4, 1.4, C.lime).dot(17.6, 0.8, C.white);
  p.sphere(15.2, 3, rad, rad, [C.dgreen, C.green, C.lime, C.white]).dot(14.6, 2.2, C.white);
  return p.outline();
}

/** Kamikaze: żeliwna bomba z wściekłymi ślepiami i wyszczerzonymi zębami, żar przebija przez pęknięcia, na lońcie duża iskra, nogi w biegu (f=1: żar i iskra jaśniej). */
function kamikaze(f: number): Painter {
  const p = new Painter(14, 15, HI);
  const hot = f === 1, glow = hot ? C.yellow : C.orange;
  // Nogi w biegu.
  for (const s of [-1, 1]) p.rect(7 + s * 2.6 - 0.7, 11.6, 1.4, 2 - (hot === s > 0 ? 0.7 : 0), C.dgray).rect(7 + s * 2.6 - 1 + s * 0.4, 13.4 - (hot === s > 0 ? 0.7 : 0), 2.4, 1.1, C.brown);
  // Nasadka, lont i iskra.
  p.block(5.4, 2, 3.2, 1.8, RAMP.stone).stroke(7, 2, 8.4, 0.9, C.brown).stroke(8.4, 0.9, 9.8, 1.2, C.tan);
  p.poly(hot ? [[10.8, -0.4], [11.4, 0.8], [13, 1.4], [11.4, 2], [10.8, 3.4], [10.2, 2], [8.8, 1.4], [10.2, 0.8]] : [[10.8, 0.2], [12.2, 1.4], [10.8, 2.8], [9.4, 1.4]], C.orange).disc(10.8, 1.4, 0.9, C.yellow).dot(10.7, 1.3, C.white);
  // Kula z wyraźnym połyskiem i żarem u dołu.
  p.sphere(7, 7.9, 5.4, 5, [C.navy, C.slate, C.dgray, C.lavender]);
  p.poly([[3, 5.6], [4.4, 4], [5.6, 3.6], [4.2, 5.2], [3.6, 6.4]], C.white);
  for (const [x0, y0, x1, y1, x2, y2] of [[2.6, 9.6, 4, 10.8, 3.8, 12], [11.6, 8.4, 10.6, 10.2, 11, 11.4], [9.4, 3.8, 10.2, 5, 9.6, 5.6]] as const) p.stroke(x0, y0, x1, y1, C.rust).stroke(x1, y1, x2, y2, C.rust).thin(x0, y0, x1, y1, glow).thin(x1, y1, x2, y2, glow);
  // Wściekłe ślepia pod brwiami.
  for (const s of [-1, 1]) {
    const x = 7 + s * 2.1;
    p.disc(x, 7.4, 1.5, hot ? C.white : C.yellow).rect(x - 0.35 - s * 0.3, 7, 0.8, 1, C.red);
    p.line(7 + s * 3.6, 5.2, 7 + s * 0.8, 6.2, C.black);
  }
  // Wyszczerzone zęby.
  p.rect(4.8, 9.8, 4.4, 1.5, C.black);
  for (const x of [5, 6.1, 7.2, 8.3]) p.rect(x, 9.8, 0.7, 1.3, C.white);
  return p.outline();
}

/** Skoczek: kryształowa zjawa — ostry szpic, ciemna maska ze skośnymi, świecącymi oczami, dwa odłamki-ręce i odłamki pod spodem, iskry teleportu dookoła (4 klatki migotania). */
function blinker(f: number): Painter {
  const p = new Painter(16, 18, HI);
  const lift = f % 2 ? -0.5 : 0, arm = [0, 0.7, 0, -0.7][f];
  const light = [C.dblue, C.blue, C.cyan, C.white], shade = [C.navy, C.dblue, C.blue, C.cyan];
  // Odłamki-ręce unoszące się po bokach.
  p.polyShade([[1.8, 7 + arm], [3, 9.6 + arm], [1.8, 13.4 + arm], [0.8, 9.6 + arm]], light);
  p.polyShade([[14.2, 7 - arm], [15.2, 9.6 - arm], [14.2, 13.4 - arm], [13, 9.6 - arm]], shade);
  // Główny kryształ: lewa faseta jasna, prawa ciemna, szpic z odblaskiem.
  p.polyShade([[8, 0.8 + lift], [3.8, 6 + lift], [4.4, 12 + lift], [8, 15 + lift]], light);
  p.polyShade([[8, 0.8 + lift], [12.2, 6 + lift], [11.6, 12 + lift], [8, 15 + lift]], shade);
  p.poly([[8, 1.4 + lift], [5.4, 5 + lift], [8, 6 + lift]], C.white).poly([[8, 1.4 + lift], [10.6, 5 + lift], [8, 6 + lift]], C.cyan);
  p.thin(8, 11.6 + lift, 8, 14.6 + lift, C.navy).thin(5, 11.6 + lift, 7.6, 14 + lift, C.white);
  // Maska i skośne oczy.
  p.poly([[4, 6.4 + lift], [8, 8 + lift], [12, 6.4 + lift], [11.4, 10 + lift], [8, 11.6 + lift], [4.6, 10 + lift]], C.navy);
  for (const s of [-1, 1]) p.poly([[8 + s * 3.4, 7.4 + lift], [8 + s * 0.9, 8.8 + lift], [8 + s * 1.2, 9.8 + lift], [8 + s * 3, 9.4 + lift]], f === 2 ? C.white : C.cyan).dot(8 + s * 2.4 - 0.2, 8.6 + lift, C.white);
  // Drobne odłamki pod kryształem.
  p.polyShade([[5.2, 14 + lift], [6.6, 14.6 + lift], [5.8, 17.2]], light).polyShade([[9.4, 14.6 + lift], [10.8, 14 + lift], [10.2, 17.2]], shade);
  // Iskry teleportu.
  for (let k = 0; k < 4; k++) {
    const a = f * 0.8 + k * (Math.PI / 2), x = 8 + Math.cos(a) * 6.6, y = 8.6 + Math.sin(a) * 7.4;
    p.dot(x, y, k % 2 ? C.white : C.cyan);
  }
  return p.outline();
}

/** Pajęczarz: pająk z trupią czaszką na odwłoku; osiem grubych nóg z jasnymi kolanami unosi się falą (4 klatki chodu), z przodu oczy i kły. */
function weaver(f: number): Painter {
  const p = new Painter(22, 16, HI);
  const body = [C.navy, C.slate, C.dgray, C.lavender];
  // Para nóg k: kolano i stopa jako odsunięcie od środka; pary 0-1 za odwłokiem, 2-3 przed nim.
  const pair = (k: number): void => {
    const [kx, ky, tx, ty] = [[5.6, 1.6, 8.4, 6.4], [7.8, 4.2, 10.2, 11], [7.4, 7.4, 9.2, 14.8], [4.8, 9.8, 5.2, 15.4]][k];
    for (const s of [-1, 1]) {
      const a = (f + k + (s > 0 ? 2 : 0)) * (Math.PI / 2), up = Math.max(0, Math.sin(a)) * 1.2, fw = Math.cos(a) * 0.5;
      const x1 = 11 + s * (kx + fw), y1 = ky - up * 0.5, x2 = 11 + s * (tx + fw), y2 = ty - up;
      p.stroke(11 + s * 2, 9.6, x1, y1, C.slate).stroke(x1, y1, x2, y2, C.dgray).thin(x1, y1, x2, y2, C.lavender);
      p.spot(x1, y1, C.lgray).dot(x2, y2 + 0.4, C.black);
    }
  };
  pair(0); pair(1);
  // Odwłok z trupią czaszką.
  p.sphere(11, 6, 5, 5, body);
  p.sphere(11, 5, 2.7, 2.4, RAMP.bone).rect(9.7, 6.6, 2.7, 1.4, C.cream).thin(10.6, 7.2, 10.6, 8, C.dgray).thin(11.6, 7.2, 11.6, 8, C.dgray);
  p.rect(9.3, 4.6, 1.3, 1.4, C.black).rect(11.6, 4.6, 1.3, 1.4, C.black).dot(11, 6.2, C.black);
  pair(2); pair(3);
  // Głowotułów: para dużych i dwie pary małych oczu, kły.
  p.sphere(11, 11.4, 3.2, 2.5, RAMP.night);
  for (const s of [-1, 1]) {
    p.rect(s < 0 ? 9.2 : 11.8, 11, 1.2, 1.1, C.red).dot(s < 0 ? 9.2 : 11.8, 11, C.salmon).dot(11 + s * 0.8, 9.9, C.red).dot(11 + s * 2.2, 10.2, C.red);
    p.polyShade([[11 + s * 0.4, 13], [11 + s * 1.5, 13], [11 + s * 0.8, 14.9]], RAMP.bone);
  }
  return p.outline();
}

/* ── Wrogowie biomów (0.30). Domyślnie zwróceni w prawo (gra odbija sprite, gdy wróg stoi na prawo od gracza). ── */

/** Dzik: potężny kark z najeżoną grzywą, klinowaty łeb z ryjem i dużymi szablami, krótkie grube nogi w cyklu kłusa (4 klatki). */
function boar(f: number, deco?: Deco): Painter {
  const p = new Painter(24, 17, HI);
  const bob = f % 2 ? -0.5 : 0, [a, b] = [[0, 1], [1, 0], [0, -1], [-1, 0]][f];
  const mane = [C.black, C.ddbrown, C.ddbrown, C.dbrown], snout = [C.dbrown, C.brown, C.clay, C.tan];
  const leg = (x: number, o: number, ramp: readonly number[]): void => {
    const y = 15 - Math.max(0, o) * 0.8;
    limb(p, x, 11, x + o * 0.9, y, 1.7, 1, ramp);
    p.rect(x + o * 0.9 - 1, y - 0.4, 2.2, 1.2, C.black);
  };
  leg(7.8, -b, mane);
  leg(16.4, -a, mane);
  // Zad i potężny kark, ogon-chwost.
  p.stroke(2.6, 8 + bob, 1, 6.4 + bob, C.dbrown).spot(0.8, 5.8 + bob, C.ddbrown);
  p.sphere(7, 9.4 + bob, 5.2, 4.2, RAMP.wood).sphere(12.6, 8.4 + bob, 5.8, 5.2, RAMP.wood);
  leg(4.8, a, RAMP.wood);
  leg(13.4, b, RAMP.wood);
  // Najeżona grzywa od czoła po zad.
  for (let k = 0; k < 8; k++) {
    const x = 16.6 - k * 1.8, y = [4.6, 3.9, 3.7, 3.9, 4.6, 5.3, 5.6, 6.2][k] + bob;
    p.polyShade([[x - 1.2, y + 1.6], [x + 1.2, y + 1.4], [x - 1.4, y - 1.8 - (k % 2) * 0.5]], mane);
  }
  // Łeb: klin z jaśniejszym pyskiem, ucho, oko pod brwią.
  p.polyShade([[14.2, 6.6 + bob], [17.4, 5.2 + bob], [21.4, 8.6 + bob], [22.6, 11.6 + bob], [19.6, 13.4 + bob], [15.4, 12.6 + bob]], snout);
  p.polyShade([[15, 7.2 + bob], [13.6, 3.4 + bob], [17.4, 5.8 + bob]], RAMP.wood).thin(14.6, 4.8 + bob, 15.8, 6.4 + bob, C.salmon);
  p.sphere(22, 10.6 + bob, 1.5, 1.9, [C.dbrown, C.tan, C.peach, C.peach]).dot(22, 10 + bob, C.dbrown).dot(22, 11.2 + bob, C.dbrown);
  p.rect(18, 7.8 + bob, 1.3, 1.1, C.red).dot(18.3, 7.8 + bob, C.yellow).stroke(17.2, 6.8 + bob, 19.6, 7.6 + bob, C.ddbrown);
  // Szabla wystająca z żuchwy.
  p.polyShade([[18.4, 12 + bob], [20.4, 12.8 + bob], [21.2, 11.4 + bob], [20.8, 8.4 + bob], [19.8, 10.8 + bob]], [C.lavender, C.cream, C.white, C.white]);
  deco?.(p, f);
  return p.outline();
}

/** Cierniak: krzak najeżony cierniami na korzeniach-nogach, gniewne żółte oczy i pąk-moździerz na łodydze, który na zmianę zamyka się i otwiera (otwarty w klatkach 2-3). */
function thornling(f: number): Painter {
  const p = new Painter(18, 19, HI);
  const sw = f % 2 ? 0.4 : -0.4, loaded = f >= 2;
  // Korzenie-nogi.
  for (const s of [-1, 1]) limb(p, 9 + s * 2.4, 14, 9 + s * (4 + sw * s * 0.5), 18, 1.2, 0.8, RAMP.wood).polyShade([[9 + s * 3.4, 17], [9 + s * 6.4, 18.4], [9 + s * 3, 18.6]], RAMP.wood);
  limb(p, 9, 14.6, 9 - sw, 18.4, 1.1, 0.7, [C.black, C.ddbrown, C.dbrown, C.brown]);
  // Ciernie wokół krzaka.
  for (const an of [-2.55, -2, -1.14, -0.6, 0.15, 3]) {
    const cx = Math.cos(an + sw * 0.1), cy = Math.sin(an + sw * 0.1);
    p.poly([[9 + cx * 5 - cy, 10.6 + cy * 4.4 + cx], [9 + cx * 5 + cy, 10.6 + cy * 4.4 - cx], [9 + cx * 8.6, 10.6 + cy * 7.8]], C.cream).thin(9 + cx * 6, 10.6 + cy * 5.2, 9 + cx * 8.2, 10.6 + cy * 7.4, C.white);
  }
  // Krzak: kępy liści na kuli.
  p.sphere(9, 11, 5.4, 4.6, RAMP.green);
  for (const [x, y, r] of [[4.8, 9.2, 2], [6.8, 7.4, 2.1], [11.2, 7.4, 2.1], [13.2, 9.4, 2], [13, 12.8, 1.9], [5, 12.8, 1.9]] as const) p.sphere(x, y, r, r * 0.9, RAMP.green);
  // Twarz w cieniu liści: oczy i zacięte usta.
  p.sphere(9, 11.4, 3.9, 2.7, [C.black, C.teal, C.dgreen, C.dgreen]);
  for (const [x, s] of [[6.2, 1], [10.2, -1]] as const) p.rect(x, 10.4, 1.7, 1.5, C.gold).rect(x, 10.4, 1.7, 0.5, C.yellow).rect(x + (s > 0 ? 0.8 : 0.2), 10.7, 0.7, 1, C.black);
  p.stroke(5.8, 9.4, 8, 10.4, C.lime).stroke(12, 9.4, 9.8, 10.4, C.green);
  p.thin(7.6, 13, 8.4, 12.6, C.black).thin(8.4, 12.6, 9.8, 12.6, C.black).thin(9.8, 12.6, 10.6, 13, C.black);
  // Łodyga i pąk: zamknięty z listkami albo rozwarty z żarem w środku.
  p.line(9, 7, 9 + sw, 4.6, C.dgreen);
  const x = 9 + sw, bud = [C.plum, C.hotpink, C.salmon, C.white];
  if (loaded) {
    p.sphere(x, 2.6, 2.7, 2.3, bud).sphere(x, 1.3, 2, 0.8, [C.dred, C.orange, C.gold, C.yellow]);
    for (const s of [-1, 1]) p.polyShade([[x + s * 1.8, 0.8], [x + s * 3.6, 0.6], [x + s * 2.6, 3.4]], [C.plum, C.hotpink, C.hotpink, C.salmon]);
  } else p.sphere(x, 2.8, 2, 2.1, bud).thin(x, 0.8, x + 0.4, 3, C.plum);
  for (const s of [-1, 1]) p.polyShade([[x, 5], [x + s * 2.4, 3.2], [x + s * 1.6, 5.2]], RAMP.green);
  return p.outline();
}

/** Ropucha bagienna: przysadzista, wyłupiaste oczy z powieką i poziomą źrenicą, szeroki pysk, jasny brzuch, płetwiaste łapy; worek pod gardłem nadyma się w klatkach 1-2. */
function toad(f: number, deco?: Deco): Painter {
  const p = new Painter(20, 15, HI);
  const sq = f === 3 ? 0.6 : 0;
  const skin = RAMP.green, far = [C.black, C.teal, C.dgreen, C.green];
  const foot = (x: number, w: number, ramp: readonly number[]): void => { p.polyShade([[x - w, 14.2], [x - w * 0.5, 12.8], [x + w * 0.4, 12.8], [x + w, 14.2]], ramp).dot(x - w * 0.4, 14, C.teal).dot(x + w * 0.3, 14, C.teal); };
  // Dalsze oko i dalsza przednia łapa.
  p.sphere(12.4, 4.8 + sq, 2, 2, far).sphere(12.6, 4.6 + sq, 1.4, 1.3, [C.dbrown, C.orange, C.gold, C.gold]).rect(12.2, 4.4 + sq, 1.4, 0.7, C.black);
  limb(p, 17, 11 + sq, 17.4, 13.4, 1.1, 0.8, far);
  foot(17.8, 1.7, far);
  // Tułów, brzuch, głowa.
  p.sphere(8.8, 9 + sq, 6.8, 4.8 - sq, skin);
  p.sphere(11.4, 11.8 + sq, 5, 2.2, [C.green, C.tan, C.cream, C.cream]);
  p.sphere(14.2, 8.2 + sq, 4.8, 3.6 - sq * 0.5, skin);
  // Worek rezonansowy pod żuchwą.
  const sac = [1.3, 2.1, 2.7, 1.1][f];
  p.sphere(15.6, 11 + sq, sac + 0.6, sac * 0.8, [C.tan, C.cream, C.white, C.white]);
  // Szeroki pysk od policzka do nosa.
  p.stroke(11.4, 7.6 + sq, 13.4, 9 + sq, C.teal).stroke(13.4, 9 + sq, 17.4, 8.8 + sq, C.teal).stroke(17.4, 8.8 + sq, 18.6, 7.8 + sq, C.teal);
  // Przednia łapa bliższa, udo i stopa w przysiadzie.
  limb(p, 12.4, 11.4 + sq, 12.2, 13.6, 1.3, 0.9, skin);
  foot(12.8, 2.1, skin);
  p.sphere(4.8, 10.4 + sq, 3.9, 3.3, skin);
  foot(5.4, 3.4, skin);
  // Brodawki z odblaskiem.
  for (const [x, y] of [[4.6, 7.4], [7.4, 5.6], [10, 6], [3.4, 10], [8.6, 8.4], [6, 10.8]] as const) p.spot(x, y + sq, C.dgreen).dot(x, y + sq, C.lime);
  // Bliższe oko: garb, gałka, pozioma źrenica, powieka.
  p.sphere(15.4, 4.6 + sq, 2.4, 2.3, skin).sphere(15.7, 4.7 + sq, 1.7, 1.6, [C.dbrown, C.orange, C.gold, C.yellow]);
  p.rect(15, 4.5 + sq, 2, 0.8, C.black).dot(15, 3.8 + sq, C.white).dot(15.4, 3.8 + sq, C.white);
  p.thin(13.8, 3.6 + sq, 15.4, 2.8 + sq, C.lime).thin(15.4, 2.8 + sq, 17.2, 3.4 + sq, C.lime);
  deco?.(p, f);
  return p.outline();
}

/** Topielec: przygarbiony utopiec o sinej skórze, grzywa wodorostów, świecące oczy w ciemnych oczodołach, szpony (jedna ręka uniesiona do ciosu) i mokre łachmany; kapie z niego woda. */
function lurker(f: number): Painter {
  const p = new Painter(18, 22, HI);
  const sw = [0, 0.6, 0, -0.6][f];
  const skin = [C.dblue, C.dgray, C.lavender, C.lgray], weed = RAMP.green;
  const claws = (x: number, y: number, dy: number): void => { for (const d of [-1, 0, 1]) p.stroke(x + d * 0.8, y, x + d * 1.3, y + dy, C.white); };
  // Wodorosty na plecach (za postacią).
  p.polyShade([[4.4, 3], [13.6, 3], [14.6, 11 + sw * 0.5], [12.6, 13], [5.4, 13], [3.4, 11 - sw * 0.5]], [C.black, C.teal, C.dgreen, C.dgreen]);
  // Nogi w rozkroku z płetwiastymi stopami.
  for (const s of [-1, 1]) {
    const x = 9 + s * (3.2 - s * sw * 0.6);
    limb(p, 9 + s * 1.8, 15.6, x, 20, 1.2, 0.9, skin);
    p.polyShade([[x - 1.2, 19.4], [x + 1, 19.4], [x + s * 0.6 + 1.8, 21.2], [x + s * 0.6 - 1.8, 21.2]], skin);
  }
  // Lewa ręka zwisa niemal do ziemi, prawa uniesiona do ciosu.
  limb(p, 5, 9.4, 2.8, 12.8, 1.2, 0.9, skin);
  limb(p, 2.8, 12.4, 3, 16 - sw, 0.9, 0.8, skin);
  claws(3, 16.4 - sw, 2);
  limb(p, 13, 9.4, 15.6, 11.4, 1.2, 0.9, skin);
  limb(p, 15.6, 11.8, 15.4, 7.6 + sw, 0.9, 0.8, skin);
  claws(15.2, 7 + sw, -2);
  // Zapadnięty tułów z żebrami i łachmany.
  p.polyShade([[4.2, 9.6], [6.4, 7.4], [11.6, 7.4], [13.8, 9.6], [12, 15.4], [6, 15.4]], skin);
  for (const y of [10.6, 12, 13.4]) p.thin(6.4, y, 8.4, y + 0.5, C.dblue).thin(11.6, y, 9.6, y + 0.5, C.dblue);
  p.polyShade([[5, 14.4], [13, 14.4], [13.6, 17.2], [12, 16.4], [11, 18.4], [9.4, 16.8], [8, 18.6], [6.8, 16.6], [4.6, 17.8]], RAMP.wood).thin(5.2, 14.8, 12.8, 14.8, C.tan);
  // Głowa: oczodoły, świecące oczy, rozwarta szczęka z zębami.
  p.sphere(9, 5.6, 3.7, 3.8, skin);
  for (const x of [7.3, 10.7]) p.disc(x, 5.4, 1.3, C.navy).rect(x - 0.6, 5, 1.3, 1.1, C.cyan).dot(x - 0.3, 5, C.white);
  p.rect(7.2, 7.4, 3.7, 1.7, C.black);
  for (const x of [7.4, 8.4, 9.4, 10.3]) p.dot(x, 7.4, C.white).dot(x + 0.3, 8.7, C.lgray);
  // Grzywa wodorostów: czapa i kosmyki po bokach oraz na czole.
  p.sphere(9, 2.8, 4.3, 2.1, weed);
  for (const [x, l, s] of [[5.2, 8, -1], [6.6, 3, -1], [11.6, 2.6, 1], [12.8, 7.4, 1]] as const) p.stroke(x, 2.8, x + s * 0.3 + sw * 0.5, 2.8 + l, s < 0 ? C.lime : C.green);
  p.stroke(9, 2, 9.4 + sw * 0.4, 4.4, C.green);
  // Kapiące krople.
  p.spot(3.2, 19.4 + (f % 2), C.cyan).spot(14.8, 13.6 + (f % 2) * 1.4, C.cyan);
  return p.outline();
}

/** Salamandra: ognista jaszczurka na krępych łapach, plamisty grzbiet z grzebieniem płomieni, gruby ogon z żarem na końcu (4 klatki chodu). */
function salamander(f: number): Painter {
  const p = new Painter(24, 15, HI);
  const w = [0, 1, 0, -1][f], far = [C.ddbrown, C.dred, C.rust, C.orange];
  const leg = (x: number, o: number, ramp: readonly number[]): void => {
    limb(p, x, 10.4, x + 0.6 + o, 13, 1.3, 0.8, ramp);
    p.polyShade([[x + o - 0.6, 12.6], [x + o + 1.6, 12.6], [x + o + 2.6, 14.2], [x + o - 0.8, 14.2]], ramp);
  };
  leg(9.4, -w, far);
  leg(17, w, far);
  // Ogon zwężający się w łuk z płomieniem na końcu.
  for (const [x, y, r] of [[2.4, 6.4, 0.9], [3.2, 8, 1.2], [4.6, 9.2, 1.6], [6.6, 9.6, 2.1]] as const) p.sphere(x, y + w * (6.6 - x) * 0.12, r, r, RAMP.fire);
  p.poly([[1.2, 7 + w * 0.6], [3.6, 6.8 + w * 0.6], [2 + (f % 2) * 0.8, 2 + w * 0.5]], C.orange).poly([[1.7, 7 + w * 0.6], [3.1, 6.8 + w * 0.6], [2.2 + (f % 2) * 0.6, 3.8 + w * 0.5]], C.yellow);
  // Grzebień płomieni na grzbiecie.
  for (let k = 0; k < 5; k++) {
    const x = 8 + k * 2.3, h = 3 + ((k * 2 + f) % 3) * 0.7;
    const tip = x - 0.8 + ((k + f) % 2) * 0.6;
    p.poly([[x - 1.4, 8], [x + 1.4, 8], [tip, 7 - h]], C.orange).poly([[x - 0.8, 8], [x + 0.9, 8], [tip, 8 - h]], (k + f) % 2 ? C.yellow : C.gold);
  }
  // Tułów z jasnym brzuchem i ciemnymi plamami.
  p.sphere(12, 9.4, 6.8, 3.1, RAMP.fire).sphere(12.6, 11.4, 5, 1, [C.orange, C.gold, C.yellow, C.yellow]);
  for (const [x, y] of [[8.6, 8.4], [11.6, 7.8], [14.2, 8.8], [10.4, 9.8]] as const) p.sphere(x, y, 0.9, 0.6, [C.dred, C.dred, C.dred, C.rust]);
  leg(6.8, w, RAMP.fire);
  leg(14.4, -w, RAMP.fire);
  // Szeroki łeb: pysk, linia ust, wielkie oko.
  p.sphere(18.8, 8.6, 3.4, 2.9, RAMP.fire).sphere(21, 9.4, 2.3, 1.8, RAMP.fire);
  p.thin(18, 10.6, 20, 10.4, C.dred).thin(20, 10.4, 23, 9.6, C.dred).dot(22.4, 8.6, C.dred);
  p.sphere(19.5, 7.5, 1.2, 1.1, [C.lime, C.lime, C.yellow, C.white]).rect(19.6, 6.8, 0.7, 1.5, C.black);
  p.stroke(18, 5.8, 20.8, 6.8, C.dred);
  return p.outline();
}

/** Skorpion: opancerzone segmenty, gruby ogon zawinięty nad grzbietem z jarzącym się żądłem-celownikiem, rozwarte szczypce i nogi na zmianę (4 klatki). */
function scorpion(f: number, deco?: Deco): Painter {
  const p = new Painter(24, 19, HI);
  const l = f % 2 ? 0.5 : -0.5;
  // Nogi z kolanem: dalsze ciemne, bliższe jasne.
  const legs = (y: number, c: number): void => {
    for (let k = 0; k < 4; k++) {
      const x = 7.6 + k * 2.6, d = k < 2 ? -1 : 1, o = (k + f) % 2 ? 0.5 : -0.5;
      p.stroke(x, y, x + d * 1.5, y + 1.2, c).stroke(x + d * 1.5, y + 1.2, x + d * 2.1 + o, y + 4, c);
    }
  };
  legs(12.8, C.dbrown);
  // Dalsze szczypce.
  const claw = (x: number, y: number, r: number, ramp: readonly number[]): void => {
    p.sphere(x, y, r, r * 0.85, ramp);
    p.polyShade([[x + 0.2, y - r * 0.8], [x + r * 2, y - r * 0.7 - l], [x + r * 0.9, y + 0.1]], ramp).polyShade([[x + 0.2, y + r * 0.8], [x + r * 1.9, y + r * 0.6 + l], [x + r * 0.9, y - 0.1]], ramp);
  };
  limb(p, 16.4, 12, 19, 9.4, 1, 0.8, RAMP.fire);
  claw(20, 8.6, 1.8, RAMP.fire);
  // Ogon: segmenty od grubego do cienkiego, żądło z żarem.
  for (const [x, y, r] of [[4.8, 11, 2.3], [3, 8.4, 2], [3, 5.6, 1.8], [4.9, 3.5, 1.7], [7.5, 2.9, 1.7]] as const) p.sphere(x, y, r, r * 0.92, RAMP.gold);
  p.polyShade([[7.8, 1.4], [10.6, 2.2 + l * 0.4], [12.4, 5 + l], [10, 4.4 + l * 0.5], [8, 4.4]], [C.dred, C.red, C.hotpink, C.salmon]).dot(11.6, 4.4 + l, C.white).dot(11.9, 4.7 + l, C.white);
  // Pancerz z zachodzących płyt.
  for (const [x, y, rx, ry] of [[7, 12.2, 3, 2.6], [10, 11.8, 3.4, 3.1], [13, 11.9, 3.3, 3], [16, 12.4, 2.9, 2.5]] as const) p.sphere(x, y, rx, ry, RAMP.gold);
  for (const x of [8.6, 11.6, 14.4]) p.thin(x, 9.4, x + 0.8, 12, C.orange).thin(x + 0.8, 12, x, 14.6, C.orange);
  legs(14, C.orange);
  // Głowa: oczy i szczękoczułki.
  p.rect(16.4, 11, 1, 1, C.black).rect(18, 11.2, 0.7, 1, C.black).dot(16.4, 11, C.white).dot(18, 11.2, C.white);
  // Bliższe szczypce.
  limb(p, 17, 13.8, 19, 15.2, 1.1, 0.9, RAMP.gold);
  claw(20, 15, 2, RAMP.gold);
  deco?.(p, f);
  return p.outline();
}

/** Rozszczepieniec: żywa geoda pęknięta zygzakiem na dwie skalne połówki; w szczelinie kryształy i pulsujący rdzeń, na każdej połówce gniewne oko (w klatkach 2-3 rozchyla się mocniej). */
function splitter(f: number, deco?: Deco): Painter {
  const p = new Painter(18, 18, HI);
  const gap = f >= 2 ? 1 : 0.5, pulse = f % 2 === 1;
  const zig = [[0, 2], [-1, 4.4], [0.6, 6.8], [-1.2, 9], [0.6, 11.2], [-0.8, 13.4], [0, 16]] as const;
  // Wnętrze geody: kryształ widoczny w szczelinie, z białym rdzeniem.
  p.polyShade([[9 - gap - 1.6, 3.4], [9 + gap + 1.6, 3.4], [9 + gap + 2, 14.6], [9 - gap - 2, 14.6]], RAMP.blue);
  for (let i = 1; i < zig.length; i++) p.stroke(9 + zig[i - 1][0], zig[i - 1][1], 9 + zig[i][0], zig[i][1], pulse ? C.white : C.cyan);
  // Skorupa: graniaste połówki, lewa w świetle, prawa w cieniu.
  const outer = [[2.8, 2.4], [5.6, 4.6], [7.2, 8.2], [6.9, 11.8], [5, 14.8], [2.4, 16.4]] as const;
  for (const s of [-1, 1]) {
    const cx = 9 + s * gap, ramp = s < 0 ? [C.navy, C.plum, C.pink, C.salmon] : [C.black, C.navy, C.plum, C.pink];
    p.polyShade([[cx, 1.6], ...outer.map(([x, y]): [number, number] => [cx + s * x, y]), [cx, 16.4], ...[...zig].reverse().slice(1, -1).map(([x, y]): [number, number] => [cx + x, y])], ramp);
    // Płyty skały i kryształowe drzazgi na barkach.
    p.thin(cx + s * 5.4, 4.8, cx + s * 4, 6, s < 0 ? C.plum : C.navy).thin(cx + s * 6.8, 11.6, cx + s * 4.4, 11.8, s < 0 ? C.plum : C.navy).thin(cx + s * 4.4, 11.8, cx + s * 3.4, 14.6, s < 0 ? C.plum : C.navy);
    p.polyShade([[cx + s * 2.6, 3.4], [cx + s * 4.6, 4.8], [cx + s * 5, 0.8]], [C.dblue, C.blue, C.cyan, C.white]);
    // Oko pod gniewną krawędzią.
    p.poly([[cx + s * 5.6, 6.8], [cx + s * 2.2, 8.4], [cx + s * 2.6, 10.4], [cx + s * 5.2, 10]], C.black);
    p.rect(cx + s * 3.9 - 0.7, 8.3, 1.4, 1.3, pulse ? C.white : C.cyan).dot(cx + s * 3.9 - 0.7, 8.3, C.white);
  }
  deco?.(p, f);
  return p.outline();
}

/** Odbicie: lustrzany sobowtór — rycerz z tafli szkła (jasne, ciemne i odbijające niebo), hełm z wizjerem, ukośne refleksy, rysy i szklany miecz. */
function mirror(f: number, deco?: Deco): Painter {
  const p = new Painter(18, 22, HI);
  const glass = [C.slate, C.lavender, C.lgray, C.white], dark = [C.navy, C.slate, C.lavender, C.lgray], sky = [C.dblue, C.blue, C.cyan, C.white];
  const fl = f % 2 ? 0.4 : 0;
  // Płaszcz z tafli: lewa jasna, prawa ciemna, środkowa odbija niebo; poszarpany dół.
  p.polyShade([[9, 7], [4, 9], [3, 20], [6, 18], [9, 21]], glass);
  p.polyShade([[9, 7], [14, 9], [15, 20], [12, 18], [9, 21]], dark);
  p.polyShade([[9, 9], [11.4, 12], [9, 18], [6.6, 12]], sky);
  // Ukośne refleksy (przesuwają się z klatkami) i rysy.
  const o = f * 1.2;
  p.thin(4 + o * 0.5, 15 - o, 7 + o * 0.5, 11 - o, C.white).thin(5 + o * 0.5, 16 - o, 7.6 + o * 0.5, 12.6 - o, C.white);
  p.thin(12, 10, 13.4, 14, C.slate).thin(13.4, 14, 12.6, 16, C.slate).thin(5, 18, 6.4, 15.6, C.lavender);
  // Naramienniki-odłamki.
  p.polyShade([[3, 9.6], [6, 7.6], [5.4, 10.4]], glass).polyShade([[15, 9.6], [12, 7.6], [12.6, 10.4]], dark);
  // Hełm: fasetowany romb z wizjerem i cyjanowymi oczami.
  p.polyShade([[9, 1], [12.4, 4.6], [11.6, 8], [6.4, 8], [5.6, 4.6]], glass);
  p.polyShade([[9, 1], [12.4, 4.6], [11.6, 8], [9, 8]], dark);
  p.rect(6.4, 4.6, 5.2, 1.2, C.black).dot(7.6, 4.8, C.cyan).dot(10.4, 4.8, C.cyan).dot(6.8, 2.8, C.white);
  // Szklane ostrze z jelcem w wyciągniętej dłoni.
  p.thin(13.6, 11, 16, 11.6, C.lavender);
  p.thin(15, 10.6, 17.6, 11.4, C.gold);
  p.polyShade([[16, 11], [17.4, 1.6 + fl], [18, 2 + fl], [17, 11.4]], sky).thin(16.8, 10, 17.6, 2.4 + fl, C.white);
  deco?.(p, f);
  return p.outline();
}

/**
 * Takezo: ronin na wzór Musashiego — granatowa hakama, szare kimono z brązowym pasem, związane włosy i czerwona opaska,
 * długi miecz w prawej dłoni (w górę), krótki w lewej (w dół). 4 klatki chodu, pole opaski powiewa.
 */
function takezo(f: number): Painter {
  const p = new Painter(22, 21, HI);
  const o = f % 2 === 1 ? -1 : 0;
  const flow = [0, 1, 0, -1][f];
  legs(p, f, 8, 11, 16, 2, C.black, C.dbrown);
  // Hakama: szerokie spodnie z fałdami.
  p.polyShade([[6.5, 12.5 + o], [14.5, 12.5 + o], [16, 18], [12, 18], [10.5, 15.5], [9, 18], [5, 18]], [C.black, C.navy, C.dblue, C.blue]);
  p.thin(8.2, 13.5 + o, 7, 17.8, C.navy).thin(12.8, 13.5 + o, 14, 17.8, C.navy).thin(10.5, 13 + o, 10.5, 15.4, C.navy);
  // Kimono z zakładką i pas obi.
  p.sphere(10.5, 10.5 + o, 4.4, 3.4, [C.slate, C.dgray, C.lavender, C.lgray]);
  p.thin(8.6, 8 + o, 11, 12 + o, C.lgray).thin(12.4, 8 + o, 11, 12 + o, C.slate);
  p.rect(6.5, 12 + o, 8, 1.2, C.dbrown).thin(6.5, 12 + o, 14.5, 12 + o, C.brown);
  // Głowa: dzika fryzura z kokiem, czerwona opaska z powiewającymi końcami.
  p.sphere(10.5, 6.3 + o, 3.3, 3.2, RAMP.skin);
  p.polyShade([[7, 5.8 + o], [7.5, 2.8 + o], [9.5, 2 + o], [12, 2.2 + o], [14, 3.5 + o], [14, 6 + o], [12.5, 4.4 + o], [8.5, 4.4 + o]], [C.black, C.black, C.navy, C.slate]);
  p.sphere(11, 1.2 + o, 1.2, 1, [C.black, C.black, C.navy, C.slate]);
  p.rect(7.3, 4.2 + o, 6.6, 0.9, C.red).thin(7.3, 4.2 + o, 13.9, 4.2 + o, C.salmon);
  p.thin(7.4, 4.6 + o, 5.5, 5.5 + o + flow * 0.4, C.red).thin(7.4, 4.9 + o, 5.8, 6.4 + o + flow * 0.5, C.dred);
  eyeAt(p, 9.6, 6.3 + o, C.black);
  eyeAt(p, 11.8, 6.3 + o, C.black);
  p.thin(9, 5.6 + o, 10.2, 5.8 + o, C.black).thin(11.4, 5.8 + o, 12.6, 5.6 + o, C.black);
  p.dot(10.7, 8 + o, C.dbrown).thin(9.5, 9 + o, 11.8, 9 + o, C.dbrown);
  // Długi miecz w prawej dłoni (w górę, w przód) i krótki w lewej (w dół).
  p.polyShade([[15.4, 9.6 + o], [21.2, 0.6 + o], [21.8, 1 + o], [16.2, 10.2 + o]], [C.slate, C.lavender, C.lgray, C.white]);
  p.thin(15.8, 9.4 + o, 21.3, 1 + o, C.white);
  p.stroke(14.4, 9 + o, 16.4, 10.8 + o, C.gold);
  p.thin(15.4, 10.6 + o, 14.2, 12.4 + o, C.dblue).thin(15.7, 10.8 + o, 14.5, 12.6 + o, C.navy);
  p.polyShade([[5.4, 13.6 + o], [2, 18 + o], [2.6, 18.4 + o], [6, 14.1 + o]], [C.slate, C.lavender, C.lgray, C.white]);
  p.stroke(4.6, 13 + o, 6.8, 14.2 + o, C.gold);
  p.thin(6.2, 12.6 + o, 7, 11.6 + o, C.dblue);
  p.sphere(14.6, 10.6 + o, 1, 0.9, RAMP.skin).sphere(6.4, 13 + o, 0.9, 0.8, RAMP.skin);
  return p.outline();
}

/** Dodatek rysowany na postaci przed obrysem (wersje minibossów: korony, zbroje, przebarwienia). */
type Deco = (p: Painter, f: number) => void;

/** Złota korona z klejnotem: środek `x`, dół `y`, szerokość `w`. */
function crown(p: Painter, x: number, y: number, w: number, gem: number = C.red): void {
  const h = w * 0.55;
  p.polyShade([[x - w / 2, y], [x - w / 2, y - h], [x - w / 4, y - h * 0.5], [x, y - h * 1.1], [x + w / 4, y - h * 0.5], [x + w / 2, y - h], [x + w / 2, y]], RAMP.gold);
  p.thin(x - w / 2, y - 0.2, x + w / 2, y - 0.2, C.orange).dot(x, y - h * 0.4, gem).dot(x - 0.2, y - h * 0.5, C.white);
}

/**
 * Minibossy (strażnicy aktów, skala 2): ciało zwykłego wroga z własnymi insygniami, żeby nie wyglądały jak powiększony zwykły wróg.
 */
const MINIBOSSES: Record<string, (f: number) => Painter> = {
  // Król dzików: korona, złote kły, blizna przez oko.
  boarking: (f) => boar(f, (p, k) => {
    const b = k % 2 ? -0.5 : 0;
    crown(p, 17.4, 5.4 + b, 5.4);
    p.polyShade([[18.4, 12 + b], [20.4, 12.8 + b], [21.2, 11.4 + b], [20.8, 8.4 + b], [19.8, 10.8 + b]], RAMP.gold);
    p.thin(17.6, 6.8 + b, 19.6, 10 + b, C.salmon);
  }),
  // Matrona ropuch: korona z lilii z lotosem między oczami.
  toadqueen: (f) => toad(f, (p, k) => {
    const sq = k === 3 ? 0.6 : 0;
    p.sphere(14.6, 3.2 + sq, 2.6, 1, [C.teal, C.dgreen, C.green, C.lime]);
    for (const dx of [-1.2, 0, 1.2]) p.polyShade([[14.6 + dx - 0.7, 3 + sq], [14.6 + dx + 0.7, 3 + sq], [14.6 + dx * 1.2, 0.6 + sq - (dx ? 0 : 0.6)]], [C.plum, C.pink, C.salmon, C.white]);
  }),
  // Tyran piasku: karmazynowy pancerz i złota korona kolców na grzbiecie.
  sandtyrant: (f) => scorpion(f, (p) => {
    p.recolor([C.black, C.ddbrown, C.dred, C.red, C.orange]);
    for (const x of [7, 10, 13]) p.polyShade([[x - 1.1, 9.8], [x + 1.1, 9.8], [x - 0.4, 6.6]], RAMP.gold);
  }),
  // Strzaskany rycerz: przyciemnione szkło, czerwony wizjer, pęknięcia z żarem.
  shatterknight: (f) => mirror(f, (p) => {
    p.recolor([C.black, C.black, C.navy, C.slate, C.dgray]);
    p.rect(6.4, 4.6, 5.2, 1.2, C.black).dot(7.6, 4.8, C.red).dot(10.4, 4.8, C.red);
    p.thin(6, 12, 8, 16, C.hotpink).thin(12, 10, 13, 13, C.hotpink);
  }),
  // Pryzmat pustki: geoda w barwach pustki z krążącymi okruchami.
  voidprism: (f) => splitter(f, (p, k) => {
    p.recolor([C.black, C.navy, C.plum, C.pink, C.hotpink]);
    for (let i = 0; i < 4; i++) {
      const a = k * (Math.PI / 4) + (i * Math.PI) / 2;
      p.dot(9 + Math.cos(a) * 8.4, 9 + Math.sin(a) * 8.4, i % 2 ? C.cyan : C.white);
    }
  }),
  // Strażnik skarbca: złote okucia kryształu i korona nad szczytem.
  vaultwarden: (f) => sentinel(f, (p, k) => {
    const o = k % 2 ? 0 : 1;
    p.thin(3, 9 + o, 17, 9 + o, C.gold).thin(10, 1.4 + o, 10, 20.6 + o, C.gold);
    crown(p, 10, 2 + o, 5, C.cyan);
  }),
  // Strażnik lochu: rogi, kajdany z łańcuchem i żarzące się runy.
  dungeonkeeper: (f) => golem(f, (p, k) => {
    const bob = k % 2 === 1 ? -1 : 0;
    p.polyShade([[9, 3 + bob], [7, -0.4 + bob], [10.2, 2.4 + bob]], RAMP.bone).polyShade([[16, 3 + bob], [18, -0.4 + bob], [14.8, 2.4 + bob]], RAMP.bone);
    p.rect(2.4, 15 + bob, 5, 1.4, C.dgray).rect(18, 15 + bob, 5, 1.4, C.dgray);
    for (let x = 7.6; x < 18; x += 1.7) p.ring(x, 16.6 + bob + Math.sin(((x - 7.6) / 10.2) * Math.PI) * 1.8, 1, 0.5, C.white);
    for (const [x, y] of [[10, 12.5], [15, 12.5], [12.5, 10]] as const) p.dot(x, y + bob, C.orange);
  }),
};

/** Bryła lodowatego kryształu na barku golema: ostrze o podstawie (x, y), wysokości `h`, pochylone o `lean`. */
function shard(p: Painter, x: number, y: number, h: number, lean: number): void {
  p.poly([[x - 1.2, y], [x + lean, y - h], [x + 0.2, y]], C.salmon).poly([[x + 0.2, y], [x + lean, y - h], [x + 1.3, y]], C.pink);
}

/**
 * Odmiany pospolitych wrogów w biomach 1-4 (biom 0 = wygląd podstawowy): ta sama sylwetka, rozmiar i klatki,
 * inny materiał i dodatki, dobrane tak, żeby odcinały się od podłoża. Kolor pocisków się nie zmienia.
 */
const LOOKS: Record<string, ((f: number) => Painter)[]> = {
  slime: [
    // Bagno: szlam z mułu, na grzbiecie kępa rzęsy.
    (f) => slimeOf(f, [C.ddbrown, C.dbrown, C.brown, C.brown], C.ddbrown, (p, cy, ry) => {
      for (const [x, d] of [[8, 0.94], [10.6, 0.98], [13, 0.86], [14.8, 0.68]] as const) p.sphere(x, cy - ry * d + 0.3, 1.8, 0.9, [C.teal, C.dgreen, C.green, C.lime]);
      p.spot(5, cy + 1.6, C.green).spot(15.4, cy - 0.4, C.green).spot(9, cy + 3.8, C.dgreen);
    }),
    // Pustkowie: szlam z popiołu, w środku żarzą się węgle.
    (f) => slimeOf(f, [C.slate, C.dgray, C.lavender, C.lgray], C.slate, (p, cy) => {
      for (const [x, y] of [[5, cy + 1.4], [14.4, cy + 2.6], [9.6, cy - 2.8], [11, cy + 3.8]] as const) p.sphere(x, y, 1.1, 0.9, [C.rust, C.orange, C.orange, C.gold]);
    }),
    // Otchłań: różowa galareta z odłamkami kryształu na grzbiecie.
    (f) => slimeOf(f, [C.plum, C.pink, C.salmon, C.salmon], C.plum, (p, cy, ry) => {
      for (const [x, h, l] of [[11.4, 2.6, 0.2], [13.8, 2, 1]] as const) p.poly([[x - 1.1, cy - ry * 0.74], [x + l, cy - ry * 0.74 - h], [x + 0.2, cy - ry * 0.74]], C.white).poly([[x + 0.2, cy - ry * 0.74], [x + l, cy - ry * 0.74 - h], [x + 1.2, cy - ry * 0.7]], C.lavender);
    }),
    // Pustka: mglista galareta z uwięzionymi gwiazdami.
    (f) => slimeOf(f, [C.slate, C.dgray, C.lavender, C.lavender], C.navy, (p, cy) => {
      for (const [x, y] of [[5, cy + 1.6], [14.6, cy + 2.4], [10, cy - 3], [11.4, cy + 3.8]] as const) p.thin(x - 0.8, y, x + 0.8, y, C.white).thin(x, y - 0.8, x, y + 0.8, C.white);
    }),
  ],
  bat: [
    (f) => bat(f, (p) => p.swap({ [C.navy]: C.ddbrown, [C.black]: C.ddbrown, [C.plum]: C.brown, [C.pink]: C.clay, [C.salmon]: C.tan })),
    (f) => bat(f, (p) => p.swap({ [C.navy]: C.black, [C.plum]: C.slate, [C.pink]: C.dgray, [C.salmon]: C.lavender, [C.hotpink]: C.gold, [C.dred]: C.orange })),
    (f) => bat(f, (p) => p.swap({ [C.navy]: C.dgray, [C.black]: C.slate, [C.plum]: C.lavender, [C.pink]: C.lgray, [C.salmon]: C.white })),
    (f) => bat(f, (p) => p.swap({ [C.navy]: C.plum, [C.black]: C.plum, [C.plum]: C.pink, [C.pink]: C.salmon, [C.salmon]: C.peach })),
  ],
  eye: [
    (f) => eye(f, [C.teal, C.dgreen, C.green, C.lime], [C.teal, C.dgreen, C.green, C.lime]),
    (f) => eye(f, [C.dred, C.rust, C.orange, C.yellow], [C.ddbrown, C.dbrown, C.dbrown, C.brown]),
    (f) => eye(f, [C.navy, C.plum, C.pink, C.salmon], [C.slate, C.dgray, C.lavender, C.lavender]),
    (f) => eye(f, [C.black, C.navy, C.slate, C.lavender], [C.navy, C.plum, C.plum, C.pink]),
  ],
  golem: [
    // Bagno: porośnięty mchem, na barkach świecące grzyby.
    (f) => golem(f, (p, k) => {
      const b = k % 2 ? -1 : 0, sw = [0, 1, 0, -1][k];
      p.swap({ [C.dblue]: C.dgreen, [C.blue]: C.green, [C.cyan]: C.lime });
      const moss = [C.teal, C.dgreen, C.green, C.lime];
      for (const [x, y, w] of [[4.4, 7 + sw + b, 3], [20.4, 7 - sw + b, 3], [12.6, 2 + b, 2.8], [9.4, 17 + b, 1.8], [16, 9 + b, 1.6]] as const) p.sphere(x, y, w, 1.1, moss);
      for (const [x, y] of [[2.2, 9 + sw + b], [6, 8.6 + sw + b], [22.4, 9 - sw + b], [18, 13 + b]] as const) p.thin(x, y - 1.4, x, y + 1.8, C.green);
      for (const [x, y] of [[3.6, 5.8 + sw + b], [21.6, 5.8 - sw + b]] as const) p.rect(x - 0.4, y - 1, 0.8, 1.6, C.lgray).sphere(x, y - 1.6, 1.7, 1.1, [C.dblue, C.blue, C.cyan, C.white]);
    }),
    // Pustkowie: bazalt z żarem w szczelinach.
    (f) => golem(f, (p, k) => {
      const b = k % 2 ? -1 : 0, sw = [0, 1, 0, -1][k];
      p.swap({ [C.navy]: C.black, [C.slate]: C.navy, [C.dgray]: C.navy, [C.lavender]: C.slate, [C.lgray]: C.dgray, [C.white]: C.lavender, [C.dblue]: C.rust, [C.blue]: C.orange, [C.cyan]: C.gold, [C.green]: C.slate, [C.lime]: C.dgray });
      for (const [x0, y0, x1, y1] of [[8, 9.4, 9.8, 11], [9.8, 11, 9, 14.6], [17, 9, 15.4, 12], [15.4, 12, 16.6, 15], [11.6, 16, 13, 17.4]] as const) p.stroke(x0, y0 + b, x1, y1 + b, C.orange).thin(x0, y0 + b, x1, y1 + b, C.gold);
      p.stroke(3, 9.6 + sw + b, 5.6, 11 + sw + b, C.orange).stroke(22, 9.6 - sw + b, 19.6, 11 - sw + b, C.orange);
    }),
    // Otchłań: z barków i głowy wyrastają kryształy.
    (f) => golem(f, (p, k) => {
      const b = k % 2 ? -1 : 0, sw = [0, 1, 0, -1][k];
      p.swap({ [C.green]: C.lavender, [C.lime]: C.lgray, [C.dblue]: C.plum, [C.blue]: C.pink, [C.cyan]: C.salmon });
      for (const [x, y, h, l] of [[2.6, 8.4 + sw + b, 3.6, -1.2], [5, 7.4 + sw + b, 5, -0.4], [22.4, 8.4 - sw + b, 3.6, 1.2], [20, 7.4 - sw + b, 5, 0.4]] as const) shard(p, x, y, h, l);
    }),
    // Pustka: kamień z innego świata, jasne pęknięcia i zimny rdzeń.
    (f) => golem(f, (p, k) => {
      const b = k % 2 ? -1 : 0;
      p.swap({ [C.navy]: C.black, [C.slate]: C.plum, [C.dgray]: C.plum, [C.lavender]: C.pink, [C.lgray]: C.salmon, [C.green]: C.pink, [C.lime]: C.salmon, [C.dblue]: C.navy, [C.blue]: C.lavender, [C.cyan]: C.white, [C.orange]: C.lgray, [C.yellow]: C.white });
      for (const [x0, y0, x1, y1] of [[8, 9.4, 9.8, 11], [9.8, 11, 9, 14.6], [17, 9, 15.4, 12], [15.4, 12, 16.6, 15]] as const) p.thin(x0, y0 + b, x1, y1 + b, C.white);
    }),
  ],
};

/** Sprite wroga w danym biomie: '<wróg>.<biom>', gdy ma tam własną odmianę, inaczej bez zmian. */
export const biomeLook = (sprite: string, biome: number): string => (LOOKS[sprite]?.[biome - 1] ? `${sprite}.${biome}` : sprite);

export const ACTORS: Record<string, (f: number) => Painter> = {
  kestra, borgun, ignara, morwen, vesper, aurel, takezo, wraith, wraithbig, angel, angelbig, slime, goldslime, bat, golem, eye, wisp, spinner, cultist, sentinel, mimic, stag,
  shieldbearer, summoner, kamikaze, blinker, weaver, boar, thornling, toad, lurker, salamander, scorpion, splitter, mirror,
  ...MINIBOSSES,
  ...Object.fromEntries(Object.entries(LOOKS).flatMap(([id, fns]) => fns.map((fn, i) => [`${id}.${i + 1}`, fn]))),
};

/** Bossowie biomów 1-4 (biom 0: Władca Otchłani, `lich`). Wszyscy 37×38, 4 klatki: oddech / puls / ruch detali. */
const BOSS_ART: ((f: number) => Painter)[] = [swampQueen, magmaLord, voidEye, voidHeart];

/** Boss biomu `i` (sprite 'boss<i>'): biom 0 i nieznane — Władca Otchłani w kolorach biomu. */
export function boss(b: Biome, f: number, i: number): Painter {
  return i >= 1 && BOSS_ART[i - 1] ? BOSS_ART[i - 1](f) : lich(b, f);
}

/** Królowa Bagien: rozdęta ropucha-królowa w płaszczu z szuwarów, siedzi na potężnych udach; korona z lilii z lotosem, gniewne ślepia, szeroka paszcza, w jednej łapie kostur z pałki wodnej, w drugiej kula błota (4 klatki: oddech, kapiące błoto). */
function swampQueen(f: number): Painter {
  const p = new Painter(37, 38, HI);
  const o = f % 2 ? 0 : 1, wave = (f >> 1) & 1;
  const mud = [C.black, C.ddbrown, C.dbrown, C.brown], skin = RAMP.green, weed = [C.black, C.teal, C.teal, C.dgreen];
  // Płaszcz z szuwarów: szeroki, z postrzępionym dołem.
  const hem: [number, number][] = [];
  for (let k = 0; k <= 10; k++) hem.push([34.5 - k * 3.2, k % 2 ? 31 : 35.5 + ((k / 2 + wave) % 2) * 0.8]);
  p.polyShade([[9, 13 + o], [28, 13 + o], [33.4, 22 + o], ...hem, [3.6, 22 + o]], weed);
  for (const [x0, x1] of [[9, 5.4], [11.4, 8.6], [25.6, 28.4], [28, 31.6]] as const) p.thin(x0, 17 + o, x1, 31, C.dgreen);
  // Kostur z pałki wodnej.
  p.stroke(3.2, 9, 3.2, 36, C.dbrown).thin(3.2, 9.5, 3.2, 35.5, C.brown);
  p.sphere(3.5, 6.6, 1.8, 3.6, RAMP.wood).thin(3.5, 1.6, 3.5, 3.4, C.tan).stroke(3.4, 13, 1, 9.6, C.green).stroke(3.8, 13, 6.4, 9, C.lime);
  // Uda w przysiadzie i płetwiaste stopy.
  for (const s of [-1, 1]) {
    p.sphere(18.5 + s * 9.6, 30, 5.4, 4.8, skin);
    p.polyShade([[18.5 + s * 5.4, 34], [18.5 + s * 11, 33.4], [18.5 + s * 15, 37], [18.5 + s * 3.6, 37]], skin);
    for (const d of [7, 10.4]) p.thin(18.5 + s * d, 35, 18.5 + s * (d + 0.6), 36.8, C.teal);
  }
  // Rozdęte ciało z jasnym brzuchem w fałdach.
  p.sphere(18.5, 23 + o, 11.2, 10.4, skin);
  p.sphere(18.5, 26 + o, 8, 7.4, [C.dgreen, C.tan, C.cream, C.cream]);
  for (const [y, w] of [[25, 6.4], [28, 6.6], [31, 5]] as const) p.thin(18.5 - w, y + o, 18.5 - w * 0.4, y + 0.8 + o, C.tan).thin(18.5 - w * 0.4, y + 0.8 + o, 18.5 + w * 0.4, y + 0.8 + o, C.tan).thin(18.5 + w * 0.4, y + 0.8 + o, 18.5 + w, y + o, C.tan);
  // Ramiona: lewe na kosturze, prawe unosi kapiącą kulę błota.
  limb(p, 9, 18.6 + o, 5.2, 23 + o, 2.6, 1.8, skin).sphere(3.8, 23.4 + o, 2.3, 1.9, skin);
  for (const d of [-0.9, 0.1, 1.1]) p.thin(2.4, 23.4 + d + o, 4.2, 23.4 + d + o, C.dgreen);
  limb(p, 28, 18.6 + o, 32, 23 + o, 2.6, 1.8, skin);
  p.sphere(33, 20 + o, 3.2, 3, mud).spot(31.8, 18.6 + o, C.clay).sphere(33, 23 + o, 2.6, 1.4, skin);
  p.spot(34.6, 25.6 + wave * 2.4, C.brown).spot(32, 27.4 - wave * 1.4, C.dbrown);
  // Głowa: szeroki żabi łeb, rozwarta paszcza z językiem.
  p.sphere(18.5, 12.6 + o, 10.4, 6.2, skin);
  p.poly([[9.4, 12.4 + o], [14, 14.2 + o], [23, 14.2 + o], [27.6, 12.4 + o], [25.4, 16.4 + o], [18.5, 18 + o], [11.6, 16.4 + o]], C.black);
  p.sphere(18.5, 16.8 + o, 4.4, 1.2, [C.dred, C.pink, C.salmon, C.salmon]);
  p.thin(9.4, 12.2 + o, 14, 13.9 + o, C.lime).thin(14, 13.9 + o, 23, 13.9 + o, C.lime).thin(23, 13.9 + o, 27.6, 12.2 + o, C.lime);
  p.spot(16.4, 11 + o, C.teal).spot(20.2, 11 + o, C.teal);
  // Brodawki z odblaskiem.
  for (const [x, y] of [[9.4, 19], [27, 19.6], [8.6, 27.6], [28, 28.6], [13, 10.4], [24, 10.4]] as const) p.spot(x, y + o, C.dgreen).dot(x, y + o, C.lime);
  // Wyłupiaste ślepia pod ciężką, gniewną powieką.
  for (const s of [-1, 1]) {
    const x = 18.5 + s * 7;
    p.sphere(x, 7.6 + o, 3.7, 3.5, skin).sphere(x, 8 + o, 2.7, 2.5, [C.dbrown, C.orange, C.gold, C.yellow]);
    p.rect(x - 0.5, 6.6 + o, 1.1, 3, C.black).spot(x - 1.6, 7 + o, C.white);
    p.poly([[x + s * 3.4, 4.6 + o], [x - s * 3.2, 4.6 + o], [x - s * 3, 8 + o], [x + s * 3, 5.8 + o]], C.green).thin(x + s * 3, 5.8 + o, x - s * 3, 8 + o, C.teal);
  }
  // Korona: liście lilii i rozkwitły lotos.
  p.sphere(18.5, 6 + o, 5, 1.5, [C.teal, C.dgreen, C.green, C.lime]);
  for (const [dx, h] of [[-3, 2.6], [3, 2.6], [-1.6, 4], [1.6, 4], [0, 5]] as const) p.polyShade([[18.5 + dx * 0.6 - 1.2, 5.6 + o], [18.5 + dx * 0.6 + 1.2, 5.6 + o], [18.5 + dx * 1.2, 5.6 - h + o]], [C.plum, C.pink, C.salmon, C.white]);
  p.spot(18.2, 4.8 + o, C.yellow);
  return p.outline();
}

/** Żar Pustkowia: olbrzym z bazaltowych płyt, spod których bije lawa — barki-głazy, pięści z magmy w skorupie, masywne nogi, rozżarzona paszcza i korona płomieni (4 klatki: rdzeń i pęknięcia pulsują). */
function magmaLord(f: number): Painter {
  const p = new Painter(37, 38, HI);
  const o = f % 2 ? 0 : 1, hot = f % 2 === 1;
  const rock = [C.black, C.black, C.ddbrown, C.ddbrown, C.dbrown], glow = hot ? C.yellow : C.orange;
  const crack = (pts: readonly (readonly [number, number])[]): void => { for (const [w, c] of [[0, C.rust], [1, glow]] as const) for (let i = 1; i < pts.length; i++) p[w ? 'thin' : 'stroke'](pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], c); };
  // Nogi z bloków: udo, żar w kolanie, goleń i stopa.
  for (const s of [-1, 1]) {
    const x = 18.5 + s * 5.4;
    p.polyShade([[x - 3.4, 26], [x + 3.4, 26], [x + 3, 31.4], [x - 3, 31.4]], rock);
    p.rect(x - 2.6, 30.8, 5.2, 1.4, glow);
    p.polyShade([[x - 3.2, 31.8], [x + 3.2, 31.8], [x + 3.4, 35], [x - 3.4, 35]], rock);
    p.polyShade([[x - 3.6 - (s < 0 ? 1 : 0), 37.2], [x - 3.4, 34.4], [x + 3.4, 34.4], [x + 3.6 + (s > 0 ? 1 : 0), 37.2]], rock);
    crack([[x - 0.6, 33], [x + 0.6, 34.6], [x, 36.6]]);
  }
  // Ramiona i pięści: magma w popękanej skorupie.
  for (const s of [-1, 1]) {
    const x = 18.5 + s * 13.4;
    p.polyShade([[x - 2.6, 16 + o], [x + 2.6, 16 + o], [x + 2.4, 23.4 + o], [x - 2.4, 23.4 + o]], rock);
    p.rect(x - 2, 22.6 + o, 4, 1.2, glow);
    p.sphere(x, 27 + o, 4, 3.8, [C.dred, C.rust, C.orange, C.gold]);
    p.polyShade([[x - 4, 25.4 + o], [x - 1.4, 22.8 + o], [x + 0.6, 25 + o], [x - 1.6, 27.4 + o]], rock).polyShade([[x + 1.2, 23.4 + o], [x + 3.8, 25.4 + o], [x + 3.8, 28 + o], [x + 1.6, 26.6 + o]], rock).polyShade([[x - 2.6, 28.6 + o], [x + 0.6, 28 + o], [x + 1.8, 30.6 + o], [x - 1.6, 30.6 + o]], rock);
  }
  // Tułów: klin z płyt, w szczelinach lawa.
  p.polyShade([[7.6, 13 + o], [12, 10 + o], [25, 10 + o], [29.4, 13 + o], [27.4, 21 + o], [23.6, 28.6 + o], [13.4, 28.6 + o], [9.6, 21 + o]], rock);
  crack([[9.4, 17 + o], [13, 20 + o], [13.4, 24 + o], [18.5, 27 + o], [23.6, 24 + o], [24, 20 + o], [27.6, 17 + o]]);
  crack([[13, 20 + o], [15.6, 19 + o]]);
  crack([[24, 20 + o], [21.4, 19 + o]]);
  p.thin(12, 11 + o, 16, 11 + o, C.clay);
  // Barki-głazy.
  for (const s of [-1, 1]) {
    const x = 18.5 + s * 12.4;
    p.polyShade([[x - 4.4, 13.6 + o], [x - 2.6, 9 + o], [x + 1.8, 8.4 + o], [x + 4.6, 12 + o], [x + 3.4, 16.8 + o], [x - 2.4, 17.4 + o]], rock);
    crack([[x - 1.6, 10.6 + o], [x + 0.4, 13 + o], [x - 0.4, 15.6 + o]]);
  }
  // Rdzeń w piersi.
  p.disc(18.5, 18.6 + o, hot ? 3.8 : 3.4, C.rust).disc(18.5, 18.6 + o, hot ? 2.8 : 2.4, C.orange).disc(18.5, 18.6 + o, hot ? 1.9 : 1.5, C.yellow).disc(18.5, 18.6 + o, 0.9, C.white);
  // Głowa wciśnięta w barki: gniewne szczeliny oczu i paszcza pełna żaru.
  const hs = [[5, 6.6, 5.6], [6, 5.6, 6.6], [5.4, 7, 5], [6.4, 6, 6]][f];
  [14.6, 22.4, 18.5].forEach((x, i) => { // płomienna korona: trzy języki, środkowy na wierzchu
    const h = hs[i] + (i === 2 ? 1.4 : 0), lean = i === 2 ? 0 : i ? 1.6 : -1.6, tip = x + lean + (f % 2 ? 0.5 : -0.5);
    p.poly([[x - 2.6, 7 + o], [x + 2.6, 7 + o], [tip, 7 - h + o]], C.rust).poly([[x - 1.9, 7 + o], [x + 1.9, 7 + o], [tip, 8 - h + o]], C.orange).poly([[x - 1, 7 + o], [x + 1, 7 + o], [tip, 10 - h + o]], C.yellow);
  });
  p.polyShade([[13, 8 + o], [15, 5.4 + o], [22, 5.4 + o], [24, 8 + o], [23.2, 12.6 + o], [20.8, 15 + o], [16.2, 15 + o], [13.8, 12.6 + o]], rock);
  for (const s of [-1, 1]) p.poly([[18.5 + s * 4.2, 7.8 + o], [18.5 + s * 1.2, 9 + o], [18.5 + s * 1.4, 10.2 + o], [18.5 + s * 4, 9.6 + o]], glow).dot(18.5 + s * 2.4 - 0.2, 9 + o, C.white);
  p.poly([[15.4, 11.6 + o], [21.6, 11.6 + o], [20.6, 13.8 + o], [16.4, 13.8 + o]], C.rust).poly([[16, 12 + o], [21, 12 + o], [20.2, 13.4 + o], [16.8, 13.4 + o]], glow);
  for (const x of [16.6, 18.2, 19.8]) p.rect(x, 11.6 + o, 0.7, 0.9, C.black);
  // Iskry unoszące się w górę.
  for (let k = 0; k < 4; k++) p.spot(4 + ((k * 9 + f * 3) % 29), 1 + ((k * 5 + f * 4) % 7), k % 2 ? C.yellow : C.orange);
  return p.outline();
}

/** Oko Pustki: lewitujące oko w mięsistej skorupie z kolcami, kosmiczna tęczówka z gwiazdami i pionową źrenicą, sześć falujących macek, krąg run. */
function voidEye(f: number): Painter {
  const p = new Painter(37, 38, HI);
  const o = f % 2 ? 0 : 1;
  const flesh = [C.black, C.navy, C.plum, C.pink];
  // Macki: łańcuch kul malejących, falują z klatką.
  for (let t = 0; t < 6; t++) {
    const bx = 8 + t * 4.2, ph = f * 0.9 + t * 1.3;
    for (let k = 0; k < 7; k++) {
      const y = 24 + k * 1.9 + o, x = bx + Math.sin(ph + k * 0.7) * (0.6 + k * 0.35), r = 1.7 - k * 0.2;
      p.sphere(x, y, r, r, flesh);
    }
  }
  // Kolce na obrzeżu skorupy.
  for (let k = 0; k < 9; k++) {
    const a = Math.PI + (k * Math.PI) / 8, cx = 18.5 + Math.cos(a) * 12.4, cy = 15 + o + Math.sin(a) * 11.4;
    const tx = 18.5 + Math.cos(a) * 15.6, ty = 15 + o + Math.sin(a) * 14.4;
    p.polyShade([[cx - Math.sin(a) * 1.2, cy + Math.cos(a) * 1.2], [cx + Math.sin(a) * 1.2, cy - Math.cos(a) * 1.2], [tx, ty]], RAMP.bone);
  }
  // Skorupa i powieki.
  p.sphere(18.5, 16 + o, 12.6, 11.4, flesh);
  p.sphere(18.5, 16 + o, 9.4, 8.2, [C.black, C.black, C.navy, C.navy]);
  // Gałka z żyłkami.
  p.sphere(18.5, 16 + o, 8.6, 7.4, RAMP.bone);
  for (const [x0, y0, x1, y1] of [[10.6, 14, 13, 15], [11, 19, 13.4, 17.6], [26.4, 13.4, 24, 15], [26, 19.4, 23.6, 18]] as const) p.thin(x0, y0 + o, x1, y1 + o, C.salmon);
  // Kosmiczna tęczówka z gwiazdami i pionową źrenicą.
  p.sphere(18.5, 16 + o, 5.4, 5.4, [C.navy, C.dblue, C.blue, C.cyan]);
  p.ring(18.5, 16 + o, 5.4, 0.6, C.hotpink).ring(18.5, 16 + o, 3.6, 0.4, C.cyan);
  for (const [x, y] of [[16, 14], [21, 13.4], [20.4, 18.6], [15.6, 18]] as const) p.dot(x, y + o, C.white);
  const pw = f === 2 ? 0.6 : 1.2;
  p.polyShade([[18.5, 11.6 + o], [18.5 + pw, 16 + o], [18.5, 20.4 + o], [18.5 - pw, 16 + o]], [C.black, C.black, C.black, C.navy]);
  p.dot(16.2, 13 + o, C.white).dot(16.6, 13 + o, C.white).dot(16.2, 13.4 + o, C.white);
  // Górna powieka (cień) i krąg run.
  p.thin(10.4, 10 + o, 26.6, 10 + o, C.plum);
  for (let k = 0; k < 8; k++) {
    const a = f * (Math.PI / 8) + (k * Math.PI) / 4;
    p.dot(18.5 + Math.cos(a) * 17.4, 16 + o + Math.sin(a) * 4.4, k % 2 ? C.cyan : C.hotpink);
  }
  return p.outline();
}

/** Serce Pustki: kryształowe serce bijące w rytmie klatek (f=1 skurcz), tętnice u góry, wbite odłamki, jarzący rdzeń, krążące kryształy i macki cienia u dołu. */
function voidHeart(f: number): Painter {
  const p = new Painter(37, 38, HI);
  const beat = f === 1 ? 1 : f === 3 ? 0.5 : 0, s = 1 + beat * 0.08;
  const heart = [C.black, C.navy, C.plum, C.pink], crystal = [C.navy, C.dblue, C.cyan, C.white];
  // Macki cienia pod sercem.
  for (const [x, y, d, n] of [[12.4, 20, -1.1, 8], [24.6, 20, 1.1, 8], [15.4, 24, -0.6, 8], [21.6, 24, 0.6, 8], [18.5, 27, 0, 7]] as const) {
    for (let k = 0; k <= n; k++) p.sphere(x + d * k * 0.9 + Math.sin(f * (Math.PI / 2) + k * 0.9 + x) * 0.9 * (k / n), y + k * 1.35, 2.2 - k * 0.2, 2.1 - k * 0.18, [C.black, C.navy, C.plum, C.pink]);
  }
  // Tętnice.
  for (const [x0, y0, x1, y1, w, ramp] of [[14.6, 11, 12.4, 3, 1.5, [C.navy, C.plum, C.pink, C.salmon]], [23, 11, 25.8, 4, 1.4, [C.black, C.navy, C.plum, C.pink]], [18.8, 11, 18.8, 1.8, 1.9, RAMP.red]] as const) {
    limb(p, x0, y0, x1, y1, w + 0.4, w, ramp).sphere(x1, y1, w + 0.2, w * 0.5, [ramp[2], ramp[2], ramp[3], ramp[3]]).sphere(x1, y1, w * 0.7, w * 0.28, [C.black, C.black, C.black, C.black]);
  }
  // Serce: dwa płaty i spiczasty dół.
  const cx = 18.5, cy = 17;
  p.sphere(cx - 5.4 * s, cy - 3 * s, 6.4 * s, 6 * s, heart).sphere(cx + 5.4 * s, cy - 3 * s, 6.4 * s, 6 * s, heart);
  p.polyShade([[cx - 11.6 * s, cy - 2 * s], [cx + 11.6 * s, cy - 2 * s], [cx, cy + 12 * s]], heart);
  p.thin(cx, cy - 6 * s, cx, cy + 9 * s, C.black);
  for (const [x0, y0, x1, y1] of [[cx - 8, cy - 4, cx - 4, cy + 3], [cx + 7, cy - 6, cx + 4, cy + 2], [cx - 3, cy + 5, cx + 2, cy + 8]] as const) p.thin(x0, y0, x1, y1, C.dred);
  // Wbite odłamki kryształu.
  for (const [x, y, h, d] of [[cx - 8, cy - 7, 5, -1], [cx + 8.4, cy - 6, 6, 1], [cx + 3, cy + 4, 4, 1], [cx - 4, cy + 1, 3.6, -1]] as const) {
    p.polyShade([[x - 1.4, y + 1], [x + 1.4, y + 1], [x + d * 0.8, y - h]], crystal);
  }
  // Jarzący się rdzeń.
  p.disc(cx, cy, 3.4 + beat, C.plum).disc(cx, cy, 2.4 + beat * 0.8, C.hotpink).disc(cx, cy, 1.2, f === 1 ? C.white : C.salmon);
  p.dot(cx - 6, cy - 6, C.white).dot(cx - 5.4, cy - 6.6, C.salmon);
  // Krążące kryształy.
  for (let k = 0; k < 4; k++) {
    const a = f * (Math.PI / 4) + (k * Math.PI) / 2, x = cx + Math.cos(a) * 16, y = cy + Math.sin(a) * 6;
    p.polyShade([[x, y - 2.4], [x + 1.2, y], [x, y + 2.4], [x - 1.2, y]], crystal);
  }
  return p.outline();
}

/**
 * Władca Otchłani 37×38: szata w kolorach biomu (cieniowana, z fałdami, runami i pasem), naramienniki z kolcami, czaszka, korona
 * z klejnotami, pulsujące kule mocy i iskry wokół (4 klatki: oddech, puls kul, krążące iskry, falujący dół szaty).
 */
function lich(b: Biome, f: number): Painter {
  const p = new Painter(37, 38, HI);
  const robe = b.bossRobe;
  const o = f % 2 ? 0 : 1; // klatki parzyste o piksel niżej — "oddech"
  const wave = (f >> 1) & 1;
  // Szata: trapez z falującym, postrzępionym dołem.
  const hem: [number, number][] = [];
  for (let x = 30; x >= 6; x -= 2) hem.push([x, 33.6 + ((x / 2 + wave) % 2 ? 0.8 : 0)]);
  p.polyShade([[12, 16 + o], [24, 16 + o], [30.5, 33.6], ...hem, [5.5, 33.6]], robe);
  for (const x of [10, 14.5, 21.5, 26]) p.thin(x + (x < 18 ? 2 : -2), 19 + o, x + (wave ? 0.5 : -0.5), 33, robe[0]); // fałdy
  p.thin(18, 26, 18, 33.5, robe[0]).thin(12, 16.4 + o, 24, 16.4 + o, robe[3]);
  for (const [x, y] of [[13, 28], [18, 30], [23, 28]] as const) {
    const col = f === 2 ? C.white : b.accent;
    p.dot(x, y, col).dot(x + 0.5, y, col).dot(x, y + 0.5, col).dot(x - 0.5, y + 1, col).dot(x + 1, y + 1, col);
  }
  // Pas z klamrą.
  p.rect(11, 24, 15, 2, C.ddbrown).thin(11, 24, 26, 24, C.dbrown).rect(17, 23.5, 3, 3, C.gold).dot(17.5, 24, C.yellow).dot(18.5, 25, C.dred);
  // Rękawy.
  p.polyShade([[12, 18 + o], [8, 21 + o], [7, 24 + o], [10, 23 + o]], robe).polyShade([[24, 18 + o], [28, 21 + o], [29, 24 + o], [26, 23 + o]], robe);
  // Naramienniki z kolcami.
  for (const sx of [10, 26]) {
    const d = sx < 18 ? -1 : 1;
    p.sphere(sx, 18 + o, 3.6, 2.6, RAMP.stone);
    p.polyShade([[sx - 0.6, 16.2 + o], [sx + 0.6, 16.2 + o], [sx + d * 2.4, 12.6 + o]], RAMP.bone);
    p.dot(sx - 1.5, 17.2 + o, C.white).thin(sx - 3, 19.6 + o, sx + 3, 19.6 + o, C.dgray);
  }
  // Kule mocy z poświatą i krążące iskry.
  const orb = 3.6 + (f % 2 ? 0.8 : 0);
  p.ring(5, 23 + o, orb + 1, 0.5, C.pink).sphere(5, 23 + o, orb, orb, RAMP.purple).dot(4, 21.8 + o, C.white).dot(4.5, 21.8 + o, C.white);
  p.ring(31, 23 + o, orb + 1, 0.5, C.cyan).sphere(31, 23 + o, orb, orb, RAMP.blue).dot(30, 21.8 + o, C.white).dot(30.5, 21.8 + o, C.white);
  for (const [cx, col] of [[5, C.pink], [31, C.cyan]] as const) {
    const a = f * (Math.PI / 2);
    for (const k of [0, Math.PI]) p.dot(cx + Math.cos(a + k) * 5.8, 23 + o + Math.sin(a + k) * 5.8, k ? C.white : col);
  }
  // Czaszka: pęknięcia, oczodoły z żarem, nos, szczęka z zębami.
  p.sphere(18, 11 + o, 7, 7, RAMP.bone);
  p.thin(13, 7.5 + o, 14.5, 10 + o, C.lavender).thin(14.5, 10 + o, 13.8, 11 + o, C.lavender).thin(23, 12.5 + o, 22, 14 + o, C.lavender);
  const glow = f % 2 ? C.red : C.hotpink;
  for (const ex of [15.5, 21.5]) p.sphere(ex, 11.5 + o, 1.8, 1.8, [C.black, C.black, C.navy, C.navy]).rect(ex - 0.5, 11.5 + o, 1, 1, glow).dot(ex - 0.5, 11.5 + o, C.white);
  p.polyShade([[17.2, 13.6 + o], [18.8, 13.6 + o], [18, 15 + o]], [C.black, C.black, C.navy, C.navy]);
  p.rect(14, 16 + o, 8, 2, C.cream).thin(14, 16 + o, 22, 16 + o, C.white);
  for (let x = 15; x < 22; x += 1.5) p.thin(x, 16 + o, x, 18 + o, C.lavender);
  // Korona z klejnotami.
  p.polyShade([[10, 6 + o], [12, 1 + o], [14, 4 + o], [18, 0.2 + o], [22, 4 + o], [24, 1 + o], [26, 6 + o], [26, 7 + o], [10, 7 + o]], RAMP.gold);
  p.thin(10.5, 4.5 + o, 25.5, 4.5 + o, C.yellow).thin(10.5, 6.8 + o, 25.5, 6.8 + o, C.orange);
  for (const [x, col] of [[14, C.hotpink], [18, C.cyan], [22, C.hotpink]] as const) p.disc(x, 5.6 + o, 0.9, col).dot(x - 0.3, 5.2 + o, C.white);
  for (const x of [12, 18, 24]) p.dot(x, 1.2 + o, C.white);
  return p.outline();
}
