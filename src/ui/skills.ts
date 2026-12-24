import type { Renderer } from '../core/renderer';
import { C } from '../core/palette';
import { drawText, textWidth, wrapText, DESC, descS, descLH, smallS } from '../core/font';
import { drawSprite } from '../gfx/sprites';
import { tr } from '../core/i18n';
import type { AbilityDef, AbilitySlot } from '../data/heroes';
import { actionKey, isTouch } from '../core/input';
import { slot } from './widgets';
import { TOUCH_LABEL } from './hud';

/** Oznaczenie umiejętności w opisach: klawisz (z przypisań w Ustawieniach → Sterowanie), a na dotyku napis z jej przycisku w grze. */
const skillKey = (s: AbilitySlot): string => (isTouch() ? TOUCH_LABEL[s] : `[${actionKey(s)}]`);

export interface SkillEntry {
  def: AbilityDef;
  /** Poziom w runie (brak = opis z wyboru bohatera). */
  level?: number;
  /** Odnowienie albo ładowanie (gotowy tekst). */
  cd: string;
  /** Pokazać ewolucję (warunek i efekt) pod opisem. */
  evo: boolean;
}

/**
 * Lista umiejętności z opisami: ikona, klawisz, nazwa, poziom i odnowienie w pierwszym wierszu, opis tekstem opisowym (DESC),
 * opcjonalnie ewolucja (synergia, która ją odblokowuje, i efekt). Zwraca dolną krawędź.
 */
export function drawSkills(r: Renderer, list: SkillEntry[], x: number, y: number, w: number): number {
  const g = r.g, tw = (w - 26) / descS(), lh = descLH();
  for (const s of list) {
    const d = s.def;
    slot(r, x, y, 18, d.color);
    drawSprite(g, d.icon, x + 9, y + 9);
    const tx = x + 24;
    drawText(g, skillKey(d.slot), tx, y - 1, C.lavender);
    drawText(g, d.name, tx + textWidth(skillKey(d.slot)) + 4, y - 1, d.color);
    const info = s.level !== undefined && d.maxLevel > 1 ? `poz. ${s.level}/${d.maxLevel}   ${s.cd}` : s.cd;
    drawText(g, info, x + w, y - 1, C.lgray, { align: 'right', scale: smallS() });
    let ly = y + 10;
    for (const line of wrapText(d.desc, tw)) { drawText(g, line, tx, ly, C.white, DESC); ly += lh; }
    if (s.evo && d.evo) {
      const t = d.evolved ? 'Ewolucja aktywna.' : `Ewolucja (synergia ${d.evo.tag}): ${tr(d.evo.name)}. ${tr(d.evo.desc)}`;
      for (const line of wrapText(t, tw)) { drawText(g, line, tx, ly, d.evolved ? C.gold : C.yellow, DESC); ly += lh; }
    }
    y = Math.max(y + 22, ly + 4);
  }
  return y;
}
