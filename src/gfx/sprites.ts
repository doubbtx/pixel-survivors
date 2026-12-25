import { C, RAMP, type Ramp } from '../core/palette';
import { Rng } from '../core/rng';
import { BIOMES, type Biome } from '../data/levels';
import { BADGE_BY_ID } from '../data/pacts';
import { Painter, canvasRes, HI } from './painter';
import { ICON_FNS, crescent, die } from './icons';
import { ACTORS, boss } from './actors';
import { shrine, swordStone, portal, taskStone, totem, cover, barrel, spikes, fountain, rune, mural, mushroom, stairs, barrow, grove, banner, traitMark, buffMark, tellMark } from './objects';
import { spark, poof, boom, arrowSprite, prop, uiSkull, ARROW_DIRS } from './world';
import { landmark } from './landmarks';

/**
 * Rejestr sprite'ów 16-bit. Logika gry odwołuje się wyłącznie do NAZW sprite'ów,
 * więc podmiana na sprite sheet = podmiana tego modułu (wycinanie klatek z PNG
 * do tych samych nazw), bez zmian w systemach gry.
 *
 * Grafika powstaje proceduralnie (gfx/painter.ts): kształty cieniowane rampami palety
 * ze światłem z lewej-góry i ciemnym obrysem — spójny wygląd bez ręcznego rysowania każdego piksela.
 * Każdy sprite ma też wersję "flash" (biała sylwetka: kolekcja, kowadło, beczka) i budowaną leniwie "hit" (rozjaśnione
 * wnętrze z zachowanym obrysem) do błysku trafienia postaci w świecie.
 */
export interface Sprite {
  img: HTMLCanvasElement;
  flash: HTMLCanvasElement;
  flip?: HTMLCanvasElement;
  /** Odbita w poziomie biała sylwetka (błysk postaci zwróconej w lewo), budowana leniwie. */
  flashFlip?: HTMLCanvasElement;
  /** Błysk trafienia (hitImage) i jego odbicie, budowane przy pierwszym użyciu. */
  hit?: HTMLCanvasElement;
  hitFlip?: HTMLCanvasElement;
  w: number;
  h: number;
}


/** Gwiazda: `n` ramion, promienie zewnętrzny/wewnętrzny. */
function starPts(cx: number, cy: number, n: number, ro: number, ri: number, rot = -Math.PI / 2): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? ri : ro, a = rot + (i * Math.PI) / n;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

function rotPts(pts: [number, number][], cx: number, cy: number, a: number): [number, number][] {
  const c = Math.cos(a), s = Math.sin(a);
  return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]);
}

// ========================= pociski i znajdźki =========================

/**
 * Wrogi pocisk jako świecąca energia (nie lśniąca kulka): ciemna krawędź ostrzegawcza, nasycony kolor, jaśniejące
 * pierścienie do białego rdzenia; przejścia ditherowane. `spikes` = korona kolców (pociski bossów, inna sylwetka).
 */
function orb(size: number, ramp: Ramp, ring: number, spikes = 0): Painter {
  const p = new Painter(size, size, HI);
  const c = size / 2, r = size / 2 - 1 - (spikes ? 1.2 : 0);
  if (spikes) {
    for (let k = 0; k < spikes; k++) {
      const a = (k / spikes) * Math.PI * 2 + 0.3, s2 = 0.42;
      p.poly([[c + Math.cos(a - s2) * r * 0.9, c + Math.sin(a - s2) * r * 0.9], [c + Math.cos(a) * (r + 1.9), c + Math.sin(a) * (r + 1.9)], [c + Math.cos(a + s2) * r * 0.9, c + Math.sin(a + s2) * r * 0.9]], ramp[1]);
    }
  }
  p.disc(c, c, r, ramp[0]);
  p.soft((x, y) => Math.hypot(x - c, y - c) / (r - 0.35), ramp[1], 0.25);
  p.soft((x, y) => Math.hypot(x - c, y - c) / (r * 0.72), ramp[2], 0.35);
  p.soft((x, y) => Math.hypot(x - c, y - c) / (r * 0.46), ramp[3], 0.4);
  p.soft((x, y) => Math.hypot(x - c, y - c) / Math.max(0.6, r * 0.24), C.white, 0.3);
  return p.outline(ring);
}

/**
 * Pocisk gracza (0.44.1): wydłużone wrzeciono wzdłuż lotu z jasnym grotem i blednącym ogonem, w `ARROW_DIRS` kierunkach
 * (`pb_<nazwa>@<kierunek>`). Zasada czytelności: okrągłe = wróg (`orb`), wydłużone = gracz.
 */
export const STREAKS: Record<string, { len: number; w: number; ramp: Ramp; ring: number }> = {
  bolt: { len: 6.5, w: 2.4, ramp: RAMP.blue, ring: C.dblue },
  soul: { len: 5.5, w: 2, ramp: [C.plum, C.pink, C.salmon, C.white], ring: C.lime },
  ember: { len: 5.5, w: 2, ramp: RAMP.fire, ring: C.gold },
  sun: { len: 8, w: 3.2, ramp: [C.orange, C.gold, C.yellow, C.white], ring: C.rust },
};

function streak(name: string, k: number): Painter {
  const { len, w, ramp, ring } = STREAKS[name];
  const size = Math.ceil(len * 2 + 3), p = new Painter(size, size, HI), c = size / 2;
  const a = (k * Math.PI * 2) / ARROW_DIRS, ux = Math.cos(a), uy = Math.sin(a);
  const at = (d: number, side = 0): [number, number] => [c + ux * d - uy * side, c + uy * d + ux * side];
  // Ogon (dwa stopnie, cieńszy z tyłu), korpus-romb, jasny grot i biały punkt z przodu.
  p.poly([at(-len, 0), at(-len * 0.3, w * 0.45), at(0, 0), at(-len * 0.3, -w * 0.45)], ramp[0]);
  p.poly([at(-len * 0.55, 0), at(0, w * 0.75), at(len * 0.75, 0), at(0, -w * 0.75)], ramp[1]);
  p.poly([at(-len * 0.1, 0), at(len * 0.25, w * 0.55), at(len * 0.85, 0), at(len * 0.25, -w * 0.55)], ramp[2]);
  p.disc(...at(len * 0.4), w * 0.42, ramp[3]).dot(...at(len * 0.6), C.white);
  return p.outline(ring);
}

function star(): Painter {
  const p = new Painter(11, 11, HI);
  p.polyShade(starPts(5.5, 5.5, 5, 5, 2.2), [C.orange, C.gold, C.gold, C.yellow]).poly(starPts(5.5, 5.5, 5, 3, 1.3), C.yellow).disc(5.5, 5.5, 0.8, C.white);
  return p.outline(C.orange);
}

/** Ostrze krążące wokół bohatera: czteroramienna stal ze szlifem i klejnotem jak na ikonie broni. */
function blade(): Painter {
  const p = new Painter(11, 11, HI);
  p.poly(starPts(5.5, 5.5, 4, 5, 3), C.lavender);
  for (const [x, y] of [[0, -5], [-5, 0]]) p.poly([[5.5 + x, 5.5 + y], [5.5 - (y ? 2.1 : 0), 5.5 - (x ? 2.1 : 0)], [5.5, 5.5]], C.white).poly([[5.5 + x, 5.5 + y], [5.5 + (y ? 2.1 : 0), 5.5 + (x ? 2.1 : 0)], [5.5, 5.5]], C.lgray);
  for (const [x, y] of [[0, 5], [5, 0]]) p.poly([[5.5 + x, 5.5 + y], [5.5 - (y ? 2.1 : 0), 5.5 - (x ? 2.1 : 0)], [5.5, 5.5]], C.lgray).poly([[5.5 + x, 5.5 + y], [5.5 + (y ? 2.1 : 0), 5.5 + (x ? 2.1 : 0)], [5.5, 5.5]], C.dgray);
  p.disc(5.5, 5.5, 1.5, C.dblue).disc(5.5, 5.5, 1.1, C.blue).dot(5, 5, C.white).dot(5.4, 5, C.cyan);
  return p.outline(C.slate);
}

/** Nóż do rzucania (Vesper): czteroramienna gwiazdka ostrzy. */
function knife(): Painter {
  const p = new Painter(9, 9, HI);
  p.poly(starPts(4.5, 4.5, 4, 4.4, 1.4, 0.4), C.lgray).poly(starPts(4.5, 4.5, 4, 2.6, 1, 0.4), C.white).disc(4.5, 4.5, 0.8, C.hotpink).dot(4.2, 4.2, C.white);
  return p.outline(C.slate);
}

function boomerang(frame: number): Painter {
  const p = new Painter(13, 13, HI);
  const shape: [number, number][] = [[1.5, 4], [6.5, 1.5], [11.5, 4], [10.5, 6], [6.5, 4], [2.5, 6.5]];
  p.poly(rotPts(shape, 6.5, 6.5, (frame * Math.PI) / 2), C.clay);
  p.poly(rotPts([[2.5, 4], [6.5, 2.5], [6.5, 3.5]], 6.5, 6.5, (frame * Math.PI) / 2), C.gold);
  const [[ax, ay], [bx, by]] = rotPts([[4, 4.6], [9, 4.6]], 6.5, 6.5, (frame * Math.PI) / 2);
  p.thin(ax, ay, bx, by, C.rust); // słoje drewna
  return p.outline(C.dbrown);
}

/** Sierp krwi w locie: obracający się półksiężyc (4 klatki). */
function sickle(frame: number): Painter {
  const p = new Painter(11, 11, HI), a = (frame * Math.PI) / 2;
  crescent(p, 5.5, 5.5, 4.6, 2.4, a, [C.dred, C.red, C.salmon, C.white]);
  return p.outline(C.ddbrown);
}

/** Kostka w locie: ścianki zmieniają się z klatkami (wygląda jak toczenie). */
function dieSprite(frame: number, gold: boolean): Painter {
  const p = new Painter(9, 9, HI);
  die(p, 1, 1, 7, [2, 5, 3, 6][frame], gold ? [C.dbrown, C.orange, C.gold, C.yellow] : [C.slate, C.lgray, C.white, C.white], gold ? C.ddbrown : C.red);
  return p.outline(gold ? C.dbrown : C.slate);
}

function mine(lit: boolean): Painter {
  const p = new Painter(13, 13, HI);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; p.thin(6.5 + Math.cos(a) * 3.5, 6.5 + Math.sin(a) * 3.5, 6.5 + Math.cos(a) * 5.6, 6.5 + Math.sin(a) * 5.6, k % 2 ? C.dgray : C.lavender); }
  p.sphere(6.5, 6.5, 4, 4, RAMP.night).ring(6.5, 6.5, 2.6, 0.5, C.slate);
  p.disc(6.5, 6.5, 1.5, lit ? C.yellow : C.red).dot(6, 6, lit ? C.white : C.salmon).dot(4.5, 4.4, C.lavender);
  return p.outline();
}

function gem(ramp: Ramp): Painter {
  const p = new Painter(9, 11, HI);
  p.poly([[4.5, 0.5], [8.5, 4.5], [4.5, 10.5], [0.5, 4.5]], ramp[1]);
  p.poly([[4.5, 0.5], [4.5, 10.5], [0.5, 4.5]], ramp[2]);
  p.poly([[4.5, 0.5], [6.5, 3], [4.5, 4.5], [2.5, 3]], ramp[3]);
  p.thin(0.8, 4.5, 4.5, 4.5, ramp[3]).thin(4.5, 4.5, 4.5, 10, ramp[0]).thin(4.5, 0.8, 1, 4.4, C.white).dot(3, 2.5, C.white).dot(3.5, 2, C.white);
  return p.outline(ramp[0]);
}

/** Skrzynia z łupem: wypukłe wieko, złote okucia z nitami, zamek i poświata złota w szparze. */
function chest(): Painter {
  const p = new Painter(19, 16, HI);
  p.block(1.5, 8, 16, 7, RAMP.wood).thin(2, 11.4, 17, 11.4, C.ddbrown);
  p.polyShade([[1, 7.6], [1, 4.4], [3, 1.8], [16, 1.8], [18, 4.4], [18, 7.6]], [C.ddbrown, C.dbrown, C.brown, C.clay]);
  p.thin(3, 2.2, 16, 2.2, C.tan).thin(1.6, 4.8, 17.4, 4.8, C.dbrown);
  p.rect(1.5, 7.4, 16, 0.7, C.gold).thin(4, 7.4, 15, 7.4, C.yellow);
  const gold = [C.rust, C.orange, C.gold, C.yellow];
  for (const x of [3, 13.6]) p.polyShade([[x, 7.6], [x, 2.6], [x + 0.6, 1.8], [x + 2.4, 1.8], [x + 2.4, 7.6]], gold).block(x, 8.2, 2.4, 6.8, gold).spot(x + 0.9, 3.4, C.white).spot(x + 0.9, 13, C.white);
  p.block(7.4, 5.8, 4.2, 5, gold).disc(9.5, 8, 0.9, C.ddbrown).rect(9.2, 8, 0.7, 1.7, C.ddbrown).dot(7.7, 6.2, C.white);
  return p.outline();
}

/** Mięso (leczenie): pieczeń na kości z połyskiem i przypieczonym spodem. */
function meat(): Painter {
  const p = new Painter(15, 13, HI);
  p.line(2, 9.6, 6, 7, C.cream).thin(2.4, 9.6, 6, 7.2, C.white).sphere(1.9, 11, 1.5, 1.4, RAMP.bone).sphere(1.4, 9.3, 1.3, 1.3, RAMP.bone);
  p.sphere(9, 5.6, 5.2, 4.7, [C.ddbrown, C.dred, C.rust, C.clay]);
  p.sphere(8.4, 5, 3.4, 2.8, [C.rust, C.rust, C.clay, C.tan]).stroke(6.4, 3.4, 8, 2.6, C.peach);
  p.thin(10.6, 8.8, 13, 6.4, C.ddbrown).thin(9, 9.6, 10, 9.2, C.ddbrown);
  return p.outline();
}

/** Magnes: podkowa z zaokrąglonym łukiem, cieniowana, ze stalowymi końcami i iskrami przyciągania. */
function magnet(): Painter {
  const p = new Painter(14, 14, HI);
  const arc = (r: number): [number, number][] => Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI; return [7 + Math.cos(a) * r, 7.6 + Math.sin(a) * r]; });
  const shape = (o: number, i: number): [number, number][] => [[7 + o, 4], ...arc(o), [7 - o, 4], [7 - i, 4], ...arc(i).reverse(), [7 + i, 4]];
  p.poly(shape(5.4, 2), C.red);
  p.poly([[1.6, 4], [1.6, 7.6], ...arc(5.4).slice(4).reverse(), ...arc(4.4).slice(4), [2.6, 4]], C.salmon);
  p.poly([...arc(5.4).slice(0, 6), ...arc(4.2).slice(0, 6).reverse(), [11.2, 4], [12.4, 4]], C.dred);
  for (const x of [1.6, 9]) p.block(x, 1.4, 3.4, 2.8, RAMP.stone).thin(x + 0.4, 1.8, x + 0.4, 3.8, C.white);
  p.spot(6.7, 1.2, C.cyan).spot(5.8, 3, C.white).spot(7.6, 3.4, C.cyan);
  return p.outline();
}

/** Moneta: bity krążek z rantem i czterolistnym znakiem. */
function coin(): Painter {
  const p = new Painter(9, 9, HI);
  p.disc(4.5, 4.5, 3.5, C.orange).disc(4.3, 4.3, 3.2, C.yellow).disc(4.5, 4.5, 2.7, C.gold);
  p.poly([[4.5, 2.4], [6.4, 4.5], [4.5, 6.6], [2.6, 4.5]], C.orange).poly([[4.3, 2.9], [5.6, 4.4], [4.3, 5.9], [3, 4.4]], C.yellow);
  p.dot(2.6, 2.6, C.white).dot(3, 2.2, C.white);
  return p.outline(C.dbrown);
}

/** Wieżyczka: opancerzona kopuła na trójnogu, lufa z wylotem, świecący wizjer. */
function turret(): Painter {
  const p = new Painter(15, 16, HI);
  for (const [x0, x1] of [[4.4, 2], [9.6, 12]] as const) p.line(x0, 10.4, x1, 13.8, C.dgray).thin(x0, 10.4, x1, 13.8, C.lavender).rect(x1 - 0.8, 14, 2.6, 0.9, C.slate);
  p.rect(6.4, 11, 1.4, 3.4, C.slate);
  p.block(8.6, 4.2, 5, 2.6, RAMP.stone).rect(12.8, 3.8, 1.4, 3.4, C.slate).thin(12.8, 3.8, 12.8, 7, C.lavender).rect(13.6, 5, 0.6, 1, C.black);
  p.sphere(6.6, 6, 4.8, 4.4, RAMP.stone);
  p.polyShade([[1.8, 7.6], [11.4, 7.6], [10.4, 11], [2.8, 11]], [C.navy, C.slate, C.dgray, C.lavender]).thin(2.2, 7.8, 11, 7.8, C.lgray);
  p.rect(5.2, 4.6, 3.4, 1.6, C.navy).rect(5.8, 4.9, 2.2, 1, C.cyan).dot(5.8, 4.9, C.white);
  for (const x of [3.6, 6.6, 9.4]) p.dot(x, 9.4, C.lgray);
  return p.outline();
}

/**
 * Kafelek podłoża 32×32 biomu (obraz 64×64): ditherowane plamy ciemniejszego odcienia, drobny szum dwóch odcieni,
 * kępki źdźbeł z cienkich linii, kamyki z cieniem i kwiatki w kolorze akcentu.
 */
function groundTile(b: Biome, v: number): Painter {
  const p = new Painter(32, 32, HI);
  const r = new Rng(v * 7919 + 13);
  const [dark, base, light] = b.ground;
  p.rect(0, 0, 32, 32, base);
  // Plamy: ciemniejsze miękkie elipsy z ditherowanym brzegiem (drobne piksele, bez szachownicy).
  for (let i = 0; i < 3; i++) {
    const cx = r.int(4, 27), cy = r.int(4, 27), rx = r.int(2, 6), ry = r.int(1, 3);
    p.soft((x, y) => Math.min(...[-32, 0, 32].flatMap((ox) => [-32, 0, 32].map((oy) => ((x - cx - ox) / rx) ** 2 + ((y - cy - oy) / ry) ** 2))), dark, 1);
  }
  // Drobny szum.
  for (let i = 0; i < 70; i++) p.dot(r.int(0, 63) / 2, r.int(0, 63) / 2, r.chance(0.6) ? dark : light);
  // Kępki trawy (cienkie źdźbła w dwóch odcieniach).
  const tufts = v % 2 === 0 ? 4 : 2;
  for (let k = 0; k < tufts; k++) {
    const x = r.int(3, 28), y = r.int(5, 29);
    p.thin(x, y, x - 1, y - 2.5, b.tuft[0]).thin(x + 0.5, y, x + 0.5, y - 3.5, b.tuft[1]).thin(x + 1, y, x + 2, y - 2, b.tuft[0]).thin(x + 1.5, y, x + 2.5, y - 1, b.tuft[1]);
    p.dot(x + 0.5, y - 3.5, light);
  }
  if (v % 5 === 1) {
    const x = r.int(5, 25), y = r.int(5, 25);
    p.sphere(x + 0.5, y + 2.3, 2.6, 0.8, [dark, dark, dark, dark]);
    p.sphere(x + 0.5, y + 0.5, 2.5, 1.8, b.stone).dot(x - 0.5, y - 0.3, C.white);
  }
  if (v % 7 === 2 || v % 7 === 5) {
    const x = r.int(4, 27), y = r.int(4, 27);
    for (const [dx, dy] of [[-0.5, 0], [0.5, 0], [0, -0.5], [0, 0.5]] as const) p.dot(x + dx, y + dy, b.accent);
    p.dot(x, y, C.white).thin(x, y + 0.5, x, y + 2, b.tuft[0]);
  }
  return p;
}

const BUILDERS: Record<string, () => Painter> = {
  ui_skull: uiSkull,
  bolt: () => orb(9, RAMP.blue, C.dblue),
  soul: () => orb(7, [C.plum, C.pink, C.salmon, C.white], C.lime), // zielony obrys: odróżnia od różowych pocisków wrogów
  ember: () => orb(7, RAMP.fire, C.gold), // złoty obrys: odróżnia od pomarańczowych pocisków wrogów
  sun: () => orb(11, [C.orange, C.gold, C.yellow, C.white], C.rust),
  star, blade, knife,
  boom0: () => boomerang(0), boom1: () => boomerang(1), boom2: () => boomerang(2), boom3: () => boomerang(3),
  mine0: () => mine(false), mine1: () => mine(true),
  sickle0: () => sickle(0), sickle1: () => sickle(1), sickle2: () => sickle(2), sickle3: () => sickle(3),
  dice0: () => dieSprite(0, false), dice1: () => dieSprite(1, false), dice2: () => dieSprite(2, false), dice3: () => dieSprite(3, false),
  gdice0: () => dieSprite(0, true), gdice1: () => dieSprite(1, true), gdice2: () => dieSprite(2, true), gdice3: () => dieSprite(3, true),
  eb_red: () => orb(9, RAMP.red, C.dred),
  // Różowe i niebieskie jaśniejsze i tej samej wielkości co reszta: mniejszy, ciemny niebieski był najszybszy i najsłabiej widoczny.
  eb_pink: () => orb(9, [C.plum, C.pink, C.pink, C.salmon], C.plum),
  eb_orange: () => orb(9, RAMP.fire, C.dred),
  eb_big: () => orb(13, RAMP.red, C.hotpink, 8),
  eb_blue: () => orb(9, [C.dblue, C.blue, C.blue, C.cyan], C.navy),
  eb_cyan: () => orb(9, [C.dblue, C.blue, C.cyan, C.white], C.dblue),
  gem0: () => gem(RAMP.blue), gem1: () => gem(RAMP.green), gem2: () => gem(RAMP.red), gem3: () => gem(RAMP.purple),
  chest, meat, magnet, coin, turret,
};

const sprites = new Map<string, Sprite>();

function silhouette(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const g = c.getContext('2d')!;
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

/** Udział bieli we wnętrzu błysku trafienia (reszta: własne kolory i cieniowanie sprite'a). */
const HIT_WHITE = 0.6;

/**
 * Błysk trafienia: wnętrze sprite'a rozjaśnione bielą o HIT_WHITE, brzeg (pas ok. 2/3 piksela logicznego) zostaje w kolorach
 * sprite'a z ciemnym obrysem. Biała sylwetka okrągłego wroga (Oko, szlam) wyglądała w tłumie jak duża wroga kula (playtest
 * 0.62: „białe kule”); rozjaśniona postać z obrysem dalej czyta się jako ten sam wróg. Same operacje kompozycji (bez
 * getImageData: odczyt z karty graficznej przy pierwszym trafieniu bossa trwał do 100 ms).
 */
function hitImage(src: HTMLCanvasElement): HTMLCanvasElement {
  const w = src.width, h = src.height, d = Math.max(1, Math.round(canvasRes(src) * 0.67));
  // Wnętrze = część wspólna sprite'a przesuniętego o d w czterech kierunkach (erozja brzegu), potem rozjaśnione.
  const inner = document.createElement('canvas');
  inner.width = w;
  inner.height = h;
  const ig = inner.getContext('2d')!;
  ig.drawImage(src, 0, 0);
  ig.globalCompositeOperation = 'destination-in';
  for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) ig.drawImage(src, dx, dy);
  ig.globalCompositeOperation = 'source-atop';
  ig.globalAlpha = HIT_WHITE;
  ig.fillStyle = '#ffffff';
  ig.fillRect(0, 0, w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.drawImage(src, 0, 0);
  g.drawImage(inner, 0, 0);
  return c;
}

/** Rozmiar logiczny sprite'a = obraz / res (postacie 32-bit mają obraz 2× większy, ten sam rozmiar w grze). */
function register(name: string, img: HTMLCanvasElement): Sprite {
  const res = canvasRes(img);
  const s: Sprite = { img, flash: silhouette(img), w: img.width / res, h: img.height / res };
  sprites.set(name, s);
  return s;
}

function build(name: string): HTMLCanvasElement {
  if (name.startsWith('tile')) {
    const [b, v] = name.slice(4).split('_').map(Number);
    return groundTile(BIOMES[b], v).canvas();
  }
  // Klatki animacji: '<nazwa>@<klatka>' (postacie, efekty, strzały, dekoracje).
  const [base, fs] = name.split('@');
  const f = Number(fs ?? 0);
  if (base.startsWith('boss')) return boss(BIOMES[Number(base.slice(4))], f, Number(base.slice(4))).canvas();
  if (ACTORS[base]) return ACTORS[base](f).canvas();
  // Skórka bohatera: '<bohater>~<odznaka>@<klatka>' (data/pacts.ts PACT_BADGES).
  if (base.includes('~')) {
    const [actor, skin] = base.split('~');
    return ACTORS[actor](f).recolor(BADGE_BY_ID[skin].skin).canvas();
  }
  if (base === 'spark') return spark(f).canvas();
  if (base === 'poof') return poof(f).canvas();
  if (base === 'boom') return boom(f).canvas();
  if (base === 'arrow' || base === 'arrowc') return arrowSprite(f, base === 'arrowc').canvas();
  if (base.startsWith('pb_')) return streak(base.slice(3), f).canvas();
  if (base.startsWith('prop')) return prop(Number(base.slice(4)), f).canvas();
  if (base.startsWith('lm')) return landmark(BIOMES[Number(base.slice(2))], Number(base.slice(2)), f).canvas();
  if (base.startsWith('shrine')) return shrine(Number(base.slice(6))).canvas();
  if (base === 'portal' || base === 'exitportal') return portal(f, base === 'exitportal').canvas();
  if (base === 'swordstone') return swordStone().canvas();
  if (base === 'taskstone') return taskStone().canvas();
  // Teren: 'tcover@<wariant>' (wariant + 3 = pęknięta), 'tbarrel', 'tspikes@<0|1>'.
  if (base === 'tcover') return cover(f % 3, f >= 3).canvas();
  if (base === 'tbarrel') return barrel().canvas();
  // Sekrety map: 'fountain@<klatka>', 'rune<i>@<0|1>', 'mural:<kolejność>', 'mushroom', 'stairs', 'barrow@<0|1>', 'grove'.
  if (base === 'fountain') return fountain(f).canvas();
  if (base.startsWith('rune')) return rune(Number(base.slice(4)), f === 1).canvas();
  if (base.startsWith('mural:')) return mural(base.slice(6).split('').map(Number)).canvas();
  if (base === 'mushroom') return mushroom().canvas();
  if (base === 'stairs') return stairs().canvas();
  if (base === 'barrow') return barrow(f === 1).canvas();
  if (base === 'grove') return grove().canvas();
  if (base === 'tspikes') return spikes(f === 1).canvas();
  if (base === 'totem') return totem().canvas();
  // Cechy elit: 'banner@<0-2>', 'trait_<cecha>', 'buffmark'; 'tellmark' = wykrzyknik przed atakiem.
  if (base === 'banner') return banner(f).canvas();
  if (base.startsWith('trait_')) return traitMark(base.slice(6)).canvas();
  if (base === 'buffmark') return buffMark().canvas();
  if (base === 'tellmark') return tellMark().canvas();
  if (ICON_FNS[name]) {
    const p = new Painter(16, 16, HI);
    ICON_FNS[name](p);
    return p.centerMirror().outline().canvas();
  }
  const b = BUILDERS[name];
  if (!b) throw new Error(`Brak sprite'a: ${name}`);
  return b().canvas();
}

export const TILE = 32;
export const TILE_VARIANTS = 10;

/**
 * Zwraca sprite po nazwie (budowany przy pierwszym użyciu). Nazwy specjalne:
 *  ic_/pi_/ab_/tag:      ikony 16×16 (gfx/icons.ts),
 *  'tile<biom>_<wariant>'  kafelek podłoża biomu,
 *  'boss<biom>'            boss w kolorach biomu,
 *  '<nazwa>@<klatka>'      klatka animacji (postacie, efekty, strzały, dekoracje 'prop<biom>@<rodzaj>').
 */
export function getSprite(name: string): Sprite {
  return sprites.get(name) ?? register(name, build(name));
}

/** Kolejka sprite'ów do zbudowania z wyprzedzeniem (po trochu w każdej klatce), żeby pierwsze pojawienie się nie przycinało gry. */
const warmQueue: string[] = [];

export function queueWarm(names: string[]): void {
  for (const n of names) if (!sprites.has(n) && !warmQueue.includes(n)) warmQueue.push(n);
}

/** Buduje sprite'y z kolejki, dopóki nie minie `budgetMs`. */
export function warmStep(budgetMs: number): void {
  const end = performance.now() + budgetMs;
  while (warmQueue.length && performance.now() < end) getSprite(warmQueue.shift()!);
}

export interface DrawOpts {
  flash?: boolean;
  /** Błysk trafienia (rozjaśnienie z obrysem, hitImage) zamiast białej sylwetki; ma pierwszeństwo przed `flash`. */
  hit?: boolean;
  scale?: number;
  flipX?: boolean;
  /** Ściśnięcie / rozciągnięcie [szerokość, wysokość] względem stóp (dół sprite'a stoi w miejscu): animacje postaci. */
  squash?: readonly [number, number];
}

/** Rysuje sprite lewym górnym rogiem w (x, y), w rozmiarze logicznym (kafelki podłoża, plamy). */
export function blit(g: CanvasRenderingContext2D, name: string, x: number, y: number): void {
  const s = getSprite(name);
  g.drawImage(s.img, x, y, s.w, s.h);
}

/** Rysuje sprite wyśrodkowany w (x, y) (piksele ekranu). Skala całkowita, żeby zachować ostre piksele. */
export function drawSprite(g: CanvasRenderingContext2D, name: string, x: number, y: number, o: DrawOpts = {}): void {
  const s = getSprite(name);
  const sc = o.scale ?? 1;
  if (o.hit && !s.hit) s.hit = hitImage(s.img);
  const base = o.hit ? s.hit! : o.flash ? s.flash : s.img;
  let img = base;
  if (o.flipX) {
    // Odbicie z osobną pamięcią dla obrazu i każdego błysku — błysk nie może odwracać postaci
    const key = o.hit ? 'hitFlip' : o.flash ? 'flashFlip' : 'flip';
    let c = s[key];
    if (!c) {
      c = document.createElement('canvas');
      c.width = base.width;
      c.height = base.height;
      const cg = c.getContext('2d')!;
      cg.translate(base.width, 0);
      cg.scale(-1, 1);
      cg.drawImage(base, 0, 0);
      s[key] = c;
    }
    img = c;
  }
  if (o.squash) {
    const [kx, ky] = o.squash, w = s.w * sc * kx, h = s.h * sc * ky;
    g.drawImage(img, Math.round(x - w / 2), Math.round(y + (s.h * sc) / 2 - h), w, h);
    return;
  }
  g.drawImage(img, Math.round(x - (s.w * sc) / 2), Math.round(y - (s.h * sc) / 2), s.w * sc, s.h * sc);
}

const shadows = new Map<number, HTMLCanvasElement>();

/** Miękki cień pod postacią (płaska elipsa rysowana z przezroczystością). */
export function drawShadow(g: CanvasRenderingContext2D, x: number, y: number, w: number): void {
  w = Math.max(4, Math.round(w));
  let c = shadows.get(w);
  if (!c) {
    // Miękki cień: radialny gradient w spłaszczonej elipsie (obraz 4×, rysowany w rozmiarze logicznym).
    const h = Math.max(2, Math.round(w * 0.35));
    c = document.createElement('canvas');
    c.width = w * 4; c.height = h * 4;
    const cg = c.getContext('2d')!;
    cg.scale(1, h / w);
    const grad = cg.createRadialGradient(w * 2, w * 2, 0, w * 2, w * 2, w * 2);
    grad.addColorStop(0, 'rgba(10,8,20,0.75)');
    grad.addColorStop(0.6, 'rgba(10,8,20,0.45)');
    grad.addColorStop(1, 'rgba(10,8,20,0)');
    cg.fillStyle = grad;
    cg.fillRect(0, 0, w * 4, w * 4);
    shadows.set(w, c);
  }
  const sw = c.width / 4, sh = c.height / 4;
  g.drawImage(c, x - sw / 2, y - sh / 2, sw, sh);
}
