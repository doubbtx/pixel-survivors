import { W, H, type Renderer } from '../core/renderer';
import type { Input } from '../core/input';
import { C } from '../core/palette';
import { drawText, wrapText, textWidth } from '../core/font';
import { tr } from '../core/i18n';
import { sfx } from '../core/audio';
import { drawSprite } from '../gfx/sprites';
import { RARITIES } from '../data/items';
import { SYNERGY_BY_TAG, tierOf } from '../data/synergies';
import { generateOptions, offerCount, applyOption, canBanish, optionScore, reachesThreshold, type Option, type Recipe } from '../systems/levelup';
import type { Run } from '../game/run';
import { button, inside, slot, cardIcon, ember, REROLL_GUARD } from './widgets';
import { nextThreshold } from './synergies';
import { hintShowing } from './hints';

/**
 * Awans jako lista: każda opcja to duży wiersz przez całą szerokość, czytany od lewej (co to jest, co daje, do czego prowadzi).
 * Kolumny są w tych samych miejscach w każdym wierszu, a cały wiersz jest przyciskiem (wygodnym dla kciuka).
 */
const ROW_X = 6, ROW_W = W - 12, LIST_Y = 26, LIST_H = 218, ROW_GAP = 4;
/** Kolumny wiersza (od jego lewej krawędzi): ikona, tekst, „prowadzi do”. */
const TEXT_X = 62, LEAD_X = 322;
const BTN_Y = H - 20, BTN_H = 18;

/** Kolor kategorii opcji: jakość ulepszenia, ewolucja i brakujący składnik na złoto, nowość jasna. */
function accentOf(o: Option): number {
  if (o.quality) return RARITIES[o.quality].color;
  if (o.evoPiece || ['evolve', 'abilityEvolve', 'passiveEvolve', 'fusion'].includes(o.kind)) return C.gold;
  return o.kind === 'augment' ? C.cyan : o.kind === 'weaponNew' || o.kind === 'passiveNew' ? C.white : C.lavender;
}

/** Wiersz jednej opcji. */
function drawRow(r: Renderer, run: Run, o: Option, i: number, x: number, y: number, h: number, selected: boolean, best: boolean, warn: boolean): void {
  const g = r.g, col = accentOf(o), tx = x + TEXT_X, tw = LEAD_X - TEXT_X - 10, small = h < 60;
  if (selected) ember(r, x, y, ROW_W, h, 4);
  r.roundRect(x, y, ROW_W, h, 4, selected ? C.slate : C.navy);
  r.roundFrame(x, y, ROW_W, h, 4, warn ? C.red : selected ? C.white : C.slate, selected ? 1.5 : 0.75);
  r.rect(x + 1.5, y + 4, 3, h - 8, col);
  drawText(g, String(i + 1), x + 12, y + h / 2 - 8, selected ? C.white : C.lavender, { align: 'center', scale: 1.3 });
  cardIcon(r, o.icon, x + 39, y + h / 2, col);
  // Nazwa duża, za nią rodzaj w kolorze jakości; pod nimi pełny opis i powód polecenia.
  const kind = o.evoPiece ? 'Evolution piece!' : o.tag, ks = textWidth(kind), ns = Math.min(1.4, (tw - ks - 8) / textWidth(o.name));
  drawText(g, o.name, tx, y + 3 + (1.4 - ns) * 6, C.white, { scale: ns });
  drawText(g, kind, tx + textWidth(o.name) * ns + 8, y + 6, col);
  const why = best ? `Recommended: ${recommendWhy(run, o)}` : '', top = y + 20, room = h - 22 - (why ? 12 : 0);
  const sc = [1.1, 1, 0.9].find((k) => wrapText(o.desc, tw / k).length * 11 * k <= room) ?? 0.8;
  wrapText(o.desc, tw / sc).forEach((l, k) => drawText(g, l, tx, top + k * 11 * sc, C.white, { scale: sc }));
  if (why) drawText(g, why, tx, y + h - 14, C.yellow, { scale: Math.min(1, tw / textWidth(why)) });
  // Do czego prowadzi: przepis obrazkami, pod nim zdanie albo synergie słowami.
  const lx = x + LEAD_X, lw = ROW_W - LEAD_X - 6;
  r.rect(lx - 6, y + 6, 0.5, h - 12, selected ? C.dgray : C.slate);
  const pics = !!o.recipe || !!o.evolves?.length;
  let ly = y + (small ? 3 : 5);
  if (o.recipe) drawRecipe(r, o.recipe, lx, ly);
  else if (o.evolves?.length) drawEvoRow(r, o.evolves, lx, ly, 2);
  if (pics) ly += 20;
  const syn = o.tags.slice(0, 2).map((t) => {
    const def = SYNERGY_BY_TAG[t], after = run.tagPts[t] + 1, tier = tierOf(def, after), up = tier > tierOf(def, after - 1);
    return { t: `${tr(t)} ${after}/${up ? def.thresholds[tier - 1] : nextThreshold(def, tier)}${up ? ` ${tr('new tier!')}` : ''}`, col: up ? C.lime : C.lgray };
  });
  // Gdy wszystko się nie mieści (4 opcje, długie przepisy): synergie w jednym wierszu i mniejszy krój zamiast ucinania.
  const fit = Math.floor((y + h - 2 - ly) / 11), hintAt = (s: number) => (o.hint ? wrapText(o.hint, lw / s).map((t) => ({ t, col: C.lgray })) : []);
  const tight = syn.length + hintAt(1).length > fit, ls = tight ? 0.78 : 1;
  const lines = tight ? [...(syn.length ? [{ t: syn.map((s) => s.t).join(', '), col: syn.some((s) => s.col === C.lime) ? C.lime : C.lgray }] : []), ...hintAt(ls)] : [...syn, ...hintAt(1)];
  lines.forEach((l, k) => drawText(g, l.t, lx, ly + k * 11 * ls, l.col, { scale: Math.min(ls, lw / textWidth(l.t)) }));
}

/** Dlaczego karta jest „Polecana” (te same powody co optionScore w systems/levelup.ts, od najważniejszego). */
function recommendWhy(run: Run, o: Option): string {
  if (o.kind === 'evolve' || o.kind === 'abilityEvolve' || o.kind === 'passiveEvolve') return 'evolution, the biggest power jump';
  if (o.kind === 'fusion') return 'fusion, a stronger hybrid and a free weapon slot';
  const tag = o.tags.find((t) => reachesThreshold(run, t));
  if (tag) return `reaches a new ${tag} synergy tier`;
  if (o.hint.startsWith('Fuzja z')) return 'a step toward a fusion';
  if (o.hint.startsWith('Potrzebna do ewolucji') || o.hint.endsWith('(masz)')) return 'a step toward an evolution';
  if (o.quality) return 'a high quality upgrade';
  return o.kind === 'weaponUp' ? 'levels up a weapon you already use' : 'the strongest option in this offer';
}

/** Ścieżki ewolucji pasywki: pary „broń > ewolucja” (najwyżej `max`), przy większej liczbie same ewolucje. Zwraca prawą krawędź. */
function drawEvoRow(r: Renderer, pairs: [string, string][], x: number, y: number, max: number): number {
  const S = 18;
  for (const [base, into] of pairs) {
    if (pairs.length <= max) {
      slot(r, x, y, S, C.slate);
      drawSprite(r.g, base, x + S / 2, y + S / 2);
      drawText(r.g, '>', x + S + 5, y + 4, C.yellow, { align: 'center' });
      x += S + 10;
    }
    slot(r, x, y, S, C.gold);
    drawSprite(r.g, into, x + S / 2, y + S / 2);
    x += S + 4;
  }
  return x - 4;
}

/** „A + B → C”: małe gniazda z ikonami składników, plus, strzałka i wynik w złotej ramce. Zwraca prawą krawędź. */
function drawRecipe(r: Renderer, rc: Recipe, x: number, y: number): number {
  const S = 18, gap = 10, n = rc.parts.length;
  rc.parts.forEach((icon, i) => {
    slot(r, x, y, S, C.slate);
    drawSprite(r.g, icon, x + S / 2, y + S / 2);
    x += S;
    drawText(r.g, i < n - 1 ? '+' : '>', x + gap / 2, y + 5, i < n - 1 ? C.lgray : C.yellow, { align: 'center', outline: C.black });
    x += gap;
  });
  slot(r, x, y, S, C.gold);
  drawSprite(r.g, rc.result, x + S / 2, y + S / 2);
  return x + S;
}

/**
 * Ekran awansu: 3 (z Koniczyną 4) karty, wybór klawiszami 1-4 / strzałkami / myszą.
 * Zasoby runu: [R] losuj ponownie, [X] pomiń, [B] tryb wygnania (usuwa nową broń/pasywkę z puli).
 * Najlepiej oceniona opcja (optionScore) ma znaczek "Polecane".
 */
export class LevelUpView {
  options: Option[] = [];
  sel = 0;
  banishMode = false;
  /** Chwila wylosowania oferty (animacja wjazdu kart). */
  private born = 0;
  /** Ostatni ruch myszy (null przed pierwszą klatką): kursor odpoczywający nad kartą nie nadpisuje wyboru klawiaturą/padem. */
  private lastMouse: number | null = null;

  constructor(private readonly run: Run) {
    this.roll();
    sfx.play('levelup');
  }

  private get count(): number {
    return offerCount(this.run);
  }

  private roll(): void {
    this.born = performance.now();
    this.options = generateOptions(this.run, this.count);
    this.sel = this.bestIndex();
  }

  /** Indeks opcji „Polecane” (optionScore): zaznaczona od razu, Enter bierze to, co gra poleca (playtest 0.62). */
  private bestIndex(): number {
    const scores = this.options.map((o) => optionScore(this.run, o));
    return Math.max(0, scores.indexOf(Math.max(...scores)));
  }

  /** Górna krawędź i wysokość wiersza opcji. */
  private rowY(i: number): [number, number] {
    const n = Math.max(3, this.options.length), h = (LIST_H - (n - 1) * ROW_GAP) / n;
    return [LIST_Y + i * (h + ROW_GAP), h];
  }

  private buttons(): { label: string; x: number; w: number; act: () => boolean }[] {
    const run = this.run, w = [106, 66, 66], x0 = W - 4 - w[0] - w[1] - w[2] - 6;
    return [
      { label: `Reroll (${run.rerolls}) [R]`, x: x0, w: w[0], act: () => this.reroll() },
      { label: `Skip (${run.skips}) [X]`, x: x0 + w[0] + 3, w: w[1], act: () => this.skip() },
      { label: `Banish (${run.banishes}) [B]`, x: x0 + w[0] + w[1] + 6, w: w[2], act: () => this.toggleBanish() },
    ];
  }

  private reroll(): boolean {
    if (this.run.rerolls <= 0) return false;
    this.run.rerolls--;
    this.roll();
    sfx.play('select');
    return false;
  }

  private skip(): boolean {
    if (this.run.skips <= 0) return false;
    this.run.skips--;
    return true;
  }

  private toggleBanish(): boolean {
    if (this.run.banishes > 0) this.banishMode = !this.banishMode;
    return false;
  }

  /** Zwraca true, gdy wybór został dokonany (ekran do zamknięcia). */
  private choose(i: number): boolean {
    const o = this.options[i];
    if (!o) return false;
    if (this.banishMode) {
      if (!canBanish(o)) return false;
      this.run.banished.add(o.id);
      this.run.banishes--;
      this.banishMode = false;
      const repl = generateOptions(this.run, 1, this.options)[0];
      if (repl) this.options[i] = repl;
      else this.options.splice(i, 1);
      this.sel = this.bestIndex();
      sfx.play('kill');
      return this.options.length === 0;
    }
    applyOption(this.run, o);
    sfx.play('select');
    return true;
  }

  update(input: Input): boolean {
    const moved = this.lastMouse !== null && input.mouse.lastMove !== this.lastMouse;
    this.lastMouse = input.mouse.lastMove;
    const n = this.options.length;
    if (input.pressed('left') || input.pressed('up')) this.sel = (this.sel - 1 + n) % n;
    if (input.pressed('right') || input.pressed('down')) this.sel = (this.sel + 1) % n;
    if (input.pressed('confirm')) return this.choose(this.sel);
    const nums = ['n1', 'n2', 'n3', 'n4'] as const;
    for (let i = 0; i < nums.length; i++) if (input.pressed(nums[i])) return this.choose(i);
    if (input.pressed('reroll') && performance.now() - this.born > REROLL_GUARD) this.reroll();
    if (input.pressed('skip')) return this.skip();
    if (input.pressed('banish')) this.toggleBanish();

    const m = input.mouse;
    for (let i = 0; i < this.options.length; i++) {
      const [y, h] = this.rowY(i);
      if (!inside(m.x, m.y, ROW_X, y, ROW_W, h)) continue;
      if (moved || input.pressed('click')) this.sel = i;
      if (input.pressed('click')) return this.choose(i);
    }
    if (input.pressed('click')) {
      for (const b of this.buttons()) if (inside(m.x, m.y, b.x, BTN_Y, b.w, BTN_H)) return b.act();
    }
    return false;
  }

  render(r: Renderer): void {
    r.withAlpha(0.84, () => r.cover(C.black));
    const title = this.banishMode ? 'Wybierz kartę do wygnania' : `Awans! LV ${this.run.level - this.run.pendingLevels + 1}`;
    drawText(r.g, title, ROW_X + 4, 3, this.banishMode ? C.salmon : C.yellow, { scale: 1.6, outline: C.black });
    if (!hintShowing()) drawText(r.g, 'Leads to', ROW_X + LEAD_X, 11, C.lavender);
    const best = this.options.length > 1 && !this.banishMode ? this.bestIndex() : -1, t = (performance.now() - this.born) / 1000;
    this.options.forEach((o, i) => {
      // Wiersze wsuwają się z lewej jeden po drugim; rzadkie (Epickie+, ewolucje) z błyskiem.
      const k = Math.max(0, Math.min(1, (t - i * 0.07) / 0.22));
      if (k <= 0) return;
      const [y, h] = this.rowY(i), x = ROW_X - Math.round((1 - k) ** 3 * 30);
      r.withAlpha(k, () => drawRow(r, this.run, o, i, x, y, h, i === this.sel, i === best, this.banishMode && canBanish(o)));
      const rare = (o.quality ?? 0) >= 3 || o.kind === 'evolve' || o.kind === 'abilityEvolve' || o.kind === 'passiveEvolve';
      const flash = rare ? 0.7 - (t - i * 0.07 - 0.22) * 2.5 : 0;
      if (flash > 0) r.withAlpha(Math.min(0.7, flash), () => r.rect(x + 2, y + 2, ROW_W - 4, h - 4, C.white));
    });
    for (const b of this.buttons()) {
      const on = b.label.startsWith('Banish') && this.banishMode;
      button(r, b.x, BTN_Y, b.w, BTN_H, b.label, { active: on, accent: C.red, col: on ? C.white : undefined, scale: Math.min(1, (b.w - 6) / textWidth(b.label)) });
    }
  }
}
