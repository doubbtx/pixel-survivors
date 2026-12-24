import { W, type Renderer } from '../core/renderer';
import type { Input } from '../core/input';
import { C } from '../core/palette';
import { sfx } from '../core/audio';
import { tr } from '../core/i18n';
import { rng } from '../core/rng';
import { BAL } from '../data/balance';
import { RELICS, RELIC_BY_ID, type RelicDef } from '../data/relics';
import type { Run } from '../game/run';
import { inside, button, fitText, pickHeader, pickRow, PickList, PICK, type PickRow } from './widgets';

/** Zostaw obecne (krok wymiany): prawa część dolnego paska (po lewej podgląd C / I / Y). */
const KEEP_BTN = [W - 134, PICK.btnY, 130, PICK.btnH] as const;

/**
 * Relikwia po bossie (R2): 3 do wyboru (1-3, klik, strzałki + Enter). Przy limicie BAL.relics.max drugi krok:
 * którą z posiadanych oddać (albo „Zostaw obecne” — nowa przepada). Zaleta po lewej, wada w prawej kolumnie na czerwono.
 */
export class RelicPickView {
  private readonly offer: RelicDef[];
  /** Wybrana nowa relikwia, gdy trzeba oddać jedną z posiadanych. */
  private pending: RelicDef | null = null;
  private list = new PickList();
  /** Do kiedy (performance.now) krok wymiany ignoruje wejście — podwójny tap nie oddaje od razu relikwii spod palca. */
  private lockUntil = 0;

  constructor(private readonly run: Run) {
    const pool = RELICS.filter((r) => !run.relic(r.id) && (!r.mode || r.mode === run.mode));
    const out: RelicDef[] = [];
    while (out.length < BAL.relics.offer && pool.length) out.push(pool.splice(Math.floor(rng.next() * pool.length), 1)[0]);
    this.offer = out;
    sfx.play('chest');
  }

  private get options(): RelicDef[] {
    return this.pending ? this.run.relics.map((id) => RELIC_BY_ID[id]) : this.offer;
  }

  private take(r: RelicDef): void {
    this.run.relics.push(r.id);
    this.run.onBuildChanged();
    this.run.showBanner(`${tr('Relic')}: ${tr(r.name)}!`);
    sfx.play('levelup');
  }

  /** Zwraca true, gdy wybór jest zakończony. */
  private choose(r: RelicDef): boolean {
    if (this.pending) {
      // Oddana relikwia: wymiana na nową.
      this.run.relics = this.run.relics.filter((id) => id !== r.id);
      this.take(this.pending);
      return true;
    }
    if (this.run.relics.length >= BAL.relics.max) {
      this.pending = r;
      this.list = new PickList(1);
      this.lockUntil = performance.now() + 300;
      sfx.play('select');
      return false;
    }
    this.take(r);
    return true;
  }

  update(input: Input): boolean {
    if (this.options.length === 0) return true;
    if (this.pending) {
      if (performance.now() < this.lockUntil) return false;
      // Zostaw obecne (nowa relikwia przepada).
      if (input.pressed('back') || input.pressed('skip') || (input.pressed('click') && inside(input.mouse.x, input.mouse.y, ...KEEP_BTN))) return true;
    }
    const i = this.list.update(input, this.options.length);
    return i >= 0 && this.choose(this.options[i]);
  }

  private drawText(r: Renderer, rel: RelicDef, x: number, y: number, h: number): void {
    fitText(r, [[rel.desc, C.white]], x + PICK.text, y + 20, PICK.textW, h - 22);
    fitText(r, [[rel.drawback, C.salmon]], x + PICK.lead, y + 5, PICK.leadW, h - 8);
  }

  render(r: Renderer): void {
    const p = this.pending, row = (rel: RelicDef): PickRow => ({ icon: rel.icon, name: rel.name, col: p ? C.salmon : C.gold });
    if (p) pickHeader(r, 'Swap a relic', 'You can carry 3 relics. Pick one to give up.', 'Downside', C.yellow, false);
    else pickHeader(r, 'Relic - boss reward', 'Lasts the whole run (max 3)', 'Downside', C.yellow, false);
    // Wymiana: nowa relikwia nad posiadanymi, żeby było z czym porównać.
    if (p) {
      const [x, y, , h] = this.list.rect(-1, this.options.length);
      pickRow(r, { icon: p.icon, name: p.name, col: C.lime, kind: 'New relic', tint: C.lime }, '', x, y, h, false);
      this.drawText(r, p, x, y, h);
    }
    this.list.render(r, this.options.map(row), (i, x, y, h) => this.drawText(r, this.options[i], x, y, h));
    if (p) button(r, ...KEEP_BTN, 'Keep current [Esc]');
  }
}
