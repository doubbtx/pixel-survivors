import { heroRecord, type SaveData } from '../core/save';
import { addJournal, type RunEnd } from './journal';
import type { Run, RunSnapshot, SlotMode } from './run';

/**
 * Koniec runu w slocie trybu (śmierć, poddanie, porzucenie, ukończona Ekspedycja): rekordy bohatera, wpis w dzienniku
 * i wyczyszczenie slotu. Wyjście z gry w trakcie poziomu nie kończy runu — poziom wznawia się z zapisu.
 */
export function endSlotRun(save: SaveData, mode: SlotMode, r: RunSnapshot, end: RunEnd, killer?: Run['killedBy']): void {
  const rec = heroRecord(save, r.hero);
  if (mode === 'endless') rec.bestEndless = Math.max(rec.bestEndless, r.totalTime);
  else rec.bestExpedition = Math.max(rec.bestExpedition, r.expedition?.cleared ?? 0);
  addJournal(save, r, end, killer);
  save.slots[mode] = null;
}
