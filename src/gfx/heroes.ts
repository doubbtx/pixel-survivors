import type { Painter } from './painter';
import { C } from '../core/palette';
import { blob, cap, clip, cut, ell, join, poly, type P2, type Shape } from './shapes';
import { BONE, crown, DARK, eye2, FIRE, GINGER, GOLD, GREEN, HAIR, hoop, IRON, LEATHER, legs, model, MOSS, NIGHT, RED, ROCK, SKIN, STEEL, bob, sway, WHITE, WOOD } from './toon';

/** Bohaterowie i ich słudzy (4 klatki chodu albo unoszenia). Zasady modelu: toon.ts. */

/** Kestra: łuczniczka w wielkim zielonym kapturze z opadającym szpicem, ruda grzywka, ogromny łuk, kołczan i peleryna na plecach. */
function kestra(f: number): Painter {
  const p = model(27, 25), o = bob(f), w = sway(f, 0.6);
  // Kołczan i łopocząca peleryna.
  for (const [x, c] of [[4.2, C.red], [5.9, C.white], [7.6, C.red]] as const) { p.stroke(x, 9 + o, x + 0.4, 13 + o, C.brown); p.flat(ell(x, 8.6 + o, 0.9, 1.5, -0.2), c); }
  p.cel(cap(5.6, 13 + o, 7.2, 19 + o, 2.3, 1.9), WOOD);
  p.cel(blob([[8, 14 + o], [15, 14 + o], [16.5, 19], [15, 21.6], [10, 21], [5 - w, 22], [4.6 - w, 19]]), MOSS);
  legs(p, f, 10.6, 14.4, 20, LEATHER, 1.4, 1.6);
  p.cel(blob([[9.4, 15 + o], [15.8, 15 + o], [16.8, 20.6 + o * 0.5], [12.6, 21.4 + o * 0.5], [8.4, 20.6 + o * 0.5]]), GREEN);
  p.flat(poly([[8.7, 18.2 + o], [16.5, 18.2 + o], [16.7, 19.5 + o], [8.5, 19.5 + o]]), C.dbrown); p.cel(ell(13, 18.9 + o, 1.2, 1), GOLD, 0.5, 0.4);
  // Kaptur z opadającym szpicem.
  p.cel(blob([[12.4, 2 + o], [17.6, 3.4 + o], [19.8, 8.6 + o], [18.2, 13.6 + o], [12.8, 15.4 + o], [7.2, 13.6 + o], [5.2, 9 + o], [1.6 + w, 7 + o], [4.6, 4.6 + o], [8, 2.6 + o]]), GREEN, 1.9, 1);
  p.flat(ell(14, 10.2 + o, 5, 4.3), C.teal, true);
  p.cel(ell(14.4, 10.7 + o, 4.4, 3.7), SKIN, 0.8, 0);
  p.cel(clip(blob([[8.8, 9.6 + o], [10, 6.2 + o], [14.4, 5.4 + o], [18.6, 7 + o], [19, 9.8 + o], [16.6, 8.2 + o], [15.2, 9.2 + o], [13.2, 8 + o], [11, 10.6 + o]]), ell(14, 10.2 + o, 5, 4.3)), GINGER, 0.7, 0.5, false);
  eye2(p, 13, 11 + o, C.green); eye2(p, 17, 11 + o, C.green);
  p.spot(11.2, 12.8 + o, C.salmon).spot(18, 12.8 + o, C.salmon).thin(14.4, 13.4 + o, 15.6, 13.4 + o, C.rust);
  // Wielki łuk i dłoń.
  const bow = (r: number): Shape => ({ in: (x, y) => { const d = Math.hypot((x - 17.4) * 1.25, y - 13.6 - o); return d <= r && x > 19.4; }, box: [17, 3, 27, 24] });
  p.stroke(20, 5.8 + o, 20, 21.2 + o, C.white);
  p.cel(cut(bow(9), bow(7.1)), [C.rust, C.clay, C.gold], 0.7, 0.6);
  p.flat(ell(20.2, 5.4 + o, 1, 1), C.gold, true); p.flat(ell(20.2, 21.6 + o, 1, 1), C.gold, true);
  p.cel(ell(22.6, 14 + o, 1.7, 1.6), LEATHER, 0.6, 0.5);
  return p.inkEdge();
}

/** Borgun: krępy wojownik w rogatym hełmie-garnku, oczy żarzące się w szczelinie, ruda broda, topór większy od głowy. */
function borgun(f: number): Painter {
  const p = model(31, 27), o = bob(f), w = sway(f, 0.8);
  p.cel(blob([[7, 13 + o], [18, 13 + o], [19, 23], [13, 24], [5 - w, 24.4], [3.4 - w, 21]]), RED, 1.4);
  legs(p, f, 10.6, 16.4, 21.4, IRON, 2, 1.8);
  // Tułów-beczka i broda.
  p.cel(blob([[7.6, 14 + o], [19, 14 + o], [20, 19 + o], [17.4, 23 + o * 0.5], [9.4, 23 + o * 0.5], [6.8, 19 + o]]), STEEL, 1.7);
  p.flat(poly([[7.4, 20 + o], [19.6, 20 + o], [18.8, 21.8 + o], [8.2, 21.8 + o]]), C.dbrown, true); p.cel(ell(13.6, 20.9 + o, 1.5, 1.3), GOLD, 0.5, 0.4);
  // Rogi i hełm-garnek.
  for (const s of [-1, 1]) p.cel(blob([[13.4 + s * 5, 7 + o], [13.4 + s * 9, 6.6 + o], [13.4 + s * 11.4, 3.4 + o], [13.4 + s * 10.8, 0.9 + o], [13.4 + s * 8.8, 3 + o], [13.4 + s * 5.4, 3.6 + o]]), BONE, 0.9);
  p.cel(blob([[13.4, 1 + o], [18.4, 2.6 + o], [20.4, 7.6 + o], [19.8, 12.4 + o], [13.4, 14 + o], [7, 12.4 + o], [6.4, 7.6 + o], [8.4, 2.6 + o]]), STEEL, 2, 1);
  p.flat(blob([[7.8, 7.4 + o], [13.6, 6.6 + o], [19.6, 7.4 + o], [19, 11 + o], [13.6, 11.6 + o], [8.4, 11 + o]]), C.black);
  for (const x of [10.8, 16.4]) { p.flat(ell(x, 9 + o, 1.4, 1.2), C.orange); p.flat(ell(x, 8.8 + o, 0.8, 0.7), C.yellow); }
  p.cel(poly([[12.6, 2 + o], [14.6, 2 + o], [15, 11 + o], [13.6, 12.6 + o], [12.2, 11 + o]]), GOLD, 0.6, 0.4);
  p.cel(blob([[8, 11.4 + o], [11, 12 + o], [13.6, 11.6 + o], [16.4, 12 + o], [19.4, 11.4 + o], [18.4, 16 + o], [15.6, 17 + o], [13.6, 19.8 + o], [11.6, 17 + o], [8.8, 16 + o]]), HAIR, 1.1, 0.8);
  p.thin(11.6, 13.4 + o, 12, 16.4 + o, C.rust).thin(15.6, 13.4 + o, 15.2, 16.4 + o, C.rust);
  // Naramienniki.
  for (const [x, y] of [[6, 15.4], [20.8, 15.4]]) { p.cel(ell(x, y + o, 3, 2.7), IRON, 1); p.flat(ell(x - 0.4, y - 0.4 + o, 0.7, 0.7), C.gold, true); }
  // Topór większy od głowy.
  p.cel(cap(25.2, 5 + o, 24.4, 25 + o, 0.9), WOOD, 0.6, 0.4);
  p.cel(blob([[24.6, 4.2 + o], [27, 3.4 + o], [29.4, 0.9 + o], [30.2, 6.6 + o], [29.4, 12.4 + o], [27, 9.8 + o], [24.6, 9 + o]]), STEEL, 1.3, 0.9);
  p.cel(blob([[25.6, 4.6 + o], [23.4, 4.4 + o], [21, 5.6 + o], [23.4, 8.2 + o], [25.4, 8.6 + o]]), IRON, 0.7, 0.5);
  p.cel(ell(24.4, 17 + o, 2.2, 2), LEATHER, 0.7, 0.6);
  return p.inkEdge();
}

/** Ignara: czarodziejka w ogromnym kapeluszu z załamanym czubkiem, długie rude włosy, kostur z wielkim płomieniem. */
function ignara(f: number): Painter {
  const p = model(27, 28), o = bob(f, 0.7), w = sway(f), fl = [0, 1, 0.3, -0.8][f];
  // Długie włosy za plecami, szata-dzwon.
  p.cel(blob([[6, 13 + o], [17, 12 + o], [18, 18 + o], [12, 20 + o], [6 - w, 22 + o], [3.6 - w, 19 + o]]), GINGER, 1.2);
  legs(p, f, 10.2, 14, 23, LEATHER, 1.3, 1.6);
  p.cel(blob([[9.6, 16 + o], [15.4, 16 + o], [18.2, 22.6], [18.4 + w * 0.5, 25], [12.4, 25.8], [6.4 + w * 0.5, 25], [6.8, 22.6]]), RED, 1.5);
  p.flat(clip(blob([[5, 23.4], [12.4, 24.4], [19.6, 23.4], [19.6, 24.6], [12.4, 25.6], [5, 24.6]]), blob([[9.6, 16 + o], [15.4, 16 + o], [18.2, 22.6], [18.4 + w * 0.5, 25], [12.4, 25.8], [6.4 + w * 0.5, 25], [6.8, 22.6]])), C.gold);
  p.flat(poly([[8.4, 19 + o], [16.4, 19 + o], [17, 20.4 + o], [7.8, 20.4 + o]]), C.ddbrown); p.cel(ell(12.8, 19.7 + o, 1.2, 1.1), GOLD, 0.4, 0.4);
  // Twarz i grzywka.
  p.cel(ell(12.8, 12.4 + o, 5.2, 4.5), SKIN, 0.9, 0);
  p.cel(blob([[6.8, 9 + o], [12, 7.4 + o], [18.6, 9 + o], [18.6, 12 + o], [16.2, 10 + o], [14, 11.2 + o], [11.4, 9.8 + o], [9.6, 12.4 + o], [8.6, 17 + o], [6.6, 14.6 + o]]), GINGER, 0.8, 0.6);
  eye2(p, 12, 13 + o, C.red); eye2(p, 16, 13 + o, C.red);
  p.spot(10.2, 14.8 + o, C.salmon).spot(17, 14.8 + o, C.salmon).thin(13.4, 15.2 + o, 15, 15.2 + o, C.dred).dot(15.2, 14.8 + o, C.dred);
  // Ogromny kapelusz z załamanym czubkiem.
  p.cel(ell(12.6, 9 + o, 9.4, 2.7, 0.08), RED, 1.1, 0.7);
  p.cel(blob([[7.4, 8.8 + o], [8.6, 4.6 + o], [6.4, 2.4 + o], [3 - w, 3.4 + o], [5.4, 0.9 + o], [10.4, 0.9 + o], [14.6, 4 + o], [17.6, 8.8 + o], [12.6, 10 + o]]), RED, 1.5, 0.9);
  p.flat(clip(blob([[6.8, 7 + o], [12.6, 8.2 + o], [18, 7 + o], [18.4, 9 + o], [12.6, 10.2 + o], [6.4, 9 + o]]), blob([[7.4, 8.8 + o], [8.6, 4.6 + o], [14.6, 4 + o], [17.6, 8.8 + o], [12.6, 10 + o]])), C.gold);
  // Kostur z wielkim płomieniem.
  p.cel(cap(22.4, 11 + o, 21.6, 26 + o, 0.85), WOOD, 0.6, 0.4);
  p.cel(blob([[22.4, 0.9 + o + Math.abs(fl) * 0.5], [24.4 + fl * 0.4, 4 + o], [26, 7.4 + o], [24.4, 10.8 + o], [22.4, 11.6 + o], [20, 10.6 + o], [18.8, 7.4 + o], [20.4, 5.6 + o], [21.4 - fl * 0.4, 3.4 + o]]), FIRE, 1, 0);
  p.flat(blob([[22.6, 5 + o - fl * 0.4], [24, 8 + o], [22.6, 10.4 + o], [20.8, 8.4 + o]]), C.yellow); p.flat(ell(22.4, 9 + o, 0.8, 1), C.white);
  p.cel(cap(17, 18 + o, 21, 18.4 + o, 1.7, 1.4), RED, 0.7, 0.5); p.cel(ell(21.8, 18.4 + o, 1.6, 1.5), SKIN, 0.5, 0);
  return p.inkEdge();
}

/** Morwen: przywoływaczka w wielkim fioletowym kapturze, blada twarz z zielonymi oczami, kostur z płonącą czaszką. */
function morwen(f: number): Painter {
  const p = model(28, 28), o = bob(f), w = sway(f);
  legs(p, f, 10.4, 14.2, 23, DARK, 1.3, 1.6);
  // Postrzępiona szata.
  p.cel(blob([[9.4, 16 + o], [15.6, 16 + o], [18.6, 22], [19.4 + w, 26], [16.4 + w * 0.6, 24.6], [14 + w, 26.6], [11.4 + w * 0.6, 24.8], [8.6 + w, 26.6], [5.4 + w, 25.4], [6.6, 21]]), NIGHT, 1.7, 0.9);
  p.flat(poly([[8.4, 19.4 + o], [16.6, 19.4 + o], [17, 20.8 + o], [8, 20.8 + o]]), C.navy).cel(ell(12.6, 20.1 + o, 1.2, 1.1), [C.dgreen, C.lime, C.white], 0.4, 0.4);
  // Kaptur ze zwiniętym czubkiem.
  p.cel(blob([[12, 2.4 + o], [17.6, 3.8 + o], [20, 9 + o], [18.6, 14.4 + o], [12.8, 16.2 + o], [7, 14.4 + o], [4.8, 9.6 + o], [5.6, 6 + o], [2.6 - w, 5.4 + o], [1.8 - w, 2.8 + o], [4.4 - w * 0.6, 1.4 + o], [8, 1.8 + o]]), NIGHT, 2, 1.1);
  p.flat(ell(14, 10.4 + o, 5.1, 4.6), C.navy, true);
  p.cel(ell(14.4, 10.9 + o, 4.4, 3.9), [C.lavender, C.lgray, C.white], 0.9, 0);
  // Jasne włosy: grzywka na bok i pasmo wzdłuż policzka.
  p.cel(clip(blob([[8.8, 10 + o], [10, 6.4 + o], [14.4, 5.4 + o], [19.2, 7.6 + o], [18, 9 + o], [13.6, 8.2 + o], [11.4, 10.4 + o], [10.8, 14.6 + o], [9, 13.6 + o]]), ell(14, 10.4 + o, 5.1, 4.6)), [C.plum, C.pink, C.salmon], 0.6, 0.5);
  eye2(p, 13.2, 11.2 + o, C.lime, 1.05);
  eye2(p, 17, 11.2 + o, C.lime, 1.05);
  p.thin(14.2, 13.6 + o, 15.8, 13.6 + o, C.plum);
  // Kostur z czaszką w zielonym ogniu.
  p.cel(cap(23, 11 + o, 22.2, 26.4 + o, 0.85), LEATHER, 0.6, 0.4);
  const fl = [0, 0.8, 0.2, -0.8][f];
  p.cel(blob([[22.8, 0.9 + o + Math.abs(fl) * 0.5], [25 + fl * 0.4, 4.2 + o], [27, 8 + o], [25.4, 11 + o], [20.2, 11 + o], [18.6, 8 + o], [20.6 - fl * 0.4, 4.6 + o]]), [C.dgreen, C.green, C.lime], 0.9, 0.6);
  p.cel(join(ell(22.9, 8 + o, 3.1, 2.8), poly([[21.2, 9.6 + o], [24.6, 9.6 + o], [24.3, 12 + o], [21.5, 12 + o]])), BONE, 0.7, 0.5);
  p.flat(ell(21.8, 8.2 + o, 0.8, 0.95), C.black).flat(ell(24.2, 8.2 + o, 0.8, 0.95), C.black).thin(22.9, 10.6 + o, 22.9, 11.6 + o, C.black);
  p.cel(cap(17, 18.6 + o, 21, 18.8 + o, 1.8, 1.4), NIGHT, 0.7, 0.5).cel(ell(22.2, 18.8 + o, 1.5, 1.4), [C.lavender, C.lgray, C.white], 0.5, 0);
  return p.inkEdge();
}

/** Vesper: skrytobójczyni w granatowym kapturze, wielkie oczy nad czerwoną maską, długi szal na wietrze, sztylet w każdej dłoni. */
function vesper(f: number): Painter {
  const p = model(29, 25), o = bob(f), w = [0, 1.2, 0.2, -1][f];
  // Szal powiewający za plecami.
  p.cel(blob([[11, 14 + o], [7, 13.4 + o], [3.6, 11.4 + o + w], [0.9, 12.6 + o + w], [3, 14.6 + o + w * 0.6], [1.6, 17.4 + o - w * 0.5], [5, 17 + o], [10, 17 + o]]), RED, 1, 0.7);
  // Sztylet w tylnej dłoni, ostrzem w dół i do tyłu.
  p.cel(poly([[8, 18 + o], [6, 16.8 + o], [2, 22.4 + o], [1.6, 24 + o], [3.4, 23.4 + o]]), STEEL, 0.7, 0.5).cel(cap(6, 16 + o, 8.4, 18.4 + o, 0.7), GOLD, 0.4, 0.3);
  legs(p, f, 11.4, 15.4, 20, DARK, 1.4, 1.8);
  p.cel(blob([[10.6, 15 + o], [16.6, 15 + o], [17.6, 20.4 + o * 0.5], [13.6, 21.6 + o * 0.5], [9.6, 20.4 + o * 0.5]]), DARK, 1.4, 0.7);
  p.flat(poly([[9.8, 18.4 + o], [17.4, 18.4 + o], [17.5, 19.7 + o], [9.6, 19.7 + o]]), C.dred);
  for (const x of [11, 13.4, 15.8]) p.stroke(x, 17.6 + o, x, 19.8 + o, C.lgray);
  // Kaptur z krótkim szpicem.
  p.cel(blob([[13, 1.6 + o], [18.8, 3 + o], [21, 8.4 + o], [19.6, 13.4 + o], [14, 15.4 + o], [8.2, 13.6 + o], [6.4, 9 + o], [4, 6.4 + o], [6.4, 4.8 + o], [9, 2.6 + o]]), DARK, 1.9, 1);
  p.flat(ell(15.2, 9.6 + o, 5, 4.2), C.black, true);
  p.cel(ell(15.6, 9.6 + o, 4.4, 3.4), SKIN, 0, 0);
  // Czarna grzywka i czerwona maska na dole twarzy.
  p.flat(clip(blob([[10, 9 + o], [11.4, 5.4 + o], [17, 5 + o], [20.4, 8.4 + o], [18, 7.8 + o], [15.6, 8.6 + o], [13.6, 7.4 + o], [11.8, 9.6 + o]]), ell(15.2, 9.6 + o, 5, 4.2)), C.black);
  eye2(p, 14.2, 9.8 + o, C.hotpink, 1.05);
  eye2(p, 18, 9.8 + o, C.hotpink, 1.05);
  p.stroke(12.4, 7.9 + o, 14.8, 8.5 + o, C.black).stroke(19.2, 7.9 + o, 17.4, 8.5 + o, C.black);
  p.cel(blob([[8.6, 12.6 + o], [12, 11.6 + o], [16, 11.8 + o], [20.2, 11.2 + o], [19.8, 14.4 + o], [15, 16.4 + o], [9.6, 15.4 + o]]), RED, 0.9, 0.6);
  // Duży sztylet z przodu.
  p.cel(poly([[20.6, 16 + o], [22.6, 17.6 + o], [27.6, 11.4 + o], [28.2, 8.6 + o], [25.6, 9.6 + o]]), STEEL, 0.8, 0.6);
  p.cel(cap(19.8, 14.8 + o, 23.2, 18 + o, 0.8), GOLD, 0.4, 0.3).cel(cap(17.4, 17 + o, 20, 17.8 + o, 1.5, 1.3), DARK, 0.6, 0.4).cel(ell(20.6, 18 + o, 1.5, 1.4), SKIN, 0.5, 0);
  return p.inkEdge();
}

/** Aurel: kapłan ze śnieżną brodą i krzaczastymi brwiami, biała szata ze złotą stułą, aureola i kostur ze słońcem. */
function aurel(f: number): Painter {
  const p = model(28, 29), o = bob(f, 0.7), w = sway(f, 0.6);
  p.cel(hoop(12.4, 2.8 + o, 6.6, 2, 1.3), GOLD, 0.4, 0.4);
  legs(p, f, 10.4, 14.2, 24, WOOD, 1.3, 1.6);
  p.cel(blob([[9, 17 + o], [15.8, 17 + o], [18.6, 23], [18.8 + w, 26], [12.6 + w * 0.5, 26.8], [6.2 + w, 26], [6.6, 23]]), STEEL, 1.6, 0);
  for (const x of [10.2, 14.8]) p.cel(poly([[x - 1, 17 + o], [x + 1, 17 + o], [x + 1.4 + (x - 12.5) * 0.3, 26.2], [x - 1 + (x - 12.5) * 0.3, 26.2]]), GOLD, 0.5, 0.4);
  // Głowa, włosy po bokach, broda.
  p.cel(blob([[12.4, 5.4 + o], [17.4, 6.6 + o], [19.2, 11 + o], [17.8, 15.4 + o], [12.4, 17 + o], [7, 15.4 + o], [5.6, 11 + o], [7.4, 6.6 + o]]), STEEL, 1.3, 0);
  p.cel(ell(13.2, 11 + o, 5.2, 4.6), SKIN, 0.7, 0);
  p.cel(blob([[7.2, 11.4 + o], [9.4, 13.4 + o], [13.6, 12.8 + o], [17.8, 13.4 + o], [19, 11.8 + o], [18.6, 16 + o], [16, 19 + o], [13.6, 21 + o], [10.6, 19 + o], [7.6, 16 + o]]), STEEL, 1.1, 0);
  p.thin(11.4, 15.6 + o, 12, 18.4 + o, C.lavender).thin(15.4, 15.6 + o, 14.8, 18.4 + o, C.lavender);
  p.flat(ell(13.8, 14.6 + o, 1.2, 0.6), C.rust);
  eye2(p, 12, 11 + o, C.blue, 0.95);
  eye2(p, 16.2, 11 + o, C.blue, 0.95);
  for (const [x, s] of [[11.6, -1], [16.6, 1]] as const) p.cel(cap(x - 1.5, 8.7 + o - (s < 0 ? 0 : 0.5), x + 1.5, 8.7 + o - (s < 0 ? 0.5 : 0), 0.8), WHITE, 0.4, 0);
  // Kostur ze słońcem: promienie obracają się z klatką.
  p.cel(cap(23.2, 10 + o, 22.4, 27.4 + o, 0.85), GOLD, 0.6, 0.4);
  const rays: P2[] = [];
  for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8 + f * 0.2, r = i % 2 ? 3 : 5; rays.push([22.8 + Math.cos(a) * r, 6.2 + o + Math.sin(a) * r]); }
  p.cel(poly(rays), FIRE, 0.6, 0.5).cel(ell(22.8, 6.2 + o, 2.8, 2.8), [C.gold, C.yellow, C.white], 0.7, 0.7);
  p.cel(cap(17, 19.4 + o, 21, 19.6 + o, 1.8, 1.4), STEEL, 0.7, 0).cel(ell(22.4, 19.6 + o, 1.5, 1.4), SKIN, 0.5, 0);
  return p.inkEdge();
}

/** Takezo: ronin z rozwianym kucem i czerwoną opaską, szare kimono, granatowa hakama, długa katana w górze i krótka z tyłu. */
function takezo(f: number): Painter {
  const p = model(30, 27), o = bob(f), w = [0, 1, 0.2, -0.9][f];
  // Krótki miecz z tyłu, w dół.
  p.cel(poly([[7.6, 19.4 + o], [6, 18 + o], [1.8, 22.4 + o], [0.9, 24.4 + o], [3, 23.6 + o]]), STEEL, 0.6, 0.5).cel(cap(5.8, 17.4 + o, 8, 19.6 + o, 0.7), GOLD, 0.4, 0.3);
  // Kuc i końce opaski.
  p.cel(blob([[10, 6 + o], [6.8, 3.6 + o], [2.6, 3.2 + o + w], [3.4, 6 + o + w], [1.8, 8.2 + o + w], [5.6, 8.4 + o], [9, 9 + o]]), [C.black, C.navy, C.slate], 0.9, 0.7);
  p.cel(blob([[8.6, 9.4 + o], [5, 9.6 + o + w * 0.6], [2, 12.4 + o + w], [5, 12.6 + o + w * 0.6], [8.8, 11.6 + o]]), RED, 0.6, 0.5);
  legs(p, f, 11, 15.4, 22.4, LEATHER, 1.3, 1.6);
  // Hakama i kimono.
  p.cel(blob([[10, 18 + o], [16.8, 18 + o], [19, 23.4], [16.4, 24.4], [13.6, 22.6], [10.6, 24.4], [7.8, 23.4]]), [C.navy, C.dblue, C.blue], 1.2, 0.6);
  p.cel(blob([[9.8, 14.6 + o], [17, 14.6 + o], [17.8, 19 + o], [13.4, 20 + o], [9, 19 + o]]), ROCK, 1.1, 0.7);
  p.stroke(10.8, 14.8 + o, 13.6, 18.4 + o, C.white).stroke(16, 14.8 + o, 13.4, 18.4 + o, C.white);
  p.flat(poly([[9, 18 + o], [17.8, 18 + o], [17.9, 19.6 + o], [8.9, 19.6 + o]]), C.dbrown, true);
  // Głowa: skóra, włosy, opaska, surowe brwi.
  p.cel(ell(14.4, 9.6 + o, 6, 5.6), SKIN, 1, 0);
  p.cel(blob([[8, 10.6 + o], [8, 5.6 + o], [11, 2.2 + o], [16, 1.8 + o], [20.2, 4.6 + o], [20.8, 7.4 + o], [17.6, 6.4 + o], [15.4, 7.2 + o], [12.6, 6.4 + o], [10.4, 8.4 + o], [9.6, 12.6 + o]]), [C.black, C.navy, C.slate], 1, 0.8);
  p.cel(clip(blob([[7.4, 7.2 + o], [14.4, 6.2 + o], [21.4, 7 + o], [21.2, 9 + o], [14.4, 8.4 + o], [7.6, 9.6 + o]]), ell(14.4, 8.6 + o, 6.6, 6.6)), RED, 0.6, 0.5);
  eye2(p, 13.4, 11 + o, C.brown, 0.95);
  eye2(p, 17.8, 11 + o, C.brown, 0.95);
  p.stroke(11.8, 8.9 + o, 14.4, 9.7 + o, C.black).stroke(19.4, 8.9 + o, 17, 9.7 + o, C.black);
  p.thin(14.6, 13.7 + o, 16.8, 13.5 + o, C.dbrown).thin(10.6, 10.6 + o, 11.6, 12.8 + o, C.rust);
  // Katana uniesiona do góry.
  p.cel(blob([[22, 16.4 + o], [23.6, 17 + o], [27.6, 9 + o], [28.8, 2 + o], [28.2, 0.9 + o], [25.8, 8 + o]]), STEEL, 0.7, 0.6);
  p.cel(cap(20.8, 19.6 + o, 22.6, 16.8 + o, 0.9), [C.navy, C.dblue, C.blue], 0.4, 0.3).cel(ell(22.6, 16.8 + o, 1.8, 1, 0.5), GOLD, 0.4, 0.3);
  p.cel(cap(17.4, 16.6 + o, 20.4, 18 + o, 1.8, 1.5), ROCK, 0.7, 0.5).cel(ell(21.2, 18.4 + o, 1.5, 1.4), SKIN, 0.5, 0);
  return p.inkEdge();
}

/** Duch-sługa (mały) i wojownik Armii umarłych (duży, z koroną i mieczem): zjawa z wielką głową i postrzępionym ogonem. */
function wraithOf(f: number, big: boolean): Painter {
  const p = model(big ? 26 : 20, big ? 27 : 22), X = big ? 11.6 : 10, o = [0, -0.6, 0, 0.6][f], w = sway(f, 0.9), T = big ? 4 : 0, k = big ? 1.2 : 1;
  const Y = (y: number) => T + y * k + o, H = (x: number) => X + x * k;
  if (big) p.cel(poly([[20.6, 21 + o], [22.8, 21 + o], [23.2, 8 + o], [21.8, 5 + o], [20.4, 8 + o]]), STEEL, 0.7, 0.6).cel(cap(19.2, 21 + o, 24.4, 21 + o, 0.8), GOLD, 0.4, 0.3);
  p.cel(blob([[H(0), Y(1)], [H(6), Y(2.6)], [H(7.6), Y(8)], [H(7), Y(13)], [H(7.6) + w, Y(18)], [H(4.6) + w * 0.6, Y(15.6)], [H(2.4) + w, Y(18.6)], [H(-0.4) + w * 0.6, Y(16)], [H(-3) + w, Y(18.6)], [H(-4.8) + w * 0.6, Y(15.6)], [H(-7.6) + w, Y(17.6)], [H(-7), Y(12)], [H(-7.6), Y(8)], [H(-6), Y(2.6)]]), STEEL, 1.8, 0);
  for (const s of [-1, 1]) { p.flat(ell(H(s * 2.9 + 0.8), Y(7.4), 1.7 * k, 2.3 * k), C.black).flat(ell(H(s * 2.9 + 1), Y(7.8), 0.9 * k, 1.2 * k), C.lime); }
  p.flat(ell(H(0.8), Y(11.4), 1.3 * k, 1 * k), C.black);
  for (const s of [-1, 1]) p.cel(ell(H(s * 7.2), Y(11.6) + s * w * 0.5, 1.7 * k, 1.4 * k), STEEL, 0.5, 0);
  if (big) crown(p, H(0), Y(1.6), 9, C.cyan);
  return p.inkEdge();
}

/** Świetlisty strażnik (Aurel): cherubin ze skrzydłami i aureolą; duży = Anielski zastęp, z mieczem. */
function angelOf(f: number, big: boolean): Painter {
  const p = model(big ? 32 : 24, big ? 27 : 20), k = big ? 1.3 : 1, X = big ? 16 : 12, T = big ? 0.6 : 0, o = [0, -0.5, 0, 0.5][f], fl = [0, -1.6, 0, 1.4][f];
  const H = (x: number) => X + x * k, Y = (y: number) => T + y * k + o;
  for (const s of [-1, 1]) {
    p.cel(blob([[H(s * 2), Y(11)], [H(s * 6), Y(8 + fl * 0.4)], [H(s * 10.6), Y(5.4 + fl)], [H(s * 11), Y(9 + fl)], [H(s * 9.6), Y(12 + fl * 0.7)], [H(s * 7), Y(14 + fl * 0.4)], [H(s * 3), Y(15)]]), WHITE, 1.1 * k, 0);
    p.thin(H(s * 5), Y(12), H(s * 9.6), Y(8.6 + fl), C.lavender).thin(H(s * 4.6), Y(13.4), H(s * 8), Y(11.6 + fl * 0.6), C.lavender);
  }
  if (big) p.cel(poly([[26.4, 21 + o], [28.6, 21 + o], [29, 9 + o], [27.6, 6 + o], [26, 9 + o]]), STEEL, 0.7, 0.6).cel(cap(25, 21 + o, 30, 21 + o, 0.8), GOLD, 0.4, 0.3);
  p.cel(blob([[H(-2.6), Y(11)], [H(2.6), Y(11)], [H(4), Y(17)], [H(0), Y(18.6)], [H(-4), Y(17)]]), WHITE, 1 * k, 0).flat(poly([[H(-3), Y(14)], [H(3), Y(14)], [H(3.2), Y(15.2)], [H(-3.2), Y(15.2)]]), C.gold);
  p.cel(ell(H(0), Y(8), 4.6 * k, 4.2 * k), SKIN, 0.8, 0);
  p.cel(blob([[H(-4.8), Y(9)], [H(-4.4), Y(4.6)], [H(0), Y(2.8)], [H(4.4), Y(4.6)], [H(4.8), Y(8)], [H(2.8), Y(6.2)], [H(0), Y(6.8)], [H(-2.6), Y(6.2)]]), GOLD, 0.8, 0.6);
  eye2(p, H(-1.1), Y(8.9), C.blue, 0.9 * k);
  eye2(p, H(2.5), Y(8.9), C.blue, 0.9 * k);
  p.cel(hoop(H(0), Y(1.9), 4.2 * k, 1.3 * k, 1), GOLD, 0.3, 0.3);
  return p.inkEdge();
}

/** Bohaterowie i ich słudzy: sprite '<nazwa>@<klatka>'. */
export const HERO_MODELS: Record<string, (f: number) => Painter> = {
  kestra, borgun, ignara, morwen, vesper, aurel, takezo,
  wraith: (f) => wraithOf(f, false), wraithbig: (f) => wraithOf(f, true), angel: (f) => angelOf(f, false), angelbig: (f) => angelOf(f, true),
};
