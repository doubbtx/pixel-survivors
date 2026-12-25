/**
 * Paleta gry (od 0.74 oprawa „Komiks”): 32 kolory, nasycone i jasne, z atramentowym granatem zamiast czerni. Cała grafika i UI
 * używają wyłącznie tych indeksów (`C.*`). Te same nazwy mają dwa zestawy: WORLD dla świata i sprite'ów, IFACE dla okien
 * i napisów (kobaltowe panele, jaśniejsze barwy tekstu); `usePal` przełącza je w beginWorld / endWorld.
 */
const P = (s: string) => s.trim().split(/\s+/).map((h) => `#${h}`);
/* Kolejność jak w C: rust clay cream tan brown dbrown ddbrown dred, red orange gold yellow lime green dgreen teal,
   dblue blue cyan white lgray lavender dgray slate, navy black hotpink plum pink salmon peach skin. */
const WORLD = P(`d9482b f08a3c fff0c4 f7b96a d07c44 98503a 56293a b81e38  ff3b3f ff8a1f ffc02e ffee58 a8ec4c 6ac84a 3fa858 247f66
  2257b8 22a6f0 5cf0ff ffffff dbe6f5 a3b4da 6b7bb0 465291  2f3570 1d1238 ff1f62 8a3fa0 e062b8 ff8c86 ffd0a6 dd9468`);
const IFACE = P(`d9482b ff9a4a fff0c4 f7b96a c9733f 84432f 4a2433 b81e38  ff4b4f ff9430 ffc62e fff06a a6f04e 57c247 2f9f62 1f6b8c
  2257d8 32b0ff 6cf4ff ffffff e8eeff b9c6ff 7f92ec 4d63d6  2a3a9c 140f38 ff4f86 8a3fc0 ff7ccc ff9c96 ffd0a6 dd9468`);
/** Żywa paleta: zestaw świata albo interfejsu. */
export const PAL: string[] = [...WORLD];
/** Czy teraz rysuje się interfejs (klucz pamięci podręcznych z kolorem). */
export let uiPal = false;
export function usePal(ui: boolean): void {
  uiPal = ui;
  const src = ui ? IFACE : WORLD;
  for (let i = 0; i < src.length; i++) PAL[i] = src[i];
}

/** Nazwane indeksy kolorów — czytelniejsze niż gołe liczby w kodzie. */
export const C = {
  rust: 0, clay: 1, cream: 2, tan: 3, brown: 4, dbrown: 5, ddbrown: 6, dred: 7,
  red: 8, orange: 9, gold: 10, yellow: 11, lime: 12, green: 13, dgreen: 14, teal: 15,
  dblue: 16, blue: 17, cyan: 18, white: 19, lgray: 20, lavender: 21, dgray: 22, slate: 23,
  navy: 24, black: 25, hotpink: 26, plum: 27, pink: 28, salmon: 29, peach: 30, skin: 31,
} as const;

/** Rampy cieniowania (od cienia do światła) — podstawa światłocienia sprite'ów. */
export const RAMP = {
  skin: [C.dbrown, C.skin, C.tan, C.peach],
  green: [C.teal, C.dgreen, C.green, C.lime],
  red: [C.ddbrown, C.dred, C.red, C.salmon],
  blue: [C.navy, C.dblue, C.blue, C.cyan],
  stone: [C.slate, C.dgray, C.lavender, C.lgray],
  purple: [C.black, C.plum, C.pink, C.salmon],
  wood: [C.ddbrown, C.dbrown, C.brown, C.clay],
  gold: [C.dbrown, C.orange, C.gold, C.yellow],
  fire: [C.dred, C.rust, C.orange, C.gold],
  bone: [C.lavender, C.lgray, C.cream, C.white],
  night: [C.black, C.navy, C.slate, C.dgray],
} as const;

export type Ramp = readonly number[];
