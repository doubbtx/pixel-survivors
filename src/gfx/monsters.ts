import type { Painter } from './painter';
import { C } from '../core/palette';
import { blob, cap, clip, cut, ell, join, poly, type P2 } from './shapes';
import { GREEN, SKIN, RED, STEEL, IRON, WOOD, GOLD, BONE, LEATHER, PURPLE, ROCK, NIGHT, DARK, BLUE, WHITE, MOSS, ICE, bob, crown, eye2, eyeB, glowEye, hoop, legs, model, sway, type R3 } from './toon';

/** Wrogowie, ich odmiany w biomach i minibossy. Zasady modelu: toon.ts. */

/** Dodatek rysowany na gotowej postaci (odmiany biomów, insygnia minibossów); `o` = podskok tułowia. */
type Deco = (p: Painter, f: number, o: number) => void;

/** Szlam: galaretowata bryła z wielkimi oczami i dwoma ząbkami; zwykły ma na czubku kiełek, odmiany własny dodatek (`top` = czubek bryły). */
function slimeOf(f: number, ramp: R3, mouth: number, deco: (p: Painter, top: number, sway: number) => void): Painter {
  const p = model(22, 20), rx = 8.6 + [0, 0.9, 0, -0.6][f], h = 12.4 + [0, -1.8, 0, 1.2][f], b = 18, x = 11;
  deco(p, b - h * 0.92, sway(f, 0.8));
  p.cel(blob([[x, b - h * 0.94], [x + rx * 0.72, b - h * 0.78], [x + rx, b - h * 0.36], [x + rx * 1.02, b - 1], [x + rx * 0.5, b + 0.3], [x, b - 0.4], [x - rx * 0.5, b + 0.3], [x - rx * 1.02, b - 1], [x - rx, b - h * 0.36], [x - rx * 0.72, b - h * 0.78]]), ramp, 2, 0);
  p.flat(ell(x - rx * 0.5, b - h * 0.66, 0.9, 1.9, 0.6), C.white); p.flat(ell(x - rx * 0.76, b - h * 0.36, 0.6, 0.8), C.white);
  const y = b - h * 0.44;
  eyeB(p, x - 2.4, y, 2.1, 2.5, 0.4, 0); eyeB(p, x + 3.4, y, 2.1, 2.5, 0.2, 0);
  p.flat(clip(ell(x + 0.5, y + 3, 2.1, 1.9), poly([[0, y + 2.9], [22, y + 2.9], [22, 20], [0, 20]])), mouth); for (const d of [-0.9, 1.1]) p.flat(poly([[x + d - 0.1, y + 2.9], [x + d + 1, y + 2.9], [x + d + 0.5, y + 4.1]]), C.white);
  return p.inkEdge();
}

/** Kiełek z dwoma listkami na czubku zwykłego szlamu. */
function sprout(p: Painter, top: number, w: number): void {
  const x = 11;
  p.stroke(x, top + 1, x + w, top - 2.6, C.teal);
  p.cel(blob([[x + w, top - 2], [x + w + 2, top - 4.6], [x + w + 5, top - 4.2], [x + w + 3.6, top - 1.8]]), [C.dgreen, C.lime, C.yellow], 0.6, 0.5);
  p.cel(blob([[x + w, top - 2], [x + w - 1.6, top - 4], [x + w - 4.2, top - 3.2], [x + w - 3, top - 1.2]]), [C.dgreen, C.lime, C.yellow], 0.6, 0.5);
}
const slime = (f: number): Painter => slimeOf(f, GREEN, C.teal, sprout);

/** Nietoperz: futrzana kula z wielkimi uszami, żółtymi oczami i kłami, skrzydła z wyciętym brzegiem. */
function bat(f: number): Painter {
  const p = model(29, 20), l = [0, -3.4, 3][f], b = f === 1 ? 0.8 : f === 2 ? -0.6 : 0, X = 14.5;
  for (const s of [-1, 1]) {
    p.cel(cut(blob([[X + s * 3, 8 + b], [X + s * 8, 4 + l * 0.7], [X + s * 13, 3.6 + l], [X + s * 13, 9 + l * 0.8], [X + s * 9, 13 + l * 0.3], [X + s * 4, 13 + b]]), join(ell(X + s * 11.6, 13 + l * 0.7, 2.4, 2.8), ell(X + s * 7, 14.6 + l * 0.2, 2.5, 2.6))), NIGHT, 1, 0.8);
    p.stroke(X + s * 4, 9 + b, X + s * 12, 4.6 + l, C.navy);
    p.cel(blob([[X + s * 1.4, 6 + b], [X + s * 2.4, 1 + b], [X + s * 4.6, 0.9 + b], [X + s * 5.4, 7 + b]]), PURPLE, 0.8, 0.5); p.flat(ell(X + s * 3.6, 4.4 + b, 0.7, 1.7, -s * 0.2), C.plum);
  }
  p.cel(ell(X, 11 + b, 6, 5.7), PURPLE, 1.6, 0.9);
  eyeB(p, X - 2.2, 9.8 + b, 1.9, 2.1, 0.5, 0.5, C.yellow); eyeB(p, X + 2.8, 9.8 + b, 1.9, 2.1, -0.1, -0.5, C.yellow);
  p.flat(clip(ell(X + 0.2, 13 + b, 3, 2), poly([[0, 13 + b], [29, 13 + b], [29, 20], [0, 20]])), C.black);
  for (const x of [X - 1.7, X + 1.6]) p.flat(poly([[x - 0.8, 12.9 + b], [x + 1, 12.9 + b], [x + 0.1, 15 + b]]), C.white);
  return p.inkEdge();
}

/** Golem: chodzący głaz z ciężką brwią, świecącymi oczami i pięściami jak głazy; na głowie czapa mchu (`deco` dokłada resztę w odmianach). */
function golem(f: number, deco?: Deco): Painter {
  const p = model(31, 28), o = bob(f), sw = sway(f, 1.6), [la, lb] = [[0, 0], [0, -1], [0, 0], [-1, 0]][f];
  p.cel(cap(11.4, 21, 11.2, 24 + la, 2.6, 2.9), ROCK); p.cel(cap(19.6, 21, 19.8, 24 + lb, 2.6, 2.9), ROCK);
  // Tułów i głowa to jeden głaz z ciężką brwią.
  p.cel(blob([[15.5, 1.4 + o], [21, 2.6 + o], [24, 8 + o], [24.4, 15 + o], [21.4, 21 + o], [15.5, 22.6 + o], [9.6, 21 + o], [6.6, 15 + o], [7, 8 + o], [10, 2.6 + o]]), ROCK, 2.4, 1.1);
  p.flat(blob([[8.4, 7.8 + o], [15.6, 9 + o], [22.8, 7.8 + o], [22, 13 + o], [15.6, 13.8 + o], [9.2, 13 + o]]), C.navy);
  for (const x of [11.8, 19.2]) { p.flat(ell(x, 10.8 + o, 1.9, 1.6), C.blue); p.flat(ell(x, 10.6 + o, 1.2, 1), C.cyan); p.flat(ell(x - 0.3, 10.3 + o, 0.5, 0.4), C.white); }
  p.cel(blob([[6.8, 6.4 + o], [15.6, 6 + o], [24.2, 6.4 + o], [23.6, 9.2 + o], [15.6, 10.4 + o], [7.4, 9.2 + o]]), ROCK, 0.9, 0.7);
  // Szczerba ust i runa na piersi.
  p.flat(poly([[12.4, 16 + o], [18.8, 16 + o], [18, 17.8 + o], [13.2, 17.8 + o]]), C.navy); for (const x of [13.6, 16.4]) p.flat(poly([[x, 16 + o], [x + 1.4, 16 + o], [x + 1.4, 17 + o], [x, 17 + o]]), C.white);
  p.stroke(9.4, 14.6 + o, 11, 17 + o, C.dgray).stroke(11, 17 + o, 10.4, 19 + o, C.dgray).stroke(21.4, 3.8 + o, 20, 6 + o, C.dgray);
  // Czapa mchu z kwiatkiem.
  p.cel(blob([[9.4, 3.8 + o], [12, 0.9 + o], [17, 0.6 + o], [20.6, 2.6 + o], [19, 4.4 + o], [16.4, 3.6 + o], [14, 5.4 + o], [11.4, 4 + o]]), GREEN, 0.8, 0.7);
  // Pięści jak głazy.
  for (const [x, y] of [[4.6, 17 + sw * 0.6 + o], [26.4, 17 - sw * 0.6 + o]]) {
    p.cel(blob([[x - 3.6, y - 2], [x, y - 4.2], [x + 3.4, y - 2.4], [x + 3.8, y + 2], [x + 1, y + 4.2], [x - 3, y + 3.4]]), ROCK, 1.5, 0.9);
    p.stroke(x - 0.9, y + 1.4, x - 0.9, y + 3.4, C.dgray).stroke(x + 1.2, y + 1.4, x + 1.2, y + 3.2, C.dgray);
  }
  deco?.(p, f, o);
  return p.inkEdge();
}

/** Oko: lewitująca gałka na nerwach-mackach, gniewna powieka mruga (f=1 przymknięta, f=2 zamknięta). */
function eye(f: number): Painter {
  const p = model(22, 23), X = 11, Y = 10.6;
  // Nerwy-macki pod gałką.
  for (const [x, d] of [[7.6, -1], [11, 0.4], [14.4, 1]] as const) p.cel(cap(x, 17, x + d * 1.4 + (f ? 0.5 : 0), 21, 1.3, 0.6), RED, 0.5, 0.4);
  p.cel(ell(X, Y, 8.8, 8.6), [C.lavender, C.white, C.white], 2, 0);
  for (const [a, b, c, d] of [[3.4, 7.6, 5.6, 8.8], [3.6, 13.4, 6, 12.6], [18.6, 13.6, 16.8, 12.6], [15.6, 17, 14.4, 15.2]] as const) p.stroke(a, b, c, d, C.salmon);
  p.cel(ell(X + 1.4, Y + 0.4, 4.7, 4.9), BLUE, 1.1, 0.9);
  p.flat(ell(X + 1.7, Y + 0.6, 2.4, 2.8), C.black); p.flat(ell(X + 0.3, Y - 1.6, 1.2, 1.3), C.white); p.flat(ell(X + 3.2, Y + 2.4, 0.6, 0.6), C.white);
  // Powieka: zawsze lekko opuszczona, gniewna; przy mrugnięciu schodzi w dół.
  const k = [0, 7, 17][f];
  p.cel(clip(ell(X, Y, 8.8, 8.6), poly([[0, 0], [22, 0], [22, 3.4 + k], [X + 1.4, 7 + k], [0, 4.6 + k]])), PURPLE, 0.9, 0.8);
  return p.inkEdge();
}

/** Dzik: wielki łeb z ryjem i kłami, grzywa-irokez, krótkie nogi w kłusie. */
function boar(f: number, deco?: Deco): Painter {
  const p = model(30, 21), o = bob(f, 0.7), B: R3 = [C.rust, C.clay, C.tan], [a, b] = [[0, 0], [-1.4, 1.4], [0, 0], [1.4, -1.4]][f];
  for (const [x, d] of [[6, a], [10.6, b], [16, -a], [20, -b]] as const) p.cel(cap(x, 14, x + d, 18.2 - (d > 0 ? 0.7 : 0), 1.7, 1.4), LEATHER, 0.6, 0.4);
  p.stroke(3.2, 9 + o, 1.6, 6.8 + o, C.rust).stroke(1.6, 6.8 + o, 3, 6 + o, C.rust);
  p.cel(blob([[4, 7 + o], [10, 4.8 + o], [17, 5.6 + o], [19, 11 + o], [16, 16 + o], [8, 16.4 + o], [3, 13 + o]]), B, 2, 0);
  // Grzywa-irokez.
  p.cel(poly([[3.4, 8.4 + o], [3.6, 4.4 + o], [6, 5.4 + o], [7, 2 + o], [9.4, 4 + o], [11.4, 0.9 + o], [13.4, 3.4 + o], [16, 0.9 + o], [17.4, 3.8 + o], [20, 2 + o], [20.6, 6 + o], [14, 6.8 + o], [8, 7 + o]]), LEATHER, 0.8, 0.7);
  // Wielki łeb z ryjem i kłami.
  p.cel(poly([[15.4, 6.4 + o], [15, 2.6 + o], [19, 4.6 + o]]), B, 0.6, 0.4);
  p.cel(blob([[17, 4.6 + o], [22, 5 + o], [25.4, 9 + o], [26, 14 + o], [22.6, 17.4 + o], [17, 17 + o], [13.8, 13 + o], [14, 8 + o]]), B, 1.6, 1);
  p.cel(blob([[22.4, 10 + o], [27, 10 + o], [28.6, 13 + o], [27, 16 + o], [22.4, 15.8 + o], [21, 13 + o]]), [C.skin, C.peach, C.cream], 0.9, 0.6);
  p.flat(ell(25.2, 12.6 + o, 0.65, 1.1), C.dbrown); p.flat(ell(27.3, 12.6 + o, 0.55, 1), C.dbrown);
  p.cel(blob([[20.4, 16.6 + o], [23, 16.4 + o], [24.4, 13 + o], [23.8, 10.2 + o], [22, 13 + o]]), BONE, 0.6, 0);
  eyeB(p, 20, 9.6 + o, 1.8, 2, 0.6, 0.8);
  deco?.(p, f, o);
  return p.inkEdge();
}

/** Ognik: płomień z miną urwisa, języki tańczą z klatką. */
function wisp(f: number): Painter {
  const p = model(21, 24), t = [0, -1.8, 1.8][f], X = 10.5;
  p.cel(blob([[X + t, 0.8], [X + 3, 6], [X + 5.4, 4.4 + f * 0.5], [X + 6.8, 10], [X + 8, 15], [X + 5, 20.6], [X, 22.4], [X - 5, 20.6], [X - 8, 15], [X - 6.6, 10.4], [X - 5.6, 5.2 - f * 0.5], [X - 2.8, 7.4]]), [C.dred, C.red, C.orange], 1.4, 1);
  p.cel(blob([[X + t * 0.7, 6], [X + 3.4, 11], [X + 5.8, 15.6], [X + 3.4, 20.4], [X, 21.2], [X - 3.4, 20.4], [X - 5.8, 15.6], [X - 3, 11]]), [C.orange, C.gold, C.yellow], 0, 0.9, false);
  for (const s of [-1, 1]) { p.flat(ell(X + s * 2.7 + 0.4, 14.6, 1.5, 2.2), C.black); p.flat(ell(X + s * 2.7, 13.7, 0.6, 0.7), C.white); }
  p.stroke(X - 4.4, 11.4, X - 1.4, 12.8, C.black).stroke(X + 5, 11.4, X + 2, 12.8, C.black);
  p.flat(clip(ell(X + 0.4, 17.4, 2.5, 2), poly([[0, 17.4], [21, 17.4], [21, 24], [0, 24]])), C.dred); p.flat(ell(X + 0.4, 19, 1.2, 0.5), C.yellow);
  return p.inkEdge();
}

/** Cierniak: mięsożerny oset z paszczą pełną zębów, szeroko otwartą w klatkach strzału (2-3). */
function thornling(f: number): Painter {
  const p = model(24, 25), s = f % 2 ? 0.6 : -0.6, open = f >= 2 ? 2.2 : 0, X = 12;
  // Liście przy ziemi i łodyga.
  for (const d of [-1, 1]) p.cel(blob([[X, 22.4], [X + d * 4, 18.4 + s * d * 0.4], [X + d * 9.6, 18.8 + s * d * 0.6], [X + d * 7, 22.4], [X + d * 3, 23.6]]), GREEN, 0.9, 0.7);
  p.cel(cap(X, 22, X + s * 0.5, 15, 1.7, 1.5), MOSS, 0.7, 0.5);
  // Kolce wokół głowy-pąka.
  for (const a of [-2.8, -0.34, 0.26, 0.8, 2.34, 2.88]) { const c = Math.cos(a), n = Math.sin(a), x = X + s * 0.6, y = 10.4; p.cel(poly([[x + c * 6.6 - n * 1.5, y + n * 6 + c * 1.5], [x + c * 6.6 + n * 1.5, y + n * 6 - c * 1.5], [x + c * 10.4, y + n * 9.4]]), BONE, 0.4, 0); }
  const x = X + s * 0.6;
  // Czub ostu i kielich z łusek-liści.
  p.cel(poly([[x - 6, 7], [x - 6.4, 1.6], [x - 3.4, 4], [x - 2.4, 0.9], [x, 3.4], [x + 2.4, 0.9], [x + 3.4, 4], [x + 6.4, 1.6], [x + 6, 7]]), [C.plum, C.pink, C.salmon], 0.9, 0.7);
  p.cel(blob([[x, 4.4], [x + 6, 5.6], [x + 8, 11], [x + 5, 16.8], [x, 18], [x - 5, 16.8], [x - 8, 11], [x - 6, 5.6]]), MOSS, 1.9, 1.1);
  // Paszcza z zębami (w klatkach strzału szeroko otwarta).
  const m = ell(x + 0.2, 13 - open * 0.3, 4.8, 2 + open);
  p.flat(m, C.black); p.flat(clip(ell(x + 0.2, 15.4 + open * 0.4, 2.8, 1.8), m), C.salmon);
  for (const d of [-3, -1, 1, 3]) p.flat(clip(poly([[x + d - 0.9, 10.6 - open], [x + d + 1.1, 10.6 - open], [x + d + 0.2, 13 - open * 0.7]]), m), C.white);
  for (const d of [-2, 0, 2]) p.flat(clip(poly([[x + d - 0.8, 15.6 + open], [x + d + 1, 15.6 + open], [x + d + 0.2, 13.8 + open * 0.6]]), m), C.white);
  eyeB(p, x - 2.8, 8 - open * 0.5, 1.7, 1.8, 0.4, 0.7, C.yellow); eyeB(p, x + 3.2, 8 - open * 0.5, 1.7, 1.8, -0.2, -0.7, C.yellow);
  return p.inkEdge();
}

const GEODE: R3 = [C.plum, C.pink, C.salmon], SAND: R3 = [C.orange, C.gold, C.yellow], DROWNED: R3 = [C.dgray, C.lavender, C.lgray], CARMINE: R3 = [C.dred, C.hotpink, C.salmon];

/** Wirujący: demoniczny shuriken, pięć zakrzywionych ostrzy obraca się wokół czerwonego oka. */
function spinner(f: number): Painter {
  const p = model(25, 25), X = 12.5;
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5 + (f * Math.PI) / 10, at = (r: number, t: number): P2 => [X + Math.cos(a + t) * r, X + Math.sin(a + t) * r];
    p.cel(poly([at(4, -0.7), at(6.8, -0.62), at(9.6, -0.38), at(12.2, 0.1), at(8.8, -0.02), at(6.6, 0.16), at(4.6, 0.6)]), IRON, 0.8, 0.8);
    p.stroke(...at(5.4, 0), ...at(9, -0.24), C.navy);
  }
  p.cel(ell(X, X, 5.3, 5.3), NIGHT, 1.1, 0.8);
  eyeB(p, X, X, 3.6, 3.4, 0.3, 0, C.yellow, C.red);
  p.flat(ell(X + 0.3, X + 0.2, 0.7, 1.5), C.black).cel(clip(ell(X, X, 3.8, 3.6), poly([[0, 0], [25, 0], [25, X - 0.4], [X, X - 1.6], [0, X - 0.4]])), NIGHT, 0.5, 0);
  return p.inkEdge();
}

/** Kultysta: niebieski kaptur większy od reszty ciała, świecące oczy w cieniu, kula mocy w dłoniach (f=1: rozbłysk, f=2/3: szata faluje). */
function cultist(f: number): Painter {
  const p = model(21, 24), w = f === 2 ? 0.8 : f === 3 ? -0.8 : 0, hot = f === 1;
  p.cel(blob([[7.4, 13], [13.6, 13], [17, 18], [18.4 + w, 22.4], [14.6 + w * 0.5, 21.4], [10.5 + w, 22.6], [6.4 + w * 0.5, 21.4], [2.6 + w, 22.4], [4, 18]]), BLUE, 1.6, 0.8);
  p.cel(blob([[10, 1], [15.6, 2.8], [18.6, 8.4], [17, 13.4], [10.6, 15.6], [4.2, 13.4], [2.4, 8.4], [3.6, 4.2], [1.4 - w, 2.6], [4, 1]]), BLUE, 1.9, 1);
  p.flat(ell(11.6, 9.2, 5, 4.4), C.navy, true);
  for (const s of [-1, 1]) glowEye(p, 11.8 + s * 2.4, 9.4, s, C.cyan, C.white, 1.05);
  p.cel(cap(5.4, 16.6, 8.8, 17.6, 1.6, 1.2), BLUE, 0.6, 0.4).cel(cap(16.4, 16.6, 13, 17.6, 1.6, 1.2), BLUE, 0.6, 0.4);
  if (hot) p.flat(ell(11, 17.2, 4, 4), C.cyan, true);
  p.cel(ell(11, 17.2, hot ? 3.2 : 2.6, hot ? 3.2 : 2.6), [C.cyan, C.white, C.white], 0.7, 0);
  return p.inkEdge();
}

/** Strażnik: unoszący się kryształ z jednym wielkim okiem, dwa odłamki krążą wokół. */
function sentinel(f: number, deco?: Deco): Painter {
  const p = model(27, 29), X = 13.5, o = f % 2 ? 0 : 0.8, a = (f * Math.PI) / 4;
  const bit = (t: number) => { const x = X + Math.cos(t) * 11, y = 16 + o + Math.sin(t) * 7; p.cel(poly([[x, y - 2.6], [x + 1.6, y], [x, y + 2.6], [x - 1.6, y]]), ICE, 0.6, 0.5); };
  for (const t of [a + Math.PI, a + Math.PI * 1.5]) bit(t);
  const top: P2 = [X, 0.9 + o], bot: P2 = [X, 27 + o];
  p.cel(poly([top, [X + 8.4, 9.4 + o], [X + 7.4, 16 + o], bot, [X - 7.4, 16 + o], [X - 8.4, 9.4 + o]]), BLUE, 2.2, 1.1);
  p.flat(poly([top, [X - 2, 8 + o], [X - 8.2, 9.4 + o]]), C.cyan).flat(poly([[X - 6.8, 16.4 + o], [X - 2.6, 19 + o], [X - 0.6, 26 + o]]), C.cyan);
  p.thin(X, 1.6 + o, X - 2, 8 + o, C.white).thin(X, 1.6 + o, X + 3, 8 + o, C.dblue).thin(X + 3, 19 + o, X, 26 + o, C.navy);
  eyeB(p, X, 13 + o, 5, 4.6, 0.4, 0);
  p.flat(ell(X + 0.4, 13.2 + o, 2.8, 3), C.pink).flat(ell(X + 0.4, 13.2 + o, 1.4, 1.8), C.black).flat(ell(X - 0.6, 11.8 + o, 0.8, 0.8), C.white);
  p.cel(clip(ell(X, 13 + o, 5.2, 4.8), poly([[X - 6, 6 + o], [X + 6, 6 + o], [X + 6, 10 + o], [X + 0.4, 11.6 + o], [X - 6, 10 + o]])), [C.dblue, C.blue, C.blue], 0.5, 0);
  for (const t of [a, a + Math.PI * 0.5]) bit(t);
  deco?.(p, f, o);
  return p.inkEdge();
}

/** Mimik: skrzynia z oczami na wieku i zębami w szparze; w klatce 1 paszcza rozwarta, język zwisa na front. */
function mimic(f: number): Painter {
  const p = model(26, 24), g = f ? 3.4 : 1.2, L = 10 - g * 0.5, B = 11 + g * 0.6;
  p.cel(poly([[3, B], [23, B], [22.4, 22.6], [3.6, 22.6]]), WOOD, 1.6, 0);
  p.flat(poly([[3.4, L - 0.6], [22.6, L - 0.6], [22.8, B + 0.8], [3.2, B + 0.8]]), C.black);
  if (f) p.cel(blob([[9, B - 1], [17, B - 1], [17.6, B + 3], [15.6, B + 6.4], [12, B + 6.6], [10.6, B + 3]]), [C.dred, C.hotpink, C.salmon], 0.9, 0.7).stroke(13.4, B, 13.8, B + 4.4, C.dred);
  for (let i = 0; i < 5; i++) { const x = 4.4 + i * 3.8; p.cel(poly([[x, B + 1], [x + 3, B + 1], [x + 1.5, B - 2.2]]), WHITE, 0, 0, false); }
  p.stroke(3, B + 0.8, 22.8, B + 0.8, C.black);
  p.cel(poly([[2.4, L], [2.6, 4.6 - g * 0.3], [5.6, 1.4 - g * 0.1], [20.4, 1.4 - g * 0.1], [23.4, 4.6 - g * 0.3], [23.6, L]]), WOOD, 1.7, 1);
  for (let i = 0; i < 5; i++) { const x = 4 + i * 3.8; p.cel(poly([[x, L - 0.2], [x + 3.2, L - 0.2], [x + 1.6, L + 2.6]]), WHITE, 0, 0, false); }
  for (const x of [2.6, 20.4]) p.cel(poly([[x, L], [x + 0.2, 4.4 - g * 0.3], [x + 1.4, 1.6], [x + 3, 1.6], [x + 3, L]]), GOLD, 0.8, 0.6).cel(poly([[x + 0.3, B + 1.4], [x + 3, B + 1.4], [x + 3, 22.4], [x + 0.5, 22.4]]), GOLD, 0.8, 0.6);
  for (const s of [-1, 1]) eyeB(p, 13 + s * 4, 5.6 - g * 0.2, 2.4, 2.5, -s * 0.2, -s * 0.8, C.yellow);
  if (!f) p.cel(poly([[11.2, 11], [14.8, 11], [14.6, 16.4], [11.4, 16.4]]), GOLD, 0.7, 0.5).flat(ell(13, 13.2, 0.9, 0.9), C.black).flat(poly([[12.6, 13], [13.4, 13], [13.6, 15.4], [12.4, 15.4]]), C.black);
  return p.inkEdge();
}

/** Biały jeleń: duch lasu, wielka głowa z rozłożystym złotym porożem, puszysta pierś i ogon, nogi w galopie. */
function stag(f: number): Painter {
  const p = model(29, 28), o = [0, -0.9, 0, 0.5][f], sw = [2.6, 0.6, -2.4, 0][f];
  for (const [x, d] of [[8.6, -sw], [17.4, sw]] as const) p.cel(cap(x, 19 + o, x + d, 25.6, 1.3, 1), [C.dgray, C.lavender, C.lgray], 0.5, 0);
  p.cel(blob([[4, 14 + o], [1.6, 12 + o], [2, 15.6 + o], [5, 17 + o]]), WHITE, 0.5, 0);
  p.cel(blob([[5, 13.4 + o], [11, 12.4 + o], [18, 12 + o], [20, 16 + o], [17, 20 + o], [9, 20.4 + o], [4.4, 18 + o]]), WHITE, 1.7, 0);
  for (const [x, d] of [[7, sw], [16, -sw]] as const) p.cel(cap(x, 19 + o, x + d, 25.8, 1.4, 1.1), STEEL, 0.5, 0).flat(ell(x + d, 26.4, 1.3, 0.9), C.gold, true);
  // Poroże.
  for (const [q, z] of [[0, 1], [4.4, 0]] as const) {
    const x = 18 + q, y = 7 + o;
    for (const s of [cap(x, y, x - 1.4 + z * -0.6, y - 3, 0.8), cap(x - 1.6, y - 2.6, x - 0.8 + q * 0.5, y - 6, 0.75, 0.6), cap(x - 1.6, y - 3, x - 4.4 + q * 1.4, y - 4.4, 0.7, 0.55), cap(x - 1, y - 4.4, x + 1.8 + q * 0.3, y - 5.6, 0.6, 0.5)]) p.cel(s, GOLD, 0.3, 0.3);
  }
  // Pierś z grzywą, głowa z pyskiem i uchem.
  p.cel(blob([[15, 10 + o], [21, 11 + o], [22, 16 + o], [19.6, 20.6 + o], [17.6, 18.4 + o], [15, 19 + o], [14, 14 + o]]), WHITE, 1, 0);
  p.cel(blob([[14.6, 6.6 + o], [11.4, 5.4 + o], [12.4, 8.4 + o], [15.4, 9.4 + o]]), WHITE, 0.5, 0);
  p.cel(blob([[15, 6 + o], [20, 5.4 + o], [23, 7.6 + o], [26.6, 10.4 + o], [26.4, 13 + o], [22, 13.8 + o], [16.4, 13 + o], [14, 9.6 + o]]), WHITE, 1.1, 0);
  p.flat(ell(26.2, 10.8 + o, 0.9, 0.8), C.black);
  eye2(p, 20.6, 9.4 + o, C.cyan, 1.1);
  return p.inkEdge();
}

/** Tarczownik: mały rycerz schowany za ogromną pawężą, hełm z pióropuszem, buzdygan za plecami (łuk tarczy rysuje render.ts). */
function shieldbearer(f: number): Painter {
  const p = model(27, 26), o = [0, -0.7, 0.3][f], w = [0, 0.8, -0.6][f];
  p.cel(cap(5.4, 18 + o, 3.4, 8 + o, 0.8), WOOD, 0.4, 0.3);
  for (const [x, y] of [[0.8, 5], [6, 4.4], [3, 1.6], [4, 8.4]]) p.cel(ell(x + 0.2, y + o, 1, 1), STEEL, 0.3, 0.3);
  p.cel(ell(3.3, 5.2 + o, 2.8, 2.8), IRON, 0.8, 0.6);
  legs(p, [0, 1, 3][f], 9.4, 13.6, 21, IRON, 1.6, 1.8);
  p.cel(blob([[8, 14 + o], [16, 14 + o], [16.8, 20 + o], [12, 22.4 + o], [7, 20 + o]]), RED, 1.3, 0.7).cel(ell(6.6, 16 + o, 2.4, 2.2), STEEL, 0.8, 0.5);
  // Hełm z wizjerem i pióropuszem.
  p.cel(blob([[11.4, 3 + o], [8.4 - w, 0.9 + o], [4.6 - w, 2.4 + o], [3.8 - w, 6.4 + o], [6.4, 5.4 + o], [9, 6 + o]]), RED, 0.9, 0.7);
  p.cel(blob([[12, 2.6 + o], [17, 4 + o], [19, 9 + o], [18, 14 + o], [12, 15.6 + o], [6.4, 14 + o], [5.4, 9 + o], [7.2, 4 + o]]), STEEL, 1.8, 1);
  p.flat(blob([[9.4, 8 + o], [14, 7.4 + o], [19, 8 + o], [18.6, 11 + o], [14, 11.4 + o], [10, 10.8 + o]]), C.black);
  for (const x of [12.4, 16.6]) p.flat(ell(x, 9.5 + o, 1.1, 1), C.red).flat(ell(x, 9.2 + o, 0.5, 0.4), C.yellow);
  // Pawęż z herbem słońca.
  p.cel(blob([[15.6, 11.6 + o], [20.4, 9.8 + o], [25.4, 11.6 + o], [25.8, 18 + o], [23.6, 22.6 + o], [20.4, 25 + o], [17.2, 22.6 + o], [15, 18 + o]]), GOLD, 1.1, 0.8);
  p.cel(blob([[17, 13 + o], [20.4, 11.6 + o], [24, 13 + o], [24.2, 18 + o], [22.6, 21.6 + o], [20.4, 23.2 + o], [18.2, 21.6 + o], [16.6, 18 + o]]), BLUE, 1.2, 0.8);
  p.cel(poly([[20.4, 12.8 + o], [21.4, 16 + o], [24, 17 + o], [21.4, 18 + o], [20.4, 21.4 + o], [19.4, 18 + o], [16.9, 17 + o], [19.4, 16 + o]]), GOLD, 0.4, 0.4);
  return p.inkEdge();
}

/** Przywoływacz: szaman w wielkiej kościanej masce z rogami, fioletowa szata z futrem, kostur z zieloną kulą (pulsuje przed przywołaniem). */
function summoner(f: number): Painter {
  const p = model(27, 28), o = [0, -0.5, 0.3][f], R = [3, 3.5, 4][f];
  p.cel(blob([[8, 15 + o], [15, 15 + o], [18, 22], [18.6, 26.4], [14.6, 25.4], [11.4, 26.8], [8, 25.4], [4, 26.4], [4.8, 22]]), PURPLE, 1.7, 0.9);
  for (const [x, y] of [[8.4, 23], [11.6, 21.4], [14.6, 23.4]]) p.flat(ell(x, y, 0.7, 0.9), C.lime);
  p.cel(blob([[5, 16 + o], [11.4, 14 + o], [18, 16 + o], [18.4, 19 + o], [15.4, 18.4 + o], [13.4, 20.4 + o], [11.4, 18.6 + o], [9.4, 20.4 + o], [7.4, 18.4 + o], [4.4, 19 + o]]), LEATHER, 0.9, 0.6);
  // Rogi i maska-czaszka.
  for (const s of [-1, 1]) p.cel(blob([[11.4 + s * 4, 6 + o], [11.4 + s * 7, 5.4 + o], [11.4 + s * 8.4, 2 + o], [11.4 + s * 7.6, 0.6 + o], [11.4 + s * 6, 2.8 + o], [11.4 + s * 3.4, 3.4 + o]]), LEATHER, 0.7, 0.5);
  p.cel(blob([[11.4, 3 + o], [16.4, 4.4 + o], [18, 9 + o], [16, 13 + o], [14.6, 16.6 + o], [11.8, 17.6 + o], [9, 16.6 + o], [7, 13 + o], [5, 9 + o], [6.4, 4.4 + o]]), BONE, 1.5, 0);
  for (const s of [-1, 1]) p.flat(ell(12 + s * 3, 9.6 + o, 2, 2.3, s * 0.25), C.black).flat(ell(12 + s * 3, 9.9 + o, 0.9, 1.1), C.lime);
  p.flat(poly([[12, 12 + o], [12.9, 13.6 + o], [11.1, 13.6 + o]]), C.black);
  for (const x of [10.4, 12, 13.6]) p.stroke(x, 14.8 + o, x, 16.6 + o, C.black);
  p.stroke(11.4, 3.6 + o, 11.8, 6.2 + o, C.dred).stroke(8, 5 + o, 9, 6.8 + o, C.dred).stroke(15, 5 + o, 14.4, 6.8 + o, C.dred);
  // Kostur ze szponem i kulą.
  p.cel(cap(22.8, 9 + o, 21.8, 26.6 + o, 0.85), LEATHER, 0.5, 0.4);
  if (f === 2) p.flat(ell(22.8, 5.8 + o, R + 0.8, R + 0.8), C.yellow, true);
  p.cel(ell(22.8, 5.8 + o, R, R), [C.green, C.lime, C.yellow], 0.9, 0.6).flat(ell(21.8, 4.6 + o, 0.8, 0.8), C.white);
  for (const s of [-1, 1]) p.cel(blob([[22.8, 10.4 + o], [22.8 + s * 3.4, 8.8 + o], [22.8 + s * 3.8, 5.4 + o], [22.8 + s * 2.4, 7.8 + o]]), BONE, 0.3, 0);
  p.cel(cap(16.4, 18.4 + o, 20.6, 18.6 + o, 1.7, 1.4), PURPLE, 0.6, 0.4).cel(ell(21.8, 18.6 + o, 1.4, 1.3), SKIN, 0.4, 0);
  return p.inkEdge();
}

/** Kamikaze: bomba z wściekłą miną, iskrzący lont, biegnące buty (f=1: rozżarzona). */
function kamikaze(f: number): Painter {
  const p = model(21, 25), hot = f === 1, X = 10, o = hot ? -0.8 : 0;
  for (const [x, d] of [[6.4, hot ? -1.2 : 0.6], [13, hot ? 1.2 : -0.6]]) p.cel(join(cap(x, 19, x + d, 21.6, 1.2), ell(x + d + 0.6, 22.4, 2.1, 1.3)), WOOD, 0.6, 0.4);
  p.cel(ell(X, 13.4 + o, 7.8, 7.6), hot ? [C.dred, C.red, C.orange] : [C.navy, C.slate, C.lavender], 1.9, 1);
  p.flat(ell(X - 4, 9 + o, 1.6, 1, -0.7), hot ? C.yellow : C.lgray);
  p.cel(poly([[X + 1, 4.6 + o], [X + 5.4, 5.8 + o], [X + 4.6, 8.4 + o], [X + 0.2, 7.2 + o]]), IRON, 0.5, 0.5);
  p.cel(cap(X + 3.4, 5.4 + o, X + 6, 2.8 + o, 0.65), WOOD, 0.3, 0.3);
  const s = hot ? 1.3 : 1, sx = X + 7, sy = 2.9 + o;
  p.cel(poly([0, 1, 2, 3, 4, 5, 6, 7].map((i): P2 => { const a = (i * Math.PI) / 4 + f * 0.4, r = (i % 2 ? 1.2 : 2.9) * s; return [sx + Math.cos(a) * r, sy + Math.sin(a) * r]; })), [C.orange, C.yellow, C.white], 0.3, 0.3);
  eyeB(p, X - 2, 12.4 + o, 2.2, 2.3, 0.5, 0.9, C.yellow, C.red);
  eyeB(p, X + 3.8, 12.4 + o, 2.2, 2.3, 0, -0.9, C.yellow, C.red);
  p.flat(blob([[X - 2.8, 16.2 + o], [X + 1, 15.8 + o], [X + 4.8, 16.2 + o], [X + 3.8, 18.8 + o], [X + 1, 19.4 + o], [X - 1.8, 18.8 + o]]), C.black).flat(poly([[X - 2, 16.7 + o], [X + 4, 16.7 + o], [X + 3.4, 18.4 + o], [X - 1.4, 18.4 + o]]), C.white);
  for (const x of [0, 1.4, 2.8]) p.thin(X - 0.4 + x, 16.6 + o, X - 0.4 + x, 18.4 + o, C.black);
  return p.inkEdge();
}

/** Skoczek: kryształowa zjawa, szpiczasta głowa z maską i skośnymi oczami, odłamki-ręce i ogon z kryształków. */
function blinker(f: number): Painter {
  const p = model(23, 25), X = 11.5, o = [0, -0.7, 0, 0.7][f], d = [0, 1, 0.4, -0.6][f];
  for (const [x, y, h] of [[X - 3, 20.4, 2.4], [X + 3, 20.4, 2.4], [X, 22, 2.6]]) p.cel(poly([[x, y - h + o - d * 0.4], [x + 1.4, y + o], [x, y + h * 0.9 + o], [x - 1.4, y + o]]), BLUE, 0.5, 0.4);
  for (const s of [-1, 1]) p.cel(poly([[X + s * (8.4 + d * 0.5), 8.6 + o], [X + s * (10.2 + d * 0.5), 13 + o], [X + s * (7.8 + d * 0.5), 17.6 + o], [X + s * (7 + d * 0.5), 12.6 + o]]), ICE, 0.7, 0.5);
  p.cel(poly([[X, 0.6 + o], [X + 5.6, 7 + o], [X + 6.6, 11.4 + o], [X + 3.6, 17 + o], [X, 19.4 + o], [X - 3.6, 17 + o], [X - 6.6, 11.4 + o], [X - 5.6, 7 + o]]), ICE, 1.9, 1.1);
  p.thin(X, 1.6 + o, X - 1.4, 7.4 + o, C.white).thin(X, 1.6 + o, X + 2, 7.4 + o, C.blue);
  p.flat(blob([[X - 5.4, 9.4 + o], [X + 0.4, 8.6 + o], [X + 6, 9.4 + o], [X + 4.6, 13.8 + o], [X + 0.4, 15.4 + o], [X - 4, 13.8 + o]]), C.navy, true);
  for (const s of [-1, 1]) glowEye(p, X + 0.4 + s * 2.6, 11.6 + o, s, f === 1 ? C.white : C.cyan, C.white, 1.15);
  return p.inkEdge();
}

/** Pajęczarz: pająk z odwłokiem-czaszką w górze, wielkie oczy i kły z przodu, osiem grubych nóg unosi się falą. */
function weaver(f: number): Painter {
  const p = model(31, 23), X = 15.5;
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
    const up = (f + i + (s < 0 ? 2 : 0)) % 4 === 0 ? -1.4 : 0, kx = X + s * (7.4 + i * 1.7), ky = 6.6 + i * 1.6 + up, ex = X + s * (6.6 + i * 2.4), ey = 21.4 + up - (i === 3 ? 1.4 : 0);
    p.cel(cap(X + s * 4, 12.6, kx, ky, 1.1, 1), DARK, 0.4, 0.4).cel(cap(kx, ky, ex, ey, 1, 0.6), DARK, 0.4, 0.4);
  }
  p.cel(ell(X, 7.8, 7, 6.8), DARK, 1.8, 1);
  p.cel(join(ell(X, 6.4, 3.8, 3.4), poly([[X - 2, 8.6], [X + 2, 8.6], [X + 1.6, 11], [X - 1.6, 11]])), BONE, 0.7, 0);
  for (const s of [-1, 1]) p.flat(ell(X + s * 1.6, 6.6, 1.1, 1.3), C.black);
  p.cel(ell(X, 14.6, 5.6, 4.6), DARK, 1.2, 0.8);
  for (const s of [-1, 1]) { eyeB(p, X + s * 2.3, 14, 1.9, 2, -s * 0.2, -s * 0.6, C.salmon, C.dred); p.flat(ell(X + s * 4.4, 11.8, 0.8, 0.8), C.red, true); p.cel(poly([[X + s * 0.6, 17.4], [X + s * 2.6, 17.2], [X + s * 1.4, 21]]), BONE, 0.4, 0); }
  return p.inkEdge();
}

/** Ropucha bagienna: sama głowa z brzuchem, wyłupiaste oczy na czubku, ogromna paszcza; worek pod gardłem nadyma się w klatkach 1-2, w 3 przysiad. */
function toad(f: number, deco?: Deco): Painter {
  const p = model(28, 22), sq = f === 3 ? 1.6 : 0, b = [0, 0.8, 1.6, 0][f];
  p.cel(blob([[4, 14], [9, 13], [11, 17], [9.6, 20.6], [3, 20.6], [1.6, 17.6]]), GREEN, 1.2, 0.7);
  p.cel(blob([[7, 6.6 + sq], [14, 5.4 + sq], [22, 5.8 + sq], [26, 10.6 + sq], [24.6, 17 + sq * 0.4], [17, 20], [8, 19.4], [4.4, 13 + sq]]), GREEN, 2, 1);
  p.cel(ell(17 + b * 0.2, 16.4 + b * 0.2, 5.6 + b * 0.8, 3.2 + b * 0.6), [C.tan, C.cream, C.white], 0.8, 0);
  // Paszcza i nozdrza.
  p.stroke(8.6, 11.4 + sq, 13, 13.4 + sq, C.black).stroke(13, 13.4 + sq, 20.6, 13.6 + sq, C.black).stroke(20.6, 13.6 + sq, 25, 11.4 + sq, C.black);
  p.flat(ell(18.4, 9.8 + sq, 0.5, 0.5), C.teal).flat(ell(20.8, 9.8 + sq, 0.5, 0.5), C.teal);
  for (const [x, y, r] of [[6.4, 11, 1.1], [8.8, 8.6, 0.8], [6, 15, 0.9]]) p.flat(ell(x, y + sq, r, r), C.dgreen);
  for (const [x, l] of [[11.4, 0.4], [21.6, 0.2]]) { p.cel(ell(x, 5 + sq, 3.7, 3.6), GREEN, 0.9, 0.7); eyeB(p, x + 0.3, 5.2 + sq, 2.7, 2.6, l, 0, C.yellow); p.cel(clip(ell(x + 0.3, 5.2 + sq, 2.9, 2.8), poly([[x - 4, 0], [x + 4, 0], [x + 4, 3.8 + sq], [x - 4, 3.8 + sq]])), GREEN, 0, 0.5); }
  for (const x of [11, 20.4]) p.cel(blob([[x - 1.6, 17], [x + 1.4, 17], [x + 3, 20.8], [x - 3, 20.8]]), GREEN, 0.7, 0.5);
  deco?.(p, f, sq);
  return p.inkEdge();
}

/** Topielec: przygarbiony utopiec z grzywą wodorostów na twarzy, jedno wielkie świecące oko, długie szponiaste łapy i kapiąca woda. */
function lurker(f: number): Painter {
  const p = model(26, 28), o = bob(f), w = sway(f, 1);
  legs(p, f, 9.6, 14, 22, DROWNED, 1.6, 2.2);
  p.cel(cap(7, 15 + o, 4 - w * 0.4, 22 + o, 1.7, 1.4), DROWNED, 0.7, 0.5);
  for (const d of [-1.4, 0, 1.4]) p.cel(cap(4 - w * 0.4 + d * 0.7, 22.4 + o, 4 - w * 0.4 + d * 1.3, 24.6 + o, 0.7, 0.35), WHITE, 0.2, 0);
  p.cel(blob([[7.4, 13 + o], [16, 13 + o], [17, 19 + o], [12, 21 + o], [7, 19.4 + o]]), DROWNED, 1.3, 0.7);
  p.cel(poly([[7, 18.4 + o], [17, 18.4 + o], [17.6, 23.6], [15, 22], [13, 24.2], [11, 22.2], [8.6, 24], [6.4, 22]]), WOOD, 0.9, 0.6);
  p.cel(ell(12.6, 9.6 + o, 6.4, 6), DROWNED, 1.4, 0);
  // Oko, drugie w cieniu, i paszcza.
  p.flat(ell(15.4, 9.4 + o, 2.7, 2.9), C.navy).flat(ell(15.5, 9.4 + o, 1.8, 2), C.cyan).flat(ell(15.1, 8.7 + o, 0.8, 0.8), C.white);
  p.flat(blob([[11, 13.4 + o], [14.4, 13 + o], [17.8, 13.4 + o], [16.6, 15.4 + o], [12, 15.4 + o]]), C.black);
  for (const x of [12.4, 14.4, 16.2]) p.flat(poly([[x - 0.7, 13.4 + o], [x + 0.7, 13.4 + o], [x, 14.8 + o]]), C.white);
  p.cel(blob([[12, 0.9 + o], [17.4, 2.4 + o], [19.6, 6.4 + o], [17.4, 5.8 + o], [15.4, 6.6 + o], [13.4, 6 + o], [12.4, 10.4 + o], [11, 13.6 + o], [9.8, 11 + o], [8.4, 17.6 + o], [6.8, 13 + o], [4.4, 16.6 + o], [4.8, 8 + o], [7.4, 2.4 + o]]), GREEN, 1.5, 0.9);
  // Łapa uniesiona do ciosu.
  p.cel(cap(16.6, 16 + o, 20.4, 13.4 + o + w * 0.5, 1.7, 1.5), DROWNED, 0.7, 0.5).cel(cap(20.4, 13.4 + o + w * 0.5, 21.6, 8.6 + o + w * 0.5, 1.5, 1.8), DROWNED, 0.7, 0.5);
  for (const [d, h] of [[-2, 4.8], [-0.2, 5.6], [1.8, 5]]) p.cel(cap(21.6 + d * 0.6, 8 + o + w * 0.5, 21.8 + d * 1.5, 8.6 - h + o + w * 0.5, 0.75, 0.35), WHITE, 0.2, 0);
  p.flat(ell(20 + (f % 2), 18 + f, 0.6, 0.9), C.cyan, true);
  return p.inkEdge();
}

/** Salamandra: ognista jaszczurka z wielkim łbem, grzebieniem płomieni i pochodnią na końcu ogona. */
function salamander(f: number): Painter {
  const p = model(32, 21), o = bob(f, 0.6), w = sway(f, 1), T: R3 = [C.rust, C.orange, C.gold];
  p.cel(blob([[9, 13 + o], [5, 12.4 + o], [3.4, 8 + o + w * 0.4], [5.4, 7.4 + o + w * 0.4], [7, 9.6 + o], [11, 9.6 + o]]), T, 0.9, 0.6);
  p.cel(blob([[4.4 + w * 0.6, 0.7 + o], [7, 4.4 + o], [6.6, 8 + o], [4, 9 + o], [1.4, 7.4 + o], [1.4, 4 + o]]), [C.red, C.gold, C.yellow], 0.8, 0);
  const g = [1.2, -1.2][f % 2] * (f < 2 ? 1 : -1);
  for (const [x, d] of [[11, -g], [18.4, g]] as const) p.cel(cap(x, 14.6, x + d, 18.4, 1.5, 1.4), [C.dred, C.rust, C.orange], 0.5, 0.4);
  p.cel(poly([[8.4, 8.4 + o], [8, 3.6 + o], [11, 6 + o], [12, 1.6 + o + w * 0.3], [14.6, 5.4 + o], [16.6, 1.6 + o - w * 0.3], [18.4, 6 + o], [18, 9 + o]]), [C.dred, C.red, C.gold], 0.8, 0.7);
  p.cel(blob([[7.4, 9 + o], [13, 7 + o], [19, 8 + o], [20, 13 + o], [16, 17 + o], [9, 16.6 + o], [6.6, 13 + o]]), T, 1.5, 0.8);
  p.flat(clip(ell(13.4, 17 + o, 5.6, 2.6), blob([[7.4, 9 + o], [13, 7 + o], [19, 8 + o], [20, 13 + o], [16, 17 + o], [9, 16.6 + o], [6.6, 13 + o]])), C.yellow);
  for (const [x, y, r] of [[10, 10.6, 1.1], [13.4, 9.6, 0.9], [16, 11.6, 1]]) p.flat(ell(x, y + o, r, r), C.red);
  for (const [x, d] of [[8.6, g], [16.4, -g]] as const) p.cel(join(cap(x, 15, x + d, 18.6, 1.6, 1.5), ell(x + d + 0.8, 19.2, 2, 1)), T, 0.6, 0.4);
  // Łeb.
  p.cel(blob([[17, 6 + o], [21.4, 3.6 + o], [26, 5.4 + o], [30.4, 9.4 + o], [30.4, 13 + o], [25.6, 15.4 + o], [19, 14.8 + o], [16, 11 + o]]), T, 1.5, 0.9);
  p.stroke(22, 12.6 + o, 26, 12.8 + o, C.black).stroke(26, 12.8 + o, 30, 11.2 + o, C.black).flat(poly([[24.6, 12.9 + o], [26.2, 12.9 + o], [25.4, 14.6 + o]]), C.white).flat(ell(29.2, 9.2 + o, 0.5, 0.5), C.dred);
  eyeB(p, 23.4, 8.2 + o, 2.4, 2.6, 0.6, 0.9, C.lime);
  return p.inkEdge();
}

/** Skorpion: wielkie szczypce z przodu, segmentowy ogon zawinięty nad grzbietem z jarzącym się żądłem. */
function scorpion(f: number, deco?: Deco): Painter {
  const p = model(33, 26), o = bob(f, 0.6), w = sway(f, 0.8), pinch = f % 2 ? 0.6 : -0.3;
  for (const [x, y, r] of [[7.6, 16, 3], [5, 12.6, 2.8], [4.4, 8.6, 2.6], [6.4, 5.2, 2.5], [10, 3.4, 2.4]]) p.cel(ell(x, y + o + (y < 10 ? w * 0.4 : 0), r, r), SAND, 0.8, 0.6);
  p.cel(blob([[11.6, 2 + o + w * 0.4], [15.4, 2.6 + o + w * 0.4], [18, 7 + o + w * 0.4], [14.6, 6.4 + o + w * 0.4], [12, 5.4 + o + w * 0.4]]), CARMINE, 0.6, 0.6);
  for (const [i, x] of [9, 12.4, 15.8, 19].entries()) { const d = (f + i) % 2 ? 1.2 : -0.6; p.cel(cap(x, 18.6, x - 1 + d, 23.8, 0.9, 0.6), [C.rust, C.orange, C.gold], 0.4, 0.3); }
  p.cel(cap(20, 16 + o, 25, 19.8 + o, 1.2), SAND, 0.5, 0.4);
  p.cel(blob([[7, 14 + o], [12, 11.4 + o], [19, 11.6 + o], [23.4, 15 + o], [22, 19.4 + o], [14, 21 + o], [8, 19.6 + o]]), SAND, 1.6, 0.9);
  for (const x of [11.4, 15]) p.stroke(x, 12.2 + o, x + 0.6, 20 + o, C.orange);
  eyeB(p, 18, 14.8 + o, 1.7, 1.9, 0.4, 0.7);
  eyeB(p, 21.6, 14.8 + o, 1.5, 1.8, 0.2, -0.6);
  p.stroke(18.4, 18.4 + o, 21.6, 18.2 + o, C.black);
  // Szczypce: tylne wyżej, przednie niżej, zamykają się na zmianę.
  p.cel(cap(21, 13.4 + o, 24.4, 9.6 + o, 1.2), SAND, 0.5, 0.4);
  for (const [x, y, s] of [[26, 7.8, 1], [27.2, 19.8, -1]] as const) {
    p.cel(blob([[x - 2.6, y + o], [x, y - 3.2 + o], [x + 4.4, y - 2.6 - pinch * s + o], [x + 5.6, y - 0.4 - pinch * 0.6 + o], [x + 1.6, y + o], [x + 5, y + 1.6 + pinch * 0.6 + o], [x + 3, y + 3 + o], [x - 0.6, y + 2.8 + o]]), SAND, 0.8, 0.7);
  }
  deco?.(p, f, o);
  return p.inkEdge();
}

/** Rozszczepieniec: żywa geoda pęknięta na dwie połówki, w szczelinie kryształy, na każdej połówce gniewne oko (w klatkach 2-3 rozchyla się). */
function splitter(f: number, deco?: Deco): Painter {
  const p = model(26, 25), d = [0.4, 0.8, 1.8, 1.4][f], X = 13, Y = 13;
  const zig = (s: number): P2[] => [[X + s * 0.4, 3], [X + s * 0.4 + 1.2, 7], [X + s * 0.4 - 1.2, 11], [X + s * 0.4 + 1.2, 15.4], [X + s * 0.4 - 0.6, 23]];
  for (const [x, y, h, l] of [[7, 5, 4, -1.4], [19, 5, 4, 1.4], [3.8, 9.4, 3, -2], [22.2, 9.4, 3, 2]]) p.cel(poly([[x - 1.5, y + 2], [x + l, y - h + 1], [x + 1.5, y + 2]]), ICE, 0.4, 0.4);
  p.flat(ell(X, Y, 5, 9), C.cyan, true).flat(ell(X, Y, 2.6, 7), C.white);
  for (const s of [-1, 1]) {
    const half = clip(ell(X + s * d, Y, 9.8, 9.6), poly(s < 0 ? [...zig(-d), [0, 26], [0, 0]] : [...zig(d), [26, 26], [26, 0]]));
    p.cel(half, GEODE, 1.8, 0.9);
  }
  eyeB(p, X - 5.2 - d, 12, 2.4, 2.6, 0.6, 1, C.yellow);
  eyeB(p, X + 5.4 + d, 12, 2.4, 2.6, -0.2, -1, C.yellow);
  p.stroke(X - 7 - d, 17.6, X - 3 - d, 16.6, C.black).stroke(X + 7 + d, 17.6, X + 3.4 + d, 16.6, C.black);
  deco?.(p, f, 0);
  return p.inkEdge();
}

/** Odbicie: rycerz z tafli szkła, hełm jak wycięty z lustra, ukośne refleksy, szklany miecz. */
function mirror(f: number, deco?: Deco): Painter {
  const p = model(27, 28), o = [0, -0.6, 0, 0.6][f], w = sway(f, 0.8);
  p.cel(poly([[8, 14 + o], [15.4, 14 + o], [18.8, 20], [18.4 + w, 26.4], [15 + w * 0.5, 23.8], [11.8 + w, 27], [8.4 + w * 0.5, 23.8], [4.8 + w, 26.4], [5, 20]]), ICE, 1.8, 0.9);
  p.flat(poly([[9.4, 16 + o], [11.6, 16 + o], [7.8, 23], [6.6, 21.4]]), C.white).flat(poly([[13, 16 + o], [13.8, 16 + o], [10.6, 23], [9.8, 23]]), C.white);
  p.cel(poly([[11.6, 0.9 + o], [16, 4 + o], [18.6, 9.4 + o], [16.6, 14.4 + o], [12, 16.6 + o], [7, 14.4 + o], [4.8, 9.4 + o], [7, 4 + o]]), [C.lavender, C.lgray, C.white], 1.8, 1);
  p.flat(poly([[8.6, 4 + o], [10.4, 3 + o], [7.4, 9 + o], [6.2, 8.8 + o]]), C.white);
  p.flat(poly([[8.4, 8.4 + o], [18, 7.4 + o], [17.4, 11.4 + o], [12.8, 12.6 + o], [9, 11.6 + o]]), C.navy, true);
  for (const s of [-1, 1]) glowEye(p, 13.2 + s * 2.3, 9.8 + o, s, C.cyan, C.white, 0.95);
  p.cel(poly([[21, 17 + o], [23.2, 17 + o], [24.6, 6 + o], [23.2, 1.6 + o], [21.2, 6 + o]]), ICE, 0.7, 0.6).cel(cap(19.6, 17.4 + o, 24.8, 17.4 + o, 0.8), STEEL, 0.3, 0.3);
  p.cel(cap(16.8, 17.6 + o, 20.6, 19.6 + o, 1.6, 1.4), STEEL, 0.6, 0.4).cel(ell(21.9, 19.8 + o, 1.4, 1.3), STEEL, 0.4, 0.4);
  deco?.(p, f, o);
  return p.inkEdge();
}

/** Złoty szlam: monety i okruchy w galarecie, korona na czubku. */
const goldslime = (f: number): Painter => slimeOf(f, GOLD, C.dbrown, (p, top, w) => crown(p, 11 + w * 0.4, top + 1.4, 7));

/** Minibossy (strażnicy aktów, skala 2): ciało zwykłego wroga z własnymi insygniami, żeby nie wyglądały jak powiększony zwykły wróg. */
const MINIBOSSES: Record<string, (f: number) => Painter> = {
  // Król dzików: korona, złote kły, blizna przez oko.
  boarking: (f) => boar(f, (p, _, o) => {
    crown(p, 19.6, 5.6 + o, 7.4);
    p.cel(blob([[20.4, 16.6 + o], [23, 16.4 + o], [24.4, 13 + o], [23.8, 10.2 + o], [22, 13 + o]]), GOLD, 0.6, 0.5).stroke(17.6, 7 + o, 19, 12.4 + o, C.hotpink);
  }),
  // Matrona ropuch: korona-lotos między oczami i naszyjnik.
  toadqueen: (f) => toad(f, (p, _, sq) => {
    for (const [d, h] of [[-3, 2.6], [3, 2.6], [-1.6, 4.4], [1.6, 4.4], [0, 5.4]]) p.cel(blob([[16.6 + d * 0.4 - 1.3, 5.4 + sq], [16.6 + d * 0.4 + 1.3, 5.4 + sq], [16.6 + d * 1.3, 5.6 + sq - h]]), PURPLE, 0.4, 0.5);
    p.cel(ell(16.6, 5.6 + sq, 2, 1), GOLD, 0.3, 0.3);
  }),
  // Tyran piasku: karmazynowy pancerz i złote kolce na grzbiecie.
  sandtyrant: (f) => scorpion(f, (p, _, o) => {
    p.swap({ [C.orange]: C.dred, [C.gold]: C.red, [C.yellow]: C.salmon, [C.rust]: C.ddbrown, [C.dred]: C.orange, [C.hotpink]: C.gold, [C.salmon]: C.yellow });
    for (const x of [10, 13.6, 17]) p.cel(poly([[x - 1.6, 12.6 + o], [x + 1.6, 12.4 + o], [x - 0.6, 7.6 + o]]), GOLD, 0.5, 0.4);
  }),
  // Strzaskany rycerz: ciemne szkło, czerwony wizjer, pęknięcia z żarem.
  shatterknight: (f) => mirror(f, (p, _, o) => {
    p.swap({ [C.cyan]: C.dgray, [C.blue]: C.slate, [C.white]: C.lavender, [C.lgray]: C.dgray, [C.lavender]: C.slate });
    for (const s of [-1, 1]) glowEye(p, 13.2 + s * 2.3, 9.8 + o, s, C.hotpink, C.white, 0.95);
    for (const [a, b, c, d] of [[8, 18, 10.4, 20.4], [10.4, 20.4, 9.4, 24], [15, 17, 14, 21], [15.4, 3.6, 14.4, 6.6]]) p.stroke(a, b + o, c, d + o, C.hotpink);
  }),
  // Pryzmat pustki: geoda w barwach pustki z krążącymi okruchami.
  voidprism: (f) => splitter(f, (p, k) => {
    p.swap({ [C.plum]: C.navy, [C.pink]: C.slate, [C.salmon]: C.lavender, [C.cyan]: C.hotpink, [C.blue]: C.plum });
    for (let i = 0; i < 4; i++) { const a = (k * Math.PI) / 8 + (i * Math.PI) / 2, x = 13 + Math.cos(a) * 11.4, y = 12.6 + Math.sin(a) * 10.4; p.cel(poly([[x, y - 1.8], [x + 1.2, y], [x, y + 1.8], [x - 1.2, y]]), CARMINE, 0.4, 0.3); }
  }),
  // Strażnik skarbca: złote okucia kryształu i korona nad szczytem.
  vaultwarden: (f) => sentinel(f, (p, _, o) => {
    p.cel(poly([[5, 9 + o], [7.4, 8 + o], [8.6, 16.6 + o], [6.2, 16 + o]]), GOLD, 0.6, 0.5).cel(poly([[22, 9 + o], [19.6, 8 + o], [18.4, 16.6 + o], [20.8, 16 + o]]), GOLD, 0.6, 0.5);
    p.cel(poly([[10.8, 20.6 + o], [16.2, 20.6 + o], [13.5, 27.4 + o]]), GOLD, 0.7, 0.5);
    crown(p, 13.5, 6 + o, 7.6, C.hotpink);
  }),
  // Strażnik lochu: rogi, kajdany z łańcuchem i żarzące się oczy.
  dungeonkeeper: (f) => golem(f, (p, _, o) => {
    p.swap({ [C.blue]: C.orange, [C.cyan]: C.yellow, [C.dgreen]: C.slate, [C.green]: C.dgray, [C.lime]: C.lavender });
    for (const s of [-1, 1]) p.cel(blob([[15.5 + s * 7, 6 + o], [15.5 + s * 11, 5 + o], [15.5 + s * 12.4, 0.8 + o], [15.5 + s * 9.4, 2.6 + o], [15.5 + s * 5.6, 3 + o]]), BONE, 0.8, 0.5);
    for (let i = 0; i < 7; i++) p.cel(hoop(7.4 + i * 2.7, 19.4 + o + Math.sin((i / 6) * Math.PI) * 2.2, 1.7, 1.3, 0.8), STEEL, 0.2, 0.2);
  }),
};

/** Odłamek kryształu na plecach: podstawa (x, y), wysokość, pochylenie. */
const spike = (p: Painter, x: number, y: number, h: number, lean: number, r: R3 = PURPLE) => p.cel(poly([[x - 1.7, y], [x + lean, y - h], [x + 1.7, y]]), r, 0.5, 0.5);

/**
 * Odmiany pospolitych wrogów w biomach 1-4 (biom 0 = wygląd podstawowy): ta sama sylwetka, rozmiar i klatki,
 * inny materiał i dodatki, dobrane tak, żeby odcinały się od podłoża. Kolor pocisków się nie zmienia.
 */
export const LOOKS: Record<string, ((f: number) => Painter)[]> = {
  slime: [
    // Bagno: szlam z mułu z grzybem na czubku.
    (f) => slimeOf(f, [C.dbrown, C.brown, C.clay], C.ddbrown, (p, top, w) => { p.cel(cap(11, top + 1.4, 11 + w * 0.5, top - 1.4, 1.1), BONE, 0.3, 0); p.cel(blob([[7 + w, top - 1.2], [8.4 + w, top - 4], [11 + w, top - 4.8], [13.8 + w, top - 4], [15 + w, top - 1.2], [11 + w, top - 0.6]]), BLUE, 0.6, 0.5); }),
    // Pustkowie: szlam z popiołu z płomykiem.
    (f) => slimeOf(f, ROCK, C.slate, (p, top, w) => p.cel(blob([[11 + w * 1.4, top - 5], [13.4, top - 1.6], [12.8, top + 1.4], [9.2, top + 1.4], [8.6, top - 1.6]]), [C.red, C.gold, C.yellow], 0.6, 0)),
    // Otchłań: różowa galareta z kryształami na grzbiecie.
    (f) => slimeOf(f, PURPLE, C.plum, (p, top) => { spike(p, 8, top + 2, 4.4, -1, ICE); spike(p, 14, top + 2, 4.4, 1, ICE); spike(p, 11, top + 1.4, 5.4, 0, ICE); }),
    // Pustka: mglista galareta z gwiazdą nad czubkiem.
    (f) => slimeOf(f, [C.dgray, C.lavender, C.white], C.navy, (p, top, w) => p.cel(poly([0, 1, 2, 3, 4, 5, 6, 7].map((i): P2 => { const a = (i * Math.PI) / 4, r = i % 2 ? 1 : 2.8; return [11 + w + Math.cos(a) * r, top - 2.6 + Math.sin(a) * r]; })), [C.gold, C.yellow, C.white], 0.3, 0.3)),
  ],
  bat: [
    (f) => bat(f).swap({ [C.navy]: C.ddbrown, [C.plum]: C.dbrown, [C.pink]: C.brown, [C.salmon]: C.clay }),
    (f) => bat(f).swap({ [C.navy]: C.navy, [C.plum]: C.slate, [C.pink]: C.dgray, [C.salmon]: C.lavender, [C.yellow]: C.orange }),
    (f) => bat(f).swap({ [C.navy]: C.dgray, [C.plum]: C.lavender, [C.pink]: C.lgray, [C.salmon]: C.white }),
    (f) => bat(f).swap({ [C.navy]: C.dred, [C.plum]: C.hotpink, [C.pink]: C.salmon, [C.salmon]: C.peach }),
  ],
  eye: [
    (f) => eye(f).swap({ [C.dblue]: C.dgreen, [C.blue]: C.green, [C.cyan]: C.lime, [C.dred]: C.teal, [C.red]: C.dgreen, [C.plum]: C.teal, [C.pink]: C.dgreen, [C.salmon]: C.green }),
    (f) => eye(f).swap({ [C.dblue]: C.red, [C.blue]: C.orange, [C.cyan]: C.yellow, [C.dred]: C.ddbrown, [C.red]: C.dbrown, [C.plum]: C.ddbrown, [C.pink]: C.dbrown, [C.salmon]: C.brown }),
    (f) => eye(f).swap({ [C.dblue]: C.plum, [C.blue]: C.pink, [C.cyan]: C.salmon, [C.dred]: C.dgray, [C.red]: C.lavender, [C.plum]: C.dgray, [C.pink]: C.lavender, [C.salmon]: C.lgray }),
    (f) => eye(f).swap({ [C.dblue]: C.dred, [C.blue]: C.hotpink, [C.cyan]: C.salmon, [C.dred]: C.navy, [C.red]: C.plum, [C.plum]: C.navy, [C.pink]: C.plum, [C.salmon]: C.pink }),
  ],
  golem: [
    // Bagno: świecące grzyby na barkach.
    (f) => golem(f, (p, k, o) => {
      p.swap({ [C.blue]: C.green, [C.cyan]: C.lime });
      const sw = sway(k, 1);
      for (const [x, y] of [[4, 13 + sw], [26.6, 13 - sw], [21.4, 3.4]]) p.cel(cap(x, y + 1 + o, x, y - 1.4 + o, 0.8), BONE, 0.2, 0).cel(blob([[x - 2.6, y - 1.2 + o], [x, y - 4 + o], [x + 2.6, y - 1.2 + o], [x, y - 0.6 + o]]), BLUE, 0.4, 0.4);
    }),
    // Pustkowie: bazalt z żarem w szczelinach.
    (f) => golem(f, (p, _, o) => {
      p.swap({ [C.dgray]: C.navy, [C.lavender]: C.slate, [C.lgray]: C.dgray, [C.blue]: C.orange, [C.cyan]: C.yellow, [C.dgreen]: C.red, [C.green]: C.orange, [C.lime]: C.gold });
      for (const [a, b, c, d] of [[9.4, 14.6, 11, 17], [11, 17, 10.4, 20], [21.6, 13.6, 20, 16.4], [20, 16.4, 21, 19.6], [3, 15, 5, 17], [27.6, 15, 25.6, 17]]) p.stroke(a, b + o, c, d + o, C.orange);
    }),
    // Otchłań: z barków i głowy wyrastają kryształy.
    (f) => golem(f, (p, k, o) => {
      p.swap({ [C.blue]: C.pink, [C.cyan]: C.salmon, [C.dgreen]: C.dgray, [C.green]: C.lavender, [C.lime]: C.lgray });
      const sw = sway(k, 1);
      for (const [x, y, h, l] of [[3, 14 + sw, 5, -1.4], [6, 13.6 + sw, 4, 0], [28, 14 - sw, 5, 1.4], [25, 13.6 - sw, 4, 0], [12.4, 3.4, 2.8, -0.6], [18.6, 3.4, 2.8, 0.6]]) spike(p, x, y + o, h, l);
    }),
    // Pustka: różowy kamień z innego świata z jasnymi pęknięciami.
    (f) => golem(f, (p, _, o) => {
      p.swap({ [C.dgray]: C.plum, [C.lavender]: C.pink, [C.lgray]: C.salmon, [C.dgreen]: C.navy, [C.green]: C.slate, [C.lime]: C.lavender, [C.blue]: C.lavender, [C.cyan]: C.white });
      for (const [a, b, c, d] of [[9.4, 14.6, 11, 17], [11, 17, 10.4, 20], [21.6, 13.6, 20, 16.4]]) p.stroke(a, b + o, c, d + o, C.white);
    }),
  ],
};

/** Wrogowie i minibossy: sprite '<nazwa>@<klatka>'. */
export const MONSTER_MODELS: Record<string, (f: number) => Painter> = {
  slime, goldslime, bat, golem, eye, boar, wisp, thornling, spinner, cultist, sentinel, mimic, stag, shieldbearer, summoner, kamikaze, blinker, weaver,
  toad, lurker, salamander, scorpion, splitter, mirror, ...MINIBOSSES,
};
