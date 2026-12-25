import { C } from '../core/palette';
import { tr } from '../core/i18n';
import { BAL } from '../data/balance';
import { BIOME_WAVES } from '../data/waves';
import { BIOME_MINIBOSS, ELITE_MODS, ENEMIES } from '../data/enemies';
import { ELEMENTS } from '../data/elements';
import { SCRIPT_BY_ID } from '../data/scripts';
import { objectiveLabel } from '../data/levels';
import { NODE_INFO, MAP_RARITY, MAP_MOD_BY_ID, isCombat, levelAt, mapReward, type MapNode, type NodeKind } from '../data/expedition';
import { FULL_POWERS } from '../data/fullpower';
import type { Run } from '../game/run';
import type { RoadDef } from '../data/road';
import { signOf } from './road';

/** Jedna rzecz do pokazania przy mapie: krótka nazwa, pełny opis i kolor (czerwony = gorzej, zielony = lepiej). */
export interface BriefLine {
  name: string;
  desc: string;
  col: number;
}

/**
 * Skrót węzła mapy wyprawy ułożony według pytań gracza: co mam zrobić (`goal`), co mi grozi (`risks`), co dostanę (`gains`)
 * i kogo spotkam (`foes`). Same dane; układ rysuje ui/expedition.ts.
 */
export interface NodeBrief {
  icon: string;
  title: string;
  col: number;
  /** Trudność mapy albo nazwa bossa ('' = węzeł bez walki). */
  tier: string;
  goal: string;
  risks: BriefLine[];
  gains: BriefLine[];
  foes: { name: string; sprite: string }[];
  /** Znak drogi, który zostawi ten węzeł (boss i Rozdarcie z daleka: brak). */
  sign?: { road: RoadDef; line: BriefLine };
}

/** Zagrożenie wynikające z samego rodzaju mapy. */
const KIND_RISK: Partial<Record<NodeKind, [string, string]>> = {
  elite: ['Elites and a miniboss', 'much harder than a normal map'],
  ambush: ['Ambush', 'rings of enemies close in from all sides'],
  hunt: ['Miniboss', 'tougher than usual, it escapes when time runs out'],
  vault: ['Wardens', 'waves of guards in a closed arena'],
};

/** Nagroda za ukończenie według rodzaju mapy. */
const KIND_GAIN: Partial<Record<NodeKind, string>> = {
  fight: 'Gold and a card', elite: 'Elite chest and an elite card', dungeon: 'Two chests and gold', ambush: 'Elite chest and a card',
  hunt: 'Boss chest and a card', vault: 'Treasure, a chance for a unique', boss: 'Boss chest, card and boss power',
};

/** `hidden`: podgląd z daleka, w którym Rozdarcie pozostaje tajemnicą; `goal`: bohater nie ma jeszcze Pełni mocy (nagroda bossa aktu 2). */
export function nodeBrief(run: Run, row: number, m: MapNode, hidden = false, goal = false): NodeBrief {
  const kind = NODE_INFO[m.kind], X = BAL.expedition, ex = run.expedition!;
  if (!isCombat(m.kind) || (m.kind === 'secret' && hidden)) return { icon: kind.icon, title: kind.name, col: kind.color, tier: '', goal: kind.desc, risks: [], gains: [], foes: [], sign: hidden && m.kind === 'secret' ? undefined : signOf(ex, m.kind) };
  const lv = levelAt(ex.act, row, m, ex.torment ?? 0, ex.power), rar = MAP_RARITY[m.rarity ?? 0], boss = m.kind === 'boss';
  const risks: BriefLine[] = [], gains: BriefLine[] = [];
  const kr = KIND_RISK[m.kind];
  if (kr) risks.push({ name: kr[0], desc: kr[1], col: C.orange });
  if (m.eliteMods) risks.push({ name: 'Elites', desc: m.eliteMods.map((k) => tr(ELITE_MODS[k].name)).join(' + '), col: C.orange });
  for (const id of m.mods ?? []) risks.push({ name: MAP_MOD_BY_ID[id].name, desc: MAP_MOD_BY_ID[id].desc, col: C.salmon });
  if (m.affinity) {
    const en = tr(ELEMENTS[m.affinity.el].name);
    if (m.affinity.kind === 'weak') gains.push({ name: `Weak to ${en}`, desc: `your ${en} deals +${Math.round((X.weakMul - 1) * 100)}%`, col: C.lime });
    else risks.push({ name: `Resists ${en}`, desc: `your ${en} deals -${Math.round((1 - BAL.bossResist.mul) * 100)}%, no statuses`, col: C.salmon });
  }
  const sc = m.script ? SCRIPT_BY_ID[m.script] : null;
  if (sc) risks.push({ name: sc.name, desc: sc.desc, col: C.yellow });
  const kg = KIND_GAIN[m.kind], rew = mapReward(m);
  if (kg) gains.unshift({ name: kg, desc: '', col: C.gold });
  if (goal && boss && ex.act === 2) gains.unshift({ name: 'Full Power', desc: FULL_POWERS[run.hero.id].name, col: C.yellow });
  if (rew > 0) gains.push({ name: `+${rew}% loot, +${Math.round(rew * X.rewardEssence)}% essence`, desc: '', col: C.gold });
  const ids = boss ? [] : [...new Set((BIOME_WAVES[lv.biome] ?? []).flatMap((w) => w.mix.map(([id]) => id)))];
  if (m.kind === 'elite' || m.kind === 'secret') ids.unshift(BIOME_MINIBOSS[lv.biome]);
  return {
    icon: kind.icon, title: m.name ?? kind.name, col: boss ? kind.color : rar.color,
    tier: boss ? lv.bossName : rar.name,
    goal: lv.dungeon ? `Fale lochu: ${lv.dungeonKind === 'vault' ? BAL.secretsMap.vaultWaves : BAL.events.dungeonWaves}` : objectiveLabel(lv.objective),
    risks, gains, sign: signOf(ex, m.kind),
    foes: ids.filter((id) => ENEMIES[id]).map((id) => ({ name: ENEMIES[id].name, sprite: `${ENEMIES[id].sprite}@0` })),
  };
}
