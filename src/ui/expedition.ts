import { W, H, SW, OX, type Renderer } from '../core/renderer';
import type { Input, Action } from '../core/input';
import { C, usePal } from '../core/palette';
import { drawText, wrapText, textWidth } from '../core/font';
import { sfx } from '../core/audio';
import { drawSprite } from '../gfx/sprites';
import { BAL } from '../data/balance';
import { BIOMES } from '../data/levels';
import {
  NODE_INFO, actBiome, chooseTier, tierOpen, MAP_RARITY, EX_BLESSINGS, CAMP_BUFFS, exRow, isCombat, linked, nextLanes, type MapNode, TORMENT,
} from '../data/expedition';
import type { Run } from '../game/run';
import { fmt, hpText } from '../util/format';
import { panel, inside, hovered, button, ember, namedLines, drawTip, Scroll } from './widgets';
import { betterWaiting } from './items';
import { hintHeight, type HintBox } from './hints';
import { nodeBrief, type BriefLine, type NodeBrief } from './node-brief';
import { drawPowerGoal } from './fullpower';
import { drawRoadBar, roadAt } from './road';
import { ROAD_BY_ID, roadAfter, roman, type RoadId } from '../data/road';
import { CHUNK, cellRand, groundChunk, groundBase, groundFrame } from '../gfx/ground';
import { PROP_KINDS } from '../gfx/world';
import { tr } from '../core/i18n';

/**
 * Układ „Duże wiersze”: po lewej wąska mapa aktu, po której idzie się w górę do bossa, po prawej lista następnych map jako duże
 * wiersze (cel, ryzyko, nagroda). Zaznaczony wiersz jest rozwinięty do pełnych opisów, pod listą przycisk „Wyrusz”.
 */
const NODE = 21, FAR = 16;
/** Kolumna mapy (x, szerokość) i lista (x, y, szerokość, dół). */
const MAP_X = 4, MAP_W = 150, LIST_X = 160, LIST_Y = 28, LIST_W = W - LIST_X - 4, LIST_BOTTOM = H - 30, ROW_GAP = 4;
/** Wysokość wiersza zwiniętego. */
const SLIM_H = 44;
const GO_BTN = [LIST_X, H - 26, LIST_W, 22] as const;
const BAG_BTN = [W - 120, 4, 56, 16] as const, MENU_BTN = [W - 60, 4, 56, 16] as const;
/** Wiersz trudności nad listą (tylko przed pierwszą mapą aktu); obok Udręka pod mapą. */
const TIER_Y = 26, TIER_W = 76, TIER_H = 16, TOR_X = MAP_X, TOR_Y = H - 21, TOR_W = MAP_W, TOR_H = 17;
/** Pasek znaków drogi pod mapą (nad Udręką albo celem Pełni mocy, gdy któreś jest na dole). */
const ROAD_H = 15;
const tierX = (i: number): number => LIST_X + i * (TIER_W + 4);
/** Same nazwy (zwinięte wiersze); z premii „+x% łupu, +y% esencji” zostaje łup. */
const shortNames = (list: BriefLine[]): string => list.map((l) => tr(l.name.startsWith('+') ? l.name.split(',')[0] : l.name)).join(', ');
/** Karty wyboru obozu / kapliczki: wiersze w miejscu listy. */
const OFFER_Y = LIST_Y + 18, OFFER_H = 58;
const offerY = (i: number): number => OFFER_Y + i * (OFFER_H + 5);

export type MapAction = { pick: number } | 'inventory' | 'menu' | null;

/** Odległość punktu od odcinka (dekoracje mapy omijają drogi). */
function segDist(x: number, y: number, x0: number, y0: number, x1: number, y1: number): number {
  const dx = x1 - x0, dy = y1 - y0, k = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - x0 - dx * k, y - y0 - dy * k);
}
/** Kolor ramki węzła: rzadkość mapy (z walką) albo kolor rodzaju węzła. */
const nodeColor = (m: MapNode) => (isCombat(m.kind) && m.kind !== 'boss' && m.rarity ? MAP_RARITY[m.rarity].color : NODE_INFO[m.kind].color);

/**
 * Mapa aktu Ekspedycji: rzędy węzłów z dołu do góry, ścieżki między sąsiednimi kolumnami, przebyta droga na złoto.
 * Mapy z walką mają rzadkość (kolor ramki), modyfikatory ryzyka z nagrodą i bonus — na liście po prawej.
 * Strzałki / mysz: wybór dostępnego węzła, Enter / klik: idź, I: ekwipunek, Esc: menu.
 * Podgląd trasy (0.35): mysz nad dowolnym dalszym węzłem pokazuje jego szczegóły i podświetla drogi do niego.
 * Obóz i kapliczka (0.35): przed dalszą drogą wybór jednej z dwóch opcji (strzałki / 1-2 / klik, Enter).
 */
export class ExpeditionMapView {
  private sel = 0;
  private lastMouse = 0;
  /** Przewijanie listy modyfikatorów zaznaczonej mapy (zerowane przy zmianie zaznaczenia). */
  private modScroll = new Scroll();
  private modKey = '';
  /** Węzeł pod myszą poza najbliższym rzędem (podgląd trasy): rząd, kolumna. */
  private peek: [number, number] | null = null;
  /** Droga na pasku znaków, której opis otworzyło stuknięcie. */
  private roadTap: RoadId | null = null;
  private offerSel = 0;

  /**
   * `onTier`: gracz zmienił poziom trudności (zapamiętanie na następne wyprawy).
   * `onChosen`: wybrano bonus obozu, kapliczki albo drogi (komunikat, zapis; pusty tekst = sam zapis).
   */
  constructor(private readonly run: Run, private readonly onTier: (tier: number) => void, private readonly onTorment: (n: number) => void, private readonly onChosen: (text: string) => void,
    /** Bohater nie ma jeszcze Pełni mocy: mapa pokazuje ją jako cel. */
    private readonly goal = false) {}

  /** Udręka: zmiana tylko przed pierwszą walką wyprawy (akt 1, pusta ścieżka). */
  /** Chwila ostatniej zmiany Udręki (okienko zasad przy wyborze klawiaturą). */
  private torAt = -1e9;

  private tormentOpen(): boolean {
    const ex = this.run.expedition!;
    return (ex.tormentMax ?? 0) > 0 && ex.act === 1 && ex.path.length === 0;
  }

  /** Wybór obozu / kapliczki: zwraca true, gdy nakładka wyboru przejęła wejście. */
  private updateOffer(input: Input): boolean {
    const ex = this.run.expedition!, offer = ex.offer;
    if (!offer) return false;
    const m = input.mouse;
    const n = offer.ids.length;
    if (input.pressed('left') || input.pressed('up')) { this.offerSel = (this.offerSel + n - 1) % n; sfx.play('select'); }
    if (input.pressed('right') || input.pressed('down')) { this.offerSel = (this.offerSel + 1) % n; sfx.play('select'); }
    let pick = input.pressed('confirm') ? this.offerSel : input.pressed('n1') ? 0 : input.pressed('n2') ? 1 : input.pressed('n3') && n > 2 ? 2 : -1;
    offer.ids.forEach((_, i) => {
      if (!inside(m.x, m.y, LIST_X, offerY(i), LIST_W, OFFER_H)) return;
      if (m.lastMove !== this.lastMouse) this.offerSel = i;
      if (input.pressed('click')) pick = i;
    });
    this.lastMouse = m.lastMove;
    if (pick < 0) return true;
    const X = BAL.expedition;
    if (offer.kind === 'rest') {
      const c = CAMP_BUFFS.find((b) => b.id === offer.ids[pick])!;
      ex.camp = c.id;
      // Przeklęta karta (noHeal): obóz nie leczy, komunikat tego nie ukrywa (playtest 0.62: „+50% HP” przy 143/570).
      this.onChosen(this.run.flag('noHeal') > 0 ? `Camp: no healing (cursed), +${X.restMaxHp} max HP. Next map: ${c.name} (${c.desc})`
        : `Camp: +${Math.round(X.restHeal * 100)}% HP, +${X.restMaxHp} max HP. Next map: ${c.name} (${c.desc})`);
    } else if (offer.kind === 'road') {
      const id = offer.ids[pick] as RoadId, lvl = roadAfter(ex, id, offer.signs ?? 0);
      ex.road = { ...ex.road, [id]: lvl };
      // Bez komunikatu: zasłaniałby wybór trudności nowego aktu, a nowy poziom widać na pasku znaków.
      this.onChosen('');
    } else {
      const b = EX_BLESSINGS.find((x) => x.id === offer.ids[pick])!;
      ex.blessing = { id: b.id, maps: X.blessingMaps };
      this.onChosen(`Kapliczka: ${b.name} (${b.desc}) na ${X.blessingMaps} mapy`);
    }
    ex.offer = null;
    this.offerSel = 0;
    sfx.play('levelup');
    return true;
  }

  /** Środek węzła (rząd, kolumna) na ekranie: rzędy od dołu w górę, boss na górze. */
  /** Pasek celu Pełni mocy pod mapą: akty 1-2, dopóki bohater jej nie ma (miejsce dzieli z Udręką, która ma pierwszeństwo). */
  private powerGoal(): boolean {
    const ex = this.run.expedition!;
    return this.goal && ex.act <= 2 && !this.tormentOpen();
  }

  private roadY(): number {
    return this.tormentOpen() || this.powerGoal() ? TOR_Y - ROAD_H - 3 : H - ROAD_H - 4;
  }

  private pos(row: number, lane: number): [number, number] {
    const X = BAL.expedition, bottom = this.roadY() - 16;
    return [MAP_X + 24 + (lane * (MAP_W - 48)) / (X.lanes - 1), bottom - (row * (bottom - 40)) / (X.rows - 1)];
  }

  /**
   * Przyciski trudności nad listą: przed pierwszą mapą aktu i dopiero z odblokowanym drugim poziomem. Nowy gracz widział tam trzy razy
   * „zablokowane” zamiast nagrody za mapę; nowy poziom ogłasza baner odblokowania.
   */
  private tiersShown(): boolean {
    const ex = this.run.expedition!;
    return tierOpen(ex) && (ex.maxTier ?? 3) > 0;
  }

  /** Górna krawędź i wysokość wiersza `i` listy: zaznaczony dostaje całe miejsce, które zostaje po zwiniętych. */
  private rowRect(i: number): [number, number] {
    const n = this.peek ? 1 : this.lanes.length, top = this.tiersShown() ? LIST_Y + 18 : LIST_Y;
    // Dużo wierszy: zwinięte niższe, żeby rozwinięty pokazał choć cel i ryzyko.
    const slim = n > 3 ? 31 : SLIM_H, sel = this.peek ? 0 : this.sel, wide = Math.min(118, LIST_BOTTOM - hintHeight(LIST_W) - top - (n - 1) * (slim + ROW_GAP));
    return [top + i * (slim + ROW_GAP) + (i > sel ? wide - slim : 0), i === sel ? wide : slim];
  }

  /** Przewijany obszar opisów w rozwiniętym wierszu. */
  private body(): [number, number, number, number] {
    const [y, h] = this.rowRect(this.peek ? 0 : this.sel);
    return [LIST_X + 6, y + 21, LIST_W - 8, h - 24];
  }

  /** Czy punkt leży na węźle. */
  private onNode(x: number, y: number, row: number, lane: number, size: number): boolean {
    const [nx, ny] = this.pos(row, lane);
    return inside(x, y, nx - size / 2, ny - size / 2, size, size);
  }

  private get lanes(): number[] {
    return nextLanes(this.run.expedition!);
  }

  update(input: Input): MapAction {
    const lanes = this.lanes;
    this.modScroll.update(input, ...this.body());
    const n = lanes.length;
    if (input.pressed('back') || input.pressed('pause')) return 'menu';
    if (input.pressed('inventory')) return 'inventory';
    if (this.updateOffer(input)) { this.peek = null; return null; }
    if (n === 0) return null;
    this.sel = Math.min(this.sel, n - 1);
    if (input.pressed('up') || input.pressed('left')) { this.sel = (this.sel - 1 + n) % n; sfx.play('select'); }
    if (input.pressed('down') || input.pressed('right')) { this.sel = (this.sel + 1) % n; sfx.play('select'); }
    const m = input.mouse;
    const row = exRow(this.run.expedition!) + 1;
    // Podgląd (bez wejścia): węzeł pod myszą, tylko gdy mysz się ruszyła; klawiatura i pad zdejmują podgląd,
    // żeby panel zawsze pokazywał to, w co wejdzie Enter. Po zablokowaniu trudności R/X (LB/RB) przełączają podgląd.
    const later = this.previewable(row);
    if (m.lastMove !== this.lastMouse) {
      this.peek = later.find(([r, l]) => this.onNode(m.x, m.y, r, l, FAR)) ?? null;
    }
    if ((['up', 'down', 'left', 'right', 'confirm', 'n1', 'n2', 'n3', 'n4'] as Action[]).some((a) => input.pressed(a))) this.peek = null;
    // Dotyk (bez najechania): dotknięcie dalszego węzła pokazuje jego podgląd, ponowne dotknięcie go zdejmuje;
    // dotknięcie pustego miejsca mapy też go zdejmuje (węzeł następnego rzędu zdejmuje go niżej, przy zaznaczeniu).
    if (input.pressed('click') && input.lastDevice === 'touch') {
      const hit = later.find(([r, l]) => this.onNode(m.x, m.y, r, l, FAR));
      if (hit) this.peek = this.peek && this.peek[0] === hit[0] && this.peek[1] === hit[1] ? null : hit;
      else if (m.x < LIST_X && m.y > 24) this.peek = null;
      // Pasek znaków drogi: stuknięcie otwiera opis, każde następne go zamyka.
      const road = roadAt(m.x, m.y, MAP_X, this.roadY(), MAP_W, ROAD_H);
      this.roadTap = road === this.roadTap ? null : road;
    }
    const pstep = !tierOpen(this.run.expedition!) ? (input.pressed('skip') ? 1 : input.pressed('reroll') ? -1 : 0) : 0;
    if (pstep && later.length) {
      const i = this.peek ? later.findIndex(([r, l]) => r === this.peek![0] && l === this.peek![1]) : pstep > 0 ? -1 : 0;
      this.peek = later[(i + pstep + later.length) % later.length];
      sfx.play('select');
    }
    // Wiersz listy wybiera się klikiem, nie najechaniem (rozwijanie pod kursorem przesuwałoby listę).
    if (input.pressed('click') && m.x >= LIST_X) {
      const hit = this.peek ? -1 : lanes.findIndex((_, i) => { const [y, h] = this.rowRect(i); return inside(m.x, m.y, LIST_X, y, LIST_W, h); });
      if (hit >= 0 && hit !== this.sel) { this.sel = hit; sfx.play('select'); }
      else if (this.peek && inside(m.x, m.y, LIST_X, LIST_Y, LIST_W, LIST_BOTTOM - LIST_Y)) this.peek = null;
    }
    for (let i = 0; i < n; i++) {
      if (!this.onNode(m.x, m.y, row, lanes[i], NODE)) continue;
      if (m.lastMove !== this.lastMouse) this.sel = i;
      // Klik tylko zaznacza węzeł; wejście przyciskiem Wyrusz albo Enterem (bez przypadkowego startu walki).
      // Klik zdejmuje też podgląd, żeby panel pokazywał zaznaczony węzeł (dotyk nie ma najechania).
      if (input.pressed('click') && this.sel !== i) { this.sel = i; this.peek = null; sfx.play('select'); }
      else if (input.pressed('click')) { this.sel = i; this.peek = null; }
    }
    this.lastMouse = m.lastMove;
    // Poziom trudności wyprawy: klawisze 1-4, LB/RB na padzie (R/X) albo klik w przycisk (gdy zaznaczona mapa ma poziomy).
    const ex = this.run.expedition!, tiered = !!ex.map[row][lanes[this.sel]]?.tiers;
    const step = input.pressed('skip') ? 1 : input.pressed('reroll') ? -1 : 0;
    if (tiered && step) {
      const t = Math.max(0, Math.min(ex.maxTier ?? MAP_RARITY.length - 1, (ex.tier ?? 0) + step));
      if (chooseTier(ex, t)) { sfx.play('select'); this.onTier(t); }
    }
    const keys = ['n1', 'n2', 'n3', 'n4'] as const;
    keys.forEach((key, t) => {
      if (!input.pressed(key) && !(tiered && input.pressed('click') && inside(m.x, m.y, tierX(t), TIER_Y, TIER_W, TIER_H))) return;
      if (!chooseTier(ex, t)) return;
      sfx.play('select');
      this.onTier(t);
    });
    // Udręka (0.46): T albo klik w przycisk — kolejny poziom (0..odblokowany), tylko przed pierwszą walką.
    if (this.tormentOpen() && (input.pressed('torment') || (input.pressed('click') && inside(m.x, m.y, TOR_X, TOR_Y, TOR_W, TOR_H)))) {
      const ex = this.run.expedition!;
      ex.torment = ((ex.torment ?? 0) + 1) % ((ex.tormentMax ?? 0) + 1);
      this.onTorment(ex.torment);
      this.torAt = performance.now();
      sfx.play('select');
    }
    // Przyciski: Plecak, Menu, Wyrusz.
    if (input.pressed('click')) {
      if (inside(m.x, m.y, ...BAG_BTN)) return 'inventory';
      if (inside(m.x, m.y, ...MENU_BTN)) return 'menu';
      // Gracz zawsze widzi węzeł, w który wchodzi: start zdejmuje podgląd.
      if (inside(m.x, m.y, ...GO_BTN)) { this.peek = null; return { pick: lanes[this.sel] }; }
    }
    if (input.pressed('confirm')) return { pick: lanes[this.sel] };
    return null;
  }

  /** Zasady Udręki pod przyciskiem (na końcu, nad mapą). */
  private renderTormentTip(r: Renderer): void {
    const n = this.run.expedition!.torment ?? 0;
    // Mysz: pod kursorem; klawiatura / pad: przez 3 s po zmianie (playtest 4: przy T zasad nie było widać).
    if (!n || !this.tormentOpen() || (!hovered(TOR_X, TOR_Y, TOR_W, TOR_H) && performance.now() - this.torAt > 3000)) return;
    const w = 230, rules = TORMENT.slice(0, n).map((t) => ({ name: t.name, desc: t.desc ?? '', col: C.salmon }));
    const h = rules.reduce((s, x) => s + wrapText(x.desc ? `${tr(x.name)}: ${tr(x.desc)}` : x.name, w - 12).length * 11 + 2, 6);
    panel(r, TOR_X, TOR_Y - h - 2, w, h, C.red, C.black);
    namedLines(r, rules, TOR_X + 6, TOR_Y - h + 1, w - 12);
  }

  /** Miejsce podpowiedzi: pod listą map, a przy wyborze obozu lub kapliczki (bez przycisku Wyrusz) na samym dole. */
  hintBox(): HintBox {
    return { x: LIST_X, y: this.run.expedition!.offer ? H - 2 : LIST_BOTTOM + 2, w: LIST_W, up: true };
  }

  render(r: Renderer): void {
    r.cover(C.black);
    this.renderMap(r);
    this.renderHeader(r);
    this.renderDetails(r);
    this.renderTormentTip(r);
    if (this.powerGoal()) drawPowerGoal(r, this.run, TOR_X, TOR_Y, TOR_W, TOR_H);
    drawRoadBar(r, this.run.expedition!, MAP_X, this.roadY(), MAP_W, ROAD_H, this.roadTap);
  }

  /** Nagłówek: gdzie jestem (akt, biom), z czym idę (HP, złoto, premie) i dwa przyciski. */
  private renderHeader(r: Renderer): void {
    const g = r.g, run = this.run, ex = run.expedition!, X = BAL.expedition, secretAct = ex.act > X.acts;
    r.withAlpha(0.85, () => r.rect(-OX, 0, SW, 23, C.black));
    const title = secretAct ? 'Act 4: the Void' : `Akt ${ex.act}/${X.acts}`, biome = BIOMES[actBiome(ex.act)].name;
    drawText(g, title, 6, 3, secretAct ? C.hotpink : C.yellow, { scale: 1.5 });
    let x = 12 + textWidth(title) * 1.5;
    if (!secretAct) { drawText(g, biome, x, 6, C.lgray); x += textWidth(biome) + 8; }
    if (ex.voidKey && !secretAct) { drawText(g, 'Klucz Pustki', x, 6, C.hotpink); x += textWidth('Klucz Pustki') + 8; }
    if (ex.torment && !this.tormentOpen()) { drawText(g, `${tr('Torment')} ${ex.torment}`, x, 6, C.salmon); x += textWidth(`${tr('Torment')} ${ex.torment}`) + 8; }
    button(r, ...BAG_BTN, 'Plecak [I]', { pulse: betterWaiting(this.run) });
    button(r, ...MENU_BTN, 'Menu [Esc]');
    // Stan wyprawy od prawej; co się nie mieści, jest w pauzie.
    const essence = Math.round(((1 + ex.bonus * X.rewardEssence / 100) * (1 + (ex.torment ?? 0) * BAL.torment.essence) - 1) * 100);
    const bless = ex.blessing ? EX_BLESSINGS.find((b) => b.id === ex.blessing!.id) : null, camp = ex.camp ? CAMP_BUFFS.find((b) => b.id === ex.camp) : null;
    const chips: [string, number, string][] = [[`HP ${hpText(run.player.hp, run.stats.maxHp)}`, C.salmon, ''], [`${fmt(Math.floor(run.gold))} gold`, C.gold, '']];
    if (bless) chips.push([`${bless.name} (${ex.blessing!.maps})`, C.yellow, bless.desc]);
    if (camp) chips.push([`${camp.name} (1)`, C.lime, `Camp bonus for the next fight: ${camp.desc}.`]);
    chips.push([`esencja +${essence}%`, C.cyan, 'Nagrody za modyfikatory ukończonych map. Na koniec wyprawy dostaniesz tyle więcej esencji do Rozwoju.']);
    let cx = BAG_BTN[0] - 8;
    for (const [t, col, help] of chips) {
      const w = textWidth(t);
      if (cx - w < x) break;
      drawText(g, t, cx, 6, col, { align: 'right' });
      if (help && hovered(cx - w, 4, w, 14)) drawTip(r, { title: t, col, lines: [[help, C.white]] }, cx - w, 4, w, 14, 240);
      cx -= w + 10;
    }
  }

  /** Węzły, do których można jeszcze dojść z bieżącego miejsca: klucze `rząd:kolumna`. */
  private reachable(): Set<string> {
    const ex = this.run.expedition!, last = ex.map.length - 1, out = new Set<string>();
    let from = this.lanes;
    for (let row = exRow(ex) + 1; row <= last; row++) {
      from.forEach((l) => out.add(`${row}:${l}`));
      if (row < last) from = ex.map[row + 1].map((n, l) => (n && from.some((a) => linked(a, l, row + 1 === last)) ? l : -1)).filter((l) => l >= 0);
    }
    return out;
  }

  private renderMap(r: Renderer): void {
    const g = r.g, run = this.run, ex = run.expedition!, bi = actBiome(ex.act), biome = BIOMES[bi];
    const cur = exRow(ex), lanes = this.lanes, target = lanes[this.sel], last = ex.map.length - 1, open = this.reachable();
    const route = this.peek ? this.routeTo(...this.peek) : null, seed = 900 + ex.act * 31, mw = MAP_X + MAP_W + OX;
    const roads: [number, number, number, number][] = [];
    for (let row = 0; row < last; row++) ex.map[row].forEach((k, a) => { if (k) ex.map[row + 1].forEach((k2, b) => { if (k2 && linked(a, b, row + 1 === last)) roads.push([row, a, row + 1, b]); }); });
    const ends = roads.map(([r0, a, r1, b]) => [...this.pos(r0, a), ...this.pos(r1, b)]);

    // Teren biomu aktu (ten sam generator i kolory co w grze) tylko w kolumnie mapy, lekko przygaszony, z dekoracjami poza drogami.
    groundFrame(8);
    g.save();
    g.beginPath(); g.rect(-OX, 23, mw, H); g.clip();
    usePal(false);
    for (let gx = 0; gx * CHUNK < mw; gx++) for (let gy = 0; gy * CHUNK < H; gy++) {
      const c = groundChunk(biome, seed, gx, gy, 2);
      if (c) g.drawImage(c, gx * CHUNK - OX, gy * CHUNK, CHUNK, CHUNK);
      else { g.fillStyle = groundBase(biome); g.fillRect(gx * CHUNK - OX, gy * CHUNK, CHUNK, CHUNK); }
    }
    usePal(true);
    const placed: [number, number][] = [];
    for (let i = 0; i < 60; i++) {
      const x = cellRand(i, 1, seed) * (MAP_W + 4), y = 34 + cellRand(i, 2, seed) * (H - 44);
      if (ends.some(([x0, y0, x1, y1]) => segDist(x, y, x0, y0, x1, y1) < 14) || placed.some(([px, py]) => Math.hypot(px - x, py - y) < 22)) continue;
      placed.push([x, y]);
      drawSprite(g, `prop${bi}@${i % PROP_KINDS}`, x, y);
    }
    r.withAlpha(0.22, () => r.rect(-OX, 0, mw, H, C.black));
    g.restore();

    // Drogi z konturem tuszu: przebyta złota, do wyboru jasne (zaznaczona najgrubsza), dalsze ziemne. Te, na które nie da się
    // już wejść, są pominięte. Najpierw wszystkie kontury, potem wypełnienia: skrzyżowania zlewają się w jedną drogę.
    const drawn = roads.flatMap(([r0, a, r1, b], i): [number[], number, number][] => {
      const walked = ex.path[r0] === a && ex.path[r1] === b, next = r0 === cur && ex.path[r0] === a && lanes.includes(b);
      if (!walked && !next && !(open.has(`${r0}:${a}`) && open.has(`${r1}:${b}`))) return [];
      const picked = !!route && route.has(`${r0}:${a}`) && route.has(`${r1}:${b}`), main = next && b === target && !this.peek;
      return [[ends[i], walked ? C.gold : picked ? C.cyan : main ? C.yellow : next ? C.cream : C.tan, walked || picked || main ? 3.5 : next ? 2.6 : 1.8]];
    }).sort((p, q) => p[2] - q[2]);
    for (const [[x0, y0, x1, y1], , w] of drawn) r.line(x0, y0, x1, y1, C.black, w + 2.4);
    for (const [[x0, y0, x1, y1], col, w] of drawn) r.line(x0, y0, x1, y1, col, w);

    // Węzły jak żetony: kontur tuszu, kolorowy pierścień i ciemny środek pod ikoną.
    const token = (x: number, y: number, rad: number, ring: number, fill: number) => {
      r.circle(x, y, rad + 1.4, C.black, true);
      r.circle(x, y, rad, ring, true);
      r.circle(x, y, rad - 1.6, fill, true);
    };
    // Boss aktu 2 z gwiazdą, gdy czeka za nim Pełnia mocy.
    const t = performance.now() / 1000, prize = ex.act === 2 && this.powerGoal();
    ex.map.forEach((cells, row) => cells.forEach((m, lane) => {
      if (!m) return;
      const [x, y] = this.pos(row, lane), info = NODE_INFO[m.kind], visited = ex.path[row] === lane;
      if (visited) {
        token(x, y, 8, C.gold, C.navy);
        if (row === cur) drawSprite(g, `${run.heroSprite}@0`, x, y - 5);
        else r.withAlpha(0.7, () => drawSprite(g, info.icon, x, y));
        return;
      }
      if (!open.has(`${row}:${lane}`)) return;
      const next = row === cur + 1, peeked = !!this.peek && this.peek[0] === row && this.peek[1] === lane, picked = peeked || (next && lane === target && !this.peek);
      const S = next ? NODE : FAR;
      hovered(x - S / 2, y - S / 2, S, S);
      if (!next) {
        token(x, y, m.kind === 'boss' ? 10 : 8.4, peeked ? C.white : m.kind === 'boss' ? info.color : C.dgray, C.black);
        drawSprite(g, info.icon, x, y);
        if (prize && m.kind === 'boss') drawSprite(g, 'ui_power', x + 13, y - 5);
        return;
      }
      // Węzeł do wyboru: większy; kolejność od lewej jak wiersze listy.
      token(x, y, picked ? 12 + Math.sin(t * 6) * 0.5 : 11, picked ? C.white : nodeColor(m), picked ? C.slate : C.black);
      drawSprite(g, info.icon, x, y);
      if (prize && m.kind === 'boss') drawSprite(g, 'ui_power', x + 15, y - 7);
    }));
  }

  /** Prawa strona: lista następnych map (albo podgląd dalszej), trudność nad nią i duży przycisk pod nią. */
  private renderDetails(r: Renderer): void {
    const run = this.run, ex = run.expedition!, next = exRow(ex) + 1, lanes = this.lanes, target = lanes[this.sel];
    if (ex.offer) { this.renderOffer(r); return; }
    if ((ex.tormentMax ?? 0) > 0 && this.tormentOpen()) {
      const n = ex.torment ?? 0;
      button(r, TOR_X, TOR_Y, TOR_W, TOR_H, `${n ? `${tr('Torment')} ${n}/${ex.tormentMax}` : `${tr('Torment')}: ${tr('off')}`} [T]`, { accent: C.red, col: n ? C.white : C.lgray, active: n > 0 });
    }
    if (target === undefined) return;
    button(r, ...GO_BTN, 'Travel', { active: true, scale: 1.4 });
    const m = ex.map[next][target]!;
    if (m.tiers && this.tiersShown()) this.renderTiers(r, m);
    const rows = this.peek ? [this.peek] : lanes.map((l): [number, number] => [next, l]);
    const key = `${ex.act}:${rows.join(';')}:${this.sel}:${m.rarity ?? 0}`;
    if (key !== this.modKey) { this.modKey = key; this.modScroll.reset(); }
    rows.forEach(([row, l], i) => this.renderRow(r, i, nodeBrief(run, row, ex.map[row][l]!, !!this.peek, this.powerGoal()), !!this.peek || i === this.sel));
  }

  /** Wiersz listy: ikona, nazwa i cel; niżej ryzyko i nagroda (zwinięty: same nazwy, rozwinięty: pełne opisy). */
  private renderRow(r: Renderer, i: number, b: NodeBrief, on: boolean): void {
    const g = r.g, [y, h] = this.rowRect(i), x = LIST_X, w = LIST_W;
    if (on) ember(r, x, y, w, h, 4);
    r.roundRect(x, y, w, h, 4, on ? C.slate : C.navy);
    r.roundFrame(x, y, w, h, 4, on ? C.white : C.slate, on ? 1.5 : 0.75);
    drawSprite(g, b.icon, x + 14, y + 10);
    const title = this.peek ? `${tr(b.title)} (${tr('preview')})` : tr(b.title), ts = Math.min(1.35, 150 / textWidth(title));
    drawText(g, title, x + 28, y + 10 - 6.5 * ts, on ? C.white : b.col, { scale: ts });
    const signX = x + 38 + textWidth(title) * ts, sw = b.sign ? 18 : 0;
    if (b.sign) drawSprite(g, b.sign.road.icon, signX, y + 10, { scale: 0.8 });
    const goal = b.tier ? b.goal : 'No fight';
    drawText(g, goal, x + w - 8, y + 3.5, b.tier ? C.white : C.lime, { align: 'right', scale: Math.min(1.1, (w - 44 - sw - textWidth(title) * ts) / textWidth(goal)) });
    // Etykieta w kolorze, treść od stałej kolumny.
    const LX = x + 8, CX = x + 62, cw = w - 72;
    if (!on) {
      if (!b.tier) { drawText(g, wrapText(b.goal, w - 16)[0], LX, y + 20, C.lgray); return; }
      const line = (label: string, text: string, ly: number, col: number) => {
        drawText(g, label, LX, ly, col);
        // Długa lista: najpierw mniejszy tekst, dopiero potem ucięcie.
        const sc = Math.max(0.85, Math.min(1, cw / textWidth(text || '-'))), l = wrapText(text || '-', cw / sc);
        drawText(g, l.length > 1 ? `${l[0]}...` : l[0], CX, ly, C.lgray, { scale: sc });
      };
      if (h < SLIM_H) {
        // Cztery drogi: ryzyko po lewej i nagroda po prawej w jednym wierszu (te same kolory co podpisy w rozwiniętym).
        const half = (w - 24) / 2, part = (items: BriefLine[], px: number, col: number, align?: 'right') => {
          const text = shortNames(items) || '-', sc = Math.max(0.75, Math.min(1, half / textWidth(text))), l = wrapText(text, half / sc);
          drawText(g, l.length > 1 ? `${l[0]}...` : l[0], px, y + 18, col, { scale: sc, align });
        };
        part(b.risks, LX, C.salmon);
        part(b.gains, x + w - 8, C.gold, 'right');
        return;
      }
      line('Risk', shortNames(b.risks), y + 18, C.salmon);
      line('Reward', shortNames(b.gains), y + 30, C.gold);
      return;
    }
    const area = this.body(), oy = this.modScroll.begin(r, ...area);
    let ly = area[1] + 1 - oy;
    if (!b.tier) wrapText(b.goal, w - 20).forEach((l) => { drawText(g, l, LX, ly, C.white); ly += 12; });
    else {
      drawText(g, 'Risk', LX, ly, C.salmon);
      ly += Math.max(13, namedLines(r, [...b.risks, ...(b.foes.length ? [{ name: 'Enemies', desc: b.foes.map((e) => tr(e.name)).join(', '), col: C.lavender }] : [])], CX, ly, cw, 11, 1)) + 3;
      drawText(g, 'Reward', LX, ly, C.gold);
      ly += namedLines(r, b.gains, CX, ly, cw, 11, 1);
    }
    if (b.sign) {
      ly += 3;
      drawText(g, 'Sign', LX, ly, C.lavender);
      ly += namedLines(r, [b.sign.line], CX, ly, cw, 11, 1);
    }
    this.modScroll.end(r, ly + oy - area[1], ...area);
  }

  /** Poziom trudności aktu (klawisze 1-4, R/X albo klik): nazwa i liczba modyfikatorów, zablokowane przygaszone. */
  private renderTiers(r: Renderer, m: MapNode): void {
    const max = this.run.expedition!.maxTier ?? 3;
    m.tiers!.forEach((t, i) => {
      const x = tierX(i), on = i === (m.rarity ?? 0), rr = MAP_RARITY[i], lab = i > max ? tr('locked') : t.length ? `${i + 1} ${tr(rr.name)} (${t.length})` : `${i + 1} ${tr(rr.name)}`;
      if (i > max) { r.withAlpha(0.6, () => r.roundRect(x, TIER_Y, TIER_W, TIER_H, 3, C.black)); drawText(r.g, lab, x + TIER_W / 2, TIER_Y + 2, C.dgray, { align: 'center' }); return; }
      const hot = hovered(x, TIER_Y, TIER_W, TIER_H);
      r.roundRect(x, TIER_Y, TIER_W, TIER_H, 3, on ? C.slate : C.black);
      r.roundFrame(x, TIER_Y, TIER_W, TIER_H, 3, on || hot ? rr.color : C.slate, on ? 1.5 : 0.75);
      drawText(r.g, lab, x + TIER_W / 2, TIER_Y + 2, on ? C.white : rr.color, { align: 'center', scale: Math.min(1, (TIER_W - 6) / textWidth(lab)) });
    });
  }

  /** Węzły leżące na jakiejkolwiek drodze z bieżącego węzła do (row, lane): klucze `rząd:kolumna`. */
  private routeTo(row: number, lane: number): Set<string> {
    const ex = this.run.expedition!, cur = exRow(ex), last = ex.map.length - 1;
    // Wprzód: osiągalne z bieżącego węzła; wstecz: z których da się dojść do celu.
    let fwd = new Set<number>(cur < 0 ? ex.map[0].map((n, l) => (n ? l : -1)).filter((l) => l >= 0) : [ex.path[cur]]);
    const reach: Set<number>[] = [];
    reach[Math.max(0, cur)] = fwd;
    for (let r = Math.max(0, cur) + 1; r <= row; r++) {
      const next = new Set<number>();
      ex.map[r].forEach((n, l) => { if (n && [...fwd].some((a) => linked(a, l, r === last))) next.add(l); });
      reach[r] = fwd = next;
    }
    const out = new Set<string>();
    if (!reach[row]?.has(lane)) return out;
    let back = new Set([lane]);
    out.add(`${row}:${lane}`);
    for (let r = row - 1; r >= Math.max(0, cur); r--) {
      const prev = new Set<number>();
      for (const l of reach[r]) if ([...back].some((b) => linked(l, b, r + 1 === last))) { prev.add(l); out.add(`${r}:${l}`); }
      back = prev;
    }
    return out;
  }

  /** Opcje wyboru na mapie: obóz, kapliczka albo bonus drogi po akcie (nazwa, opis, ikona). */
  private offerRows(): { name: string; desc: string; icon?: string; col: number }[] {
    const ex = this.run.expedition!, offer = ex.offer!;
    if (offer.kind === 'road') {
      return offer.ids.map((id) => {
        const d = ROAD_BY_ID[id as RoadId], lvl = roadAfter(ex, d.id, offer.signs ?? 0);
        return { name: `${tr(d.name)} ${roman(lvl)}`, desc: d.desc(lvl), icon: d.icon, col: d.color };
      });
    }
    const list = offer.kind === 'rest' ? CAMP_BUFFS : EX_BLESSINGS, col = NODE_INFO[offer.kind].color;
    return offer.ids.map((id) => ({ ...list.find((x) => x.id === id)!, col }));
  }

  /** Wybór w miejscu listy: wiersze z nazwą i opisem. */
  private renderOffer(r: Renderer): void {
    const g = r.g, offer = this.run.expedition!.offer!, rows = this.offerRows();
    const note = offer.kind === 'rest' ? 'Camp: pick a bonus for the next map'
      : offer.kind === 'shrine' ? `Shrine: pick a blessing for ${BAL.expedition.blessingMaps} maps`
      : rows.length > 1 ? `A tie, ${offer.signs} signs each: pick your bonus for the rest of the run` : `Your road, ${offer.signs} signs: a bonus for the rest of the run`;
    drawText(g, note, LIST_X + 2, LIST_Y + 2, offer.kind === 'road' ? C.yellow : NODE_INFO[offer.kind].color);
    rows.forEach((b, i) => {
      const y = offerY(i), on = i === this.offerSel, tx = LIST_X + (b.icon ? 30 : 10);
      if (on) ember(r, LIST_X, y, LIST_W, OFFER_H, 4);
      r.roundRect(LIST_X, y, LIST_W, OFFER_H, 4, on ? C.slate : C.navy);
      r.roundFrame(LIST_X, y, LIST_W, OFFER_H, 4, on ? C.white : C.slate, on ? 1.5 : 0.75);
      if (b.icon) drawSprite(g, b.icon, LIST_X + 16, y + 13, { scale: 1.2 });
      drawText(g, `${i + 1}. ${tr(b.name)}`, tx, y + 5, on ? C.white : b.col, { scale: 1.35 });
      wrapText(b.desc, LIST_W - 20).slice(0, 3).forEach((l, k) => drawText(g, l, LIST_X + 10, y + 24 + k * 11, C.white));
    });
  }

  /** Węzły do podglądu: dalsze rzędy, do których można jeszcze dojść (kolejno rzędami). */
  private previewable(next: number): [number, number][] {
    return [...this.reachable()].map((k) => k.split(':').map(Number) as [number, number]).filter(([row]) => row > next);
  }
}
