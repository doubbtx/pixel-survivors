import { W, type Renderer } from '../core/renderer';
import type { Input } from '../core/input';
import { C } from '../core/palette';
import { drawText, textWidth } from '../core/font';
import { tr } from '../core/i18n';
import { sfx } from '../core/audio';
import { drawSprite } from '../gfx/sprites';
import { BAL } from '../data/balance';
import { BOSS_POWER_BY_ID, type BossPowerDef } from '../data/enemies';
import type { Run } from '../game/run';
import { rollPowerOffer, takePower } from '../systems/powers';
import { inside, button, slot, fitText, pickHeader, PickList, PICK, type PickRow } from './widgets';
import { hintShowing } from './hints';

/** Pomiń: prawa część dolnego paska (po lewej podgląd C / I / Y). */
const SKIP_BTN = [W - 94, PICK.btnY, 90, PICK.btnH] as const;

/** Obrażenia mocy na poziomie `lv` w procentach poziomu 1 (systems/powers.ts). */
const powerPct = (lv: number): string => `${Math.round((1 + BAL.bossPowers.perLevel * (lv - 1)) * 100)}%`;

/**
 * Kradzież mocy po bossie: 3 nazwane ataki bossa do wyboru (1-3, klik, strzałki + Enter), X pomija.
 * Posiadana moc w ofercie = ulepszenie; inna zastępuje obecną. Prawa kolumna mówi, co stanie się z obecną mocą.
 */
export class PowerPickView {
  private readonly options: BossPowerDef[];
  private readonly list = new PickList();

  constructor(private readonly run: Run) {
    this.options = rollPowerOffer(run);
    sfx.play('chest');
  }

  /** Zwraca true, gdy wybór jest zakończony (wybrana moc albo pominięcie). */
  update(input: Input): boolean {
    if (this.options.length === 0 || input.pressed('skip')) return true;
    if (input.pressed('click') && inside(input.mouse.x, input.mouse.y, ...SKIP_BTN)) return true;
    const o = this.options[this.list.update(input, this.options.length)];
    if (!o) return false;
    takePower(this.run, o.id);
    this.run.showBanner(`Moc bossa: ${o.name}!`);
    sfx.play('levelup');
    return true;
  }

  private row(o: BossPowerDef): PickRow {
    const own = this.run.power, up = own?.id === o.id;
    return { icon: o.icon, name: o.name, col: up ? C.lime : C.pink, kindCol: up ? C.lime : C.lavender, kind: up ? `Ulepszenie: poziom ${own!.level + 1}/${BAL.bossPowers.maxLevel}` : `Faza ${o.phase + 1} bossa` };
  }

  /** Prawa kolumna: ulepszenie obecnej mocy, jej utrata albo pierwsza moc. */
  private drawChange(r: Renderer, o: BossPowerDef, x: number, y: number, h: number): void {
    const own = this.run.power;
    if (!own) { fitText(r, [['Your first boss power', C.lime]], x, y + 5, PICK.leadW, h - 8); return; }
    if (own.id === o.id) {
      fitText(r, [[`Level: ${own.level} > ${own.level + 1}`, C.lime], [`Damage: ${powerPct(own.level)} > ${powerPct(own.level + 1)}`, C.lime]], x, y + 5, PICK.leadW, h - 8);
      return;
    }
    // Zamiana obrazkami (obecna > nowa), pod nią słowami, co przepada.
    const S = 18, old = BOSS_POWER_BY_ID[own.id];
    slot(r, x, y + 5, S, C.salmon);
    drawSprite(r.g, old.icon, x + S / 2, y + 5 + S / 2);
    drawText(r.g, '>', x + S + 5, y + 9, C.yellow, { align: 'center' });
    slot(r, x + S + 10, y + 5, S, C.pink);
    drawSprite(r.g, o.icon, x + S + 10 + S / 2, y + 5 + S / 2);
    fitText(r, [[`You lose: ${tr(old.name)} (lv. ${own.level})`, C.salmon]], x, y + 26, PICK.leadW, h - 28);
  }

  render(r: Renderer): void {
    pickHeader(r, 'Moc bossa', 'Fires at your enemies on its own. You keep only one.', 'Change', C.yellow, hintShowing());
    this.list.render(r, this.options.map((o) => this.row(o)), (i, x, y, h) => {
      fitText(r, [[this.options[i].desc, C.white]], x + PICK.text, y + 20, PICK.textW, h - 22);
      this.drawChange(r, this.options[i], x + PICK.lead, y, h);
    });
    const label = this.run.power ? 'Keep current [X]' : 'Skip [X]';
    button(r, ...SKIP_BTN, label, { scale: Math.min(1, (SKIP_BTN[2] - 6) / textWidth(label)) });
  }
}
