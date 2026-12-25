import type { Painter } from './painter';
import { C } from '../core/palette';
import { blob, cap, clip, ell, poly, type P2 } from './shapes';
import { BLUE, BONE, BOSS, eyeB, FIRE, glowEye, GOLD, GREEN, ICE, model, NIGHT, PURPLE, WOOD, type R3 } from './toon';

/** Bossowie biomów 0-4 (sprite 'boss<biom>'), 4 klatki: oddech, puls, ruch detali. Zasady modelu: toon.ts. */

const CARMINE: R3 = [C.dred, C.hotpink, C.salmon], BASALT: R3 = [C.ddbrown, C.dbrown, C.brown], VOID: R3 = [C.navy, C.plum, C.pink];

/** Władca Otchłani: ogromna czaszka w przekrzywionej koronie, płaszcz z kołnierzem, unoszące się dłonie z kulami. */
function lich(f: number): Painter {
  const p = model(45, 44, BOSS), o = [0, 0.7, 1.2, 0.7][f], w = [0, 0.8, 0, -0.8][f], X = 22.5;
  p.cel(blob([[X, 21], [X + 10, 25 + o], [X + 13 + w, 36], [X + 14 + w, 41], [X + 9, 39.6], [X + 5 + w, 42.4], [X, 40], [X - 5 + w, 42.4], [X - 9, 39.6], [X - 14 + w, 41], [X - 13 + w, 36], [X - 10, 25 + o]]), NIGHT, 2.6, 1.2);
  p.flat(poly([[X - 2.6, 27], [X + 2.6, 27], [X + 4, 39.6], [X, 40.6], [X - 4, 39.6]]), C.navy); p.stroke(X - 2.8, 28, X - 4.2, 39.4, C.gold).stroke(X + 2.8, 28, X + 4.2, 39.4, C.gold);
  // Postawiony kołnierz.
  for (const s of [-1, 1]) p.cel(blob([[X + s * 2, 28 + o], [X + s * 13, 14 + o], [X + s * 15, 19 + o], [X + s * 13, 27 + o], [X + s * 7, 30 + o]]), CARMINE, 1.4, 0.9);
  // Czaszka ze szczęką.
  p.cel(blob([[X - 6, 22 + o], [X + 6, 22 + o], [X + 5.4, 28.4 + o * 1.4], [X, 29.6 + o * 1.4], [X - 5.4, 28.4 + o * 1.4]]), BONE, 1.2, 0);
  p.cel(blob([[X, 6 + o], [X + 8, 8 + o], [X + 11.4, 14.4 + o], [X + 9.6, 21 + o], [X + 6, 25 + o], [X, 25.6 + o], [X - 6, 25 + o], [X - 9.6, 21 + o], [X - 11.4, 14.4 + o], [X - 8, 8 + o]]), BONE, 2.6, 1.2);
  for (const s of [-1, 1]) {
    const e = blob([[X + s * 1.6, 16.6 + o], [X + s * 5, 13.4 + o], [X + s * 9, 14 + o], [X + s * 9, 19 + o], [X + s * 5.4, 21 + o], [X + s * 2, 19.4 + o]]);
    p.flat(e, C.black, true); p.flat(ell(X + s * 5.4, 17.4 + o, 2.2, 2.2), C.hotpink); p.flat(ell(X + s * 5.4, 17.2 + o, 1.3, 1.3), C.salmon); p.flat(ell(X + s * 5.4 - 0.4, 16.8 + o, 0.6, 0.6), C.white);
  }
  p.flat(poly([[X, 19.6 + o], [X + 1.5, 22 + o], [X - 1.5, 22 + o]]), C.black);
  for (const x of [-4.2, -2.1, 0, 2.1, 4.2]) p.stroke(X + x, 24 + o, X + x, 27 + o * 1.4, C.ddbrown);
  p.stroke(X - 5.6, 25.4 + o, X + 5.6, 25.4 + o, C.black).stroke(X - 7, 8.4 + o, X - 5, 12 + o, C.tan).stroke(X - 5, 12 + o, X - 6.4, 13.6 + o, C.tan);
  // Przekrzywiona korona.
  p.cel(poly([[X - 10, 10.6 + o], [X - 11.4, 2.6 + o], [X - 5.6, 6 + o], [X - 1.6, 0.8 + o], [X + 3, 5.2 + o], [X + 9.4, 0.9 + o], [X + 9.6, 8.6 + o], [X, 10.4 + o]]), GOLD, 1.4, 0.9);
  for (const [x, y, c] of [[-6, 8.3, C.hotpink], [0, 7.6, C.cyan], [6, 6.4, C.hotpink]] as const) { p.flat(ell(X + x, y + o, 1.3, 1.3), c, true); p.flat(ell(X + x - 0.4, y - 0.4 + o, 0.4, 0.4), C.white); }
  // Dłonie z kulami.
  for (const [s, r] of [[-1, CARMINE], [1, BLUE]] as const) {
    const x = X + s * 17.4, y = 30 - o * 1.6 * s;
    for (const [dx, dy] of [[-3.4, -1], [-2, 2.6], [1.6, 3], [3.6, 0]]) p.cel(cap(x + dx * 0.6, y + 2, x + dx, y + dy, 1.2, 0.9), BONE, 0.4, 0);
    p.cel(ell(x, y - 1.4, 3.6, 3.6), r, 1.2, 0.8); p.flat(ell(x - 1.2, y - 2.8, 0.8, 0.8), C.white);
  }
  return p.inkEdge();
}

/** Królowa Bagien: ropucha szersza niż wyższa, z koroną z lotosu i jęzorem; kostur z pałki wodnej w jednej łapie, kula błota w drugiej. */
function swampQueen(f: number): Painter {
  const p = model(46, 44, BOSS), X = 23, o = [0, 0.7, 1.2, 0.7][f];
  // Płaszcz z szuwarów.
  p.cel(blob([[X, 14], [X + 14, 18 + o], [X + 18, 30], [X + 17, 40], [X + 11, 38], [X, 41], [X - 11, 38], [X - 17, 40], [X - 18, 30], [X - 14, 18 + o]]), [C.navy, C.teal, C.dgreen], 2, 1);
  // Kostur z pałki wodnej.
  p.cel(cap(4.4, 12, 4.4, 41.6, 0.9), WOOD, 0.5, 0.4).cel(cap(4.4, 5, 4.4, 11, 2.3), WOOD, 0.9, 0.7).cel(blob([[4.6, 17], [8.6, 12], [9.6, 8], [6.6, 12]]), GREEN, 0.4, 0.4);
  // Stopy i brzuch.
  for (const s of [-1, 1]) p.cel(blob([[X + s * 5, 34], [X + s * 14, 32], [X + s * 17, 37], [X + s * 17.6, 42], [X + s * 5, 42.4], [X + s * 3.4, 39]]), GREEN, 1.4, 0.9);
  p.cel(ell(X, 30 + o * 0.6, 12.6, 10.6), GREEN, 2.4, 0).cel(ell(X, 32.4 + o * 0.6, 8.6, 7.4), [C.tan, C.cream, C.white], 1.4, 0);
  p.stroke(X - 5.4, 31 + o, X + 5.4, 31 + o, C.tan).stroke(X - 5, 35 + o, X + 5, 35 + o, C.tan);
  // Głowa z ogromną paszczą i jęzorem.
  p.cel(blob([[X - 8, 9 + o], [X + 8, 9 + o], [X + 15, 14 + o], [X + 16, 20 + o], [X + 11, 25.6 + o], [X, 27.4 + o], [X - 11, 25.6 + o], [X - 16, 20 + o], [X - 15, 14 + o]]), GREEN, 2.4, 1.2);
  const mouth = blob([[X - 13, 18.6 + o], [X - 6, 20.4 + o], [X, 20.8 + o], [X + 6, 20.4 + o], [X + 13, 18.6 + o], [X + 9.6, 24 + o], [X, 26 + o], [X - 9.6, 24 + o]]);
  p.flat(mouth, C.black, true).flat(clip(ell(X + 1, 25.4 + o, 6.6, 2.8), mouth), C.salmon);
  for (const s of [-1, 1]) p.flat(poly([[X + s * 7.4, 20.2 + o], [X + s * 9.8, 19.6 + o], [X + s * 8.8, 22.4 + o]]), C.white);
  for (const [x, y, r] of [[-12, 13, 1.1], [12.4, 14, 1.3], [-3.6, 12.6, 0.8], [10.4, 26.4, 1.2], [-11.4, 28.4, 1.3]]) p.flat(ell(X + x, y + o, r, r * 0.9), C.dgreen);
  p.flat(ell(X - 1.6, 16.4 + o, 0.6, 0.6), C.teal).flat(ell(X + 1.6, 16.4 + o, 0.6, 0.6), C.teal);
  // Oczy na czubku: ciężka fioletowa powieka.
  for (const s of [-1, 1]) {
    const x = X + s * 9, y = 9.4 + o, e = ell(x, y, 4.6, 4.5);
    p.cel(ell(x, y, 5.8, 5.6), GREEN, 1.2, 0.9);
    eyeB(p, x, y, 4.6, 4.5, -s * 0.7, 0, C.yellow);
    p.cel(clip(e, poly([[x - 6, y - 6], [x + 6, y - 6], [x + 6, y + (s > 0 ? -2 : 0.2)], [x - 6, y + (s > 0 ? 0.2 : -2)]])), PURPLE, 0.6, 0.6);
  }
  // Korona-lotos.
  for (const [d, h] of [[-5, 4], [5, 4], [-2.8, 6.4], [2.8, 6.4], [0, 7.6]]) p.cel(blob([[X + d * 0.5 - 1.9, 9 + o], [X + d * 0.5 + 1.9, 9 + o], [X + d * 0.9 + 1.4, 9 + o - h * 0.6], [X + d * 1.2, 9 + o - h], [X + d * 0.9 - 1.4, 9 + o - h * 0.6]]), PURPLE, 0.6, 0.7);
  p.cel(ell(X, 9 + o, 3.8, 1.6), GOLD, 0.5, 0.5);
  // Łapy: lewa na kosturze, prawa z kapiącą kulą błota.
  p.cel(cap(11, 28 + o, 6, 27 + o, 2.6, 2.2), GREEN, 0.9, 0.7).cel(ell(4.6, 27 + o, 3, 2.4), GREEN, 0.7, 0.6);
  const by = 23 - o * 1.4;
  p.cel(cap(35, 29 + o, 40, 29 - o * 0.6, 2.6, 2.2), GREEN, 0.9, 0.7).cel(ell(40.6, by, 4.4, 4.2), WOOD, 1.2, 0.9).flat(ell(39, by - 1.6, 1.1, 0.8), C.tan).cel(blob([[36.6, 28 - o], [40.6, 27 - o], [44.6, 28 - o], [42.6, 31 - o], [38.4, 31 - o]]), GREEN, 0.7, 0.5);
  p.flat(ell(43 - (f % 2), 32.4 + f * 1.4, 0.9, 1.2), C.brown, true);
  return p.inkEdge();
}

/** Żar Pustkowia: bazaltowy olbrzym z płonącą czupryną, w szczelinach lawa, pięści z magmy większe od głowy (rdzeń i pęknięcia pulsują). */
function magmaLord(f: number): Painter {
  const p = model(47, 45, BOSS), X = 23.5, o = [0, 0.6, 1, 0.6][f], hot = f % 2 === 1, glow = hot ? C.yellow : C.gold;
  const crack = (...q: P2[]) => { for (let i = 1; i < q.length; i++) p.cel(cap(q[i - 1][0], q[i - 1][1], q[i][0], q[i][1], hot ? 0.75 : 0.6), [C.orange, glow, glow], 0, 0, false); };
  for (const s of [-1, 1]) { p.cel(blob([[X + s * 3, 32], [X + s * 10, 31], [X + s * 12, 38], [X + s * 12.6, 43], [X + s * 3, 43.4], [X + s * 2, 38]]), BASALT, 1.8, 1); crack([X + s * 6, 36], [X + s * 8, 38.4], [X + s * 7, 41]); }
  // Płonąca czupryna.
  const t = [0, 1.4, 0.2, -1.4][f];
  p.cel(blob([[X - 8, 12 + o], [X - 10.6, 6 + o], [X - 6.6, 7 + o], [X - 6 + t * 0.6, 1.4 + o], [X - 2, 5 + o], [X + 1 + t, 0.6], [X + 3.4, 5.4 + o], [X + 7.4 + t * 0.6, 2 + o], [X + 7.4, 7.4 + o], [X + 11, 6.4 + o], [X + 8.4, 12 + o]]), FIRE, 1.4, 0.9);
  p.flat(blob([[X - 4.6, 12 + o], [X - 3.4, 7.4 + o], [X + 0.6 + t * 0.5, 5 + o], [X + 4, 7.6 + o], [X + 5, 12 + o]]), C.yellow);
  // Tułów-głaz z barkami, rdzeń w piersi.
  p.cel(blob([[X - 12, 16 + o], [X, 14 + o], [X + 12, 16 + o], [X + 13.6, 24 + o], [X + 9, 34 + o * 0.5], [X, 36 + o * 0.5], [X - 9, 34 + o * 0.5], [X - 13.6, 24 + o]]), BASALT, 2.6, 1.2);
  crack([X - 11, 25 + o], [X - 7, 27 + o], [X - 4.6, 26 + o]); crack([X + 11, 25 + o], [X + 7, 27.6 + o], [X + 4.6, 26.4 + o]); crack([X - 5, 33.4 + o * 0.5], [X - 2, 31 + o]);
  p.flat(ell(X, 27.4 + o, hot ? 5 : 4.4, hot ? 4.8 : 4.2), C.orange, true).flat(ell(X, 27.4 + o, hot ? 3.6 : 3, hot ? 3.4 : 2.8), C.yellow).flat(ell(X, 27.4 + o, 1.6, 1.5), C.white);
  // Głowa wciśnięta w barki: gniewne oczy i żarząca się paszcza.
  p.cel(blob([[X - 7.6, 10 + o], [X, 8.6 + o], [X + 7.6, 10 + o], [X + 8.8, 15 + o], [X + 6, 21 + o], [X, 22.6 + o], [X - 6, 21 + o], [X - 8.8, 15 + o]]), BASALT, 1.8, 1);
  for (const s of [-1, 1]) glowEye(p, X + s * 3.8, 14 + o, s, C.orange, C.yellow, 1.7);
  p.flat(blob([[X - 5, 17.6 + o], [X, 17 + o], [X + 5, 17.6 + o], [X + 3.6, 20.6 + o], [X, 21.4 + o], [X - 3.6, 20.6 + o]]), glow, true);
  for (const x of [-2.8, 0, 2.8]) p.flat(poly([[X + x - 1, 17.2 + o], [X + x + 1, 17.2 + o], [X + x, 19.4 + o]]), C.ddbrown);
  // Ramiona i pięści.
  for (const s of [-1, 1]) {
    const y = 32 + o * s * 1.1;
    p.cel(cap(X + s * 14, 20 + o, X + s * 18, 27, 3.4, 3), BASALT, 1.2, 0.9);
    p.cel(blob([[X + s * 11, 14 + o], [X + s * 17, 13 + o], [X + s * 20, 18 + o], [X + s * 17, 23 + o], [X + s * 11, 21.4 + o]]), BASALT, 1.4, 1);
    crack([X + s * 14, 15.6 + o], [X + s * 16, 18 + o], [X + s * 15, 20.6 + o]);
    p.cel(ell(X + s * 18.4, y, 5, 5), FIRE, 1.5, 1);
    for (const [a, b, c] of [[-2.4, -2.6, 2.2], [2, -1, 2], [-0.6, 2.4, 2.1]]) p.cel(clip(ell(X + s * 18.4 + a, y + b, c, c * 0.9), ell(X + s * 18.4, y, 5, 5)), BASALT, 0.5, 0.5);
  }
  return p.inkEdge();
}

/** Oko Pustki: jedno gigantyczne oko w kolczastej skorupie z mackami, źrenica-szczelina, gniewna powieka. */
function voidEye(f: number): Painter {
  const p = model(46, 45, BOSS), X = 23, Y = 18, o = [0, 0.7, 1.2, 0.7][f], y0 = Y + o;
  for (const [i, x] of [-12, -7.4, -2.6, 2.6, 7.4, 12].entries()) {
    const a = Math.sin(f * (Math.PI / 2) + i * 1.3) * 2, b = Math.sin(f * (Math.PI / 2) + i * 1.3 + 1.2) * 2.4, L = i === 0 || i === 5 ? 36 : 40;
    p.cel(cap(X + x, 29 + o, X + x * 1.15 + a, 35, 2.4, 1.9), VOID, 0.8, 0.5).cel(cap(X + x * 1.15 + a, 35, X + x * 1.25 + b, L + 2, 1.9, 0.9), VOID, 0.7, 0.5);
    p.flat(ell(X + x * 1.15 + a, 35, 0.7, 0.7), C.salmon);
  }
  for (let i = 0; i < 9; i++) { const a = Math.PI * (1.02 + i * 0.12), c = Math.cos(a), n = Math.sin(a); p.cel(poly([[X + c * 14 - n * 2.2, y0 + n * 12.6 + c * 2.2], [X + c * 14 + n * 2.2, y0 + n * 12.6 - c * 2.2], [X + c * 20.4, y0 + n * 17.4]]), BONE, 0.7, 0); }
  p.cel(ell(X, y0, 16.6, 14.6), VOID, 3, 1.4);
  const ball = ell(X, y0 + 0.8, 12.4, 10.8);
  p.cel(ball, [C.lavender, C.white, C.white], 2.2, 0);
  for (const [a, b, c, d] of [[-11, -2, -7.4, -1], [-10.6, 4.6, -7, 3.4], [11, -1, 7.8, -0.4], [10, 5.4, 6.8, 4], [-5, 9.6, -4, 7]]) p.stroke(X + a, y0 + b, X + c, y0 + d, C.salmon);
  p.cel(ell(X + 0.6, y0 + 1, 7.4, 7.6), CARMINE, 0, 0).cel(ell(X + 0.6, y0 + 1, 6.4, 6.6), BLUE, 1.6, 1.3);
  p.flat(ell(X + 0.8, y0 + 1, f === 2 ? 1.4 : 2.1, 5.6), C.black).flat(ell(X - 2, y0 - 2.2, 1.7, 1.8), C.white).flat(ell(X + 4, y0 + 4, 0.8, 0.8), C.white);
  p.cel(clip(ell(X, y0 + 0.8, 12.7, 11.1), poly([[X - 14, y0 - 14], [X + 14, y0 - 14], [X + 14, y0 - 7.6], [X + 0.8, y0 - 3.4], [X - 14, y0 - 7.6]])), VOID, 1.1, 0.9);
  for (const s of [-1, 1]) { const y = 25 + Math.sin(f * (Math.PI / 2) + s) * 2; p.cel(poly([[X + s * 20.4, y - 2.8], [X + s * 20.4 + 1.6, y], [X + s * 20.4, y + 2.8], [X + s * 20.4 - 1.6, y]]), ICE, 0.6, 0.5); }
  return p.inkEdge();
}

/** Serce Pustki: bijące serce z wściekłą twarzą, tętnice jak kominy, wbite kryształy i macki cienia (f=1: skurcz, rozbłysk). */
function voidHeart(f: number): Painter {
  const p = model(46, 46, BOSS), X = 23, beat = [0, 1, 0.4, 0.2][f], k = 1 + beat * 0.05, Y = 22;
  const H = (x: number) => X + x * k, V = (y: number) => Y + y * k;
  for (const [i, x] of [-9, -4, 1, 6, 10].entries()) {
    const a = Math.sin(f * (Math.PI / 2) + i * 1.4) * 1.8, s = Math.sign(x);
    p.cel(cap(X + x * 0.7, 30, X + x + s * 2 + a, 38, 2.6, 1.8), NIGHT, 0.8, 0.5).cel(cap(X + x + s * 2 + a, 38, X + x * 1.3 + s * 3 - a, 43.6 - Math.abs(x) * 0.2, 1.8, 0.8), NIGHT, 0.6, 0.4);
  }
  for (const [x0, y0, x1, y1, r] of [[-6, -10, -9, -18, 2.6], [7, -10, 10.4, -16.6, 2.4], [1, -9, 1, -19, 3]]) { p.cel(cap(H(x0), V(y0), H(x1), V(y1), r + 0.3, r), CARMINE, 1, 0.8); p.cel(ell(H(x1), V(y1) - 1, r + 0.5, r * 0.55), CARMINE, 0.3, 0.4).flat(ell(H(x1), V(y1) - 1, r - 0.7, r * 0.26), C.black); }
  const ox = 19.6;
  for (const s of [-1, 1]) { const y = 18 + Math.sin(f * (Math.PI / 2) + s) * 2.4; p.cel(poly([[X + s * ox, y - 3.6], [X + s * ox + 2, y], [X + s * ox, y + 3.6], [X + s * ox - 2, y]]), ICE, 0.8, 0.6); }
  // Serce.
  p.cel(blob([[H(0), V(-8)], [H(5), V(-12.6)], [H(12), V(-11)], [H(15), V(-4)], [H(12), V(4)], [H(6), V(11)], [H(0), V(16)], [H(-6), V(11)], [H(-12), V(4)], [H(-15), V(-4)], [H(-12), V(-11)], [H(-5), V(-12.6)]]), VOID, 3, 1.5);
  p.flat(ell(H(-9), V(-7.4), 2.4, 1.3, -0.7), C.white);
  for (const q of [[[-13, 1], [-9, 3], [-8, 7]], [[13, 0], [9.6, 3], [9, 6]], [[3, -10], [1, -7], [2, -5]]] as P2[][]) for (let i = 1; i < q.length; i++) p.stroke(H(q[i - 1][0]), V(q[i - 1][1]), H(q[i][0]), V(q[i][1]), C.hotpink);
  // Twarz: skośne oczy i paszcza z rdzeniem w środku.
  for (const s of [-1, 1]) { p.flat(poly([[H(s * 2), V(-1)], [H(s * 9), V(-5.4)], [H(s * 9.6), V(0)], [H(s * 5), V(2.4)]]), C.black, true); glowEye(p, H(s * 6), V(-1), s, C.hotpink, C.white, 1.5); }
  const m = blob([[H(-6.4), V(4.4)], [H(0), V(3.4)], [H(6.4), V(4.4)], [H(3.4), V(9.6)], [H(0), V(11)], [H(-3.4), V(9.6)]]);
  p.flat(m, C.black, true).flat(clip(ell(H(0), V(7.4), 3.2 + beat, 2.8 + beat * 0.6), m), f === 1 ? C.white : C.hotpink).flat(clip(ell(H(0), V(7.4), 1.8, 1.5), m), f === 1 ? C.cyan : C.salmon);
  for (const x of [-4, -1.4, 1.4, 4]) p.flat(poly([[H(x - 1.2), V(3.9)], [H(x + 1.2), V(3.9)], [H(x), V(6.4)]]), C.white);
  // Wbite kryształy.
  for (const [x, y, h, l] of [[-12, -8, 6, -2.4], [12.4, -7, 6.4, 2.4], [-10.4, 5, 4.4, -3], [10.6, 5.6, 4.4, 3]]) p.cel(poly([[H(x) - 1.7, V(y) + 1.4], [H(x + l), V(y) - h], [H(x) + 1.7, V(y) + 1.4]]), ICE, 0.6, 0.6);
  return p.inkEdge();
}

/** Boss biomu `i` = BOSSES[i]. */
export const BOSSES: ((f: number) => Painter)[] = [lich, swampQueen, magmaLord, voidEye, voidHeart];
