import { W, H, type Renderer } from '../core/renderer';
import type { Input } from '../core/input';
import { C, PAL } from '../core/palette';
import { drawText, wrapText, textWidth } from '../core/font';
import { sfx } from '../core/audio';
import { tr } from '../core/i18n';
import { drawSprite } from '../gfx/sprites';
import { BAL } from '../data/balance';
import { fmt } from '../util/format';
import {
  RARITIES, BASE_BY_ID, SLOTS, slotAbout, slotKind, compareRows, itemScore, UNIQUE_BY_ID, forgeMul, UNIQUE_COLOR, implicitLine, statLine, statTotal, superLine, compareItems, itemVerdict, salvageGold, salvageShards, itemColor,
  type Item, type StatDiff, type LootSource, type SlotId,
} from '../data/items';
import type { Run } from '../game/run';
import type { Stats } from '../entities/types';
import { button, backButton, backHit, Menu, dim, panel, slot, inside, hovered, Scroll, pill, type Tip } from './widgets';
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
 * Karta przedmiotu: ikona, nazwa w kolorze rzadkości, rzadkość i poziom, bonus bazowy, afiksy,
 * super-bonus (złoty), sumy statystyk gracza w nawiasach (gdy podano `stats`), tagi synergii (prawy dół), opcjonalnie miejsce na przyciski przekucia przy bonusach
 * (zwraca pozycje Y wierszy bonusów) i — gdy podano `cmp` — różnice względem założonego przedmiotu (zielone/czerwone).
 */
export function drawItemCard(r: Renderer, it: Item, x: number, y: number, w: number, h: number, cmp?: Item | null, rerollButtons = false, stats?: Stats): number[] {
  const g = r.g, R = RARITIES[it.rarity], base = BASE_BY_ID[it.base], col = itemColor(it);
  const uniq = it.unique ? UNIQUE_BY_ID[it.unique] : null;
  panel(r, x, y, w, h, col);
  const cx = x + 22, cy = y + 22;
  r.withAlpha(0.25, () => r.circle(cx, cy, 15, col, true));
  r.withAlpha(0.7, () => r.circle(cx, cy, 12, C.black, true));
  r.circle(cx, cy, 13, col);
  drawSprite(g, base.icon, cx, cy, { scale: 1 + (it.rarity >= 2 ? 1 : 0) });
  let ly = y + 8;
  for (const line of wrapText(it.name, w - 50).slice(0, 2)) {
    drawText(g, line, x + 40, ly, col, { shadow: C.black });
    ly += 11;
  }
  drawText(g, `${uniq ? 'Unikat:' : R.name[base.gender]} ${base.name.toLowerCase()}, poz. ${it.ilvl}${it.upg ? `, +${it.upg}` : ''}`, x + 40, Math.max(ly, y + 19), C.lavender);
  ly = y + 40;
  const tags = itemTags(it);
  if (tags.length) drawTagIcons(r, tags, x + w - 14 - ((tags.length - 1) * 18) / 2, y + h - 14);
  const bottom = y + h - (tags.length ? 30 : cmp !== undefined ? 26 : 14);
  const affixY: number[] = [];
  // Porównanie z założonym przedmiotem: zmiana przy wierszu bonusu (↑ lepiej, ↓ gorzej) zamiast drugiej listy;
  // osobno tylko statystyki, które ma wyłącznie założony przedmiot. Sumy w nawiasach wtedy pomijane (za długie wiersze).
  const diffs = cmp ? compareItems(it, cmp) : [];
  const totals = stats && !cmp;
  const shown = new Set<StatDiff['stat']>();
  const diffOf = (k: StatDiff['stat']): StatDiff | undefined => {
    if (shown.has(k)) return undefined;
    shown.add(k);
    return diffs.find((d) => d.stat === k);
  };
  const line = (s: string, col: number, tw = w - 16, d?: StatDiff) => {
    for (const [i, l] of wrapText(s, d ? tw - 36 : tw).entries()) {
      if (ly > bottom) return;
      drawText(g, l, x + 8, ly, col);
      // Zmiana względem założonego: pigułka statusu (zielona = lepiej, czerwona = gorzej) przy prawej krawędzi.
      if (i === 0 && d) pill(r, x + w - 7, ly + 1, `${d.better ? '↑' : '↓'}${d.short}`, d.better ? C.lime : C.red, 'right');
      ly += 11;
    }
  };
  // Suma „(obecnie X)” raz na statystykę, przy jej ostatnim wierszu (0.62, playtest: dwa wiersze krytyka z tym samym „now 17%”).
  const lastOf = new Map<string, number>([[it.implicit.stat, -1], ...it.affixes.map((a, i): [string, number] => [a.stat, i])]);
  const total = (stat: keyof Stats, i: number) => (totals && lastOf.get(stat) === i ? ` (${statTotal(stat, stats!)})` : '');
  line(implicitLine(it) + total(it.implicit.stat, -1), C.white, w - 16, diffOf(it.implicit.mode === 'mul' ? 'mul' : it.implicit.stat));
  r.rect(x + 8, ly + 1, w - 16, 1, C.slate);
  ly += 4;
  const k = forgeMul(it);
  it.affixes.forEach((a, i) => {
    if (ly <= bottom) affixY.push(ly);
    line(statLine(a.stat, a.value * (a.stat === 'amount' ? 1 : k)) + total(a.stat, i), C.cyan, rerollButtons ? w - 34 : w - 16, diffOf(a.stat));
  });
  if (it.super) {
    ly += 2;
    line(superLine(it), C.yellow);
  }
  if (uniq) {
    ly += 2;
    line(uniq.desc, UNIQUE_COLOR);
  }
  // Kuźnia: Przebudzenie (+9, x2 od +15) i pęknięcie.
  const lvl = it.upg ?? 0;
  if (lvl >= 9) {
    const awk = AWAKENINGS[base.kind];
    ly += 2;
    line(`${awk.name}: ${awk.desc(lvl >= 15 ? 2 : 1)}`, it.cracked ? C.dgray : C.cyan);
  }
  if (it.cracked) line(`Pęknięty: wartości -${Math.round((1 - BAL.forge.crackMul) * 100)}%, napraw w kowadle`, C.red);
  if (cmp === undefined) return affixY;
  // Werdykt porównania (BoardUI: pigułka statusu) w lewym dolnym rogu karty: wszystkie zmiany w jedną stronę albo ocena
  // przedmiotu (itemScore, ta sama co przy automatycznym zakładaniu) przy zmianach mieszanych.
  if (cmp) {
    const v = itemVerdict(it, cmp);
    pill(r, x + 8, y + h - 13, v > 0 ? 'Better' : v < 0 ? 'Worse' : 'Similar', v > 0 ? C.lime : v < 0 ? C.red : C.gold);
  } else pill(r, x + 8, y + h - 13, 'Empty slot', C.lime);
  ly += 3;
  if (!cmp) return affixY;
  const rest = diffs.filter((d) => !shown.has(d.stat));
  if (!diffs.length) line('Bez zmian w statystykach.', C.lavender);
  for (const d of rest) line(d.text, d.better ? C.lime : C.red);
  if (cmp.super && cmp.super.id !== it.super?.id) line(`Tracisz: ${superLine(cmp).split(':')[0]}`, C.red);
  if (cmp.unique && cmp.unique !== it.unique) line(`Tracisz efekt: ${cmp.name}`, C.red);
  return affixY;
}

/**
 * Nakładka łupu: nowy przedmiot obok aktualnie założonego w tym slocie.
 * Wybór: załóż / do plecaka / rozłóż na złoto.
 */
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
    ], W / 2, 211, 200, 14);
    // Seria łupu (0.44, playtest 2: po bossie 3 okna łupu pod rząd): ten i dalsze zwykłe przedmioty z kolejki naraz do
    // plecaka (pełny plecak: rozłożone); unikaty i legendy zostają w kolejce na osobne okno.
    const rest = () => run.pendingLoot.filter((l) => !special(l.item)).length;
    if (rest() > 0 && !special(it)) {
      this.menu.items.push({ label: () => `${tr('Take all to backpack')} (${rest() + 1})`, act: () => this.finish(takeAll(run, it)) });
      this.menu.y -= 14;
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
    const cur = run.equipment[run.slotFor(it)];
    // Przy czwartej opcji („Wszystko do plecaka”) karty niższe, żeby menu ich nie zasłaniało.
    const ch = this.menu.items.length > 3 ? 152 : 168;
    // Pusty slot: jeden szerszy panel (nie ma z czym porównać), inaczej nowy obok założonego.
    if (!cur) {
      drawItemCard(r, it, W / 2 - 150, 40, 300, ch, null, false, run.stats);
    } else {
      drawItemCard(r, it, 18, 40, 216, ch, cur, false, run.stats);
      pill(r, 246 + 108, 29, 'Założone', C.lavender, 'center');
      drawItemCard(r, cur, 246, 40, 216, ch, undefined, false, run.stats);
    }
    this.menu.render(r);
  }
}

/** Zarys ikony w pustym slocie. */
const SLOT_GHOST: Record<SlotId, string> = { weapon: 'it_sword', helmet: 'it_helm', armor: 'it_plate', gloves: 'it_gloves', boots: 'it_boots', ring1: 'it_ring', ring2: 'it_ring', amulet: 'it_amulet' };

/**
 * Układ „Duże wiersze”: po lewej osiem slotów z nazwami tego, co noszę, po prawej lista przedmiotów pasujących do zaznaczonego
 * slotu, od najlepszego. Nie trzeba szukać w siatce ikon, co do czego pasuje, ani porównywać przedmiotów z różnych slotów.
 */
const SLOT_X = 4, SLOT_W = 168, SLOT_Y = 27, SLOT_H = 27;
const LIST = [176, 27, W - 180, H - 27 - 27] as const;
/** Wysokość wiersza przedmiotu bez linii zmian, odstęp i wysokość linii zmian. */
const ROW_BASE = 30, ROW_GAP = 4, LINE = 11;
const BTN_Y = H - 22;
const BEST_BTN = [SLOT_X, BTN_Y, SLOT_W, 18] as const, SALVAGE_BTN = [176, BTN_Y, 110, 18] as const, EQUIP_BTN = [290, BTN_Y, W - 294, 18] as const;

/**
 * Ekran ekwipunku. Góra/dół: przedmiot na liście, lewo/prawo: slot, Enter: załóż / zdejmij, X: rozłóż, R: najlepsze, Esc/I: wróć.
 * Klik zaznacza, klik w zaznaczony działa jak Enter. Przekuwanie bonusów jest w kowadle (między poziomami).
 */
export class InventoryView {
  private list = new Scroll();
  private slot = 0;
  /** Zaznaczony wiersz listy; 0 = założony przedmiot, gdy slot nie jest pusty. */
  private row = 0;
  private note = '';
  private noteT = 0;

  constructor(private readonly run: Run) {
    // Start od slotu z nowym przedmiotem, żeby od razu było widać, co doszło.
    const fresh = run.bag.find((it) => it.fresh);
    if (fresh) this.select(SLOTS.findIndex((s) => s.id === run.slotFor(fresh)));
  }

  private get slotId(): SlotId {
    return SLOTS[this.slot].id;
  }

  /** Przedmioty z plecaka pasujące do slotu, od najlepszego. */
  private fitting(slot: SlotId): Item[] {
    const cur = this.run.equipment[slot], all = this.run.bag.filter((it) => BASE_BY_ID[it.base].kind === slotKind(slot));
    const ref = Math.max(1, cur?.ilvl ?? 1, ...all.map((it) => it.ilvl));
    return all.sort((a, b) => itemScore(b, ref) - itemScore(a, ref));
  }

  /** Wiersze listy: założony (jeśli jest) i pasujące z plecaka. */
  private rows(): Item[] {
    const cur = this.run.equipment[this.slotId], fit = this.fitting(this.slotId);
    return cur ? [cur, ...fit] : fit;
  }

  /** Zaznacza slot i najlepszy pasujący przedmiot (albo założony, gdy nic nie pasuje). */
  private select(slot: number): void {
    this.slot = (slot + SLOTS.length) % SLOTS.length;
    this.row = this.run.equipment[this.slotId] && this.rows().length > 1 ? 1 : 0;
    this.list.reset();
  }

  private say(s: string): void {
    this.note = s;
    this.noteT = 2.5;
  }

  /** Najlepszy ekwipunek (przycisk / R): Run.autoEquip. */
  private best(): void {
    const n = this.run.autoEquip().length;
    this.say(n ? `${tr('Best gear equipped')} (${n})` : tr('You already wear the best items'));
    this.select(this.slot);
    sfx.play(n ? 'pickup' : 'select');
  }

  private activate(): void {
    const run = this.run, it = this.rows()[this.row];
    if (!it) return;
    if (it === run.equipment[this.slotId]) {
      if (!run.unequip(this.slotId)) this.say('Plecak pełny');
    } else {
      const gold = run.equip(it, this.slotId);
      if (gold) this.say(`Plecak pełny, stary przedmiot rozłożony: +${gold} zł`);
    }
    this.row = 0;
    this.list.reset();
    sfx.play('select');
  }

  private salvage(): void {
    const it = this.rows()[this.row];
    if (!it) return;
    this.say(`Rozłożono: +${this.run.salvage(it)} zł`);
    this.row = Math.max(0, Math.min(this.row, this.rows().length - 1));
    sfx.play('pickup');
  }

  /** Linie zmian przedmiotu względem założonego: krótkie kawałki „+10% Szybkość ruchu” łamane do szerokości wiersza. */
  private changes(it: Item): { t: string; col: number; x: number; line: number }[] {
    const cur = this.run.equipment[this.slotId], worn = it === cur, out: { t: string; col: number; x: number; line: number }[] = [];
    let x = 0, line = 0;
    const put = (t: string, col: number) => {
      const w = textWidth(t);
      if (x > 0 && x + w > LIST[2] - 50) { x = 0; line++; }
      out.push({ t, col, x, line });
      x += w + 10;
    };
    for (const d of compareRows(it, worn ? null : cur).filter((r) => r.dir).sort((a, b) => b.dir - a.dir)) put(`${d.delta} ${tr(d.name)}`, worn ? C.lgray : d.dir > 0 ? C.lime : C.salmon);
    if (!out.length) put(tr('Bez zmian w statystykach.'), C.lavender);
    const para = (t: string, col: number) => { for (const l of wrapText(tr(t), LIST[2] - 50)) { x = LIST[2]; put(l, col); } };
    if (it.super) para(superLine(it), C.yellow);
    if (it.unique) para(UNIQUE_BY_ID[it.unique].desc, UNIQUE_COLOR);
    if ((it.upg ?? 0) >= 9) { const a = AWAKENINGS[BASE_BY_ID[it.base].kind]; para(`${a.name}: ${a.desc(it.upg! >= 15 ? 2 : 1)}`, C.cyan); }
    if (it.cracked) para(`Pęknięty: wartości -${Math.round((1 - BAL.forge.crackMul) * 100)}%, napraw w kowadle`, C.salmon);
    if (!worn && cur?.super && cur.super.id !== it.super?.id) para(`Tracisz: ${superLine(cur).split(':')[0]}`, C.salmon);
    if (!worn && cur?.unique && cur.unique !== it.unique) para(`Tracisz efekt: ${cur.name}`, C.salmon);
    return out;
  }

  /** Wysokość wiersza przedmiotu. */
  private rowH(it: Item): number {
    return ROW_BASE + LINE * (1 + Math.max(0, ...this.changes(it).map((c) => c.line)));
  }

  /** Zwraca true, gdy ekran ma zostać zamknięty. */
  update(input: Input, dt: number): boolean {
    this.list.update(input, ...LIST);
    this.noteT = Math.max(0, this.noteT - dt);
    if (input.pressed('back') || input.pressed('inventory') || input.pressed('pause') || backHit(input)) return this.close();
    const n = Math.max(1, this.rows().length);
    if (input.pressed('left')) this.select(this.slot - 1);
    if (input.pressed('right')) this.select(this.slot + 1);
    if (input.pressed('up')) this.reveal((this.row + n - 1) % n);
    if (input.pressed('down')) this.reveal((this.row + 1) % n);
    if (input.pressed('confirm')) this.activate();
    if (input.pressed('skip')) this.salvage();
    if (input.pressed('reroll')) this.best();
    if (!input.pressed('click')) return false;
    const m = input.mouse;
    if (inside(m.x, m.y, ...EQUIP_BTN)) this.activate();
    else if (inside(m.x, m.y, ...SALVAGE_BTN)) this.salvage();
    else if (inside(m.x, m.y, ...BEST_BTN)) this.best();
    else if (inside(m.x, m.y, SLOT_X, SLOT_Y, SLOT_W, SLOTS.length * SLOT_H)) { this.select(Math.floor((m.y - SLOT_Y) / SLOT_H)); sfx.play('select'); }
    else if (inside(m.x, m.y, ...LIST)) {
      let y = LIST[1] - Math.round(this.list.y);
      this.rows().some((it, i) => {
        const h = this.rowH(it), hit = m.y >= y && m.y < y + h;
        y += h + ROW_GAP;
        if (hit && this.row === i) this.activate();
        else if (hit) { this.row = i; sfx.play('select'); }
        return hit;
      });
    }
    return false;
  }

  /** Zaznacza wiersz i przewija listę tak, żeby był widoczny. */
  private reveal(i: number): void {
    this.row = i;
    const rows = this.rows(), y = rows.slice(0, i).reduce((s, it) => s + this.rowH(it) + ROW_GAP, 0), h = rows[i] ? this.rowH(rows[i]) : 0;
    this.list.y = Math.min(y, Math.max(this.list.y, y + h - LIST[3]));
  }

  /** Zamknięcie: przedmioty w plecaku przestają być „nowe”. */
  private close(): boolean {
    for (const it of this.run.bag) it.fresh = false;
    return true;
  }

  render(r: Renderer): void {
    const g = r.g, run = this.run;
    r.withAlpha(0.88, () => r.cover(C.black));
    backButton(r);
    drawText(g, 'Ekwipunek', 74, 5, C.yellow, { scale: 1.5, outline: C.black });
    drawText(g, `Plecak ${run.bag.length}/${BAL.bagSize}`, LIST[0] + 4, 9, C.lgray);
    drawText(g, `${fmt(Math.floor(run.gold))} gold`, W - 6, 9, C.gold, { align: 'right' });
    drawText(g, `${fmt(run.shards)} shards`, W - 70, 9, C.lgray, { align: 'right' });
    SLOTS.forEach((s, i) => this.renderSlot(r, s.id, s.name, SLOT_Y + i * SLOT_H, i === this.slot));
    const rows = this.rows(), it = rows[this.row], worn = !!it && it === run.equipment[this.slotId];
    if (!rows.length) {
      panel(r, LIST[0], LIST[1], LIST[2], 62);
      drawText(g, 'Nothing for this slot yet', LIST[0] + 10, LIST[1] + 6, C.white, { scale: 1.2 });
      wrapText(slotAbout(this.slotId), LIST[2] - 20).forEach((l, k) => drawText(g, l, LIST[0] + 10, LIST[1] + 26 + k * 12, C.lgray));
    }
    const oy = this.list.begin(r, LIST[0] - 2, LIST[1] - 1, LIST[2] + 4, LIST[3] + 1);
    let y = LIST[1] - oy;
    rows.forEach((x, i) => { const h = this.rowH(x); this.renderRow(r, x, y, h, i === this.row); y += h + ROW_GAP; });
    this.list.end(r, y + oy - LIST[1], ...LIST);
    button(r, ...BEST_BTN, 'Best gear [R]', { col: C.lime });
    if (it) {
      button(r, ...SALVAGE_BTN, `Rozłóż +${fmt(salvageGold(it, run.stats.greed))}`);
      button(r, ...EQUIP_BTN, worn ? 'Zdejmij' : 'Załóż', { active: !worn, scale: 1.2 });
    }
    if (this.noteT > 0) {
      const w = textWidth(this.note) + 16;
      r.roundRect(W / 2 - w / 2, H - 44, w, 16, 3, C.black);
      drawText(g, this.note, W / 2, H - 42, C.yellow, { align: 'center' });
    }
  }

  /** Wiersz slotu: ikona, nazwa slotu, nazwa założonego przedmiotu i ile lepszych czeka w plecaku. */
  private renderSlot(r: Renderer, id: SlotId, name: string, y: number, on: boolean): void {
    const g = r.g, it = this.run.equipment[id], h = SLOT_H - 3, w = SLOT_W;
    hovered(SLOT_X, y, w, h);
    r.roundRect(SLOT_X, y, w, h, 3, on ? C.slate : C.navy);
    r.roundFrame(SLOT_X, y, w, h, 3, on ? C.white : C.slate, on ? 1.5 : 0.75);
    drawItemSlot(r, it, SLOT_X + 2, y + 2, 20, false, SLOT_GHOST[id]);
    drawText(g, name, SLOT_X + 27, y, C.lavender);
    const better = this.fitting(id).filter((b) => itemVerdict(b, it) > 0).length, bw = better ? 24 : 0;
    const text = it ? tr(it.name) : tr('empty'), l = wrapText(text, w - 32 - bw);
    drawText(g, l.length > 1 ? `${l[0]}...` : text, SLOT_X + 27, y + 11, it ? itemColor(it) : C.dgray);
    if (!better) return;
    r.roundRect(SLOT_X + w - 26, y + 5, 22, 14, 3, C.black);
    upMark(r, SLOT_X + w - 19, y + 12);
    drawText(g, String(better), SLOT_X + w - 9, y + 6, C.lime, { align: 'center' });
  }

  /** Wiersz przedmiotu: ikona, nazwa, werdykt i kolorowe zmiany. */
  private renderRow(r: Renderer, it: Item, y: number, h: number, on: boolean): void {
    const g = r.g, x = LIST[0], w = LIST[2] - 3, cur = this.run.equipment[this.slotId], worn = it === cur, base = BASE_BY_ID[it.base];
    if (y > LIST[1] + LIST[3] || y + h < LIST[1]) return;
    r.roundRect(x, y, w, h, 4, on ? C.slate : C.navy);
    r.roundFrame(x + 0.5, y + 0.5, w - 1, h - 1, 4, on ? C.white : C.slate, on ? 1.5 : 0.75);
    drawItemSlot(r, it, x + 6, y + 6, 26, false);
    const v = itemVerdict(it, cur), [text, col] = worn ? ['Worn now', C.lgray] : !cur ? ['Empty slot', C.lime] : v > 0 ? ['Better', C.lime] : v < 0 ? ['Worse', C.salmon] : ['Similar', C.gold];
    const vw = textWidth(text) * 1.2;
    drawText(g, text, x + w - 8, y + 3, col, { align: 'right', scale: 1.2 });
    drawText(g, it.name, x + 38, y + 3, itemColor(it), { scale: Math.min(1.15, (w - 54 - vw) / textWidth(it.name)) });
    drawText(g, `${it.unique ? 'Unikat:' : RARITIES[it.rarity].name[base.gender]} ${base.name.toLowerCase()}, poz. ${it.ilvl}${it.upg ? `, +${it.upg}` : ''}`, x + 38, y + 15, on ? C.lgray : C.lavender, { scale: 0.9 });
    for (const c of this.changes(it)) drawText(g, c.t, x + 38 + c.x, y + 27 + c.line * LINE, c.col);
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
