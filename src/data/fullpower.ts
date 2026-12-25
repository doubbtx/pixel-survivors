import type { SaveData } from '../core/save';
import type { Run } from '../game/run';
import { BAL } from './balance';

/**
 * Pełnia mocy (0.75): jedna wielka moc na bohatera, zdobywana na stałe za pierwsze pokonanie bossa aktu 2 tym bohaterem i działająca
 * od następnej wyprawy. Zachowanie jest w zasobie bohatera (systems/resource.ts) i w broni Takezo (systems/weapons.ts), liczby w BAL.fullPower.
 * Teksty po angielsku (polski w core/i18n-pl.ts).
 */
export interface FullPower {
  name: string;
  desc: string;
  /** Co ją odbiera w walce. */
  lose: string;
}

const P = BAL.fullPower;

export const FULL_POWERS: Record<string, FullPower> = {
  kestra: {
    name: 'Endless Volley', desc: `Full Focus stays full and fires a free Volley every ${P.focus.every} s.`,
    lose: 'One hit takes all your Focus.',
  },
  borgun: {
    name: 'Endless Frenzy', desc: `Every kill up close makes Frenzy longer, and every ${P.fury.slam} kills in it trigger a free Shockwave.`,
    lose: `A few seconds without a kill end it, and each hit cuts it by ${P.fury.hurt} s.`,
  },
  ignara: {
    name: 'White Heat', desc: `Above ${BAL.resource.heat.burnFrom} Heat a free Fireball flies out every ${P.heat.every} s. Q and E heat you up twice as fast, and a dodge takes only half of the Heat.`,
    lose: 'The heat burns you all the time, and one hit cools you down to zero.',
  },
  morwen: {
    name: 'Restless Graves', desc: 'Full Souls stay full: every enemy that dies near you rises as a ghost and explodes when its time is up.',
    lose: 'One hit scatters all your Souls.',
  },
  vesper: {
    name: 'No Mercy', desc: `Full Combo is never spent: a free Execution strikes every ${P.streak.every} s with full force.`,
    lose: 'One hit resets the Combo.',
  },
  aurel: {
    name: 'Day of Judgment', desc: 'Every Grace also calls down a free Judgment on nearby enemies, as strong as with full Faith.',
    lose: `Each hit takes ${P.faith.hurt} Faith, so the next Grace comes later.`,
  },
  takezo: {
    name: 'Cross Cut', desc: `In Flow your swords also cut up and down, ${Math.round((P.rhythm.dmg - 1) * 100)}% harder than to the sides.`,
    lose: 'One hit ends Flow.',
  },
};

/** Wspólna część każdej Pełni mocy: szybki akt 1 (BAL.fullPower.quick). */
export const QUICK_ACT = `Act 1 on Common and Magic: goals ${Math.round((1 - P.quick.goal) * 100)}% shorter and weaker enemies, but hits on regular maps hurt ${Math.round((P.quick.cap - 1) * 100)}% more.`;

/** Tyle ukończonych map w jednej wyprawie oznacza pokonanego bossa aktu 2. */
export const POWER_MAPS = BAL.expedition.rows * 2;
export const powerId = (hero: string): string => `full:${hero}`;
export const hasPower = (s: SaveData, hero: string): boolean => s.unlocks.includes(powerId(hero));

/** Czy bohater ma Pełnię mocy w tym runie. */
export const powered = (run: Run): boolean => !!run.expedition?.power;
