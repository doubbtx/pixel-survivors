import { tr } from '../core/i18n';
import { W, H } from '../core/renderer';
import { C } from '../core/palette';
import { drawText, textWidth, smallS } from '../core/font';
import { sfx } from '../core/audio';
import { isTouch } from '../core/input';
import { drawSprite } from '../gfx/sprites';
import { BAL } from '../data/balance';
import { HEROES } from '../data/heroes';
import {
  heroMeta, heroTree, treeBranches, nodeCost, nodeUnlocked, prevNode, unlockLevel, nodeLine, paragonLevel, spentEssence, type HeroMeta, type MetaNode,
} from '../data/meta';
import { fmt } from '../util/format';
import type { App, Screen } from './app';
import { button, ember, fitText, hovered, inside, titleBar, Confirm, screenTabs, tabRect, tableHead, ring, inlineStat } from './widgets';

/** Wiersze ulepszeń wybranej gałęzi i ich kolumny (od lewej krawędzi wiersza): nazwa, teraz, po zakupie, koszt. */
const ROW_X = 6, ROW_W = W - 12, ROW_Y = 88, ROW_H = 27, ROW_STEP = 30;
const NAME_X = 36, NOW_X = 142, NEXT_X = 192, COST_X = 376, COST_W = 86;
/** Tor zakładek bohaterów (segmentowe; prostokąt zakładki: `tabRect`). */
const TAB_X = 8, TAB_Y = 27, TAB_TW = W - 16, TAB_H = 14;
/** Tor zakładek gałęzi. */
const BR_Y = 57, BR_H = 16;
/** Dotyk: po zakupie przycisk „Kup” na tyle sekund nie działa (pokazuje już cenę następnego poziomu). */
const BUY_LOCK = 0.35;
const BTN_Y = 240;

/** Ile ulepszeń z rzędu bohater kupi za swoją esencję, biorąc zawsze najtańsze dostępne (liczone najwyżej do `max`). */
export function affordableUpgrades(h: HeroMeta, tree: MetaNode[], max: number): number {
  const sim: HeroMeta = { ...h, nodes: { ...h.nodes } };
  for (let bought = 0; bought < max; bought++) {
    const next = tree.filter((n) => canBuy(sim, tree, n)).sort((a, b) => price(sim, a) - price(sim, b))[0];
    if (!next) return bought;
    sim.essence -= price(sim, next);
    sim.nodes[next.id] = (sim.nodes[next.id] ?? 0) + 1;
  }
  return max;
}

const price = (h: HeroMeta, n: MetaNode): number => nodeCost(n, h.nodes[n.id] ?? 0);
const canBuy = (h: HeroMeta, tree: MetaNode[], n: MetaNode): boolean =>
  (h.nodes[n.id] ?? 0) < n.max && nodeUnlocked(h, tree, n) && h.essence >= price(h, n);

/** Sama wartość z opisu węzła („+4%” z „+4% szansy na krytyk”). */
const nodeValue = (n: MetaNode, level: number): string => nodeLine({ ...n, desc: n.desc.match(/[+-]?\{v\}/)?.[0] ?? n.desc }, level);

/**
 * Rozwój bohaterów (Ekspedycja i Endless): zakładka bohatera (Q/E albo klik), pod nią 4 gałęzie tematyczne + Wyprawa.
 * Wybrana gałąź to pięć dużych wierszy: co ulepszenie daje teraz i po zakupie, cena albo czego brakuje; kropka na zakładce
 * gałęzi = stać cię na coś w środku. Węzeł wymaga poprzedniego w gałęzi; ostatni węzeł gałęzi tematycznej to klucz
 * zmieniający umiejętność.
 * Lewo / prawo: gałąź, góra / dół: ulepszenie, Enter / klik: kup poziom, B: przydziel pulę esencji (z migracji) temu
 * bohaterowi, X: prestiż bohatera (dwa razy, potwierdzenie), Esc: wróć.
 */
export class MetaScreen implements Screen {
  private hero = 0;
  private col = 0;
  private row = 0;
  private lastMouse = 0;
  private note = '';
  private noteT = 0;
  /** Prestiż: drugie naciśnięcie po chwili (nie podwójne dotknięcie), uzbrojenie wygasa. */
  private confirmPrestige = new Confirm();
  /** Dotyk: wiersz po pierwszym dotknięciu; drugie kupuje. Przycisk „Kup” działa od razu, poza chwilą po zakupie (`lock`). */
  private armed = -1;
  private lock = 0;

  /** `heroId`: otwarta zakładka bohatera (domyślnie ostatnio grany). */
  constructor(private readonly app: App, private readonly back: Screen, heroId = app.save.lastHero) {
    this.hero = Math.max(0, HEROES.findIndex((h) => h.id === heroId));
  }

  private get heroId(): string {
    return HEROES[this.hero].id;
  }

  private get hm() {
    return heroMeta(this.app.save.meta, this.heroId);
  }

  private get tree(): MetaNode[] {
    return heroTree(this.heroId);
  }

  private columns(): MetaNode[][] {
    const tree = this.tree;
    return treeBranches(this.heroId).map((b) => tree.filter((n) => n.branch === b));
  }

  private say(s: string, ok: boolean): void {
    this.note = s;
    this.noteT = 2.5;
    sfx.play(ok ? 'levelup' : 'hurt');
  }

  private buy(n: MetaNode): void {
    this.armed = -1;
    this.confirmPrestige.reset();
    const h = this.hm, lvl = h.nodes[n.id] ?? 0;
    if (lvl >= n.max) return this.say('Maksymalny poziom', false);
    if (!nodeUnlocked(h, this.tree, n)) {
      const prev = prevNode(this.tree, n)!;
      return this.say(`First raise ${tr(prev.name)} to level ${unlockLevel(prev)} (now ${h.nodes[prev.id] ?? 0})`, false);
    }
    const cost = price(h, n);
    if (h.essence < cost) return this.say(`Potrzeba ${fmt(cost)} esencji`, false);
    h.essence -= cost;
    h.nodes[n.id] = lvl + 1;
    this.lock = BUY_LOCK;
    this.app.persist();
    this.say(`${n.name}: poziom ${lvl + 1}`, true);
  }

  /** Przenosi całą pulę esencji (zwrot z dawnego wspólnego drzewka) do wybranego bohatera. */
  private assign(): void {
    const m = this.app.save.meta;
    this.confirmPrestige.reset();
    if (m.unassigned <= 0) return this.say('Brak esencji do rozdania', false);
    const h = this.hm;
    h.essence += m.unassigned;
    h.total += Math.max(m.unassigned, m.legacy ?? 0);
    m.legacy = 0;
    this.say(`+${fmt(m.unassigned)} essence for: ${HEROES[this.hero].name}`, true);
    m.unassigned = 0;
    this.app.persist();
  }

  private prestige(): void {
    const h = this.hm;
    if (spentEssence(h, this.tree) < BAL.meta.prestigeCost) return this.say(`Prestiż od ${fmt(BAL.meta.prestigeCost)} wydanej esencji`, false);
    const was = this.confirmPrestige.armed;
    if (!this.confirmPrestige.press()) {
      // Za szybkie ponowne naciśnięcie (podwójne dotknięcie) tylko odnawia uzbrojenie, bez ponownego komunikatu.
      if (!was) this.say('Wciśnij jeszcze raz: drzewko i esencja bohatera się wyzerują', false);
      return;
    }
    h.prestige++;
    h.nodes = {};
    h.essence = 0;
    this.app.persist();
    this.say(`Prestiż ${h.prestige}!`, true);
  }

  private rowRect(i: number): [number, number, number, number] {
    return [ROW_X, ROW_Y + i * ROW_STEP, ROW_W, ROW_H];
  }

  private switchBranch(i: number): void {
    this.col = i;
    this.armed = -1;
    sfx.play('select');
  }

  private switchHero(d: number): void {
    this.hero = (this.hero + d + HEROES.length) % HEROES.length;
    this.confirmPrestige.reset();
    this.armed = -1;
    sfx.play('select');
  }

  update(dt: number): void {
    this.noteT = Math.max(0, this.noteT - dt);
    this.lock = Math.max(0, this.lock - dt);
    const inp = this.app.input, touch = inp.lastDevice === 'touch';
    // Klawiatura, pad albo mysz rozbrajają dotykowe „pierwsze dotknięcie”.
    if (!touch) this.armed = -1;
    if (inp.pressed('back')) { this.app.go(this.back); return; }
    if (inp.pressed('q')) this.switchHero(-1);
    if (inp.pressed('e')) this.switchHero(1);
    const n = this.columns().length;
    if (inp.pressed('left')) this.switchBranch((this.col + n - 1) % n);
    if (inp.pressed('right')) this.switchBranch((this.col + 1) % n);
    const list = this.columns()[this.col], step = (inp.pressed('down') ? 1 : 0) - (inp.pressed('up') ? 1 : 0);
    if (step) { this.row = (this.row + step + list.length) % list.length; sfx.play('hover'); }
    if (inp.pressed('confirm')) this.buy(list[this.row]);
    if (inp.pressed('skip')) this.prestige();
    if (inp.pressed('banish')) this.assign();
    const m = inp.mouse;
    list.forEach((node, i) => {
      const [x, y, w, h] = this.rowRect(i);
      if (!inside(m.x, m.y, x, y, w, h)) return;
      if (m.lastMove !== this.lastMouse) this.row = i;
      if (!inp.pressed('click')) return;
      this.row = i;
      if (!touch) this.buy(node);
      else if (this.lock > 0) return;
      else if (this.armed === i || (m.x >= x + COST_X && canBuy(this.hm, this.tree, node))) this.buy(node);
      else this.armed = i;
    });
    if (inp.pressed('click')) {
      // Klik poza przyciskiem prestiżu rozbraja jego potwierdzenie.
      if (!inside(m.x, m.y, W - 128, BTN_Y, 120, 16)) this.confirmPrestige.reset();
      HEROES.forEach((_, i) => { if (inside(m.x, m.y, ...tabRect(TAB_X, TAB_Y, TAB_TW, TAB_H, HEROES.length, i)) && i !== this.hero) this.switchHero(i - this.hero); });
      for (let i = 0; i < n; i++) if (inside(m.x, m.y, ...tabRect(TAB_X, BR_Y, TAB_TW, BR_H, n, i)) && i !== this.col) this.switchBranch(i);
      if (inside(m.x, m.y, W - 128, BTN_Y, 120, 16)) this.prestige();
      if (inside(m.x, m.y, 8, BTN_Y, 70, 16)) this.app.go(this.back);
      if (inside(m.x, m.y, W / 2 - 80, BTN_Y, 160, 16)) this.assign();
    }
    this.lastMouse = m.lastMove;
  }

  render(): void {
    const r = this.app.r, g = r.g, h = this.hm, tree = this.tree, meta = this.app.save.meta;
    r.clear(C.black);
    titleBar(r, 'Rozwój', 4);
    // Pad: B znaczy „wstecz”, więc bohatera zmienia tylko klawisz Q (na padzie X).
    if (!isTouch()) drawText(g, this.app.input.lastDevice === 'pad' ? '[Q] Previous hero' : 'Q / E: bohater', W - 10, 8, C.lavender, { align: 'right', scale: smallS() });
    // Zakładki bohaterów (segmentowe, imię w kolorze bohatera na aktywnej).
    screenTabs(r, TAB_X, TAB_Y, TAB_TW, TAB_H, HEROES.map((hero) => hero.name), this.hero);
    // Liczby bohatera w jednym wierszu: esencja po lewej, Paragon, prestiż i premia po prawej.
    const par = paragonLevel(h.total);
    const bonusPct = Math.round((BAL.meta.paragonPct * par + BAL.meta.prestigePct * h.prestige) * 1000) / 10;
    inlineStat(r, 10, 44, 'Essence', fmt(h.essence), C.cyan);
    let sx = W - 10;
    sx -= inlineStat(r, sx, 44, 'Bonus', `+${bonusPct}%`, C.pink, 'right') + 10;
    sx -= inlineStat(r, sx, 44, 'Prestige', String(h.prestige), C.pink, 'right') + 10;
    inlineStat(r, sx, 44, 'Paragon', String(par), C.pink, 'right');
    // Zakładki gałęzi: pierścień postępu (kupione poziomy / wszystkie), nazwa i kropka, gdy stać na coś w środku.
    const cols = this.columns();
    screenTabs(r, TAB_X, BR_Y, TAB_TW, BR_H, cols.map((list) => list[0].branch), this.col);
    cols.forEach((list, i) => {
      const [x, y, w, th] = tabRect(TAB_X, BR_Y, TAB_TW, BR_H, cols.length, i), cy = y + th / 2;
      const got = list.reduce((s, n) => s + Math.min(n.max, h.nodes[n.id] ?? 0), 0), all = list.reduce((s, n) => s + n.max, 0);
      // Aktywna zakładka ma kolor toru pierścienia: ciemne kółko pod spodem.
      if (i === this.col) r.roundRect(x + 3.5, cy - 5.5, 11, 11, 5.5, C.navy);
      ring(r, x + 9, cy, 3.5, 1.5, got / all, got >= all ? C.gold : C.lavender);
      if (list.some((n) => canBuy(h, tree, n))) { r.roundRect(x + w - 12, cy - 3, 6, 6, 3, C.cyan); r.roundFrame(x + w - 12, cy - 3, 6, 6, 3, C.black, 0.75); }
    });
    tableHead(r, ROW_X, ROW_Y - 13, ROW_W, [['Upgrade', ROW_X + NAME_X, 'left'], ['Now', ROW_X + NOW_X, 'left'], ['After buying', ROW_X + NEXT_X, 'left'], ['Cost', ROW_X + COST_X + COST_W, 'right']]);
    cols[this.col].forEach((n, i) => this.renderNode(n, i));
    // Przyciski.
    button(r, 8, BTN_Y, 70, 16, 'Wstecz [Esc]');
    if (meta.unassigned > 0) {
      button(r, W / 2 - 80, BTN_Y, 160, 16, `[B] Przydziel ${fmt(meta.unassigned)} esencji`, { accent: C.cyan, pulse: true });
    } else {
      drawText(g, 'Essence: end of every Expedition and Endless run', W / 2, BTN_Y + 2, C.lavender, { align: 'center' });
    }
    const canPrestige = spentEssence(h, tree) >= BAL.meta.prestigeCost;
    button(r, W - 128, BTN_Y, 120, 16, this.confirmPrestige.armed ? 'Na pewno? [X]' : '[X] Prestiż', { active: this.confirmPrestige.armed, accent: this.confirmPrestige.armed ? C.red : C.pink, col: canPrestige ? undefined : C.dgray });
    if (this.noteT > 0) drawText(g, this.note, W / 2, H - 12, C.yellow, { align: 'center', outline: C.black });
  }

  /** Wiersz ulepszenia: pasek stanu, ikona, nazwa z poziomem, wartość teraz, efekt po zakupie, cena albo warunek. */
  private renderNode(n: MetaNode, i: number): void {
    const r = this.app.r, g = r.g, h = this.hm, tree = this.tree, [x, y, w, rh] = this.rowRect(i);
    const lvl = h.nodes[n.id] ?? 0, prev = prevNode(tree, n), open = nodeUnlocked(h, tree, n), maxed = lvl >= n.max, buyable = canBuy(h, tree, n), sel = i === this.row;
    const fit = (t: string, room: number, max = 1) => Math.min(max, room / Math.max(1, textWidth(t)));
    const small = smallS(), col = maxed ? C.gold : buyable ? C.cyan : n.key ? C.pink : C.lavender;
    hovered(x, y, w, rh);
    if (sel) ember(r, x, y, w, rh, 4);
    r.roundRect(x, y, w, rh, 4, sel ? C.slate : C.navy);
    r.roundFrame(x, y, w, rh, 4, sel ? C.white : buyable ? C.cyan : C.slate, sel ? 1.5 : 0.75);
    r.rect(x + 1.5, y + 4, 3, rh - 8, col);
    r.withAlpha(open ? 1 : 0.35, () => drawSprite(g, n.icon, x + 20, y + rh / 2));
    drawText(g, n.name, x + NAME_X, y + 1, !open ? C.lavender : n.key ? C.pink : C.white, { scale: fit(n.name, NOW_X - NAME_X - 6, 1.15) });
    // Poziom: kreska na każdy poziom i liczba; klucz ma jeden poziom, więc tylko podpis.
    if (n.key) drawText(g, 'Klucz', x + NAME_X, y + 14, open ? C.lgray : C.lavender, { scale: small });
    else {
      for (let k = 0; k < n.max; k++) r.roundRect(x + NAME_X + k * 9, y + 17.5, 7, 3, 1.5, k < lvl ? (maxed ? C.gold : C.cyan) : C.black);
      drawText(g, `${lvl}/${n.max}`, x + NAME_X + n.max * 9 + 3, y + 14, maxed ? C.gold : C.lgray, { scale: small });
    }
    // Maksymalny poziom i kupiony klucz: cały opis działa już teraz, więc zaczyna się w kolumnie „Teraz”.
    const text = tr(nodeLine(n, Math.min(n.max, lvl + 1))), from = maxed ? NOW_X : NEXT_X;
    if (!maxed) drawText(g, lvl ? nodeValue(n, lvl) : '-', x + NOW_X, y + 8, lvl ? C.lgray : C.dgray);
    const room = COST_X - from - 12, one = textWidth(text) <= room;
    fitText(r, [[text, maxed ? C.gold : open ? C.white : C.lgray]], x + from, y + (one ? 8 : 2), room, one ? 12 : rh - 3);
    r.rect(x + COST_X - 6, y + 5, 0.5, rh - 10, sel ? C.dgray : C.slate);
    const right = x + COST_X + COST_W, two = (a: string, ca: number, b: string) => {
      drawText(g, a, right, y + 2, ca, { align: 'right', scale: fit(a, COST_W) });
      drawText(g, b, right, y + 14, C.lgray, { align: 'right', scale: fit(b, COST_W, small) });
    };
    if (maxed) drawText(g, 'MAX', right, y + 8, C.gold, { align: 'right' });
    else if (!open && prev) two(`needs lv ${unlockLevel(prev)}`, C.lavender, `${tr(prev.name)} ${h.nodes[prev.id] ?? 0}/${unlockLevel(prev)}`);
    else if (!buyable) two(`${fmt(price(h, n))} essence`, C.salmon, `need ${fmt(price(h, n) - h.essence)} more`);
    else {
      const t = tr(sel ? `[Enter] Buy: ${fmt(price(h, n))}` : `Buy: ${fmt(price(h, n))}`), sc = fit(t, COST_W - 8);
      r.roundRect(x + COST_X, y + 5, COST_W, rh - 10, 3, sel ? C.cyan : C.navy);
      r.roundFrame(x + COST_X, y + 5, COST_W, rh - 10, 3, C.cyan, 0.75);
      drawText(g, t, x + COST_X + COST_W / 2, y + 8 + (1 - sc) * 6, sel ? C.navy : C.cyan, { align: 'center', scale: sc });
    }
  }
}
