import { W, H, SW, OX, type Renderer } from '../core/renderer';
import { C, PAL } from '../core/palette';
import { drawText, wrapText, textWidth, smallS, DESC, descS, descLH } from '../core/font';
import { tr } from '../core/i18n';
import { sfx } from '../core/audio';
import type { Input } from '../core/input';
import { drawSprite } from '../gfx/sprites';
import type { HeroDef } from '../data/heroes';
import type { Run } from '../game/run';
import { FULL_POWERS, POWER_MAPS, QUICK_ACT } from '../data/fullpower';
import { button, drawTip, hovered, inside, panel } from './widgets';
import { meter } from './theme';

/**
 * Pełnia mocy na ekranach (data/fullpower.ts): opis przy wyborze bohatera, pasek celu na mapie i pełnoekranowa nagroda po bossie aktu 2.
 */

/** Opis mocy: co daje, co ją odbiera i szybki akt 1. Zwraca dolną krawędź. */
function powerText(r: Renderer, hero: string, x: number, y: number, w: number): number {
  const fp = FULL_POWERS[hero], rows: [string, number][] = [[fp.desc, C.white], [fp.lose, C.salmon], [QUICK_ACT, C.lgray]];
  for (const [text, col] of rows) {
    for (const line of wrapText(text, w / descS())) { drawText(r.g, line, x, y, col, DESC); y += descLH(); }
    y += 4;
  }
  return y;
}

/** Zakładka wyboru bohatera: nazwa, stan (zdobyta albo postęp najlepszej wyprawy), opis. Zwraca dolną krawędź. */
export function drawFullPower(r: Renderer, h: HeroDef, have: boolean, best: number, x: number, y: number, w: number): number {
  const g = r.g;
  drawSprite(g, 'ui_power', x + 8, y + 8);
  drawText(g, FULL_POWERS[h.id].name, x + 22, y - 1, C.gold, { scale: 1.5, shadow: C.black });
  y += 21;
  if (have) drawText(g, 'Yours: it works in every Expedition.', x, y, C.lime);
  else {
    drawText(g, `Defeat the act 2 boss with ${h.name}.`, x, y, C.yellow);
    const n = Math.min(best, POWER_MAPS), num = `${n}/${POWER_MAPS}`, bw = 60;
    meter(r, x + w - bw, y + 2, bw, 6, n / POWER_MAPS, C.gold);
    drawText(g, num, x + w - bw - 5, y, C.white, { align: 'right' });
  }
  return powerText(r, h.id, x, y + 16, w);
}

/** Pasek celu pod mapą aktów 1-2: ile map do Pełni mocy (pod myszą opis). */
export function drawPowerGoal(r: Renderer, run: Run, x: number, y: number, w: number, h: number): void {
  const n = run.expedition!.cleared, num = `${n}/${POWER_MAPS}`, label = 'Full Power', fp = FULL_POWERS[run.hero.id];
  panel(r, x, y, w, h, C.gold, C.navy);
  drawSprite(r.g, 'ui_power', x + 11, y + h / 2);
  const lx = x + 22, bx = lx + textWidth(label) + 6, nx = x + w - 6;
  drawText(r.g, label, lx, y + h / 2 - 5.5, C.gold);
  drawText(r.g, num, nx, y + h / 2 - 5.5, C.white, { align: 'right' });
  meter(r, bx, y + h / 2 - 2, nx - textWidth(num) - 5 - bx, 4, n / POWER_MAPS, C.gold);
  if (hovered(x, y, w, h)) {
    const lines: [string, number][] = [[`Defeat the act 2 boss with ${run.hero.name}.`, C.yellow], [fp.desc, C.white], [fp.lose, C.salmon]];
    drawTip(r, { title: `${tr('Full Power')}: ${tr(fp.name)}`, col: C.gold, lines }, x, y, w, h, 230);
  }
}

const VIEW_W = 330, VIEW_X = (W - VIEW_W) / 2, OK_BTN = [W / 2 - 80, H - 30, 160, 22] as const;

/** Nagroda na cały ekran: bohater w promieniach, nazwa mocy i opis. Zamyka ją Enter albo przycisk. */
export class FullPowerView {
  private t = 0;

  constructor(private readonly hero: HeroDef, private readonly sprite: string) {
    sfx.play('evolve');
  }

  /** Zwraca true, gdy gracz zamyka ekran (nie od razu: ręka jeszcze wciska klawisze z walki). */
  update(dt: number, inp: Input): boolean {
    this.t += dt;
    if (this.t < 0.8) return false;
    return inp.pressed('confirm') || (inp.pressed('click') && inside(inp.mouse.x, inp.mouse.y, ...OK_BTN));
  }

  render(r: Renderer): void {
    const g = r.g, cx = W / 2, cy = 74, fp = FULL_POWERS[this.hero.id];
    r.rect(-OX, 0, SW, H, C.navy);
    // Komiksowe promienie: na przemian dwa odcienie, wolno się obracają.
    for (let i = 0; i < 12; i++) {
      const a = this.t * 0.15 + (i * Math.PI) / 6, R = SW;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      g.lineTo(cx + Math.cos(a + Math.PI / 12) * R, cy + Math.sin(a + Math.PI / 12) * R);
      g.fillStyle = PAL[C.slate];
      g.fill();
    }
    const k = Math.min(1, this.t / 0.35), pop = 1 + (1 - k) * 0.6;
    r.circle(cx, cy, 35 * pop, C.black, true);
    r.circle(cx, cy, 33 * pop, C.gold, true);
    drawSprite(g, `${this.sprite}@0`, cx, cy, { scale: 3 });
    drawText(g, 'Full Power!', cx, 4, C.yellow, { align: 'center', scale: 2, outline: C.black });
    drawText(g, `${this.hero.name}: ${tr(fp.name)}`, cx, 112, this.hero.color, { align: 'center', scale: 1.5, outline: C.black });
    panel(r, VIEW_X, 134, VIEW_W, 100, C.gold);
    const end = powerText(r, this.hero.id, VIEW_X + 10, 139, VIEW_W - 20);
    drawText(g, 'It works from your next Expedition.', cx, Math.max(end, 219), C.lime, { align: 'center', scale: Math.max(smallS(), 0.9) });
    button(r, ...OK_BTN, 'Continue [Enter]', { active: true });
  }
}
