import { RELIC_BY_ID } from '../data/relics';
import { W, H, SW, OX, VIEW_W, VIEW_H, type Renderer } from '../core/renderer';
import { itemColor } from '../data/items';
import { ELEMENTS, WEAPON_ELEMENT } from '../data/elements';
import { C, PAL } from '../core/palette';
import type { MapObject, MapObjectKind } from '../systems/events';
import { drawText, textWidth } from '../core/font';
import { tr } from '../core/i18n';
import { drawSprite } from '../gfx/sprites';
import type { AbilitySlot } from '../data/heroes';
import { BAL } from '../data/balance';
import { fmt, fmtTime, hpText } from '../util/format';
import type { LoopStats } from '../core/loop';
import { actionKey, abilitySlotPos, ABILITY_SLOT, TOUCH_PAUSE, TOUCH_MENU, touchMenuPos, touchColumn, STICK_R, hudScale, type Input } from '../core/input';
import type { Run } from '../game/run';
import { powerOn, resFrac } from '../systems/resource';
import { taskStatus } from '../systems/tasks';
import { LEVEL_EVENTS, comboGoldMul } from '../systems/levelevents';
import { powerCd } from '../systems/powers';
import { BOSS_POWER_BY_ID } from '../data/enemies';
import { drawElemMark } from '../gfx/elemmark';
import { situationName, situationRing } from '../systems/situations';
import { UI, SMALL, OUT, tile, meter, iconSlot, cornerTag, approach } from './theme';
import { hintShowing } from './hints';
import { pointer } from './widgets';

/**
 * HUD „Duże wiersze” (tylko rysowanie; stan gry czyta z `Run`, własny stan animacji trzyma w `HudAnim`; kolory w ui/theme.ts).
 * Ten sam układ na telefonie i komputerze: u góry jeden pełny pasek (poziom i życie, cel, złoto), umiejętności zawsze w prawym
 * dolnym rogu, rząd broni w lewym. Życie jest też stale pod bohaterem (game/render.ts), bo tam patrzy gracz.
 */

/** Górny pasek: wysokość, koniec bloku życia (i najwęższy), szerokość bloku celu; bok gniazda broni. */
const STRIP = { h: 24, life: 172, lifeMin: 126, goal: 156, cell: 20 };
/** Cel ma co najmniej taką skalę: gdy brakuje miejsca (duży HUD na telefonie 16:9), zwęża się pasek życia, nie napis celu. */
const GOAL_MIN = 0.9;

const ABILITIES: AbilitySlot[] = ['q', 'e', 'dash', 'ult'];

/** Kolory pasków zasobów bohaterów (płaskie). */
const RES_COL = { focus: C.green, fury: C.red, heat: C.orange, souls: C.pink, streak: C.lavender, faith: C.gold, rhythm: C.cyan } as const;
/** Czas rozbłysku gotowości umiejętności (s). */
const READY_FLASH = 0.45;

/** Stan animacji HUD-u dla jednego runu (wygładzone paski, błyski, krycie etykiet). */
interface HudAnim {
  last: number;
  hp: number;
  hpTrail: number;
  trailHold: number;
  /** Błysk paska życia po trafieniu i ostatnia utrata (liczba przy pasku). */
  hitFlash: number;
  hitT: number;
  hitAmt: number;
  hpAbs: number;
  xp: number;
  level: number;
  levelFlash: number;
  gold: number;
  /** Wyświetlane złoto: dolicza się płynnie do `run.gold` (spadki od razu). */
  goldShown: number;
  goldFlash: number;
  ready: Record<AbilitySlot, boolean>;
  readyFlash: Record<AbilitySlot, number>;
}
const anims = new WeakMap<Run, HudAnim>();

function abilityReady(run: Run, sl: AbilitySlot): boolean {
  return sl === 'ult' ? run.ultCharge >= run.ultNeed() : run.abilities[sl].cd <= 0;
}

function animFor(run: Run): HudAnim {
  let a = anims.get(run);
  if (!a) {
    const hp = Math.max(0, run.player.hp / run.stats.maxHp);
    a = {
      last: performance.now(), hp, hpTrail: hp, trailHold: 0, hitFlash: 0, hitT: 0, hitAmt: 0, hpAbs: run.player.hp, xp: run.xp / run.xpNext, level: run.level, levelFlash: 0,
      gold: run.gold, goldShown: run.gold, goldFlash: 0,
      ready: { q: abilityReady(run, 'q'), e: abilityReady(run, 'e'), dash: abilityReady(run, 'dash'), ult: abilityReady(run, 'ult') },
      readyFlash: { q: 0, e: 0, dash: 0, ult: 0 },
    };
    anims.set(run, a);
  }
  return a;
}

/** Aktualizuje animacje HUD-u (czas z zegara przeglądarki — HUD nie wpływa na symulację). */
function tickAnim(run: Run, a: HudAnim): void {
  const now = performance.now(), dt = Math.min(0.1, (now - a.last) / 1000);
  a.last = now;
  const hp = Math.max(0, run.player.hp / run.stats.maxHp);
  // Życie: przy trafieniu pasek błyska, jasny ślad utraconej części zostaje na chwilę i szybko się zwija,
  // a obok paska pojawia się utracona liczba (sumowana przy serii trafień). Pełne życie po spadku = mniejsze maks. HP
  // po zmianie ekwipunku, nie oberwanie.
  if (run.player.hp < a.hpAbs - 0.5 && hp < 1) {
    const lost = a.hpAbs - run.player.hp;
    a.hitAmt = a.hitT > 0 ? a.hitAmt + lost : lost;
    a.hitT = 0.9; a.hitFlash = 0.18;
    a.hpTrail = Math.max(a.hpTrail, a.hp); a.trailHold = 0.22;
  }
  a.hpAbs = run.player.hp;
  a.hitT = Math.max(0, a.hitT - dt);
  a.hitFlash = Math.max(0, a.hitFlash - dt);
  a.hp = approach(a.hp, hp, dt, 25);
  if (a.trailHold > 0) a.trailHold -= dt;
  else a.hpTrail = approach(a.hpTrail, a.hp, dt, 9);
  if (a.hpTrail < a.hp) a.hpTrail = a.hp;
  // Doświadczenie: przy awansie pasek zaczyna od zera, a poziom krótko błyska.
  if (run.level !== a.level) { a.level = run.level; a.levelFlash = 0.8; a.xp = 0; }
  a.xp = approach(a.xp, Math.min(1, run.xp / run.xpNext), dt, 10);
  a.levelFlash = Math.max(0, a.levelFlash - dt);
  // Złoto: krótki błysk licznika przy zdobyciu.
  if (run.gold > a.gold) a.goldFlash = 0.45;
  a.gold = run.gold;
  a.goldShown = run.gold <= a.goldShown ? run.gold : a.goldShown + Math.max(1, (run.gold - a.goldShown) * Math.min(1, dt * 8));
  if (a.goldShown > run.gold) a.goldShown = run.gold;
  a.goldFlash = Math.max(0, a.goldFlash - dt);
  // Gotowość umiejętności: jeden krótki rozbłysk przy przejściu w stan gotowy.
  for (const sl of ABILITIES) {
    const ready = abilityReady(run, sl);
    if (ready && !a.ready[sl]) a.readyFlash[sl] = READY_FLASH;
    a.ready[sl] = ready;
    a.readyFlash[sl] = Math.max(0, a.readyFlash[sl] - dt);
  }
}

/** Zasięg minimapy w jednostkach świata (połowa szerokości / wysokości). */
const MAP_RX = 300, MAP_RY = 190;

/**
 * Minimapa: tylko to, co ważne — zwykli wrogowie (przygaszone kropki), elity (pomarańczowe z obwódką), boss (różowy,
 * największy), cele i obiekty mapy (kwadraty z ciemną obwódką), skrzynie w kolorze jakości, gracz jako biały krzyżyk.
 */
function drawMinimap(r: Renderer, run: Run, x: number, y: number, w: number, h: number): void {
  const p = run.player, g = r.g;
  // Prawie kryjące tło: świat (kamienie, kryształy) nie prześwituje i nie myli się ze znacznikami.
  tile(r, x, y, w, h, undefined, 0.88);
  const sx = (w / 2 - 2) / MAP_RX, sy = (h / 2 - 2) / MAP_RY;
  const cx = x + w / 2, cy = y + h / 2;
  // Granice wnętrza minimapy (rzutowanie świat → mapa liczone w miejscu, bez krotek na klatkę).
  const x0 = x + 2, y0 = y + 2, x1 = x + w - 2, y1 = y + h - 2;
  // Kształty znaczników (nie tylko kolor): kwadrat, romb, kółko; ciemna obwódka na jasnym tle.
  const mark = (wx: number, wy: number, s: number, col: number, shape: 'sq' | 'dia' | 'dot') => {
    const mx = cx + (wx - p.x) * sx, my = cy + (wy - p.y) * sy;
    if (mx < x0 || my < y0 || mx > x1 || my > y1) return;
    if (shape === 'sq') { r.rect(mx - s / 2 - 0.5, my - s / 2 - 0.5, s + 1, s + 1, C.black); r.rect(mx - s / 2, my - s / 2, s, s, col); return; }
    g.beginPath();
    if (shape === 'dia') { const k = s / 2 + 0.6; g.moveTo(mx, my - k); g.lineTo(mx + k, my); g.lineTo(mx, my + k); g.lineTo(mx - k, my); g.closePath(); }
    else g.arc(mx, my, s / 2 + 0.3, 0, Math.PI * 2);
    g.fillStyle = PAL[col]; g.strokeStyle = PAL[C.black]; g.lineWidth = 0.6;
    g.stroke(); g.fill();
  };
  // Widok ekranu: same narożniki zamiast pełnej ramki.
  const vw = VIEW_W * sx, vh = VIEW_H * sy, vx = cx - vw / 2, vy = cy - vh / 2, L = 3;
  r.withAlpha(0.45, () => {
    for (const [ox, oy, dx, dy] of [[vx, vy, 1, 1], [vx + vw, vy, -1, 1], [vx, vy + vh, 1, -1], [vx + vw, vy + vh, -1, -1]] as const) {
      r.rect(dx > 0 ? ox : ox - L, oy - (dy > 0 ? 0 : UI.line), L, UI.line, C.lavender);
      r.rect(ox - (dx > 0 ? 0 : UI.line), dy > 0 ? oy : oy - L, UI.line, L, C.lavender);
    }
  });
  // Zwykli wrogowie: jedna ścieżka i jedno fill na klatkę (do ~1000 kropek), zaokrąglenie jak Renderer.rect w UI.
  r.withAlpha(0.7, () => {
    g.fillStyle = PAL[C.red];
    g.beginPath();
    for (const e of run.enemies.items) {
      if (e.dead || e.boss || e.elite) continue;
      const mx = cx + (e.x - p.x) * sx, my = cy + (e.y - p.y) * sy;
      if (mx < x0 || my < y0 || mx > x1 || my > y1) continue;
      g.rect(Math.round(mx - 0.5), Math.round(my - 0.5), 1, 1);
    }
    g.fill();
  });
  for (const e of run.enemies.items) if (!e.dead && e.elite && !e.boss) mark(e.x, e.y, 2, C.orange, 'sq');
  for (const it of run.pickups.items) if (it.item) mark(it.x, it.y, 2, itemColor(it.item), 'sq');
  // Obiekty mapy: kapliczki, portale; miecz w kamieniu dopiero z bliska (to sekret).
  for (const o of run.mapObjects) {
    if (o.kind === 'sword' && (o.x - p.x) ** 2 + (o.y - p.y) ** 2 > 250 * 250) continue;
    const col = o.kind === 'shrine' || o.kind === 'fountain' ? C.cyan : o.kind === 'portal' || o.kind === 'stairs' ? C.pink : o.kind === 'exit' ? C.lime : o.kind === 'barrow' ? C.gold : C.yellow;
    mark(o.x, o.y, 2.5, col, 'dot');
  }
  if (run.task) mark(run.task.x, run.task.y, 2.5, C.cyan, 'dot');
  if (run.boss && !run.boss.dead) mark(run.boss.x, run.boss.y, 4, C.pink, 'dia');
  // Gracz: strzałka w kierunku patrzenia (biała z ciemną obwódką).
  const fl = Math.hypot(p.fx, p.fy) || 1, fx = p.fx / fl, fy = p.fy / fl;
  g.beginPath();
  g.moveTo(cx + fx * 3.2, cy + fy * 3.2);
  g.lineTo(cx - fx * 2 - fy * 2.2, cy - fy * 2 + fx * 2.2);
  g.lineTo(cx - fx * 1, cy - fy * 1);
  g.lineTo(cx - fx * 2 + fy * 2.2, cy - fy * 2 - fx * 2.2);
  g.closePath();
  g.fillStyle = PAL[C.white]; g.strokeStyle = PAL[C.black]; g.lineWidth = 0.8;
  g.stroke(); g.fill();
}

/** Nazwy sekretów mapy na strzałkach przy krawędzi ekranu. */
const SECRET_LABEL: Partial<Record<MapObjectKind, string>> = {
  fountain: 'Fontanna', mural: 'Runy', mushroom: 'Grzyby', stairs: 'Schody', barrow: 'Kurhan', grove: 'Gaj', sword: 'Miecz',
  // Portal powrotny z oczyszczonego lochu (0.62.1, weteran: ponad 100 s w pustym lochu bez wskazania wyjścia).
  exit: 'Portal home',
};
/** Pęknięta ściana pokazywana strzałką z takiej odległości (jednostki świata). */
const WALL_HINT_R = 400;
/** Odstęp strzałek od krawędzi ekranu (poziomo, pionowo): poza paskiem, minimapą i slotami. */
const ARROW_MX = 26, ARROW_MY = 56;

/**
 * Wysokość komunikatów nad dolnymi blokami HUD-u (komunikat ekranu gry w ui/game-screen.ts, podpowiedź joysticka).
 * Przy większym HUD-zie urośnięte gniazda zajmują dół, więc komunikat stoi nad napisami strzałek sekretów przy dolnej
 * krawędzi (te sięgają do H − ARROW_MY·k − 17).
 */
export function messageY(): number {
  const k = hudScale();
  return k > 1 ? H - ARROW_MY * k - 27 : H - 47;
}

/**
 * Strzałki przy krawędzi ekranu do sekretów poza widokiem: obiekty mapy (grzyby: najbliższy), biały jeleń
 * i najbliższa pęknięta ściana. Z nazwą i odległością.
 */
function drawSecretArrows(r: Renderer, run: Run, hk: number): void {
  // Samouczek: sekrety odciągałyby od kroku, a ich napis wchodził pod panel z zadaniem.
  if (run.scripted) return;
  // Świat na całą szerokość ekranu (SW), interfejs przesunięty o OX: współrzędne strzałek w układzie interfejsu.
  // Odstęp od krawędzi rośnie z rozmiarem HUD-u (`hk`), jak bloki w rogach.
  const p = run.player, k = SW / VIEW_W, mx = ARROW_MX * hk, my = ARROW_MY * hk;
  const targets: { x: number; y: number; label: string; col?: number }[] = [];
  let mush: MapObject | null = null;
  const d2 = (x: number, y: number) => (x - p.x) ** 2 + (y - p.y) ** 2;
  for (const o of run.mapObjects) {
    const lb = SECRET_LABEL[o.kind];
    if (!lb) continue;
    if (o.kind === 'mushroom') { if (!mush || d2(o.x, o.y) < d2(mush.x, mush.y)) mush = o; continue; }
    targets.push({ x: o.x, y: o.y, label: lb });
  }
  if (mush) targets.push({ x: mush.x, y: mush.y, label: 'Grzyby' });
  for (const e of run.enemies.items) if (!e.dead && e.def.id === 'stag') targets.push({ x: e.x, y: e.y, label: 'Jeleń' });
  let wall: { x: number; y: number } | null = null;
  for (const t of run.terrain) if (t.secret && t.hp > 0 && d2(t.x, t.y) < WALL_HINT_R ** 2 && (!wall || d2(t.x, t.y) < d2(wall.x, wall.y))) wall = t;
  if (wall) targets.push({ x: wall.x, y: wall.y, label: 'Ściana' });
  // Zapowiedź sytuacji z jednego kierunku: czerwona strzałka z nazwą.
  const sit = run.situation;
  if (sit && !situationRing(sit.id)) targets.push({ x: p.x + Math.cos(sit.a) * 400, y: p.y + Math.sin(sit.a) * 400, label: situationName(sit.id), col: C.red });
  for (const t of targets) {
    const sx = (t.x - run.camX) * k - OX, sy = (t.y - run.camY) * k;
    if (sx > -OX && sx < W + OX && sy > 0 && sy < H) continue;
    const cx = W / 2, cy = H / 2, dx = sx - cx, dy = sy - cy;
    const s = Math.min((W / 2 - mx) / Math.max(1e-6, Math.abs(dx)), (H / 2 - my) / Math.max(1e-6, Math.abs(dy)));
    let ax = cx + dx * s, ay = cy + dy * s;
    const a = Math.atan2(dy, dx);
    const text = t.col ? t.label : `${t.label} ${Math.round(Math.sqrt(d2(t.x, t.y)) / 10)}m`, tw = textWidth(text) + 8;
    const labelAt = (): [number, number] => [Math.max(tw / 2 + 2, Math.min(W - tw / 2 - 2, ax - Math.cos(a) * 16)), ay - Math.sin(a) * 12 - 4];
    // Strzałka z napisem omija bloki w górnych rogach (karta bohatera, synergie, liczniki, minimapa) i baner (0.62, playtest:
    // „Wall 37m” leżało na ikonach synergii): przesunięcie w bok albo w dół, które jest mniejsze.
    for (let it = 0; it < 3; it++) {
      const [lx, ly] = labelAt();
      const x0 = Math.min(ax - 8, lx - tw / 2), x1 = Math.max(ax + 8, lx + tw / 2), y0 = Math.min(ay - 8, ly - 2), y1 = Math.max(ay + 8, ly + 10);
      const R = [...TOP_RECTS, ...BANNER_RECT].find(([a0, b0, c0, d0]) => x0 < c0 && x1 > a0 && y0 < d0 && y1 > b0);
      if (!R) break;
      const down = R[3] + 2 - y0, side = ax < W / 2 ? R[2] + 4 - x0 : R[0] - 4 - x1;
      if (Math.abs(side) < down) ax += side;
      else ay = Math.min(H - my, ay + down);
    }
    const tri = (len: number, wid: number, col: number) => {
      r.g.fillStyle = PAL[col];
      r.g.beginPath();
      r.g.moveTo(ax + Math.cos(a) * len, ay + Math.sin(a) * len);
      r.g.lineTo(ax + Math.cos(a + 2.4) * wid, ay + Math.sin(a + 2.4) * wid);
      r.g.lineTo(ax + Math.cos(a - 2.4) * wid, ay + Math.sin(a - 2.4) * wid);
      r.g.fill();
    };
    tri(8, 6, C.black); tri(6.5, 4.5, t.col ?? C.pink);
    // Podpowiedź w grze stoi u góry (dotyk) albo nad umiejętnościami: na jej 6 s zostaje sama strzałka celu.
    if (hintShowing()) continue;
    const [lx, ly] = labelAt();
    // Płytka o 1 px wyższa: kreska nad Ś (Ściana) wystawała nad nią.
    tile(r, lx - tw / 2, ly - 2, tw, 12, undefined, 0.8);
    drawText(r.g, text, lx, ly - 1.5, t.col ?? C.pink, { align: 'center' });
  }
}

/** Lewa część paska: poziom, życie i pod nim cienki zasób (układ w skali 1 od lewego górnego rogu paska, `w` = koniec bloku). */
function drawLife(r: Renderer, run: Run, a: HudAnim, w: number): void {
  const g = r.g, p = run.player, st = run.stats, y = UI.xpH + 3, flash = a.levelFlash > 0;
  drawText(g, `LV ${run.level}`, 25, y + 0.5, flash ? C.white : UI.xp, { align: 'center', scale: 1.35 });
  const bx = 50, bw = w - bx - 4, low = p.hp / st.maxHp < 0.3;
  meter(r, bx, y - 0.5, bw, 14, a.hp, UI.life, a.hpTrail, UI.lifeTrail);
  if (a.hitFlash > 0 && !run.reduceFlash) r.withAlpha(a.hitFlash / 0.18 * 0.7, () => r.roundRect(bx, y - 0.5, bw, 14, 1, C.white));
  r.roundFrame(bx, y - 0.5, bw, 14, 1, run.healGlow > 0 ? C.lime : low ? C.yellow : C.lavender, 0.75);
  if (p.shield > 0) r.rect(bx + 1, y + 0.5, (bw - 2) * Math.min(1, p.shield / st.maxHp), 2, C.cyan);
  const hp = hpText(p.hp, st.maxHp, ' / ');
  drawText(g, hp, bx + bw / 2, y - 0.8, C.white, { align: 'center', scale: Math.min(1.2, (bw - 6) / textWidth(hp)), outline: C.black });
  const res = run.hero.resource, fr = resFrac(run), hot = res.kind === 'heat' && run.res > BAL.resource.heat.burnFrom;
  meter(r, bx, y + 15, bw, 4, fr, hot ? C.yellow : RES_COL[res.kind]);
}

/** Utracone HP (suma serii trafień): pod lewym końcem paska życia i pod wierszami `drawTimed`, żeby na nie nie wchodziło. */
function drawLost(r: Renderer, a: HudAnim, y: number): void {
  if (a.hitT <= 0) return;
  r.withAlpha(Math.min(1, a.hitT * 3), () => drawText(r.g, `-${fmt(Math.round(a.hitAmt))}`, 50, y + 3 - (0.9 - a.hitT) * 4, C.red, { scale: 1.2, outline: C.black }));
}

/** Rzeczy na czas pod paskiem, każda w swoim wierszu (Szał, premie, wydarzenie poziomu, kombo). Zwraca dolną krawędź i prawą. */
function drawTimed(r: Renderer, run: Run, x: number, y: number): [number, number] {
  const rows: { text: string; col: number }[] = [], ev = run.levelEvent;
  if (run.inBanner) rows.push({ text: `Banner +${Math.round(BAL.eliteTraits.bannerTaken * 100)}% dmg taken`, col: UI.threat });
  if (ev) rows.push({ text: `${LEVEL_EVENTS[ev.id].name} ${Math.ceil(ev.t)}s`, col: LEVEL_EVENTS[ev.id].color });
  if (powerOn(run)) rows.push({ text: 'Full Power', col: C.gold });
  if (run.rageT > 0) rows.push({ text: `Szał ${Math.ceil(run.rageT)}s`, col: C.salmon });
  if (Number.isFinite(run.flowT) && run.flowT > 0) rows.push({ text: `Flow ${Math.ceil(run.flowT)}s`, col: C.cyan });
  for (const b of run.buffs) if (Number.isFinite(b.t)) rows.push({ text: `${b.name} ${Math.ceil(b.t)}s`, col: UI.reward });
  if (run.combo >= 10) rows.push({ text: `Combo ${run.combo} (+${Math.round((comboGoldMul(run) - 1) * 100)}% gold)`, col: UI.reward });
  let right = x;
  for (const c of rows) {
    const w = textWidth(c.text) + 10;
    r.withAlpha(0.8, () => r.rect(x, y, w, 13, C.black));
    r.rect(x, y, 2, 13, c.col);
    drawText(r.g, c.text, x + 6, y + 0.5, c.col);
    right = Math.max(right, x + w);
    y += 14;
  }
  return [y, right];
}

/** Cel poziomu jednym napisem; `kills` = liczba zabójstw (rysowana z ikoną czaszki). */
function objectiveInfo(run: Run): { text: string; kills: boolean } {
  const o = run.levelInfo.objective;
  const kills = !run.dungeon && run.mode !== 'endless' && o.kind === 'kills';
  const text = run.dungeon ? (run.dungeon.cleared ? 'Dungeon cleared: go to the portal' : `Loch: fala ${run.dungeon.wave}/${run.dungeon.kind === 'vault' ? BAL.secretsMap.vaultWaves : BAL.events.dungeonWaves}`)
    : run.mode === 'endless' ? `Boss za ${fmtTime(Math.max(0, run.nextBossAt - run.time))}`
    : o.kind === 'hunt' ? `Hunt: escapes in ${fmtTime(Math.max(0, o.time - run.time + run.huntPaused))}`
    : kills ? `${fmt(run.levelKills)} / ${fmt(o.count)}` : o.kind === 'survive' && o.kills ? `Survive to ${fmtTime(o.time)} or ${fmt(run.levelKills)} / ${fmt(o.kills)}` : `Przetrwaj do ${fmtTime(o.kind === 'survive' ? o.time : 0)}`;
  return { text, kills };
}

/** Środek paska: cel mapy dużym napisem z czasem i postępem albo boss z życiem (układ w skali 1, środek w `cx`). */
function drawGoal(r: Renderer, run: Run, cx: number): void {
  const g = r.g, w = STRIP.goal, y = UI.xpH + 1, x = cx - w / 2;
  if (run.boss) {
    const b = run.boss, soft = run.dungeon ? 1 : run.bossSoftMul(b), res = run.resistOf(b);
    const name = `${tr(run.bossTitle ?? run.levelInfo.bossName)}${soft > 1 ? ` x${soft.toFixed(1)}` : ''}`;
    drawText(g, name, cx, y, soft > 1 ? C.yellow : C.salmon, { align: 'center', scale: Math.min(1, w / textWidth(name)) });
    meter(r, x, y + 13, w, 8, b.hp / b.maxHp, C.hotpink);
    // Odporność bossa: znak żywiołu na końcu paska (nazwa w pauzie i na mapie).
    if (res) { r.rect(x + w - 9, y + 13, 9, 8, C.black); r.rect(x + w - 7, y + 15, 5, 4, ELEMENTS[res].color); }
    return;
  }
  if (run.bossSpawned || run.scripted) return;
  const { text, kills } = objectiveInfo(run), time = fmtTime(run.time), side = textWidth(time) + 6, skull = kills ? 18 : 0;
  const sc = Math.min(1.5, (w - side - skull) / textWidth(text));
  if (kills) drawSprite(g, 'ui_skull', x + 7, y + 9);
  drawText(g, text, x + skull, y + 9 - 6 * sc, C.white, { scale: sc });
  drawText(g, time, x + w, y + 3, C.lgray, { align: 'right' });
  meter(r, x, y + 18, w, 4, run.objectiveProgress(), UI.reward);
}

/** Panel zadania (pod minimapą): nazwa, postęp i pasek czasu. */
function drawTask(r: Renderer, run: Run, x: number, y: number, w: number): void {
  const t = run.task!, g = r.g;
  tile(r, x, y, w, 32, t.started ? C.cyan : undefined, 0.85);
  drawText(g, t.def.name, x + 5, y + 1, C.cyan, { scale: Math.min(1, (w - 10) / textWidth(t.def.name)) });
  drawText(g, taskStatus(run), x + 5, y + 12, UI.textHi, { scale: Math.min(1, (w - 10) / textWidth(taskStatus(run))) });
  meter(r, x + 5, y + 25, w - 10, 4, t.life / t.max, t.started && t.life < 5 ? UI.threat : C.cyan);
}

/** Moc bossa i Płaszcz (rzeczy, które się ładują) obok umiejętności; `x` = lewa krawędź pierwszego gniazda, `y` = dolna. */
function drawCharging(r: Renderer, run: Run, x: number, y: number): void {
  const S = 20, cells: [string, number, number][] = [];
  if (run.power) { const def = BOSS_POWER_BY_ID[run.power.id]; cells.push([def.icon, C.pink, run.powerT / powerCd(run, def)]); }
  if (run.relics.includes('cloak')) cells.push([RELIC_BY_ID.cloak.icon, C.gold, run.cloakCd / BAL.relics.cloakCd]);
  cells.forEach(([icon, col, cd], i) => {
    const cx = x + i * (S + 3), fr = Math.max(0, Math.min(1, cd));
    iconSlot(r, cx, y - S, S, fr > 0 ? C.slate : col, 0.8);
    r.withAlpha(fr > 0 ? 0.45 : 1, () => drawSprite(r.g, icon, cx + S / 2, y - S / 2));
    if (fr > 0) r.rect(cx + 2, y - 3, (S - 4) * (1 - fr), 1.5, col);
  });
}

/**
 * Rząd broni w lewym dolnym rogu (pasywki pokazuje ekran budowy) i nad nim przypomnienie o nowym przedmiocie. Na dotyku samo
 * przypomnienie: leży pod kciukiem joysticka, więc plecak otwiera tylko przycisk u góry (z zieloną ramką).
 */
function drawWeapons(r: Renderer, run: Run, touch: boolean): void {
  const g = r.g, S = STRIP.cell, y = H - UI.edge - S;
  run.weapons.forEach((w, i) => {
    const x = UI.edge + i * (S + 2);
    iconSlot(r, x, y, S, w.def.fused ? C.cyan : w.def.evolved ? UI.reward : UI.border, 0.85);
    drawSprite(g, w.def.icon, x + S / 2, y + S / 2);
    const el = WEAPON_ELEMENT[w.def.id];
    if (el && run.elemShapes) drawElemMark(r, el, x + 4, y + 4);
    cornerTag(r, w.def.fused ? '+' : w.def.evolved ? '*' : String(w.level), x + S, y + S, w.def.fused ? C.cyan : w.def.evolved ? C.yellow : UI.textHi);
  });
  if (!run.bag.some((it) => it.fresh)) return;
  const t = touch ? 'New item' : 'New item [I]', tw = textWidth(t) + 10, py = y - 17;
  r.withAlpha(0.85, () => r.rect(UI.edge, py, tw, 14, C.black));
  r.rect(UI.edge, py, 2, 14, C.lime);
  drawText(g, t, UI.edge + 6, py + 1, C.lime);
}

/** Znaki gniazd umiejętności na dotyku (kolejność jak ABILITIES: od lewej); te same w opisach (ui/skills.ts). */
export const TOUCH_LABEL: Record<AbilitySlot, string> = { q: 'Q', e: 'E', dash: 'Dodge', ult: 'R' };

/**
 * Umiejętności w prawym dolnym rogu, tak samo na dotyku i z klawiaturą (miejsca z core/input.ts, skala 1 pod przekształceniem
 * płótna). Gotowa = pełny kolor i jasna ramka, nieładowana = przygaszona ikona i duży licznik.
 */
function drawAbilities(r: Renderer, run: Run, a: HudAnim, touch: boolean): void {
  const g = r.g, S = ABILITY_SLOT;
  ABILITIES.forEach((sl, i) => {
    const ab = run.abilities[sl], isUlt = sl === 'ult', ready = a.ready[sl], [x, y] = abilitySlotPos(i, 1);
    r.withAlpha(0.9, () => r.roundRect(x, y, S, S, 3, ready ? C.slate : C.black));
    if (isUlt && !ready) {
      const h = (S - 2) * Math.min(1, run.ultCharge / run.ultNeed());
      r.withAlpha(0.7, () => r.rect(x + 1, y + S - 1 - h, S - 2, h, C.dbrown));
    }
    r.withAlpha(ready ? 1 : 0.35, () => drawSprite(g, ab.def.icon, x + S / 2, y + S / 2 - 2, { scale: 1.25 }));
    r.roundFrame(x, y, S, S, 3, ready ? (isUlt ? UI.reward : C.white) : C.slate, ready ? 1.25 : 0.75);
    const wait = isUlt ? (ab.activeT > 0 ? ab.activeT.toFixed(0) : ready ? '' : `${Math.floor((100 * run.ultCharge) / run.ultNeed())}%`) : ab.cd > 0 ? ab.cd.toFixed(ab.cd < 1 ? 1 : 0) : '';
    if (wait) { const sc = isUlt && !ready ? 1 : 1.6; drawText(g, wait, x + S / 2, y + S / 2 - 3 - 6 * sc, C.white, { align: 'center', scale: sc, ...OUT }); }
    // Rozbłysk gotowości: jasna ramka rozszerza się i znika (raz, bez ciągłego migania).
    const f = a.readyFlash[sl];
    if (f > 0) {
      const k = f / READY_FLASH, e = (1 - k) * 4;
      r.withAlpha(k, () => r.roundFrame(x - e, y - e, S + 2 * e, S + 2 * e, 3 + e, isUlt ? C.yellow : C.white, 1.25));
    }
    const kl = touch ? TOUCH_LABEL[sl] : sl === 'dash' && actionKey('dash') === 'Space' ? 'Spc' : actionKey(sl), kw = textWidth(kl) + 5;
    r.roundRect(x + S / 2 - kw / 2, y + S - 12, kw, 12, 2, C.black);
    drawText(g, kl, x + S / 2, y + S - 12, ready ? C.white : C.lavender, { align: 'center' });
  });
  drawCharging(r, run, abilitySlotPos(0, 1)[0], H - UI.edge - S - 6);
}

/** Statystyki diagnostyczne (F3 lub `): klatki, czas aktualizacji, liczby encji i klawisze testowe. */
function drawDiagnostics(r: Renderer, run: Run, loop: LoopStats, cheats: boolean, top: number): void {
  const lines = [
    `FPS ${loop.fps}  update ${loop.updateMs.toFixed(2)} ms`,
    `wrogowie ${run.enemies.count}`,
    `pociski ${run.projectiles.count}  wrogów ${run.bullets.count}`,
    `cząsteczki ${run.particles.count}  XP ${run.gems.count}  efekty ${run.fx.count}`,
    cheats ? 'F4 cel+   F6 awans   F7 łup' : 'Klawisze testowe: Ustawienia, tryb debug',
  ];
  // Pod minimapą po prawej (środek ekranu zostaje dla walki i podpowiedzi); przy większym HUD-zie niżej (`top`).
  const w = 150, x = W - UI.edge - w, y = Math.max(H / 2 - 20, top);
  tile(r, x, y, w, lines.length * 8 + 4, C.lime);
  lines.forEach((s, i) => drawText(r.g, s, x + 4, y + 1.5 + i * 8, C.lime, SMALL));
}

/** Krawędzie ekranu: czerwony błysk po trafieniu, spokojne pulsowanie przy niskim życiu (poniżej 30%). */
function drawDanger(r: Renderer, run: Run): void {
  const low = run.player.hp / run.stats.maxHp < 0.3 ? 0.12 + 0.08 * Math.sin(run.totalTime * 4) : 0;
  const edge = Math.max(low, run.hurtFx * 1.4);
  if (edge <= 0) return;
  r.withAlpha(Math.min(0.5, edge), () => {
    const L = -OX, R = W + OX; // krawędzie okna (szeroki ekran)
    r.rect(L, 0, R - L, 3, C.red); r.rect(L, H - 3, R - L, 3, C.red);
    r.rect(L, 0, 3, H, C.red); r.rect(R - 3, 0, 3, H, C.red);
  });
}

/**
 * Rysowanie bloku HUD w rogu: przesunięcie w poziomie (szeroki ekran: lewy blok −OX, prawy +OX) i skala `k` (rozmiar HUD-u)
 * wokół narożnika bloku (ax, ay), więc blok rośnie w stronę środka ekranu. Wskaźnik myszy (podpowiedzi po najechaniu,
 * np. ikony synergii) na czas rysowania przeliczony do układu bloku; -1, -1 = brak myszy, zostaje bez zmian.
 */
function corner(r: Renderer, dx: number, ax: number, ay: number, k: number, draw: () => void): void {
  if (!dx && k === 1) { draw(); return; }
  const g = r.g, px = pointer.x, py = pointer.y;
  g.save();
  g.translate(dx + ax, ay);
  g.scale(k, k);
  g.translate(-ax, -ay);
  if (px !== -1 || py !== -1) { pointer.x = ax + (px - dx - ax) / k; pointer.y = ay + (py - ay) / k; }
  draw();
  pointer.x = px; pointer.y = py;
  g.restore();
}

/**
 * Bloki HUD-u w górnych rogach z ostatniego rysowania (x0, y0, x1, y1; współrzędne interfejsu): karta bohatera, statusy,
 * synergie, liczniki z minimapą, panel zadania i przyciski dotykowe. Baner, podpowiedź na dotyku i samouczek je omijają.
 */
const TOP_RECTS: [number, number, number, number][] = [];
/** Baner z ostatniego rysowania (te same współrzędne; pusty, gdy go nie ma): podpowiedź na dotyku schodzi też pod niego. */
const BANNER_RECT: [number, number, number, number][] = [];

/** Najwyższe y ≥ `y`, przy którym pas x0..x1 o wysokości `h` nie nachodzi na bloki HUD-u w górnych rogach ani na baner. */
export function belowHud(x0: number, x1: number, y: number, h: number, banner = true): number {
  for (let moved = true; moved;) {
    moved = false;
    for (const [a, b, c, d] of banner ? [...TOP_RECTS, ...BANNER_RECT] : TOP_RECTS) {
      if (x0 < c && x1 > a && y < d && y + h > b) { y = Math.ceil(d) + 1; moved = true; }
    }
  }
  return y;
}

/** Wolny pas na środku poniżej `y`: prawa krawędź bloków lewego rogu i lewa krawędź bloków prawego, sięgających niżej niż y. */
export function hudGap(y: number): [number, number] {
  let l = -OX, rt = W + OX;
  for (const [a, , c, d] of TOP_RECTS) if (d > y) { if (a < W / 2) l = Math.max(l, c); else rt = Math.min(rt, a); }
  return [l, rt];
}

export function renderHud(run: Run, r: Renderer, loop: LoopStats, diag: boolean, cheats: boolean, minimap: boolean, input: Input): void {
  const g = r.g, a = animFor(run);
  tickAnim(run, a);
  drawDanger(r, run);

  // Cienki pasek doświadczenia na całej szerokości; błysk po zebraniu kryształu i przy awansie.
  // Szeroki ekran (20:9): pasek XP na całą szerokość okna, lewy blok przy lewej krawędzi, prawy przy prawej (OX);
  // środek (czas, cel, baner) zostaje na środku. Na 16:9 OX = 0.
  meter(r, -OX, 0, W + 2 * OX, UI.xpH, a.xp, UI.xp);
  if ((run.xpPulse > 0 || a.levelFlash > 0) && !run.reduceFlash) r.withAlpha(Math.min(0.8, run.xpPulse * 3 + a.levelFlash), () => r.rect(-OX, 0, (W + 2 * OX) * (a.levelFlash > 0 ? 1 : a.xp), UI.xpH, C.white));

  const touch = input.lastDevice === 'touch';
  // Rozmiar HUD-u (Ustawienia → Czytelność): bloki w rogach skalowane wokół swojego narożnika, środek górnej krawędzi
  // (zegar, cel, pasek bossa, baner) bez zmian — omija bloki w rogach (krawędzie poniżej, współrzędne interfejsu).
  const k = hudScale(), top = UI.xpH + STRIP.h * k + 3;
  // Prostokąt bloku w skali 1 (x0, y0, x1, y1) przeliczony wokół narożnika (ax, top) i przesunięty o dx.
  const rect = (dx: number, ax: number, x0: number, y0: number, x1: number, y1: number) =>
    TOP_RECTS.push([dx + ax + (x0 - ax) * k, top + (y0 - top) * k, dx + ax + (x1 - ax) * k, top + (y1 - top) * k]);
  TOP_RECTS.length = BANNER_RECT.length = 0;
  // Pasek przez całą szerokość okna; rośnie z rozmiarem HUD-u.
  r.withAlpha(0.9, () => r.rect(-OX, UI.xpH, SW, STRIP.h * k, C.black));
  r.rect(-OX, UI.xpH + STRIP.h * k, SW, 0.75, C.slate);
  TOP_RECTS.push([-OX, 0, W + OX, UI.xpH + STRIP.h * k]);
  corner(r, -OX, UI.edge, top, k, () => {
    const [bottom, right] = drawTimed(r, run, UI.edge, top);
    if (bottom > top) rect(-OX, UI.edge, UI.edge, top, right, bottom);
    drawLost(r, a, bottom);
  });
  corner(r, -OX, UI.edge, H - UI.edge, k, () => drawWeapons(r, run, touch));

  // Przyciski dotykowe (pauza, build, plecak) na lewo od liczników: w wierszu (środek ich omija) albo w kolumnie (większy HUD;
  // wtedy zachodzą na blok po prawej jak minimapa — baner też je omija). Dolna krawędź kolumny / wiersza (współrzędne ekranu).
  const btnX = Math.min(TOUCH_PAUSE.x, touchMenuPos(TOUCH_MENU.length - 1)[0]);
  const btnBottom = touchMenuPos(TOUCH_MENU.length - 1)[1] + TOUCH_PAUSE.s;
  if (touch) TOP_RECTS.push([btnX, TOUCH_PAUSE.y, TOUCH_PAUSE.x + TOUCH_PAUSE.s, btnBottom]);
  // Złoto przy prawej krawędzi paska; cel między blokiem życia a złotem (na dotyku: przyciskiem pauzy).
  const gold = fmt(Math.floor(a.goldShown)), kills = run.mode === 'expedition' ? '' : fmt(run.kills);
  corner(r, OX, W, UI.xpH, k, () => {
    drawText(g, gold, W - 6, UI.xpH + 3, a.goldFlash > 0.2 ? C.white : UI.reward, { align: 'right', scale: 1.35 });
    drawSprite(g, 'coin', W - 13 - textWidth(gold) * 1.35, UI.xpH + 11);
  });
  const goldX = W + OX - (20 + textWidth(gold) * 1.35) * k, endX = (touch ? Math.min(goldX, btnX) : goldX) - 6;
  const lifeW = Math.max(STRIP.lifeMin, Math.min(STRIP.life, (endX - STRIP.goal * GOAL_MIN - 4 + OX) / k)), lifeX = -OX + lifeW * k + 4;
  corner(r, -OX, 0, UI.xpH, k, () => drawLife(r, run, a, lifeW));
  const kg = Math.min(k, (endX - lifeX) / STRIP.goal), half = (STRIP.goal / 2) * kg, cx = Math.max(lifeX + half, Math.min(endX - half, W / 2));
  corner(r, 0, cx, UI.xpH, kg, () => drawGoal(r, run, cx));
  let taskBottom = top;
  corner(r, OX, W - UI.edge, top, k, () => {
    let ry = top;
    if (kills) { drawText(g, `Kills: ${kills}`, W - UI.edge, ry - 1, UI.text, { align: 'right', ...OUT }); ry += 13; }
    const mw = UI.minimap.w;
    if (minimap) { drawMinimap(r, run, W - UI.edge - mw, ry, mw, UI.minimap.h); ry += UI.minimap.h + UI.gap; }
    // Krawędź minimapy (panel zadania niżej, z dala od środka górnej krawędzi i banera).
    if (minimap) rect(OX, W - UI.edge, W - UI.edge - mw, top, W - UI.edge, ry);
    if (run.task) {
      // Kolumna przycisków dotykowych (bez minimapy stałaby na panelu, który jest szerszy): panel pod kolumną.
      if (touch && touchColumn()) ry = Math.max(ry, top + (btnBottom + UI.gap - top) / k);
      drawTask(r, run, W - UI.edge - 110, ry, 110);
      rect(OX, W - UI.edge, W - UI.edge - 110, ry, W - UI.edge, ry + 32);
      ry += 32 + UI.gap;
    }
    taskBottom = top + (ry - top) * k;
  });
  const centerBottom = top;

  // Baner (zapowiedzi, fazy bossa, elity): wąska wstęga tuż pod środkowym blokiem, wsuwa się i znika. Wysoko, z dala od
  // głowy bohatera, nad którą wylatują napisy serii zabójstw (wcześniej nachodziły na baner).
  if (run.bannerT > 0) {
    const big = run.banner.length <= 26, sc = big ? 1.25 : 0.9;
    // Wysokość o 1 px większa niż kiedyś: polskie litery z ogonkiem (ę, ą) wystawały o 1 px pod płytkę.
    const tw = textWidth(run.banner) * sc + 24, th = big ? 16 : 12;
    // Baner, który zachodziłby na blok w górnym rogu (karta, statusy, synergie, liczniki, minimapa, zadanie, przyciski
    // dotykowe; przy większym HUD-zie sięgają dalej do środka), zjeżdża pod niego.
    const by = belowHud(W / 2 - tw / 2, W / 2 + tw / 2, centerBottom + 3, th, false);
    BANNER_RECT.push([W / 2 - tw / 2, by, W / 2 + tw / 2, by + th]);
    const al = Math.min(1, run.bannerT * 3, (2.5 - run.bannerT) * 6 + 0.2);
    r.withAlpha(al, () => {
      tile(r, W / 2 - tw / 2, by, tw, th, undefined, 0.75);
      r.rect(W / 2 - tw / 2 + 6, by + th - 1, tw - 12, UI.line, UI.reward);
      drawText(g, run.banner, W / 2, by + 1, C.yellow, { align: 'center', scale: sc, ...OUT });
    });
  }

  // Po banerze: strzałki sekretów omijają bloki HUD-u i baner.
  drawSecretArrows(r, run, k);
  corner(r, 0, W + OX - 4, H - 4, k, () => drawAbilities(r, run, a, touch));

  // Sterowanie dotykowe: przyciski pauzy, buildu i plecaka oraz wirtualny joystick (gdy palec jest na ekranie).
  if (touch) {
    const P = TOUCH_PAUSE;
    iconSlot(r, P.x, P.y, P.s, UI.border);
    r.rect(P.x + 6, P.y + 5, 3, 10, C.white);
    r.rect(P.x + 11, P.y + 5, 3, 10, C.white);
    TOUCH_MENU.forEach((act, i) => {
      const [x, y] = touchMenuPos(i), fresh = act === 'inventory' && run.bag.some((it) => it.fresh);
      iconSlot(r, x, y, P.s, fresh ? C.lime : UI.border);
      if (act === 'build') {
        // Build: siatka gniazd (bronie i pasywki), jedno złote.
        for (const [dx, dy] of [[5, 5], [11, 5], [5, 11], [11, 11]]) r.rect(x + dx, y + dy, 4, 4, dx === 5 && dy === 5 ? UI.reward : C.white);
      } else {
        // Plecak: uchwyt, korpus, klapa ze sprzączką.
        r.rect(x + 8, y + 4, 4, 1, C.white); r.rect(x + 7, y + 5, 1, 2, C.white); r.rect(x + 12, y + 5, 1, 2, C.white);
        r.rect(x + 5, y + 7, 10, 9, C.white);
        r.rect(x + 5, y + 10, 10, 1, C.dgray);
        r.rect(x + 9, y + 10, 2, 2, fresh ? C.lime : C.dgray);
      }
    });
    const s = input.stick;
    // Joystick: obręcz z kreskami kierunków i kulka z odblaskiem; bez palca blady zarys w lewym dolnym rogu (gdzie dotknąć).
    const stick = (ox: number, oy: number, kx: number, ky: number, a: number) => r.withAlpha(a, () => {
      r.withAlpha(0.35, () => r.circle(ox, oy, STICK_R, C.black, true));
      r.circle(ox, oy, STICK_R, C.lavender);
      r.circle(ox, oy, STICK_R - 3, C.slate);
      for (const [ux, uy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) r.rect(ox + ux * (STICK_R - 5) - 1, oy + uy * (STICK_R - 5) - 1, 2, 2, C.lgray);
      if (kx || ky) r.withAlpha(0.5, () => r.line(ox, oy, ox + kx, oy + ky, C.cyan, 2));
      r.circle(ox + kx, oy + ky, 9, C.dgray, true);
      r.circle(ox + kx, oy + ky - 1, 8, C.lgray, true);
      r.withAlpha(0.8, () => r.circle(ox + kx - 3, oy + ky - 4, 2.5, C.white, true));
      r.circle(ox + kx, oy + ky, 9, C.black);
    });
    if (s) {
      const dx = s.x - s.ox, dy = s.y - s.oy, d = Math.hypot(dx, dy), k = d > STICK_R ? STICK_R / d : 1;
      stick(s.ox, s.oy, dx * k, dy * k, 1);
    } else stick(UI.edge + STICK_R + 14 - OX, H - UI.edge - (STRIP.cell + 20) * k - 30, 0, 0, 0.3); // nad rzędem broni
    if (!s && run.time < 6 && !hintShowing()) {
      // Większy HUD: nad komunikatem ekranu gry (messageY), który stoi nad dolnymi blokami.
      drawText(g, 'Dotknij lewej połowy ekranu i przesuń, żeby chodzić', W / 2, k > 1 ? messageY() - 10 : H - 60, C.lavender, { align: 'center', ...OUT });
    }
  }

  if (diag) drawDiagnostics(r, run, loop, cheats, taskBottom + UI.gap);
}
