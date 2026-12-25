import { C } from '../core/palette';
import { BAL } from './balance';
import type { ExpeditionState, NodeKind } from './expedition';

/**
 * Znaki drogi (0.76): każdy ukończony węzeł aktu zostawia znak swojej drogi. Po bossie aktu droga z największą liczbą znaków
 * daje bonus do końca wyprawy (remis: gracz wybiera), a ta sama droga w kolejnym akcie podnosi jego poziom.
 * W ostatnim akcie znaki zamieniają się na esencję. Liczby: BAL.road, działanie: systems/road.ts i miejsca czytające `roadLevel`.
 */
export type RoadId = 'battle' | 'riches' | 'peace' | 'trail';

export interface RoadDef {
  id: RoadId;
  name: string;
  icon: string;
  color: number;
  /** Rodzaje węzłów, które dają znak tej drogi (Rozdarcie liczy się jak trudna walka). */
  kinds: NodeKind[];
  /** `kinds` słowami dla gracza. */
  from: string;
  /** Jedno zdanie do opisu węzła. */
  short: string;
  /** Działanie na poziomie 1..BAL.road.max. */
  desc: (level: number) => string;
}

const R = BAL.road;
const pct = (v: number): number => Math.round(v * 100);

export const ROADS: RoadDef[] = [
  {
    id: 'battle', name: 'Battle', icon: 'rd_battle', color: C.salmon, kinds: ['elite', 'hunt', 'ambush', 'secret'], from: 'Elites, Hunt, Ambush', short: 'stronger attacks after killing an elite',
    desc: (l) => `Killing an elite gives ${R.battle.time[l - 1]} s of +${pct(R.battle.might[l - 1])}% damage and +${pct(R.battle.atkSpeed[l - 1])}% attack speed. Elites come ${pct(R.battle.elites[l - 1])}% more often.`,
  },
  {
    id: 'riches', name: 'Riches', icon: 'rd_riches', color: C.gold, kinds: ['treasure', 'vault', 'dungeon', 'shop'], from: 'Treasure, Vault, Dungeon, Shop', short: 'cheaper shops and anvils, more Golden Slimes',
    desc: (l) => `Shops and anvils cost ${pct(R.riches.cut[l - 1])}% less gold. Golden Slimes appear ${R.riches.slimes[l - 1]}x as often.`,
  },
  {
    id: 'peace', name: 'Peace', icon: 'rd_peace', color: C.lime, kinds: ['rest', 'shrine', 'anvil'], from: 'Camp, Shrine, Anvil', short: 'a shrine at the start of every map',
    desc: (l) => `Every map starts with a shrine near you and new ones come ${pct(R.peace.rate[l - 1])}% more often. Their effects last ${R.peace.time[l - 1]} s.`,
  },
  {
    id: 'trail', name: 'Trail', icon: 'rd_trail', color: C.cyan, kinds: ['fight'], from: 'Normal fights', short: 'more rerolls and upgrades to pick from',
    desc: (l) => `${l > 1 ? 'Level-ups offer 1 more upgrade. ' : ''}Extra level-up rerolls after every fight: ${R.trail.rerolls[l - 1]}.`,
  },
];
export const ROAD_BY_ID = Object.fromEntries(ROADS.map((d) => [d.id, d])) as Record<RoadId, RoadDef>;

export const roadOf = (kind: NodeKind): RoadDef | undefined => ROADS.find((d) => d.kinds.includes(kind));

/** Rzymski poziom bonusu do napisów. */
export const roman = (n: number): string => 'I'.repeat(n);

/** Znaki zebrane w bieżącym akcie. */
export function roadSigns(ex: ExpeditionState): Record<RoadId, number> {
  const out: Record<RoadId, number> = { battle: 0, riches: 0, peace: 0, trail: 0 };
  ex.path.forEach((lane, row) => { const m = ex.map[row]?.[lane], d = m && roadOf(m.kind); if (d) out[d.id]++; });
  return out;
}

/** Najwięcej znaków jednej drogi i drogi, które tyle mają. */
export function leadingRoads(signs: Record<RoadId, number>): { best: number; ids: RoadId[] } {
  const best = Math.max(...ROADS.map((d) => signs[d.id]));
  return { best, ids: best ? ROADS.filter((d) => signs[d.id] === best).map((d) => d.id) : [] };
}

/** Poziom bonusu drogi zdobytego w poprzednich aktach (0 = brak). */
export const roadLevel = (ex: ExpeditionState | null | undefined, id: RoadId): number => ex?.road?.[id] ?? 0;

/** Poziom po dołożeniu bonusu za `signs` znaków (od `strong` znaków dwa poziomy naraz). */
export const roadAfter = (ex: ExpeditionState, id: RoadId, signs: number): number => Math.min(R.max, roadLevel(ex, id) + (signs >= R.strong ? 2 : 1));

/** Ostatni akt wyprawy: znaki nie mają już na czym zadziałać i zamieniają się na esencję. */
export const roadToEssence = (ex: ExpeditionState): boolean => ex.act > BAL.expedition.acts || (ex.act === BAL.expedition.acts && !ex.voidKey);

/** Mnożnik esencji za znaki ostatniego aktu. */
export const roadEssence = (ex: ExpeditionState): number => 1 + leadingRoads(roadSigns(ex)).best * R.essence;

/** Mnożnik cen złota w sklepach i przy kowadłach. */
export const roadPrice = (ex: ExpeditionState | null | undefined): number => { const l = roadLevel(ex, 'riches'); return l ? 1 - R.riches.cut[l - 1] : 1; };

/** Flagi runu z bonusów dróg (lista flag: data/cards.ts). */
export function roadFlags(ex: ExpeditionState | null | undefined): Record<string, number> {
  const b = roadLevel(ex, 'battle'), r = roadLevel(ex, 'riches'), p = roadLevel(ex, 'peace'), f: Record<string, number> = {};
  if (b) f.eliteRate = R.battle.elites[b - 1];
  if (r) f.goldSlimeRate = R.riches.slimes[r - 1] - 1;
  if (p) f.shrineRate = R.peace.rate[p - 1];
  return f;
}
