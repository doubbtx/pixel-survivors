import type { Run } from '../game/run';
import { C } from '../core/palette';
import { BAL } from '../data/balance';
import { roadLevel } from '../data/road';

const NAME = 'Blood trail';

/** Droga Walki: zabita elita albo miniboss daje chwilę dużo mocniejszych ataków; kolejna odnawia czas. */
export function roadOnElite(run: Run): void {
  const lvl = roadLevel(run.expedition, 'battle'), B = BAL.road.battle;
  if (!lvl) return;
  const on = run.buffs.find((b) => b.name === NAME), t = B.time[lvl - 1];
  if (on) { on.t = t; return; }
  run.buffs.push({ name: NAME, stats: { might: B.might[lvl - 1], atkSpeed: B.atkSpeed[lvl - 1] }, t });
  run.recomputeStats();
  run.popText(run.player.x, run.player.y - 16, NAME, C.salmon);
}
