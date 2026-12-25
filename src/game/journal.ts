import { getLang, tr } from '../core/i18n';
import type { SaveData } from '../core/save';
import { CARD_BY_ID } from '../data/cards';
import { currentMap, MAP_RARITY, NODE_INFO, type ExpeditionState, type NodeKind } from '../data/expedition';
import { HERO_BY_ID } from '../data/heroes';
import { PASSIVE_BY_ID } from '../data/passives';
import { RELIC_BY_ID } from '../data/relics';
import { WEAPON_BY_ID } from '../data/weapons';
import { fmt, fmtTime } from '../util/format';
import type { Run, RunSnapshot, SlotMode } from './run';

/**
 * Dziennik runów (0.73): ostatnie wyprawy gracza w jego zapisie, z przyczyną śmierci, przebiegiem map, obrażeniami i buildem.
 * Nic nie jest wysyłane: gracz sam kopiuje tekst (`journalText`) z ekranu Rekordy.
 */
export type RunEnd = 'won' | 'dead' | 'quit';

export interface JournalEntry {
  /** Koniec runu (ms od 1970) i wersja gry. */
  at: number;
  v: string;
  mode: SlotMode;
  hero: string;
  end: RunEnd;
  time: number;
  level: number;
  kills: number;
  easy: boolean;
  /** Endless: głębia. */
  depth: number;
  /** Ekspedycja: akt, ukończone mapy, poziom trudności i Udręka. */
  act?: number;
  cleared?: number;
  tier?: number;
  torment?: number;
  killer?: NonNullable<Run['killedBy']>;
  /** Mapy z walką po kolei: [akt, rząd, rodzaj, sekundy, najniższe HP w %]. */
  maps: MapLog[];
  /** Obrażenia zadane i otrzymane: [źródło, udział w %], od największych. */
  dealt: [string, number][];
  taken: [string, number][];
  weapons: [string, number][];
  passives: [string, number][];
  cards: [string, number][];
  relics: string[];
  /** Założone przedmioty: [nazwa, jakość]. */
  items: [string, number][];
}

export type MapLog = [act: number, row: number, kind: NodeKind, seconds: number, low: number];

export const JOURNAL_MAX = 30;
const SOURCES = 8;

/** Wpis bieżącej mapy (ukończonej albo przerwanej). */
export function mapLog(ex: ExpeditionState, time: number, hpLow: number): MapLog {
  return [ex.act, ex.path.length, currentMap(ex)?.kind ?? 'fight', Math.round(time), Math.round(Math.max(0, hpLow) * 100)];
}

function shares(list: [string, number][] = []): [string, number][] {
  const sum = list.reduce((a, [, v]) => a + v, 0) || 1;
  return [...list].sort((a, b) => b[1] - a[1]).slice(0, SOURCES).map(([k, v]) => [k, Math.round((100 * v) / sum)]);
}

/** Dopisuje zakończony run na początek dziennika (stan z zapisu, więc działa też dla runu porzuconego z menu). */
export function addJournal(save: SaveData, s: RunSnapshot, end: RunEnd, killer?: Run['killedBy']): void {
  const ex = s.expedition, maps = [...(ex?.log ?? [])];
  // Mapa, na której run się skończył. Poddanie z ekranu mapy: ostatni węzeł jest już wpisany.
  const last = maps[maps.length - 1];
  if (ex && ex.path.length && s.stage && end !== 'won' && !(last && last[0] === ex.act && last[1] === ex.path.length)) {
    maps.push(mapLog(ex, s.stage.time, end === 'dead' ? 0 : s.stage.hpLow ?? 1));
  }
  const entry: JournalEntry = {
    at: Date.now(), v: __APP_VERSION__, mode: s.mode as SlotMode, hero: s.hero, end, time: Math.round(s.totalTime), level: s.level, kills: s.kills,
    easy: save.settings.easy, depth: s.depth, act: ex?.act, cleared: ex?.cleared, tier: ex?.tier, torment: ex?.torment, killer: killer ?? undefined,
    maps, dealt: shares(s.dmgBySource), taken: shares(s.taken),
    weapons: s.weapons.map(([id, lvl]) => [id, lvl]), passives: s.passives.map(([id, lvl]) => [id, lvl]), cards: s.cards.map(([id, n]) => [id, n]),
    relics: [...(s.relics ?? [])], items: Object.values(s.equipment ?? {}).flatMap((it) => (it ? [[it.name, it.rarity] as [string, number]] : [])),
  };
  save.journal = [entry, ...(save.journal ?? [])].slice(0, JOURNAL_MAX);
}

export const END_NAME: Record<RunEnd, string> = { won: 'Expedition won', dead: 'Died', quit: 'Given up' };

/** Nazwa z danych gry; wpis usunięty w nowszej wersji zostaje jako id. */
const NAMES: Record<string, { name: string } | undefined>[] = [WEAPON_BY_ID, PASSIVE_BY_ID, CARD_BY_ID, RELIC_BY_ID];
const nameOf = (id: string): string => tr(NAMES.find((d) => d[id])?.[id]?.name ?? id);

/** Lista „nazwa N” (poziom albo liczba sztuk; jedynka przy kartach bez liczby). */
export const listNames = (l: [string, number][], one = true): string => l.map(([id, n]) => (one || n > 1 ? `${nameOf(id)} ${n}` : nameOf(id))).join(', ');
export const relicNames = (l: string[]): string => l.map(nameOf).join(', ');

/** Krótko: jak daleko doszedł run. */
export const progress = (e: JournalEntry): string => (e.mode === 'expedition' ? `${tr(`Akt ${e.act}`)}, ${tr(`maps: ${e.cleared}`)}` : `Endless ${fmtTime(e.time)}`);
export const difficulty = (e: JournalEntry): string => (e.torment ? `${tr('Torment')} ${e.torment}` : e.mode === 'expedition' ? tr(MAP_RARITY[e.tier ?? 0]?.name ?? '') : '');

/** Data i godzina po lokalnemu: 2026-12-25 04:10. */
export function dateText(at: number): string {
  const d = new Date(at), p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export const mapText = ([act, row, kind, sec, low]: MapLog): string => `${act}.${row} ${tr(NODE_INFO[kind]?.name ?? kind)} ${sec}s ${low}%`;

/** Tekst do schowka: po jednym bloku na run, w języku gry. */
export function journalText(list: JournalEntry[]): string {
  const share = (l: [string, number][]) => l.map(([k, v]) => `${tr(k)} ${v}%`).join(', ');
  const runs = list.map((e) => {
    const line = (label: string, text: string) => (text ? [`${tr(label)}: ${text}`] : []);
    const k = e.killer;
    return [
      `${dateText(e.at)}, v${e.v}, ${tr(HERO_BY_ID[e.hero]?.name ?? e.hero)}, ${tr(END_NAME[e.end])}, ${progress(e)}`,
      [difficulty(e), e.easy ? tr('Easy mode') : '', fmtTime(e.time), tr(`poziom postaci ${e.level}`), `${fmt(e.kills)} ${tr('kills')}`].filter(Boolean).join(', '),
      ...line('Killed by', k ? `${tr(k.src)} ${Math.round((100 * k.share) / Math.max(1, k.recent))}%, ${tr('last hit')} ${tr(k.last)} -${fmt(Math.ceil(k.dmg))} HP` : ''),
      ...line('Maps (time, lowest HP)', e.maps.map(mapText).join('; ')),
      ...line('Damage dealt', share(e.dealt)), ...line('Damage taken', share(e.taken)),
      ...line('Bronie', listNames(e.weapons)), ...line('Passives', listNames(e.passives)), ...line('Karty', listNames(e.cards, false)),
      ...line('Relics', relicNames(e.relics)), ...line('Ekwipunek', e.items.map(([n]) => tr(n)).join('; ')),
    ].join('\n');
  });
  return [`Pixel Survivors, ${tr('Run journal')} (${getLang()})`, ...runs].join('\n\n');
}
