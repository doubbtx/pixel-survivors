import { tr } from '../core/i18n';
import { W, H, type Renderer } from '../core/renderer';
import type { Input } from '../core/input';
import { C } from '../core/palette';
import { drawText, wrapText, textWidth } from '../core/font';
import { rng } from '../core/rng';
import { sfx } from '../core/audio';
import { drawSprite } from '../gfx/sprites';
import { BAL } from '../data/balance';
import { fmt } from '../util/format';
import {
  RARITIES, BASE_BY_ID, SLOTS, salvageGold, salvageShards, superLine, statLine, forgeMul, itemColor, upgradeItem, compareRows,
  type Item,
} from '../data/items';
import { MATERIALS, MAT_BY_ID, SCROLLS, FORGE_TIERS, AWAKENINGS, CRAFTS, type MatId, type ScrollId } from '../data/forge';
import {
  nextStep, forgeChance, failRisks, forgeGold, forgeBlock, forgeAttempt, repairCost, repairItem, OUTCOME_COL,
  craft, craftBlock, craftChance, craftGold,
  type ForgeOpts, type ForgeOutcome,
} from '../systems/forge';
import {
  anvilCost, anvilReroll, anvilRerollAll, anvilRarity, anvilTransfer, anvilUpgradeCost, rerollAllCost, upgradeAnvil,
  type AnvilResult, type Cost,
} from '../systems/anvil';
import type { Run } from '../game/run';
import { drawItemSlot, itemTip } from './items';
import { button, backButton, backHit, ember, fitText, hovered, inside, ring, Scroll, sectionTitle } from './widgets';
import { hintShowing } from './hints';

/** Lista przedmiotów po lewej i kolumna działań po prawej (te same miejsca co w ekwipunku, ui/items.ts). */
const LIST = [4, 27, 172, H - 54] as const;
const COL_X = 180, COL_W = W - 184, COL_Y = 27;
/** Zwinięty wiersz przedmiotu, odstęp, nagłówek części listy (Założone / Plecak) i linia bonusu w rozwiniętym wierszu. */
const ITEM_H = 25, ITEM_GAP = 3, HEAD_H = 12, BONUS_LH = 10;
/** Wiersz działania i odstęp; pod wierszami pasek z opisem, komunikatem albo podpowiedzią. */
const ROW_H = 34, ROW_GAP = 3, ROWS_H = 5 * (ROW_H + ROW_GAP), INFO_Y = COL_Y + ROWS_H;
const BTN_Y = H - 22, BTN_H = 18;
const ANVIL_BTN = [4, BTN_Y, 232, BTN_H] as const, WORKSHOP_BTN = [240, BTN_Y, W - 244, BTN_H] as const, MAIN_BTN = [COL_X, BTN_Y, COL_W, BTN_H] as const;
/** Przerwa po działaniu (s): podwójne stuknięcie nie płaci drugi raz ani nie rozkłada następnego przedmiotu. */
const ACT_LOCK = 0.35;

type Stage = 'pick' | 'ops' | 'reroll' | 'target' | 'forge' | 'craft';

/** Kuźnia: przełączniki zwojów i trybu ryzyka (klawisze 1-4) w dwóch kolumnach pod tabelą. */
const OPT_KEYS: (ScrollId | 'risk')[] = ['bless', 'dragon', 'talisman', 'risk'];
const OPT_Y = 200, OPT_H = 21, OPT_W = (COL_W - 4) / 2;
const optRect = (i: number): [number, number, number, number] => [COL_X + (i % 2) * (OPT_W + 4), OPT_Y + Math.floor(i / 2) * (OPT_H + 2), OPT_W, OPT_H];
/** Krótkie opisy zwojów (pełne nazwy w data/forge.ts). */
const OPT_LABEL: Record<ScrollId, string> = { bless: 'Błogosławieństwo: bez spadku', dragon: 'Zwój smoka: +15% szansy', talisman: 'Talizman: bez pęknięcia' };
/** Warsztat: wysokość wiersza przepisu. */
const CRAFT_H = 43;
/** Czas animacji młota (s) i pokazywania wyniku. */
const HAMMER_T = 0.9, RESULT_T = 2.2;

const pct = (v: number): string => `${Math.round(v * 100)}%`;
const chanceCol = (v: number): number => (v >= 0.5 ? C.lime : v >= 0.2 ? C.yellow : C.salmon);

/** Składnik ceny: ikona (albo sam napis), wartość i kolor (łososiowy = brakuje). */
interface Price { icon?: string; text: string; col: number }

/** Wiersz działania. `chance` = szansa powodzenia; `info` = opis pod listą; `opens` = tylko otwiera następny krok; bez `act` = niedostępne. */
interface Op { icon: string; name: string; col: number; info: string; chance?: number; price?: Price[]; opens?: boolean; act?: () => void }

/** Przedmiot po udanym kuciu z przyrostem `step` każdej wartości (podgląd na kopii). */
function forged(it: Item, step: number): Item {
  const c = structuredClone(it);
  upgradeItem(c, () => step);
  return c;
}

/**
 * Kowadło w układzie „Duże wiersze”: po lewej lista przedmiotów (założone, potem plecak) z nazwą i slotem, zaznaczony pokazuje
 * swoje bonusy; po prawej działania z ceną i szansą. Kuźnia (ulepszenie do +15, data/forge.ts) pokazuje skutek jako „teraz / po”.
 * Góra / dół wybiera, Enter albo klik działa, Esc wraca o krok. Na dotyku płatne działanie wymaga drugiego stuknięcia.
 */
export class AnvilView {
  private stage: Stage = 'pick';
  private list = new Scroll();
  /** Zaznaczony przedmiot (indeks w `items`), działanie, bonus do przekucia (0 = wszystkie) i przepis warsztatu. */
  private sel = 0;
  private opSel = 0;
  private bonusSel = 0;
  private craftSel = 0;
  /** Dawca super-bonusu (etap 'target'). */
  private donor: Item | null = null;
  /** Ostatnie miejsce kursora (null przed pierwszą klatką): kursor w spoczynku nie nadpisuje wyboru klawiaturą / padem. */
  private lastMouse: [number, number] | null = null;
  private lock = 0;
  private note = '';
  private noteT = 0;
  private noteBad = false;
  /** Kuźnia: wybrane zwoje i tryb ryzyka, animacja młota, wynik ostatniej próby, potwierdzenie ryzyka. */
  private opts: ForgeOpts = { bless: false, dragon: false, talisman: false, risk: false };
  /** Pad / strzałki w kuźni: zaznaczona opcja (-1 = brak, mysz i klawisze 1-4 działają bez niej). */
  private optSel = -1;
  private hammer = 0;
  private result: { text: string; outcome: ForgeOutcome; t: number } | null = null;
  private confirmRisk = false;
  private sparks: { x: number; y: number; vx: number; vy: number; t: number }[] = [];

  /** `onChange` — po każdej udanej operacji (zapis runu). */
  constructor(private readonly run: Run, private readonly onChange: () => void) {}

  /** Założone w kolejności slotów, potem plecak. */
  private items(): { it: Item; slot: string; worn: boolean }[] {
    const eq = this.run.equipment;
    return [
      ...SLOTS.filter((s) => eq[s.id]).map((s) => ({ it: eq[s.id]!, slot: s.name, worn: true })),
      ...this.run.bag.map((it) => ({ it, slot: SLOTS.find((s) => s.kind === BASE_BY_ID[it.base].kind)!.name, worn: false })),
    ];
  }

  private item(): Item | null {
    return this.items()[this.sel]?.it ?? null;
  }

  private say(note: string, bad: boolean): void {
    this.note = note;
    this.noteT = 2.5;
    this.noteBad = bad;
  }

  private apply(res: AnvilResult): void {
    this.say(res.note, !res.ok);
    this.lock = ACT_LOCK;
    sfx.play(res.ok ? 'levelup' : 'hurt');
    if (res.ok) this.onChange();
  }

  private go(stage: Stage): void {
    this.stage = stage;
    this.lock = ACT_LOCK;
    this.confirmRisk = false;
    this.optSel = -1;
    this.noteT = 0;
    this.result = null;
    if (stage !== 'target') this.donor = null;
    sfx.play('select');
  }

  private salvage(it: Item): void {
    const shards = salvageShards(it), gold = this.run.salvage(it);
    this.apply({ ok: true, note: `Rozłożono: +${fmt(gold)} zł, +${shards} odł.` });
    this.reveal(Math.max(0, Math.min(this.sel, this.items().length - 1)));
    this.stage = 'pick';
  }

  // --- ceny i działania ---

  private gold(n: number): Price {
    return { icon: 'coin', text: fmt(n), col: this.run.gold >= n ? C.white : C.salmon };
  }

  /** Materiał: zapas i potrzeba, np. „3/2”. */
  private mat(id: MatId, n: number): Price {
    return { icon: MAT_BY_ID[id].icon, text: `${this.run.mats[id]}/${n}`, col: this.run.mats[id] >= n ? C.white : C.salmon };
  }

  private cost(c: Cost): Price[] {
    return [this.gold(c.gold), { icon: 'sh_shard', text: fmt(c.shards), col: this.run.shards >= c.shards ? C.white : C.salmon }];
  }

  private forgeOp(it: Item): Op {
    const run = this.run, up = it.upg ?? 0, step = nextStep(it);
    if (it.cracked) {
      const c = repairCost(run, it);
      return { icon: 'ex_anvil', name: 'Repair the crack', col: C.salmon, chance: 1, price: [this.mat('ore', c.ore), this.gold(c.gold)], info: `A cracked item has its values lowered by ${pct(1 - BAL.forge.crackMul)}.`, act: () => this.apply(repairItem(run, it)) };
    }
    if (!step) return { icon: 'ex_anvil', name: 'Kuźnia: maksymalny poziom +15', col: C.orange, info: 'This item cannot be forged any higher.' };
    return {
      icon: 'ex_anvil', name: `Kuźnia: +${up} > +${up + 1}`, col: C.orange, chance: forgeChance(it, this.opts).total, price: [this.mat(step.mat, step.count), this.gold(forgeGold(run, it))],
      info: 'Raises every value of the item. Shows the result and the risk before you strike.', opens: true, act: () => this.go('forge'),
    };
  }

  /** Działania na przedmiocie, zawsze w tej samej kolejności (niedostępne przygaszone, z powodem w opisie). */
  private ops(it: Item): Op[] {
    const run = this.run, next = RARITIES[it.rarity + 1], gender = BASE_BY_ID[it.base].gender;
    const quality: Op = { icon: 'sh_upgrade', name: 'Better quality', col: next?.color ?? C.orange, info: 'This item already has the best quality.' };
    const reforge: Op = { icon: 'sh_dice', name: 'Reforge bonuses', col: C.cyan, info: it.unique ? 'Unikatu nie da się przekuć' : 'Brak bonusów do przekucia' };
    const move: Op = { icon: 'sh_scroll', name: 'Move the super-bonus', col: C.yellow, info: 'This item has no super-bonus.' };
    if (next) Object.assign(quality, {
      name: `Quality: ${tr(RARITIES[it.rarity].name[gender])} > ${tr(next.name[gender])}`, chance: 1, price: this.cost(anvilCost(run, 'rarity', it)),
      info: `Values +${pct(next.power / RARITIES[it.rarity].power - 1)} and a new random bonus.`, act: () => this.apply(anvilRarity(run, it)),
    });
    if (!it.unique && it.affixes.length) Object.assign(reforge, {
      chance: 1, price: [{ text: 'from', col: C.lavender }, ...this.cost(anvilCost(run, 'reroll', it))],
      info: 'Swaps one bonus, or all of them, for other random ones.', opens: true, act: () => { this.bonusSel = 0; this.go('reroll'); },
    });
    if (it.super) Object.assign(move, {
      chance: 1, price: [{ text: 'price depends on the target', col: C.lavender }],
      info: `${tr(superLine(it))}. ${tr('Goes to another item, this one is lost.')}`, opens: true, act: () => { this.donor = it; this.go('target'); },
    });
    return [this.forgeOp(it), quality, reforge, move, {
      icon: 'sh_shard', name: 'Salvage', col: C.salmon, chance: 1, info: 'The item is lost. You get gold and shards.', act: () => this.salvage(it),
      price: [{ icon: 'coin', text: `+${fmt(salvageGold(it, run.stats.greed))}`, col: C.lime }, { icon: 'sh_shard', text: `+${salvageShards(it)}`, col: C.lime }],
    }];
  }

  /** Wiersze przekuwania: wszystkie bonusy naraz, potem każdy osobno. */
  private bonuses(it: Item): Op[] {
    const run = this.run, k = forgeMul(it), one = this.cost(anvilCost(run, 'reroll', it));
    return [
      { icon: 'sh_dice', name: 'All bonuses at once', col: C.cyan, info: 'Cheaper than one by one. The new bonuses are random.', price: this.cost(rerollAllCost(run, it)), act: () => this.apply(anvilRerollAll(run, it)) },
      ...it.affixes.map((a, i): Op => ({
        icon: '', name: statLine(a.stat, a.value * (a.stat === 'amount' ? 1 : k)), col: C.slate, info: 'Only this bonus changes, into another random one.', price: one, act: () => this.apply(anvilReroll(run, it, i)),
      })),
    ];
  }

  // --- lista przedmiotów ---

  private bonusLines(it: Item): [string, number][] {
    return itemTip(it).lines!.flatMap(([t, col]) => wrapText(t, (LIST[2] - 16) / 0.9).map((l): [string, number] => [l, col]));
  }

  /** Prostokąty wierszy listy (y od jej góry, bez przewinięcia) i nagłówki obu części. */
  private layout(): { rows: { y: number; h: number }[]; bagY: number; h: number } {
    const items = this.items(), rows: { y: number; h: number }[] = [];
    let y = HEAD_H, bagY = -1;
    items.forEach(({ it, worn }, i) => {
      if (!worn && bagY < 0) { bagY = i ? y : 0; y = bagY + HEAD_H; }
      const h = ITEM_H + (i === this.sel ? this.bonusLines(it).length * BONUS_LH + 4 : 0);
      rows.push({ y, h });
      y += h + ITEM_GAP;
    });
    return { rows, bagY, h: y };
  }

  /** Zaznacza przedmiot i przewija listę tak, żeby był widoczny (z nagłówkiem nad pierwszym). */
  private reveal(i: number): void {
    this.sel = i;
    const row = this.layout().rows[i];
    if (row) this.list.y = Math.min(i ? row.y : 0, Math.max(this.list.y, row.y + row.h - LIST[3]));
  }

  // --- wejście ---

  /** Przełącza zwój (gdy jest w zapasie) albo tryb ryzyka. */
  private toggle(k: ScrollId | 'risk'): void {
    if (k !== 'risk' && !this.opts[k] && (this.run.scrolls[k] ?? 0) <= 0) { this.say('Brak zwoju w zapasie', true); sfx.play('hurt'); return; }
    this.opts[k] = !this.opts[k];
    this.confirmRisk = false;
    sfx.play('select');
  }

  /** Start próby kucia: sprawdzenie, potwierdzenie ryzyka zniszczenia, animacja młota (wynik po jej końcu). */
  private strike(it: Item): void {
    const block = forgeBlock(this.run, it, this.opts);
    if (block) { this.say(block, true); sfx.play('hurt'); return; }
    if (this.opts.risk && failRisks(it, this.opts).crack > 0 && !this.confirmRisk) {
      this.confirmRisk = true;
      this.lock = ACT_LOCK;
      this.say('Risk mode: the item can be DESTROYED. Strike once more to forge.', true);
      return;
    }
    this.confirmRisk = false;
    this.noteT = 0;
    this.hammer = HAMMER_T;
    this.result = null;
  }

  /** Koniec animacji: rzut i wynik (zwoje z zapasu zużyte, odznaczone gdy się skończyły). */
  private finishStrike(it: Item): void {
    const res = forgeAttempt(this.run, it, this.opts);
    this.result = { text: res.note, outcome: res.outcome, t: RESULT_T };
    for (const k of ['bless', 'dragon', 'talisman'] as ScrollId[]) if ((this.run.scrolls[k] ?? 0) <= 0) this.opts[k] = false;
    sfx.play(res.outcome === 'success' ? 'levelup' : res.outcome === 'destroy' ? 'explode' : 'hurt');
    this.onChange();
    this.lock = ACT_LOCK;
    if (res.outcome !== 'destroy' && nextStep(it) && !it.cracked) return;
    // Koniec kucia (zniszczony, pęknięty, +15): wynik przechodzi do paska pod działaniami.
    this.say(res.note, res.outcome !== 'success');
    this.stage = res.outcome === 'destroy' ? 'pick' : 'ops';
    this.reveal(Math.max(0, Math.min(this.sel, this.items().length - 1)));
  }

  /** Iskry spod młota albo z przepisu warsztatu. */
  private spark(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i++) this.sparks.push({ x, y, vx: rng.range(-70, 70), vy: rng.range(-110, -30), t: rng.range(0.3, 0.6) });
  }

  private smelt(): void {
    if (this.lock > 0) return;
    const res = craft(this.run, CRAFTS[this.craftSel]);
    this.apply(res);
    if (res.ok) this.spark(COL_X + 20, COL_Y + this.craftSel * (CRAFT_H + ROW_GAP) + 16, 12);
  }

  private transfer(): void {
    const to = this.item();
    if (!to || !this.donor) return;
    const res = anvilTransfer(this.run, this.donor, to);
    this.apply(res);
    if (!res.ok) return;
    this.donor = null;
    this.stage = 'pick';
    this.reveal(this.items().findIndex((x) => x.it === to));
  }

  /** Prostokąt wiersza działania / bonusu: `n` wierszy w tej samej wysokości kolumny (najwyżej ROW_H każdy). */
  private rowRect(i: number, n: number): [number, number, number, number] {
    const h = Math.min(ROW_H, (ROWS_H - (n - 1) * ROW_GAP) / n);
    return [COL_X, COL_Y + i * (h + ROW_GAP), COL_W, h];
  }

  /** Wspólna obsługa wierszy działań: strzałki i Enter (`focused`), mysz (najechanie zaznacza, klik działa), dotyk (drugie stuknięcie działa). Zwraca zaznaczenie. */
  private updateRows(input: Input, rows: Op[], sel: number, focused: boolean, moved: boolean): number {
    const n = rows.length, m = input.mouse;
    if (focused) {
      if (input.pressed('up')) { sel = (sel + n - 1) % n; sfx.play('hover'); }
      if (input.pressed('down')) { sel = (sel + 1) % n; sfx.play('hover'); }
    }
    let go = focused && input.pressed('confirm');
    rows.forEach((o, i) => {
      if (!inside(m.x, m.y, ...this.rowRect(i, n))) return;
      const pick = () => { sel = i; if (this.stage === 'pick') this.stage = 'ops'; };
      if (moved && input.lastDevice !== 'touch') pick();
      if (!input.pressed('click') || this.lock > 0) return;
      // Klik w zaznaczony wiersz działa, w inny tylko zaznacza (dotyk, a myszą po rozłożeniu, gdy kursor stoi w miejscu).
      if (o.opens || (this.stage !== 'pick' && sel === i)) go = true;
      pick();
    });
    if (go && this.lock <= 0) {
      const o = rows[sel];
      if (o.act) o.act();
      else { this.say(o.info, true); sfx.play('hurt'); }
    }
    return sel;
  }

  /** Etap kuźni: klawisze 1-4 przełączają zwoje i ryzyko (pad: krzyżak i RB), Enter / przycisk kuje. */
  private updateForge(input: Input, it: Item): void {
    (['n1', 'n2', 'n3', 'n4'] as const).forEach((n, i) => { if (input.pressed(n)) this.toggle(OPT_KEYS[i]); });
    const n = OPT_KEYS.length, step = (input.pressed('down') ? 2 : 0) + (input.pressed('right') ? 1 : 0) - (input.pressed('up') ? 2 : 0) - (input.pressed('left') ? 1 : 0);
    if (step) this.optSel = this.optSel < 0 ? 0 : (this.optSel + step + n) % n;
    if (input.pressed('skip') && this.optSel >= 0) this.toggle(OPT_KEYS[this.optSel]);
    const m = input.mouse, click = input.pressed('click');
    if (click) OPT_KEYS.forEach((k, i) => { if (inside(m.x, m.y, ...optRect(i))) this.toggle(k); });
    if (this.lock <= 0 && (input.pressed('confirm') || (click && inside(m.x, m.y, ...MAIN_BTN)))) this.strike(it);
  }

  /** Warsztat: strzałki wybierają przepis, Enter / przycisk / drugi klik w ten sam przetapia. */
  private updateCraft(input: Input): void {
    const n = CRAFTS.length, m = input.mouse;
    if (input.pressed('up')) this.craftSel = (this.craftSel + n - 1) % n;
    if (input.pressed('down')) this.craftSel = (this.craftSel + 1) % n;
    if (input.pressed('confirm')) this.smelt();
    if (!input.pressed('click')) return;
    if (inside(m.x, m.y, ...MAIN_BTN)) this.smelt();
    else CRAFTS.forEach((_, i) => {
      if (!inside(m.x, m.y, COL_X, COL_Y + i * (CRAFT_H + ROW_GAP), COL_W, CRAFT_H)) return;
      if (this.craftSel === i) this.smelt();
      this.craftSel = i;
    });
  }

  /** Klik w przedmiot na liście: zaznacza go (poza przenoszeniem super-bonusu wraca do działań). */
  private clickItem(input: Input): boolean {
    const m = input.mouse;
    if (!input.pressed('click') || !inside(m.x, m.y, ...LIST)) return false;
    const y = m.y - LIST[1] + Math.round(this.list.y), i = this.layout().rows.findIndex((row) => y >= row.y && y < row.y + row.h);
    if (i < 0) return true;
    if (this.stage !== 'target') this.go('pick');
    else sfx.play('select');
    this.reveal(i);
    return true;
  }

  /** Zwraca true, gdy kowadło ma zostać zamknięte. */
  update(input: Input, dt: number): boolean {
    this.noteT = Math.max(0, this.noteT - dt);
    this.lock = Math.max(0, this.lock - dt);
    for (const s of this.sparks) { s.t -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 200 * dt; }
    this.sparks = this.sparks.filter((s) => s.t > 0);
    if (this.result) { this.result.t -= dt; if (this.result.t <= 0) this.result = null; }
    const it = this.item();
    // Animacja młota (3 uderzenia z iskrami), potem wynik.
    if (this.hammer > 0 && it) {
      const before = Math.floor((HAMMER_T - this.hammer) / 0.3);
      this.hammer -= dt;
      if (Math.floor((HAMMER_T - this.hammer) / 0.3) > before) { sfx.play('hit'); this.spark(COL_X + 24, COL_Y + 26, 10); }
      if (this.hammer <= 0) this.finishStrike(it);
      return false;
    }
    const m = input.mouse, moved = this.lastMouse !== null && (m.x !== this.lastMouse[0] || m.y !== this.lastMouse[1]), n = this.items().length;
    this.lastMouse = [m.x, m.y];
    this.list.update(input, ...LIST);
    if (input.pressed('back') || input.pressed('pause') || backHit(input)) {
      if (this.stage === 'pick') return true;
      this.go(this.stage === 'ops' || this.stage === 'craft' ? 'pick' : 'ops');
      return false;
    }
    if (this.clickItem(input)) return false;
    if (this.stage === 'craft') { this.updateCraft(input); return false; }
    if (this.stage === 'pick' || this.stage === 'ops') {
      const click = (b: readonly [number, number, number, number]) => input.pressed('click') && inside(m.x, m.y, ...b);
      if (input.pressed('reroll') || click(ANVIL_BTN)) { if (this.lock <= 0) this.apply(upgradeAnvil(this.run)); return false; }
      if (input.pressed('banish') || click(WORKSHOP_BTN)) { this.go('craft'); return false; }
    }
    if (!it) return false;
    if (this.stage === 'forge') { this.updateForge(input, it); return false; }
    if (this.stage === 'reroll') { this.bonusSel = this.updateRows(input, this.bonuses(it), this.bonusSel, true, moved); return false; }
    if (this.stage === 'ops') {
      if (input.pressed('left')) { this.go('pick'); return false; }
      this.opSel = this.updateRows(input, this.ops(it), this.opSel, true, moved);
      return false;
    }
    if (input.pressed('up')) { this.reveal((this.sel + n - 1) % n); sfx.play('hover'); }
    if (input.pressed('down')) { this.reveal((this.sel + 1) % n); sfx.play('hover'); }
    if (this.stage === 'target') {
      if (this.lock <= 0 && (input.pressed('confirm') || (input.pressed('click') && inside(m.x, m.y, ...MAIN_BTN)))) this.transfer();
      return false;
    }
    if (input.pressed('confirm') || input.pressed('right')) { this.opSel = 0; this.go('ops'); return false; }
    this.opSel = this.updateRows(input, this.ops(it), this.opSel, false, moved);
    return false;
  }

  // --- rysowanie ---

  render(r: Renderer): void {
    const run = this.run, it = this.item();
    r.withAlpha(0.88, () => r.cover(C.black));
    backButton(r);
    drawText(r.g, this.stage === 'craft' ? 'Workshop' : 'Kowadło', 74, 5, C.yellow, { scale: 1.5, outline: C.black });
    this.renderStock(r);
    this.renderList(r);
    if (this.stage === 'craft') this.renderCraft(r);
    else if (!it) {
      this.frame(r, COL_X, COL_Y, COL_W, 40, false, C.slate);
      drawText(r.g, 'No items to work on', COL_X + 10, COL_Y + 12, C.white, { scale: 1.2 });
    } else if (this.stage === 'forge') this.renderForge(r, it);
    else if (this.stage === 'target') this.renderTarget(r, it);
    else if (this.stage === 'reroll') this.renderRows(r, this.bonuses(it), this.bonusSel, true);
    else this.renderRows(r, this.ops(it), this.opSel, this.stage === 'ops');
    for (const sp of this.sparks) r.rect(sp.x, sp.y, 2, 2, sp.t > 0.3 ? C.yellow : C.orange);
    if (this.stage === 'pick' || this.stage === 'ops') {
      const max = run.anvilLevel >= BAL.anvilUpgrade.max, c = anvilUpgradeCost(run);
      const label = max ? `Kowadło poziom ${run.anvilLevel} (max)` : `[R] Ulepsz kowadło (poz. ${run.anvilLevel}): ${fmt(c.gold)} zł, ${fmt(c.shards)} odł.`;
      button(r, ...ANVIL_BTN, label, { accent: C.orange, col: max ? C.gold : undefined, scale: Math.min(1, (ANVIL_BTN[2] - 8) / textWidth(label)) });
      button(r, ...WORKSHOP_BTN, '[B] Warsztat: przetapianie materiałów', { accent: C.orange });
    }
  }

  /** Zapasy w nagłówku: materiały, zwoje, złoto i odłamki. */
  private renderStock(r: Renderer): void {
    const g = r.g, run = this.run;
    let x = W - 6;
    const put = (icon: string, text: string, col: number, gap: number) => {
      drawText(g, text, x, 7, col, { align: 'right' });
      x -= textWidth(text) + 9;
      drawSprite(g, icon, x, 13);
      x -= gap;
    };
    put('sh_shard', fmt(run.shards), C.cyan, 13);
    put('coin', fmt(Math.floor(run.gold)), C.gold, 16);
    for (const s of [...SCROLLS].reverse()) put(s.icon, String(run.scrolls[s.id]), run.scrolls[s.id] ? s.color : C.lavender, 11);
    x -= 6;
    for (const m of [...MATERIALS].reverse()) put(m.icon, String(run.mats[m.id]), run.mats[m.id] ? m.color : C.lavender, 11);
  }

  /** Tło wiersza (jak na liście awansu i w ekwipunku): zaznaczony jaśniejszy z białą ramką, pasek w kolorze kategorii. */
  private frame(r: Renderer, x: number, y: number, w: number, h: number, on: boolean, col: number): void {
    if (on) ember(r, x, y, w, h, 4);
    r.roundRect(x, y, w, h, 4, on ? C.slate : C.navy);
    r.roundFrame(x, y, w, h, 4, on ? C.white : C.slate, on ? 1.5 : 0.75);
    r.rect(x + 1.5, y + 4, 2.5, h - 8, col);
  }

  private renderList(r: Renderer): void {
    const g = r.g, items = this.items(), { rows, bagY, h: total } = this.layout(), bag = `Plecak ${this.run.bag.length}/${BAL.bagSize}`;
    const y0 = LIST[1] - this.list.begin(r, LIST[0] - 2, LIST[1] - 1, LIST[2] + 4, LIST[3] + 1), w = LIST[2] - 3;
    if (bagY !== 0) sectionTitle(r, 'Założone', LIST[0] + 2, y0, w - 4);
    if (bagY >= 0) sectionTitle(r, bag, LIST[0] + 2, y0 + bagY, w - 4);
    items.forEach(({ it, slot }, i) => {
      const y = y0 + rows[i].y, h = rows[i].h, on = i === this.sel, x = LIST[0], tx = x + 29;
      if (y > LIST[1] + LIST[3] || y + h < LIST[1]) return;
      hovered(x, y, w, h);
      this.frame(r, x, y, w, h, on, it === this.donor ? C.orange : itemColor(it));
      drawItemSlot(r, it, x + 6, y + 2.5, 20, false);
      drawText(g, it === this.donor ? 'Gives its super-bonus' : slot, tx, y + 1, it === this.donor ? C.orange : C.lavender, { scale: 0.9 });
      drawText(g, it.name, tx, y + 11, itemColor(it), { scale: Math.min(1, (w - 33) / textWidth(it.name)) });
      if (on) this.bonusLines(it).forEach(([l, col], k) => drawText(g, l, x + 8, y + ITEM_H + 1 + k * BONUS_LH, col, { scale: 0.9 }));
    });
    this.list.end(r, total, ...LIST);
  }

  /** Cena w jednym rzędzie od `x`; zwraca szerokość (`draw` = false: tylko pomiar). */
  private drawPrice(r: Renderer, price: Price[], x: number, y: number, draw = true): number {
    const x0 = x;
    for (const p of price) {
      if (p.icon) { if (draw) drawSprite(r.g, p.icon, x + 7, y + 6); x += 16; }
      if (draw) drawText(r.g, p.text, x, y, p.col);
      x += textWidth(p.text) + 10;
    }
    return x - x0 - 10;
  }

  /** Wiersze działań albo bonusów: nazwa, szansa po prawej, cena pod nazwą (w niskich wierszach obok niej). */
  private renderRows(r: Renderer, rows: Op[], sel: number, focused: boolean): void {
    const g = r.g;
    rows.forEach((o, i) => {
      const [x, y, w, h] = this.rowRect(i, rows.length), on = focused && i === sel, off = !o.act, low = h < 30 || (!off && o.chance === undefined), tx = x + (o.icon ? 38 : 12);
      hovered(x, y, w, h);
      this.frame(r, x, y, w, h, on, off ? C.slate : o.col);
      if (o.icon) r.withAlpha(off ? 0.4 : 1, () => drawSprite(g, o.icon, x + 21, y + h / 2, { scale: h < 30 ? 1 : 1.5 }));
      const pw = low && o.price ? this.drawPrice(r, o.price, 0, 0, false) : 0;
      const room = w - (tx - x) - 10 - (low ? pw + 8 : 40), ns = Math.min(low ? 1 : 1.2, room / textWidth(o.name));
      drawText(g, o.name, tx, low ? y + h / 2 - 6 * ns : y + 2, off ? C.lavender : C.white, { scale: ns });
      if (low && o.price) this.drawPrice(r, o.price, x + w - 8 - pw, y + h / 2 - 6);
      else if (o.price) this.drawPrice(r, o.price, tx, y + 18);
      else drawText(g, o.info, tx, y + 18, C.lavender, { scale: Math.min(1, (w - (tx - x) - 10) / textWidth(o.info)) });
      if (o.chance !== undefined) drawText(g, pct(o.chance), x + w - 8, y + 2, chanceCol(o.chance), { align: 'right', scale: 1.2 });
      if (o.chance !== undefined) drawText(g, 'chance', x + w - 8, y + 18, C.lavender, { align: 'right', scale: 0.9 });
    });
    const o = rows[sel];
    this.renderInfo(r, focused ? (o.act ? o.info : '') : 'Pick an item on the left, then what to do with it.');
  }

  /** Pasek pod wierszami: komunikat po działaniu albo opis zaznaczonego działania (ustępuje podpowiedzi z HINT_BOX). */
  private renderInfo(r: Renderer, text: string): void {
    if (hintShowing()) return;
    const bad = this.noteBad, on = this.noteT > 0;
    fitText(r, [[on ? this.note : text, on ? (bad ? C.salmon : C.lime) : C.lgray]], COL_X + 4, INFO_Y + 3, COL_W - 8, BTN_Y - INFO_Y - 6);
  }

  /** Przenoszenie super-bonusu: co przechodzi, skąd, dokąd i za ile. */
  private renderTarget(r: Renderer, to: Item): void {
    const g = r.g, from = this.donor!, same = from === to, block = same ? 'Wybierz inny przedmiot' : to.unique ? 'Unikat nie przyjmie super-bonusu' : '';
    const row = (y: number, it: Item, head: string, note: string, col: number) => {
      this.frame(r, COL_X, y, COL_W, 44, false, itemColor(it));
      drawItemSlot(r, it, COL_X + 9, y + 9, 26, false);
      drawText(g, head, COL_X + 42, y + 2, C.lavender);
      drawText(g, it.name, COL_X + 42, y + 14, itemColor(it), { scale: Math.min(1.15, (COL_W - 50) / textWidth(it.name)) });
      drawText(g, note, COL_X + 42, y + 29, col, { scale: Math.min(1, (COL_W - 50) / textWidth(note)) });
    };
    fitText(r, [['Super-bonus to move', C.lavender], [superLine(from), C.yellow]], COL_X + 4, COL_Y, COL_W - 8, 44);
    row(COL_Y + 48, from, 'From', 'This item will be lost', C.salmon);
    if (!same) row(COL_Y + 96, to, 'To', block || (to.super ? `${tr('Replaces')}: ${tr(superLine(to).split(':')[0])}` : 'Has no super-bonus yet'), block || to.super ? C.salmon : C.lime);
    if (!block) {
      drawText(g, 'Price', COL_X + 4, COL_Y + 148, C.lavender);
      this.drawPrice(r, this.cost(anvilCost(this.run, 'transfer', to)), COL_X + 14 + textWidth('Price'), COL_Y + 148);
    }
    this.renderInfo(r, 'Pick the item on the left that should get the super-bonus.');
    button(r, ...MAIN_BTN, block || '[Enter] Move the super-bonus', { active: !block, col: block ? C.salmon : undefined });
  }

  /** Warsztat: przepisy (wynik, składniki z zapasem, odłamki, złoto, szansa). */
  private renderCraft(r: Renderer): void {
    const g = r.g, run = this.run;
    CRAFTS.forEach((c, i) => {
      const y = COL_Y + i * (CRAFT_H + ROW_GAP), out = MAT_BY_ID[c.out], ch = craftChance(run, c);
      hovered(COL_X, y, COL_W, CRAFT_H);
      this.frame(r, COL_X, y, COL_W, CRAFT_H, i === this.craftSel, out.color);
      drawSprite(g, out.icon, COL_X + 21, y + CRAFT_H / 2, { scale: 1.5 });
      drawText(g, out.name, COL_X + 38, y + 3, out.color, { scale: 1.2 });
      drawText(g, `x${run.mats[c.out]}`, COL_X + 44 + textWidth(out.name) * 1.2, y + 5, C.lavender);
      this.drawPrice(r, [
        ...(Object.entries(c.need) as [MatId, number][]).map(([id, n]) => this.mat(id, n)),
        ...(c.shards ? [{ icon: 'sh_shard', text: `${run.shards}/${c.shards}`, col: run.shards >= c.shards ? C.white : C.salmon }] : []),
        this.gold(craftGold(run, c)),
      ], COL_X + 38, y + 22);
      drawText(g, pct(ch), COL_X + COL_W - 8, y + 3, chanceCol(ch), { align: 'right', scale: 1.2 });
      drawText(g, 'chance', COL_X + COL_W - 8, y + 22, C.lavender, { align: 'right', scale: 0.9 });
    });
    this.renderInfo(r, 'A failure loses half of the materials. A better anvil raises the chance.');
    const block = craftBlock(run, CRAFTS[this.craftSel]);
    button(r, ...MAIN_BTN, block ?? '[Enter] Smelt', { active: !block, col: block ? C.salmon : undefined });
  }

  /** Tabela „Teraz / Po”: wartości po udanym kuciu jako zakres (przyrost jest losowy) i nagrody progu. */
  private forgeRows(it: Item): { name: string; old: string; next: string }[] {
    const A = BAL.anvil, lo = compareRows(forged(it, A.upgradeMin), it), hi = compareRows(forged(it, A.upgradeMax), it), to = (it.upg ?? 0) + 1, first = to > (it.peak ?? 0);
    const rows = lo.map((a, i) => ({ name: a.name, old: a.old, next: a.next === hi[i].next ? a.next : `${a.next} - ${hi[i].next}` }));
    if (to === 3 && first) rows.push({ name: 'New bonus', old: '', next: 'random' });
    if (to === 9) rows.push({ name: 'Przebudzenie', old: '', next: AWAKENINGS[BASE_BY_ID[it.base].kind].name });
    if (to === 12 && first) rows.push({ name: 'Super-bonus', old: '', next: it.super ? '+50%' : 'random' });
    return rows;
  }

  /**
   * Panel kuźni: przedmiot z poziomami, ceną i szansą w pierścieniu, tabela „Teraz / Po”, skutki porażki, najbliższy próg,
   * zwoje z trybem ryzyka i przycisk Kuj. W trakcie animacji młot uderza w kowadło, potem duży napis wyniku.
   */
  private renderForge(r: Renderer, it: Item): void {
    const g = r.g, run = this.run, x = COL_X, y = COL_Y, lvl = it.upg ?? 0, s = nextStep(it);
    if (!s) return;
    this.frame(r, x, y, COL_W, 44, false, this.opts.risk ? C.red : C.orange);
    // Kowadło, przedmiot i młot (unosi się i opada przy każdym z 3 uderzeń).
    const ax = x + 25, ph = this.hammer > 0 ? ((HAMMER_T - this.hammer) % 0.3) / 0.3 : 0, hy = y + 24 - (this.hammer > 0 ? Math.round(Math.abs(Math.sin(ph * Math.PI)) * 14) : 0);
    r.rect(ax - 16, y + 32, 32, 4, C.dgray); r.rect(ax - 10, y + 36, 20, 4, C.slate); r.rect(ax - 16, y + 32, 32, 1, C.lgray);
    drawSprite(g, BASE_BY_ID[it.base].icon, ax, y + 22, { scale: 1.5, flash: this.hammer > 0 && Math.floor(this.hammer * 10) % 3 === 0 });
    r.rect(ax + 12, hy - 6, 10, 7, C.lgray); r.rect(ax + 12, hy - 6, 10, 2, C.white); r.rect(ax + 22, hy - 3, 9, 2, C.brown);
    const ch = forgeChance(it, this.opts), risks = failRisks(it, this.opts), tx = x + 62;
    if (this.result) {
      const big = { success: 'SUCCESS!', fail: 'FAILED', down: 'LEVEL DROPPED!', crack: 'CRACKED!', destroy: 'DESTROYED!' }[this.result.outcome], col = OUTCOME_COL[this.result.outcome];
      drawText(g, big, tx, y + 3, col, { scale: 1.8, outline: C.black });
      drawText(g, this.result.text, tx, y + 28, col, { scale: Math.min(1, 180 / textWidth(this.result.text)) });
    } else {
      drawText(g, it.name, tx, y + 2, itemColor(it), { scale: Math.min(1, 180 / textWidth(it.name)) });
      drawText(g, `+${lvl} > +${lvl + 1}`, tx, y + 11, C.yellow, { scale: 1.5, outline: C.black });
      const mat = this.mat(s.mat, s.count);
      this.drawPrice(r, [{ ...mat, text: `${tr(MAT_BY_ID[s.mat].name)} ${mat.text}` }, this.gold(forgeGold(run, it))], tx, y + 29);
    }
    ring(r, x + COL_W - 24, y + 22, 16, 4, ch.total, chanceCol(ch.total));
    drawText(g, pct(ch.total), x + COL_W - 24, y + 16, chanceCol(ch.total), { align: 'center' });
    // Składniki szansy i skutki porażki tłumaczone po kawałku przed złożeniem listy (wzorzec z całą listą we wstawce łapał nie ten kawałek).
    const parts = [pct(ch.base), ch.pity && tr(`pity ${pct(ch.pity)}`), ch.dragon && tr(`dragon ${pct(ch.dragon)}`), ch.risk && tr(`risk ${pct(ch.risk)}`)].filter(Boolean);
    const fail = [risks.down > 0 && tr(`level drop ${pct(risks.down)}`), risks.crack > 0 && tr(`${this.opts.risk ? 'DESTROYED' : 'crack'} ${pct(risks.crack)}`)].filter(Boolean).join(', ') || 'you only lose the material';
    const notes: [string, number][] = [];
    if (parts.length > 1) notes.push([`${tr('Chance')}: ${parts.join(' + ')} = ${pct(ch.total)}`, chanceCol(ch.total)]);
    if (ch.total < 1) notes.push([`On failure: ${fail}`, risks.crack ? (this.opts.risk ? C.red : C.salmon) : C.lgray]);
    // Najbliższy próg kuźni (Przebudzenie z opisem dla typu przedmiotu). Nagrody +3 i +12 z tej próby stoją już w tabeli.
    const tier = FORGE_TIERS.find((t) => t.at > lvl), awk = AWAKENINGS[BASE_BY_ID[it.base].kind];
    if (tier && !(tier.at === lvl + 1 && (tier.at === 3 || tier.at === 12))) notes.push([`Próg +${tier.at} ${tier.name}: ${tier.at === 9 ? `${awk.name}: ${awk.desc(1)}` : tier.desc}`, C.cyan]);
    const lines = notes.flatMap(([t, col]) => wrapText(t, (COL_W - 12) / 0.95).map((l): [string, number] => [l, col])), ny = OPT_Y - 4 - lines.length * 10.5;
    lines.forEach(([l, col], i) => drawText(g, l, x + 6, ny + i * 10.5, col, { scale: 0.95 }));
    this.renderTable(r, this.forgeRows(it), y + 47, ny - 2);
    // Zwoje i tryb ryzyka: komunikat o braku zwoju albo ryzyku zastępuje etykietę przycisku Kuj.
    OPT_KEYS.forEach((k, i) => {
      const [ox, oy, w, h] = optRect(i), on = this.opts[k], none = k !== 'risk' && !run.scrolls[k], col = k === 'risk' ? C.red : C.lime;
      const label = k === 'risk' ? `Risk: +${pct(BAL.forge.risk)}, crack destroys` : `${tr(OPT_LABEL[k])} (${run.scrolls[k]})`;
      hovered(ox, oy, w, h);
      r.roundRect(ox, oy, w, h, 3, on ? C.slate : C.navy);
      r.roundFrame(ox, oy, w, h, 3, i === this.optSel ? C.yellow : on ? col : C.slate, on || i === this.optSel ? 1.25 : 0.75);
      r.rect(ox + 5, oy + 7, 7, 7, C.black);
      if (on) r.rect(ox + 6, oy + 8, 5, 5, col);
      drawText(g, String(i + 1), ox + 16, oy + 4, C.lavender);
      drawText(g, label, ox + 24, oy + 4, on ? (k === 'risk' ? C.salmon : C.white) : none ? C.lavender : C.lgray, { scale: Math.min(1, (w - 28) / textWidth(label)) });
    });
    const block = this.noteT > 0 && this.noteBad ? this.note : forgeBlock(run, it, this.opts), label = this.hammer > 0 ? 'Kucie...' : block ?? '[Enter] Kuj';
    button(r, ...MAIN_BTN, label, { accent: this.opts.risk ? C.red : C.gold, col: block ? C.salmon : undefined, active: !block && this.hammer <= 0, scale: Math.min(1, (COL_W - 8) / textWidth(label)) });
  }

  /** Tabela w pasie `y`..`bottom`: przy wielu bonusach niższe wiersze zamiast ucinania. */
  private renderTable(r: Renderer, rows: { name: string; old: string; next: string }[], y: number, bottom: number): void {
    const g = r.g, x = COL_X, w = COL_W, rh = Math.min(13, (bottom - y) / (rows.length + 1)), sc = Math.min(1, rh / 12), cNew = x + w - 6, cOld = cNew - 92, at = { align: 'right', scale: sc } as const;
    r.rect(x, y, w, rh - 1, C.black);
    drawText(g, 'Stat', x + 6, y, C.lavender, { scale: sc });
    drawText(g, 'Now', cOld, y, C.lavender, at);
    drawText(g, 'After', cNew, y, C.white, at);
    rows.forEach((d, i) => {
      const ry = y + (i + 1) * rh;
      if (i % 2) r.withAlpha(0.35, () => r.rect(x, ry, w, rh, C.black));
      drawText(g, d.name, x + 6, ry, C.lgray, { scale: sc });
      drawText(g, d.old || '-', cOld, ry, d.old ? C.lgray : C.dgray, at);
      drawText(g, d.next, cNew, ry, d.next === d.old ? C.lgray : C.lime, at);
    });
  }
}
