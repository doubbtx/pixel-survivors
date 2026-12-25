import { C, RAMP } from '../core/palette';
import type { Biome } from '../data/levels';
import { Painter, HI } from './painter';
import { boulder, crystal } from './world';
import { cap as capsule } from './shapes';

/**
 * Charakterystyczne kompozycje terenu (czysto dekoracyjne, bez kolizji): fragment bramy, zniszczony obelisk,
 * pozostałości obozowiska, niskie ruiny murów i powalone kolumny (kamień w kolorach biomu, porośnięty mchem),
 * a do tego dwie własne dla każdego biomu: pamiątka natury (`nature`) i ślad po ludziach (`relic`).
 * Sprite'y są niskie i szerokie (leżą na ziemi), żeby nie udawały przeszkód, przez które nie da się przejść.
 */
export const LANDMARK_KINDS = 7;

/** Odcienie porostu biomu; w Pustce przygaszone, bo jaskrawy róż na ziemi czytałby się jak obszar trafienia. */
const lichen = (b: Biome): readonly number[] => {
  const [dark, light] = b.tuft, soft = light === C.hotpink ? dark : light;
  return [dark, dark, soft, soft];
};

/** Mech: drobne plamki w dwóch odcieniach wzdłuż odcinka. */
function moss(p: Painter, b: Biome, x0: number, y0: number, x1: number, y1: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t + ((i * 7) % 3) * 0.4;
    p.sphere(x, y, 1.2 + (i % 3) * 0.5, 0.7, lichen(b));
  }
}

/** Ciosany kamień: odcień i wyszczerbiony róg zależą od położenia, żeby mur nie wyglądał jak kratka; `crack` dokłada rysę. */
function brick(p: Painter, ramp: readonly number[], x: number, y: number, w: number, h: number, crack = false): void {
  const v = Math.abs(Math.round(x * 3 + y * 1.4)) % 5;
  p.block(x, y, w, h, v === 0 ? [ramp[0], ramp[2], ramp[2], ramp[3]] : v === 3 ? [ramp[0], ramp[0], ramp[1], ramp[2]] : ramp);
  if (v === 1) p.poly([[x + w, y], [x + w, y + h * 0.5], [x + w - h * 0.5, y]], ramp[0]);
  if (v === 2) p.thin(x + w * 0.2, y + h * 0.7, x + w * 0.6, y + h * 0.7, ramp[2]);
  if (crack) p.thin(x + w * 0.3, y + 0.5, x + w * 0.45, y + h * 0.5, ramp[0]).thin(x + w * 0.45, y + h * 0.5, x + w * 0.4, y + h - 0.5, ramp[0]);
}

/** Górna ściana muru (widok lekko z góry): jaśniejszy pas nad najwyższą warstwą kamieni. */
function cap(p: Painter, ramp: readonly number[], x: number, y: number, w: number): void {
  p.polyShade([[x + 1, y - 1.8], [x + w - 0.4, y - 1.8], [x + w, y], [x, y]], [ramp[1], ramp[2], ramp[3], ramp[3]]);
}

/** Brama: lewy filar z ocalałym kawałkiem łuku z klinów, prawy złamany, pod nimi gruz. */
function gate(p: Painter, b: Biome): void {
  const s = b.stone;
  for (const [x, y, w] of [[4, 41, 5], [22, 42, 4], [26, 43.4, 3], [52, 40, 6], [33, 40.6, 5]] as const) boulder(p, x + w / 2, y + 3, w / 2, 3, s);
  // Kliny łuku wyrastają z lewego filara i urywają się nad środkiem.
  for (let k = 0; k < 5; k++) {
    const a0 = Math.PI + k * 0.31, a1 = a0 + 0.29, at = (a: number, r: number): [number, number] => [29 + Math.cos(a) * r, 17 + Math.sin(a) * r * 0.9];
    p.polyShade([at(a0, 11), at(a0, 16.4), at(a1, 16.4), at(a1, 11)], k % 2 ? [s[0], s[1], s[2], s[2]] : s);
  }
  for (let k = 0; k < 5; k++) brick(p, s, 11, 37 - k * 5, 9, 5, k === 2);
  brick(p, s, 10, 41, 11, 3);
  for (let k = 0; k < 3; k++) brick(p, s, 38, 37 - k * 5, 9, 5, k === 1);
  brick(p, s, 37, 41, 11, 3);
  p.polyShade([[38, 27], [40, 23.4], [43, 25], [45, 22.6], [47, 27]], s);
  // Bluszcz spływający z łuku po filarze.
  for (let k = 0; k < 11; k++) p.sphere(12 + Math.sin(k * 1.3) * 1.6, 13 + k * 2.2, 1.2, 0.9, lichen(b));
  moss(p, b, 38, 37, 47, 37, 4);
  moss(p, b, 10, 43.6, 21, 43.6, 4);
}

/** Obelisk: słup o jasnej i ciemnej ścianie z wykutymi runami, odłamany wierzchołek leży obok. */
function obelisk(p: Painter, b: Biome): void {
  const s = b.stone, dark = [s[0], s[0], s[1], s[1]];
  brick(p, s, 2, 36, 20, 4);
  brick(p, s, 4, 33, 16, 3);
  p.polyShade([[6, 33], [7.8, 8], [13, 10], [13, 33]], [s[0], s[1], s[2], s[3]]).polyShade([[13, 33], [13, 10], [16.4, 6.6], [18, 33]], dark);
  p.polyShade([[7.8, 8], [10.4, 5], [13.4, 7.4], [16.4, 6.6], [13, 10.4]], [s[2], s[2], s[3], s[3]]);
  // Runy (przygaszone, nie świecą: to dekoracja, nie cel).
  for (const [y, k] of [[13, 0], [18, 1], [23, 2], [28, 0]] as const) {
    p.stroke(9.8, y, 9.8, y + 3, s[0]);
    if (k !== 1) p.stroke(9.8, y, 11.4, y + 1.4, s[0]);
    if (k !== 0) p.stroke(9.8, y + 1.4, 8.2, y + 2.8, s[0]);
  }
  p.thin(15, 14, 14.4, 19, C.black).thin(14.4, 19, 16, 23, C.black);
  p.polyShade([[22, 39], [24, 34], [30.4, 35], [32, 39.6]], s).poly([[24, 34], [30.4, 35], [27, 36.4]], s[3]);
  moss(p, b, 3, 36, 21, 36, 5);
  moss(p, b, 7, 24, 7, 32, 3);
}

/** Obozowisko: wystygłe ognisko w kręgu kamieni, rozdarty namiot, kłoda i kociołek na trójnogu. */
function camp(p: Painter, b: Biome): void {
  // Namiot: płótno na żerdziach, rozcięte wejście.
  p.stroke(3, 21, 10.4, 3, C.dbrown).stroke(17, 21, 9.4, 3, C.dbrown);
  p.polyShade([[1, 21], [9.8, 4.6], [13, 21]], [C.brown, C.tan, C.cream, C.cream]).polyShade([[9.8, 4.6], [20, 19], [13, 21]], [C.dbrown, C.brown, C.brown, C.tan]);
  p.poly([[6, 21], [9.4, 9], [11.4, 21]], C.ddbrown).poly([[9.4, 9], [11.8, 16], [11.4, 21]], C.tan).rect(14.6, 14, 2.2, 2, C.dred).thin(3.4, 19, 5.4, 15, C.tan);
  // Ognisko.
  p.sphere(28, 24.6, 6, 2.8, [C.black, C.black, C.slate, C.slate]);
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 + 0.2; p.sphere(28 + Math.cos(a) * 6.6, 24.6 + Math.sin(a) * 3.4, 1.8, 1.4, b.stone); }
  p.line(24, 25.4, 30, 22.6, C.ddbrown).line(25, 22.6, 31, 25.4, C.dbrown).spot(27.6, 24, C.orange).spot(28.8, 24.6, C.rust);
  // Kociołek na trójnogu nad paleniskiem.
  for (const x of [23.4, 32.6]) p.stroke(28, 11, x, 23.4, C.dbrown);
  p.thin(28.2, 12, 28.2, 16, C.lavender).sphere(28.2, 18, 2.8, 2.2, RAMP.night).rect(25.2, 16, 6, 0.8, C.dgray);
  // Kłoda do siedzenia.
  p.polyShade([[36, 26], [45, 25.4], [45.4, 30], [36, 30]], RAMP.wood).thin(37, 28, 44, 27.4, C.ddbrown).sphere(45, 27.8, 1.4, 2.4, [C.dbrown, C.brown, C.clay, C.tan]).sphere(45.1, 27.8, 0.7, 1.3, [C.brown, C.brown, C.brown, C.clay]);
  moss(p, b, 37, 30, 44, 30, 3);
}

/** Niski mur w kształcie L z wyszczerbionym brzegiem i jasną górną ścianą, wokół rozsypane kamienie. */
function ruin(p: Painter, b: Biome): void {
  const s = b.stone;
  cap(p, s, 9, 14, 7);
  brick(p, s, 9, 14, 7, 5);
  cap(p, s, 4, 19, 5);
  cap(p, s, 16, 19, 10);
  cap(p, s, 30, 19, 7);
  for (const [x, w] of [[4, 6], [10, 8], [18, 8], [30, 7]] as const) brick(p, s, x, 19, w, 5, x === 10);
  cap(p, s, 26, 24, 4);
  cap(p, s, 37, 24, 9);
  for (const [x, w] of [[4, 8], [12, 7], [19, 8], [27, 6], [33, 7], [40, 6]] as const) brick(p, s, x, 24, w, 5, x === 19);
  for (const [y, w] of [[29, 7], [33.6, 6.4]] as const) brick(p, s, 4, y, w, 4.6);
  for (const [x, y, w] of [[50, 31, 3], [56, 36, 2.6], [47, 37.4, 2], [24, 33, 2.4], [30, 35, 1.6]] as const) boulder(p, x, y, w, w * 0.9, s);
  moss(p, b, 5, 18.8, 24, 18.8, 4);
  moss(p, b, 28, 24, 45, 24, 4);
  moss(p, b, 12, 29.4, 45, 29.4, 8);
}

/** Powalona kolumnada: kikut na cokole i trzy bębny kolumny z żłobieniami, które potoczyły się po ziemi. */
function columns(p: Painter, b: Biome): void {
  const s = b.stone, dark = [s[0], s[0], s[1], s[2]];
  brick(p, s, 3, 28, 18, 4);
  brick(p, s, 5, 25.4, 14, 2.8);
  p.polyShade([[7, 25.4], [7, 12], [9.4, 9], [11, 11], [14, 8], [17, 11.4], [17, 25.4]], s);
  for (const x of [9, 11.4, 13.8]) p.thin(x, 11.6, x, 25, s[0]).thin(x + 0.4, 11.6, x + 0.4, 25, s[3]);
  p.poly([[7, 12], [9.4, 9], [11, 11], [14, 8], [17, 11.4], [12, 12.6]], s[3]);
  for (const [x, y, w] of [[24, 24, 9], [36, 26, 8], [48, 23.4, 7]] as const) {
    p.polyShade([[x, y], [x + w, y], [x + w, y + 6.6], [x, y + 6.6]], s).sphere(x, y + 3.3, 1.5, 3.3, dark);
    for (const d of [1.7, 3.3, 4.9]) p.thin(x + 1.4, y + d, x + w, y + d, s[0]);
    p.sphere(x + w, y + 3.3, 1.8, 3.4, [s[1], s[2], s[3], s[3]]).ring(x + w, y + 3.3, 1, 0.4, s[1]);
  }
  moss(p, b, 4, 32, 20, 32, 5);
  moss(p, b, 25, 31.4, 54, 31.4, 7);
}

/** Pamiątka natury, inna w każdym biomie: powalony dąb, martwe drzewo w bagnie, szkielet olbrzyma, kryształowa grań, dryfująca wyspa. */
function nature(p: Painter, b: Biome, i: number): void {
  const s = b.stone;
  if (i === 0) {
    for (const [x0, y0, x1, y1, w] of [[13, 24, 4, 14, 2], [13, 27, 2, 24, 2], [13, 30, 3, 33.6, 1.8], [12, 22, 9.4, 11, 1.6]] as const) p.polyShade([[x0, y0 - w], [x1, y1 - 0.4], [x1, y1 + 0.6], [x0, y0 + w]], RAMP.wood);
    p.polyShade([[10, 20], [18, 19], [50, 22], [51, 32], [18, 34], [10, 33]], RAMP.wood);
    for (const [x, y, l] of [[15, 23, 14], [22, 26.4, 18], [14, 29, 16], [34, 30, 13]] as const) p.thin(x, y, x + l, y + 0.6, C.ddbrown);
    p.sphere(33, 25.4, 2.2, 1.6, [C.black, C.ddbrown, C.ddbrown, C.dbrown]).polyShade([[27, 21], [30, 12], [32, 11.4], [32, 21]], RAMP.wood);
    p.sphere(50.6, 27, 2.8, 5, [C.dbrown, C.clay, C.tan, C.peach]).sphere(50.8, 27, 1.7, 3.2, [C.dbrown, C.clay, C.clay, C.tan]).sphere(50.9, 27, 0.8, 1.6, [C.brown, C.brown, C.clay, C.clay]);
    for (const [x, y, r] of [[21, 19.4, 3.4], [38, 21, 4.4], [44, 22, 2.6]] as const) p.sphere(x, y, r, 1.3, RAMP.green);
    for (const [x, y] of [[40, 19.6], [36.4, 20]] as const) p.sphere(x, y - 1.6, 1.8, 1.2, RAMP.red).rect(x - 0.4, y - 1, 0.9, 1.6, C.cream).dot(x - 0.6, y - 2, C.white);
  } else if (i === 1) {
    p.sphere(26, 32, 22, 4.6, [C.black, C.navy, C.navy, C.dblue]).thin(9, 33, 17, 34.4, C.dblue).thin(34, 30.4, 43, 31.4, C.dblue);
    const bark = [C.black, C.ddbrown, C.dbrown, C.dbrown];
    for (const [x0, y0, x1, y1, w0, w1] of [[24, 31, 23, 18, 4, 2.6], [23, 19, 14, 9, 2.2, 1], [14.4, 9.6, 7, 8, 1, 0.4], [15, 10, 13, 2.6, 1, 0.4], [24, 19, 33, 10, 2.2, 1], [32.6, 10.4, 34, 3, 1, 0.4], [32.6, 10.6, 42, 8.6, 1, 0.4], [22, 30, 12, 33, 1.8, 0.6], [26, 30, 37, 33.4, 1.8, 0.6]] as const) p.cel(capsule(x0, y0, x1, y1, w0, w1), bark, 0.8, 0.5);
    p.sphere(24, 24, 1.4, 2, [C.black, C.black, C.black, C.ddbrown]);
    for (const [x, y, l] of [[9, 8.6, 6], [17, 12, 7], [30, 13, 6], [38, 9.4, 8], [41, 8.8, 5]] as const) p.stroke(x, y, x + 0.4, y + l, C.dgreen).thin(x, y, x + 0.4, y + l * 0.7, C.green);
    moss(p, b, 19, 31, 30, 31, 5);
  } else if (i === 2) {
    const bone = [C.brown, C.tan, C.cream, C.white];
    p.sphere(27, 34, 23, 3.4, [C.dbrown, C.dbrown, C.brown, C.brown]);
    for (let k = 0; k < 5; k++) { // żebra: dalszy rząd cieńszy i ciemniejszy, bliższy łukiem nad piaskiem
      const x = 24 + k * 5.6, h = [15, 18, 18, 15, 11][k];
      for (const [dx, col, w] of [[-2, C.tan, 0.8], [0, C.cream, 1.3]] as const) for (let t = 0; t < 34; t++) { const a = t / 33; p.disc(x + dx + Math.sin(a * 2.7) * 4, 33 - a * h - (dx ? 1.4 : 0), w * (1 - a * 0.55), a > 0.75 && !dx ? C.white : col); }
    }
    for (let k = 0; k < 9; k++) p.sphere(20 + k * 3.6, 33.4 - Math.sin(k / 3) * 0.8, 2, 1.6, bone);
    p.polyShade([[3, 28], [8, 21], [16, 21.4], [19, 27], [17, 33], [9, 34], [2, 32]], bone);
    p.polyShade([[3, 31], [2, 34.6], [5, 33], [6, 36], [8.4, 33.6], [10, 36], [12, 33.4]], bone).sphere(12.6, 26.6, 2.4, 2.2, [C.ddbrown, C.ddbrown, C.ddbrown, C.dbrown]).sphere(5.6, 29, 1, 0.8, [C.ddbrown, C.ddbrown, C.ddbrown, C.ddbrown]);
    p.polyShade([[14, 21.4], [21, 13.6], [18.6, 23.4]], bone);
  } else if (i === 3) {
    for (const [x, w, h, l, blue] of [[12, 2.6, 13, -4, 0], [40, 2.6, 14, 4.6, 0], [20, 3.4, 23, -2, 0], [33, 3.2, 20, 3, 1], [26.4, 4, 31, 0.6, 0], [16, 2, 8, -2, 1], [37, 2, 8, 1.4, 0]] as const) crystal(p, x, 33, w, h, l, blue ? [C.navy, C.slate, C.dblue, C.lavender] : [C.navy, C.plum, C.pink, C.salmon]);
    for (const [x, w, h] of [[11, 7, 6], [42, 7, 6.4], [20, 6, 5], [33, 7, 5.4], [26, 6, 4]] as const) boulder(p, x, 36, w, h, s);
    for (const [x, y] of [[9, 33.4], [30, 34], [44, 33]] as const) p.spot(x, y, C.pink);
  } else {
    p.polyShade([[4, 19], [48, 18], [42, 26], [34, 29], [28, 37], [22, 30], [12, 27]], s);
    p.polyShade([[2, 19], [10, 15], [40, 14], [50, 18], [44, 21], [10, 22]], [C.navy, C.plum, C.plum, C.pink]);
    for (const [x0, y0, x1, y1] of [[16, 23, 19, 28], [30, 22, 28, 32], [38, 21, 36, 26]] as const) p.thin(x0, y0, x1, y1, s[0]);
    for (let k = 0; k < 4; k++) brick(p, s, 16 + k * 4.6, 15.4 - k * 2.6, 6, 3 + k * 2.6); // schody donikąd
    for (const [x, y, w] of [[6, 30, 2.6], [46, 28, 3], [40, 34, 2], [14, 34, 2]] as const) p.polyShade([[x - w, y - w * 0.5], [x, y - w], [x + w, y - w * 0.4], [x + w * 0.2, y + w]], s);
    for (const [x, d] of [[9, 7], [44, 6]] as const) for (let k = 0; k < d; k++) p.ring(x + Math.sin(k) * 0.5, 23 + k * 1.7 - (x > 20 ? 2 : 0), 0.9, 0.4, C.lavender);
  }
}

/** Ślad po ludziach, inny w każdym biomie: studnia, pomost z latarnią, rozbity wóz, ołtarz ze świecami, pęknięte zwierciadło. */
function relic(p: Painter, b: Biome, i: number): void {
  const s = b.stone;
  if (i === 0) {
    for (const x of [8, 30]) p.block(x, 7, 2.4, 20, RAMP.wood);
    p.stroke(10, 11.4, 30, 11.4, C.dbrown).stroke(20, 11.6, 20, 20, C.tan);
    p.polyShade([[3, 9.6], [9, 2], [32, 2], [37.4, 9.6]], RAMP.wood).thin(5.4, 7, 35.4, 7, C.ddbrown).thin(7.4, 4.4, 33.6, 4.4, C.ddbrown);
    p.sphere(20, 24, 13, 5, [s[0], s[1], s[2], s[3]]).sphere(20, 24, 10, 3.4, [C.black, C.black, C.navy, C.dblue]);
    for (let k = 0; k < 3; k++) for (let j = 0; j < 5; j++) brick(p, s, 7 + j * 5.4 - (k % 2) * 1.4 + (k === 2 ? 0.6 : 0), 26 + k * 3.4, 5.4, 3.4, k + j === 3);
    p.polyShade([[17.4, 17], [22.8, 17], [22, 21.6], [18.2, 21.6]], RAMP.wood).thin(17.6, 18.4, 22.6, 18.4, C.lavender);
    moss(p, b, 7, 36, 33, 36, 7);
    moss(p, b, 8, 26.4, 18, 26.4, 3);
  } else if (i === 1) {
    p.sphere(21, 31, 19, 5, [C.black, C.navy, C.navy, C.dblue]);
    for (const [x, y] of [[8, 34], [20, 35], [31, 33.6]] as const) p.block(x, y - 9, 2.4, 9, [C.black, C.ddbrown, C.dbrown, C.dbrown]);
    for (let k = 0; k < 7; k++) if (k !== 4) p.polyShade([[4 + k * 4.6, 21 + (k % 3) * 0.4], [8 + k * 4.6, 21], [7 + k * 4.6, 28.6], [2.8 + k * 4.6, 28.6 + (k % 2)]], RAMP.wood).dot(5.6 + k * 4.6, 22.4, C.ddbrown).dot(4.8 + k * 4.6, 27.4, C.ddbrown);
    p.block(35, 6, 2.2, 23, RAMP.wood).stroke(29.6, 7, 36, 7, C.dbrown).thin(30, 8, 30, 10, C.lavender);
    p.block(28, 10, 4.4, 5.6, RAMP.night).rect(28.8, 11, 2.8, 3.6, C.dgreen).rect(29.4, 11.8, 1.6, 2.2, C.lime).polyShade([[27.4, 10.4], [30.2, 8.4], [33, 10.4]], RAMP.night);
    moss(p, b, 5, 29, 32, 29, 6);
  } else if (i === 2) {
    p.polyShade([[4, 20], [32, 14], [34, 22], [6, 29]], RAMP.wood).thin(6, 23, 33, 16.6, C.ddbrown).thin(6.4, 26, 33.6, 19.4, C.ddbrown);
    for (const x of [10, 19, 28]) p.stroke(x, 19.4 - (x - 10) * 0.22, x - 1, 8 - (x - 10) * 0.12, C.dbrown);
    p.polyShade([[8, 8.6], [27, 5.6], [29, 12], [22, 11], [18, 15.4], [14, 12.4], [9.4, 16]], [C.tan, C.tan, C.cream, C.cream]);
    for (const [x, y, r] of [[12, 28, 6.4], [35, 29.4, 5]] as const) { p.ring(x, y, r, 1.6, C.dbrown).ring(x, y, r, 0.6, C.brown); for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI + 0.3; if (x > 20 && k === 1) continue; p.stroke(x - Math.cos(a) * (r - 1), y - Math.sin(a) * (r - 1), x + Math.cos(a) * (r - 1), y + Math.sin(a) * (r - 1), C.brown); } p.disc(x, y, 1.2, C.dgray); }
    p.polyShade([[20, 32], [26, 29.6], [28, 34], [21, 35.4]], RAMP.wood).thin(21, 33.4, 27, 31.4, C.ddbrown);
  } else if (i === 3) {
    brick(p, s, 4, 30, 32, 5);
    p.block(8, 18, 24, 12, s).polyShade([[5, 18], [8, 14.6], [32, 14.6], [35, 18]], [s[1], s[2], s[3], s[3]]).rect(5, 18, 30, 1.6, s[1]);
    p.ring(20, 24.6, 4, 0.9, C.plum).line(20, 21.6, 17.4, 26.4, C.plum).line(20, 21.6, 22.6, 26.4, C.plum).thin(17.2, 26.4, 22.8, 26.4, C.pink);
    for (const [x, h] of [[8.4, 5], [12, 3], [28, 3.6], [31, 6]] as const) p.rect(x, 16.4 - h, 1.7, h, C.cream).rect(x, 16.4 - h, 0.6, h, C.white).poly([[x + 0.8, 11 - h], [x + 1.8, 14 - h], [x + 0.8, 16 - h], [x - 0.2, 14 - h]], C.pink).dot(x + 0.7, 14.4 - h, C.white);
    p.sphere(20, 12.6, 3.4, 3.1, RAMP.bone).rect(18.4, 14.6, 3.4, 1.8, C.lgray).rect(18, 12, 1.5, 1.5, C.black).rect(20.8, 12, 1.5, 1.5, C.black);
    moss(p, b, 5, 30, 35, 30, 6);
  } else {
    p.polyShade([[8, 36], [10, 32], [30, 32], [33, 36]], s);
    const oval = (r: number, k0: number, k1: number): [number, number][] => Array.from({ length: k1 - k0 + 1 }, (_, k) => { const a = ((k + k0) / 24) * Math.PI * 2; return [20 + Math.cos(a) * r, 18 + Math.sin(a) * r * 1.16]; });
    p.polyShade(oval(12.6, 0, 24), [C.dbrown, C.brown, C.tan, C.cream]).poly(oval(10.4, 0, 24), C.navy);
    p.poly([[20, 18], ...oval(10.4, 9, 15)], C.slate).poly([[20, 18], ...oval(10.4, 15, 19)], C.plum).poly([[20, 18], ...oval(10.4, 1, 5)], C.black);
    for (const k of [3, 9, 15, 19]) { const [x, y] = oval(10.4, k, k)[0]; p.stroke(20, 18, x, y, C.lavender); }
    for (const [x, y] of [[15, 13], [24, 12], [17, 24]] as const) p.dot(x, y, C.white);
    for (const [x, y, w] of [[34, 30, 2.4], [5, 31, 2], [37, 20, 1.4]] as const) p.polyShade([[x - w, y], [x, y - w * 1.3], [x + w, y + w * 0.6]], [C.slate, C.slate, C.lavender, C.lgray]);
  }
}

const SIZES: [number, number][] = [[60, 46], [34, 42], [48, 32], [62, 42], [60, 34], [54, 38], [42, 37]];
const BUILD: ((p: Painter, b: Biome, i: number) => void)[] = [gate, obelisk, camp, ruin, columns, nature, relic];

/** Sprite kompozycji `kind` w kolorach biomu `b` o numerze `i` (obrys w ciemnym odcieniu, jak reszta świata). */
export function landmark(b: Biome, i: number, kind: number): Painter {
  const [w, h] = SIZES[kind];
  const p = new Painter(w, h, HI);
  BUILD[kind](p, b, i);
  return p.outline(C.black);
}
