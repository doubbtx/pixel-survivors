import { C, RAMP } from '../core/palette';
import { Rng } from '../core/rng';
import { Painter, HI } from './painter';

/**
 * Klatki efektów (iskra trafienia, obłok śmierci, eksplozja), strzały w 16 kierunkach
 * i dekoracje terenu dla każdego biomu.
 */

export const FX_FRAMES = { spark: 4, poof: 5, boom: 6 } as const;
export const ARROW_DIRS = 16;
export const PROP_KINDS = 6;

/** Iskra trafienia 11×11: błysk → gwiazdka → kreski rozbiegające się od środka. */
export function spark(f: number): Painter {
  const p = new Painter(11, 11, HI);
  const c = 5;
  if (f === 0) p.poly([[c, 2], [c + 1.6, c - 0.6], [9, c + 0.5], [c + 1.6, c + 1.6], [c + 0.5, 9], [c - 0.6, c + 1.6], [2, c + 0.5], [c - 0.6, c - 0.6]], C.yellow).disc(c + 0.5, c + 0.5, 1.8, C.white);
  if (f === 1) {
    p.stroke(c, 0.6, c, 9.6, C.yellow).stroke(0.6, c, 9.6, c, C.yellow).stroke(c, 3, c, 7, C.white).stroke(3, c, 7, c, C.white);
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.thin(c + 0.4 + x * 1.6, c + 0.4 + y * 1.6, c + 0.4 + x * 2.8, c + 0.4 + y * 2.8, C.gold);
  }
  if (f >= 2) {
    const [r0, r1, col] = f === 2 ? [3.4, 5, C.gold] : [4.4, 5.2, C.orange];
    for (let k = 0; k < 8; k++) {
      if (f === 3 && k % 2) continue;
      const a = (k / 8) * Math.PI * 2;
      p.thin(c + 0.4 + Math.cos(a) * r0, c + 0.4 + Math.sin(a) * r0, c + 0.4 + Math.cos(a) * r1, c + 0.4 + Math.sin(a) * r1, col);
    }
  }
  return p;
}

/**
 * Chmura z kłębów malowana warstwami: najpierw wszystkie kłęby najciemniejszym kolorem, potem coraz mniejsze i jaśniejsze,
 * przesunięte ku światłu. Kłęby zlewają się w jedną bryłę (osobno cieniowane kule wyglądały jak stos piłek).
 * `hole` wygryza z każdego kłębu środek od strony wybuchu, więc chmura rwie się na strzępy.
 */
function cloud(p: Painter, puffs: readonly (readonly [number, number, number])[], ramp: readonly number[], hole = 0): void {
  ramp.forEach((col, i) => {
    const k = 1 - i * 0.23, off = i * 0.13;
    for (const [x, y, r] of puffs) p.disc(x - r * off, y - r * off, r * k, col);
  });
  if (hole) for (const [x, y, r] of puffs) {
    const dx = p.w / 2 - x, dy = p.h / 2 - y, d = Math.hypot(dx, dy) || 1;
    p.disc(x + (dx / d) * r * (1.25 - hole * 0.5), y + (dy / d) * r * (1.25 - hole * 0.5), r * (0.5 + hole * 0.5), -1);
  }
}

/** Kłęby rozłożone wokół środka obrazka: liczba, odległość i promień (z losowym rozrzutem). */
function puffsAround(p: Painter, r: Rng, n: number, dist: number, rad: number): [number, number, number][] {
  return Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2 + r.range(-0.3, 0.3), d = dist * r.range(0.75, 1);
    return [p.w / 2 + Math.cos(a) * d, p.h / 2 + Math.sin(a) * d, rad * r.range(0.75, 1.15)];
  });
}

/** Obłok po śmierci wroga 18×18: zwarta chmurka pęcznieje, rwie się od środka i znika. */
export function poof(f: number): Painter {
  const p = new Painter(18, 18, HI), r = new Rng(31);
  const dist = [2, 3.4, 5, 6.3, 7.2][f], rad = [3.2, 3.2, 2.9, 2.2, 1.4][f];
  const ramp = f < 2 ? [C.lavender, C.lgray, C.white] : f < 4 ? [C.dgray, C.lavender, C.lgray] : [C.dgray, C.lavender];
  const puffs = puffsAround(p, r, 6, dist, rad);
  if (f < 2) puffs.push([9, 9, 3.6 - f]);
  cloud(p, puffs, ramp, f >= 2 ? 0.1 + (f - 1) * 0.2 : 0);
  return f < 4 ? p.inkEdge() : p;
}

/** Eksplozja 34×34: gwiazda błysku, zwarta kula ognia, rwąca się korona płomieni z żarem, na koniec strzępy dymu. */
export function boom(f: number): Painter {
  const p = new Painter(34, 34, HI);
  const r = new Rng(91);
  const c = 17;
  const embers = (n: number, near: number, far: number, col: number) => {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + r.range(-0.3, 0.3), d = r.range(near, far);
      p.stroke(c + Math.cos(a) * d, c + Math.sin(a) * d, c + Math.cos(a) * (d + 1), c + Math.sin(a) * (d + 1), col);
    }
  };
  const flash = (n: number, long: number, short: number, inner: number, col: number) => {
    const pts: [number, number][] = [];
    for (let k = 0; k < n * 2; k++) { const a = (k / n) * Math.PI + 0.2, d = k % 2 ? inner : k % 4 ? short : long; pts.push([c + Math.cos(a) * d, c + Math.sin(a) * d]); }
    p.poly(pts, col);
  };
  if (f === 0) {
    flash(10, 11, 8, 4.6, C.orange);
    flash(10, 9.4, 6.6, 3.8, C.yellow);
    p.disc(c, c, 3.8, C.white);
  }
  if (f === 1) {
    flash(12, 14, 11.6, 7.6, C.rust);
    cloud(p, [...puffsAround(p, r, 8, 6, 4.6), [c, c, 6.4]], [C.rust, C.orange, C.gold, C.yellow]);
    p.disc(c - 0.6, c - 0.6, 3.6, C.white);
    embers(9, 13, 14.6, C.yellow);
  }
  if (f === 2) {
    cloud(p, [...puffsAround(p, r, 10, 10, 5), ...puffsAround(p, r, 6, 5, 4.4)], [C.dred, C.rust, C.orange, C.gold]);
    cloud(p, [...puffsAround(p, r, 6, 3.4, 3.4), [c, c, 4.6]], [C.gold, C.yellow]);
    p.disc(c - 0.8, c - 0.8, 2.4, C.white);
    embers(11, 14.6, 15.4, C.gold);
  }
  if (f === 3) {
    // Bez osobnych kulek w środku: okrągłe i pomarańczowe czytałoby się jak wrogie pociski.
    cloud(p, [...puffsAround(p, r, 13, 11.6, 4.6), ...puffsAround(p, r, 9, 10, 3.6)], [C.dred, C.rust, C.orange, C.gold], 0.45);
    embers(10, 3.6, 6.4, C.orange);
  }
  if (f === 4) {
    cloud(p, [...puffsAround(p, r, 12, 13, 3.6), ...puffsAround(p, r, 7, 12, 2.6)], [C.slate, C.dgray, C.lavender], 0.7);
    embers(6, 8, 10.4, C.rust);
  }
  if (f === 5) cloud(p, puffsAround(p, r, 9, 14, 2.6), [C.slate, C.dgray], 0.8);
  return f < 4 ? p.inkEdge() : p;
}

/** Strzała obrócona o k·22.5° (krytyczna ma złoty grot i lotki). */
export function arrowSprite(k: number, crit: boolean): Painter {
  const p = new Painter(17, 17, HI);
  const a = (k * Math.PI * 2) / ARROW_DIRS;
  const cx = 8.5, cy = 8.5, ux = Math.cos(a), uy = Math.sin(a);
  const at = (d: number, side = 0): [number, number] => [cx + ux * d - uy * side, cy + uy * d + ux * side];
  // Drzewce 2 piksele obrazu, grot jako trójkąt, lotki cienkimi kreskami (gęstość jak u postaci).
  const [bx, by] = at(-6), [tx, ty] = at(4);
  p.stroke(bx, by, tx, ty, C.brown);
  p.poly([at(7), at(3.2, 1.6), at(3.2, -1.6)], crit ? C.gold : C.lgray).thin(...at(6.4), ...at(3.6, 0.6), crit ? C.yellow : C.white);
  for (const side of [-1.4, 1.4]) p.thin(...at(-3.5), ...at(-6.3, side), crit ? C.yellow : C.salmon).thin(...at(-4.5), ...at(-7, side), crit ? C.gold : C.red);
  return p.outline(crit ? C.dbrown : C.ddbrown);
}

/** Głaz z graniastych płaszczyzn: środek podstawy (x, y), połowa szerokości `w`, wysokość `h`. */
export function boulder(p: Painter, x: number, y: number, w: number, h: number, ramp: readonly number[]): Painter {
  p.polyShade([[x - w, y], [x - w * 0.9, y - h * 0.5], [x - w * 0.4, y - h], [x + w * 0.3, y - h * 0.94], [x + w * 0.85, y - h * 0.5], [x + w, y]], ramp);
  p.poly([[x - w * 0.4, y - h], [x + w * 0.3, y - h * 0.94], [x + w * 0.1, y - h * 0.62], [x - w * 0.5, y - h * 0.66]], ramp[ramp.length - 1]);
  return p.thin(x + w * 0.1, y - h * 0.62, x + w * 0.28, y - h * 0.1, ramp[0]).thin(x + w * 0.1, y - h * 0.62, x + w * 0.84, y - h * 0.5, ramp[1]);
}

/** Grzyb: trzon z cieniem i kapelusz-kopuła z jaśniejszą górą; (x, y) = podstawa trzonu, `r` = promień kapelusza, `h` = wysokość trzonu. */
function shroom(p: Painter, x: number, y: number, r: number, h: number, ramp: readonly number[], stem: number, stemShade: number): void {
  const cap = y - h, dome = Array.from({ length: 13 }, (_, i): [number, number] => [x + Math.cos((i / 12) * Math.PI) * r, cap - Math.sin((i / 12) * Math.PI) * r * 0.95]);
  p.sphere(x, cap, r * 0.96, r * 0.3, [ramp[0], ramp[0], ramp[1], ramp[1]]);
  p.polyShade([[x - r * 0.26, cap], [x + r * 0.26, cap], [x + r * 0.38, y], [x - r * 0.38, y]], [stemShade, stemShade, stem, stem]);
  p.polyShade(dome, ramp);
}

/** Kryształ wyrastający z ziemi: ostry słup pochylony o `lean`, jasna lewa i ciemna prawa ściana. */
export function crystal(p: Painter, x: number, y: number, w: number, h: number, lean: number, ramp: readonly number[]): void {
  p.poly([[x - w, y], [x - w + lean * 0.7, y - h * 0.75], [x + lean, y - h], [x + lean * 0.5, y]], ramp[2]);
  p.poly([[x + lean * 0.4, y], [x + lean, y - h], [x + w + lean * 0.7, y - h * 0.68], [x + w, y]], ramp[1]);
  p.thin(x + lean, y - h, x + lean * 0.4, y - 0.4, ramp[3]).thin(x - w + 0.3, y - 0.5, x - w + lean * 0.7 + 0.3, y - h * 0.72, ramp[3]);
}

/**
 * Dekoracje terenu: 6 rodzajów na biom, podstawa na wysokości ok. 18 (tam pada cień). Nic nie może udawać znajdźki ani wroga:
 * kryształy wyrastają ze skały i są przygaszone (klejnoty doświadczenia to osobne, jaskrawe romby), bez kul i oczu.
 */
export function prop(biome: number, k: number): Painter {
  const p = new Painter(22, 22, HI);
  const moss = (x: number, y: number, w: number): void => { p.sphere(x, y, w, 0.9, [C.dgreen, C.green, C.green, C.lime]); };
  const blade = (x: number, y: number, dx: number, h: number, c: number): void => { p.poly([[x - 0.6, y], [x + 0.6, y], [x + dx * 0.6 + 0.3, y - h * 0.6], [x + dx, y - h], [x + dx * 0.4 - 0.4, y - h * 0.55]], c); };
  const kinds: (() => void)[][] = [
    // Mroczna łąka: krzak z jagodami, polne kwiaty, głaz z mchem, muchomory, pniak, kępa trawy.
    [
      () => {
        for (const [x, y, r] of [[6, 14.4, 4], [16, 14.2, 4.2], [11, 15, 4.4], [8, 10.6, 3.8], [14, 10.4, 3.9], [11, 8, 3.4]] as const) p.sphere(x, y, r, r * 0.86, RAMP.green);
        for (const [x, y] of [[5, 13], [9, 9.4], [13, 8.6], [15.6, 12.6], [10.4, 13.4], [7.2, 16.2]] as const) p.thin(x, y, x + 1, y - 0.6, C.lime).thin(x + 1, y - 0.6, x + 1.8, y, C.dgreen);
        for (const [x, y] of [[8, 12], [13, 11.6], [17, 15], [11.6, 16], [10.6, 7]] as const) p.disc(x, y, 0.8, C.plum).dot(x - 0.4, y - 0.4, C.pink);
      },
      () => {
        for (const [x, h, c, m] of [[5.6, 6, C.yellow, C.orange], [11, 10, C.white, C.gold], [16.2, 7, C.salmon, C.yellow], [13.6, 4.4, C.white, C.gold]] as const) {
          const y = 18 - h;
          p.stroke(x, y, x + 0.4, 18, C.green).poly([[x + 0.4, 16.4], [x + 2.6, 14.6], [x + 1.6, 16.8]], C.lime).poly([[x + 0.2, 17.4], [x - 2, 15.6], [x - 1, 17.8]], C.green);
          for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i / 5) * Math.PI * 2; p.disc(x + 0.3 + Math.cos(a) * 1.3, y + Math.sin(a) * 1.2, 0.95, c); }
          p.disc(x + 0.3, y, 0.75, m);
        }
      },
      () => { boulder(p, 10.4, 18, 6.8, 8.6, RAMP.stone); boulder(p, 17, 18.4, 2.8, 3.4, RAMP.stone); moss(6.4, 17.8, 2.6); moss(9, 9.8, 2); p.spot(12, 17.6, C.green); },
      () => { shroom(p, 9.6, 18, 5.2, 6, RAMP.red, C.cream, C.tan); shroom(p, 16.4, 18.4, 2.8, 3, RAMP.red, C.cream, C.tan); for (const [x, y] of [[7, 9.4], [10, 8], [12.6, 10], [9.4, 11], [15.6, 13.4], [17.6, 14.4]] as const) p.disc(x, y, 0.7, C.white); },
      () => {
        p.polyShade([[5.6, 10], [16.4, 10], [16.8, 15], [19, 18.4], [14.4, 17.4], [12, 18.6], [9.4, 17.4], [3.4, 18.4], [5.4, 15]], RAMP.wood);
        for (const x of [7.6, 10, 13.6]) p.thin(x, 12.4, x - 0.4, 16.8, C.ddbrown);
        p.sphere(11, 10, 5.6, 2.4, [C.brown, C.clay, C.tan, C.peach]).sphere(11, 10, 3.6, 1.4, [C.brown, C.clay, C.clay, C.tan]).sphere(11, 10, 1.8, 0.6, [C.dbrown, C.brown, C.brown, C.clay]);
        moss(6, 13, 1.6); moss(16, 16.6, 1.8);
        shroom(p, 18, 18.4, 1.7, 1.8, RAMP.gold, C.cream, C.tan);
      },
      () => { for (const [x, dx, h, c] of [[7, -3, 7, C.dgreen], [15, 3.4, 7.4, C.dgreen], [9, -1.6, 10, C.green], [13, 2, 10.4, C.green], [11, 0.4, 12, C.lime], [8, -3.4, 5, C.green], [14, 3.6, 5.2, C.lime], [10.4, -1, 7, C.lime]] as const) blade(x, 18.4, dx, h, c); p.disc(11.4, 6, 0.8, C.tan).disc(7.4, 8.2, 0.7, C.tan).disc(15, 7.8, 0.7, C.tan); },
    ],
    // Nocne bagno: pałka wodna, oczko z grążelami, świecące grzyby, zbutwiała kłoda, bulgocząca kałuża, omszały głaz.
    [
      () => {
        for (const [x, dx, h, c] of [[7, -4, 9, C.dgreen], [15, 4, 9.4, C.dgreen], [9.6, -2, 7, C.green], [13, 2.4, 7.6, C.green]] as const) blade(x, 18.6, dx, h, c);
        for (const [x, y, d] of [[7.6, 6.4, -0.6], [11.2, 4, 0], [14.6, 7.4, 0.8]] as const) p.stroke(x, y, x - d, 18.4, C.green).sphere(x + 0.3, y, 1.4, 2.7, RAMP.wood).thin(x + 0.3, y - 4, x + 0.3, y - 2.6, C.tan);
      },
      () => {
        p.sphere(11, 14, 9.4, 4.6, [C.navy, C.dblue, C.dblue, C.dblue]).thin(5, 16, 9, 17, C.blue).thin(14, 11, 17, 12, C.blue);
        for (const [x, y, r] of [[7.6, 13, 3.4], [14.8, 14.8, 2.8]] as const) p.sphere(x, y, r, r * 0.55, RAMP.green).poly([[x, y], [x + r * 1.1, y - r * 0.34], [x + r * 1.1, y + r * 0.2]], C.dblue).thin(x, y, x - r * 0.7, y - 0.4, C.dgreen);
        for (const dx of [-1.3, 0, 1.3]) p.poly([[7 + dx - 0.8, 12.4], [7 + dx + 0.8, 12.4], [7 + dx * 1.5, 9.6 + Math.abs(dx) * 0.6]], dx ? C.pink : C.salmon);
        p.spot(6.8, 11.8, C.yellow);
      },
      () => { const cap = [C.dblue, C.blue, C.cyan, C.white]; shroom(p, 8.4, 18, 4.8, 7, cap, C.lgray, C.lavender); shroom(p, 15, 18.4, 3.4, 4, cap, C.lgray, C.lavender); shroom(p, 11.6, 19, 2, 2, cap, C.lgray, C.lavender); p.spot(4, 13, C.cyan).spot(18.6, 9.6, C.cyan).spot(13, 7, C.blue); },
      () => {
        p.polyShade([[2, 11.4], [16.4, 10.4], [17.4, 17.6], [2.4, 18]], RAMP.wood).thin(3, 13.6, 15, 12.8, C.ddbrown).thin(4, 15.8, 14, 15.4, C.ddbrown).polyShade([[7, 11], [8.4, 7.6], [9.6, 7.4], [9.4, 11]], RAMP.wood);
        p.sphere(17, 14, 2, 3.7, [C.dbrown, C.brown, C.clay, C.tan]).sphere(17.2, 14, 1.2, 2.5, [C.black, C.black, C.ddbrown, C.ddbrown]);
        moss(5, 11.6, 2.8); moss(12, 11, 2); p.spot(3, 14.4, C.green).spot(11, 17, C.green);
      },
      () => { p.sphere(11, 14.4, 9, 3.9, [C.black, C.navy, C.navy, C.slate]).sphere(10, 13.6, 6.4, 2.2, [C.navy, C.navy, C.teal, C.teal]).thin(4.6, 13, 7.6, 12, C.dgray); for (const [x, y, r] of [[8, 13.6, 1.4], [13.4, 14.8, 1.1], [11.4, 12.2, 0.8]] as const) p.ring(x, y, r, 0.4, C.green).dot(x - r * 0.4, y - r * 0.4, C.lime); },
      () => { boulder(p, 11, 18, 7.2, 8.4, RAMP.night); moss(8.4, 9.8, 3); moss(15, 17.6, 2.4); p.thin(6, 10.4, 5.4, 13, C.green).thin(9.6, 10.4, 9.8, 13.4, C.green); },
    ],
    // Spalone pustkowie: kaktus, czaszka bawołu, warstwowa skała, suchy krzak, żebra w piasku, kamyki przy spękanej ziemi.
    [
      () => {
        const c = RAMP.green;
        for (const [x0, y0, x1, y1] of [[11, 12.6, 5.4, 12.6], [5.4, 12.6, 5.4, 8.6], [11, 10.6, 16.8, 10.6], [16.8, 10.6, 16.8, 6.4]] as const) for (let i = 0; i <= 4; i++) p.sphere(x0 + ((x1 - x0) * i) / 4, y0 + ((y1 - y0) * i) / 4, 1.7, 1.7, c);
        for (let y = 16.4; y >= 5; y -= 1.2) p.sphere(11, y, 2.7, 2.6, c);
        p.thin(10.2, 4.6, 10.2, 18, C.lime).thin(12, 4.6, 12, 18, C.dgreen);
        for (const [x, y] of [[8.6, 7], [13.4, 8.6], [8.6, 14.4], [13.4, 14.6], [4, 9.6], [18.2, 8]] as const) p.dot(x, y, C.cream);
        for (const [x, y, d] of [[9.8, 2.4, 0], [11.6, 2, C.hotpink]] as const) p.disc(x, y, 0.9, d || C.salmon);
      },
      () => {
        for (const s of [-1, 1]) p.poly([[11 + s * 2.6, 9], [11 + s * 6, 8.4], [11 + s * 8.8, 4], [11 + s * 8, 9.6], [11 + s * 3, 11.6]], C.cream).thin(11 + s * 6.4, 8.8, 11 + s * 8.6, 4.8, C.tan);
        p.polyShade([[7.6, 8.4], [14.4, 8.4], [14.6, 11.6], [12.8, 14], [12.6, 18], [9.4, 18], [9.2, 14], [7.4, 11.6]], RAMP.bone);
        p.poly([[8, 10.6], [10, 11.4], [9.6, 13], [8.2, 12.4]], C.ddbrown).poly([[14, 10.6], [12, 11.4], [12.4, 13], [13.8, 12.4]], C.ddbrown).stroke(10.2, 16, 10.4, 17, C.dbrown).stroke(11.6, 16, 11.4, 17, C.dbrown).thin(11, 8.6, 11.2, 11, C.lavender);
      },
      () => {
        p.polyShade([[3, 18], [4, 14.6], [18, 14.2], [19.4, 18]], [C.ddbrown, C.dbrown, C.dbrown, C.brown]).polyShade([[4.6, 14.6], [5.6, 11], [16, 10.6], [17.4, 14.4]], RAMP.wood).polyShade([[6.6, 11], [8, 7.4], [14, 7], [15.6, 10.8]], [C.dbrown, C.brown, C.clay, C.tan]);
        p.thin(8, 7.6, 14, 7.2, C.peach).thin(9, 15.8, 10, 17.4, C.ddbrown).thin(13, 11.8, 12.4, 13.8, C.ddbrown);
      },
      () => {
        const twig = (x: number, y: number, a: number, l: number, n: number): void => {
          const x1 = x + Math.cos(a) * l, y1 = y + Math.sin(a) * l;
          (n > 1 ? p.stroke(x, y, x1, y1, C.dbrown) : p.thin(x, y, x1, y1, C.brown));
          if (n) { twig(x1, y1, a - 0.5, l * 0.66, n - 1); twig(x1, y1, a + 0.42, l * 0.7, n - 1); }
        };
        for (const a of [-2.7, -2.05, -1.5, -0.95, -0.4]) twig(11, 18, a, 4.6, 2);
      },
      () => {
        p.thin(3, 17.6, 19, 17, C.tan).stroke(2.6, 17.4, 18.6, 16.8, C.cream);
        for (let i = 0; i < 4; i++) {
          const x = 5 + i * 3.8, h = [7.6, 10, 9.4, 6.6][i];
          for (let t = 0; t < 18; t++) { const a = t / 17; p.disc(x + Math.sin(a * 2.5) * 2.8, 17 - a * h, 1 - a * 0.6, a < 0.25 ? C.tan : a < 0.8 ? C.cream : C.white); }
        }
      },
      () => {
        for (const [x0, y0, x1, y1, x2, y2] of [[3, 13, 8, 14.6, 10, 18], [8, 14.6, 13, 13, 15, 9.6], [13, 13, 18.6, 15.4, 19, 17.4]] as const) p.stroke(x0, y0, x1, y1, C.ddbrown).stroke(x1, y1, x2, y2, C.ddbrown);
        for (const [x, y, w, h] of [[6, 12, 2.4, 2.8], [15.6, 18, 3, 3.4], [6.8, 18.6, 1.8, 1.8], [11.4, 10.4, 1.6, 1.6]] as const) boulder(p, x, y, w, h, RAMP.wood);
      },
    ],
    // Otchłań: kryształy w skale, przygasłe odłamki, kamień runiczny, czaszka ze świecą, zwisający grzyb, pęknięta skała.
    [
      () => { for (const [x, w, h, l] of [[7, 1.8, 8, -2.2], [15, 1.8, 9, 2], [11, 2.4, 14, 0.4], [13.4, 1.4, 5.4, 1.4], [8.6, 1.4, 5, -0.8]] as const) crystal(p, x, 16.6, w, h, l, [C.navy, C.plum, C.pink, C.salmon]); boulder(p, 7, 18.4, 4, 3.4, RAMP.night); boulder(p, 14.6, 18.6, 4.6, 3.6, RAMP.night); },
      () => { for (const [x, w, h, l] of [[6.4, 1.5, 6, -1.6], [15.6, 1.6, 7, 1.6], [9.4, 1.8, 9.4, -0.6], [12.8, 1.6, 7.6, 0.8]] as const) crystal(p, x, 16.8, w, h, l, [C.navy, C.slate, C.dblue, C.lavender]); boulder(p, 11, 18.6, 8, 3.4, RAMP.night); },
      () => {
        p.polyShade([[4.6, 18.2], [5.4, 7], [8, 4], [13.6, 4], [16.4, 7], [17, 18.2]], RAMP.night).poly([[13, 4], [16.4, 7], [16.6, 9.4], [14.4, 7.6]], C.black);
        for (const [c, w] of [[C.plum, 0], [C.pink, 1]] as const) { const f = w ? 'thin' : 'line'; p[f](10.6, 7.4, 10.6, 14.6, c)[f](7.8, 9, 10.6, 11, c)[f](13.4, 9, 10.6, 11, c)[f](8.4, 14.6, 12.8, 14.6, c); }
        p.sphere(6, 18.2, 2, 0.9, [C.plum, C.plum, C.pink, C.pink]).sphere(15.8, 18.2, 2.2, 0.9, [C.plum, C.plum, C.pink, C.pink]);
      },
      () => {
        p.sphere(10, 13.6, 5.2, 4.6, RAMP.bone).polyShade([[7, 16.4], [13, 16.4], [12.4, 19], [7.6, 19]], RAMP.bone);
        p.sphere(7.8, 14, 1.4, 1.5, [C.black, C.black, C.black, C.navy]).sphere(12, 14, 1.4, 1.5, [C.black, C.black, C.black, C.navy]).poly([[10, 15.4], [10.7, 16.8], [9.3, 16.8]], C.black);
        for (const x of [8.6, 10, 11.4]) p.thin(x, 17.6, x, 18.8, C.lavender);
        p.rect(9, 6, 2.2, 3.6, C.cream).rect(9, 6, 0.7, 3.6, C.white).poly([[8.4, 9.2], [11.8, 9.2], [12, 11], [11.2, 9.8], [9, 9.8], [8.6, 11.2]], C.cream);
        p.poly([[10.1, 1.8], [11.4, 4.6], [10.1, 6], [8.8, 4.6]], C.pink).poly([[10.1, 3.4], [10.8, 4.8], [10.1, 5.8], [9.4, 4.8]], C.white);
      },
      () => { const cap = [C.navy, C.plum, C.pink, C.salmon]; shroom(p, 9.4, 18, 5.4, 8.4, cap, C.lavender, C.dgray); shroom(p, 16.4, 18.4, 3, 4, cap, C.lavender, C.dgray); for (const x of [5.4, 7.2, 11.6, 13.2]) p.thin(x, 10.4, x, 12.4 + (x % 2), C.pink); p.disc(7.4, 7, 0.8, C.salmon).disc(11.4, 8, 0.7, C.salmon); },
      () => { boulder(p, 11, 18, 7.4, 8.8, RAMP.night); for (const [x0, y0, x1, y1] of [[7, 17.4, 8.4, 14], [8.4, 14, 7.4, 11.6], [8.4, 14, 10.4, 12.6], [14.4, 17.4, 14, 15]] as const) p.stroke(x0, y0, x1, y1, C.plum).thin(x0, y0, x1, y1, C.pink); },
    ],
    // Pustka (sekretny biom): dryfujące skały, dziura w nicości, gwiazdy, rozpadająca się kolumna, cierń pustki, rozdarcie.
    [
      () => {
        p.polyShade([[4, 9], [8, 6.6], [15, 7], [18, 9.4], [13, 13], [11, 17], [8.4, 13.4]], RAMP.night).poly([[4, 9], [8, 6.6], [15, 7], [18, 9.4], [11, 10.6]], C.plum).thin(4.4, 9, 8, 7, C.pink).thin(8, 7, 14.6, 7.2, C.pink);
        p.polyShade([[16.6, 14], [19, 13.4], [18.6, 16.4]], RAMP.night).polyShade([[3.4, 14.4], [5.6, 14], [4.8, 17]], RAMP.night).polyShade([[13, 3.4], [15.4, 3], [14.4, 5.4]], RAMP.night);
      },
      () => { p.sphere(11, 14, 9, 4.2, [C.navy, C.navy, C.plum, C.pink]).sphere(11, 14.3, 8, 3.5, [C.black, C.navy, C.navy, C.plum]).sphere(11.4, 14.7, 6.4, 2.5, [C.black, C.black, C.black, C.black]); p.spot(9, 14, C.lavender).spot(13.6, 15.4, C.white).dot(11.4, 13.6, C.pink); },
      () => { for (const [x, y, r] of [[5, 7, 1.6], [15.6, 5, 1.1], [11, 12, 2], [6.4, 16.4, 1], [17, 15, 1.4]] as const) p.thin(x - r, y, x + r, y, C.lavender).thin(x, y - r, x, y + r, C.lavender).dot(x, y, C.white); },
      () => {
        p.polyShade([[5, 18.4], [5, 16], [17, 16], [17, 18.4]], RAMP.night).polyShade([[7, 15.6], [7, 11.4], [15, 12.6], [15, 15.6]], RAMP.night).polyShade([[7.4, 9.8], [7, 6.6], [14.6, 5], [15, 9.4]], RAMP.night).polyShade([[9, 3.8], [13.6, 1.4], [16, 2.6], [11.4, 4.8]], RAMP.night);
        for (const x of [9.6, 12.4]) p.thin(x, 7, x, 9.4, C.black).thin(x, 13, x, 15.4, C.black);
        p.thin(7.4, 11.6, 14.8, 12.8, C.pink).thin(7.6, 9.8, 14.8, 9.4, C.plum).spot(17.4, 10.4, C.plum).spot(5, 8, C.plum);
      },
      () => {
        for (const [x0, k] of [[8, -1], [11, 0.3], [14, 1]] as const) {
          let x = x0, y = 18.4, a = -Math.PI / 2 + k * 0.25;
          const n = k === 0.3 ? 11 : 8;
          for (let i = 0; i < n; i++) { p.disc(x, y, 1.3 - i * 0.09, i < 3 ? C.navy : C.plum); if (i % 2) p.thin(x, y, x + Math.cos(a + 1.5) * 2, y + Math.sin(a + 1.5) * 2, C.pink); x += Math.cos(a) * 1.3; y += Math.sin(a) * 1.3; a += k * 0.2; }
          p.disc(x, y, 0.7, C.pink);
        }
      },
      () => { p.poly([[2, 16.6], [7, 12.4], [11, 14.4], [15, 8.6], [20, 6], [16.4, 10.8], [12.4, 17], [7.8, 14.8]], C.navy).poly([[4, 15.8], [7.2, 13.2], [11.2, 15.2], [15.4, 9.4], [18, 7.6], [15.6, 11], [11.8, 16], [7.4, 14]], C.plum).thin(7.2, 13.6, 11.4, 15.4, C.pink).thin(11.4, 15.4, 15.6, 9.8, C.pink); },
    ],
  ];
  kinds[biome][k]();
  return p.outline();
}

/** Mała czaszka do licznika zabójstw w HUD (11×11). */
export function uiSkull(): Painter {
  const p = new Painter(11, 11, HI);
  p.sphere(5.5, 4.5, 4, 3.6, RAMP.bone).rect(3, 7, 5, 2, C.lgray);
  p.rect(3, 4, 2, 2, C.black).rect(6, 4, 2, 2, C.black).px(5, 6, C.dgray).px(4, 8, C.dgray).px(6, 8, C.dgray);
  return p.outline();
}
