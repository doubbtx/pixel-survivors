import { W, H } from '../core/renderer';
import { C, RAMP } from '../core/palette';
import { drawText, textWidth, wrapText, smallS } from '../core/font';
import { sfx } from '../core/audio';
import { drawSprite } from '../gfx/sprites';
import { NODE_INFO, MAP_RARITY } from '../data/expedition';
import { HERO_BY_ID } from '../data/heroes';
import { RARITIES } from '../data/items';
import { difficulty, dateText, END_NAME, JOURNAL_MAX, journalText, listNames, progress, relicNames, type JournalEntry, type RunEnd } from '../game/journal';
import { copyText } from '../util/clipboard';
import { fmt, fmtTime } from '../util/format';
import type { App } from './app';
import { bar, button, hovered, inside, panel, pill, rowBg, Scroll, sectionTitle, statTile } from './widgets';
import { UI } from './theme';

const LIST = [8, 32, 150, H - 40] as const, ROW = 26;
const PX = 164, PY = 32, PW = W - PX - 8, BTN_Y = H - 26, BTN_H = 18;
const COPY_ONE = [PX, BTN_Y, 150, BTN_H] as const, COPY_ALL = [PX + 158, BTN_Y, 150, BTN_H] as const;
const BODY = [PX + 8, PY + 62, PW - 14, BTN_Y - PY - 70] as const;
const END_COL: Record<RunEnd, number> = { won: C.lime, dead: C.salmon, quit: C.lavender };

/** Zakładka „Dziennik runów” na ekranie Rekordy: lista ostatnich runów, szczegóły i kopiowanie do schowka. */
export class JournalView {
  private sel = 0;
  private list = new Scroll();
  private body = new Scroll();
  private note = '';
  private noteT = 0;

  constructor(private readonly app: App) {}

  private get runs(): JournalEntry[] {
    return this.app.save.journal ?? [];
  }

  update(dt: number): void {
    const inp = this.app.input, n = this.runs.length;
    this.noteT = Math.max(0, this.noteT - dt);
    if (!n) return;
    this.list.update(inp, ...LIST);
    if (!inside(inp.mouse.x, inp.mouse.y, ...LIST)) this.body.update(inp, ...BODY);
    const step = (inp.pressed('down') ? 1 : 0) - (inp.pressed('up') ? 1 : 0);
    if (step) {
      this.pick((this.sel + step + n) % n);
      // Zaznaczony wiersz zawsze widoczny.
      this.list.y = Math.max(Math.min(this.list.y, this.sel * ROW), (this.sel + 1) * ROW - LIST[3]);
    }
    if (inp.pressed('confirm')) { this.copy([this.runs[this.sel]]); return; }
    if (!inp.pressed('click')) return;
    const { x, y } = inp.mouse;
    if (inside(x, y, ...LIST)) {
      const i = Math.floor((y - LIST[1] + this.list.y) / ROW);
      if (i >= 0 && i < n) this.pick(i);
    } else if (inside(x, y, ...COPY_ONE)) this.copy([this.runs[this.sel]]);
    else if (inside(x, y, ...COPY_ALL)) this.copy(this.runs);
  }

  private pick(i: number): void {
    if (i !== this.sel) { this.body.reset(); sfx.play('select'); }
    this.sel = i;
  }

  private copy(list: JournalEntry[]): void {
    void copyText(journalText(list)).then((ok) => {
      this.note = ok ? 'Copied' : 'The browser blocks copying';
      this.noteT = 2.5;
      sfx.play(ok ? 'select' : 'hurt');
    });
  }

  render(): void {
    const r = this.app.r, g = r.g, runs = this.runs;
    if (!runs.length) {
      panel(r, 60, 90, W - 120, 60);
      drawText(g, 'No runs yet', W / 2, 104, C.white, { align: 'center' });
      wrapText(`Your last ${JOURNAL_MAX} finished runs will appear here: how far you got, what killed you and your build.`, W - 150)
        .forEach((l, i) => drawText(g, l, W / 2, 120 + i * 11, C.lavender, { align: 'center' }));
      return;
    }
    const oy = this.list.begin(r, ...LIST);
    runs.forEach((e, i) => {
      const [x, y0, w] = LIST, y = y0 + i * ROW - oy, on = i === this.sel, hero = HERO_BY_ID[e.hero];
      if (y > y0 + LIST[3] || y < y0 - ROW) return;
      const hot = hovered(x, y, w - 6, ROW - 3);
      r.roundRect(x, y, w - 6, ROW - 3, UI.radius, on ? C.slate : C.navy);
      r.roundFrame(x, y, w - 6, ROW - 3, UI.radius, on ? C.gold : hot ? C.lavender : UI.border, UI.line);
      if (hero) drawSprite(g, `${hero.sprite}@0`, x + 13, y + 12);
      drawText(g, progress(e), x + 27, y + 1, C.white, { scale: Math.min(1, (w - 38) / textWidth(progress(e))) });
      drawText(g, END_NAME[e.end], x + 27, y + 12, END_COL[e.end], { scale: smallS() });
      drawText(g, dateText(e.at).slice(5), x + w - 11, y + 12, C.lavender, { align: 'right', scale: smallS() });
    });
    this.list.end(r, runs.length * ROW, ...LIST);
    this.renderRun(runs[this.sel]);
    button(r, ...COPY_ONE, 'Copy this run [Enter]', { active: true });
    button(r, ...COPY_ALL, 'Copy all runs');
    if (this.noteT > 0) pill(r, PX + PW - 8, PY + 6, this.note, this.note === 'Copied' ? C.lime : C.salmon, 'right');
  }

  private renderRun(e: JournalEntry): void {
    const r = this.app.r, g = r.g, x = PX + 8, w = PW - 16, hero = HERO_BY_ID[e.hero];
    panel(r, PX, PY, PW, BTN_Y - PY - 5);
    drawText(g, hero?.name ?? e.hero, x, PY + 5, hero?.color ?? C.white, { shadow: C.black });
    const px = x + textWidth(hero?.name ?? e.hero) + 6, pw = pill(r, px, PY + 6, END_NAME[e.end], END_COL[e.end]);
    if (e.easy) pill(r, px + pw + 4, PY + 6, 'Easy mode', C.cyan);
    if (this.noteT <= 0) drawText(g, [dateText(e.at), `v${e.v}`].join('  '), x + w, PY + 7, C.lavender, { align: 'right', scale: smallS() });
    const tiles: [string, string, number][] = [
      ['Czas', fmtTime(e.time), C.white], ['Poziom postaci', String(e.level), C.white], ['Zabójstwa', fmt(e.kills), C.white],
      e.mode === 'expedition' ? ['Trudność', difficulty(e), e.torment ? C.red : MAP_RARITY[e.tier ?? 0]?.color ?? C.white] : ['Głębia', String(e.depth), C.white],
    ];
    const tw = (w - 12) / 4;
    tiles.forEach(([a, b, c], i) => statTile(r, x + i * (tw + 4), PY + 20, tw, 26, a, b, c));
    const [bx, by, bw] = BODY, y0 = by + 2 - this.body.begin(r, ...BODY);
    let y = y0;
    const text = (s: string, col: number) => wrapText(s, bw - 8).forEach((l) => { drawText(g, l, bx, y, col); y += 11; });
    const part = (title: string, s: string) => {
      if (!s) return;
      sectionTitle(r, title, bx, y, bw - 8);
      y += 10;
      text(s, C.lgray);
      y += 4;
    };
    if (e.killer) {
      const k = e.killer;
      text(`Killed by: ${k.src} (${Math.round((100 * k.share) / Math.max(1, k.recent))}%), last hit: ${k.last} -${fmt(Math.ceil(k.dmg))} HP`, C.salmon);
      y += 3;
    }
    if (e.maps.length) {
      sectionTitle(r, 'Maps: time and lowest HP', bx, y, bw - 8);
      y += 11;
      // Kafelek mapy: ikona rodzaju, akt.rząd, czas i najniższe HP (czerwone od 25%).
      const cols = 5, cw = Math.floor((bw - 4) / cols);
      e.maps.forEach(([act, row, kind, sec, low], i) => {
        const mx = bx + (i % cols) * cw, my = y + Math.floor(i / cols) * 23;
        if (my >= by + BODY[3] || my <= by - 21) return;
        r.withAlpha(0.45, () => r.roundRect(mx, my, cw - 3, 21, 3, C.black));
        drawSprite(g, NODE_INFO[kind]?.icon ?? 'ex_fight', mx + 9, my + 10);
        drawText(g, `${act}.${row} ${fmtTime(sec)}`, mx + cw - 6, my + 1, C.lgray, { align: 'right', scale: smallS() });
        drawText(g, `${low}%`, mx + cw - 6, my + 10, low <= 25 ? C.salmon : low <= 50 ? C.gold : C.lime, { align: 'right', scale: smallS() });
      });
      y += Math.ceil(e.maps.length / cols) * 23 + 4;
    }
    // Obrażenia zadane i otrzymane obok siebie.
    const half = (bw - 16) / 2;
    ([['Damage dealt', e.dealt, RAMP.gold], ['Damage taken', e.taken, RAMP.red]] as const).forEach(([title, list, ramp], c) => {
      const cx = bx + c * (half + 8);
      sectionTitle(r, title, cx, y, half);
      list.forEach(([name, pct], i) => {
        const yy = y + 10 + i * 12;
        rowBg(r, cx - 2, yy - 1, half + 2, 12, i, BODY);
        drawText(g, name, cx, yy, C.white, { scale: Math.min(1, (half - 62) / Math.max(1, textWidth(name))) });
        bar(r, cx + half - 56, yy + 4, 30, 3, pct / Math.max(1, list[0][1]), ramp);
        drawText(g, `${pct}%`, cx + half - 2, yy, C.lgray, { align: 'right' });
      });
    });
    y += 14 + Math.max(e.dealt.length, e.taken.length) * 12;
    part('Bronie', listNames(e.weapons));
    part('Passives', listNames(e.passives));
    part('Karty', listNames(e.cards, false));
    part('Relics', relicNames(e.relics));
    if (e.items.length) {
      sectionTitle(r, 'Ekwipunek', bx, y, bw - 8);
      y += 10;
      for (const [name, rarity] of e.items) text(name, RARITIES[rarity]?.color ?? C.white);
    }
    this.body.end(r, y - y0 + 4, ...BODY);
  }
}
