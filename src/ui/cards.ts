import { W, type Renderer } from '../core/renderer';
import type { Input } from '../core/input';
import { C } from '../core/palette';
import { drawText, wrapText, textWidth, smallS } from '../core/font';
import { tr } from '../core/i18n';
import { sfx } from '../core/audio';
import { rng } from '../core/rng';
import { RARITY, rollOffer, cardPool, type CardDef, type CardSource, type Rarity } from '../data/cards';
import type { Run } from '../game/run';
import { SYNERGY_BY_TAG, tierOf } from '../data/synergies';
import { button, inside, cardFrame, cardIcon, pill, fitText, pickHeader, PickList, PICK, REROLL_GUARD, type PickRow } from './widgets';
import { hintShowing } from './hints';
import { drawTagGain } from './synergies';

const CARD_W = 136;
const CARD_H = 166;
/** Przycisk losowania: prawa część dolnego paska (po lewej podgląd C / I / Y). */
const REROLL_BTN = [W - 154, PICK.btnY, 150, PICK.btnH] as const;
const PRISM_CYCLE = [C.pink, C.blue, C.cyan, C.lime, C.yellow, C.orange, C.salmon];

/** Tytuły ekranu wyboru. */
const TITLE: Record<Rarity, string> = { silver: 'Silver card', gold: 'Gold card', prism: 'Prismatic card' };
const SOURCE_LABEL: Record<CardSource, string> = { level: 'za awans', fight: 'za walkę', elite: 'za elitę', boss: 'za bossa', shop: 'ze sklepu' };

/** Kolor ramki karty; pryzmatyczne mienią się kolorami. */
export function rarityColor(r: Rarity, step: number): number {
  return r === 'prism' ? PRISM_CYCLE[Math.floor(step / 6) % PRISM_CYCLE.length] : RARITY[r].color;
}

/** Pionowa karta z pełnym opisem (podgląd w kolekcji). */
export function drawCard(r: Renderer, c: CardDef, x: number, y: number, selected: boolean, step: number, stacks: number): void {
  // Przeklęta: czerwona ramka i czerwony odcień zamiast koloru rzadkości (0.63, weteran: Pakt krwi wyglądał jak zwykła pryzmatyczna).
  const col = c.cursed ? C.red : rarityColor(c.rarity, step);
  // Ta sama oprawa co karty awansu (ui/widgets.ts): ramka w kolorze rzadkości, zaznaczenie złotą obwódką.
  cardFrame(r, x, y, CARD_W, CARD_H, col, selected);
  if (c.cursed) r.withAlpha(0.14, () => r.roundRect(x + 2, y + 2, CARD_W - 4, CARD_H - 4, 3, C.red));
  const g = r.g;
  const cx = x + CARD_W / 2;
  // Rzadkość (albo klątwa) jako pigułka statusu u góry karty.
  pill(r, cx, y + 7, c.cursed ? (c.flags?.noHeal ? 'Cursed: no healing' : 'Przeklęta') : RARITY[c.rarity].name, c.cursed ? C.hotpink : col, 'center');
  cardIcon(r, c.icon!, cx, y + 36, c.cursed ? C.hotpink : col, c.cursed ? C.plum : col);
  // Pryzmatyczne: przesuwający się po karcie pas światła.
  if (c.rarity === 'prism' && !c.cursed) {
    const sx = x + ((step * 3) % (CARD_W + 60)) - 30;
    r.withAlpha(0.12, () => { for (let i = 0; i < 10; i++) r.rect(Math.max(x + 3, Math.min(x + CARD_W - 4, sx + i)), y + 3, 1, CARD_H - 6, C.white); });
  }
  let ly = y + 60;
  for (const line of wrapText(c.name, CARD_W - 16)) {
    drawText(g, line, cx, ly, C.white, { align: 'center', shadow: C.black });
    ly += 12;
  }
  // Tagi synergii jako przygaszone pigułki w rzędzie (za szerokie: jedną linią tekstu).
  const sc = smallS(), tw = c.tags.reduce((s, t) => s + textWidth(t) * sc + 8 + 3, -3);
  if (tw <= CARD_W - 10) {
    let tx = cx - tw / 2;
    for (const t of c.tags) tx += pill(r, tx, ly, t, C.lavender) + 3;
  } else drawText(g, c.tags.join(' / '), cx, ly, C.lavender, { align: 'center', scale: Math.min(1, (CARD_W - 8) / textWidth(c.tags.join(' / '))) });
  ly += 15;
  for (const line of wrapText(c.desc, CARD_W - 18).slice(0, 6)) {
    drawText(g, line, cx, ly, C.lgray, { align: 'center' });
    ly += 11;
  }
  // Karta bohatera i posiadane kopie: złote pigułki nad tagami synergii.
  const foot = [c.hero ? 'Bohater' : '', stacks > 0 ? `Masz x${stacks}` : ''].filter(Boolean);
  const fw = foot.reduce((s, t) => s + textWidth(t) * smallS() + 8 + 4, -4);
  let fx = cx - fw / 2;
  for (const t of foot) fx += pill(r, fx, y + CARD_H - 31, t, C.gold) + 4;
}

/** Opis przeklętej karty rozdzielony na zysk i minus („+80% obrażeń” / „-40% maks. HP.”); bez „ale” w opisie całość to zysk. */
function splitCurse(desc: string): [string, string] {
  const m = tr(desc).match(/^(.*?),\s+(?:ale|but)\s+(.*)$/s);
  return m ? [`${m[1]}.`, m[2]] : [desc, ''];
}

/**
 * Wybór karty (augmentu): 3 karty tej samej rzadkości, wybierasz 1.
 * [R] losuje ponownie tylko zaznaczoną kartę (zasób runu: losowania kart).
 */
export class CardPickView {
  rarity: Rarity;
  cards: CardDef[];
  private readonly list = new PickList();
  private step = 0;
  /** Dotyk: przycisk losowania uzbraja tryb, w którym następne dotknięcie karty losuje ją ponownie zamiast wybrać (zaznaczenie na dotyku nie istnieje). */
  private rerollArmed = false;
  /** Ostatnie urządzenie to dotyk (z update; render nie dostaje Input). */
  private touch = false;

  constructor(private readonly run: Run, private readonly source: CardSource) {
    const offer = rollOffer(run, source);
    this.rarity = offer.rarity;
    this.cards = offer.cards;
    // Zaznaczenie startowe nie na przeklętej karcie (playtest: nowicjusz wziął Pakt krwi Enterem).
    this.list.sel = Math.max(0, this.cards.findIndex((c) => !c.cursed));
    run.noteCardsSeen(this.cards.map((c) => c.id));
    sfx.play('chest');
  }

  private reroll(i: number): void {
    if (this.run.cardRerolls <= 0) return;
    const pool = cardPool(this.run, this.rarity, this.cards.map((c) => c.id));
    if (pool.length === 0) return;
    this.cards[i] = rng.pick(pool);
    this.run.noteCardsSeen([this.cards[i].id]);
    this.run.cardRerolls--;
    sfx.play('select');
  }

  /** Zwraca true, gdy karta została wybrana. */
  update(input: Input): boolean {
    this.step++;
    if (this.cards.length === 0) return true;
    this.touch = input.lastDevice === 'touch';
    if (!this.touch || this.run.cardRerolls <= 0) this.rerollArmed = false;
    if (input.pressed('reroll') && this.list.age * 1000 > REROLL_GUARD) this.reroll(this.list.sel);
    if (input.pressed('click') && inside(input.mouse.x, input.mouse.y, ...REROLL_BTN)) {
      // Na dotyku przycisk uzbraja/rozbraja losowanie (tap w kartę wybiera ją od razu, więc „zaznaczona” to zawsze 1.).
      if (this.touch) this.rerollArmed = !this.rerollArmed && this.run.cardRerolls > 0;
      else this.reroll(this.list.sel);
      return false;
    }
    const i = this.list.update(input, this.cards.length);
    if (i < 0) return false;
    if (this.rerollArmed) { this.rerollArmed = false; this.reroll(i); return false; }
    this.run.addCard(this.cards[i].id);
    sfx.play('levelup');
    return true;
  }

  private row(c: CardDef): PickRow {
    const col = c.cursed ? C.red : rarityColor(c.rarity, this.step), stacks = this.run.cards.find((k) => k.id === c.id)?.stacks ?? 0;
    const pills: [string, number][] = [];
    // Karta, której nie ma jeszcze w kolekcji.
    if (!this.run.knownCards.has(c.id)) pills.push(['New!', C.lime]);
    if (stacks > 0) pills.push([`Masz x${stacks}`, C.gold]);
    if (c.hero) pills.push(['Bohater', C.gold]);
    if (c.cursed) pills.push(['Przeklęta', C.salmon]);
    return { icon: c.icon!, name: c.name, col, kind: RARITY[c.rarity].name, kindCol: rarityColor(c.rarity, this.step), pills, tint: c.cursed ? C.red : undefined };
  }

  /** Prawa kolumna: synergie po wyborze (zielone = nowy próg) i premia najbliższego progu. */
  private drawLeads(r: Renderer, c: CardDef, x: number, y: number, h: number): void {
    const tags = c.tags.map((t) => {
      const def = SYNERGY_BY_TAG[t], after = this.run.tagPts[t] + 1, tier = tierOf(def, after), up = tier > tierOf(def, after - 1);
      return { t, up, desc: def.tiers[Math.min(up ? tier - 1 : tier, def.tiers.length - 1)].desc };
    });
    // Jeden krój premii w całej kolumnie: największy, przy którym wszystko się mieści (premie 3. progu bywają długie).
    const lines = (k: number) => tags.map((t) => wrapText(t.desc, PICK.leadW / k));
    const sc = [0.9, 0.85, 0.8, 0.76].find((k) => tags.length * 14 + lines(k).flat().length * 11 * k <= h - 5) ?? 0.72;
    let ly = y + 4;
    lines(sc).forEach((ls, i) => {
      const { t, up } = tags[i];
      drawTagGain(r, this.run, [t], x + 17, ly + 5);
      drawText(r.g, up ? `${tr(t)}: ${tr('new tier!')}` : t, x + 34, ly, up ? C.lime : C.white);
      ls.forEach((l, k) => drawText(r.g, l, x, ly + 11.5 + k * 11 * sc, up ? C.lime : C.lgray, { scale: sc }));
      ly += 14 + ls.length * 11 * sc;
    });
  }

  render(r: Renderer): void {
    const hint = hintShowing();
    if (this.rerollArmed) pickHeader(r, 'Tap a card to reroll', '', 'Leads to', C.salmon, hint);
    else pickHeader(r, TITLE[this.rarity], SOURCE_LABEL[this.source], 'Leads to', rarityColor(this.rarity, this.step), hint);
    this.list.render(r, this.cards.map((c) => this.row(c)), (i, x, y, h) => {
      const c = this.cards[i], [gain, minus] = c.cursed ? splitCurse(c.desc) : [c.desc, ''];
      fitText(r, minus ? [[gain, C.white], [`${tr('Downside')}: ${minus}`, C.salmon]] : [[gain, C.white]], x + PICK.text, y + 20, PICK.textW, h - 22);
      this.drawLeads(r, c, x + PICK.lead, y, h);
      // Pryzmatyczne: błysk po wjeździe.
      const flash = c.rarity === 'prism' ? 0.7 - (this.list.age - i * 0.07 - 0.22) * 2.5 : 0;
      if (flash > 0) r.withAlpha(Math.min(0.7, flash), () => r.rect(x + 2, y + 2, PICK.w - 4, h - 4, C.white));
    });
    // Dotyk: zamiast „zaznaczonej” przycisk uzbraja losowanie, a następne dotknięcie karty ją podmienia.
    const n = this.run.cardRerolls, label = this.rerollArmed ? 'Cancel reroll' : this.touch ? `Reroll a card (${n})` : `Reroll selected (${n}) [R]`;
    button(r, ...REROLL_BTN, label, { col: n > 0 ? undefined : C.dgray, active: this.rerollArmed });
  }
}
