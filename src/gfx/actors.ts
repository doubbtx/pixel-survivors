import { BOSSES } from './bosses';
import { HERO_MODELS } from './heroes';
import { LOOKS, MONSTER_MODELS } from './monsters';
import type { Painter } from './painter';

/**
 * Rejestr postaci z klatkami animacji: bohaterowie (heroes.ts), wrogowie i minibossy (monsters.ts), bossowie (bosses.ts).
 * Klatka `f` to parametr rysowania, kod gry wybiera ją przez animFrame().
 */

/** Śmierć według materiału (game/render.ts, efekt 'fade'): rozprysk, rozpad na spadające bryły, rozbicie na odłamki; reszta blednie. */
export type DeathStyle = 'fade' | 'splat' | 'crumble' | 'shatter';
export const DEATH_STYLE: Record<string, DeathStyle> = {
  slime: 'splat', goldslime: 'splat', toad: 'splat', toadqueen: 'splat', lurker: 'splat',
  golem: 'crumble', dungeonkeeper: 'crumble', shieldbearer: 'crumble', mimic: 'crumble',
  sentinel: 'shatter', vaultwarden: 'shatter', blinker: 'shatter', splitter: 'shatter', voidprism: 'shatter',
  mirror: 'shatter', shatterknight: 'shatter', spinner: 'shatter',
};

/** Sekwencja klatek i liczba kroków symulacji na klatkę. */
export const ANIM: Record<string, { seq: number[]; speed: number }> = {
  kestra: { seq: [0, 1, 2, 3], speed: 7 },
  borgun: { seq: [0, 1, 2, 3], speed: 8 },
  ignara: { seq: [0, 1, 2, 3], speed: 7 },
  morwen: { seq: [0, 1, 2, 3], speed: 8 },
  vesper: { seq: [0, 1, 2, 3], speed: 6 },
  takezo: { seq: [0, 1, 2, 3], speed: 7 },
  aurel: { seq: [0, 1, 2, 3], speed: 8 },
  angel: { seq: [0, 1, 2, 3], speed: 6 },
  angelbig: { seq: [0, 1, 2, 3], speed: 7 },
  wraith: { seq: [0, 1, 2, 3], speed: 6 },
  wraithbig: { seq: [0, 1, 2, 3], speed: 7 },
  slime: { seq: [0, 1, 2, 3], speed: 9 },
  goldslime: { seq: [0, 1, 2, 3], speed: 5 },
  bat: { seq: [0, 1, 0, 2], speed: 4 },
  golem: { seq: [0, 1, 2, 3], speed: 10 },
  eye: { seq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 1], speed: 6 },
  wisp: { seq: [0, 1, 2, 1], speed: 5 },
  spinner: { seq: [0, 1, 2, 3], speed: 4 },
  cultist: { seq: [0, 2, 0, 3, 0, 2, 0, 1], speed: 9 },
  sentinel: { seq: [0, 1, 2, 3], speed: 10 },
  boss: { seq: [0, 1, 2, 3], speed: 12 },
  mimic: { seq: [0, 1], speed: 8 },
  shieldbearer: { seq: [0, 1, 2, 1], speed: 9 },
  summoner: { seq: [0, 1, 2, 1], speed: 8 },
  kamikaze: { seq: [0, 1], speed: 4 },
  blinker: { seq: [0, 1, 2, 3], speed: 6 },
  weaver: { seq: [0, 1, 2, 3], speed: 6 },
  stag: { seq: [0, 1, 2, 3], speed: 5 },
  boar: { seq: [0, 1, 2, 3], speed: 6 },
  thornling: { seq: [0, 1, 0, 1, 2, 3], speed: 9 },
  toad: { seq: [0, 1, 2, 1, 0, 3], speed: 8 },
  lurker: { seq: [0, 1, 2, 3], speed: 8 },
  salamander: { seq: [0, 1, 2, 3], speed: 6 },
  scorpion: { seq: [0, 1, 2, 3], speed: 7 },
  splitter: { seq: [0, 1, 2, 3], speed: 7 },
  mirror: { seq: [0, 1, 2, 3], speed: 6 },
  boarking: { seq: [0, 1, 2, 3], speed: 7 },
  toadqueen: { seq: [0, 1, 2, 1, 0, 3], speed: 9 },
  sandtyrant: { seq: [0, 1, 2, 3], speed: 8 },
  shatterknight: { seq: [0, 1, 2, 3], speed: 7 },
  voidprism: { seq: [0, 1, 2, 3], speed: 8 },
  vaultwarden: { seq: [0, 1, 2, 3], speed: 11 },
  dungeonkeeper: { seq: [0, 1, 2, 3], speed: 11 },
};

/** Numer klatki dla czasu (kroki symulacji) z przesunięciem `seed`, żeby tłum nie ruszał się synchronicznie. */
export function animFrame(base: string, step: number, seed: number): number {
  const a = ANIM[base.startsWith('boss') ? 'boss' : base.split('~')[0]];
  if (!a) return 0;
  return a.seq[Math.floor((step + seed) / a.speed) % a.seq.length];
}

/** Sprite wroga w danym biomie: '<wróg>.<biom>', gdy ma tam własną odmianę, inaczej bez zmian. */
export const biomeLook = (sprite: string, biome: number): string => (LOOKS[sprite]?.[biome - 1] ? `${sprite}.${biome}` : sprite);

/** Rysowanie postaci po nazwie sprite'a ('kestra', 'slime.2', 'boss1'). */
export const ACTORS: Record<string, (f: number) => Painter> = { ...HERO_MODELS, ...MONSTER_MODELS };
for (const [name, looks] of Object.entries(LOOKS)) looks.forEach((draw, i) => { ACTORS[`${name}.${i + 1}`] = draw; });
BOSSES.forEach((draw, i) => { ACTORS[`boss${i}`] = draw; });
