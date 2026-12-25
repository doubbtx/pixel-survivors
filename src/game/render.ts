import { W, H, VW, VH, ZOOM, type Renderer } from '../core/renderer';
import { C, PAL } from '../core/palette';
import { drawLabel } from '../core/font';
import { rng } from '../core/rng';
import { drawSprite, drawShadow, getSprite, queueWarm, warmStep, STREAKS } from '../gfx/sprites';
import { ANIM, DEATH_STYLE, animFrame, biomeLook } from '../gfx/actors';
import { BIOME_MINIBOSS, ENEMIES, ELITE_MODS } from '../data/enemies';
import { BIOME_WAVES } from '../data/waves';
import { LANDMARK_KINDS } from '../gfx/landmarks';
import { CACHE_MAX, CHUNK, groundChunk, groundBase, groundFrame, groundReady } from '../gfx/ground';
import { drawScenery } from './scenery';
import { FX_FRAMES, ARROW_DIRS, PROP_KINDS } from '../gfx/world';
import { effectiveStats, orbitRadius, auraRadius } from '../systems/weapons';
import { itemColor } from '../data/items';
import { BAL } from '../data/balance';
import { BIOMES, VOID_BIOME } from '../data/levels';
import { actBiome, depthAt, isArena, isCombat, nextLanes } from '../data/expedition';
import type { Run } from './run';
import { powerOn } from '../systems/resource';
import type { Enemy } from '../entities/types';
import { taskTarget } from '../systems/tasks';
import { drawElemMark } from '../gfx/elemmark';
import { drawWeather } from '../gfx/weather';
import { situationRing, situationWarn } from '../systems/situations';

/** Pociski z 4 klatkami obrotu (sprite `${nazwa}0..3`): Sierp krwi, Kości. */
const SPIN = new Set(['sickle', 'dice', 'gdice']);
import { BOSS_TELL, BOSS_TELLS, bossStyle } from '../systems/enemies';

const MARGIN = 40;
/** Czas (ms) na budowanie podłoża w jednej klatce (gfx/ground.ts). */
const GROUND_BUDGET = 3;
/**
 * Czas (ms) na wstępne budowanie sprite'ów w jednej klatce i przy zmianie biomu (okno po akcie albo wejście, gdy na ekranie mapy
 * zabrakło czasu).
 */
const WARM_BUDGET = 2, WARM_ENTER = 250;
/** Czas (ms) na budowanie w jednej klatce między mapami, sprite'y i podłoże razem (pojedynczy sprite może go przekroczyć). */
const AHEAD_BUDGET = 6;
/** Przesunięcie areny lochu względem startu mapy (systems/events.ts enterDungeon). */
const ARENA_DX = 100000;
/** Przezroczystość bohatera w zgaszonej fazie migania nietykalności (wcześniej znikał całkiem). */
const HERO_BLINK_A = 0.55;
/** Ostatnio widziane życie gracza i czas ostatniego trafienia (pasek pod bohaterem). */
const hpSeen: { run: Run | null; hp: number; at: number } = { run: null, hp: 0, at: -99 };
/** Odległość pocisku (jednostki świata), od której pokazuje się rdzeń trafienia gracza. */
const CORE_SHOW = 45;
/** Tyle dużych wybuchów gracza rysowanych naraz. */
const BIG_BOOMS = 12;
/** Tyle płonących pól naraz: każde dostaje 2 języki ognia zamiast 5 (razem i tak płonie całe pole). */
const FIRE_MANY = 60;
const FIRE_COLS = [C.red, C.orange, C.gold, C.yellow, C.orange];
/** Przezroczystość stanów żywiołów na wrogach w pełnym tłumie (tryby 'auto' i 'dim'): płomienie i iskry mają kolory pocisków. */
const STATE_CROWD_A = 0.35;
/** Krąg uderzenia z ziemi: tyle sekund przed trafieniem mocnieje i miga (wcześniejsze kręgi są bledsze). */
const STRIKE_SOON = 0.35;
/** Szarża elity wręcz (systems/enemies.ts updateEliteCharge): cały `dashT` i jego część z ruchem (s). */
const ELITE_CHARGE = { total: 0.9, move: 0.4 };
/** Kolor poświaty pocisku wroga wg sprite'a (domyślnie czerwony). */
const BULLET_GLOW: Record<string, number> = { eb_orange: C.orange, eb_pink: C.pink, eb_blue: C.blue, eb_cyan: C.cyan };
/** Klatka kierunku lotu (0..ARROW_DIRS-1). */
const dirOf = (vx: number, vy: number) => (Math.round((Math.atan2(vy, vx) / (Math.PI * 2)) * ARROW_DIRS) + ARROW_DIRS) % ARROW_DIRS;
/** Kierunek klatki spadającego meteoru (lot z prawej góry, wektor (-45, 135) jak w rysowaniu strefy). */
const METEOR_DIR = dirOf(-45, 135);

let vignette: HTMLCanvasElement | null = null;

/** Miękkie poświaty (radialny gradient koloru palety do przezroczystości), z cache per kolor i promień. */
const glowCache = new Map<string, HTMLCanvasElement>();
function glowSprite(col: number, rad: number): HTMLCanvasElement {
  rad = Math.max(2, Math.round(rad));
  const key = `${col}|${rad}`;
  let c = glowCache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = rad * 2;
  const g = c.getContext('2d')!, hex = PAL[col];
  const grad = g.createRadialGradient(rad, rad, 0, rad, rad, rad);
  grad.addColorStop(0, hex);
  grad.addColorStop(0.35, `${hex}99`);
  grad.addColorStop(1, `${hex}00`);
  g.fillStyle = grad;
  g.fillRect(0, 0, rad * 2, rad * 2);
  glowCache.set(key, c);
  return c;
}

/**
 * Gotowe obrazki na siatce płótna świata (`res` pikseli na piksel logiczny), trzymane w pamięci: jedno rysowanie zamiast
 * kilku-kilkunastu prostokątów na pocisk i wroga (przy 1000 wrogów i 2000 pocisków było ich ponad 16 tys. na klatkę).
 * `px(x, y)`: kolor palety i alfa punktu względem środka (piksele logiczne) albo null; `after`: dorysowanie sprite'ów.
 */
type Px = readonly [col: number, a: number] | null;
const bakeCache = new Map<string, HTMLCanvasElement>();
const RGB = PAL.map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
function bake(key: string, hw: number, hh: number, res: number, px: ((x: number, y: number) => Px) | null, after?: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  key = `${key}|${res}`;
  let c = bakeCache.get(key);
  if (c) return c;
  const w = Math.ceil(hw * res) * 2, h = Math.ceil(hh * res) * 2;
  c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  if (px) {
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = px((x + 0.5 - w / 2) / res, (y + 0.5 - h / 2) / res);
      if (v) img.data.set([...RGB[v[0]], Math.round(255 * v[1])], (y * w + x) * 4);
    }
    g.putImageData(img, 0, 0);
  }
  if (after) {
    g.imageSmoothingEnabled = false;
    g.setTransform(res, 0, 0, res, w / 2, h / 2);
    after(g);
  }
  bakeCache.set(key, c);
  return c;
}

/** Rysuje gotowy obrazek ze środkiem w (x, y), równo z siatką płótna. */
function stamp(g: CanvasRenderingContext2D, c: HTMLCanvasElement, x: number, y: number, res: number): void {
  const w = c.width / res, h = c.height / res;
  g.drawImage(c, Math.round(x * res) / res - w / 2, Math.round(y * res) / res - h / 2, w, h);
}

const inBox = (x: number, y: number, bx: number, by: number, w: number, h: number) => x >= bx && x < bx + w && y >= by && y < by + h;

/**
 * Pocisk wroga w całości (0.62): jasny pierścień (alfa BAL.readability.ring), ciemna tarcza pod kulą (Ustawienia: Wyraźne
 * pociski), kula i biały rdzeń. `rad`: promień trafienia w pikselach logicznych.
 */
function bulletBody(sprite: string, rad: number, dark: boolean, res: number): HTMLCanvasElement {
  const R1 = rad + 1.5, R2 = rad + 2.5, ring = [C.cream, BAL.readability.ring] as const, disc = [C.black, 1] as const;
  return bake(`b|${sprite}|${rad}|${dark}`, R2 + 1, R2 + 1, res, (x, y) => {
    const d = Math.hypot(x, y);
    return dark && d <= R1 ? disc : Math.abs(d - R2) <= 0.5 ? ring : null;
  }, (g) => {
    const s = getSprite(sprite);
    g.drawImage(s.img, Math.round((-s.w / 2) * res) / res, Math.round((-s.h / 2) * res) / res, s.w, s.h);
    g.fillStyle = PAL[C.white];
    g.fillRect(-2 / res, -2 / res, 4 / res, 4 / res);
  });
}

/**
 * Ślad pocisku wroga w (x, y): dwa bledsze odbicia za kulą, w ARROW_DIRS kierunkach; `len` 1-3 = trzecie części pełnej
 * długości. Obrazek obejmuje same odbicia (środek w 3/4 śladu), bo puste piksele wokół kuli kosztowały więcej niż kule.
 */
const TRAIL_LEN = 8.1;
function drawTrail(g: CanvasRenderingContext2D, sprite: string, dir: number, len: number, x: number, y: number, res: number): void {
  const a = (dir / ARROW_DIRS) * Math.PI * 2, L = (TRAIL_LEN * len) / 3, dx = Math.cos(a) * L, dy = Math.sin(a) * L, s = getSprite(sprite);
  const c = bake(`t|${sprite}|${dir}|${len}`, s.w / 2 + Math.abs(dx) / 4 + 1, s.h / 2 + Math.abs(dy) / 4 + 1, res, null, (b) => {
    for (const [k, al] of [[-1, 0.18], [1, 0.38]]) {
      b.globalAlpha = al;
      b.drawImage(s.img, Math.round(((k * dx) / 4 - s.w / 2) * res) / res, Math.round(((k * dy) / 4 - s.h / 2) * res) / res, s.w, s.h);
    }
  });
  stamp(g, c, x - dx * 0.75, y - dy * 0.75, res);
}

/** Ogień na wrogu: trzy języki o zmiennej wysokości (12 faz); dół obrazka leży na czubku sprite'a (środek 3 px wyżej). */
function burnMark(ph: number, res: number): HTMLCanvasElement {
  return bake(`burn|${ph}`, 5, 3, res, (x, y) => {
    for (let k = 0; k < 3; k++) {
      const h = 2 + ((ph + k * 5) % 6) / 2, fx = -4 + k * 3;
      if (inBox(x, y - 3, fx + 0.5, -h - 1, 1, 1.5)) return [(ph + k) % 4 < 2 ? C.yellow : C.gold, 1];
      if (inBox(x, y - 3, fx, -h, 2, h)) return [C.orange, 1];
    }
    return null;
  });
}

/** Lód na wrogu: szronowy krąg i dwa odłamki przy podstawie; pełne wychłodzenie (`chill`) = szklista poświata. */
function frostMark(rad: number, chill: boolean, res: number): HTMLCanvasElement {
  return bake(`frost|${rad}|${chill}`, rad + 2, rad + 2, res, (x, y) => {
    const d = Math.hypot(x, y);
    return frostShards(rad, x, y) ?? (d > rad && d <= rad + 1 ? [C.cyan, 0.35] : chill && d <= rad ? [C.cyan, 0.18] : null);
  });
}
const frostShards = (rad: number, x: number, y: number): Px => (inBox(Math.abs(x), y, rad - 1, rad - 4, 1, 3) ? [y < rad - 3 ? C.white : C.cyan, 1] : null);
/** Lód w tłumie: same odłamki (środek obrazka 2.5 px nad podstawą); blade kręgi setek wrogów były niewidoczne, a drogie. */
const frostMini = (rad: number, res: number) => bake(`frostm|${rad}`, rad + 1, 2, res, (x, y) => frostShards(rad, x, y + rad - 2.5));

/** Porażenie: zygzak przy boku wroga. */
function shockMark(res: number): HTMLCanvasElement {
  return bake('shock', 2, 3, res, (x, y) => (inBox(x, y + 3, 0, 0, 2, 1) || inBox(x, y + 3, -1, 3, 3, 1) ? [C.white, 1]
    : inBox(x, y + 3, 1, 1, 1, 2) || inBox(x, y + 3, -1, 4, 1, 2) ? [C.yellow, 1] : null));
}

/** Ogłuszenie: trzy gwiazdki krążące nad głową (8 faz na trzecią część obrotu, bo gwiazdki są takie same). */
function stunMark(ph: number, res: number): HTMLCanvasElement {
  return bake(`stun|${ph}`, 7, 4, res, (x, y) => {
    for (let k = 0; k < 3; k++) {
      const a = ((ph / 8 + k) * Math.PI * 2) / 3;
      if (inBox(x, y, Math.cos(a) * 5 - 1, Math.sin(a) * 2 - 1, 2, 2)) return [C.yellow, 1];
    }
    return null;
  });
}

/** Trucizna: dwa bąbelki unoszące się i blednące (12 faz). */
function poisonMark(ph: number, res: number): HTMLCanvasElement {
  return bake(`poison|${ph}`, 5, 5, res, (x, y) => {
    for (const k of [1, 0]) {
      const t = ((ph + k * 6) % 12) / 12, bx = -3 + k * 5, by = 3 - t * 7;
      if (inBox(x, y, bx, by, 2, 2)) return [inBox(x, y, bx, by, 1, 1) ? C.lime : C.dgreen, 1 - t * 0.7];
    }
    return null;
  });
}

/** Poświaty z `fn`: miękkie plamy koloru. Zwykłe krycie, bo światło dodawane wybielałoby jasne tło; wielkie poświaty są pomijane. */
function lit(g: CanvasRenderingContext2D, fn: (glow: (x: number, y: number, rad: number, col: number, a: number) => void) => void): void {
  const prevA = g.globalAlpha;
  fn((x, y, rad, col, a) => { if (rad > 100) return; g.globalAlpha = prevA * a * 0.7; g.drawImage(glowSprite(col, rad), Math.round(x - rad), Math.round(y - rad)); });
  g.globalAlpha = prevA;
}

/** Winieta: delikatne przyciemnienie brzegów ekranu (rysowana raz, potem z cache). */
function getVignette(): HTMLCanvasElement {
  if (vignette) return vignette;
  vignette = document.createElement('canvas');
  vignette.width = W;
  vignette.height = H;
  const g = vignette.getContext('2d')!;
  const grad = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
  grad.addColorStop(0, 'rgba(29,18,56,0)');
  grad.addColorStop(1, 'rgba(29,18,56,0.12)');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  return vignette;
}

/**
 * Rysuje świat gry (bez HUD). Logika działa w jednostkach świata, a ekran pokazuje je
 * w powiększeniu ZOOM: sx = x·ZOOM − kamera. Kolejność warstw: podłoże → strefy → cienie →
 * znajdźki → wrogowie → ataki gracza → efekty → bohater → pogoda → liczby obrażeń → zapowiedzi ataków wrogów → pociski wrogów → znaczniki.
 */
/** Kolor kropli przy rozprysku (śmierć 'splat'). */
const SPLAT_COL: Record<string, number> = { goldslime: C.gold, lurker: C.cyan, toad: C.green, toadqueen: C.green, 'slime.1': C.clay, 'slime.2': C.lavender, 'slime.3': C.salmon, 'slime.4': C.lavender };

/** Buduje z góry klatki efektów wybuchów, żeby pierwszy wybuch w runie nie przycinał gry. */
export function warmFx(): void {
  for (const [kind, n] of Object.entries(FX_FRAMES)) for (let f = 0; f < n; f++) getSprite(`${kind}@${f}`);
}

/** Zlecone już zestawy grafik (biom i bohater; gotowe sprite'y zostają w pamięci) i ostatni biom, w którym toczyła się walka. */
const warmed = new Set<string>();
let enteredBiome = -1;

const groundSeed = (depth: number, biome: number) => depth * 7919 + biome * 101 + 17;

/**
 * Miejsca startu map, które gracz może teraz wybrać na mapie Ekspedycji: biom i x (loch zaczyna się w swojej arenie). Ziarno
 * podłoża zależy tylko od aktu, rzędu i biomu, więc zmiana wybranego węzła niczego nie unieważnia.
 */
function startsAhead(run: Run): { biome: number; x: number }[] {
  const ex = run.expedition!, out: { biome: number; x: number }[] = [];
  for (const lane of nextLanes(ex)) {
    const kind = ex.map[ex.path.length][lane]!.kind;
    if (!isCombat(kind)) continue;
    const biome = kind === 'secret' ? VOID_BIOME : actBiome(ex.act), x = isArena(kind) ? ARENA_DX * ZOOM : 0;
    if (!out.some((s) => s.biome === biome && s.x === x)) out.push({ biome, x });
  }
  return out;
}

/** Buduje (w budżecie klatki) podłoże wokół startu następnych map: najpierw widok, potem pierścień tuż za nim; najwyżej `max` kawałków. */
function groundAhead(run: Run, starts: { biome: number; x: number }[], res: number, max: number): void {
  const ex = run.expedition!, depth = depthAt(ex.act, ex.path.length), y0 = -Math.round(VH / 2);
  for (const ring of [0, 1]) for (const s of starts) {
    const x0 = s.x - Math.round(VW / 2), c0 = Math.floor(x0 / CHUNK), c1 = Math.floor((x0 + VW) / CHUNK), r0 = Math.floor(y0 / CHUNK), r1 = Math.floor((y0 + VH) / CHUNK);
    for (let cy = r0 - ring; cy <= r1 + ring; cy++) for (let cx = c0 - ring; cx <= c1 + ring; cx++) {
      if (ring && cy >= r0 && cy <= r1 && cx >= c0 && cx <= c1) continue;
      if (max-- <= 0) return;
      groundChunk(BIOMES[s.biome], groundSeed(depth, s.biome), cx, cy, res);
    }
  }
}

/** Zleca zbudowanie z wyprzedzeniem dekoracji i kompozycji biomu oraz wszystkich klatek wrogów, bossa i bohatera; false = już zlecone. */
function queueBiomeWarm(run: Run, biome: number): boolean {
  const key = `${biome}|${run.heroSprite}`;
  if (warmed.has(key)) return false;
  warmed.add(key);
  // Najpierw ciężkie (kompozycje i boss, do 60 ms na słabym telefonie): mieszczą się w klatce zmiany biomu, reszta idzie po trochu.
  const names: string[] = [];
  for (let k = 0; k < LANDMARK_KINDS; k++) names.push(`lm${biome}@${k}`);
  for (const f of ANIM.boss.seq) names.push(`boss${biome}@${f}`);
  for (let k = 0; k < PROP_KINDS; k++) names.push(`prop${biome}@${k}`);
  // Bez wrogów i minibossów innych biomów (gdy wyjątkowo się pojawią, powstaną przy pierwszym rysowaniu).
  const local = (b: number) => [BIOME_MINIBOSS[b], ...(BIOME_WAVES[b] ?? []).flatMap((w) => w.mix.map(([id]) => id))];
  const own = local(biome), foreign = new Set(BIOMES.flatMap((_, b) => local(b)).filter((id) => !own.includes(id)));
  for (const sprite of new Set([...Object.values(ENEMIES).filter((e) => e.sprite !== 'boss' && !foreign.has(e.id)).map((e) => e.sprite), run.heroSprite.split('~')[0]])) {
    for (const f of new Set(ANIM[sprite]?.seq ?? [0])) names.push(`${biomeLook(sprite, biome)}@${f}`);
  }
  queueWarm(names);
  return true;
}

/** live: symulacja biegnie (stan gry 'play'); pod oknami (awans, pauza, łup...) świat stoi bez trzęsienia. */
export function renderWorld(run: Run, r: Renderer, live = true): void {
  r.beginWorld();
  drawWorld(run, r, live);
  r.endWorld();
}

/** Świat w pikselach logicznych świata (VW × VH, renderer powiększa je o przybliżenie). */
function drawWorld(run: Run, r: Renderer, live: boolean): void {
  const g = r.g;
  // Trzęsienie tylko, gdy symulacja biegnie (wygasa w Run.update; pod oknem zamarłoby i drgało bez końca).
  const shake = live ? run.shake : 0;
  const shx = shake > 0 ? rng.range(-shake, shake) * ZOOM : 0;
  const shy = shake > 0 ? rng.range(-shake, shake) * ZOOM : 0;
  // Przesunięcie kamery zaokrąglone razem z pozycją bohatera: na szerokim ekranie połowa widoku nie jest całkowita
  // (VW = SW / VIEW_S) i osobne zaokrąglanie kamery i bohatera trzęsło postacią o piksel przy ruchu w poziomie (0.61).
  const hx = run.player.x * ZOOM, hy = run.player.y * ZOOM;
  const ox = Math.round(hx) - Math.round(hx - run.camX * ZOOM - shx), oy = Math.round(hy) - Math.round(hy - run.camY * ZOOM - shy);
  const X = (x: number) => Math.round(x * ZOOM) - ox;
  const Y = (y: number) => Math.round(y * ZOOM) - oy;
  // rad: zasięg obiektu w pikselach ekranu (duże obiekty na ziemi nie znikają, gdy tylko środek wyjdzie poza ekran).
  const vis = (x: number, y: number, rad = 0) => {
    const sx = X(x), sy = Y(y), m = MARGIN + rad;
    return sx > -m && sx < VW + m && sy > -m && sy < VH + m;
  };
  const p = run.player;
  const px = X(p.x), py = Y(p.y);

  // Podłoże: kompozycja trawy, ziemi, ścieżek i posadzek ruin (gfx/ground.ts) w kawałkach z pamięci podręcznej.
  const biome = run.levelInfo.biome, B = BIOMES[biome], seed = groundSeed(run.depth, biome);
  const res = r.worldDensity();
  const c0 = Math.floor(ox / CHUNK), c1 = Math.floor((ox + VW) / CHUNK), r0 = Math.floor(oy / CHUNK), r1 = Math.floor((oy + VH) / CHUNK);
  // Budżet budowania: kilka ms na klatkę; na starcie poziomu albo gdy na ekranie nie ma nic gotowego, od razu wszystko widoczne.
  let ready = false;
  for (let cy = r0; cy <= r1 && !ready; cy++) for (let cx = c0; cx <= c1; cx++) if (groundReady(seed, cx, cy, res)) { ready = true; break; }
  groundFrame(ready && run.time > 0 ? GROUND_BUDGET : 1000);
  for (let cy = r0; cy <= r1; cy++) {
    for (let cx = c0; cx <= c1; cx++) {
      const chunk = groundChunk(B, seed, cx, cy, res);
      if (chunk) g.drawImage(chunk, cx * CHUNK - ox, cy * CHUNK - oy, CHUNK, CHUNK);
      else { g.fillStyle = groundBase(B); g.fillRect(cx * CHUNK - ox, cy * CHUNK - oy, CHUNK, CHUNK); }
    }
  }
  // Między mapami Ekspedycji (okna po walce i ekran mapy): grafiki i podłoże tego, co można teraz wybrać.
  const starts = !live && run.expedition && (run.outcome === 'victory' || run.time === 0) ? startsAhead(run) : [];
  let change = false;
  for (const b of starts.length ? starts.map((s) => s.biome) : [biome]) change = queueBiomeWarm(run, b) || change;
  if (starts.length) {
    const t = performance.now();
    warmStep(change ? WARM_ENTER : WARM_BUDGET);
    groundFrame(AHEAD_BUDGET - (performance.now() - t));
    groundAhead(run, starts, res, CACHE_MAX - (c1 - c0 + 1) * (r1 - r0 + 1));
  } else {
    // Z wyprzedzeniem: pierścień kawałków tuż poza ekranem (z resztą budżetu), żeby przy chodzeniu były już gotowe.
    for (let cy = r0 - 1; cy <= r1 + 1; cy++) for (let cx = c0 - 1; cx <= c1 + 1; cx++) {
      if (cy < r0 || cy > r1 || cx < c0 || cx > c1) groundChunk(B, seed, cx, cy, res, true);
    }
    // Czego nie zdążył ekran mapy, powstaje na wejściu, a nie w środku walki. Endless zmienia biom bez przerwy w grze.
    warmStep(live && run.expedition && enteredBiome !== biome ? WARM_ENTER : WARM_BUDGET);
  }
  if (live) enteredBiome = biome;
  drawScenery(g, ox, oy, biome, seed);

  // Teren: kałuże bagna i lodu (pod wszystkim, co stoi na ziemi).
  for (const t of run.terrain) {
    if ((t.kind !== 'swamp' && t.kind !== 'ice') || !vis(t.x, t.y, t.r * ZOOM)) continue;
    const tx = X(t.x), ty = Y(t.y), tr = t.r * ZOOM, ice = t.kind === 'ice';
    r.withAlpha(ice ? 0.35 : 0.6, () => r.circle(tx, ty, tr, ice ? C.blue : C.dbrown, true));
    r.withAlpha(ice ? 0.3 : 0.45, () => r.circle(tx - tr * 0.15, ty - tr * 0.15, tr * 0.6, ice ? C.cyan : C.green, true));
    r.circle(tx, ty, tr, ice ? C.cyan : C.green);
    r.circle(tx, ty, tr - 1, ice ? C.white : C.dgreen);
    // Bąble bagna i odblaski lodu (stałe względem kałuży).
    for (let k = 0; k < 4; k++) {
      const a = k * 1.7 + t.v, d = tr * (0.3 + 0.15 * k);
      if (ice) r.rect(tx + Math.cos(a) * d, ty + Math.sin(a) * d, 3, 1, C.white);
      else if ((run.step + k * 13) % 50 < 25) r.rect(tx + Math.cos(a) * d, ty + Math.sin(a) * d, 2, 2, C.lime);
    }
  }

  // Przyciemnienie tła (Ustawienia): podłoże i dekoracje ciemniejsze, wszystko, co żyje, odcina się od nich.
  if (run.bgDim > 0) r.withAlpha(run.bgDim, () => r.rect(0, 0, VW, VH, C.black));

  // Ataki gracza (ustawienie): przygaszone = półprzezroczyste i bez poświat, ukryte = pominięte (działają dalej).
  // 'auto': jak widoczne, ale przygaszane (run.fxDim), gdy blisko bohatera jest dużo pocisków wrogów albo trwa walka z bossem;
  // 'dim' w tych chwilach schodzi jeszcze niżej (0.62, playtest: kości, gwiazdy i lasery zasłaniały pociski bossa).
  const RD = BAL.readability;
  const autoA = run.playerFx === 'auto' ? 1 - (1 - RD.alpha) * run.fxDim : 1;
  const dimA = RD.dim - (RD.dim - RD.dimMin) * run.fxDim;
  const atkOn = run.playerFx !== 'hidden', glow = run.playerFx === 'visible' || (run.playerFx === 'auto' && run.fxDim < 0.5);
  const atk = (fn: () => void) => { if (atkOn) { if (run.playerFx === 'dim') r.withAlpha(dimA, fn); else if (autoA < 1) r.withAlpha(autoA, fn); else fn(); } };
  // Liczby obrażeń przygaszane razem z atakami w tłumie pocisków (oba tryby automatyczne).
  const numA = run.playerFx === 'dim' ? 1 - (1 - RD.alpha) * run.fxDim : autoA;

  // Aury broni i tytana: półprzezroczyste pole + pulsujący brzeg.
  const ult = run.abilities.ult;
  atk(() => {
    for (const w of run.weapons) {
      if (w.def.kind !== 'aura') continue;
      const rad = auraRadius(effectiveStats(run, w).area) * ZOOM;
      // Duża aura (0.63, weteran: Gaj i Cytadela kładły płachtę koloru na pół ekranu): bez wypełnienia i z bladym brzegiem.
      const big = rad > BAL.readability.auraBig * ZOOM;
      if (glow && !big) r.withAlpha(0.16, () => r.circle(px, py, rad, w.def.color, true));
      if (big) r.withAlpha(0.4, () => r.circle(px, py, rad, w.def.color));
      else r.circle(px, py, rad, run.blink(20, 10) ? w.def.color : C.orange);
    }
    if (ult.def.kind === 'titan' && ult.activeT > 0) {
      const rad = ult.def.p.radius * run.stats.area * ZOOM;
      if (glow) r.withAlpha(0.18, () => r.circle(px, py, rad, C.red, true));
      r.circle(px, py, rad, C.red);
    }
  });

  // Strefy (wszystkie są atakami gracza).
  let meteors = 0;
  for (const z of run.zones.items) if (z.kind === 'meteor') meteors++;
  const meteorA = 0.18 * Math.min(1, BAL.readability.meteorMany / Math.max(1, meteors));
  atk(() => {
    // Płonąca ziemia jednym kształtem: setki nachodzących na siebie pól składały się w pomarańczową płachtę (i 3 ekrany malowania).
    let fires = 0;
    g.beginPath();
    for (const z of run.zones.items) {
      if (z.kind !== 'fire' || z.r > BAL.readability.auraBig || !vis(z.x, z.y, z.r * ZOOM)) continue;
      fires++;
      g.moveTo(X(z.x) + z.r * ZOOM, Y(z.y));
      g.arc(X(z.x), Y(z.y), z.r * ZOOM, 0, Math.PI * 2);
    }
    g.fillStyle = PAL[C.orange];
    if (fires) r.withAlpha(0.2, () => g.fill());
    for (const z of run.zones.items) {
      const zx = X(z.x), zy = Y(z.y), zr = z.r * ZOOM;
      switch (z.kind) {
        case 'meteor': {
          // Miejsce upadku: blada złota plama bez obręczy i migania, skała wydłużona wzdłuż lotu (0.62, playtest: czerwony
          // migający krąg i okrągła pomarańczowa kula wyglądały jak Ostrzał i pocisk wroga). Zasada: okrągłe = wróg, wydłużone = gracz.
          // Deszcz meteorów (Apokalipsa): przy wielu strefach plamy bledsze, żeby nie składały się w pomarańczową płachtę (0.63).
          r.withAlpha(meteorA, () => r.circle(zx, zy, zr, C.gold, true));
          const fall = Math.max(0, 1 - z.t / z.delay);
          drawSprite(g, `pb_ember@${METEOR_DIR}`, zx + fall * 45, zy - fall * 135, { scale: 2 });
          break;
        }
        case 'mine':
          drawShadow(g, zx, zy + 5, 10);
          drawSprite(g, z.t > 0.4 && run.blink(20, 10) ? 'mine1' : 'mine0', zx, zy);
          break;
        case 'net':
          drawNet(r, zx, zy, zr, z.t, z.life);
          break;
        case 'rain':
          r.withAlpha(0.12, () => r.circle(zx, zy, zr, C.gold, true));
          r.circle(zx, zy, zr, C.gold);
          // Spadające strzały: drzewce z obwódką, stalowy grot, białe lotki; część właśnie wbija się w ziemię (pył).
          for (let k = 0; k < 9; k++) {
            // Każda strzała: cykl 0.35 s, w każdym cyklu nowe (stałe w cyklu) miejsce, spada z wysokości 22 do ziemi.
            const u = z.t / 0.35 + k / 9, cyc = Math.floor(u), ph = u - cyc;
            const h1 = Math.sin(cyc * 12.9898 + k * 78.233 + z.x) * 43758.5453, h2 = Math.sin(cyc * 39.346 + k * 11.135 + z.y) * 24634.6345;
            const a = (h1 - Math.floor(h1)) * Math.PI * 2, d = Math.sqrt(h2 - Math.floor(h2)) * zr * 0.85, fall = (1 - Math.min(1, ph / 0.75)) * 22;
            const ax = zx + Math.cos(a) * d, ay = zy + Math.sin(a) * d * 0.8;
            const hx = ax, hy = ay - fall, tx = hx + 3, ty = hy - 13;
            r.line(tx, ty, hx, hy, C.ddbrown, 2);
            r.line(tx, ty, hx, hy, C.clay, 1);
            r.rect(hx - 1, hy - 1, 2, 2, C.lgray);
            r.rect(tx - 1, ty - 1, 2, 1, C.white);
            r.rect(tx + 0.5, ty, 1, 2, C.white);
            if (fall <= 0) r.withAlpha(0.6, () => r.ellipse(ax, ay + 1, 3, 1.2, C.tan));
          }
          break;
        case 'curse':
          // Bagno dusz: zielono-fioletowa toń z bąblami i ognikami.
          r.withAlpha(0.22, () => r.circle(zx, zy, zr, C.dgreen, true));
          r.circle(zx, zy, zr, run.blink(30, 15) ? C.lime : C.plum);
          for (let k = 0; k < 4; k++) r.rect(zx + rng.range(-zr, zr) * 0.7, zy + rng.range(-zr, zr) * 0.7, 2, 2, k % 2 ? C.lime : C.pink);
          break;
        case 'holy':
          // Uświęcona ziemia: złoty krąg z unoszącymi się iskrami światła. Duża (0.64, Aurel od aktu 2) bez wypełnienia
          // i z bladym brzegiem, jak duże aury.
          if (zr > BAL.readability.auraBig * ZOOM) {
            r.withAlpha(BAL.readability.bigRingA, () => { r.circle(zx, zy, zr, C.gold); r.circle(zx, zy, zr * 0.6, C.cream); });
          } else {
            r.withAlpha(0.18, () => r.circle(zx, zy, zr, C.yellow, true));
            r.circle(zx, zy, zr, run.blink(30, 15) ? C.gold : C.yellow);
            r.circle(zx, zy, zr * 0.6, C.cream);
          }
          for (let k = 0; k < 4; k++) r.rect(zx + rng.range(-zr, zr) * 0.7, zy + rng.range(-zr, zr) * 0.7 - rng.range(0, 6), 1, 2, k % 2 ? C.white : C.yellow);
          break;
        case 'fire':
          // Duże pole ognia bledsze (0.63, weteran: pomarańczowa płachta, w której giną pociski bossa).
          if (z.r > BAL.readability.auraBig) r.withAlpha(0.08, () => r.circle(zx, zy, zr, C.orange, true));
          for (let k = fires > FIRE_MANY ? 3 : 0; k < 5; k++) {
            r.rect(zx + rng.range(-zr, zr) * 0.7, zy + rng.range(-zr, zr) * 0.7 - rng.range(0, 4), 2, 2, rng.pick(FIRE_COLS));
          }
          break;
        case 'beam': {
          const ex = zx + Math.cos(z.angle) * z.len * ZOOM, ey = zy + Math.sin(z.angle) * z.len * ZOOM;
          const wdt = Math.max(2, Math.round(z.r * 2 * ZOOM));
          // Szeroka poświata tylko przy widocznych atakach (0.62, playtest: lasery na pół ekranu zasłaniały pociski bossa).
          // Bez białej płachty (0.63, weteran: przy dużym obszarze wachlarz Lustrzanego promienia bielił ekran): pełna szerokość
          // trafienia tylko bladym pasmem, rysowany promień najwyżej BAL.readability.beamMax px.
          const vis = Math.min(wdt, BAL.readability.beamMax);
          if (wdt > vis) r.withAlpha(0.12, () => r.line(zx, zy, ex, ey, C.pink, wdt));
          else if (glow) r.withAlpha(0.3, () => r.line(zx, zy, ex, ey, C.pink, wdt + 4));
          r.withAlpha(0.55, () => r.line(zx, zy, ex, ey, C.pink, vis));
          r.line(zx, zy, ex, ey, C.cream, Math.max(1, Math.round(vis * 0.25)));
          break;
        }
      }
    }
  });

  // Cienie (pod wszystkimi stojącymi na ziemi; pomijane w trybie oszczędnych efektów).
  const fancy = !run.lowFx;
  if (fancy) for (const e of run.enemies.items) {
    if (!e.dead && !e.hidden && vis(e.x, e.y)) drawShadow(g, X(e.x), Y(e.y) + e.radius * ZOOM * e.scale * 0.9, e.radius * 3 * e.scale * (1 - e.z / 30));
  }
  if (run.outcome !== 'dead') drawShadow(g, px, py + 8, 13);
  for (const t of run.turrets.items) drawShadow(g, X(t.x), Y(t.y) + 7, 12);

  // Loch: mrok i kamienne ściany areny.
  if (run.dungeon) {
    const d = run.dungeon, R = BAL.events.arenaR * ZOOM;
    r.withAlpha(0.4, () => r.rect(0, 0, VW, VH, C.black));
    const cx = X(d.cx), cy = Y(d.cy);
    r.withAlpha(0.25, () => r.circle(cx, cy, R, C.plum, true));
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2, wx = cx + Math.cos(a) * (R + 4), wy = cy + Math.sin(a) * (R + 4);
      if (wx < -10 || wy < -10 || wx > VW + 10 || wy > VH + 10) continue;
      r.rect(wx - 4, wy - 4, 9, 9, C.black);
      r.rect(wx - 3, wy - 3, 7, 7, i % 3 ? C.dgray : C.slate);
      r.rect(wx - 3, wy - 3, 7, 1, C.lavender);
    }
  }

  // Sieci Pajęczarzy: blade nici i różowy brzeg z ciemną obwódką (szara sieć gracza z umiejętności E nie ma go).
  for (const w of run.webs) {
    if (!vis(w.x, w.y, w.r * ZOOM)) continue;
    const wx = X(w.x), wy = Y(w.y), wr = w.r * ZOOM;
    r.withAlpha(Math.min(1, w.t) * 0.35, () => {
      for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI, c = Math.cos(a) * wr, s = Math.sin(a) * wr; r.line(wx - c, wy - s, wx + c, wy + s, C.lgray); }
      r.circle(wx, wy, wr * 0.55, C.lgray);
    });
    tellRing(r, wx, wy, wr, C.pink, Math.min(1, w.t) * 0.5);
  }

  // Arena bossa: zwężający się krąg kamiennych bloków, poza nim mrok.
  if (run.arena) {
    const a = run.arena, cx = X(a.x), cy = Y(a.y), R = a.r * ZOOM, n = Math.max(48, Math.round(a.r / 4));
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2, wx = cx + Math.cos(ang) * (R + 4), wy = cy + Math.sin(ang) * (R + 4);
      if (wx < -10 || wy < -10 || wx > VW + 10 || wy > VH + 10) continue;
      r.rect(wx - 4, wy - 4, 9, 9, C.black);
      r.rect(wx - 3, wy - 3, 7, 7, i % 3 ? C.dred : C.plum);
      r.rect(wx - 3, wy - 3, 7, 1, C.salmon);
    }
  }

  // Wróg do narysowania. Poza ekranem przechodzi dalej tylko z trwającą zapowiedzią ataku (linia celownika, szarży, zapowiedź
  // bossa): zapowiedź sięga na ekran, a sprite po prostu przytnie płótno. Dowódca: liczy się zasięg jego aury, nie środek.
  const seen = (e: Enemy) => !e.dead && (e.dashT > 0 || (e.boss && e.actT > 0 && e.actT < BOSS_TELL)
    || vis(e.x, e.y, e.elite?.includes('commander') ? BAL.eliteTraits.auraR * ZOOM : 0));
  // Obszary trafienia zapowiadanych ataków leżą na ziemi, pod wszystkimi postaciami (0.69: rysowane nad nimi zakrywały bohatera).
  // Najpierw tania widoczność: w tłumie większość wrogów jest poza ekranem i dalej nic ich nie dotyczy.
  tellQ.length = seenQ.length = 0;
  for (const e of run.enemies.items) {
    if (!seen(e)) continue;
    seenQ.push(e);
    if (e.boss || TELL_KINDS.has(e.def.behavior) || (e.dashT > 0 && !e.hidden) || firesSoon(run, e)) tellQ.push(e);
  }
  const areas = new TellAreas();
  for (const e of tellQ) {
    drawTell(r, run, e, X(e.x), Y(e.y), areas);
    if (e.boss && e.invuln <= 0) drawBossTell(r, run, e, X(e.x), Y(e.y), X(p.x), Y(p.y), areas);
  }
  for (const s of run.strikes) {
    const { col, R, k } = strikeLook(s);
    areas.circle(X(s.x), Y(s.y), R, C.black, RD.tellShade);
    areas.circle(X(s.x), Y(s.y), R * k, col, s.t < STRIKE_SOON ? FILL_SOON : FILL_WAIT);
  }
  if (run.situation) {
    const w = run.situation, k = 1 - w.t / situationWarn(run);
    for (const s of w.spots) if (s.mark) areas.circle(X(p.x + s.dx), Y(p.y + s.dy), (s.key ? 9 : 7) * ZOOM * k, s.key ? C.yellow : C.red, FILL_WAIT);
  }
  areas.paint(r);

  // Teren: kolce, osłony (pęknięte poniżej połowy HP) i beczki (migają przed wybuchem).
  for (const t of run.terrain) {
    if (t.kind === 'swamp' || t.kind === 'ice' || !vis(t.x, t.y)) continue;
    const tx = X(t.x), ty = Y(t.y);
    if (t.kind === 'spikes') { drawSprite(g, `tspikes@${t.t <= BAL.terrain.spikeUp ? 1 : 0}`, tx, ty); continue; }
    drawShadow(g, tx, ty + t.r * ZOOM * 0.8, t.r * 3);
    if (t.kind === 'cover') {
      drawSprite(g, `tcover@${t.v + (t.hp < BAL.terrain.coverHp / 2 ? 3 : 0)}`, tx, ty - 4);
      // Pęknięta ściana (sekret): migocząca fioletowa szczelina.
      if (t.secret && run.blink(50, 12)) { r.rect(tx - 1, ty - 10, 2, 8, C.pink); r.rect(tx + 1, ty - 4, 2, 2, C.hotpink); }
    }
    else drawSprite(g, 'tbarrel', tx, ty - 4, { flash: t.t > 0 && run.blink(4, 2) });
  }

  // Obiekty mapy: kapliczki (z paskiem aktywacji), miecz w kamieniu, portale.
  for (const o of run.mapObjects) {
    if (!vis(o.x, o.y)) continue;
    const ox = X(o.x), oy = Y(o.y);
    drawShadow(g, ox, oy + 10, 16);
    if (o.kind === 'shrine') {
      r.withAlpha(0.18 + 0.1 * Math.sin(run.time * 4), () => r.circle(ox, oy - 4, 14, C.yellow, true));
      drawSprite(g, `shrine${o.blessing}`, ox, oy);
      if (o.charge > 0) {
        r.rect(ox - 10, oy + 14, 20, 4, C.black);
        r.rect(ox - 9, oy + 15, Math.round(18 * Math.min(1, o.charge / BAL.events.shrineCharge)), 2, C.yellow);
      }
    } else if (o.kind === 'fountain') {
      r.withAlpha(0.15, () => r.circle(ox, oy + 4, 18, C.cyan, true));
      drawSprite(g, `fountain@${Math.floor(run.step / 8) % 3}`, ox, oy);
      if (o.charge > 0) { r.rect(ox - 10, oy + 14, 20, 4, C.black); r.rect(ox - 9, oy + 15, Math.round(18 * Math.min(1, o.charge / BAL.secretsMap.fountainStand)), 2, C.cyan); }
    } else if (o.kind === 'rune') {
      if (o.charge > 0) r.withAlpha(0.3, () => r.circle(ox, oy - 2, 12, C.white, true));
      drawSprite(g, `rune${o.blessing}@${o.charge > 0 ? 1 : 0}`, ox, oy);
    } else if (o.kind === 'mural') {
      drawSprite(g, `mural:${o.order!.join('')}`, ox, oy);
    } else if (o.kind === 'mushroom') {
      drawSprite(g, 'mushroom', ox, oy + 4);
    } else if (o.kind === 'stairs' || o.kind === 'grove') {
      r.withAlpha(0.2 + 0.1 * Math.sin(run.time * 5), () => r.circle(ox, oy, 16, o.kind === 'grove' ? C.white : C.plum, true));
      drawSprite(g, o.kind, ox, oy);
    } else if (o.kind === 'barrow') {
      r.withAlpha(0.25, () => r.circle(ox, oy, 24, C.gold, true));
      drawSprite(g, `barrow@${run.blink(40, 20) ? 1 : 0}`, ox, oy - 4);
    } else if (o.kind === 'sword') {
      if (run.blink(30, 15)) r.rect(ox + 3, oy - 12, 2, 2, C.white);
      drawSprite(g, 'swordstone', ox, oy);
    } else {
      r.withAlpha(0.3, () => r.circle(ox, oy, 20, o.kind === 'exit' ? C.lime : C.pink, true));
      drawSprite(g, `${o.kind === 'exit' ? 'exitportal' : 'portal'}@${Math.floor(run.step / 8) % 3}`, ox, oy - 4);
    }
  }

  // Zadanie: kamień przed startem, krąg mocy, totem z paskiem HP, znacznik nad ściganą elitą.
  const task = run.task;
  if (task) {
    const tx = X(task.x), ty = Y(task.y), kind = task.def.kind;
    if (task.started && kind === 'circle') {
      const R = Math.round(BAL.tasks.circleR * ZOOM), inCircle = (task.x - p.x) ** 2 + (task.y - p.y) ** 2 < BAL.tasks.circleR ** 2;
      r.withAlpha(inCircle ? 0.28 : 0.15, () => r.circle(tx, ty, R, C.cyan, true));
      r.circle(tx, ty, R, inCircle ? C.white : C.cyan);
      r.withAlpha(0.6, () => r.circle(tx, ty, Math.max(1, Math.round(R * Math.min(1, task.progress / task.def.need))), C.cyan));
    } else if (task.started && kind === 'totem' && vis(task.x, task.y)) {
      r.withAlpha(0.15, () => r.circle(tx, ty, Math.round(BAL.tasks.totemR * ZOOM), C.red, true));
      // Zabójstwa w tym kręgu liczą się do zadania.
      r.withAlpha(0.5, () => r.circle(tx, ty, Math.round(BAL.tasks.totemKillR * ZOOM), C.lime));
      drawShadow(g, tx, ty + 12, 16);
      drawSprite(g, 'totem', tx, ty);
      r.rect(tx - 12, ty - 22, 24, 4, C.black);
      r.rect(tx - 11, ty - 21, Math.round(22 * Math.max(0, task.hp)), 2, task.hp > 0.35 ? C.lime : C.red);
    } else if (!task.started && vis(task.x, task.y)) {
      r.withAlpha(0.2 + 0.12 * Math.sin(run.time * 5), () => r.circle(tx, ty - 2, 16, C.cyan, true));
      drawShadow(g, tx, ty + 11, 14);
      drawSprite(g, 'taskstone', tx, ty);
    } else if (task.started && kind === 'hunt') {
      const e = run.enemies.items.find((x) => x.uid === task.target && !x.dead);
      if (e && vis(e.x, e.y) && run.blink(20, 14)) {
        const ex = X(e.x), ey = Y(e.y - e.radius) - 10;
        r.rect(ex - 3, ey - 4, 7, 3, C.black); r.rect(ex - 2, ey - 3, 5, 1, C.red); r.rect(ex - 1, ey - 2, 3, 2, C.red); r.rect(ex, ey, 1, 1, C.red);
      }
    }
  }

  // Znajdźki.
  // Poświaty kryształów pod nimi (pełne efekty).
  if (fancy) lit(g, (glow) => {
    let n = 0;
    for (const gm of run.gems.items) {
      if (n > 150 || !vis(gm.x, gm.y)) continue;
      n++;
      glow(X(gm.x), Y(gm.y), gm.value < 25 ? 9 : 14, C.cyan, 0.28 + 0.1 * Math.sin(run.time * 3 + gm.x * 0.07));
    }
  });
  for (const gm of run.gems.items) {
    if (!vis(gm.x, gm.y)) continue;
    const tier = gm.value < 5 ? 0 : gm.value < 25 ? 1 : gm.value < 100 ? 2 : 3;
    const gx = X(gm.x), gy = Y(gm.y) + Math.round(Math.sin(run.time * 5 + gm.x) * 1);
    drawSprite(g, `gem${tier}`, gx, gy);
    // Błysk: co jakiś czas mrugnięcie światła na krysztale.
    if ((run.step + Math.floor(gm.x * 13)) % 120 < 5) { r.rect(gx - 1, gy - 4, 1, 3, C.white); r.rect(gx - 2, gy - 3, 3, 1, C.white); }
  }
  for (const it of run.pickups.items) {
    // Skrzynia: zasięg słupa światła (rośnie z jakością).
    if (!vis(it.x, it.y, it.item ? 40 + it.item.rarity * 28 : 0)) continue;
    const bob = Math.round(Math.sin(run.time * 4 + it.x) * 1.5);
    const sx = X(it.x), sy = Y(it.y);
    // Skrzynia: poświata, rozchodzący się pierścień i słup światła w kolorze jakości (od Magicznego),
    // iskry unoszące się w słupie; super-bonus = złote iskry wokół.
    if (it.item) {
      const q = it.item.rarity, col = itemColor(it.item), pulse = 0.5 + 0.5 * Math.sin(run.time * 5 + it.x);
      r.withAlpha(0.2 + 0.15 * pulse, () => r.circle(sx, sy + 4, 12 + q * 4, col, true));
      r.withAlpha(0.35, () => r.circle(sx, sy + 4, 7 + q * 2, C.white, true));
      const wave = (run.time * 0.8 + it.x * 0.01) % 1;
      r.withAlpha(0.6 * (1 - wave), () => r.circle(sx, sy + 4, 8 + wave * (16 + q * 6), col));
      if (q >= 1) {
        const h = 40 + q * 28, w = 4 + q * 3;
        r.withAlpha(0.14 + 0.08 * pulse, () => r.rect(sx - w, sy - h, w * 2, h, col));
        r.withAlpha(0.3 + 0.1 * pulse, () => r.rect(sx - w / 2, sy - h, w, h, col));
        r.withAlpha(0.6, () => r.rect(sx - 1, sy - h, 2, h, C.white));
        for (let k = 0; k < q + 1; k++) {
          const t = (run.time * 0.6 + k / (q + 1) + it.x * 0.013) % 1;
          r.rect(sx - w / 2 + ((k * 7) % w), sy - t * h, 2, 2, t > 0.7 ? C.white : col);
        }
      }
      if (it.item.super && run.blink(16, 10)) {
        for (const [ox, oy] of [[-11, -8], [10, -4], [-6, 6], [8, 9]]) r.rect(sx + ox, sy + oy + bob, 2, 2, C.yellow);
      }
    }
    drawShadow(g, sx, sy + 7, 10);
    drawSprite(g, it.kind, sx, sy + bob);
  }

  // Wieżyczki (karty z tagiem Przywołania).
  for (const t of run.turrets.items) {
    if (t.life > 1.5 || run.blink(8, 5)) drawSprite(g, 'turret', X(t.x), Y(t.y));
  }

  // Sługi (duchy): półprzezroczyste, migają przed zniknięciem.
  for (const m of run.minions.items) {
    if (!vis(m.x, m.y) || (m.life < 1.5 && !run.reduceFlash && run.step % 8 >= 5)) continue;
    const name = m.holy ? (m.big ? 'angelbig' : 'angel') : m.big ? 'wraithbig' : 'wraith';
    r.withAlpha(0.85, () => drawSprite(g, `${name}@${animFrame(name, run.step, m._i * 5)}`, X(m.x), Y(m.y) - 2, { flipX: m.x > p.x }));
  }

  // Sztandary elit (R3): złota strefa z drzewcem (gracz w niej dostaje więcej obrażeń, wrogowie się leczą).
  for (const b of run.banners) {
    if (!vis(b.x, b.y, BAL.eliteTraits.bannerR * ZOOM)) continue;
    const bx = X(b.x), by = Y(b.y), R = BAL.eliteTraits.bannerR * ZOOM;
    r.withAlpha(0.12, () => r.circle(bx, by, R, C.gold, true));
    r.withAlpha(b.t < 1 && !run.reduceFlash && run.step % 8 < 4 ? 0.3 : 0.7, () => r.circle(bx, by, R, C.gold));
    drawSprite(g, `banner@${Math.floor(run.time * 6) % 3}`, bx + 5, by - 10);
  }

  // Tłum (0..1): liczba wrogów od połowy BAL.readability.markerCrowd albo przygaszanie ataków (dużo pocisków obok, boss).
  const crowdK = Math.max(run.fxDim, Math.min(1, Math.max(0, run.enemies.count / RD.markerCrowd * 2 - 1)));
  const stateA = run.playerFx === 'visible' ? 1 : 1 - (1 - STATE_CROWD_A) * crowdK;
  // Wrogowie (zapowiedzi ich ataków: wypełnienia narysowane wyżej, na ziemi, obrysy i linie niżej, nad efektami gracza).
  for (const e of seenQ) {
    const ex = X(e.x), ey = Y(e.y);
    if (e.elite) r.circle(ex, ey + e.radius * ZOOM, e.radius * ZOOM * 1.2, run.blink(30, 15) ? C.yellow : C.orange);
    // Dowódca (R3): złoty pierścień aury.
    if (e.elite?.includes('commander')) r.withAlpha(0.45, () => r.circle(ex, ey, BAL.eliteTraits.auraR * ZOOM, C.gold));
    if (e.boss && e.invuln > 0 && !run.reduceFlash && run.step % 6 < 3) continue;
    if (e.hidden) {
      // Cień (R3): półprzezroczysta sylwetka i znacznik miejsca, w którym się pojawi.
      if (e.elite?.includes('phase')) {
        r.withAlpha(0.3, () => drawSprite(g, `${biomeLook(e.sprite, biome)}@0`, ex, ey, { scale: e.scale, flipX: e.x > p.x }));
        r.withAlpha(0.7, () => r.circle(X(e.tx), Y(e.ty), e.radius * e.scale * ZOOM, C.lavender));
      }
      continue;
    }
    // Wzmocniony przez dowódcę: złota kropka nad wrogiem.
    if (e.buffT > 0 && !e.elite) drawSprite(g, 'buffmark', ex, ey - (e.radius * e.scale + 5) * ZOOM);
    // Znak śmierci (R4): czerwony krzyżyk nad wrogiem do chwili cięcia.
    if (e.markT > 0) {
      const my = ey - (e.radius * e.scale + 8) * ZOOM, ms = 3 * ZOOM;
      r.line(ex - ms, my - ms, ex + ms, my + ms, C.red, 2);
      r.line(ex + ms, my - ms, ex - ms, my + ms, C.red, 2);
    }
    // Piętno Aurela: złoty krzyżyk z białym środkiem pod wrogiem (miga w ostatniej sekundzie).
    if (e.brandT > 0 && (e.brandT > 1 || (run.step >> 3) % 2 === 0)) {
      const by = ey + (e.radius * e.scale + 3) * ZOOM, bs = 3 * ZOOM;
      r.rect(ex - bs, by - 1, bs * 2, 2, C.gold);
      r.rect(ex - 1, by - bs, 2, bs * 2, C.gold);
      r.rect(ex - 1, by - 1, 2, 2, C.white);
    }
    drawSprite(g, `${biomeLook(e.sprite, biome)}@${animFrame(e.sprite, run.step, e.uid * 7)}`, ex, ey - e.z * ZOOM, { hit: e.flash > 0, scale: e.scale, flipX: e.x > p.x });
    // Tarczownik: łuk tarczy w kierunku, w którym patrzy.
    if (e.def.behavior === 'shield') {
      const R = (e.radius + 4) * ZOOM * e.scale, arc = BAL.newEnemies.shieldArc;
      for (const [col, w, a] of [[C.black, 3, arc], [C.lgray, 1.4, arc - 0.8 / R]]) {
        g.strokeStyle = PAL[col];
        g.lineWidth = w;
        g.beginPath();
        g.arc(ex, ey, R, e.shootA - a, e.shootA + a);
        g.stroke();
      }
    }
    // Stany żywiołów: płomyki (podpalenie), szron (spowolnienie lodem), iskry (porażenie), bąbelki (trucizna).
    // To skutki ataków gracza, więc w tłumie bledną razem z nimi (ogień i iskry mają te same kolory co pociski wrogów).
    if (e.burnT > 0 || e.slowT > 0 || e.shockT > 0 || e.poisonT > 0) {
      const rad = e.radius * ZOOM * e.scale, top = ey - rad, ph = (run.step + e.uid * 5) % 12, prevA = g.globalAlpha;
      g.globalAlpha = prevA * stateA;
      if (e.burnT > 0) stamp(g, burnMark(ph, res), ex, top - 3, res);
      if (e.slowT > 0) {
        const fr = Math.round(rad * 2) / 2;
        if (stateA > 0.5) stamp(g, frostMark(fr, e.chill > 0, res), ex, ey, res); else stamp(g, frostMini(fr, res), ex, ey + fr - 2.5, res);
      }
      if (e.shockT > 0 && ph < 5) stamp(g, shockMark(res), ex + rad - 1, top + 4, res);
      if (e.poisonT > 0) stamp(g, poisonMark(ph, res), ex, top, res);
      g.globalAlpha = prevA;
      // Kształty żywiołów (Ustawienia, dla daltonistów): rząd znaczników nad wrogiem.
      if (run.elemShapes) {
        const marks = ([['fire', e.burnT], ['ice', e.chill > 0 ? e.slowT : 0], ['lightning', e.shockT], ['poison', e.poisonT]] as const).filter(([, t]) => t > 0);
        marks.forEach(([el], k) => drawElemMark(r, el, ex + (k - (marks.length - 1) / 2) * 8, top - 8));
      }
    }
    if (e.stunT > 0) r.withAlpha(stateA, () => stamp(g, stunMark(Math.floor(run.time * 23) % 8, res), ex + 1, ey - e.radius * ZOOM * e.scale - 7, res));
    if (e.elite) {
      const w = 26, fr = Math.max(0, e.hp / e.maxHp), by = ey - e.radius * ZOOM * e.scale - 7;
      r.rect(ex - w / 2 - 1, by - 1, w + 2, 5, C.black);
      r.rect(ex - w / 2, by, Math.round(w * fr), 3, C.orange);
      r.rect(ex - w / 2, by, Math.round(w * fr), 1, C.gold);
      // Cecha zachowania elity (0.41): ikona nad paskiem życia (korona, flaga, duch, odłamki).
      const trait = e.elite.find((m) => ELITE_MODS[m]?.kind);
      if (trait) drawSprite(g, `trait_${ELITE_MODS[trait].kind}`, ex, by - 6);
    }
  }

  // Szał Borguna: jeden spokojnie pulsujący czerwony pierścień.
  if (run.rageT > 0 && run.outcome !== 'dead') {
    r.withAlpha(0.45 + 0.2 * Math.sin(run.time * 8), () => r.circle(px, py, 15, C.red));
  }
  // Działająca Pełnia mocy: komiksowe promienie z konturem tuszu, wolno obracające się wokół bohatera.
  if (run.outcome !== 'dead' && powerOn(run)) {
    const ray = (i: number, col: number, w: number) => {
      const a = run.time * 1.2 + (i * Math.PI) / 4, r0 = 14, r1 = i % 2 ? 18 : 21;
      r.line(px + Math.cos(a) * r0, py + Math.sin(a) * r0, px + Math.cos(a) * r1, py + Math.sin(a) * r1, col, w);
    };
    for (let i = 0; i < 8; i++) { ray(i, C.black, 4); ray(i, i % 2 ? C.yellow : C.gold, 2); }
  }
  // Znacznik gracza (Ustawienia): cienka elipsa na ziemi pod stopami (część sceny, nie nakładka). W tłumie (crowdK)
  // mocniejsza, z ciemną obwódką, i strzałka nad głową.
  if (run.playerMarker && run.outcome !== 'dead') {
    const pr = 10 + Math.sin(run.time * 4) * 0.8, col = run.player.hurtCd > 0 ? C.red : C.gold;
    if (crowdK > 0) r.withAlpha(0.7 * crowdK, () => r.ellipse(px, py + 9, pr + 1, pr * 0.42 + 1, C.black));
    r.withAlpha(0.5 + 0.4 * crowdK, () => r.ellipse(px, py + 9, pr, pr * 0.42, col));
  }
  // Gracz (miganie przy nietykalności: w fazie „zgaszonej” blady, nie znika, żeby nie zgubić go w tłumie, 0.62 r2).
  // Ograniczenie błysków: zamiast migania stałe półprzezroczyste.
  const blink = (p.hurtCd > 0 || p.iframes > 0) && !run.reduceFlash && run.step % 6 < 3;
  const ghost = (p.hurtCd > 0 || p.iframes > 0) && run.reduceFlash;
  const anim = heroAnim(run);
  // Powidoki uniku i kurz spod stóp (pod bohaterem; pozycje w świecie, więc zostają na ziemi za bohaterem).
  for (const t of anim.trail) r.withAlpha(0.32 * (t.life / TRAIL_LIFE), () => drawSprite(g, `${run.heroSprite}@${t.frame}`, X(t.x), Y(t.y), { flipX: t.flip }));
  for (const d of anim.dust) {
    const k = d.life / DUST_LIFE;
    r.withAlpha(0.55 * k, () => r.circle(X(d.x), Y(d.y) - (1 - k) * 2, 1.5 + (1 - k) * 2.5, C.lgray, true));
  }
  const drawHero = (a: number) => {
    if (run.outcome === 'dead') return;
    r.withAlpha(blink ? a * HERO_BLINK_A : a, () => {
      const scale = ult.def.kind === 'titan' && ult.activeT > 0 ? 2 : 1;
      const frame = p.moving || p.dashT > 0 ? animFrame(run.heroSprite, run.step, 0) : 0;
      // Drgnięcie przy trafieniu (o piksel w bok), ściśnięcie przy użyciu umiejętności, oddech w miejscu.
      const jx = p.flash > 0 && !run.reduceFlash ? (run.step % 4 < 2 ? 1 : -1) : 0;
      drawSprite(g, `${run.heroSprite}@${frame}`, px + jx, py, { hit: p.flash > 0 && !run.reduceFlash, scale, flipX: p.fx < 0, squash: heroSquash(run, anim, p.moving) });
    });
  };
  // Bliski dystans (0.47): słaby pierścień zasięgu bonusu, gdy trafienia z bliska trwają.
  const ck = 1 - (run.totalTime - run.closeAt) / 0.5;
  // Trans bitewny (0.49): turkusowy pierścień, dopóki ≥ 3 wrogów jest przy bohaterze (−15% obrażeń).
  if (run.outcome !== 'dead' && run.tranceOn()) r.withAlpha(0.45, () => r.circle(px, py, BAL.close.r * ZOOM, C.cyan));
  else if (run.outcome !== 'dead' && ck > 0 && run.closeAt >= 0) r.withAlpha(0.4 * ck, () => r.circle(px, py, BAL.close.r * ZOOM, C.white));
  // Bastion światła (R4): złota kopuła wokół bohatera (pociski wrogów w niej znikają).
  if (run.bastionT > 0) {
    const rr = run.bastionR * ZOOM;
    r.withAlpha(0.12, () => r.circle(px, py, rr, C.yellow, true));
    r.withAlpha(0.6 + 0.2 * Math.sin(run.time * 8), () => r.circle(px, py, rr, C.gold));
  }

  // Ostrza orbity i pociski gracza.
  atk(() => {
    for (const w of run.weapons) {
      if (w.def.kind !== 'orbit') continue;
      const s = effectiveStats(run, w);
      const n = Math.max(1, s.amount), R = orbitRadius(s.area) * ZOOM;
      for (let k = 0; k < n; k++) {
        const a = w.angle + (k * Math.PI * 2) / n;
        drawSprite(g, w.def.proj ?? 'blade', px + Math.cos(a) * R, py + Math.sin(a) * R, { scale: s.area >= 1.5 ? 2 : 1 });
      }
    }
    // Poświaty pocisków gracza (pełne efekty, do 200 naraz; bez nich przy przygaszonych atakach).
    if (fancy && glow) lit(g, (glow) => {
      let n = 0;
      for (const pr of run.projectiles.items) {
        if (n > 200 || pr.kind === 'wave' || !vis(pr.x, pr.y)) continue;
        n++;
        glow(X(pr.x), Y(pr.y), 10, C.peach, 0.3);
      }
    });
    // Bardzo dużo pocisków gracza (późna gra: kości, sierpy, gwiazdy na cały ekran): rysowany co n-ty, do BAL.readability.projDraw.
    const every = Math.max(1, Math.ceil(run.projectiles.count / RD.projDraw));
    let pi = 0;
    for (const pr of run.projectiles.items) {
      if (every > 1 && pr.kind !== 'wave' && pr.brand <= 0 && pi++ % every) continue;
      if (!vis(pr.x, pr.y)) continue;
      const x = X(pr.x), y = Y(pr.y);
      if (pr.kind === 'arrow') {
        const dir = dirOf(pr.vx, pr.vy);
        drawSprite(g, `${pr.forceCrit ? 'arrowc' : 'arrow'}@${dir}`, x, y);
      } else if (pr.kind === 'boomerang') {
        drawSprite(g, `boom${Math.floor(pr.t * 16) & 3}`, x, y);
      } else if (pr.kind === 'wave') {
        // Fala ostrza: półksiężyc wypukły w stronę lotu, blednie pod koniec.
        const d = Math.atan2(pr.vy, pr.vx), rr = pr.radius * ZOOM;
        r.withAlpha(Math.min(1, pr.life * 4), () => {
          for (let a = d - 1.1; a <= d + 1.1; a += 0.12) {
            r.rect(x - Math.cos(d) * rr * 0.5 + Math.cos(a) * rr, y - Math.sin(d) * rr * 0.5 + Math.sin(a) * rr, 3, 3, C.lgray);
            r.rect(x - Math.cos(d) * rr * 0.5 + Math.cos(a) * (rr - 2), y - Math.sin(d) * rr * 0.5 + Math.sin(a) * (rr - 2), 2, 2, C.white);
          }
        });
      } else if (pr.brand > 0) {
        // Włócznia światła (Aurel): złote drzewce z białym grotem wzdłuż lotu, krótka smuga za nią.
        const a = Math.atan2(pr.vy, pr.vx), c = Math.cos(a) * ZOOM, s = Math.sin(a) * ZOOM;
        r.withAlpha(0.35, () => r.line(x - c * 26, y - s * 26, x - c * 8, y - s * 8, C.yellow, 4));
        r.line(x - c * 12, y - s * 12, x + c * 6, y + s * 6, C.gold, 3);
        r.line(x - c * 12, y - s * 12, x + c * 6, y + s * 6, C.yellow, 1);
        r.line(x + c * 4, y + s * 4, x + c * 11, y + s * 11, C.white, 3);
      } else if (SPIN.has(pr.sprite)) {
        drawSprite(g, `${pr.sprite}${Math.floor(pr.t * 14) & 3}`, x, y);
      } else if (STREAKS[pr.sprite]) {
        // Pociski gracza wydłużone wzdłuż lotu (okrągłe są tylko wrogie): gotowe klatki w ARROW_DIRS kierunkach.
        const dir = dirOf(pr.vx, pr.vy);
        drawSprite(g, `pb_${pr.sprite}@${dir}`, x, y);
      } else {
        drawSprite(g, pr.sprite, x, y);
      }
    }
  });

  // Cząsteczki i efekty (trafienia, wybuchy, błyski) — też ataki gracza. Efekty wrogów (foe) i wszystko po śmierci
  // gracza rysowane osobno, poza ustawieniem „Ataki gracza” (uderzenie wroga ani śmierć nie mogą zniknąć).
  const mine = (o: { foe?: boolean }) => !o.foe && run.outcome !== 'dead';
  const fxPass = (own: boolean, glow: boolean) => {
    let booms = 0;
    for (const pt of run.particles.items) {
      if (mine(pt) !== own) continue;
      // Cząsteczki w drobnych pikselach (2/3 piksela logicznego na stopień rozmiaru), jak detale sprite'ów.
      if (vis(pt.x, pt.y)) r.rect(X(pt.x), Y(pt.y), (pt.size + 1) * 0.67, (pt.size + 1) * 0.67, pt.col);
    }
    for (const f of run.fx.items) {
      if (mine(f) !== own) continue;
      const k = f.life / f.max;
      switch (f.kind) {
        case 'line':
          if (glow) r.withAlpha(0.4, () => r.line(X(f.x), Y(f.y), X(f.x2), Y(f.y2), f.col, f.w + 3));
          r.line(X(f.x), Y(f.y), X(f.x2), Y(f.y2), f.col, f.w + 1);
          r.line(X(f.x), Y(f.y), X(f.x2), Y(f.y2), C.white, 1);
          break;
        case 'ring': {
          // Duży pierścień (0.64, fale Świętego światła na pół ekranu): bez wypełnienia, bledszy brzeg; inaczej nakładające się
          // pierścienie składały się w biało-żółtą płachtę, w której ginęły pociski wrogów.
          const rr = f.r * ZOOM * (1.15 - k * 0.3);
          if (rr > BAL.readability.auraBig * ZOOM) { r.withAlpha(BAL.readability.bigRingA * k, () => r.circle(X(f.x), Y(f.y), rr, f.col)); break; }
          if (glow) r.withAlpha(0.3 * k, () => r.circle(X(f.x), Y(f.y), rr, f.col, true));
          r.circle(X(f.x), Y(f.y), rr, f.col);
          break;
        }
        case 'spark':
        case 'poof':
        case 'boom': {
          const n = FX_FRAMES[f.kind];
          const fr = Math.min(n - 1, Math.floor((1 - k) * n));
          const sc = Math.max(1, Math.round(f.r));
          // Duże wybuchy gracza półprzezroczyste (0.44, playtest 2: wybuch zasłaniał środek ekranu).
          // Najwyżej BIG_BOOMS naraz: 20-30 nałożonych robiło płachtę i zajmowało piątą część klatki.
          if (f.kind === 'boom' && sc >= 3 && own) {
            if (vis(f.x, f.y) && booms++ < BIG_BOOMS) r.withAlpha(0.5, () => drawSprite(g, `${f.kind}@${fr}`, X(f.x), Y(f.y), { scale: sc }));
          } else drawSprite(g, `${f.kind}@${fr}`, X(f.x), Y(f.y), { scale: sc });
          break;
        }
        case 'fade': {
          // Znikający wróg według materiału (DEATH_STYLE): rozprysk, bryły spadające, odłamki na boki; reszta blednie i unosi się.
          const sc = f.r, flash = k > 0.7 && !run.reduceFlash, flipX = f.a0 === 1, t = 1 - k;
          const id = f.sprite.slice(0, f.sprite.indexOf('@')), look = biomeLook(id, biome), body = `${look}@0`;
          const style = DEATH_STYLE[id] ?? 'fade', x = X(f.x), y = Y(f.y);
          if (style === 'splat') {
            // Spłaszcza się i rozlewa, kilka kropli w bok.
            r.withAlpha(k, () => drawSprite(g, body, x, y, { hit: flash, scale: sc, flipX, squash: [1 + t * 0.9, Math.max(0.15, 1 - t * 1.1)] }));
            for (let i = 0; i < 4; i++) {
              const a = Math.PI + (i + 0.5) * (Math.PI / 4), d = t * 10 * sc;
              r.withAlpha(k, () => r.rect(x + Math.cos(a) * d * (i % 2 ? 1 : -1), y + 4 * sc - Math.sin(a) * d * 0.6 + t * t * 8, 2, 2, SPLAT_COL[look] ?? C.lime));
            }
          } else if (style !== 'fade') {
            // Cztery ćwiartki sprite'a: bryły rozjeżdżają się lekko i spadają, odłamki rozlatują się szybko na boki.
            const shatter = style === 'shatter', R = 40;
            for (const qx of [-1, 1]) for (const qy of [-1, 1]) {
              const ox = qx * t * (shatter ? 12 : 3) * sc, oy = qy * t * (shatter ? 8 : 1) * sc + (shatter ? 0 : t * t * 14 * sc);
              g.save();
              g.beginPath();
              g.rect(x + ox + (qx < 0 ? -R : 0), y + oy + (qy < 0 ? -R : 0), R, R);
              g.clip();
              r.withAlpha(shatter ? k : Math.min(1, k * 1.6), () => drawSprite(g, body, x + ox, y + oy, { hit: flash, scale: sc, flipX }));
              g.restore();
            }
            if (shatter) for (let i = 0; i < 6; i++) {
              const a = (i / 6) * Math.PI * 2 + f.x, d = t * 18 * sc;
              r.withAlpha(k, () => r.rect(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, 1.5, 1.5, i % 2 ? C.white : C.cyan));
            }
          } else {
            const up = t * 4;
            r.withAlpha(k * 0.8, () => drawSprite(g, body, x, y - up, { hit: flash, scale: sc, flipX }));
          }
          break;
        }
        case 'disc': {
          // Wypełniony krąg (R4: fala Trzęsienia, Rozbłysk słońca, cięcie Znaku śmierci): rośnie i blednie; a0 = maks. alfa.
          // Brzeg w kolorze efektu (0.62 r2: biały brzeg dużego koła mylił się z białym rdzeniem i obwódką wrogich pocisków).
          const rr = f.r * ZOOM * (1.05 - 0.35 * k);
          r.withAlpha(Math.max(0, f.a0 * k), () => r.circle(X(f.x), Y(f.y), rr, f.col, true));
          r.withAlpha(Math.min(1, 0.4 + k), () => r.circle(X(f.x), Y(f.y), rr, f.col));
          break;
        }
        case 'slash': {
          // Cięcie bicza (Takezo): klinowate ostrze od bohatera, zwęża się ku końcowi i blednie; biały rdzeń. Pionowe z Pełni mocy.
          const up = f.x2 === f.x, x0 = X(f.x), y0 = Y(f.y), span = up ? Y(f.y2) - y0 : X(f.x2) - x0, hh = f.w * ZOOM * (0.5 + 0.5 * k), dir = Math.sign(span) || 1;
          const len = Math.abs(span) * (0.75 + 0.25 * (1 - k));
          for (let i = 0; i < len; i += 2) {
            const t = i / len, th = Math.max(1, hh * (1 - t * 0.85) * Math.sin(Math.PI * Math.min(1, t * 1.6 + 0.15)));
            const core = Math.max(1, th / 2.5);
            if (up) { r.rect(x0 - th / 2, y0 + dir * i, th, 2, f.col); r.rect(x0 - th / 5, y0 + dir * i, core, 2, C.white); }
            else { r.rect(x0 + dir * i, y0 - th / 2, 2, th, f.col); r.rect(x0 + dir * i, y0 - th / 5, 2, core, C.white); }
          }
          break;
        }
        case 'arc':
          for (let a = f.a0; a <= f.a1; a += 0.08) {
            const rr = f.r * ZOOM * (0.6 + 0.4 * (1 - k));
            r.rect(X(f.x) + Math.cos(a) * rr, Y(f.y) + Math.sin(a) * rr, 3, 3, f.col);
            r.rect(X(f.x) + Math.cos(a) * (rr - 3), Y(f.y) + Math.sin(a) * (rr - 3), 2, 2, C.white);
          }
          break;
      }
    }
  };
  atk(() => fxPass(true, glow));
  fxPass(false, true);

  // Bohater nad efektami ataków (0.44): własne wybuchy i pociski nie zasłaniają postaci (pod pociskami wrogów).
  // Rysowany raz (półprzezroczystość przy ograniczeniu błysków się nie sumuje); tarcza, rdzeń trafienia i pasek HP nad nim.
  drawHero(ghost ? 0.55 : 1);
  if (p.shield > 0) {
    // Tarcza: jeden czytelny pierścień (bez nakładających się poświat).
    r.withAlpha(0.6, () => r.circle(px, py + 1, 13, C.cyan));
  }
  // Pasek HP pod bohaterem: zawsze widoczny (tam patrzy gracz), po trafieniu chwilę biały, przy niskim życiu z żółtą ramką.
  if (p.hp < hpSeen.hp - 0.5 || hpSeen.run !== run) hpSeen.at = run.totalTime;
  hpSeen.hp = p.hp; hpSeen.run = run;
  const frac = Math.max(0, p.hp / run.stats.maxHp), since = run.totalTime - hpSeen.at;
  if (run.outcome !== 'dead') {
    r.rect(px - 14, py + 13, 28, 5, frac < 0.3 ? C.yellow : C.black);
    r.rect(px - 13, py + 14, 26, 3, C.navy);
    r.rect(px - 13, py + 14, 26 * frac, 3, since < 0.15 ? C.white : C.red);
  }

  // Światło od stóp bohatera: oświetla ziemię i wszystko wokół, a nie rozbiela samej postaci.
  if (fancy) lit(g, (glow) => glow(px, py + 12, 60, C.yellow, 0.05));
  // Ultimate (0.7 s): przyciemnienie w kolorze bohatera, fala od postaci i jasne krawędzie ekranu (bez błysku przy Reduce flashing).
  const ut = run.totalTime - run.ultAt;
  if (ut >= 0 && ut < 0.7) {
    const k = ut / 0.7, col = run.hero.color;
    r.withAlpha(0.22 * (1 - k), () => r.rect(0, 0, VW, VH, C.navy));
    r.withAlpha(0.7 * (1 - k), () => { r.circle(px, py, 10 + k * VW * 0.7, col); r.circle(px, py, 8 + k * VW * 0.66, C.white); });
    if (!run.reduceFlash) r.withAlpha(0.35 * (1 - k), () => { const e = 10; r.rect(0, 0, VW, e, col); r.rect(0, VH - e, VW, e, col); r.rect(0, 0, e, VH, col); r.rect(VW - e, 0, e, VH, col); });
  }
  // Wydarzenia poziomu: zabarwione niebo (pod pogodą i liczbami obrażeń, żeby ich nie przyciemniać).
  if (run.levelEvent) {
    const id = run.levelEvent.id;
    r.withAlpha(id === 'storm' ? 0.22 : 0.1, () => r.rect(0, 0, VW, VH, id === 'blood' ? C.dred : id === 'gold' ? C.gold : C.navy));
  }
  // Pogoda biomu (gfx/weather.ts, ~100 prostokątów): nad sceną, pod liczbami obrażeń; w lochu bez pogody.
  if (!run.dungeon) {
    g.save();
    g.scale(ZOOM, ZOOM);
    drawWeather(r, biome, run.totalTime, ox / ZOOM, oy / ZOOM, VW / ZOOM, VH / ZOOM);
    g.restore();
  }

  // Zwykłe liczby małe, krytyki większe z krótkim „wyskokiem”; wszystkie blakną pod koniec życia.
  for (const n of run.dmgNums.items) {
    if (!vis(n.x, n.y)) continue;
    const pop = n.big && n.life > 0.55 ? 1.25 : 1;
    // Tryby 'auto' i 'dim': liczby przygaszane razem z atakami gracza (nie zasłaniają pocisków wrogów w tłumie).
    r.withAlpha(Math.min(1, n.life * 5) * numA, () => drawLabel(g, n.text, X(n.x), Y(n.y) - 6, n.col, C.black, n.big ? pop : 0.75));
  }

  // Zapowiedzi ataków wrogów (0.62 runda 2, playtest weterana: linia Skorpiona i znacznik Thornlinga ginęły pod polami ognia,
  // kośćmi i liczbami): osobna warstwa nad wszystkim, co rysuje gracz, pod pociskami wrogów; każda z ciemnym podkładem.
  for (const e of tellQ) {
    const ex = X(e.x), ey = Y(e.y);
    drawTell(r, run, e, ex, ey);
    if (e.boss && e.invuln <= 0) drawBossTell(r, run, e, ex, ey, X(p.x), Y(p.y));
  }
  // Kręgi uderzeń z ziemi (pioruny burzy, Ostrzał bossa, moździerz Thornlinga): sam obrys, wypełnienie leży na ziemi.
  // Miga na biało tylko krąg, który zaraz trafi (wcześniej migały wszystkie naraz i nie było widać kolejności).
  for (const s of run.strikes) {
    const { col, R } = strikeLook(s), soon = s.t < STRIKE_SOON;
    tellRing(r, X(s.x), Y(s.y), R, soon && !run.reduceFlash && run.step % 8 < 4 ? C.white : col, soon ? 1 : 0.9, soon);
  }
  // Zapowiedź sytuacji: znaczniki w miejscach pojawienia się (w polu widzenia), krąg wokół gracza przy pierścieniach.
  if (run.situation) {
    const w = run.situation, k = 1 - w.t / situationWarn(run), pulse = !run.reduceFlash && run.step % 10 < 5;
    for (const s of w.spots) {
      if (!s.mark) continue;
      const sx = X(run.player.x + s.dx), sy = Y(run.player.y + s.dy), R = (s.key ? 9 : 7) * ZOOM;
      tellRing(r, sx, sy, R, pulse ? C.white : s.key ? C.yellow : C.red, 1);
    }
    if (situationRing(w.id)) tellRing(r, px, py, (70 - 30 * k) * ZOOM, pulse ? C.white : C.red, 0.35 + 0.3 * k);
  }

  // Pociski wrogów: nad wszystkim, co rysuje gracz (ataki, efekty, liczby obrażeń, przyciemnienie ultimate, wydarzenie, pogoda;
  // 0.62, playtest: ginęły w meteorach, wybuchach i kościach). Najpierw poświaty (pełne efekty, do 600 pocisków), potem
  // krótkie ślady (drawTrail, do 700) pod wszystkimi kulami i na końcu kule (bulletBody: jasna obwódka widoczna na ciemnym
  // tle lochu i Pustki, ciemna tarcza odcinająca od jasnych efektów, biały rdzeń). Wrogie pociski są okrągłe, gracza wydłużone.
  if (fancy && run.bullets.count < 600) {
    lit(g, (glow) => {
      for (const b of run.bullets.items) if (vis(b.x, b.y)) glow(X(b.x), Y(b.y), b.radius * ZOOM + 8, BULLET_GLOW[b.sprite] ?? C.red, 0.55);
    });
  }
  if (run.bullets.count < 700) for (const b of run.bullets.items) {
    if (!vis(b.x, b.y)) continue;
    const len = Math.min(3, Math.round(Math.hypot(b.vx, b.vy) / 20));
    if (len) drawTrail(g, b.sprite, dirOf(b.vx, b.vy), len, X(b.x), Y(b.y), res);
  }
  for (const b of run.bullets.items) if (vis(b.x, b.y)) stamp(g, bulletBody(b.sprite, b.radius * ZOOM, run.bulletOutline, res), X(b.x), Y(b.y), res);
  // Rdzeń trafienia (BAL.playerBulletR) nad pociskami, gdy któryś jest blisko — wiadomo, jak blisko można go minąć.
  if (run.outcome !== 'dead' && run.bullets.items.some((b) => (b.x - p.x) ** 2 + (b.y - p.y) ** 2 < CORE_SHOW * CORE_SHOW)) {
    r.withAlpha(0.85, () => { r.rect(px - 1.5, py - 1.5, 3, 3, C.black); r.rect(px - 0.5, py - 0.5, 1, 1, C.white); });
  }

  // Znacznik gracza w tłumie (0.62 runda 2, playtest: przy 150+ wrogach i pociskach bohater ginął): złota strzałka nad głową,
  // nad pociskami wrogów; pojawia się płynnie z liczbą wrogów albo przygaszaniem ataków (tłum pocisków, boss).
  if (run.playerMarker && run.outcome !== 'dead' && crowdK > 0) {
    const ay = py - 17 + Math.round(Math.sin(run.time * 5) * 1.5);
    r.withAlpha(crowdK, () => {
      // Trójkąt ostrzem w dół: złote rzędy 7, 5, 3, 1 px w czarnej obwódce (rząd szerszy o 1 px z każdej strony).
      r.rect(px - 4.5, ay - 1, 9, 1, C.black);
      for (let i = 0; i < 5; i++) r.rect(px - 4.5 + i, ay + i, 9 - i * 2, 1, C.black);
      for (let i = 0; i < 4; i++) r.rect(px - 3.5 + i, ay + i, 7 - i * 2, 1, i ? C.gold : C.yellow);
    });
  }
  // Rytuał w toku: żółty krąg pod żywymi przywoływaczami (cel priorytetowy).
  const sa = run.sitActive;
  if (sa?.keysLeft) for (const e of run.enemies.items) if (!e.dead && e.sit === sa.uid && e.def.behavior === 'summoner') r.circle(X(e.x), Y(e.y), 10 * ZOOM, C.yellow);
  if (fancy) g.drawImage(getVignette(), 0, 0, VW, VH);

  // Znaczniki poza ekranem na krawędzi w stronę celu: dobre skrzynie (Rzadki+ albo super-bonus) i cel zadania.
  const marker = (x: number, y: number, col: number) => {
    const dx = X(x) - px, dy = Y(y) - py;
    const k = Math.min((VW / 2 - 12) / Math.max(1, Math.abs(dx)), (VH / 2 - 12) / Math.max(1, Math.abs(dy)));
    const mx = Math.round(px + dx * k), my = Math.round(py + dy * k);
    r.circle(mx, my, 5, C.black, true);
    r.circle(mx, my, 4, col, true);
    if (run.blink(30, 15)) r.rect(mx - 1, my - 1, 2, 2, C.white);
  };
  for (const it of run.pickups.items) {
    if (!it.item || vis(it.x, it.y) || (it.item.rarity < 2 && !it.item.super)) continue;
    marker(it.x, it.y, itemColor(it.item));
  }
  const goal = taskTarget(run);
  if (goal && !vis(goal.x, goal.y)) marker(goal.x, goal.y, C.cyan);

  // Celownik.
  const ax = X(run.aimX), ay = Y(run.aimY);
  for (const [dx, dy, w, h] of [[-5, 0, 3, 1], [3, 0, 3, 1], [0, -5, 1, 3], [0, 3, 1, 3]]) {
    r.rect(ax + dx - 1, ay + dy - 1, w + 2, h + 2, C.black);
    r.rect(ax + dx, ay + dy, w, h, C.white);
  }
}

/**
 * Sieć (E Kestry, Sidła; kolory jak na ikonie ab_k_net): rozwija się przy rzucie, ukośne oczka ze sznurka przycięte do koła, węzły na skrzyżowaniach,
 * grubsza lina na obwodzie z obciążnikami; cień pod spodem i wygaszenie pod koniec.
 */
function drawNet(r: Renderer, x: number, y: number, R0: number, t: number, life: number): void {
  const open = 1 - (1 - Math.min(1, t / 0.18)) ** 3, R = R0 * (0.35 + 0.65 * open);
  const a = Math.min(1, (life - t) / 0.3, 0.25 + open);
  r.withAlpha(a, () => {
    r.withAlpha(0.22, () => r.circle(x, y + 2, R, C.black, true));
    r.withAlpha(0.1, () => r.circle(x, y, R, C.lgray, true));
    // Dwie rodziny ukośnych linek (±35°): cięciwy koła w stałych odstępach.
    const sp = Math.max(6, R / 3.2), dirs = [0.6, -0.6].map((q) => [Math.cos(q), Math.sin(q)] as const);
    for (const [dx, dy] of dirs) {
      const nx = -dy, ny = dx;
      for (let k = -R + sp / 2; k < R; k += sp) {
        const h = Math.sqrt(Math.max(0, R * R - k * k)) * 0.96, cx = x + nx * k, cy = y + ny * k;
        r.line(cx - dx * h, cy - dy * h, cx + dx * h, cy + dy * h, C.slate, 2);
        r.line(cx - dx * h, cy - dy * h, cx + dx * h, cy + dy * h, C.lgray, 1);
      }
    }
    // Węzły: przecięcia linek wewnątrz koła.
    const [[ax, ay], [bx, by]] = dirs, det = (-ay) * bx - ax * (-by);
    for (let i = -R + sp / 2; i < R; i += sp) {
      for (let j = -R + sp / 2; j < R; j += sp) {
        // Punkt P - c spełnia n1·P = i, n2·P = j (n = prostopadła do kierunku).
        const px = (i * bx - ax * j) / det, py = ((-ay) * j - (-by) * i) / det;
        if (px * px + py * py > R * R * 0.85) continue;
        r.rect(x + px - 1, y + py - 1, 2, 2, C.slate);
        r.rect(x + px - 0.5, y + py - 1, 1, 1, C.white);
      }
    }
    // Lina na obwodzie i obciążniki.
    r.circle(x, y, R + 0.5, C.slate);
    r.circle(x, y, R - 0.5, C.lavender);
    for (let k = 0; k < 8; k++) {
      const q = (k / 8) * Math.PI * 2 + 0.2, wx = x + Math.cos(q) * R, wy = y + Math.sin(q) * R;
      r.rect(wx - 1.5, wy - 1.5, 3, 3, C.dgray);
      r.rect(wx - 1.5, wy - 1.5, 1.5, 1, C.lgray);
    }
  });
}

/**
 * Wróg zaraz strzeli albo elita użyje zdolności: samo miganie na biało wygląda jak trafiony wróg, więc dostaje znak nad głową.
 * Czekający na wolne miejsce w limicie pocisków (shootT ≤ 0) znaku nie mają, bo stałby nad połową tłumu.
 */
function firesSoon(run: Run, e: Enemy): boolean {
  const sh = e.def.shoot, A = BAL.eliteAbility, d2 = (r: number) => (e.x - run.player.x) ** 2 + (e.y - run.player.y) ** 2 < r * r;
  if (e.hidden || e.stunT > 0) return false;
  if (sh?.windup && e.shootT > 0 && e.shootT < sh.windup && d2(sh.range)) return true;
  return !!e.elite && e.def.behavior !== 'warden' && e.def.behavior !== 'flee' && e.abilT > 0 && e.abilT < A.windup && d2(A.range);
}

/** Zachowania wrogów z zapowiedzią ataku w drawTell (bossowie mają własną w drawBossTell). */
const TELL_KINDS = new Set(['charger', 'orbiter', 'warden', 'leaper', 'burrow', 'flamer', 'sniper']);
/** Wrogowie do narysowania w tej klatce i ci z nich, którzy mogą mieć zapowiedź ataku. */
const seenQ: Enemy[] = [], tellQ: Enemy[] = [];

/** Krycie wypełnień zapowiedzi: duży obszar, odliczanie, zaraz trafi. */
const FILL_FAINT = 0.12, FILL_WAIT = 0.25, FILL_SOON = 0.45;

/**
 * Wypełnienia zapowiedzi z jednej klatki: jedna ścieżka na kolor i krycie, malowana raz. Pięć kręgów w tym samym miejscu
 * wygląda jak jeden, a nie składa się w pełną plamę. Wszystkie kształty w tym samym kierunku (reguła nonzero: suma, bez dziur).
 */
class TellAreas {
  private fills: { col: number; a: number; path: Path2D }[] = [];

  private path(col: number, a: number): Path2D {
    let f = this.fills.find((o) => o.col === col && o.a === a);
    if (!f) this.fills.push(f = { col, a, path: new Path2D() });
    return f.path;
  }

  circle(x: number, y: number, R: number, col: number, a: number): void {
    this.oval(x, y, R, R, col, a);
  }

  oval(x: number, y: number, rx: number, ry: number, col: number, a: number): void {
    const p = this.path(col, a);
    p.moveTo(x + Math.max(0, rx), y);
    p.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2);
  }

  fan(x: number, y: number, R: number, a0: number, a1: number, col: number, a: number): void {
    const p = this.path(col, a);
    p.moveTo(x, y);
    p.arc(x, y, R, a0, a1);
    p.closePath();
  }

  /** Pas o szerokości `w` od punktu do punktu. */
  lane(x0: number, y0: number, x1: number, y1: number, w: number, col: number, a: number): void {
    const p = this.path(col, a), d = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (-(y1 - y0) / d) * (w / 2), ny = ((x1 - x0) / d) * (w / 2);
    p.moveTo(x0 - nx, y0 - ny);
    p.lineTo(x1 - nx, y1 - ny);
    p.lineTo(x1 + nx, y1 + ny);
    p.lineTo(x0 + nx, y0 + ny);
    p.closePath();
  }

  /** Najpierw przyciemnienia (czerń), na nich kolory. */
  paint(r: Renderer): void {
    for (const dark of [true, false]) for (const f of this.fills) {
      if ((f.col === C.black) !== dark) continue;
      r.g.fillStyle = PAL[f.col];
      r.withAlpha(f.a, () => r.g.fill(f.path));
    }
  }
}

/** Krąg uderzenia z ziemi: kolor, promień i postęp odliczania (0..1). */
function strikeLook(s: Run['strikes'][number]): { col: number; R: number; k: number } {
  return {
    col: s.foe ? C.orange : C.cyan,
    R: (s.r ?? BAL.levelEvents.stormR) * ZOOM,
    k: Math.max(0, 1 - s.t / (s.seed ? BAL.biomeEnemies.mortarDelay : BAL.levelEvents.stormWarn)),
  };
}

/**
 * Linia zapowiedzi z ciemnym podkładem (szerszym o 2 px, alfa BAL.readability.tellBack): odcina ją od jasnych efektów
 * gracza, liczb i pomarańczowego podłoża, tak jak obwódka pocisków wrogów.
 */
function tellLine(r: Renderer, x0: number, y0: number, x1: number, y1: number, col: number, w: number, a: number): void {
  r.withAlpha(a * BAL.readability.tellBack, () => r.line(x0, y0, x1, y1, C.black, w + 2));
  r.withAlpha(a, () => r.line(x0, y0, x1, y1, col, w));
}

/**
 * Okrąg zapowiedzi z ciemnymi okręgami tuż wewnątrz i na zewnątrz. `soon` (zaraz trafi): dwa razy grubszy, do środka,
 * bo w gęstym tłumie wypełnienie chowa się pod wrogami i zostaje sam obrys.
 */
function tellRing(r: Renderer, x: number, y: number, R: number, col: number, a: number, soon = false): void {
  const w = soon ? 2 : 1;
  r.withAlpha(a * BAL.readability.tellBack, () => { r.circle(x, y, R + 1, C.black); r.circle(x, y, Math.max(1, R - w), C.black); });
  r.withAlpha(a, () => { for (let i = 0; i < w; i++) r.circle(x, y, Math.max(1, R - i), col); });
}

/** Elipsa zapowiedzi (miejsce lądowania): linia 1 px z ciemną obwódką po obu stronach. */
function tellOval(r: Renderer, x: number, y: number, rx: number, ry: number, col: number, a: number): void {
  r.withAlpha(a * BAL.readability.tellBack, () => { r.ellipse(x, y, rx + 1, ry + 1, C.black, 1); r.ellipse(x, y, Math.max(1, rx - 1), Math.max(1, ry - 1), C.black, 1); });
  r.withAlpha(a, () => r.ellipse(x, y, rx, ry, col, 1));
}

/**
 * Zapowiedzi ataków wrogów biomów (0.30): linia szarży (Dzik), cień lądowania (Ropucha), zmarszczki i bulgotanie
 * pod ziemią (Topielec), stożek płomienia (Salamandra), linia celownika (Skorpion), linia cięcia (Odbicie);
 * pas szarży elity, zasięg wybuchu Kamikaze i wykrzyknik przed salwą.
 * Dwa przebiegi: z `areas` tylko zgłasza wypełnienia (na ziemi, pod postaciami), bez niego rysuje obrysy, linie i znaki
 * w warstwie nad efektami gracza. Nowa zapowiedź: wypełnienie zawsze przez `areas`. Czerwień = obszar trafienia.
 */
function drawTell(r: Renderer, run: Run, e: Enemy, ex: number, ey: number, areas?: TellAreas): void {
  const B = BAL.biomeEnemies;
  // Wykrzyknik nad głową (u elit nad paskiem życia i ikoną cechy).
  if (!areas && firesSoon(run, e)) drawSprite(r.g, 'tellmark', ex, ey - e.radius * ZOOM * e.scale - (e.elite ? 17 : 7));
  if (e.dashT > 0 && !e.boss && !TELL_KINDS.has(e.def.behavior)) {
    if (e.def.behavior === 'kamikaze') {
      // Lont Kamikaze (także elitarnego, nie szarżuje): krąg wybuchu wypełnia się do końca lontu.
      const N = BAL.newEnemies, R = N.kamikazeR * ZOOM, k = 1 - e.dashT / N.kamikazeFuse, soon = e.dashT < STRIKE_SOON;
      if (areas) areas.circle(ex, ey, R * k, C.red, soon ? FILL_SOON : FILL_WAIT);
      else tellRing(r, ex, ey, R, C.red, 0.9, soon);
    } else if (e.elite) {
      // Szarża elity wręcz: pas szerokości wroga na całą drogę, linia dorasta do końca w chwili startu.
      if (e.dashT <= ELITE_CHARGE.move) return;
      const L = ELITE_CHARGE.move * ZOOM, k = 1 - (e.dashT - ELITE_CHARGE.move) / (ELITE_CHARGE.total - ELITE_CHARGE.move), q = L * Math.min(1, k + 0.15);
      const w = e.radius * ZOOM, sp = Math.hypot(e.dvx, e.dvy) || 1, nx = (-e.dvy / sp) * w, ny = (e.dvx / sp) * w;
      if (areas) { areas.lane(ex, ey, ex + e.dvx * L, ey + e.dvy * L, w * 2, C.red, FILL_WAIT); return; }
      // Krawędzie pasa nad postaciami: w tłumie wypełnienie ginie pod wrogami, a szerokość szarży musi być widoczna.
      for (const d of [-1, 1]) tellLine(r, ex + nx * d, ey + ny * d, ex + nx * d + e.dvx * L, ey + ny * d + e.dvy * L, C.red, 1, 0.5);
      tellLine(r, ex, ey, ex + e.dvx * q, ey + e.dvy * q, C.red, 2, 0.85);
    }
    return;
  }
  switch (e.def.behavior) {
    case 'charger':
    case 'orbiter': {
      const warn = e.def.behavior === 'charger' ? B.chargeTime : B.orbitTime;
      if (e.dashT <= warn) return;
      const sp = Math.hypot(e.dvx, e.dvy) || 1, L = (e.def.behavior === 'charger' ? B.chargeSpeed * B.chargeTime : sp * B.orbitTime) * ZOOM;
      const ux = e.dvx / sp, uy = e.dvy / sp, k = 1 - (e.dashT - warn) / (e.def.behavior === 'charger' ? B.chargeWarn : B.orbitWarn);
      if (areas) areas.lane(ex, ey, ex + ux * L, ey + uy * L, 6, C.red, FILL_WAIT);
      else tellLine(r, ex, ey, ex + ux * L * Math.min(1, k + 0.15), ey + uy * L * Math.min(1, k + 0.15), C.red, 2, 0.85);
      return;
    }
    case 'warden': {
      // Minibossowie: linia szarży albo cień i krąg lądowania skoku Matrony (zapowiedź 0,6 s przed ruchem).
      if (e.dashT <= 0.5) {
        if (!areas && e.def.id === 'toadqueen' && e.dashT > 0) tellOval(r, ex + (e.tx - e.x) * ZOOM, ey + (e.ty - e.y) * ZOOM + 2, 14 * ZOOM, 6 * ZOOM, C.red, 0.6);
        return;
      }
      if (e.def.id === 'toadqueen') {
        const tx = ex + (e.tx - e.x) * ZOOM, ty = ey + (e.ty - e.y) * ZOOM;
        if (!areas) tellOval(r, tx, ty + 2, 14 * ZOOM, 6 * ZOOM, C.red, 0.85);
        return;
      }
      const L = 0.5 * ZOOM;
      if (areas) areas.lane(ex, ey, ex + e.dvx * L, ey + e.dvy * L, 8, C.red, FILL_WAIT);
      else tellLine(r, ex, ey, ex + e.dvx * L, ey + e.dvy * L, C.red, 2, 0.85);
      return;
    }
    case 'leaper': {
      if (e.dashT <= 0) return;
      const k = 1 - e.dashT / B.leapTime, tx = ex + (e.tx - e.x) * ZOOM, ty = ey + (e.ty - e.y) * ZOOM, R = (5 + 6 * k) * ZOOM;
      if (areas) areas.oval(tx, ty + 2, R, R * 0.45, C.black, BAL.readability.tellShade);
      else tellOval(r, tx, ty + 2, R + 1, (R + 1) * 0.45, C.red, 0.8);
      return;
    }
    case 'burrow': {
      if (!e.hidden) return;
      if (areas) {
        if (e.phase === 2) areas.circle(ex, ey, B.burrowR * ZOOM, C.red, e.actT < STRIKE_SOON ? FILL_SOON : FILL_WAIT);
        return;
      }
      // Zmarszczki płynące z Topielcem; przed wynurzeniem czerwony krąg ugryzienia i bąble.
      const t = run.totalTime * 3 + e.uid;
      for (let k = 0; k < 2; k++) {
        const q = (t + k * 0.5) % 1, R = (3 + q * 8) * ZOOM;
        r.withAlpha(0.6 * (1 - q), () => r.ellipse(ex, ey + 2, R, R * 0.45, C.cyan));
      }
      if (e.phase === 2) {
        const R = B.burrowR * ZOOM;
        tellRing(r, ex, ey, R, C.red, 0.9, e.actT < STRIKE_SOON);
        for (let i = 0; i < 3; i++) r.rect(ex + Math.sin(t * 2 + i * 2) * R * 0.5, ey + Math.cos(t * 3 + i) * R * 0.3, 2, 2, C.lgray);
      }
      return;
    }
    case 'flamer': {
      if (e.dashT <= 0) return;
      const L = 60 * ZOOM, a0 = e.shootA - B.flameCone, a1 = e.shootA + B.flameCone;
      if (areas) {
        areas.fan(ex, ey, L, a0, a1, C.black, BAL.readability.tellShade);
        areas.fan(ex, ey, L, a0, a1, C.orange, e.dashT < STRIKE_SOON ? FILL_SOON : FILL_WAIT);
        return;
      }
      tellLine(r, ex, ey, ex + Math.cos(a0) * L, ey + Math.sin(a0) * L, C.red, 1, 0.85);
      tellLine(r, ex, ey, ex + Math.cos(a1) * L, ey + Math.sin(a1) * L, C.red, 1, 0.85);
      return;
    }
    case 'sniper': {
      if (areas || e.dashT <= 0) return;
      const ux = Math.cos(e.shootA), uy = Math.sin(e.shootA), d = Math.hypot(run.player.x - e.x, run.player.y - e.y) * ZOOM;
      if (e.dashT > B.snipeAim * 0.4) {
        // Celuje i śledzi gracza (uskok jeszcze nic nie daje): cienka przerywana linia tylko do gracza. Pełna i długa jak przy
        // strzale robiła z kilku Skorpionów pajęczynę, w której nie było widać, który zaraz strzeli.
        const g = r.g;
        r.withAlpha(0.7, () => {
          g.strokeStyle = PAL[C.salmon];
          g.lineWidth = 1;
          g.setLineDash([4, 5]);
          g.beginPath();
          g.moveTo(ex, ey);
          g.lineTo(ex + ux * (d - 12), ey + uy * (d - 12));
          g.stroke();
          g.setLineDash([]);
        });
        return;
      }
      // Kąt zablokowany (zejść z linii): gruba czerwona linia do miejsca za graczem, dalej cienka.
      const L = 260 * ZOOM, near = Math.min(L, d + 40);
      r.withAlpha(0.5, () => r.line(ex + ux * near, ey + uy * near, ex + ux * L, ey + uy * L, C.red, 1));
      tellLine(r, ex, ey, ex + ux * near, ey + uy * near, C.red, 3, 1);
      // Celownik na linii w odległości gracza (0.63, weteran: zginął od Skorpiona, którego linii nie widział w efektach).
      tellRing(r, ex + ux * d, ey + uy * d, 7, C.red, 0.9);
      return;
    }
  }
}

/** Boss: kurczący się krąg przed nazwanym atakiem, zapowiedź rodzaju ataku (0.33) i linia szarży (unik ma być czytelny). `areas` jak w drawTell. */
function drawBossTell(r: Renderer, run: Run, e: Enemy, ex: number, ey: number, px: number, py: number, areas?: TellAreas): void {
  const p = run.player;
  if (!areas && e.actT > 0 && e.actT < 0.6) {
    const k = e.actT / 0.6, R = (e.radius * e.scale + 6 + 30 * k) * ZOOM;
    tellRing(r, ex, ey, R, C.yellow, 0.8 - 0.5 * k);
  }
  // Linia w gracza, rozszerzający się pierścień wokół bossa albo zaciskający się krąg pod graczem.
  if (e.actT > 0 && e.actT < BOSS_TELL) {
    const k = 1 - e.actT / BOSS_TELL, kind = BOSS_TELLS[bossStyle(run, e.phase)][e.phase][e.nextAlt], on = run.blink(8, 5) ? 0.9 : 0.5;
    if (kind === 'aim') {
      const a = Math.atan2(p.y - e.y, p.x - e.x), L = 220 * ZOOM;
      if (areas) areas.lane(ex, ey, ex + Math.cos(a) * L, ey + Math.sin(a) * L, 6, C.red, k > 0.5 ? FILL_SOON : FILL_WAIT);
      else tellLine(r, ex, ey, ex + Math.cos(a) * L * k, ey + Math.sin(a) * L * k, C.red, 2, on);
    } else if (kind === 'ring') {
      if (!areas) tellRing(r, ex, ey, (e.radius * e.scale + 10 + 70 * k) * ZOOM, C.red, on);
    } else if (kind === 'player') {
      const R = (90 - 60 * k) * ZOOM;
      if (areas) areas.circle(px, py, R, C.red, FILL_FAINT);
      else tellRing(r, px, py, R, C.red, on);
    }
  }
  if (!areas && e.dashT > 0.5) {
    const d = Math.hypot(e.dvx, e.dvy) || 1, L = 0.5 * d * ZOOM;
    tellLine(r, ex, ey, ex + (e.dvx / d) * L, ey + (e.dvy / d) * L, C.red, 3, run.blink(6, 3) ? 0.8 : 0.45);
  }
}

/**
 * Animacja bohatera tylko do rysowania (bez wpływu na symulację, czas z `run.time`, więc staje w pauzie):
 * przysiad i wyprost po użyciu umiejętności, powidoki uniku, kurz spod stóp w biegu i oddech w miejscu.
 */
interface HeroAnim {
  t: number;
  /** Czas od ostatniego użycia umiejętności (s); duża liczba = dawno. */
  cast: number;
  cds: Record<string, number>;
  ultT: number;
  trail: { x: number; y: number; frame: number; flip: boolean; life: number }[];
  dust: { x: number; y: number; life: number }[];
  trailAcc: number;
  dustAcc: number;
}
const heroAnims = new WeakMap<Run, HeroAnim>();
const TRAIL_LIFE = 0.22, DUST_LIFE = 0.4, CAST_T = 0.22;

function heroAnim(run: Run): HeroAnim {
  let a = heroAnims.get(run);
  if (!a) { a = { t: run.time, cast: 9, cds: {}, ultT: 0, trail: [], dust: [], trailAcc: 0, dustAcc: 0 }; heroAnims.set(run, a); }
  const dt = Math.max(0, Math.min(0.1, run.time - a.t));
  a.t = run.time;
  a.cast += dt;
  const p = run.player;
  // Użycie umiejętności: odnowienie Q/E skoczyło w górę albo ultimate właśnie się włączył.
  for (const sl of ['q', 'e'] as const) {
    const cd = run.abilities[sl].cd;
    if (cd > (a.cds[sl] ?? 0) + 0.05) a.cast = 0;
    a.cds[sl] = cd;
  }
  const ut = run.abilities.ult.activeT;
  if (ut > a.ultT + 0.05) a.cast = 0;
  a.ultT = ut;
  for (const t of a.trail) t.life -= dt;
  for (const d of a.dust) d.life -= dt;
  a.trail = a.trail.filter((t) => t.life > 0);
  a.dust = a.dust.filter((d) => d.life > 0);
  if (dt > 0 && p.dashT > 0) {
    a.trailAcc += dt;
    if (a.trailAcc >= 0.035) { a.trailAcc = 0; a.trail.push({ x: p.x, y: p.y, frame: animFrame(run.heroSprite, run.step, 0), flip: p.fx < 0, life: TRAIL_LIFE }); }
  }
  if (dt > 0 && p.moving && p.dashT <= 0) {
    a.dustAcc += dt;
    if (a.dustAcc >= 0.2) { a.dustAcc = 0; a.dust.push({ x: p.x + (p.fx < 0 ? 3 : -3) / ZOOM, y: p.y + 9 / ZOOM, life: DUST_LIFE }); }
  }
  return a;
}

/** Ściśnięcie sprite'a: po umiejętności przysiad i wyprost, w miejscu powolny oddech. */
function heroSquash(run: Run, a: HeroAnim, moving: boolean): readonly [number, number] | undefined {
  if (a.cast < CAST_T) {
    const k = a.cast / CAST_T;
    return k < 0.4 ? [1.12, 0.88] : [0.94 + 0.06 * k, 1.08 - 0.08 * k];
  }
  if (!moving) return [1, 1 + Math.sin(run.time * 2.6) * 0.03];
  return undefined;
}
