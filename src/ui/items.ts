import { W, type Renderer } from '../core/renderer';
import type { Input } from '../core/input';
import { C, PAL } from '../core/palette';
import { drawText, wrapText, textWidth } from '../core/font';
import { sfx } from '../core/audio';
import { tr } from '../core/i18n';
import { drawSprite } from '../gfx/sprites';
import { BAL } from '../data/balance';
import { fmt } from '../util/format';
import {
  RARITIES, BASE_BY_ID, SLOTS, slotAbout, slotKind, compareRows, itemScore, UNIQUE_BY_ID, forgeMul, UNIQUE_COLOR, implicitLine, statLine, statTotal, superLine, itemVerdict, salvageGold, salvageShards, itemColor,
  type Item, type LootSource, type SlotId,
} from '../data/items';
import type { Run } from '../game/run';
import type { Stats } from '../entities/types';
import { button, backButton, backHit, Menu, dim, panel, slot, inside, hovered, type Tip } from './widgets';
import { itemTags } from '../data/synergies';
import { AWAKENINGS } from '../data/forge';
import { drawTagIcons } from './synergies';

/**
 * Gniazdo z przedmiotem: ramka w kolorze rzadkości (unikat: własny kolor), poświata dla epickich i lepszych, gwiazdka przy super-bonusie.
 * Pusty slot ekwipunku pokazuje blady zarys ikony (`ghost`).
 */
export function drawItemSlot(r: Renderer, it: Item | null, x: number, y: number, s: number, selected: boolean, ghost = ''): void {
  slot(r, x, y, s, it ? itemColor(it) : C.slate);
  if (it) {
    if (it.rarity >= 3) r.withAlpha(0.25 + 0.1 * Math.sin(performance.now() / 250), () => r.rect(x + 2, y + 2, s - 4, s - 4, itemColor(it)));
    drawSprite(r.g, BASE_BY_ID[it.base].icon, x + s / 2, y + s / 2);
    // Legendarny: migocząca iskra wędrująca po rogach gniazda.
    if (it.rarity >= 4) {
      const k = Math.floor(performance.now() / 180) % 4;
      const [sx, sy] = [[x + 2, y + 2], [x + s - 4, y + 2], [x + s - 4, y + s - 4], [x + 2, y + s - 4]][k];
      r.rect(sx, sy, 2, 2, C.white);
    }
    if (it.super) {
      r.rect(x + s - 6, y + 2, 4, 4, C.black);
      r.rect(x + s - 5, y + 3, 2, 2, C.yellow);
    }
    if (it.fresh) drawText(r.g, '!', x + 3, y + 1, C.lime, { outline: C.black });
    // Poziom kuźni (+N), na czerwono gdy pęknięty.
    if (it.upg) drawText(r.g, `+${it.upg}`, x + s - 2, y + s - 11, it.cracked ? C.red : it.upg >= 9 ? C.cyan : C.white, { align: 'right', outline: C.black });
  } else if (ghost) {
    r.withAlpha(0.4, () => drawSprite(r.g, ghost, x + s / 2, y + s / 2));
  }
  if (selected) {
    r.rect(x - 1, y - 1, s + 2, 1, C.yellow);
    r.rect(x - 1, y + s, s + 2, 1, C.yellow);
    r.rect(x - 1, y, 1, s, C.yellow);
    r.rect(x + s, y, 1, s, C.yellow);
  }
}

/** Krótki opis przedmiotu do okienka podpowiedzi (`drawTip`): rzadkość i poziom, bonus bazowy, afiksy, super-bonus, unikat. */
export function itemTip(it: Item): Tip {
  const base = BASE_BY_ID[it.base], uniq = it.unique ? UNIQUE_BY_ID[it.unique] : null, k = forgeMul(it);
  const lines: [string, number][] = [
    [`${uniq ? 'Unikat:' : RARITIES[it.rarity].name[base.gender]} ${base.name.toLowerCase()}, poz. ${it.ilvl}${it.upg ? `, +${it.upg}` : ''}`, C.lavender],
    [implicitLine(it), C.white],
    ...it.affixes.map((a): [string, number] => [statLine(a.stat, a.value * (a.stat === 'amount' ? 1 : k)), C.cyan]),
  ];
  if (it.super) lines.push([superLine(it), C.yellow]);
  if (uniq) lines.push([uniq.desc, UNIQUE_COLOR]);
  return { title: it.name, col: itemColor(it), lines };
}

/**
 * Karta przedmiotu: ikona, nazwa w kolorze rzadkości, rodzaj i poziom, tagi synergii (prawy dół). Bez `cmp`: bonus bazowy, afiksy
 * z sumami gracza w nawiasach (gdy podano `stats`), super-bonus i opcjonalnie miejsce na przyciski przekucia przy bonusach (zwraca
 * pozycje Y ich wierszy). Z `cmp` (null = pusty slot): werdykt i tabela porównania z założonym przedmiotem.
 */
export function drawItemCard(r: Renderer, it: Item, x: number, y: number, w: number, h: number, cmp?: Item | null, rerollButtons = false, stats?: Stats): number[] {
  const g = r.g, col = itemColor(it);
  panel(r, x, y, w, h, col);
  const cx = x + 22, cy = y + 22;
  r.withAlpha(0.25, () => r.circle(cx, cy, 15, col, true));
  r.withAlpha(0.7, () => r.circle(cx, cy, 12, C.black, true));
  r.circle(cx, cy, 13, col);
  drawSprite(g, BASE_BY_ID[it.base].icon, cx, cy, { scale: 1 + (it.rarity >= 2 ? 1 : 0) });
  const tags = itemTags(it);
  let ly = y + 8;
  if (cmp !== undefined) {
    // Nazwa i werdykt w nagłówku, reszta karty na tabelę.
    const [text, vc] = verdictLabel(it, cmp);
    if (tags.length) drawTagIcons(r, tags, x + w - 16 - ((tags.length - 1) * 18) / 2, y + 11);
    drawText(g, it.name, x + 40, y + 5, col, { shadow: C.black, scale: Math.min(1.15, (w - 52 - tags.length * 18) / textWidth(it.name)) });
    drawText(g, itemKindLine(it), x + 40, y + 20, C.lavender, { scale: Math.min(0.9, (w - 52 - textWidth(text)) / textWidth(itemKindLine(it))) });
    drawText(g, text, x + w - 8, y + 20, vc, { align: 'right' });
    compareTableFit(r, it, cmp, x + 6, y + 39, w - 12, h - 44);
    return [];
  }
  for (const line of wrapText(it.name, w - 50).slice(0, 2)) {
    drawText(g, line, x + 40, ly, col, { shadow: C.black });
    ly += 11;
  }
  drawText(g, itemKindLine(it), x + 40, Math.max(ly, y + 19), C.lavender);
  ly = y + 40;
  if (tags.length) drawTagIcons(r, tags, x + w - 14 - ((tags.length - 1) * 18) / 2, y + h - 14);
  const bottom = y + h - (tags.length ? 30 : 14);
  const affixY: number[] = [];
  const line = (s: string, col: number, tw = w - 16) => {
    for (const l of wrapText(s, tw)) {
      if (ly > bottom) return;
      drawText(g, l, x + 8, ly, col);
      ly += 11;
    }
  };
  // Suma „(obecnie X)” raz na statystykę, przy jej ostatnim wierszu (0.62, playtest: dwa wiersze krytyka z tym samym „now 17%”).
  const lastOf = new Map<string, number>([[it.implicit.stat, -1], ...it.affixes.map((a, i): [string, number] => [a.stat, i])]);
  const total = (stat: keyof Stats, i: number) => (stats && lastOf.get(stat) === i ? ` (${statTotal(stat, stats)})` : '');
  line(implicitLine(it) + total(it.implicit.stat, -1), C.white);
  r.rect(x + 8, ly + 1, w - 16, 1, C.slate);
  ly += 4;
  const k = forgeMul(it);
  it.affixes.forEach((a, i) => {
    if (ly <= bottom) affixY.push(ly);
    line(statLine(a.stat, a.value * (a.stat === 'amount' ? 1 : k)) + total(a.stat, i), C.cyan, rerollButtons ? w - 34 : w - 16);
  });
  for (const n of itemNotes(it, null)) { ly += 2; line(n.t, n.col); }
  return affixY;
}

/** Efekty przedmiotu poza statystykami i to, co się traci, zdejmując `cur`. */
function itemNotes(it: Item, cur: Item | null): { t: string; col: number }[] {
  const out: { t: string; col: number }[] = [];
  if (it.super) out.push({ t: superLine(it), col: C.yellow });
  if (it.unique) out.push({ t: UNIQUE_BY_ID[it.unique].desc, col: UNIQUE_COLOR });
  if ((it.upg ?? 0) >= 9) { const a = AWAKENINGS[BASE_BY_ID[it.base].kind]; out.push({ t: `${a.name}: ${a.desc(it.upg! >= 15 ? 2 : 1)}`, col: C.cyan }); }
  if (it.cracked) out.push({ t: `Pęknięty: wartości -${Math.round((1 - BAL.forge.crackMul) * 100)}%, napraw w kowadle`, col: C.salmon });
  if (cur?.super && cur.super.id !== it.super?.id) out.push({ t: `Tracisz: ${superLine(cur).split(':')[0]}`, col: C.salmon });
  if (cur?.unique && cur.unique !== it.unique) out.push({ t: `Tracisz efekt: ${cur.name}`, col: C.salmon });
  return out;
}

/** Rodzaj i poziom przedmiotu jednym wierszem. */
function itemKindLine(it: Item): string {
  const base = BASE_BY_ID[it.base];
  return `${it.unique ? 'Unikat:' : RARITIES[it.rarity].name[base.gender]} ${base.name.toLowerCase()}, poz. ${it.ilvl}${it.upg ? `, +${it.upg}` : ''}`;
}

/** Werdykt słowem i kolorem: `cur` = null, gdy slot jest pusty. */
function verdictLabel(it: Item, cur: Item | null): [string, number] {
  const v = itemVerdict(it, cur);
  return !cur ? ['Empty slot', C.lime] : v > 0 ? ['Better', C.lime] : v < 0 ? ['Worse', C.salmon] : ['Similar', C.gold];
}

/** Wysokość nagłówka i wiersza tabeli porównania oraz linii uwag pod nią. */
const TH = 13, TR = 13, NOTE_LH = 11;

/** Wysokość tabeli porównania razem z uwagami (te same dane co `compareTable`). */
function compareTableH(it: Item, cur: Item | null, w: number): number {
  return TH + compareRows(it, cur).length * TR + itemNotes(it, cur).reduce((s, n) => s + 3 + wrapText(tr(n.t), w - 8).length * NOTE_LH, 0);
}

/**
 * Tabela Założone / Nowe / Zmiana: każda cecha w swoim wierszu, liczby zawsze w tych samych kolumnach (prawe krawędzie),
 * pod spodem efekty specjalne i straty.
 */
function compareTable(r: Renderer, it: Item, cur: Item | null, x: number, y: number, w: number): void {
  const g = r.g, cDiff = x + w - 4, cNew = cDiff - w * 0.22, cOld = cNew - w * 0.2, nameW = cOld - x - 4 - w * 0.17;
  r.rect(x, y, w, TH - 1, C.black);
  drawText(g, 'Stat', x + 4, y, C.lavender);
  drawText(g, 'Worn', cOld, y, C.lavender, { align: 'right' });
  drawText(g, 'New', cNew, y, C.white, { align: 'right' });
  drawText(g, 'Change', cDiff, y, C.white, { align: 'right' });
  y += TH;
  compareRows(it, cur).forEach((d, i) => {
    if (i % 2) r.withAlpha(0.35, () => r.rect(x, y, w, TR, C.black));
    drawText(g, d.name, x + 4, y + 0.5, C.lgray, { scale: Math.min(1, nameW / textWidth(d.name)) });
    drawText(g, d.old || '-', cOld, y + 0.5, d.old ? C.lgray : C.dgray, { align: 'right' });
    drawText(g, d.next || '-', cNew, y + 0.5, d.next ? C.white : C.dgray, { align: 'right' });
    drawText(g, d.delta || '=', cDiff, y + 0.5, d.dir > 0 ? C.lime : d.dir < 0 ? C.salmon : C.dgray, { align: 'right' });
    y += TR;
  });
  for (const n of itemNotes(it, cur)) {
    y += 3;
    for (const l of wrapText(tr(n.t), w - 8)) { drawText(g, l, x + 4, y, n.col); y += NOTE_LH; }
  }
}

/** Tabela porównania zmniejszona tak, żeby zmieściła się w `maxH` (długie przedmioty w małych kartach). */
function compareTableFit(r: Renderer, it: Item, cur: Item | null, x: number, y: number, w: number, maxH: number): void {
  // Mniejszy krój łamie uwagi w szerszym wierszu, więc wysokość liczona dla każdej skali osobno.
  const k = [1, 0.9, 0.82, 0.75, 0.68].find((q) => compareTableH(it, cur, w / q) * q <= maxH) ?? 0.6;
  r.g.save();
  r.g.translate(x, y);
  r.g.scale(k, k);
  compareTable(r, it, cur, 0, 0, w / k);
  r.g.restore();
}

/** Unikat albo legenda: zawsze osobne okno łupu. */
const special = (it: Item): boolean => !!it.unique || it.rarity >= RARITIES.length - 1;

/** „Wszystko do plecaka”: bieżący i zwykłe przedmioty z kolejki łupu; zwraca podsumowanie do komunikatu. */
function takeAll(run: Run, first: Item): string {
  const items = [first, ...run.pendingLoot.filter((l) => !special(l.item)).map((l) => l.item)];
  run.pendingLoot = run.pendingLoot.filter((l) => special(l.item));
  let stashed = 0, gold = 0;
  for (const it of items) {
    if (run.bag.length < BAL.bagSize) { run.stash(it); stashed++; } else gold += run.salvage(it);
  }
  return gold > 0 ? `${tr('To backpack')}: ${stashed}, ${tr(`salvaged: +${fmt(gold)} gold`)}` : `${tr('To backpack')}: ${stashed}`;
}

/**
 * Nakładka łupu: nowy przedmiot z tabelą porównania do założonego w tym slocie.
 * Wybór: załóż / do plecaka / rozłóż na złoto.
 */
/**
 * Przyciski łupu stoją obok karty, w wierszach na palec (środek, góra, szerokość; wysokość wiersza). „Rozłóż” niszczy przedmiot bez
 * pytania, więc ma odstęp z obu stron (0.70: na telefonie wiersze po 3 mm, jeden pod drugim).
 */
const LOOT_MENU = [394, 38, 156] as const, LOOT_ROW = 28, LOOT_GAP = 12;

export class LootView {
  readonly item: Item;
  private menu: Menu;
  private done = false;
  private note = '';

  readonly source: LootSource;
  /** Własny tytuł okna (np. węzeł Skarbu: łup jakości bossa, ale bez bossa). */
  private readonly title?: string;

  constructor(private readonly run: Run, loot: { source: LootSource; item: Item; title?: string }) {
    this.item = loot.item;
    this.source = loot.source;
    this.title = loot.title;
    const it = this.item;
    this.menu = new Menu([
      { label: () => 'Załóż', act: () => { const g = run.equip(it); this.finish(g ? `Stary przedmiot rozłożony: +${g} zł` : ''); } },
      {
        label: () => (run.bag.length >= BAL.bagSize ? 'Plecak pełny' : `Do plecaka (${run.bag.length}/${BAL.bagSize})`),
        act: () => { if (run.bag.length < BAL.bagSize) { run.stash(it); this.finish(''); } },
      },
      { label: () => `Rozłóż (+${salvageGold(it, run.stats.greed)} zł, +${salvageShards(it)} odł.)`, act: () => { run.salvage(it); this.finish(''); } },
    ], LOOT_MENU[0], LOOT_MENU[1], LOOT_MENU[2], LOOT_ROW, { 2: LOOT_GAP, 3: LOOT_GAP });
    this.menu.boxed = true;
    // Seria łupu (0.44, playtest 2: po bossie 3 okna łupu pod rząd): ten i dalsze zwykłe przedmioty z kolejki naraz do
    // plecaka (pełny plecak: rozłożone); unikaty i legendy zostają w kolejce na osobne okno.
    const rest = () => run.pendingLoot.filter((l) => !special(l.item)).length;
    if (rest() > 0 && !special(it)) {
      this.menu.items.push({ label: () => `${tr('Take all to backpack')} (${rest() + 1})`, act: () => this.finish(takeAll(run, it)) });
    }
    sfx.play(it.rarity >= 3 || it.super || it.unique ? 'levelup' : 'chest');
  }

  private finish(note: string): void {
    this.note = note;
    this.done = true;
  }

  /** Zwraca true, gdy gracz podjął decyzję; `note` zawiera ewentualny komunikat. */
  update(input: Input): { done: boolean; note: string } {
    this.menu.update(input);
    return { done: this.done, note: this.note };
  }

  render(r: Renderer): void {
    const it = this.item, run = this.run;
    dim(r);
    const title = it.unique ? 'Unikat!' : this.title ?? (this.source === 'boss' ? 'Łup bossa!' : this.source === 'elite' ? 'Skrzynia elity!' : 'Przedmiot!');
    drawText(r.g, title, W / 2, 10, it.super ? C.yellow : itemColor(it), { align: 'center', scale: 2, outline: C.black });
    drawItemCard(r, it, 8, 34, 300, 168, run.equipment[run.slotFor(it)]);
    this.menu.render(r);
  }
}

/** Zarys ikony w pustym slocie. */
const SLOT_GHOST: Record<SlotId, string> = { weapon: 'it_sword', helmet: 'it_helm', armor: 'it_plate', gloves: 'it_gloves', boots: 'it_boots', ring1: 'it_ring', ring2: 'it_ring', amulet: 'it_amulet' };

/** Układ ekranu ekwipunku: założone (2 × 4), plecak (4 × 6, wszystkie 24 miejsca naraz), karta zaznaczonego przedmiotu i przyciski pod nią. */
const WORN_GRID: SlotId[] = ['weapon', 'helmet', 'armor', 'gloves', 'boots', 'amulet', 'ring1', 'ring2'];
const GRID_Y = 41, WORN_X = 8, WORN_S = 34, WORN_PX = 45, WORN_PY = 50;
const BAG_X = 101, BAG_S = 31, BAG_P = 33, BAG_COLS = 4;
const CARD = [238, 27, W - 242, 214] as const;
const BTN_Y = 246, BTN_H = 20;
const SALVAGE_BTN = [CARD[0], BTN_Y, 82, BTN_H] as const, RING_BTN = [324, BTN_Y, 66, BTN_H] as const;
/** Przerwa między działaniami na przedmiotach (s). */
const ACT_LOCK = 0.35;

/** Czy w plecaku czeka nowy przedmiot lepszy od założonego (przyciski „Plecak” na mapie i w sklepie pulsują). */
export const betterWaiting = (run: Run): boolean => run.bag.some((it) => it.fresh && itemVerdict(it, run.equipment[run.slotFor(it)]) > 0);

/**
 * Ekran ekwipunku. Klik albo strzałki tylko zaznaczają; zakłada i zdejmuje wyłącznie przycisk (Enter na klawiaturze, A na padzie).
 * X: rozłóż, R: które z dwóch miejsc na pierścień, Esc/I: wróć. Przekuwanie bonusów jest w kowadle (między poziomami).
 */
export class InventoryView {
  /** Zaznaczenie: slot (to, co noszę) albo przedmiot z plecaka. */
  private sel: SlotId | Item = 'weapon';
  /** Miejsce, na które trafi zaznaczony pierścień. */
  private ring: SlotId = 'ring1';
  private note = '';
  private noteT = 0;
  /** Przerwa po założeniu / rozłożeniu (s): podwójne stuknięcie nie cofa zakładania ani nie rozkłada następnego przedmiotu. */
  private lock = 0;

  constructor(private readonly run: Run) {
    // Start od nowego przedmiotu, żeby od razu było widać, co doszło.
    const fresh = this.bag().find((it) => it.fresh);
    if (fresh) this.select(fresh);
  }

  /** Plecak w stałej kolejności: rodzajami jak sloty, w rodzaju od najlepszego. */
  private bag(): Item[] {
    const ref = Math.max(1, ...this.run.bag.map((it) => it.ilvl)), order = (it: Item) => WORN_GRID.findIndex((s) => slotKind(s) === BASE_BY_ID[it.base].kind);
    return [...this.run.bag].sort((a, b) => order(a) - order(b) || itemScore(b, ref) - itemScore(a, ref));
  }

  /** Pola siatek z lewym górnym rogiem i bokiem: osiem slotów, potem przedmioty z plecaka. */
  private cells(): { key: SlotId | Item; x: number; y: number; s: number }[] {
    return [
      ...WORN_GRID.map((key, i) => ({ key, x: WORN_X + (i % 2) * WORN_PX, y: GRID_Y + (i >> 1) * WORN_PY, s: WORN_S })),
      ...this.bag().map((key, i) => ({ key, x: BAG_X + (i % BAG_COLS) * BAG_P, y: GRID_Y + Math.floor(i / BAG_COLS) * BAG_P, s: BAG_S })),
    ];
  }

  private select(key: SlotId | Item): void {
    this.sel = key;
    if (typeof key !== 'string') this.ring = this.run.slotFor(key);
  }

  /** Strzałki: najbliższe pole w danym kierunku. */
  private move(dx: number, dy: number): void {
    const cells = this.cells(), at = cells.find((c) => c.key === this.sel) ?? cells[0];
    let best = Infinity;
    for (const c of cells) {
      const x = c.x + c.s / 2 - at.x - at.s / 2, y = c.y + c.s / 2 - at.y - at.s / 2, along = x * dx + y * dy, side = Math.abs(x * dy) + Math.abs(y * dx);
      if (along < 12 || along + side * 2 >= best) continue;
      best = along + side * 2;
      this.select(c.key);
    }
  }

  /** Slot, do którego trafi przedmiot z plecaka. */
  private target(it: Item): SlotId {
    const slot = this.run.slotFor(it);
    return slotKind(slot) === 'ring' ? this.ring : slot;
  }

  /** Zaznaczony pierścień i oba miejsca zajęte: gracz wybiera, który zdejmie. */
  private ringChoice(): boolean {
    const { ring1, ring2 } = this.run.equipment;
    return typeof this.sel !== 'string' && BASE_BY_ID[this.sel.base].kind === 'ring' && !!ring1 && !!ring2;
  }

  /** Duży przycisk „Załóż” / „Zdejmij”; przy wyborze pierścienia węższy. */
  private wearBtn(): readonly [number, number, number, number] {
    const x = this.ringChoice() ? RING_BTN[0] + RING_BTN[2] + 4 : RING_BTN[0];
    return [x, BTN_Y, W - 4 - x, BTN_H];
  }

  private say(s: string): void {
    this.note = s;
    this.noteT = 2.5;
  }

  /** Zakłada zaznaczony przedmiot z plecaka albo zdejmuje założony. */
  private wear(): void {
    const run = this.run, sel = this.sel;
    if (this.lock > 0) return;
    if (typeof sel === 'string') {
      const it = run.equipment[sel];
      if (!it) return;
      if (run.unequip(sel)) this.select(it);
      else this.say('Plecak pełny');
    } else {
      const slot = this.target(sel), gold = run.equip(sel, slot);
      if (gold) this.say(`Plecak pełny, stary przedmiot rozłożony: +${gold} zł`);
      this.select(slot);
    }
    this.lock = ACT_LOCK;
    sfx.play('select');
  }

  private salvage(): void {
    const sel = this.sel, it = typeof sel === 'string' ? this.run.equipment[sel] : sel;
    if (!it || this.lock > 0) return;
    const i = this.bag().indexOf(it);
    this.lock = ACT_LOCK;
    this.say(`Rozłożono: +${this.run.salvage(it)} zł`);
    // Zaznaczenie przechodzi na następny przedmiot, więc kilka rozkłada się pod rząd bez celowania.
    const bag = this.bag();
    if (i >= 0) this.select(bag[Math.min(i, bag.length - 1)] ?? 'weapon');
    sfx.play('pickup');
  }

  private swapRing(): void {
    if (!this.ringChoice()) return;
    this.ring = this.ring === 'ring1' ? 'ring2' : 'ring1';
    sfx.play('select');
  }

  /** Zwraca true, gdy ekran ma zostać zamknięty. */
  update(input: Input, dt: number): boolean {
    this.noteT = Math.max(0, this.noteT - dt);
    this.lock = Math.max(0, this.lock - dt);
    if (input.pressed('back') || input.pressed('inventory') || input.pressed('pause') || backHit(input)) return this.close();
    if (input.pressed('left')) this.move(-1, 0);
    if (input.pressed('right')) this.move(1, 0);
    if (input.pressed('up')) this.move(0, -1);
    if (input.pressed('down')) this.move(0, 1);
    if (input.pressed('confirm')) this.wear();
    if (input.pressed('skip')) this.salvage();
    if (input.pressed('reroll')) this.swapRing();
    if (!input.pressed('click')) return false;
    const m = input.mouse, cell = this.cells().find((c) => inside(m.x, m.y, c.x, c.y, c.s, c.s));
    if (cell) { this.select(cell.key); sfx.play('select'); }
    else if (inside(m.x, m.y, ...this.wearBtn())) this.wear();
    else if (inside(m.x, m.y, ...SALVAGE_BTN)) this.salvage();
    else if (this.ringChoice() && inside(m.x, m.y, ...RING_BTN)) this.swapRing();
    return false;
  }

  /** Zamknięcie: przedmioty w plecaku przestają być „nowe”. */
  private close(): boolean {
    for (const it of this.run.bag) it.fresh = false;
    return true;
  }

  render(r: Renderer): void {
    const g = r.g, run = this.run, sel = this.sel, slotSel = typeof sel === 'string' ? sel : null;
    r.withAlpha(0.88, () => r.cover(C.black));
    backButton(r);
    drawText(g, 'Ekwipunek', 74, 5, C.yellow, { scale: 1.5, outline: C.black });
    drawText(g, `${fmt(Math.floor(run.gold))} gold`, W - 6, 9, C.gold, { align: 'right' });
    drawText(g, `${fmt(run.shards)} shards`, W - 70, 9, C.lgray, { align: 'right' });
    drawText(g, 'Worn', WORN_X, GRID_Y - 14, C.lavender);
    drawText(g, `Plecak ${run.bag.length}/${BAL.bagSize}`, BAG_X, GRID_Y - 14, run.bag.length >= BAL.bagSize ? C.salmon : C.lavender);
    for (let i = run.bag.length; i < BAL.bagSize; i++) r.withAlpha(0.45, () => slot(r, BAG_X + (i % BAG_COLS) * BAG_P, GRID_Y + Math.floor(i / BAG_COLS) * BAG_P, BAG_S, C.slate));
    const target = slotSel ? null : this.target(sel as Item);
    for (const c of this.cells()) {
      const worn = typeof c.key === 'string', it = worn ? run.equipment[c.key as SlotId] : (c.key as Item);
      const hot = hovered(c.x, c.y, c.s, c.s);
      drawItemSlot(r, it, c.x, c.y, c.s, c.key === sel, worn ? SLOT_GHOST[c.key as SlotId] : '');
      if (hot && c.key !== sel) r.roundFrame(c.x, c.y, c.s, c.s, 2, C.white, 0.75);
      if (worn) {
        // Miejsce, które zajmie zaznaczony przedmiot z plecaka.
        if (c.key === target) r.roundFrame(c.x - 1, c.y - 1, c.s + 2, c.s + 2, 3, C.lime, 1.5);
        const name = SLOTS.find((s) => s.id === c.key)!.name;
        drawText(g, name, c.x + c.s / 2, c.y + c.s + 2, c.key === target ? C.lime : C.lgray, { align: 'center', scale: Math.min(0.85, (WORN_PX - 2) / textWidth(name)) });
        continue;
      }
      if (itemVerdict(it!, run.equipment[run.slotFor(it!)]) > 0) upMark(r, c.x + 7, c.y + c.s - 7);
      // Zaznaczony slot: pasujące przedmioty zostają jasne, reszta przygasa.
      if (slotSel && slotKind(slotSel) !== BASE_BY_ID[it!.base].kind) r.withAlpha(0.65, () => r.rect(c.x, c.y, c.s, c.s, C.black));
    }
    if (this.noteT > 0) drawText(g, this.note, WORN_X, BTN_Y + 4, C.yellow, { scale: Math.min(1, (CARD[0] - WORN_X - 6) / textWidth(this.note)) });
    else { upMark(r, WORN_X + 6, BTN_Y + 10); drawText(g, 'better than what you wear', WORN_X + 16, BTN_Y + 4, C.lgray); }
    this.renderCard(r, slotSel ? run.equipment[slotSel] : (sel as Item), slotSel, target);
  }

  /** Karta zaznaczonego: z plecaka z tabelą porównania, założony z opisem, pusty slot z tym, co daje. */
  private renderCard(r: Renderer, it: Item | null, worn: SlotId | null, target: SlotId | null): void {
    const g = r.g;
    if (!it) {
      const fits = this.run.bag.some((b) => BASE_BY_ID[b.base].kind === slotKind(worn!));
      panel(r, ...CARD);
      drawText(g, fits ? 'Empty slot' : 'Nothing for this slot yet', CARD[0] + 10, CARD[1] + 8, C.white, { scale: 1.2 });
      wrapText(slotAbout(worn!), CARD[2] - 20).forEach((l, k) => drawText(g, l, CARD[0] + 10, CARD[1] + 30 + k * 12, C.lgray));
      return;
    }
    drawItemCard(r, it, ...CARD, worn ? undefined : this.run.equipment[target!], false, this.run.stats);
    button(r, ...SALVAGE_BTN, `Rozłóż +${fmt(salvageGold(it, this.run.stats.greed))}`);
    if (this.ringChoice()) button(r, ...RING_BTN, `Ring slot ${this.ring === 'ring1' ? 1 : 2}`, { col: C.lime });
    button(r, ...this.wearBtn(), worn ? 'Zdejmij' : 'Załóż', { active: !worn, scale: 1.2 });
  }
}

/** Zielona strzałka w górę: w plecaku czeka coś lepszego. */
function upMark(r: Renderer, x: number, y: number): void {
  const tri = (s: number, col: number) => {
    r.g.fillStyle = PAL[col];
    r.g.beginPath();
    r.g.moveTo(x, y - s); r.g.lineTo(x + s, y + s * 0.8); r.g.lineTo(x - s, y + s * 0.8);
    r.g.fill();
  };
  tri(5.5, C.black); tri(3.5, C.lime);
}
