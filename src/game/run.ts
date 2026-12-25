import { Pool } from '../core/pool';
import { SpatialHash } from '../core/spatial';
import { rng } from '../core/rng';
import { sfx } from '../core/audio';
import type { Input } from '../core/input';
import type { AimMode, PlayerFx } from '../core/save';
import { VIEW_W, VIEW_H } from '../core/renderer';
import { C } from '../core/palette';
import { BAL } from '../data/balance';
import { roadFlags, roadLevel } from '../data/road';
import { HERO_BY_ID, evolveAbility, heroAbilities, type HeroDef, type AbilitySlot } from '../data/heroes';
import { WEAPON_BY_ID, ROLE_BY_SRC } from '../data/weapons';
import { PASSIVE_BY_ID } from '../data/passives';
import { levelDef, BIOME_CYCLE, VOID_BIOME, type LevelDef } from '../data/levels';
import type { FeatId } from '../data/feats';
import { resetLevelFeats, featsOnBoss, featsOnKill, featsOnWin } from '../systems/feats';
import { quickRun, nodeLevel, EX_BLESSINGS, CAMP_BUFFS, type ExpeditionState } from '../data/expedition';
import { AUGMENT_BY_ID, augmentWorks } from '../data/augments';
import type { WeaponBonus } from '../data/upgrades';
import type { ShopState } from '../data/shop';
import { SRC_ELEMENT, ELEM, damageElement, type Element } from '../data/elements';
import type { MetaBonus } from '../data/meta';
import { CARD_BY_ID, type CardSource, type HookName, type CardHooks, type Tag } from '../data/cards';
import { SYNERGIES, VERSATILITY, tagPoints, tierOf, type SynergyTier } from '../data/synergies';
import { equippedSupers, equippedUniques, itemScore, SLOTS, implicitOf, forgeMul, salvageGold, salvageShards, slotKind, rollItem, rollUnique, BASE_BY_ID, RARITIES, type Item, type SlotId, type LootSource } from '../data/items';
import {
  SLOT, SLOT_COUNT, type Stats, type Player, type Enemy, type Projectile, type EnemyBullet, type Gem, type Pickup,
  type Particle, type DmgNum, type Zone, type Fx, type WeaponInst, type PassiveInst, type AbilityInst, type PickupKind,
  type Turret, type Minion, type CardInst, type ProjKind,
} from '../entities/types';
import { fmt } from '../util/format';
import { updatePlayer } from '../systems/player';
import { updateAbilities, castAbility } from '../systems/abilities';
import { updateWeapons } from '../systems/weapons';
import { updateScript, resetScript } from '../systems/scripts';
import { updateSpawner, spawnEnemy } from '../systems/spawner';
import { situationKill, type Spot } from '../systems/situations';
import { roadOnElite } from '../systems/road';
import { updateEnemies, eliteDeathBurst } from '../systems/enemies';
import { updateProjectiles, updateEnemyBullets } from '../systems/projectiles';
import { updateZones } from '../systems/zones';
import { updatePickups } from '../systems/pickups';
import { updateEffects } from '../systems/effects';
import { updateTurrets } from '../systems/turrets';
import { updateMinions, spawnMinion } from '../systems/minions';
import { updateEvents, enterDungeon, type MapObject, type Buff, type Dungeon } from '../systems/events';
import { updateResource, resourceOnHit, resourceOnHurt, resourceOnKill, resourceOnHeal, resourceDamageMul, resourceCrit, resourceTakenMul, rhythmGain } from '../systems/resource';
import { updateTasks, taskOnHurt, taskOnKill, type Task } from '../systems/tasks';
import { updatePower } from '../systems/powers';
import { updateTerrain, terrainBlast, type TerrainObj, type Arena } from '../systems/terrain';
import { BOSS_POWER_BY_ID, BIOME_MINIBOSS } from '../data/enemies';
import { PACTS, pactLevel } from '../data/pacts';
import { equippedAwakenings, forgeKillDrops, forgeBossDrops, grantMat, emptyMats, emptyScrolls } from '../systems/forge';
import type { MatId, ScrollId } from '../data/forge';
import { updateSecrets, activeSecrets } from '../systems/secrets';
import { PACIFIST_KEY } from '../data/secrets';
import { secretsOnKill } from '../systems/mapsecrets';
import { updateLevelEvents, eventFlags, comboOnKill, comboOnHurt, type LevelEventId } from '../systems/levelevents';

/** Próbka telemetrii runu (Run.telemetry): czasy (całkowity, poziomu, fal), poziom, mnożnik siły, DPS, HP i obrażenia przyjęte (ułamki maks. HP), zabójstwa od ostatniej próbki, wrogowie na mapie. */
export interface TelemetrySample {
  t: number; lt: number; wt: number; lvl: number; depth: number; pm: number; dps: number; hp: number; taken: number; kills: number; alive: number;
  /** Średni czas życia zabitych zwykłych wrogów i elit (s, -1 = brak), użycia ulta, mnożnik XP, cel poziomu. */
  life: number; eLife: number; ult: number; growth: number; goal: string;
  /** Powinowactwo mapy ('weak:fire', 'resist:ice' albo ''). */
  aff: string;
  /** Sytuacja w toku (id) albo ''. */
  sit: string;
  /** Wrogie pociski w grze (0.44: czytelność). */
  bul?: number;
}

export const DEFAULT_STATS: Stats = {
  maxHp: 100, regen: 0, armor: 0, speed: 58, speedBonus: 0, might: 1, area: 1, cdr: 0, amount: 0,
  duration: 1, projSpeed: 1, magnet: 1, crit: 0.05, critMult: 2, lifesteal: 0, luck: 0, choices: 0, growth: 1, greed: 1, atkSpeed: 0, elemPower: 0,
};

/** Numer progu synergii na banerze. */
const ROMAN_TIER = ['', 'I', 'II', 'III', 'IV'];

/**
 * Źródła zadające procent HP wroga — pomijane w pomiarze siły buildu (inaczej mocniejsi wrogowie podbijaliby DPS),
 * nie nakładają żywiołów, nie krytykują i nie wywołują hooków onHit; zabici przez nie nie wybuchają ponownie (`chainKill`).
 */
const PCT_SOURCES = new Set(['Egzekucja', 'Ognista dusza', 'Wybuchowe zgony', 'Synergia: Ogień', 'Supernowa', 'Death Mark: execute']);

export interface DamageOpts {
  /** Kierunek odrzutu (nie musi być znormalizowany) i jego siła. */
  kx?: number;
  ky?: number;
  knock?: number;
  forceCrit?: boolean;
  stun?: number;
  /** Obrażenia od stanu (podpalenie, trucizna): bez krytyka, bez nakładania żywiołu i bez hooków onHit. */
  dot?: boolean;
  /** Bez hooków onHit (płomienie z hooków trafienia, data/cards.ts PROC_FIRES) — żywioły i zasób działają. */
  noHooks?: boolean;
  /**
   * Trafienie wtórne (Krytyczna masa, Echo ciosu, Gniew burzy): bez krytyka i bez hooków onHit. Dostaje już końcowe
   * obrażenia trafienia, które je wywołało — ponowny krytyk i kolejne hooki dawały kaskadę x2-x5 na przeskok (0.60).
   */
  proc?: boolean;
}

const ELEMENT_LIST: Element[] = ['fire', 'ice', 'lightning', 'poison'];
/** Ile sekund trafień w gracza pamięta `Run.hitLog` (ochrona przed wybuchem obrażeń i podsumowanie śmierci). */
export const HIT_LOG = 3;
/** Kolory liczb obrażeń reakcji żywiołów (po nazwie źródła). */
const REACTION_COL: Record<string, number> = { 'Para': C.lgray, 'Wybuch toksyn': C.lime, 'Przeciążenie': C.orange };

export interface ProjectileSpec {
  x: number;
  y: number;
  angle: number;
  speed: number;
  damage: number;
  src: string;
  sprite?: string;
  kind?: ProjKind;
  pierce?: number;
  life?: number;
  radius?: number;
  knock?: number;
  forceCrit?: boolean;
}

/**
 * Tryb gry: Endless (jeden poziom bez końca, boss co BAL.endlessBossEvery s, każdy boss podnosi głębokość)
 * albo Ekspedycja (3 akty map z węzłami, data/expedition.ts).
 */
export type Mode = 'endless' | 'expedition';
/** Tryby z własnym slotem zapisu (core/save.ts): wyjście z gry wznawia run (wszystkie tryby). */
export type SlotMode = Mode;
/** Wynik bieżącego poziomu: 'victory' = boss pokonany, poziom ukończony. */
export type Outcome = 'none' | 'dead' | 'victory';

/** Zapis runu (slot trybu). `depth` = poziom, który gracz rozegra jako następny (albo trwający, gdy `inProgress`). */
export interface RunSnapshot {
  hero: string;
  /** R4: drugi ultimate wybrany na start. */
  altUlt?: boolean;
  mode: Mode;
  depth: number;
  inProgress: boolean;
  level: number;
  xp: number;
  gold: number;
  kills: number;
  totalTime: number;
  hp: number;
  /** Broń: id, poziom i bonusy z jakości ulepszeń (od 0.10). */
  weapons: [string, number, WeaponBonus?][];
  passives: [string, number, number?][];
  abilities: Record<AbilitySlot, number>;
  cards: [string, number][];
  rerolls: number;
  skips: number;
  banishes: number;
  cardRerolls: number;
  banished: string[];
  ultCharge: number;
  ultUses: number;
  bonus: Partial<Stats>;
  basicWeaponId: string;
  dmgBySource: [string, number][];
  /** Obrażenia otrzymane wg źródła (od 0.62). */
  taken?: [string, number][];
  cardState: Record<string, number>;
  /** Ekwipunek (od wersji 0.4; starsze zapisy go nie mają). */
  equipment?: Record<SlotId, Item | null>;
  bag?: Item[];
  /** Sklep między poziomami i liczba kupionych eliksirów (etap 4; starsze zapisy ich nie mają). */
  shop?: ShopState | null;
  elixirsBought?: number;
  /** Odłamki — waluta kowadła (z rozkładania przedmiotów). */
  shards?: number;
  /** Suma leczenia w runie. */
  healed?: number;
  shopLevel?: number;
  anvilLevel?: number;
  /** Umiejętności po ewolucji. */
  abilityEvo?: AbilitySlot[];
  /** Postęp przerwanego poziomu (zapis w trakcie): czas, zabójstwa, elity, zdarzenia, HP bossa (ułamek i maksimum bez premii `enemyHp`). */
  stage?: { time: number; hpLow?: number; kills: number; eliteT: number; nextEvent: number; bossHpFrac: number; bossMaxHp?: number; nextBossAt?: number; revivesUsed?: number;
    feat?: Run['feat']; killTimes?: number[]; bossElapsed?: number;
    timers?: Record<AbilitySlot, { cd: number; activeT: number }>; iframes?: number;
    /** Premie poziomu (błogosławieństwo, obóz, kapliczki, Moc run); `t` null = do końca poziomu (JSON nie zapisuje Infinity). */
    buffs?: { name: string; stats: Partial<Stats>; t: number | null }[];
    /** Miniboss i jednorazowe losowania poziomu: bez nich wznowienie dawałoby nagrody drugi raz. */
    mini?: { t: number; done: boolean; killed: boolean; hpFrac: number; paused: number }; eliteKills?: number; swordRolled?: boolean;
    /** Trwające wydarzenie poziomu i czas do następnego losowania. */
    event?: { id: LevelEventId; t: number } | null; eventT?: number;
  };
  /** Maks. HP w chwili zapisu: wznowienie nie leczy o premie, które gracz już miał. */
  maxHp?: number;
  /** Tarcza: przechodzi między poziomami, więc także przez zapis. */
  shield?: number;
  /** Mapa i pozycja Ekspedycji. */
  expedition?: ExpeditionState;
  /** Średni DPS (siła buildu, BAL.power) — żeby po wczytaniu wrogowie nie byli na chwilę za słabi. */
  dpsEma?: number;
  /** DPS w duże cele [obrażenia, czas]: od niego zależy HP bossa. */
  big?: [number, number];
  /** Augmenty broni. */
  augments?: string[];
  /** Zasób bohatera (od 0.13). */
  resource?: number;
  /** Moc bossa: id i poziom (od 0.13). */
  power?: [string, number];
  /** Pakty ryzyka runu i pokonani bossowie (od 0.13). */
  pacts?: Record<string, number>;
  bossKills?: number;
  /** Wyczyny: trafienia w runie, passa Nietykalnego, zdobyte wyczyny. */
  runHits?: number;
  hitlessLevels?: number;
  feats?: FeatId[];
  /** Materiały i zwoje kuźni (od 0.14). */
  mats?: Partial<Record<MatId, number>>;
  scrolls?: Partial<Record<ScrollId, number>>;
  /** Obudzone sekrety (od 0.15). */
  secrets?: string[];
  relics?: string[];
  pendingRelics?: number;
  /** DPS co 5 s (wykres na ekranie końca). */
  dpsLog?: number[];
  /** Wyróżnienia runu: najdłuższe kombo, seria zabójstw, najmocniejsze trafienie i jego źródło. */
  highlights?: [number, number, number, string];
  /** Liczniki odblokowań zawartości (data/unlocks.ts): reakcje, krytyki, szczęśliwe trafy, bronie po ewolucji. */
  unlockStats?: [number, number, number, string[]];
}

/**
 * Stan runu: postać (trwa przez kolejne poziomy) + świat bieżącego poziomu (pule encji,
 * czas, boss). Run zna kolejność systemów (update) i udostępnia im wspólne operacje:
 * obrażenia, śmierć, leczenie, dropy, efekty kart. Same systemy są w katalogu systems/.
 */
export class Run {
  readonly hero: HeroDef;
  readonly player: Player;
  stats: Stats = { ...DEFAULT_STATS };
  weapons: WeaponInst[] = [];
  passives: PassiveInst[] = [];
  abilities: Record<AbilitySlot, AbilityInst>;

  // --- karty ---
  cards: CardInst[] = [];
  /** Zsumowane flagi kart (× liczba stosów). */
  private flags: Record<string, number> = {};
  /** Hooki kart pogrupowane po zdarzeniu — dispatch bez przeszukiwania wszystkich kart. */
  private hooks: { [K in HookName]: { fn: NonNullable<CardHooks[K]>; stacks: number }[] } = {
    onHit: [], onKill: [], onAbilityCast: [], onDash: [], onDamageTaken: [], onLevelUp: [], onTick: [],
  };
  /** Liczniki stanu kart (np. "co 50 zabójstw"). */
  cardState: Record<string, number> = {};
  /** Punkty tagów buildu i osiągnięte progi synergii (data/synergies.ts). */
  tagPts = {} as Record<Tag, number>;
  synTiers: Partial<Record<Tag, number>> = {};
  private synReady = false;
  /** Wszechstronność: liczba aktywnych synergii i osiągnięty próg. */
  versCount = 0;
  versTier = 0;
  /** Wszystkie aktywne progi synergii (ze Wszechstronnością) — ich stats/mul liczy recomputeStats. */
  private synEffects: SynergyTier[] = [];
  /** Stałe przyrosty statystyk zdobyte w trakcie runu (np. +HP za zabójstwo). */
  bonus: Partial<Stats> = {};
  /** Meta-progresja (drzewko, Paragon, prestiż) — ustawiana przez ekran gry z zapisu, niezapisywana w runie. */
  private meta: MetaBonus = { stats: {}, mul: {}, flags: {}, start: {}, essenceMul: 1 };
  private statsDirty = false;
  private hookDepth = 0;
  cardRerolls: number = BAL.cardRerollsStart;
  pendingCards: CardSource[] = [];
  /** Z kolekcji (core/save.ts), ustawiane przez ekran gry: bany wykluczone z ofert i karty już odkryte. */
  cardBans = new Set<string>();
  knownCards = new Set<string>();
  /** Księga sekretów (systems/secrets.ts): obudzone w runie i odkryte od ostatniej synchronizacji z kolekcją. */
  secrets = new Set<string>();
  secretsFound = new Set<string>();
  /** Sieci Pajęczarzy (spowalniają gracza) i czy gracz w którejś stoi. */
  webs: { x: number; y: number; r: number; t: number }[] = [];
  webbed = false;
  /** Wydarzenia poziomu i kombo (systems/levelevents.ts): trwające wydarzenie, czas do losowania, pioruny burzy, kombo zabójstw. */
  levelEvent: { id: LevelEventId; t: number } | null = null;
  levelEventT: number = BAL.levelEvents.every * 0.6;
  /** Uderzenia w zaznaczone kręgi: pioruny burzy (ranią wszystkich) i deszcz żaru bossa (`foe` = obrażenia tylko dla gracza). */
  /** Zaznaczone kręgi uderzeń: piorun burzy, ogień bossa (`foe`), nasiona Cierniaka (`seed`: mniejszy, zielony wybuch); `src` = kto rzucił (ekran końca). */
  strikes: { x: number; y: number; t: number; foe?: number; seed?: boolean; r?: number; src?: string }[] = [];
  stormT = 0;
  combo = 0;
  /** Wyróżnienia runu (0.33, ekran końca): najdłuższe kombo, najlepsza seria zabójstw, najmocniejsze trafienie. */
  bestCombo = 0;
  bestStreak = 0;
  maxHit = 0;
  maxHitSrc = '';
  /** Obrażenia otrzymane wg źródła (0.62, ekran końca): wróg jak w bestiariuszu, boss po nazwie, „Kolce”, „Burza”... */
  takenBySource = new Map<string, number>();
  /** Trafienia z ostatnich HIT_LOG s (czas runu, źródło, obrażenia): ochrona przed wybuchem (BAL.burst) i podsumowanie śmierci. */
  private hitLog: { t: number; src: string; dmg: number }[] = [];
  /** Śmiertelny cios (ekran końca): źródło, jego obrażenia, liczba trafień i suma obrażeń z ostatnich HIT_LOG s. */
  killedBy: { src: string; share: number; last: string; dmg: number; hits: number; recent: number } | null = null;
  /** Seria zabójstw: liczba i czas ostatniego zabójstwa; krok ostatniego efektu krytyka (limit efektów w tłumie). */
  streakN = 0;
  streakT = -9;
  private critFxStep = -99;
  /** Sekrety map (systems/mapsecrets.ts): czas do kolejnego, odurzenie (odwrócone sterowanie, s), tytuł sekretnego bossa w HUD,
   * bossowie pokonani bez trafienia (trofea). */
  secretT: number = BAL.secretsMap.every * 0.6;
  confusedT = 0;
  bossTitle: string | null = null;
  noHitBosses = 0;
  /** Unikaty wylosowane od ostatniej synchronizacji z kolekcją. */
  uniquesFound = new Set<string>();
  /** Karty zobaczone i wybrane od ostatniej synchronizacji z kolekcją. */
  private cardLog = { seen: new Set<string>(), picked: [] as string[] };

  // --- encje w pulach (zero alokacji w trakcie gry) ---
  readonly enemies = new Pool<Enemy>(newEnemy, BAL.maxEnemies + 20);
  readonly projectiles = new Pool<Projectile>(newProjectile, BAL.projectileCap);
  readonly bullets = new Pool<EnemyBullet>(newBullet, BAL.enemyBulletCap);
  readonly gems = new Pool<Gem>(() => ({ _i: -1, x: 0, y: 0, value: 0, flying: false, v: 0 }));
  readonly pickups = new Pool<Pickup>(() => ({ _i: -1, x: 0, y: 0, kind: 'coin', value: 0, flying: false, v: 0, item: null, source: 'drop', mimic: false }), 300);
  readonly particles = new Pool<Particle>(() => ({ _i: -1, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, col: 7, size: 1 }), BAL.particleCap);
  readonly dmgNums = new Pool<DmgNum>(() => ({ _i: -1, x: 0, y: 0, life: 0, text: '', col: 7, big: false }), BAL.dmgNumberCap);
  readonly zones = new Pool<Zone>(newZone, 500);
  readonly fx = new Pool<Fx>(newFx, 400);
  readonly turrets = new Pool<Turret>(() => ({ _i: -1, x: 0, y: 0, life: 0, timer: 0 }), 24);
  readonly minions = new Pool<Minion>(() => ({ _i: -1, x: 0, y: 0, life: 0, damage: 0, hitT: 0, big: false, burst: false, holy: false, src: '', tgt: null, tgtUid: 0 }), BAL.minions.cap);
  readonly hash = new SpatialHash<Enemy>(16, 8, 2048);
  /** Wspólne bufory zapytań (żeby nie alokować tablic co klatkę). */
  readonly qa: Enemy[] = [];
  readonly qb: Enemy[] = [];
  /** Stos buforów dla enemiesInCircle — zapytania mogą się zagnieżdżać (wybuch w callbacku). */
  private qStack: Enemy[][] = [];
  /** Szanse na żywioły przy trafieniu (flagi `elemChance.*` w kolejności ELEMENT_LIST), liczone w `indexEffects`. */
  private elemChance: number[] = [];
  private qDepth = 0;
  /** Zaplanowane akcje (opóźnione efekty kart). */
  private timers: { t: number; fn: () => void }[] = [];
  private explosionsThisStep = 0;
  /** Środki wybuchów narysowanych w tym kroku (scalanie efektów bliskich wybuchów) i cząsteczki dodane w tym kroku. */
  private boomSpots: number[] = [];
  private particlesThisStep = 0;
  private sparksThisStep = 0;
  /** Ile tarczy za zabójstwa można jeszcze dodać (odnawia się z BAL.killShieldRate). */
  private killShieldBudget = 0;

  // --- postęp postaci (trwa przez poziomy) ---
  step = 0;
  kills = 0;
  totalTime = 0;
  level = 1;
  xp = 0;
  xpNext = BAL.xpToNext(1);
  gold = 0;
  ultCharge = 0;
  ultUses = 0;
  dmgBySource = new Map<string, number>();
  /** Suma zadanych obrażeń i DPS co BAL.dpsEvery s (wykres na ekranie końca); `dpsMark` = suma przy ostatnim pomiarze. */
  dmgTotal = 0;
  dpsLog: number[] = [];
  dpsMark = 0;
  /**
   * Między runami (ustawia ui/game-screen.ts): odblokowane osiągnięcia (karty z `unlock`), mnożniki obrażeń z bestiariusza per wróg,
   * zabójstwa per wróg do przeniesienia do bestiariusza.
   */
  unlocked = new Set<string>();
  /** Skórka bohatera (id odznaki Paktu, '' = zwykły wygląd) i nazwa sprite'a postaci. */
  skin = '';
  get heroSprite(): string {
    return this.skin ? `${this.hero.sprite}~${this.skin}` : this.hero.sprite;
  }
  /**
   * Wyczyny (systems/feats.ts): liczniki poziomu (trafienia, uniki, Q/E, start, Rzeź i Mistrz kombo zdobyte, elity), czasy zabójstw do Rzezi,
   * trafienia w całym runie, passa poziomów bez trafienia, wyczyny runu i nowe do przeniesienia do zapisu, wyczyny ostatniego bossa,
   * czas ostatniego trafienia (karta Spokój).
   */
  feat = { hits: 0, dashes: 0, casts: 0, start: 0, massacre: false, combo: false, elites: 0 };
  killTimes: number[] = [];
  runHits = 0;
  hitlessLevels = 0;
  featsRun: FeatId[] = [];
  featsNew: FeatId[] = [];
  featsLevel: FeatId[] = [];
  lastHurtAt = -999;
  /** Czas runu, do którego pierścień ochrony przed wybuchem obrażeń się nie powtarza (jeden na okno BAL.burst.window). */
  private burstFxAt = 0;
  lore: Record<string, number> = {};
  killsById: Record<string, number> = {};
  /** Leczenie: suma w runie, zebrane od ostatniej liczby nad postacią, poświata paska HP. */
  healed = 0;
  private healAcc = 0;
  private healT = 0;
  healGlow = 0;
  /** Czerwony błysk krawędzi ekranu po trafieniu (s). */
  hurtFx = 0;
  /** Zatrzymanie klatki (s, ekran gry wstrzymuje symulację) i chwila, od której można zatrzymać ponownie. */
  hitstop = 0;
  private hitstopAt = 0;
  /** Zasób bohatera (systems/resource.ts): wartość, czas do kolejnego przyrostu z trafień, czas od ostatniej walki (furia). */
  res = 0;
  resGap = 0;
  resIdle = 0;
  /** Szał Borguna (pełna furia): pozostały i pełny czas. */
  rageT = 0;
  rageMax = 1;
  /** Przepływ (Rytm Takezo): pozostały czas i pełny czas (flaga rhythm.flow wydłuża). */
  flowT = 0;
  flowMax = 1;
  /** R4: stan drugich ultów — Zaraza, Znak śmierci, Bastion światła, Mushin (ustawiane w systems/abilities.ts). */
  plagueDmg = 0;
  plagueSpread = 0;
  plagueLeft = 0;
  plagueSlow = false;
  markDmg = 0;
  markExec = 0;
  markSrc = '';
  bastionT = 0;
  bastionR = 0;
  bastionDmg = 0;
  bastionSrc = '';
  bastionEvo = false;
  mushinT = 0;
  mushinDmg = 0;
  mushinSrc = '';
  mushinEvo = false;
  private mushinWin = 0;
  private mushinCnt = 0;
  /** Nowy Mushin: świeże okno licznika kontr (resztka z poprzedniego nie blokuje ripost). */
  resetMushinWindow(): void { this.mushinWin = 1; this.mushinCnt = 0; }
  /** Rytm opada (0.43): po otrzymaniu obrażeń pasek spada do zera (bez przyrostu), potem buduje się od nowa. */
  rhythmDrain = false;
  /** Liczba reakcji żywiołów w runie (podpowiedź przy pierwszej; odblokowania zawartości). */
  reactions = 0;
  /** Czas (totalTime) ostatniego napisu każdej reakcji: najwyżej jeden napis danej reakcji na BAL.reactions.labelGap s. */
  private reactLabelAt = new Map<string, number>();
  /** Odblokowania zawartości (data/unlocks.ts): trafienia krytyczne, szczęśliwe trafy, bronie bazowe po ewolucji. */
  critHits = 0;
  jackpots = 0;
  evolvedBases = new Set<string>();
  /** Odblokowana zawartość (ustawia ui/game-screen.ts z `save.unlocks`; data/unlocks.ts `isOpen`). */
  content = new Set<string>();
  /** Błysk paska XP po zebraniu kryształu (s). */
  xpPulse = 0;
  rerolls: number = BAL.rerolls;
  skips: number = BAL.skips;
  banishes: number = BAL.banishes;
  banished = new Set<string>();
  pendingLevels = 0;
  /** Odstęp awansów w walce (BAL.levelGap): czas do następnego awansu (s) i czy od ostatniego odstępu był awans. */
  private levelGapT = 0;
  private levelBatch = false;
  /** Moc bossa (systems/powers.ts): posiadana, czas do wystrzału, wybory do pokazania (po każdym bossie). */
  power: { id: string; level: number } | null = null;
  powerT = 0;
  pendingPowers = 0;
  /** Pakty ryzyka na cały run (data/pacts.ts, ustawiane przy starcie z zapisu gracza) i pokonani bossowie (odznaki Paktu). */
  pacts: Record<string, number> = {};
  bossKills = 0;
  /** Skrzynie do otwarcia: przedmiot (wylosowany przy upadku) i źródło (tytuł ekranu łupu). */
  /** Łup do pokazania; `title`: własny tytuł okna (ui/items.ts LootView), inaczej wg źródła. */
  pendingLoot: { source: LootSource; item: Item; title?: string }[] = [];

  // --- ekwipunek ---
  equipment: Record<SlotId, Item | null> = { weapon: null, helmet: null, armor: null, gloves: null, boots: null, ring1: null, ring2: null, amulet: null };
  bag: Item[] = [];
  // --- sklep ---
  /** Oferta sklepu między poziomami (null w trakcie poziomu). */
  shop: ShopState | null = null;
  /** Eliksiry kupione w całym runie (podnoszą cenę kolejnych). */
  elixirsBought = 0;
  /** Poziomy rozbudowy sklepu i ulepszenia kowadła (na cały run). */
  shopLevel = 1;
  anvilLevel = 1;
  /** Odłamki z rozkładania przedmiotów — waluta kowadła. */
  shards = 0;
  /** Kuźnia runiczna (systems/forge.ts): materiały do ulepszania i zwoje. */
  mats = emptyMats();
  scrolls = emptyScrolls();
  /** Id broni podstawowej bohatera (zmienia się po ewolucji) — dla pasywki "co N-ta salwa". */
  basicWeaponId: string;

  // --- bieżący poziom ---
  depth = 1;
  levelInfo!: LevelDef;
  /** Czas od startu poziomu (napędza fale i cel "przetrwaj"). */
  time = 0;
  levelKills = 0;
  /** Wskrzeszenia zużyte na poziomie; pozostałe liczone z bieżących flag (meta, karty i przedmioty działają od razu). */
  revivesUsed = 0;
  /** Zatrzymanie gry po wskrzeszeniu (s, BAL.revive.stop); działa też przy wyłączonym zatrzymaniu klatki. */
  reviveStop = 0;
  get revivesLeft(): number { return Math.max(0, this.flag('revive') - this.revivesUsed); }
  /** Zdarzenia mapy (systems/events.ts): obiekty, błogosławieństwa, loch i liczniki. */
  mapObjects: MapObject[] = [];
  buffs: Buff[] = [];
  dungeon: Dungeon | null = null;
  /** Samouczek (game/tutorial.ts): bez zwykłych fal, wydarzeń, zadań i obiektów mapy — wrogów wystawia skrypt. */
  scripted = false;
  shrineT = 0;
  portalT = 0;
  swordRolled = false;
  /** Teren poziomu (systems/terrain.ts): obiekty, wygenerowane kawałki, ziarno, arena bossa i podłoże pod graczem. */
  terrain: TerrainObj[] = [];
  terrainChunks = new Set<string>();
  terrainSeed = 0;
  arena: Arena | null = null;
  ground: 'none' | 'swamp' | 'ice' = 'none';
  /** Zadanie poziomu (systems/tasks.ts): trwające albo czekające kamieniem, czas do następnego i licznik wykonanych w runie. */
  task: Task | null = null;
  taskT: number = BAL.tasks.first;
  tasksDone = 0;
  /** Czas do możliwego pojawienia się następnego Złotego szlamu. */
  goldSlimeT = 0;
  /** HP bossa po wznowieniu przerwanego poziomu (ułamek; 1 = pełne). */
  bossHpFrac = 1;
  /** Maks. HP bossa z zapisu, bez premii `enemyHp` (tryb łatwy można włączyć przed wznowieniem); 0 = policz od nowa. */
  bossMaxHp = 0;
  // Czas poprzednich części walki do wyczynu, bez przesuwania animacji i ataków bossa.
  bossElapsed = 0;
  /** Najniższy ułamek HP na tej mapie (dziennik runów). */
  hpLow = 1;
  /** Augmenty broni (id z data/augments.ts) i nadane przez nie żywioły (nazwa źródła → żywioł). */
  augments: string[] = [];
  augElem = new Map<string, Element>();
  /** Bonusy jakości ulepszeń broni działające przy trafieniu: szansa na krytyk i siła żywiołu (nazwa źródła → wartość). */
  srcCrit = new Map<string, number>();
  srcElem = new Map<string, number>();
  /** Ekspedycja: mapa aktu i pozycja (null w innych trybach). */
  expedition: ExpeditionState | null = null;
  /** Endless: czas poziomu, w którym pojawi się następny boss. */
  nextBossAt: number = BAL.endlessBossEvery;
  boss: Enemy | null = null;
  bossSpawned = false;
  /** Miniboss biomu: odliczanie w Endless; w Ekspedycji czy już był na tym poziomie (systems/spawner.ts updateMiniboss). */
  minibossT: number = BAL.biomeEnemies.miniFirst;
  minibossDone = false;
  /** Węzły-wydarzenia Ekspedycji: Polowanie (miniboss zabity), Zasadzka (odliczanie i numer pierścienia), Mapa elit (zabite elity). */
  huntKilled = false;
  ambushT = 0;
  ambushRing = 0;
  eliteKills = 0;
  /** Polowanie: czas spędzony w lochu (sekretne schody) nie liczy się do limitu ucieczki. */
  huntPaused = 0;
  /** Polowanie: ułamek HP minibossa, z którym wróci po lochu (0.62.1: znikał z mapą i wracał z pełnym, przeliczonym HP). */
  huntHpFrac = 1;
  /** Relikwie (data/relics.ts, R2): posiadane (kolejność zdobycia), oferty do pokazania, wzmocnienie dowódcy gracza, odnowienie Płaszcza. */
  relics: string[] = [];
  pendingRelics = 0;
  cmdBuffT = 0;
  /** Sierp krwi: pozostały budżet leczenia (HP), odnawiany co sekundę do BAL.drainPerSec × maks. HP; Kości: czas ostatniej monety. */
  drainLeft = 0;
  /** Kradzież życia: pozostały budżet (HP), odnawiany do lifesteal × BAL.lifestealRate × maks. HP na sekundę. */
  stealLeft = 0;
  /** Stałe leczenie (regeneracja, kradzież życia, Sierp krwi, Piętno): pozostały wspólny budżet (HP) z sufitu BAL.sustain. */
  sustainLeft = 0;
  diceCoinT = -99;
  cloakCd = 0;
  /** Sztandary elit (R3): wrogowie w strefie się leczą, gracz w strefie dostaje więcej obrażeń. */
  banners: { x: number; y: number; t: number }[] = [];
  inBanner = false;
  /** Baner „boss słabnie” pokazany dla bieżącego bossa. */
  bossSoftShown = false;
  /** Sytuacje (systems/situations.ts): zapowiedź, aktywna formacja, odliczanie, ostatnia (bez powtórek), dziennik wyników. */
  situation: { id: string; t: number; a: number; spots: Spot[] } | null = null;
  sitActive: { uid: number; id: string; left: number; keys: number; keysLeft: number; t0: number; taken0: number } | null = null;
  situationT: number = BAL.situations.first;
  sitSeq = 0;
  /** Scenariusz mapy (0.56): indeks następnego uderzenia, czas ostatniego, oddech (bez spawnów) i trwające uderzenie. */
  beatIdx = 0;
  lastBeatT = -99;
  breathT = 0;
  beatT = 0;
  lastSituation = '';
  readonly sitLog: { id: string; result: 'broken' | 'failed' | 'lost'; dur: number; taken: number }[] = [];
  /** Obrażenia zadane na bieżącej (ostatniej) mapie wg żywiołu źródła — udział żywiołów buildu na mapie Ekspedycji. */
  elemDmg: Partial<Record<Element | 'none', number>> = {};
  eliteT: number = BAL.eliteEvery;
  /** Średni DPS gracza (średnia krocząca) i wynikający z niego mnożnik siły wrogów (BAL.power). */
  dpsEma = 0;
  /** DPS w duże cele (elity, minibossy, boss): obrażenia i czas walki z nimi, oba wygaszane (BAL.bossTtk.decay). */
  bigDmg = 0;
  bigTime = 0;
  private bigHitAt = -99;
  powerMul = 1;
  private dmgStep = 0;
  /**
   * Telemetria (0.34.5): próbka co `BAL.telemetryEvery` s czasu runu — do strojenia trudności na pomiarach (bot, DEV
   * `window.__telemetry`). Obrażenia przyjęte to całe trafienia przed tarczą, od ostatniej próbki.
   */
  readonly telemetry: TelemetrySample[] = [];
  private takenMark = 0;
  private takenTotal = 0;
  /** Telemetria 0.47: trafienia (bez stanów) i ile z nich z bonusem bliskiego dystansu. */
  hitsN = 0;
  closeHits = 0;
  /** Czas ostatniego trafienia z bliska (pierścień przy bohaterze). */
  closeAt = -1;
  private killsMark = 0;
  private ultMark = 0;
  /** Czas życia zabitych wrogów od ostatniej próbki (suma, liczba): zwykli i elity (TTK w telemetrii). */
  private lifeSum = 0;
  private lifeN = 0;
  private eliteLifeSum = 0;
  private eliteLifeN = 0;
  /** Źródło ostatniego trafienia (np. Żniwo: czy wroga zabiła dusza). */
  private lastHitSrc = '';
  nextEvent = 0;
  spawnAcc = 0;
  private uid = 1;
  private gemMerge = 0;
  outcome: Outcome = 'none';
  outcomeT = 0;

  // --- kamera, celowanie, efekty ekranu ---
  camX = 0;
  camY = 0;
  aimX = 0;
  aimY = 0;
  shake = 0;
  banner = '';
  bannerT = 0;
  /** Ustawiane co klatkę z ustawień gracza: wstrząsy, tryb celowania, liczby obrażeń. */
  shakeEnabled = true;
  aimMode: AimMode = 'mixed';
  damageNumbers = true;
  healNumbers = true;
  /** Oszczędne efekty (ustawienie): mniej cząsteczek i iskier; render pomija cienie, poświaty i winietę. */
  lowFx = false;
  /** Czas runu (totalTime) ostatniego użycia ultimate — tylko do efektu na ekranie (game/render.ts). */
  ultAt = -9;
  /** Dostępność (Ustawienia): kształty żywiołów i tryb łatwy (słabsi wrogowie, flagi w indexEffects). */
  elemShapes = false;
  easy = false;
  /** Widoczność (Ustawienia → Obraz i widoczność): przyciemnienie tła, obwódki pocisków wrogów, znacznik gracza. */
  bgDim = 0;
  bulletOutline = false;
  playerMarker = false;
  /** Ograniczenie błysków (Ustawienia, dostępność): miganie zastępuje stały kolor, bez białych błysków trafień. */
  reduceFlash = false;
  /** Ukryte pociski gracza (ustawienie): nadal działają, tylko nie są rysowane. */
  playerFx: PlayerFx = 'auto';
  /** Tryby 'auto' i 'dim' ataków gracza: przygaszenie 0..1 (wygładzone) i stan z histerezą (BAL.readability). */
  fxDim = 0;
  private fxDimOn = false;
  /** Czas (totalTime) ostatniego błysku trafienia bossa / elity (BAL.readability.bigFlashGap). */
  private bigFlashAt = new WeakMap<Enemy, number>();
  /** Czas ostatniego wybuchu z zabójstwa, który trafił wroga (`queueExplosion`). */
  private procHitAt = new WeakMap<Enemy, number>();
  /** Czas ostatniego trafienia wroga cudzym wybuchem reakcji (Wybuch toksyn, Przeciążenie). */
  private splashAt = new WeakMap<Enemy, number>();

  constructor(heroId: string, readonly mode: Mode, depth = 1, fresh = true, readonly altUlt = false) {
    this.hero = HERO_BY_ID[heroId];
    this.player = { x: 0, y: 0, r: 4, hp: 1, shield: 0, hurtCd: 0, iframes: 0, fx: 1, fy: 0, dashT: 0, dvx: 0, dvy: 0, vx: 0, vy: 0, moving: false, flash: 0 };
    const kit = heroAbilities(this.hero, altUlt);
    const ab = (slot: AbilitySlot): AbilityInst => ({ def: kit.find((a) => a.slot === slot)!, level: 1, cd: 0, activeT: 0 });
    this.abilities = { q: ab('q'), e: ab('e'), dash: ab('dash'), ult: ab('ult') };
    this.basicWeaponId = this.hero.weapon;
    if (fresh) {
      this.recomputeStats();
      this.player.hp = this.stats.maxHp;
      this.addWeapon(this.hero.weapon);
      this.indexEffects();
      this.startLevel(depth);
    }
  }

  // ================= poziomy =================

  /** Czyści świat i zaczyna poziom `depth`. Postać, karty i postęp zostają. */
  startLevel(depth: number): void {
    this.depth = depth;
    this.levelInfo = this.levelFor(depth);
    this.shop = null;
    this.time = 0;
    this.hpLow = 1;
    this.levelKills = 0;
    this.boss = null;
    this.bossSpawned = false;
    this.minibossDone = false;
    this.huntKilled = false;
    this.ambushT = BAL.expedition.ambushEvery * 0.4;
    this.ambushRing = 0;
    this.eliteKills = 0;
    this.huntPaused = 0;
    this.huntHpFrac = 1;
    this.elemDmg = {};
    this.banners = [];
    this.situation = null;
    this.sitActive = null;
    this.situationT = BAL.situations.first + rng.range(0, 15);
    this.eliteT = BAL.eliteEvery * this.levelInfo.eliteMul * BAL.eliteGap(this.levelInfo.waveOffset);
    this.nextEvent = 0;
    this.spawnAcc = 0;
    this.outcome = 'none';
    this.outcomeT = 0;
    this.mapObjects = [];
    this.buffs = [];
    this.dungeon = null;
    // HP bossa z zapisu dotyczy tylko bieżącego poziomu (fromSnapshot ustawia je po startLevel).
    this.bossHpFrac = 1;
    this.bossMaxHp = 0;
    this.bossElapsed = 0;
    this.resetMushinWindow();
    // Droga Spokoju: kapliczka obok gracza zaraz po starcie mapy (wznowiony poziom już jej nie dostaje, niżej w fromSnapshot).
    this.shrineT = roadLevel(this.expedition, 'peace') ? BAL.road.peace.first : BAL.events.shrineEvery * 0.5;
    this.portalT = BAL.events.portalEvery;
    this.swordRolled = false;
    this.task = null;
    this.taskT = BAL.tasks.first;
    this.secretT = BAL.secretsMap.every * 0.6;
    this.confusedT = 0;
    this.webs = [];
    this.levelEvent = null;
    this.levelEventT = BAL.levelEvents.every * 0.6;
    // Łagodny start wyprawy: jedna rzecz naraz — przez pierwsze `quiet` s bez sytuacji, zadań i wydarzeń, elita później.
    if (this.levelInfo.gentle) {
      const G = BAL.expedition.gentle;
      // Po ciszy po kolei, nie naraz (playtest 2: w 91 s sytuacja, zadanie i wydarzenie jednocześnie).
      this.situationT = Math.max(this.situationT, G.quiet);
      this.taskT = Math.max(this.taskT, G.quiet + G.stagger);
      this.levelEventT = Math.max(this.levelEventT, G.quiet + 2 * G.stagger);
      this.eliteT = Math.max(this.eliteT, G.elite);
    }
    this.strikes = [];
    this.bossTitle = null;
    resetLevelFeats(this);
    resetScript(this);
    this.featsLevel = [];
    delete this.cardState.halo;
    this.terrain = [];
    this.terrainChunks.clear();
    this.terrainSeed = rng.int(1, 1e9);
    this.arena = null;
    this.goldSlimeT = BAL.events.goldSlimeGap * 0.5;
    delete this.cardState['aug.orbit'];
    for (const p of [this.enemies, this.projectiles, this.bullets, this.gems, this.pickups, this.particles, this.dmgNums, this.zones, this.fx, this.turrets, this.minions] as Pool<{ _i: number }>[]) p.clear();
    this.timers = [];
    const p = this.player;
    p.x = 0; p.y = 0; p.vx = 0; p.vy = 0; p.dashT = 0; p.iframes = 1; p.hurtCd = 0;
    for (const a of Object.values(this.abilities)) { a.cd = 0; a.activeT = 0; }
    // Dusze zostają między poziomami, pozostałe zasoby budują się od nowa.
    if (this.hero.resource.kind !== 'souls') this.res = 0;
    this.rageT = 0;
    this.flowT = 0;
    this.rhythmDrain = false;
    this.bastionT = 0; this.mushinT = 0; this.markDmg = 0; this.plagueLeft = 0;
    delete this.cardState['sec.berserk'];
    // Błogosławieństwo kapliczki Ekspedycji na kolejne mapy (trwa cały poziom).
    const bless = this.expedition?.blessing ? EX_BLESSINGS.find((b) => b.id === this.expedition!.blessing!.id) : null;
    if (bless) this.buffs.push({ name: bless.name, stats: bless.stats, t: Infinity });
    // Bonus z obozu: tylko ta jedna mapa (zdejmowany w GameScreen.onLevelCleared); loch go nie używa ani nie zużywa.
    const camp = this.expedition?.camp && !this.levelInfo.dungeon ? CAMP_BUFFS.find((b) => b.id === this.expedition!.camp) : null;
    if (camp) this.buffs.push({ name: camp.name, stats: camp.stats, t: Infinity });
    this.indexEffects();
    this.recomputeStats();
    this.revivesUsed = 0;
    this.showBanner(this.expedition ? this.levelInfo.name : `Poziom ${depth}: ${this.levelInfo.name}`);
    if (this.levelInfo.biome === VOID_BIOME && !this.expedition) this.showBanner('Sekretny biom: Pustka! Bez leczenia, podwójny łup');
    if (this.levelInfo.dungeon) enterDungeon(this, this.levelInfo.dungeonKind ?? 'portal');
    // Kamera od razu na graczu: bez tego pierwsza klatka mapy rysowała się tam, gdzie skończyła się poprzednia.
    this.camX = this.player.x - VIEW_W / 2;
    this.camY = this.player.y - VIEW_H / 2;
  }

  /**
   * Definicja poziomu: węzeł Ekspedycji albo głębia Endless. W Endless po pełnym cyklu biomów pierwsza głębia nowego cyklu
   * zamienia się w sekretny biom Pustka, gdy Pakt ma BAL.voidPact+ albo run trwa co najmniej BAL.voidEndlessTime.
   */
  levelFor(depth: number): LevelDef {
    if (this.expedition) return nodeLevel(this.expedition);
    const open = this.pactLevel >= BAL.voidPact || this.totalTime >= BAL.voidEndlessTime;
    return levelDef(depth, open && depth > BIOME_CYCLE && (depth - 1) % BIOME_CYCLE === 0);
  }

  /** Postęp celu poziomu 0..1. Po jego osiągnięciu pojawia się boss. */
  objectiveProgress(): number {
    if (this.mode === 'endless') return Math.min(1, this.depthTime() / BAL.endlessBossEvery); // od ostatniego bossa
    const o = this.levelInfo.objective;
    // Polowanie: cel wykonany po zabiciu minibossa albo gdy uciekł (limit czasu).
    if (o.kind === 'hunt') { const t = this.time - this.huntPaused; return this.huntKilled || t >= o.time ? 1 : Math.min(0.99, t / o.time); }
    return Math.min(1, o.kind === 'survive' ? Math.max(this.time / o.time, o.kills ? this.levelKills / o.kills : 0) : this.levelKills / o.count);
  }

  /** Czas fal: czas poziomu + przesunięcie głębokości (skład fal, elity, gęstość salw, siła buildu). */
  waveTime(): number {
    return this.time + this.levelInfo.waveOffset;
  }

  /** Średnia krocząca DPS (z obrażeń zadanych w poprzednim kroku) i mnożnik siły wrogów (BAL.power). */
  private updatePower(dt: number): void {
    const P = BAL.power;
    this.dpsEma += (this.dmgStep / dt - this.dpsEma) * Math.min(1, dt / P.emaSec);
    this.dmgStep = 0;
    // Czas walki z dużym celem: kroki, w których padło trafienie elity / bossa w ostatnich BAL.bossTtk.engage s.
    const K = BAL.bossTtk, fade = Math.exp(-dt / K.decay);
    this.bigDmg *= fade; this.bigTime *= fade;
    if (this.totalTime - this.bigHitAt < K.engage) this.bigTime += dt;
    const t = this.waveTime();
    const base = P.baseHp * BAL.enemyHpMul(this.time) * BAL.depthHpMul(this.depth);
    // Ekspedycja na wysokim poziomie map / Udręce: powyżej kolana (`P.tier.knee` × podłoga) pogoń stromsza (BAL.power.tier).
    const ex = this.expedition, tier = ex?.tier ?? 0, tor = ex?.torment ?? 0, T = P.tier;
    const extra = ex ? T.exp[tier] + T.expPerTorment * tor : 0, cap = P.chaseMax * (ex ? T.max[tier] + T.maxPerTorment * tor : 1);
    const top = P.max * (ex ? T.top[tier] + T.topPerTorment * tor : 1);
    const floor = P.floor(this.level), r = (this.dpsEma * P.ttk(t)) / (base * floor);
    let chase = r > T.knee && extra > 0 ? Math.pow(T.knee, P.chaseExp) * Math.pow(r / T.knee, P.chaseExp + extra) : Math.pow(r, P.chaseExp);
    // Pełnia mocy: w szybkim akcie 1 wrogowie nie gonią siły zestawu, więc przewaga jest odczuwalna.
    if (ex && quickRun(ex)) chase = Math.min(chase, 1);
    this.powerMul = Math.min(top, Math.max(1, floor * Math.min(cap, Math.max(P.chaseMin, chase))));
  }

  private sample(): void {
    const st = this.stats;
    this.telemetry.push({
      t: Math.round(this.totalTime), lt: Math.round(this.time), wt: Math.round(this.waveTime()), lvl: this.level, depth: this.depth,
      pm: Math.round(this.powerMul * 10) / 10, dps: Math.round(this.dpsEma), hp: Math.round((this.player.hp / st.maxHp) * 100) / 100,
      taken: Math.round(((this.takenTotal - this.takenMark) / st.maxHp) * 100) / 100, kills: this.kills - this.killsMark, alive: this.enemies.count,
      life: this.lifeN ? Math.round((this.lifeSum / this.lifeN) * 100) / 100 : -1, eLife: this.eliteLifeN ? Math.round(this.eliteLifeSum / this.eliteLifeN) : -1,
      ult: this.ultUses - this.ultMark, growth: Math.round(st.growth * 100) / 100,
      goal: this.levelInfo.dungeon ? 'dungeon' : this.levelInfo.objective.kind,
      sit: this.sitActive?.id ?? this.situation?.id ?? '',
      bul: this.bullets.count,
      aff: this.levelInfo.weak ? `weak:${this.levelInfo.weak}` : this.levelInfo.resist ? `resist:${this.levelInfo.resist}` : '',
    });
    this.takenMark = this.takenTotal;
    this.killsMark = this.kills;
    this.ultMark = this.ultUses;
    this.lifeSum = this.lifeN = this.eliteLifeSum = this.eliteLifeN = 0;
  }

  /** Czas na bieżącej głębokości (s): od startu poziomu, w Endless od pokonania ostatniego bossa (krzywa obrażeń wrogów). */
  depthTime(): number {
    return this.mode === 'endless' ? Math.max(0, this.time - (this.nextBossAt - BAL.endlessBossEvery)) : this.time;
  }

  /** Sztandary elit: odliczanie, leczenie wrogów w strefie (co krok, ułamek maks. HP), gracz w strefie. */
  private updateBanners(dt: number): void {
    this.inBanner = false;
    if (this.cmdBuffT > 0) this.cmdBuffT -= dt;
    if (this.cloakCd > 0) this.cloakCd -= dt;
    this.drainLeft = Math.min(this.stats.maxHp * BAL.drainPerSec, this.drainLeft + this.stats.maxHp * BAL.drainPerSec * dt);
    // Budżet kradzieży życia rośnie ze statystyką (0.63.2, gracz: „mamy 5%, a nie leczymy się prawie wcale”): lifesteal × lifestealRate maks. HP/s.
    const steal = this.stats.maxHp * this.stats.lifesteal * BAL.lifestealRate;
    this.stealLeft = Math.min(steal, this.stealLeft + steal * dt);
    const sus = this.stats.maxHp * this.sustainRate();
    this.sustainLeft = Math.min(sus, this.sustainLeft + sus * dt);
    if (!this.banners.length) return;
    const T = BAL.eliteTraits, p = this.player;
    for (const b of this.banners) {
      b.t -= dt;
      if ((p.x - b.x) ** 2 + (p.y - b.y) ** 2 < T.bannerR * T.bannerR) this.inBanner = true;
      // Przeniewierca (relikwia): sztandar wzmacnia gracza, wrogowie się nie leczą.
      if (this.relic('turncoat')) continue;
      this.enemiesInCircle(b.x, b.y, T.bannerR, (e) => { if (!e.boss) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * T.bannerRegen * dt); });
    }
    if (this.banners.some((b) => b.t <= 0)) this.banners = this.banners.filter((b) => b.t > 0);
    if (this.inBanner && this.relic('turncoat')) this.cmdBuffT = Math.max(this.cmdBuffT, BAL.eliteTraits.buffT);
  }

  /** Czytelność w tłumie: dużo pocisków wrogów blisko bohatera albo walka z bossem przygasza jego ataki (tryby 'auto' i 'dim'). */
  private updateFxDim(dt: number): void {
    if (this.playerFx !== 'auto' && this.playerFx !== 'dim') { this.fxDim = 0; return; }
    const R = BAL.readability, p = this.player, r2 = R.radius * R.radius;
    let n = 0;
    for (const b of this.bullets.items) if ((b.x - p.x) ** 2 + (b.y - p.y) ** 2 < r2 && ++n >= R.on) break;
    this.fxDimOn = (this.boss !== null && !this.boss.dead) || (this.fxDimOn ? n > R.off : n >= R.on);
    this.fxDim += ((this.fxDimOn ? 1 : 0) - this.fxDim) * Math.min(1, dt / R.ema);
  }

  /** Czy gracz ma relikwię. */
  relic(id: string): boolean {
    return this.relics.includes(id);
  }

  /** Czas walki z bossem razem z częścią sprzed wznowienia zapisu. */
  private bossFightT(b: Enemy): number {
    return b.age + this.bossElapsed;
  }

  /** Mnożnik obrażeń słabnącego bossa (po BAL.bossSoften.after s walki rośnie do 1 + max). */
  bossSoftMul(e: Enemy): number {
    const S = BAL.bossSoften, h = this.relic('hourglass'), a = this.bossFightT(e) - (h ? S.after / 2 : S.after);
    return a > 0 ? 1 + (h ? S.max * 2 : S.max) * Math.min(1, a / S.ramp) : 1;
  }

  /** Mnożnik obrażeń gracza od wściekłego bossa Ekspedycji (rośnie razem ze słabnięciem do 1 + BAL.bossSoften.rage). */
  private bossRageMul(): number {
    const S = BAL.bossSoften, b = this.boss;
    return this.expedition && !this.dungeon && b && !b.dead ? 1 + S.rage * Math.min(1, Math.max(0, this.bossFightT(b) - S.after) / S.ramp) : 1;
  }

  /** Suma obrażeń przyjętych w runie (całe trafienia przed tarczą) — telemetria sytuacji. */
  takenSoFar(): number {
    return this.takenTotal;
  }

  /** Debug (F4): przyspiesza cel poziomu i czas fal. */
  debugAdvance(): void {
    this.time += 30;
    if (this.levelInfo.objective.kind === 'kills') this.levelKills += 60;
  }

  // ================= główna aktualizacja =================

  update(dt: number, input: Input): void {
    if (this.outcome !== 'none') {
      this.outcomeT -= dt;
      // Trzęsienie wygasa też po zwycięstwie i śmierci (inaczej shake = 10 z zebrania łupu trzęsie światem do końca nagród).
      this.shake = Math.max(0, this.shake - dt * 20);
      updateEffects(this, dt);
      return;
    }
    this.time += dt;
    this.totalTime += dt;
    this.step++;
    // Odstęp awansów (BAL.levelGap): po zamknięciu serii okien awansu chwila nietykalności, a następny awans czeka (XP rośnie dalej).
    if (this.levelBatch && this.pendingLevels === 0) {
      this.levelBatch = false;
      this.levelGapT = this.scripted ? 0 : BAL.levelGap.gap;
      this.player.iframes = Math.max(this.player.iframes, BAL.levelGap.grace);
    }
    if (this.levelGapT > 0 && (this.levelGapT -= dt) <= 0) this.addXp(0);
    if (this.step % Math.round(BAL.dpsEvery * 60) === 0) { this.dpsLog.push((this.dmgTotal - this.dpsMark) / BAL.dpsEvery); this.dpsMark = this.dmgTotal; }
    this.xpPulse = Math.max(0, this.xpPulse - dt);
    this.confusedT = Math.max(0, this.confusedT - dt);
    this.updatePower(dt);
    this.updateFxDim(dt);
    this.updateBanners(dt);
    if (this.step % Math.round(BAL.telemetryEvery * 60) === 0) this.sample();
    this.explosionsThisStep = 0;
    this.boomSpots.length = 0;
    this.particlesThisStep = 0;
    this.sparksThisStep = 0;
    if (this.flag('aegis') > 0) this.cardState.aegis = (this.cardState.aegis ?? 0) + dt;
    const shieldRate = this.stats.maxHp * BAL.killShieldRate;
    this.killShieldBudget = Math.min(shieldRate, this.killShieldBudget + shieldRate * dt);
    this.runTimers(dt);
    this.rebuildHash();
    updateSpawner(this, dt);
    updateScript(this, dt);
    updateEnemies(this, dt);
    this.rebuildHash();
    updatePlayer(this, input, dt);
    updateTerrain(this, dt);
    if (!this.scripted) { updateEvents(this, dt); updateTasks(this, dt); }
    updateSecrets(this);
    if (!this.scripted) updateLevelEvents(this, dt);
    updateAbilities(this, input, dt);
    updateResource(this, dt);
    this.updateAltUlts(dt);
    updateWeapons(this, dt);
    updateTurrets(this, dt);
    updateMinions(this, dt);
    updatePower(this, dt);
    this.emit('onTick', dt);
    updateProjectiles(this, dt);
    updateEnemyBullets(this, dt);
    updateZones(this, dt);
    updatePickups(this, dt);
    updateEffects(this, dt);
    if (this.statsDirty) this.recomputeStats();
    if (this.bannerT > 0) this.bannerT -= dt;
    this.healGlow = Math.max(0, this.healGlow - dt);
    this.hurtFx = Math.max(0, this.hurtFx - dt);
    this.healT -= dt;
    if (this.healT <= 0) {
      this.healT = 0.5;
      if (this.healNumbers && this.healAcc >= 1) this.popText(this.player.x, this.player.y - 14, `+${fmt(this.healAcc)}`, C.lime);
      this.healAcc = 0;
    }
    this.shake = Math.max(0, this.shake - dt * 20);
    this.camX = this.player.x - VIEW_W / 2;
    this.camY = this.player.y - VIEW_H / 2;
  }

  /** Miganie co `period` kroków (włączone przez pierwsze `on`); przy ograniczeniu błysków zawsze włączone (stały stan). */
  blink(period: number, on: number): boolean {
    return this.reduceFlash || this.step % period < on;
  }

  private rebuildHash(): void {
    this.hash.clear();
    for (const e of this.enemies.items) if (!e.dead && !e.hidden) this.hash.insert(e);
  }

  private runTimers(dt: number): void {
    if (this.timers.length === 0) return;
    const due: (() => void)[] = [];
    this.timers = this.timers.filter((t) => {
      t.t -= dt;
      if (t.t > 0) return true;
      due.push(t.fn);
      return false;
    });
    for (const fn of due) fn();
  }

  /** Planuje akcję za `delay` sekund (w czasie gry — pauza ją wstrzymuje). */
  schedule(delay: number, fn: () => void): void {
    this.timers.push({ t: delay, fn });
  }

  // ================= karty =================

  flag(name: string): number {
    return this.flags[name] ?? 0;
  }

  addCard(id: string): void {
    const inst = this.cards.find((c) => c.id === id);
    if (inst) inst.stacks++;
    else this.cards.push({ id, stacks: 1 });
    this.cardLog.picked.push(id);
    this.onBuildChanged();
  }

  /** Karty pokazane w ofercie (do kolekcji). */
  noteCardsSeen(ids: string[]): void {
    for (const id of ids) this.cardLog.seen.add(id);
  }

  /** Oddaje i czyści dziennik kart (ekran gry przenosi go do kolekcji w zapisie). */
  drainCardLog(): { seen: string[]; picked: string[] } {
    const out = { seen: [...this.cardLog.seen], picked: this.cardLog.picked };
    this.cardLog = { seen: new Set(), picked: [] };
    return out;
  }

  /**
   * Przelicza flagi i listy hooków po zmianie kart albo ekwipunku.
   * Hooki dostają jako ostatni argument liczbę stosów karty albo wartość super-bonusu przedmiotu.
   */
  private indexEffects(): void {
    this.flags = { ...this.meta.flags };
    for (const [k, v] of Object.entries(this.levelInfo?.flags ?? {})) this.flags[k] = (this.flags[k] ?? 0) + v;
    for (const [k, v] of Object.entries(eventFlags(this))) this.flags[k] = (this.flags[k] ?? 0) + v;
    for (const [k, v] of Object.entries(roadFlags(this.expedition))) this.flags[k] = (this.flags[k] ?? 0) + v;
    for (const p of PACTS) {
      const lvl = Math.min(p.max, this.pacts[p.id] ?? 0);
      for (const [k, v] of Object.entries(p.flags)) if (lvl) this.flags[k] = (this.flags[k] ?? 0) + v * lvl;
    }
    for (const k of Object.keys(this.hooks) as HookName[]) this.hooks[k] = [];
    const addHooks = (hooks: CardHooks | undefined, n: number) => {
      for (const [k, fn] of Object.entries(hooks ?? {})) (this.hooks[k as HookName] as { fn: unknown; stacks: number }[]).push({ fn, stacks: n });
    };
    for (const c of this.cards) {
      const def = CARD_BY_ID[c.id];
      for (const [k, v] of Object.entries(def.flags ?? {})) this.flags[k] = (this.flags[k] ?? 0) + v * c.stacks;
      addHooks(def.hooks, c.stacks);
    }
    for (const { def, value } of equippedSupers(this)) {
      for (const k of def.flags ?? []) {
        // Tarcza bogów: liczy się najkrótszy odstęp; pozostałe flagi się sumują.
        this.flags[k] = k === 'aegis' && this.flags[k] ? Math.min(this.flags[k], value) : (this.flags[k] ?? 0) + value;
      }
      addHooks(def.hooks, value);
    }
    for (const u of equippedUniques(this)) {
      for (const [k, v] of Object.entries(u.flags ?? {})) this.flags[k] = (this.flags[k] ?? 0) + v;
      addHooks(u.hooks, 1);
    }
    for (const s of activeSecrets(this)) {
      for (const [k, v] of Object.entries(s.flags ?? {})) this.flags[k] = (this.flags[k] ?? 0) + v;
      addHooks(s.hooks, 1);
    }
    // Przebudzenia z kuźni (+9): Czujność bierze najkrótszy odstęp, jak Tarcza bogów.
    for (const { def, v } of equippedAwakenings(this)) {
      for (const [k, val] of Object.entries(def.flags?.(v) ?? {})) this.flags[k] = k === 'aegis' && this.flags[k] ? Math.min(this.flags[k], val) : (this.flags[k] ?? 0) + val;
      addHooks(def.hooks, v);
    }
    // Synergie: punkty tagów całego buildu → progi (kumulowane), efekty jak u kart.
    this.tagPts = tagPoints(this);
    const newTiers: string[] = [];
    this.synEffects = [];
    for (const def of SYNERGIES) {
      const tier = tierOf(def, this.tagPts[def.tag]);
      if (tier > (this.synTiers[def.tag] ?? 0)) newTiers.push(`${def.tag} ${ROMAN_TIER[tier]}`);
      this.synTiers[def.tag] = tier;
      this.synEffects.push(...def.tiers.slice(0, tier));
    }
    this.versCount = SYNERGIES.filter((d) => (this.synTiers[d.tag] ?? 0) > 0).length;
    const vt = VERSATILITY.thresholds.filter((t) => this.versCount >= t).length;
    if (vt > this.versTier) newTiers.push(`${VERSATILITY.name} ${ROMAN_TIER[vt]}`);
    this.versTier = vt;
    this.synEffects.push(...VERSATILITY.tiers.slice(0, vt));
    for (const t of this.synEffects) {
      for (const [k, v] of Object.entries(t.flags ?? {})) this.flags[k] = (this.flags[k] ?? 0) + v;
      addHooks(t.hooks, 1);
    }
    // Tryb łatwy (Ustawienia): ułamek całości, na końcu. Odejmowany od sumy premii znikał w akcie 3 (-25% obrażeń zamiast -40%).
    if (this.easy) for (const [k, cut] of [['enemyDmg', BAL.easy.dmg], ['enemyHp', BAL.easy.hp], ['bossFoeDmg', BAL.easy.boss]] as const) this.flags[k] = (1 + (this.flags[k] ?? 0)) * (1 - cut) - 1;
    this.elemChance = ELEMENT_LIST.map((k) => this.flag(`elemChance.${k}`));
    // Pierwsze przeliczenie (start / wczytanie zapisu) nie ogłasza progów.
    if (newTiers.length && this.synReady) { this.showBanner(`Synergia: ${newTiers.join(', ')}!`); sfx.play('levelup'); }
    this.synReady = true;
  }

  /**
   * Bonusy meta-progresji. `fresh` = nowy run: dochodzą też zasoby startowe (złoto, odłamki, losowania...)
   * i pełne HP. Przy wznowieniu z zapisu tylko statystyki i flagi.
   */
  applyMeta(b: MetaBonus, fresh: boolean): void {
    this.meta = b;
    if (fresh) {
      const s = b.start;
      this.gold += s.gold ?? 0;
      this.shards += s.shards ?? 0;
      this.rerolls += s.rerolls ?? 0;
      this.skips += s.skips ?? 0;
      this.banishes += s.banishes ?? 0;
      this.cardRerolls += s.cardRerolls ?? 0;
    }
    this.onBuildChanged();
    if (fresh) this.player.hp = this.stats.maxHp;
  }

  /** Mnożnik esencji za run (drzewko, prestiż i poziom Paktu). */
  get essenceMul(): number {
    return this.meta.essenceMul * (1 + BAL.pacts.essencePer * this.pactLevel);
  }

  /** Poziom Paktu runu (suma poziomów paktów). */
  get pactLevel(): number {
    return pactLevel(this.pacts);
  }

  /** Czy run ma augment broni o danym id. */
  aug(id: string): boolean {
    return this.augments.includes(id);
  }

  /** Czy augment o danym id działa na tej broni (także po ewolucji i w hybrydzie z fuzji). */
  augOn(w: WeaponInst, id: string): boolean {
    return this.augments.includes(id) && augmentWorks(AUGMENT_BY_ID[id], w.def);
  }

  /** Żywioły z augmentów dla nazw posiadanych broni (także po ewolucji). */
  private indexAugments(): void {
    this.augElem.clear();
    this.srcCrit.clear();
    this.srcElem.clear();
    for (const w of this.weapons) {
      if (w.bonus.crit) this.srcCrit.set(w.def.name, w.bonus.crit);
      if (w.bonus.elem) this.srcElem.set(w.def.name, w.bonus.elem);
      for (const id of this.augments) {
        const a = AUGMENT_BY_ID[id];
        if (a?.elem && augmentWorks(a, w.def)) this.augElem.set(w.def.name, a.elem);
      }
    }
  }

  /** Po każdej zmianie buildu (broń, pasywka, karta, przedmiot): augmenty, flagi, hooki, synergie i statystyki. */
  onBuildChanged(): void {
    this.indexAugments();
    this.indexEffects();
    this.recomputeStats();
  }

  // ================= ekwipunek =================

  /** Slot, w którym przedmiot zostałby założony (pierścień: pierwszy wolny, inaczej pierwszy). */
  slotFor(it: Item): SlotId {
    const kind = BASE_BY_ID[it.base].kind;
    if (kind !== 'ring') return kind;
    return !this.equipment.ring1 ? 'ring1' : !this.equipment.ring2 ? 'ring2' : 'ring1';
  }

  /**
   * Zakłada przedmiot (z plecaka albo nowy łup). Zdjęty przedmiot trafia do plecaka,
   * a gdy ten jest pełny — jest rozkładany. Zwraca złoto z takiego rozłożenia.
   */
  equip(it: Item, slot: SlotId = this.slotFor(it)): number {
    const old = this.equipment[slot];
    this.bag = this.bag.filter((b) => b !== it);
    this.equipment[slot] = it;
    // Zdjęty ręcznie: automat po łupie już go nie założy (decyzja gracza).
    if (old) old.noAuto = true;
    let gold = 0;
    if (old && this.bag.length < BAL.bagSize) this.bag.push(old);
    else if (old) { gold = salvageGold(old, this.stats.greed); this.gold += gold; this.shards += salvageShards(old); }
    this.onBuildChanged();
    return gold;
  }

  /**
   * Najlepszy ekwipunek (0.53): w każdym slocie przedmiot z najwyższą oceną (`itemScore` na wspólnym ilvl) spośród założonych
   * i kandydatów; pierścienie: dwa najlepsze. Zdjęte trafiają do plecaka (zamiana 1:1). Tryb automatyczny (po łupie, `fresh`):
   * kandydaci tylko spośród nowego łupu, bez przedmiotów zdjętych ręcznie (`noAuto`) i bez unikatów (mają koszt), zamiana
   * dopiero przy przewadze `BAL.autoEquip.margin` (+ zapas za ulepszenia w kuźni). Zwraca opisy zamian.
   */
  autoEquip(fresh?: Item[]): { item: Item; old: Item | null }[] {
    const out: { item: Item; old: Item | null }[] = [];
    const auto = !!fresh, A = BAL.autoEquip;
    const kindOf = (it: Item) => BASE_BY_ID[it.base].kind;
    // Wagi zależne od buildu: przewaga broni bliskiego zasięgu → profil `A.melee` (obszar, czas trwania), inaczej domyślne.
    const melee = this.weapons.filter((w) => A.melee.kinds.includes(w.def.kind)).length;
    const sw = melee * 2 > this.weapons.length ? A.melee.w : undefined;
    for (const s of SLOTS) {
      if (s.id === 'ring2') continue;
      const ids: SlotId[] = s.id === 'ring1' ? ['ring1', 'ring2'] : [s.id];
      const cand = (auto ? fresh! : this.bag).filter((b) => this.bag.includes(b) && kindOf(b) === s.kind && !(auto && (b.noAuto || b.unique)));
      if (!cand.length) continue;
      const pool = [...ids.map((id) => this.equipment[id]), ...cand].filter((x): x is Item => !!x);
      const ref = Math.max(...pool.map((x) => x.ilvl));
      const worn = (x: Item) => ids.some((id) => this.equipment[id] === x);
      // Zapas dla założonego (tryb automatyczny): margines + ulepszenia z kuźni.
      // Automat nie zdejmuje założonych przedmiotów z super-bonusem ani unikatów (0.59: gracz stracił odrodzenie z „Popiołu
      // feniksa”, bo zamiana na lepsze liczby zabrała efekt); zrobi to tylko przycisk Najlepsze albo gracz ręcznie.
      const keep = (x: Item) => { const v = itemScore(x, ref, sw); return auto && worn(x) ? (x.super || x.unique ? Infinity : v * (1 + A.margin) + (x.upg ?? 0) * A.perUpg) : v; };
      const best = [...pool].sort((p, q) => keep(q) - keep(p)).slice(0, ids.length);
      const free = ids.filter((id) => !best.includes(this.equipment[id]!));
      const place = best.filter((it) => !worn(it));
      free.forEach((id, i) => {
        const next = place[i], cur = this.equipment[id];
        if (!next) return;
        this.bag = this.bag.filter((x) => x !== next);
        this.equipment[id] = next;
        if (cur) this.bag.push(cur);
        out.push({ item: next, old: cur });
      });
    }
    if (out.length) this.onBuildChanged();
    return out;
  }

  /** Nowy przedmiot do plecaka (oznaczony jako nowy w ekwipunku). */
  stash(it: Item): void {
    it.fresh = true;
    this.bag.push(it);
  }

  /** Zdejmuje przedmiot do plecaka (false, gdy plecak jest pełny). */
  unequip(slot: SlotId): boolean {
    const it = this.equipment[slot];
    if (!it || this.bag.length >= BAL.bagSize) return false;
    this.equipment[slot] = null;
    it.noAuto = true;
    this.bag.push(it);
    this.onBuildChanged();
    return true;
  }

  /** Rozkłada przedmiot (z plecaka albo założony) na złoto i odłamki; zwraca kwotę złota. */
  salvage(it: Item): number {
    for (const s of Object.keys(this.equipment) as SlotId[]) if (this.equipment[s] === it) this.equipment[s] = null;
    this.bag = this.bag.filter((b) => b !== it);
    const g = salvageGold(it, this.stats.greed);
    // Kamienie kowalskie z rozkładania (wg jakości).
    const stones = BAL.forge.salvageStones[it.rarity] ?? 0;
    if (stones) this.mats.stone += stones;
    this.shards += salvageShards(it);
    this.gold += g;
    this.onBuildChanged();
    return g;
  }

  /** Krótkie zatrzymanie klatki (z odstępem BAL.juice.hitstopGap, żeby gra nie przycinała się seriami). */
  freeze(t: number): void {
    if (this.totalTime < this.hitstopAt) return;
    this.hitstop = Math.max(this.hitstop, t);
    this.hitstopAt = this.totalTime + BAL.juice.hitstopGap;
  }

  /** Tekst unoszący się nad światem (np. "Egzekucja!"). */
  /** R4: Znak śmierci (cięcie po czasie, egzekucja poniżej progu), Bastion światła (kopuła niszczy pociski), Mushin (czas). */
  private updateAltUlts(dt: number): void {
    const p = this.player, U = BAL.altUlt;
    if (this.markDmg > 0) {
      let any = false;
      for (const e of this.enemies.items) {
        if (e.dead || e.markT <= 0) continue;
        any = true;
        e.markT -= dt;
        if (e.markT > 0) continue;
        e.markT = 0;
        this.damageEnemy(e, this.markDmg, this.markSrc, { forceCrit: true });
        if (!e.dead && !e.boss && e.hp < e.maxHp * this.markExec) this.damageEnemy(e, e.hp + 1, 'Death Mark: execute');
        const f = this.addFx('line', e.x - 10, e.y - 10, C.red, 0.25);
        if (f) { f.x2 = e.x + 10; f.y2 = e.y + 10; f.w = 3; }
        if (this.fx.count < BAL.fx.poofCap) { const d = this.addFx('disc', e.x, e.y, C.red, 0.3); if (d) { d.r = 10; d.a0 = 0.5; } }
      }
      if (!any) this.markDmg = 0;
    }
    if (this.bastionT > 0) {
      this.bastionT -= dt;
      const r2 = this.bastionR * this.bastionR, items = this.bullets.items;
      for (let i = items.length - 1; i >= 0; i--) {
        const b = items[i];
        if ((b.x - p.x) ** 2 + (b.y - p.y) ** 2 > r2) continue;
        this.bullets.release(b);
        if (this.bastionEvo) this.drainHeal(U.bastionHeal);
      }
      if (this.bastionT <= 0) {
        this.enemiesInCircle(p.x, p.y, this.bastionR * 1.3, (e) => this.damageEnemy(e, this.bastionDmg, this.bastionSrc, { kx: e.x - p.x, ky: e.y - p.y, knock: 5 }));
        const f = this.addFx('ring', p.x, p.y, C.yellow, 0.4);
        if (f) f.r = this.bastionR * 1.3;
        this.addShake(4);
      }
    }
    if (this.mushinT > 0) {
      this.mushinT -= dt;
      this.mushinWin -= dt;
      if (this.mushinWin <= 0) { this.mushinWin = 1; this.mushinCnt = 0; }
    }
  }

  /** Zaraza (R4): zarażenie — kilka stosów trucizny naraz; odporny na truciznę pominięty (nie zużywa budżetu). */
  plagueInfect(e: Enemy, slow: boolean): boolean {
    if (e.dead || e.plague || this.resistOf(e) === 'poison') return false;
    e.plague = true;
    this.applyElement(e, 'poison', this.plagueDmg);
    e.poisonStacks = Math.min(ELEM.poisonMaxStacks, e.poisonStacks + BAL.altUlt.plagueStacks - 1);
    // Zarażeni zawsze spowolnieni (Czarna śmierć: mocniej) — Zaraza ma też chronić, nie tylko ranić.
    e.slowT = Math.max(e.slowT, BAL.altUlt.plagueSlowT);
    e.slowF = Math.max(e.slowF, slow ? 0.5 : 0.3);
    return true;
  }

  /** Zaraza (R4): zmarły zarażony przekazuje truciznę `plagueSpread` najbliższym (globalny budżet na rzucenie). */
  private spreadPlague(e: Enemy): void {
    const U = BAL.altUlt;
    let n = this.plagueSpread;
    this.enemiesInCircle(e.x, e.y, U.plagueR, (o) => {
      if (n <= 0 || this.plagueLeft <= 0 || !this.plagueInfect(o, this.plagueSlow)) return;
      n--; this.plagueLeft--;
      const f = this.addFx('line', e.x, e.y, C.lime, 0.2);
      if (f) { f.x2 = o.x; f.y2 = o.y; f.w = 1; }
    });
  }

  /** Leczenie z trafienia Sierpa krwi: ułamek maks. HP, w ramach sekundowego budżetu (nie skaluje się z obrażeniami). */
  drainHeal(frac: number, faith = 1): void {
    if (this.relic('chalice')) return;
    const h = Math.min(this.drainLeft, this.stats.maxHp * frac);
    if (h <= 0) return;
    this.drainLeft -= h;
    this.sustain(h, faith);
  }

  /**
   * DPS w duże cele (podłoga HP bossa i minibossa, BAL.bossTtk, sufit HP bossa aktu 3); 0, dopóki gracz nie walczył z elitą. Miniboss bierze
   * większy z tego i DPS buildu × `emaFrac` (systems/spawner.ts).
   */
  bigDps(): number {
    return this.bigTime > BAL.bossTtk.minTime ? this.bigDmg / this.bigTime : 0;
  }

  /** Sufit stałego leczenia (ułamek maks. HP na sekundę): niższy na wyższych poziomach map, Udręce i w głębokim Endless. */
  sustainRate(): number {
    const S = BAL.sustain, ex = this.expedition;
    if (!ex) return Math.max(S.min, S.endless - S.perDepth * Math.max(0, this.depth - S.endlessFrom));
    return Math.max(S.min, (S.tier[ex.tier ?? 0] ?? S.min) - S.perTorment * (ex.torment ?? 0));
  }

  /** Stałe leczenie w ramach sekundowego sufitu (0.63, weteran: regeneracja i kradzież życia pozwalały stać w miejscu na wysokich poziomach). */
  sustain(v: number, faith = 1): void {
    const p = this.player, toShield = this.flag('overhealShield') > 0 || this.flag('healShield') > 0;
    const h = Math.min(v, this.sustainLeft, toShield ? v : Math.max(0, this.stats.maxHp - p.hp));
    if (h <= 0) return;
    this.sustainLeft -= h;
    this.heal(h, faith);
  }

  popText(x: number, y: number, text: string, col: number): void {
    const n = this.dmgNums.obtain();
    if (!n) return;
    n.x = x; n.y = y; n.life = 0.9; n.text = text; n.col = col; n.big = false;
  }

  /** Czy w pobliżu jest świeża liczba obrażeń (ogranicza nakładanie się liczb w tłumie). */
  private numberNear(x: number, y: number): boolean {
    for (const n of this.dmgNums.items) if (n.life > 0.3 && Math.abs(n.x - x) < 8 && Math.abs(n.y - y) < 6) return true;
    return false;
  }

  /**
   * Wywołuje hooki kart. Hooki nie wywołują się rekurencyjnie: obrażenia zadane z wnętrza
   * hooka nie odpalają kolejnych onHit/onKill (chroni przed nieskończonymi łańcuchami).
   */
  emit(name: 'onHit', e: Enemy, dmg: number, crit: boolean): void;
  emit(name: 'onKill', e: Enemy): void;
  emit(name: 'onAbilityCast', slot: AbilitySlot): void;
  emit(name: 'onDash' | 'onLevelUp'): void;
  emit(name: 'onDamageTaken', dmg: number): void;
  emit(name: 'onTick', dt: number): void;
  emit(name: HookName, ...args: unknown[]): void {
    const list = this.hooks[name];
    if (list.length === 0 || this.hookDepth > 0) return;
    this.hookDepth++;
    for (const h of list) (h.fn as (...a: unknown[]) => void)(this, ...args, h.stacks);
    this.hookDepth--;
  }

  addBonus(stat: keyof Stats, v: number): void {
    this.bonus[stat] = (this.bonus[stat] ?? 0) + v;
    this.statsDirty = true;
  }

  /** Obrażenia efektów kart: baza × moc × skalowanie głębokości. */
  cardDamage(base: number): number {
    return base * this.stats.might * BAL.cardPower(this.depth);
  }

  addFire(x: number, y: number, r: number, damage: number, life: number, src: string): void {
    const z = this.addZone('fire', x, y, r, damage, life, SLOT.card, src);
    if (z) z.tick = 20;
  }

  /**
   * Wybuch: obrażenia (stałe albo liczone per wróg) z odrzutem od środka + efekty.
   * Efekty wybuchów blisko już narysowanego w tym kroku (albo ponad limit na krok) są pomijane — obrażenia zawsze działają.
   */
  explode(x: number, y: number, r: number, dmg: number | ((e: Enemy) => number), src: string, col: number, knock = 3): void {
    // Obrażenia liczone per wróg mogą wynosić 0: ten wróg jest pomijany (wybuchy z zabójstw, `queueExplosion`).
    this.enemiesInCircle(x, y, r, (e) => { const d = typeof dmg === 'number' ? dmg : dmg(e); if (d > 0) this.damageEnemy(e, d, src, { kx: e.x - x, ky: e.y - y, knock }); });
    // Teren: beczki w zasięgu wybuchają łańcuchowo, osłony pękają.
    terrainBlast(this, x, y, r);
    const spots = this.boomSpots, near = BAL.fx.boomMerge * BAL.fx.boomMerge;
    // Wielki tłum (playtest 4: od 10. minuty wybuchy zakrywały ekran): o połowę mniej animacji wybuchów na krok.
    const crowd = this.enemies.count >= BAL.readability.flashCrowd;
    if (spots.length >= BAL.fx.boomsPerStep * (crowd ? 1 : 2)) return;
    for (let i = 0; i < spots.length; i += 2) if ((spots[i] - x) ** 2 + (spots[i + 1] - y) ** 2 < near) return;
    spots.push(x, y);
    const f = this.addFx('ring', x, y, col, 0.25);
    if (f) f.r = r;
    this.boomFx(x, y, r);
    this.burst(x, y, col, 10, 60);
    this.addShake(1);
    sfx.play('explode');
  }

  /** Animacja eksplozji dobrana skalą (całkowitą, żeby piksele zostały ostre) do promienia w jednostkach świata. */
  boomFx(x: number, y: number, r: number, foe = false): void {
    const f = this.addFx('boom', x, y, C.orange, 0.42, foe);
    if (f) f.r = Math.max(1, Math.min(4, Math.round((r * 1.5 * 2) / 30)));
  }

  /**
   * Boss albo miniboss (zachowanie 'warden': minibossowie biomów, Polowania, Strażnicy lochu i skarbca): efekty procentowe
   * (Supernowa, Egzekucja, Ścinacz) traktują ich jak bossów (0.62: miniboss Polowania w akcie 3 ginął w 3-11 s od Supernowej).
   */
  bigFoe(e: Enemy): boolean {
    return e.boss || e.def.behavior === 'warden';
  }

  /**
   * Punkt w kadrze (z marginesem `BAL.procs.view`): wybuchy z zabójstw i Supernowa działają tylko tam (0.62, weteran:
   * 60-85% zabitych poza kadrem przez wybuchy w tłumie, którego broń nie sięga ani gracz nie widzi).
   */
  inView(x: number, y: number): boolean {
    const m = BAL.procs.view;
    return x > this.camX - m && x < this.camX + VIEW_W + m && y > this.camY - m && y < this.camY + VIEW_H + m;
  }

  /**
   * Ostatnie zabójstwo zadane źródłem procentowym (wybuch z zabójstwa, Egzekucja) albo reakcją żywiołów: wybuchy
   * z zabójstw go pomijają, Supernowa go nie liczy (0.62: zabici przez Wybuch toksyn wybuchali dalej, a zabici przez
   * Supernowę ładowali następną — weteran: 84% obrażeń z wybuchów i reakcji, broń 2-4%).
   */
  chainKill(): boolean {
    return PCT_SOURCES.has(this.lastHitSrc) || REACTION_COL[this.lastHitSrc] !== undefined;
  }

  /**
   * Wybuch zabitego wroga (maks. HP `hp`) w następnym kroku, z limitem na krok: każdy trafiony traci `frac` × mniejsze
   * z maks. HP zabitego i własnego (0.62). Wcześniej elita (HP ×20) wybuchała za 30% swojego HP i zabijała zwykłych
   * na pierścieniu pojawiania, a nakładające się wybuchy w zbitym tłumie zabijały same — dlatego też wróg dostaje taki
   * wybuch najwyżej raz na `BAL.procs.gap` s (weteran: 84% obrażeń z wybuchów i reakcji, broń 2-4%).
   */
  queueExplosion(x: number, y: number, r: number, hp: number, frac: number, src: string, col: number): void {
    if (this.explosionsThisStep >= BAL.explosionBudget || !this.inView(x, y)) return;
    this.explosionsThisStep++;
    this.schedule(0, () => this.explode(x, y, r, (e) => {
      if (!this.inView(e.x, e.y) || this.totalTime - (this.procHitAt.get(e) ?? -99) < BAL.procs.gap) return 0;
      this.procHitAt.set(e, this.totalTime);
      return Math.min(hp, e.maxHp) * frac;
    }, src, col, 2));
  }

  // ================= statystyki i ekwipunek runu =================

  /** Liczy statystyki od zera: bohater + pasywki + karty + bonusy + aktywne efekty umiejętności. */
  recomputeStats(): void {
    this.statsDirty = false;
    const s: Stats = { ...DEFAULT_STATS, ...this.hero.base };
    const ex = this.expedition, T = BAL.heroHpTier;
    if (ex) s.maxHp *= ex.torment ? T[T.length - 1] : T[Math.min(T.length - 1, ex.tier ?? 0)];
    const add = (o: Partial<Stats>, k = 1) => { for (const key in o) s[key as keyof Stats] += o[key as keyof Stats]! * k; };
    for (const p of this.passives) {
      const def = PASSIVE_BY_ID[p.id];
      s[def.stat] += def.perLevel * p.level;
      if (p.evo) add(def.evo.stats);
    }
    for (const c of this.cards) {
      const def = CARD_BY_ID[c.id];
      if (def.stats) add(def.stats, c.stacks);
    }
    add(this.bonus);
    add(this.meta.stats);
    for (const b of this.buffs) add(b.stats);
    for (const t of this.synEffects) if (t.stats) add(t.stats);
    // Ekwipunek: bonusy bazowe i afiksy; mnożniki (broń) po dodawaniu.
    const itemMul: Partial<Record<keyof Stats, number>> = {};
    for (const it of Object.values(this.equipment)) {
      if (!it) continue;
      // Wartości po kuźni (pęknięcie, progi +6 i +15).
      if (it.implicit.mode === 'add') s[it.implicit.stat] += implicitOf(it);
      else itemMul[it.implicit.stat] = (itemMul[it.implicit.stat] ?? 1) * implicitOf(it);
      const k = forgeMul(it);
      for (const a of it.affixes) s[a.stat] += a.value * (a.stat === 'amount' ? 1 : k);
    }
    for (const u of equippedUniques(this)) {
      if (u.stats) add(u.stats);
      for (const k in u.mul ?? {}) itemMul[k as keyof Stats] = (itemMul[k as keyof Stats] ?? 1) * u.mul![k as keyof Stats]!;
    }
    for (const { def, v } of equippedAwakenings(this)) if (def.stats) add(def.stats(v));
    for (const sec of activeSecrets(this)) if (sec.stats) add(sec.stats);
    // Wierność broni (obrażenia: damageEnemy).
    const lt = this.loyal;
    if (lt) { s.atkSpeed += lt * BAL.loyal.atkSpeed; s.area += lt * BAL.loyal.area; s.amount += Math.ceil(lt / BAL.loyal.amountEvery); }
    // Szał Borguna: szybkość ataku i leczenie z obrażeń (obrażenia: resourceDamageMul).
    if (this.rageT > 0) {
      const F = BAL.resource.fury, pw = 1 + this.flag('res.power');
      s.atkSpeed += F.rageAtk * pw;
      s.lifesteal += F.rageLeech;
    }
    const ult = this.abilities.ult;
    if (ult.def.kind === 'titan' && ult.activeT > 0) {
      s.might += ult.def.p.might + ult.def.pl.might * (ult.level - 1);
      s.armor += ult.def.p.armor;
      s.area += 0.3;
    }
    if (this.flag('momentum') > 0) s.might += s.speedBonus * this.flag('momentum');
    for (const c of this.cards) {
      const def = CARD_BY_ID[c.id];
      for (const key in def.mul ?? {}) s[key as keyof Stats] *= Math.pow(def.mul![key as keyof Stats]!, c.stacks);
    }
    for (const k in itemMul) s[k as keyof Stats] *= itemMul[k as keyof Stats]!;
    for (const k in this.meta.mul) s[k as keyof Stats] *= this.meta.mul[k as keyof Stats]!;
    for (const t of this.synEffects) for (const k in t.mul ?? {}) s[k as keyof Stats] *= t.mul![k as keyof Stats]!;
    // Bonusy mapy Ekspedycji: złoto i doświadczenie.
    s.greed *= 1 + this.flag('mapGold');
    s.growth *= 1 + this.flag('mapXp');
    for (const k in BAL.softCaps) s[k as keyof Stats] = BAL.softCap(s[k as keyof Stats], BAL.softCaps[k as keyof Stats]!);
    // Płaszcz cienia (relikwia): mniej maks. HP.
    if (this.relic('cloak')) s.maxHp *= BAL.relics.cloakHp;
    s.maxHp = Math.max(1, s.maxHp);
    const oldMax = this.stats.maxHp;
    this.stats = s;
    if (s.maxHp > oldMax) this.player.hp += s.maxHp - oldMax;
    this.player.hp = Math.min(this.player.hp, s.maxHp);
  }

  addWeapon(id: string): void {
    // Najmniejszy wolny indeks slotu (po fuzji w środku listy może zostać luka).
    let slot = 0;
    while (this.weapons.some((w) => w.slot === slot)) slot++;
    this.weapons.push({ def: WEAPON_BY_ID[id], level: 1, timer: 0.3, slot, angle: 0, shots: 0, bonus: {} });
  }

  addXp(v: number): void {
    this.xp += v * this.stats.growth;
    while (this.xp >= this.xpNext && this.levelGapT <= 0) {
      this.xp -= this.xpNext;
      this.level++;
      this.xpNext = BAL.xpToNext(this.level);
      this.pendingLevels++;
      this.levelBatch = true;
      const f = this.addFx('ring', this.player.x, this.player.y, C.gold, 0.4);
      if (f) f.r = 22;
      this.burst(this.player.x, this.player.y, C.yellow, 16, 70);
      if (this.level % BAL.cardEveryLevels === 0) this.pendingCards.push('level');
      const L = BAL.loyal;
      if (this.level >= L.first && (this.level - L.first) % L.every === 0 && this.weapons.length === 1) {
        this.cardState.loyal = (this.cardState.loyal ?? 0) + 1;
        this.showBanner(`Wierność broni ${this.cardState.loyal}: ${this.weapons[0].def.name} jest mocniejsza!`);
        this.recomputeStats();
      }
      this.emit('onLevelUp');
    }
  }

  /**
   * XP z zebrania całej mapy (koniec poziomu, wejście do lochu): najwyżej BAL.collectLevels awansów, porcjami do końca paska
   * (połączone kryształy niosą XP na wiele poziomów); nadwyżka zostaje do 90% paska, reszta przepada.
   */
  addXpCapped(raw: number): void {
    // Bez odstępu awansów (BAL.levelGap): koniec mapy, wejście do lochu — awanse od razu i bez odliczania po nich.
    this.levelGapT = 0;
    let left = raw * this.stats.growth;
    const cap = this.level + BAL.collectLevels;
    while (left > 0 && this.level < cap) {
      const need = this.xpNext - this.xp, part = Math.min(left, need);
      left -= part;
      this.addXp(part / this.stats.growth);
    }
    if (left > 0) this.xp = Math.min(this.xpNext * 0.9, this.xp + left);
    this.levelBatch = false;
  }

  /** Stopień Wierności broni (BAL.loyal); 0, gdy gracz ma więcej niż jedną broń. */
  get loyal(): number {
    return this.weapons.length === 1 ? this.cardState.loyal ?? 0 : 0;
  }

  /** Następny poziom, na którym Wierność broni zyska stopień. */
  get nextLoyalLevel(): number {
    const L = BAL.loyal;
    return this.level < L.first ? L.first : L.first + (Math.floor((this.level - L.first) / L.every) + 1) * L.every;
  }

  /** Liczba zabójstw potrzebna do następnego ultimate. */
  ultNeed(): number {
    return Math.round((this.abilities.ult.def.charge ?? BAL.ultKillsDefault) * Math.pow(BAL.ultGrowth, this.ultUses));
  }

  /** Leczenie z uwzględnieniem kart: blokada leczenia, nadmiar → tarcza. */
  heal(v: number, faith = 1): void {
    if (this.flag('noHeal') > 0 || v <= 0) return;
    v *= 1 - Math.min(0.9, this.flag('healCut'));
    // Zbroja Wiecznej Warty (unikat): leczenie zamienia się w tarczę.
    const toShield = this.flag('healShield');
    if (toShield > 0) { this.addShield(v, toShield); return; }
    const p = this.player;
    const room = this.stats.maxHp - p.hp;
    // Widok leczenia: liczymy tylko faktycznie odzyskane HP (zielone liczby co pół sekundy, suma w podsumowaniu).
    const got = Math.min(v, room);
    this.healAcc += got;
    this.healed += got;
    if (got > 0) this.healGlow = 0.3;
    if (v <= room) p.hp += v;
    else {
      p.hp = this.stats.maxHp;
      const cap = this.flag('overhealShield');
      if (cap > 0 && !this.shieldPaused) this.addShield((v - room) * BAL.overhealRate, cap);
    }
    // Wiara (Aurel) rośnie z leczenia — na końcu, bo pełna wiara sama leczy (Łaska).
    if (got > 0) resourceOnHeal(this, got * faith);
  }

  /** Dodaje tarczę, nie przekraczając limitu `capFrac` × maks. HP (nie obcina tarczy z innych źródeł). Zwraca przyrost. */
  addShield(amount: number, capFrac: number): number {
    const cap = this.stats.maxHp * capFrac;
    const p = this.player;
    if (p.shield >= cap) return 0;
    const before = p.shield;
    p.shield = Math.min(cap, p.shield + amount);
    return p.shield - before;
  }

  /** Niedawno oberwał: tarcza z zabójstw, napiętnowanych i nadmiaru leczenia chwilowo nie rośnie (BAL.shieldPause). */
  get shieldPaused(): boolean {
    return this.totalTime - this.lastHurtAt < BAL.shieldPause;
  }

  /**
   * Tarcza za zabójstwo: `frac` × maks. HP, ze wspólnym limitem przyrostu na sekundę (BAL.killShieldRate).
   * Bez limitu szybkie zabijanie odnawiało tarczę szybciej, niż wrogowie ją zbijali.
   */
  killShield(frac: number, capFrac: number): void {
    if (this.shieldPaused) return;
    // Wspólny sufit z leczeniem (0.63.2, gracz: Borgun z tarczą za zabójstwa stał w miejscu): tarcza też zużywa sustainLeft.
    const gain = Math.min(this.killShieldBudget, this.sustainLeft, this.stats.maxHp * frac);
    if (gain > 0) { const got = this.addShield(gain, capFrac); this.killShieldBudget -= got; this.sustainLeft -= got; }
  }

  // ================= walka =================

  /**
   * Jedyne miejsce, gdzie wróg traci HP: krytyki (z nadkrytykiem), redukcja elit, odrzut,
   * ogłuszenie, wampiryzm, liczby obrażeń, statystyki per źródło, hook onHit i śmierć.
   */
  damageEnemy(e: Enemy, base: number, src: string, o: DamageOpts = {}): void {
    if (e.dead || (e.boss && e.invuln > 0)) return;
    const st = this.stats;
    // Źródła procentowe (wybuchy z zabójstw, Egzekucja), reakcje żywiołów i trafienia wtórne: bez krytyka i bez hooków
    // onHit (0.60) — inaczej 30% maks. HP × krytyk zabijało sąsiada, który znów wybuchał (łańcuch niezależny od HP
    // wrogów i pogoni), a reakcja liczona z już skrytykowanego trafienia krytykowała drugi raz.
    const secondary = !!o.proc || PCT_SOURCES.has(src) || REACTION_COL[src] !== undefined;
    let mult = 1;
    if (!o.dot && !secondary && (o.forceCrit || rng.chance(Math.min(1, st.crit + (this.srcCrit.get(src) ?? 0) + resourceCrit(this))))) {
      mult = st.critMult;
      if (this.flag('overcrit') > 0 && st.crit > 1 && rng.chance(Math.min(1, st.crit - 1))) mult *= st.critMult;
    }
    const crit = mult > 1;
    if (crit) this.critHits++;
    // Szał (super-bonus): obrażenia rosną z brakującym HP gracza.
    const rage = this.flag('rage') > 0 ? 1 + this.flag('rage') * (1 - this.player.hp / st.maxHp) : 1;
    // Porażenie (błyskawica): wróg otrzymuje więcej obrażeń ze wszystkich źródeł.
    const shock = e.shockT > 0 ? ELEM.shockMul + this.flag('shockBonus') : 1;
    // Kruszenie (reakcja): następne trafienie wzmocnione; Pogromca olbrzymów: elity i bossowie.
    let brittle = 1;
    if (e.brittle > 0 && !o.dot) { brittle = e.brittle; e.brittle = 0; }
    // Rola broni (0.61): pojedynczy cel mocniejszy, tłum słabszy na bossach, elitach i minibossach (stany dziedziczą przez bazę).
    const roleOf = ROLE_BY_SRC[src];
    const big = e.boss || e.elite ? (1 + this.flag('bossDmg')) * (roleOf ? BAL.roles[roleOf].big : 1) : 1;
    const lore = this.lore[e.boss ? 'boss' : e.def.id] ?? 1;
    // Spokój (karta z osiągnięcia): więcej obrażeń po dłuższym czasie bez trafienia.
    const calm = this.flag('calm') > 0 && this.totalTime - this.lastHurtAt >= BAL.feats.calmAfter ? 1 + this.flag('calm') : 1;
    const loyal = this.loyal && src === this.weapons[0].def.name ? Math.pow(1 + BAL.loyal.dmg, this.loyal) : 1;
    // Odporność (boss: żywioł biomu; mapa Ekspedycji: żywioł mapy) i podatność mapy na żywioł źródła.
    const el = damageElement(src, this.augElem), res = this.resistOf(e);
    // Odłamek pryzmatu (relikwia): powinowactwa mapy mocniejsze w obie strony (odporność bossa bez zmian).
    const prism = this.relic('prism');
    const resist = res !== undefined && el === res ? (prism && !e.boss ? BAL.relics.prismResist : BAL.bossResist.mul) : 1;
    const weak = el !== undefined && el === this.levelInfo.weak ? (prism ? BAL.relics.prismWeak : BAL.expedition.weakMul) : 1;
    // Znak łowcy: elity i minibossowie więcej, zwykli mniej; wzmocnienie dowódcy gracza (Buława, Przeniewierca).
    const hunt = this.relic('huntmark') && !e.boss ? (e.elite ? 1 + BAL.relics.huntElite : 1 - BAL.relics.huntRegular) : 1;
    // Aura dowódcy (Buława/Przeniewierca); Buława bez aury: kara obrażeń.
    const cmd = this.cmdBuffT > 0 ? 1 + BAL.eliteTraits.dmg : this.relic('mace') ? 1 - BAL.relics.maceDmgLoss : 1;
    // Piętno (Aurel): +obrażenia z kart, leczenie w budżecie (Wiara z niego rośnie słabiej).
    const branded = e.brandT > 0;
    if (branded && !o.dot) this.drainHeal(BAL.brand.heal * (1 + this.flag('guardHeal')), BAL.brand.faith);
    // Długa walka z bossem: boss słabnie (BAL.bossSoften); pogoń HP tego nie wyrównuje.
    const soft = e.boss && !this.dungeon ? this.bossSoftMul(e) : 1;
    // Bliski dystans (0.47): trafienie wroga przy graczu mocniejsze (ryzyko = obrażenia), bez stanów i źródeł procentowych.
    const cr = BAL.close.r + e.radius;
    const close = !o.dot && (e.x - this.player.x) ** 2 + (e.y - this.player.y) ** 2 < cr * cr && !PCT_SOURCES.has(src) ? 1 + BAL.close.bonus : 1;
    if (!o.dot) { this.hitsN++; if (close > 1) { this.closeHits++; this.closeAt = this.totalTime; } }
    if (soft > 1 && !this.bossSoftShown) { this.bossSoftShown = true; this.showBanner(`${this.levelInfo.bossName} ${this.expedition ? 'weakens but hits harder!' : 'weakens!'}`); }
    // Podatność raz: ticki stanów (podpalenie, trucizna) dziedziczą ją przez bazę z trafienia, które je nałożyło.
    const dmg = Math.max(0.01, base * mult * rage * shock * brittle * big * lore * calm * resist * (o.dot ? 1 : weak) * soft * close * hunt * cmd * (branded ? 1 + this.flag('brandDmg') : 1) * loyal * resourceDamageMul(this, src) * (1 - e.dr));
    // Statystyki (tabela obrażeń, DPS) i siła gracza (trudność, 0.35.2: bez nadwyżki ponad HP wroga) liczą tylko zadane
    // obrażenia; kradzież życia całe trafienie.
    const dealt = Math.min(dmg, Math.max(0, e.hp));
    e.hp -= dmg;
    // Biały błysk trafienia: bez niego przy bardzo dużym tłumie (playtest 3: sylwetki zakrywały ekran od 10. minuty).
    // Boss i elity (0.62, playtest: miniboss „świecił na biało” i nie było widać zapowiedzi ataków, które też migają bielą):
    // krótki błysk najwyżej co BAL.readability.bigFlashGap s.
    if (!this.reduceFlash && this.enemies.count < BAL.readability.flashCrowd) {
      if (!e.boss && !e.elite) e.flash = 3;
      else if (this.totalTime - (this.bigFlashAt.get(e) ?? -99) >= BAL.readability.bigFlashGap) { this.bigFlashAt.set(e, this.totalTime); e.flash = 2; }
    }
    this.dmgBySource.set(src, (this.dmgBySource.get(src) ?? 0) + dealt);
    this.dmgTotal += dealt;
    const pct = PCT_SOURCES.has(src);
    if ((e.elite || e.boss) && !pct) { this.bigDmg += dealt; this.bigHitAt = this.totalTime; }
    // Siła buildu bez powinowactwa mapy: mapa podatna / odporna działa w pełni, pogoń HP jej nie wyrównuje.
    if (!pct) this.dmgStep += dealt / (resist * weak * soft);
    this.elemDmg[el ?? 'none'] = (this.elemDmg[el ?? 'none'] ?? 0) + dealt / (resist * weak);
    this.lastHitSrc = src;
    if (st.lifesteal > 0 && !o.dot && this.stealLeft > 0) {
      const h = Math.min(dmg * st.lifesteal, st.maxHp * 0.02, this.stealLeft);
      this.stealLeft -= h;
      this.sustain(h);
    }
    if (o.knock) {
      const l = Math.hypot(o.kx ?? 0, o.ky ?? 0) || 1;
      const f = o.knock * 25 * (1 - e.def.knockResist);
      e.kx += ((o.kx ?? 0) / l) * f;
      e.ky += ((o.ky ?? 0) / l) * f;
    }
    if (o.stun) e.stunT = Math.max(e.stunT, o.stun);
    // Czytelność w tłumie: przy wielu wrogach liczby tylko dla krytyków.
    // Zwykłe liczby nie nakładają się: przy świeżej liczbie tuż obok nowa jest pomijana (krytyki zawsze widać).
    // Wielki tłum: także krytyki tylko do `numbersCrowd` liczb naraz i bez nakładania się.
    // Walka z bossem (0.63, weteran: liczby zasłaniały ataki bossa): tylko liczby na bossie, najwyżej `numbersBoss` naraz.
    const crowdN = this.enemies.count >= BAL.readability.flashCrowd;
    const bossFight = !!this.boss && !this.boss.dead;
    const n = this.damageNumbers && (!bossFight || (e === this.boss && this.dmgNums.count < BAL.juice.numbersBoss)) && (crit ? !crowdN || (this.dmgNums.count < BAL.juice.numbersCrowd && !this.numberNear(e.x, e.y - e.radius)) : this.enemies.count < BAL.juice.numbersCritOnly && !this.numberNear(e.x, e.y - e.radius)) ? this.dmgNums.obtain() : null;
    if (n) {
      n.x = e.x + rng.range(-3, 3);
      n.y = e.y - e.radius - 2;
      n.life = crit ? 0.8 : 0.5;
      n.big = crit;
      // Krytyk: wykrzyknik, podwójny krytyk (Nadkrytyk): dwa.
      n.text = fmt(dmg) + (mult > st.critMult ? '!!' : crit ? '!' : '');
      n.col = REACTION_COL[src] ?? (o.dot ? (src === 'Trucizna' ? C.lime : C.orange) : mult > st.critMult ? C.orange : crit ? C.yellow : C.white);
    }
    if (!this.lowFx && this.sparksThisStep < BAL.fx.sparksPerStep && rng.chance(0.5)) {
      this.sparksThisStep++;
      const s = this.addFx('spark', e.x + rng.range(-2, 2), e.y + rng.range(-3, 1), C.white, 0.16);
      if (s) s.r = crit ? 2 : 1;
    }
    if (!o.dot && dmg > this.maxHit) { this.maxHit = dmg; this.maxHitSrc = src; }
    // Krytyk (0.33): trzask i błysk w miejscu trafienia (co kilka kroków, żeby tłum nie zagłuszył gry).
    if (crit && !o.dot && this.step - this.critFxStep >= BAL.streak.critFxEvery) {
      this.critFxStep = this.step;
      sfx.play('crit');
      const f = this.addFx('ring', e.x, e.y, mult > st.critMult ? C.orange : C.yellow, 0.12);
      if (f) f.r = 5 + e.radius * e.scale;
      if (!this.reduceFlash) this.burst(e.x, e.y - 2, C.white, 3, 70);
    }
    if (o.dot) { if (e.hp <= 0 && !e.dead) this.killEnemy(e); return; }
    // Trafienia procentowe i reakcji nie nakładają żywiołów (inaczej reakcje napędzałyby się same).
    if (!pct) resourceOnHit(this, e);
    // Trafienie zabijające też nie (0.62): martwy wróg reagował (Wybuch toksyn z każdego zabójstwa zatrutego wroga).
    if (!pct && REACTION_COL[src] === undefined && e.hp > 0) {
      // Stany i reakcje liczone z trafienia bez krytyka (0.62): trucizna brała największe trafienie (z nadkrytykiem ×16),
      // a Wybuch toksyn i Przeciążenie mnożyły je jeszcze raz na cały obszar — reakcje zjadały broń w buildach krytycznych.
      const eb = dmg / mult;
      const el = this.augElem.get(src) ?? SRC_ELEMENT[src];
      if (el) this.applyElement(e, el, eb * (1 + (this.srcElem.get(src) ?? 0)));
      // Karty i super-bonusy: szansa na żywioł przy trafieniu, krytyki porażają.
      for (let i = 0; i < ELEMENT_LIST.length; i++) if (!e.dead && this.elemChance[i] > 0 && rng.chance(this.elemChance[i])) this.applyElement(e, ELEMENT_LIST[i], eb);
      const any = this.flag('elemChance.any');
      if (any > 0 && !e.dead && rng.chance(any)) this.applyElement(e, rng.pick(ELEMENT_LIST), eb);
      if (crit && this.flag('critShock') > 0 && !e.dead) this.applyElement(e, 'lightning', eb);
    }
    // Ścinacz: zwykli wrogowie i elity poniżej progu HP giną od razu.
    const cull = this.flag('cull');
    if (cull > 0 && !this.bigFoe(e) && e.hp > 0 && e.hp < e.maxHp * cull) e.hp = 0;
    sfx.play('hit');
    if (!o.noHooks && !secondary) this.emit('onHit', e, dmg, crit);
    if (e.hp <= 0 && !e.dead) this.killEnemy(e);
  }

  /** Żywioł, na który wróg jest odporny: boss biomu poziomu (BAL.bossResist). */
  resistOf(e: Enemy): Element | undefined {
    return e.boss ? BAL.bossResist.biome[this.levelInfo.biome % BAL.bossResist.biome.length] ?? undefined : this.levelInfo.resist;
  }

  /** Nakłada stan żywiołu po trafieniu (siła z `elemPower`); najpierw sprawdza reakcję z innym stanem na wrogu. */
  applyElement(e: Enemy, el: Element, dmg: number): void {
    if (e.dead || this.resistOf(e) === el || this.react(e, el, dmg)) return;
    sfx.play(el === 'fire' ? 'burn' : el === 'ice' ? 'freeze' : el === 'lightning' ? 'shock' : 'poison');
    const ep = 1 + this.stats.elemPower;
    switch (el) {
      case 'fire':
        e.burnT = ELEM.burnTime;
        e.burnDps = Math.max(e.burnDps, dmg * ELEM.burnRatio * ep);
        break;
      case 'ice':
        e.slowF = Math.max(e.slowF, Math.min(ELEM.chillMaxSlow, ELEM.chillSlow * ep));
        e.slowT = Math.max(e.slowT, ELEM.chillTime);
        if (++e.chill >= ELEM.freezeStacks) { e.chill = 0; e.stunT = Math.max(e.stunT, ELEM.freezeTime); }
        break;
      case 'lightning':
        e.shockT = ELEM.shockTime;
        break;
      case 'poison':
        e.poisonStacks = Math.min(ELEM.poisonMaxStacks, e.poisonStacks + 1);
        e.poisonT = ELEM.poisonTime;
        // Siła warstwy to średnia trafień, nie największe (0.63.1, gracz: jeden krytyk ustawiał całą truciznę i Wybuch toksyn,
        // Morwen na Koszmarnej: 64% obrażeń z trucizny i wybuchu).
        { const v = dmg * ELEM.poisonRatio * ep, n = e.poisonStacks; e.poisonUnit = n <= 1 ? v : e.poisonUnit + (v - e.poisonUnit) / n; }
        break;
    }
  }

  /**
   * Reakcja żywiołów (BAL.reactions): nowy żywioł `el` spotyka inny stan na wrogu. Zwraca true, gdy reakcja
   * zużyła nowy żywioł (nie jest już nakładany). Napis nad wrogiem i liczby w kolorze reakcji.
   */
  private react(e: Enemy, el: Element, dmg: number): boolean {
    if (e.reactT > 0) return false;
    const has = (k: Element) => k !== el && (k === 'fire' ? e.burnT > 0 : k === 'ice' ? e.slowT > 0 : k === 'lightning' ? e.shockT > 0 : e.poisonStacks > 0);
    const pair = (a: Element, b: Element) => (el === a && has(b)) || (el === b && has(a));
    // Skrócenie odnowienia z kart, Rozwoju i sekretów sumuje się — z dolnym limitem (0.62: Katalizator + klucz Rozwoju dawały 0 s).
    const R = BAL.reactions, power = 1 + this.flag('reactPower'), cd = R.cd * Math.max(R.cdFloor, 1 - this.flag('reactCd'));
    // Wybuch reakcji (0.62): trafieni w obszarze dostają odnowienie reakcji, a od cudzych wybuchów reakcji obrywają najwyżej
    // raz na odnowienie. Inaczej w zbitym tłumie każdy wróg reagował sam i trafiał wszystkich sąsiadów, a jeden wróg obrywał
    // od kilku wybuchów na sekundę (obrażenia rosły z kwadratem gęstości: Wybuch toksyn 50-87% buildu, broń 1-7%).
    const splash = (d: number) => (o: Enemy) => {
      if (o !== e) {
        if (this.totalTime - (this.splashAt.get(o) ?? -99) < cd) return 0;
        this.splashAt.set(o, this.totalTime);
      }
      o.reactT = Math.max(o.reactT, cd);
      return d;
    };
    const label = (text: string, col: number) => {
      e.reactT = cd;
      this.reactions++;
      // Napis i dźwięk raz na labelGap s na rodzaj reakcji (playtest 0.62: od głębi 3 sześć „Przewodzenie!” naraz zalewało ekran).
      if (this.totalTime - (this.reactLabelAt.get(text) ?? -99) >= R.labelGap) {
        this.reactLabelAt.set(text, this.totalTime);
        this.popText(e.x, e.y - e.radius - 10, text, col);
        sfx.play('react');
      }
    };
    if (pair('fire', 'ice')) {
      label('Para!', C.lgray);
      e.slowT = 0; e.slowF = 0; e.chill = 0; e.burnT = 0; e.burnDps = 0;
      this.damageEnemy(e, dmg * R.steam.mul * power, 'Para', { stun: R.steam.stun });
      return true;
    }
    if (pair('lightning', 'ice')) {
      label('Kruszenie!', C.cyan);
      e.slowT = 0; e.slowF = 0; e.chill = 0;
      e.brittle = R.shatter.mul * power;
      return true;
    }
    if (pair('fire', 'poison')) {
      label('Wybuch toksyn!', C.lime);
      const d = e.poisonUnit * e.poisonStacks * R.toxic.mul * power;
      e.poisonStacks = 0; e.poisonUnit = 0; e.poisonT = 0;
      // Pełne obrażenia tylko w zatruty cel, wrogowie wokół dostają ułamek `splash` (0.63.1).
      const hit = splash(d), part = splash(d * R.toxic.splash);
      this.explode(e.x, e.y, R.toxic.r * this.stats.area, (o: Enemy) => (o === e ? hit(o) : part(o)), 'Wybuch toksyn', C.lime, 2);
      return true;
    }
    if (pair('lightning', 'poison')) {
      label('Przewodzenie!', C.yellow);
      const src = e, hit = [e.uid];
      for (let i = 0; i < R.conduct.n; i++) {
        const t = this.nearestEnemy(src.x, src.y, R.conduct.r, hit);
        if (!t) break;
        hit.push(t.uid);
        t.poisonStacks = Math.max(t.poisonStacks, src.poisonStacks);
        t.poisonUnit = Math.max(t.poisonUnit, src.poisonUnit);
        t.poisonT = ELEM.poisonTime;
        const f = this.addFx('line', src.x, src.y, C.lime, 0.15);
        if (f) { f.x2 = t.x; f.y2 = t.y; }
      }
      return false;
    }
    if (pair('fire', 'lightning')) {
      label('Przeciążenie!', C.orange);
      e.shockT = 0;
      this.explode(e.x, e.y, R.overload.r * this.stats.area, splash(dmg * R.overload.mul * power), 'Przeciążenie', C.orange, R.overload.knock);
      return true;
    }
    return false;
  }

  killEnemy(e: Enemy): void {
    e.dead = true;
    // Trans bitewny: zabójstwo z bliska leczy (wspólny budżet z Sierpem, Piętnem, Nietoperzami).
    const cr = BAL.close.r + e.radius;
    if ((e.x - this.player.x) ** 2 + (e.y - this.player.y) ** 2 < cr * cr) this.drainHeal(BAL.trance.killHeal);
    if (e.plague && this.plagueLeft > 0) this.schedule(0, () => this.spreadPlague(e));
    // Włócznia świtu: napiętnowany wybucha światłem (jedna fala, wybuch nie piętnuje).
    if (e.brandT > 0 && e.brandBoom && this.lastHitSrc !== 'Dawn Burst') {
      const B = BAL.brand, dmg = (this.cardState.lanceDmg ?? 0) * B.boom;
      if (dmg > 0) this.schedule(0, () => this.explode(e.x, e.y, B.boomR * this.stats.area, dmg, 'Dawn Burst', C.yellow, 2));
    }
    if (e.elite && !e.boss) { this.eliteLifeSum += e.age; this.eliteLifeN++; } else if (!e.boss) { this.lifeSum += e.age; this.lifeN++; }
    this.kills++;
    this.levelKills++;
    this.ultCharge += (e.boss ? 30 : e.elite ? 5 : 1) * (1 + this.flag('ultGain'));
    this.burst(e.x, e.y, e.def.color, e.boss ? 60 : e.elite ? 24 : 5, e.boss ? 90 : 50);
    // Rozbłysk śmierci: białe iskry (elity i boss także złote) i zatrzymanie klatki przy mocnych wrogach.
    this.burst(e.x, e.y, C.white, e.boss ? 20 : e.elite ? 10 : 2, 80);
    if (e.boss || e.elite) { this.burst(e.x, e.y, C.gold, e.boss ? 30 : 12, 110); this.freeze(e.boss ? BAL.juice.hitstopBoss : BAL.juice.hitstopElite); }
    if (this.fx.count < BAL.fx.poofCap) {
      const f = this.addFx('poof', e.x, e.y, C.lgray, 0.32);
      if (f) f.r = e.boss ? 3 : e.elite ? 2 : 1;
      // Znikanie: sylwetka wroga blednie i lekko unosi się (krótko, tylko przy wolnym miejscu na efekty).
      const d = e.boss ? null : this.addFx('fade', e.x, e.y, C.white, 0.22);
      if (d) { d.sprite = `${e.sprite}@0`; d.r = e.scale; d.a0 = e.x > this.player.x ? 1 : 0; }
    }
    if (e.boss || e.elite) this.boomFx(e.x, e.y, e.boss ? 40 : 20);
    this.spawnGem(e.x, e.y, e.xp);
    // Elita z cechą Rozszczepiacz (R3): kopie bez cech, HP jak kidHp × zwykły wróg (bez mnożnika elity).
    if (e.elite?.includes('splitter')) {
      const x = e.x, y = e.y, id = e.def.id, hp = (e.maxHp / BAL.eliteHpMul) * BAL.eliteTraits.kidHp;
      this.schedule(0, () => {
        // Cel wykonany tym zabójstwem: bez kopii na ekranie zwycięstwa.
        if (this.outcome !== 'none' || (this.bossSpawned && !this.boss && this.mode !== 'endless')) return;
        for (let k = 0; k < BAL.eliteTraits.kids; k++) {
          const a = (k / BAL.eliteTraits.kids) * Math.PI * 2, c = spawnEnemy(this, id, x + Math.cos(a) * 8, y + Math.sin(a) * 8);
          if (c) { c.maxHp = c.hp = hp; c.scale = 0.8; c.kx = Math.cos(a) * 60; c.ky = Math.sin(a) * 60; }
        }
      });
    }
    // Rozszczepieniec: po śmierci dwa mniejsze (w następnym kroku, poza pętlą wrogów).
    if (e.def.behavior === 'splitter' || e.def.id === 'voidprism') {
      // Rozszczepieniec pęka na dwa Odpryski, Pryzmat Pustki na dwa Rozszczepieńce.
      const x = e.x, y = e.y, kid = e.def.id === 'voidprism' ? 'splitter' : 'splitling';
      this.schedule(0, () => {
        for (let k = 0; k < BAL.biomeEnemies.splitKids; k++) {
          const c = spawnEnemy(this, kid, x + (k ? 7 : -7), y + rng.range(-4, 4));
          if (c) { if (kid === 'splitling') c.scale = 0.7; c.kx = (k ? 1 : -1) * 60; }
        }
      });
    }
    sfx.play('kill');
    const hp = this.hero.passive;
    if (hp.kind === 'killShield') this.killShield(BAL.killShieldPerKill, hp.value + this.flag('passive.shieldCap'));
    // Zew dusz (Morwen): co N-te zabójstwo z ciała wroga powstaje duch-sługa.
    if (hp.kind === 'killSummon' && (this.cardState.killSummon = (this.cardState.killSummon ?? 0) + 1) >= Math.max(3, hp.value - this.flag('passive.n'))) {
      this.cardState.killSummon = 0;
      spawnMinion(this, e.x, e.y, this.cardDamage(BAL.minions.passiveDmg), BAL.minions.passiveLife, false, hp.name);
    }
    // Łowczyni (Vesper): elita albo co N-te zabójstwo odnawia Q, najwyżej raz na BAL.huntressGap s (nadmiar czeka na kolejne zabójstwo).
    if (hp.kind === 'killReset') {
      const need = Math.max(3, hp.value - this.flag('passive.n')), n = e.elite || e.boss ? need : (this.cardState.killReset ?? 0) + 1;
      this.cardState.killReset = Math.max(n, this.cardState.killReset ?? 0);
      if (n >= need && this.totalTime >= (this.cardState.huntAt ?? 0)) {
        this.cardState.killReset = 0;
        this.cardState.huntAt = this.totalTime + BAL.huntressGap;
        if (this.abilities.q.cd > 0) { this.abilities.q.cd = 0; this.popText(this.player.x, this.player.y - 14, 'Odnowione!', C.lavender); }
      }
    }
    // Żniwo (augment Duszek): wróg zabity duszą może powstać jako sługa.
    if (this.aug('souls_raise') && (this.lastHitSrc === 'Duszki' || this.lastHitSrc === 'Rój dusz') && rng.chance(BAL.minions.harvestChance)) {
      spawnMinion(this, e.x, e.y, this.cardDamage(BAL.minions.passiveDmg), BAL.minions.passiveLife, false, 'Żniwo');
    }
    if (e.sit) situationKill(this, e);
    const kid = e.boss ? 'boss' : e.def.id;
    this.killsById[kid] = (this.killsById[kid] ?? 0) + 1;
    resourceOnKill(this, e);
    taskOnKill(this, e);
    secretsOnKill(this, e);
    comboOnKill(this);
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.onStreakKill();
    featsOnKill(this, e);
    forgeKillDrops(this, e);
    this.emit('onKill', e);
    if (e.elite) {
      // Zabicie elity (0.33): napis, złoty krąg i wybuch, niezależnie od zatrzymania klatki wyżej.
      this.popText(e.x, e.y - 14, 'Elite slain!', C.gold);
      const ring = this.addFx('ring', e.x, e.y, C.gold, 0.35);
      if (ring) ring.r = 34;
      sfx.play('explode');
      // Udręka „Pośmiertna salwa”: pierścień pocisków z miejsca śmierci elity.
      if (this.flag('deathBurst') > 0) eliteDeathBurst(this, e);
      // Mapa elit: skrzynia co N-ta elita; Polowanie: miniboss kończy łowy, eskorta bez skrzyń.
      const X = BAL.expedition, hunt = this.levelInfo.objective.kind === 'hunt', mini = BIOME_MINIBOSS.includes(e.def.id);
      if (hunt && mini) this.huntKilled = true;
      // Mapa elit i Zasadzka: skrzynia i karta co N-ta elita; eskorta Polowania bez skrzyń i kart.
      const counted = !!this.expedition && (this.levelInfo.eliteMul < 1 || !!this.levelInfo.ambush) && !mini, escort = hunt && !mini;
      if (counted) this.eliteKills++;
      if (!escort && (!counted || this.eliteKills % X.eliteChestEvery === 0)) this.dropChest(e.x, e.y, 'elite');
      for (let i = 0; i < 5; i++) this.spawnPickup(e.x + rng.range(-8, 8), e.y + rng.range(-8, 8), 'coin', 1);
      if (!escort && (!counted || this.eliteKills % X.eliteCardEvery === 0)) this.pendingCards.push('elite');
      roadOnElite(this);
      if (this.relic('mace')) this.cmdBuffT = Math.max(this.cmdBuffT, BAL.relics.maceTime);
      if (this.relic('chalice')) this.heal(this.stats.maxHp * BAL.relics.chaliceHeal);
    } else if (e.boss) {
      this.onBossKilled();
    } else if (e.def.id === 'goldslime') {
      for (let i = 0; i < BAL.events.goldSlimeCoins; i++) this.spawnPickup(e.x + rng.range(-12, 12), e.y + rng.range(-12, 12), 'coin', 1);
      this.dropChest(e.x, e.y, 'elite');
      this.showBanner('Złoty szlam złapany!');
      grantMat(this, 'heart', BAL.forge.slimeHeart);
    } else {
      if (rng.chance(BAL.itemDropChance * (1 + this.flag('mapLoot')) * (1 + this.luck() * BAL.luckDrop))) this.dropChest(e.x, e.y, 'drop');
      else if (rng.chance(BAL.meatChance)) this.spawnPickup(e.x, e.y, 'meat', 0);
      else if (rng.chance(BAL.magnetChance)) this.spawnPickup(e.x, e.y, 'magnet', 0);
      else if (rng.chance(BAL.coinChance * (1 + this.flag('goldRain') * BAL.levelEvents.goldRain))) this.spawnPickup(e.x, e.y, 'coin', 1);
    }
  }

  /** Boss pokonany = poziom ukończony. */
  private onBossKilled(): void {
    // Samouczek (tylko on ustawia `scripted`): boss kończy naukę, bez nagród i bez przejścia na następną głębię Endless.
    if (this.scripted) { this.boss = null; this.bossKills++; return; }
    const bossAge = (this.boss?.age ?? Infinity) + this.bossElapsed;
    this.bossElapsed = 0;
    this.boss = null;
    this.pendingLoot.push(this.rollLoot('boss'));
    this.pendingCards.push('boss');
    this.pendingPowers++;
    // Relikwia: boss aktu w Ekspedycji (nie kurhan i nie ostatni — wyprawa by się skończyła), w Endless boss parzystej głębokości (bez kurhanu).
    const ex = this.expedition, lastAct = ex && (ex.act > BAL.expedition.acts || (ex.act === BAL.expedition.acts && !ex.voidKey));
    if (!this.dungeon && (ex ? this.levelInfo.boss && !lastAct : this.depth % 2 === 0)) this.pendingRelics++;
    this.bossKills++;
    forgeBossDrops(this);
    // Bezbłędnie: boss pokonany bez trafienia — dodatkowa moc bossa (trofeum).
    if (!this.cardState.bossHit) { this.pendingPowers++; this.noHitBosses++; this.showBanner('Bezbłędnie! Dodatkowa moc bossa'); }
    // Pacyfista (sekret): unikat z najbliższego bossa.
    if (this.cardState[PACIFIST_KEY]) { delete this.cardState[PACIFIST_KEY]; this.pendingLoot.push({ source: 'boss', item: rollUnique(this.depth) }); }
    this.cardRerolls++;
    this.gold += 30 * this.stats.greed;
    // Sekretny boss w lochu (kurhan): łup Króla, jego moc w ofercie, poziom trwa dalej (wyjście portalem).
    if (this.dungeon) {
      this.bossTitle = null;
      if (this.dungeon.kind === 'barrow') {
        this.pendingLoot.push({ source: 'boss', item: rollUnique(this.depth) });
        grantMat(this, 'void', 2);
        this.cardState.kingPower = 1;
        this.showBanner('Zapomniany Król pokonany!');
      }
      return;
    }
    this.featsLevel = featsOnBoss(this, bossAge);
    // Endless: gra toczy się dalej — kolejna głębokość (silniejsi wrogowie, następny biom) i boss za BAL.endlessBossEvery.
    if (this.mode === 'endless') {
      featsOnWin(this);
      this.collectAll();
      this.bossSpawned = false;
      this.nextBossAt = this.time + BAL.endlessBossEvery;
      this.depth++;
      this.levelInfo = this.levelFor(this.depth);
      this.onBuildChanged();
      this.showBanner(`Boss pokonany! Głębia ${this.depth}`);
      sfx.play('explode');
      return;
    }
    this.finishLevel('Boss pokonany!');
  }

  /**
   * Cel poziomu bez bossa wykonany (Ekspedycja: walka, elita) — nagroda zależy od węzła.
   * Wywoływane przez spawner w miejscu pojawienia się bossa.
   */
  clearObjective(): void {
    this.bossSpawned = true;
    const elite = this.levelInfo.eliteMul < 1, o = this.levelInfo.objective;
    if (elite || this.levelInfo.ambush) this.pendingLoot.push(this.rollLoot('elite'));
    // Polowanie: skrzynia bossa tylko za zabitego minibossa (ucieczka: sama karta walki i złoto).
    if (o.kind === 'hunt' && this.huntKilled) this.pendingLoot.push(this.rollLoot('boss'));
    this.pendingCards.push(elite ? 'elite' : 'fight');
    this.gold += BAL.expedition.fightGold * this.depth * this.stats.greed;
    this.finishLevel(o.kind === 'hunt' ? (this.huntKilled ? 'Hunt complete!' : 'The miniboss escaped...') : this.levelInfo.ambush ? 'Ambush survived!' : elite ? 'Elity pokonane!' : 'Walka wygrana!');
  }

  /** Koniec poziomu: zbiera wszystko z ziemi, czyści wrogów i pociski, ustawia zwycięstwo. */
  private finishLevel(banner: string): void {
    this.collectAll();
    for (const e of this.enemies.items) if (!e.dead) { e.dead = true; this.burst(e.x, e.y, e.def.color, 2, 30); }
    this.showBanner(banner);
    this.outcome = 'victory';
    this.outcomeT = 2.5;
    sfx.play('explode');
  }

  /** Klejnoty, monety i skrzynie z całej mapy trafiają od razu do gracza; pociski wrogów znikają. */
  private collectAll(): void {
    // Najwyżej BAL.collectLevels awansów z zebrania całej mapy (0.45: przy bossie bywało 27 naraz — lawina okien i skok
    // poziomu podbijający HP wrogów); nadwyżka XP zostaje do następnego poziomu (do 90% paska), reszta przepada.
    let total = 0;
    for (const g of this.gems.items) total += g.value;
    this.gems.clear();
    this.addXpCapped(total);
    for (const it of this.pickups.items) {
      if (it.kind === 'coin') this.gold += it.value * this.stats.greed;
      if (it.kind === 'chest' && it.item) this.pendingLoot.push({ source: it.source, item: it.item });
    }
    this.pickups.clear();
    for (const b of this.bullets.items) this.burst(b.x, b.y, C.pink, 1, 20);
    this.bullets.clear();
    if (this.shakeEnabled) this.shake = Math.max(this.shake, 10);
  }

  /** Obrażenia dla gracza: nietykalność (unik), pancerz (diminishing returns), karty, tarcza, odrodzenie, śmierć. Zwraca true, gdy trafiło. */
  /**
   * Szansa na odbicie Mikiri (pasywka Takezo): rośnie z poziomem postaci; karty i Rozwój (passive.parry) przyspieszają
   * dojście do limitu, ale twardy limit `max` obejmuje wszystko (0.32.2: bez limitu było za mocne w późnej grze).
   */
  parryChance(): number {
    if (this.hero.passive.kind !== 'parry') return 0;
    const P = BAL.resource.parry;
    return Math.min(P.max, P.base + P.perLevel * (this.level - 1) + this.flag('passive.parry'));
  }

  /**
   * Odbicie (Mikiri): brak obrażeń, chwila nietykalności, kontra wokół i rytm. Pocisk (`bullet`) wraca w najbliższego wroga.
   * Zwraca true, gdy trafienie zostało odbite.
   */
  private tryParry(bullet?: { x: number; y: number; vx: number; vy: number }): boolean {
    // Mushin (R4): każde trafienie odbite; kontry (cięcie, odbity pocisk) z limitem na sekundę (wydajność).
    const mushin = this.mushinT > 0;
    const ch = mushin ? 1 : this.parryChance();
    if (ch <= 0 || !rng.chance(ch)) return false;
    const p = this.player, P = BAL.resource.parry, dmg = mushin ? this.mushinDmg : this.cardDamage(this.hero.passive.value);
    p.iframes = Math.max(p.iframes, P.iframes);
    if (mushin && this.mushinCnt >= BAL.altUlt.mushinCounters * (this.mushinEvo ? 2 : 1)) return true;
    if (mushin) this.mushinCnt++;
    this.enemiesInCircle(p.x, p.y, P.riposteR * this.stats.area, (e) => this.damageEnemy(e, dmg, this.hero.passive.name, { kx: e.x - p.x, ky: e.y - p.y, knock: 3 }));
    const f = this.addFx('arc', p.x, p.y, C.white, 0.18);
    if (f) { const a = bullet ? Math.atan2(bullet.y - p.y, bullet.x - p.x) : rng.range(0, Math.PI * 2); f.r = 14; f.a0 = a - 1.2; f.a1 = a + 1.2; }
    if (bullet) {
      const t = this.nearestEnemy(p.x, p.y, 220), ang = t ? Math.atan2(t.y - p.y, t.x - p.x) : Math.atan2(-bullet.vy, -bullet.vx);
      this.spawnProjectile({ x: p.x, y: p.y, angle: ang, speed: 260, damage: dmg * P.reflect, src: this.hero.passive.name, sprite: 'knife', pierce: 2, life: 1 });
    }
    rhythmGain(this, P.rhythm);
    this.popText(p.x, p.y - 12, 'Parry!', C.cyan);
    sfx.play('hit');
    this.cardState['sec.parry'] = (this.cardState['sec.parry'] ?? 0) + 1;
    // Sekret Ganryū (Takezo): odbicia pod rząd bez oberwania (zerowane przy trafieniu w hurtPlayer).
    this.cardState['sec.ganryu'] = (this.cardState['sec.ganryu'] ?? 0) + 1;
    return true;
  }

  /** Trans bitewny: co najmniej `BAL.trance.min` wrogów w pierścieniu bliskiego dystansu. */
  tranceOn(): boolean {
    const p = this.player;
    let n = 0;
    this.enemiesInCircle(p.x, p.y, BAL.close.r, (e) => { if (!e.dead && !e.hidden) n++; });
    return n >= BAL.trance.min;
  }

  /**
   * Trafienie gracza. `src` = źródło do podsumowania na ekranie końca (wróg jak w bestiariuszu, boss po nazwie poziomu,
   * „Kolce”, „Burza”...); `bullet` = pocisk wroga (Mikiri może go odbić).
   */
  hurtPlayer(base: number, src: string, bullet?: { x: number; y: number; vx: number; vy: number }): boolean {
    const p = this.player;
    if (this.outcome !== 'none' || p.iframes > 0) return false;
    if (this.tryParry(bullet)) return false;
    // Tarcza bogów (super-bonus): co N sekund jedno trafienie jest blokowane.
    const aegis = this.flag('aegis');
    if (aegis > 0 && (this.cardState.aegis ?? aegis) >= aegis) {
      this.cardState.aegis = 0;
      p.iframes = Math.max(p.iframes, 0.3); // blok obejmuje też pociski lecące razem z tym
      this.popText(p.x, p.y - 10, 'Blok!', C.cyan);
      const f = this.addFx('ring', p.x, p.y, C.cyan, 0.3);
      if (f) f.r = 14;
      return false;
    }
    // Nimb (karta z osiągnięcia): pierwsze trafienie na poziomie blokowane.
    if (this.flag('firstBlock') > 0 && !this.cardState.halo) {
      this.cardState.halo = 1;
      p.iframes = Math.max(p.iframes, 0.5);
      this.popText(p.x, p.y - 10, 'Nimb!', C.yellow);
      return false;
    }
    // Trans bitewny (0.49): w tłumie przy sobie mniej obrażeń.
    const trance = this.tranceOn() ? 1 - BAL.trance.taken : 1;
    let dmg = this.bossRageMul() * trance * base * BAL.armorMul(this.stats.armor) * (1 - Math.min(0.8, this.flag('dmgTaken'))) * resourceTakenMul(this) * (this.inBanner && !this.relic('turncoat') ? 1 + BAL.eliteTraits.bannerTaken : 1);
    // Limit jednego trafienia (0.59, gracz: boss aktu 1 zabił na hita szklany build): najwyżej ułamek maks. HP,
    // na Udręce wyżej (BAL.hitCap). Kara za szklany build zostaje (2–3 trafienia), bez śmierci w jednej klatce.
    const torment = this.expedition?.torment ?? 0, H = BAL.hitCap, cap = Math.min(H.max, H.base + H.perTorment * torment);
    dmg = Math.min(dmg, this.stats.maxHp * cap);
    // Ochrona przed wybuchem obrażeń (BAL.burst, 0.62): ponad próg z ostatniego okna wchodzi tylko część nadwyżki.
    // Pierścień wokół bohatera mówi „uciekaj”, zanim seria dobije.
    const now = this.totalTime, B = BAL.burst, lim = this.stats.maxHp * Math.min(B.max, B.frac + B.perTorment * torment);
    while (this.hitLog.length && this.hitLog[0].t < now - HIT_LOG) this.hitLog.shift();
    let recent = 0;
    for (const h of this.hitLog) if (h.t > now - B.window) recent += h.dmg;
    if (recent + dmg > lim) {
      const free = Math.max(0, lim - recent);
      dmg = free + (dmg - free) * B.over;
      if (now >= this.burstFxAt) {
        this.burstFxAt = now + B.window;
        const f = this.addFx('ring', p.x, p.y, C.white, 0.3);
        if (f) f.r = 16;
      }
    }
    const total = dmg;
    this.takenTotal += total;
    this.takenBySource.set(src, (this.takenBySource.get(src) ?? 0) + total);
    this.hitLog.push({ t: now, src, dmg: total });
    const absorbed = Math.min(p.shield, dmg);
    p.shield -= absorbed;
    dmg -= absorbed;
    p.hp -= dmg;
    this.hpLow = Math.min(this.hpLow, p.hp / this.stats.maxHp);
    this.cardState['sec.ganryu'] = 0;
    // Płaszcz cienia (relikwia): po trafieniu chwila nietykalności.
    if (this.relic('cloak') && this.cloakCd <= 0) { p.iframes = Math.max(p.iframes, BAL.relics.cloakTime); this.cloakCd = BAL.relics.cloakCd; this.burst(p.x, p.y, C.lavender, 12, 60); }
    p.hurtCd = BAL.hurtFlash;
    this.hurtFx = 0.25;
    p.flash = 6;
    this.addShake(1.5);
    sfx.play('hurt');
    const n = this.dmgNums.obtain();
    if (n) { n.x = p.x; n.y = p.y - 8; n.life = 0.7; n.text = fmt(total); n.col = C.red; n.big = true; }
    if (total >= this.stats.maxHp * BAL.juice.hurtBig) this.freeze(BAL.juice.hitstopHurt);
    resourceOnHurt(this, total);
    if (this.boss) this.cardState.bossHit = 1;
    comboOnHurt(this);
    taskOnHurt(this);
    this.feat.hits++;
    this.runHits++;
    this.lastHurtAt = this.totalTime;
    this.emit('onDamageTaken', total);
    // Odwet (węzeł Rozwoju Borguna): oberwanie wyzwala darmowy Wstrząs (najwyżej co `counterSlam` s).
    const counter = this.flag('counterSlam');
    if (counter > 0 && this.totalTime >= (this.cardState.counterSlam ?? 0)) {
      this.cardState.counterSlam = this.totalTime + counter;
      castAbility(this, 'e', true);
    }
    if (p.hp <= 0) {
      if (this.revivesLeft > 0) {
        this.revivesUsed++;
        p.hp = this.stats.maxHp * 0.5;
        // Odrodzenie (0.59, prośba gracza): dłuższa nietykalność, zwykli wrogowie wokół giną, wrogie pociski znikają.
        // Bez bossów, elit i minibossów (zachowanie 'warden'): inaczej Feniks kończył Polowanie, loch i skarbiec i dawał łup elit.
        const R = BAL.revive;
        p.iframes = R.iframes;
        this.enemiesInCircle(p.x, p.y, R.r, (e) => { if (!e.boss && !e.elite && e.def.behavior !== 'warden' && !e.dead) this.killEnemy(e); });
        for (const b of [...this.bullets.items]) if ((b.x - p.x) ** 2 + (b.y - p.y) ** 2 < R.r * R.r) this.bullets.release(b);
        this.explode(p.x, p.y, 60, this.cardDamage(40), 'Feniks', C.orange, 6);
        const ring = this.addFx('ring', p.x, p.y, C.orange, 0.6);
        if (ring) ring.r = R.r;
        // Wyraźne wskrzeszenie (0.63.1, gracz: „nawet nie zauważyłem”): gra staje na chwilę, baner z liczbą pozostałych.
        this.reviveStop = R.stop;
        this.addShake(6);
        sfx.play('evolve');
        this.showBanner(this.revivesLeft > 0 ? `Revived! ${this.revivesLeft} left` : 'Revived! Last chance');
        return true;
      }
      p.hp = 0;
      // Zabójca = źródło z największymi obrażeniami w HIT_LOG s (playtest: ostatni cios za 3 HP wskazywał nie tego wroga).
      const by = new Map<string, number>();
      for (const h of this.hitLog) by.set(h.src, (by.get(h.src) ?? 0) + h.dmg);
      const [top, share] = [...by].sort((a, b) => b[1] - a[1])[0] ?? [src, total];
      this.killedBy = { src: top, share, last: src, dmg: total, hits: this.hitLog.length, recent: this.hitLog.reduce((a, h) => a + h.dmg, 0) };
      this.outcome = 'dead';
      this.outcomeT = 1.8;
      this.burst(p.x, p.y, C.red, 50, 80);
      this.addShake(8);
    }
    return true;
  }

  /**
   * Odpytuje wrogów w okręgu (spatial hash + dokładny test z promieniem wroga)
   * i wywołuje `fn` dla każdego trafionego.
   */
  enemiesInCircle(x: number, y: number, r: number, fn: (e: Enemy) => void): void {
    const cand = (this.qStack[this.qDepth] ??= []), n = this.hash.query(x, y, r + 16, cand);
    this.qDepth++;
    for (let i = 0; i < n; i++) {
      const e = cand[i];
      if (e.dead) continue;
      const rr = r + e.radius;
      const dx = e.x - x, dy = e.y - y;
      if (dx * dx + dy * dy <= rr * rr) fn(e);
    }
    this.qDepth--;
  }

  nearestEnemy(x: number, y: number, maxR: number, exclude?: number[]): Enemy | null {
    const cand = this.qb, n = this.hash.query(x, y, maxR, cand);
    let best: Enemy | null = null;
    let bd = maxR * maxR;
    for (let i = 0; i < n; i++) {
      const e = cand[i];
      if (e.dead || (exclude && exclude.includes(e.uid))) continue;
      const d = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  /** Czy źródło ze slotu może znów trafić tego wroga (odstęp w krokach symulacji). */
  canHit(e: Enemy, slot: number, intervalSteps: number): boolean {
    if (this.step - e.hitStamp[slot] < intervalSteps) return false;
    e.hitStamp[slot] = this.step;
    return true;
  }

  // ================= tworzenie encji i efektów =================

  newUid(): number {
    return this.uid++;
  }

  spawnProjectile(s: ProjectileSpec): Projectile | null {
    const pr = this.projectiles.obtain();
    if (!pr) return null;
    pr.x = s.x; pr.y = s.y;
    pr.vx = Math.cos(s.angle) * s.speed;
    pr.vy = Math.sin(s.angle) * s.speed;
    pr.life = s.life ?? 1.5;
    pr.damage = s.damage;
    pr.radius = s.radius ?? 3;
    pr.pierce = s.pierce ?? 0;
    pr.hits.length = 0;
    pr.sprite = s.sprite ?? 'bolt';
    pr.src = s.src;
    pr.kind = s.kind ?? 'normal';
    pr.returning = false;
    pr.knock = s.knock ?? 1;
    pr.forceCrit = s.forceCrit ?? false;
    pr.t = 0;
    pr.bounces = this.flag('bounce');
    pr.retarget = 0; pr.split = 0; pr.splitEnd = 0; pr.retMul = 1; pr.blast = 0; pr.drain = 0; pr.dice = 0; pr.sixBlast = false; pr.brand = 0; pr.brandBoom = false;
    return pr;
  }

  /** Kryształ XP; przy limicie łączy wartość z istniejącym kryształem zamiast tworzyć nowy. */
  spawnGem(x: number, y: number, value: number): void {
    if (this.gems.count >= BAL.gemCap) {
      const g = this.gems.items[this.gemMerge++ % this.gems.count];
      g.value += value;
      return;
    }
    const g = this.gems.obtain()!;
    g.x = x; g.y = y; g.value = value; g.flying = false; g.v = 0;
  }

  spawnPickup(x: number, y: number, kind: PickupKind, value: number): Pickup | null {
    const p = this.pickups.obtain();
    if (!p) return null;
    p.x = x; p.y = y; p.kind = kind; p.value = value; p.flying = false; p.v = 0; p.item = null; p.source = 'drop'; p.mimic = false;
    return p;
  }

  /** Seria zabójstw: liczy zabójstwa w odstępach najwyżej BAL.streak.gap s; przy progach napis, dźwięk i wstrząs. */
  private onStreakKill(): void {
    const S = BAL.streak;
    if (this.totalTime - this.streakT > S.gap) this.streakN = 0;
    this.streakT = this.totalTime;
    this.streakN++;
    this.bestStreak = Math.max(this.bestStreak, this.streakN);
    const tier = (S.tiers as readonly number[]).indexOf(this.streakN);
    if (tier < 0) return;
    const p = this.player, col = [C.yellow, C.orange, C.red, C.hotpink][tier];
    this.popText(p.x, p.y - 28, `${S.names[tier]}! x${this.streakN}`, col);
    sfx.play('streak');
    this.addShake(1 + tier);
  }

  /** Chwila ewolucji (broń, umiejętność, pasywka, fuzja): zatrzymanie, baner, złoty krąg i fanfara. */
  celebrate(name: string, fusion = false): void {
    const p = this.player;
    this.freeze(BAL.streak.evolveFreeze);
    this.showBanner(fusion ? `Fusion: ${name}!` : `Evolution: ${name}!`);
    for (const [r, t] of [[30, 0.35], [55, 0.5]] as const) { const f = this.addFx('ring', p.x, p.y, C.gold, t); if (f) f.r = r; }
    this.burst(p.x, p.y, C.gold, 26, 90);
    this.burst(p.x, p.y, C.white, 10, 60);
    this.addShake(3);
    sfx.play('evolve');
  }

  /** Szczęście: statystyka bohatera (pasywka Podkowa, karty, synergie) plus flaga `itemLuck` (afiks Fortuna, karty, nagrody map). */
  luck(): number {
    return Math.max(0, this.stats.luck + this.flag('itemLuck'));
  }

  /** Łup ze źródła (jakość zależy od źródła, głębokości i Szczęścia); z bossów i elit rzadko unikat (BAL.uniques). */
  rollLoot(source: LootSource): { source: LootSource; item: Item } {
    const U = BAL.uniques, chance = source === 'boss' ? U.boss : source === 'elite' ? U.elite : 0, L = BAL.loot;
    // Szczęśliwy traf: Legendarny przedmiot albo unikat z dowolnego łupu.
    if (this.depth >= L.jackpotDepth && rng.chance(L.jackpot * (1 + this.luck()))) {
      this.jackpots++;
      this.showBanner('Szczęśliwy traf!');
      // Szczęśliwy traf (0.33): złoty deszcz iskier, napis nad bohaterem i krótkie zatrzymanie.
      this.popText(this.player.x, this.player.y - 20, 'Lucky find!', C.gold);
      this.burst(this.player.x, this.player.y, C.gold, 30, 100);
      this.burst(this.player.x, this.player.y, C.yellow, 14, 60);
      this.freeze(0.2);
      sfx.play('evolve');
      if (rng.chance(L.jackpotUnique)) {
        const item = rollUnique(this.depth);
        this.uniquesFound.add(item.unique!);
        return { source, item };
      }
      return { source, item: rollItem(this.depth, source, 0, undefined, RARITIES.length - 1) };
    }
    if (chance > 0 && rng.chance(chance * (1 + this.luck()))) {
      const item = rollUnique(this.depth);
      this.uniquesFound.add(item.unique!);
      return { source, item };
    }
    return { source, item: rollItem(this.depth, source, this.luck()) };
  }

  /** Skrzynia na ziemi z przedmiotem wylosowanym od razu — jakość widać po poświacie. */
  dropChest(x: number, y: number, source: LootSource): void {
    const p = this.spawnPickup(x, y, 'chest', 0);
    if (!p) return;
    const l = this.rollLoot(source);
    p.item = l.item;
    p.source = source;
    // Mimik (sekret mapy): część zwykłych skrzyń gryzie po podniesieniu.
    p.mimic = source === 'drop' && !l.item.unique && rng.chance(BAL.secretsMap.mimicChance);
  }

  /** foe: efekt wroga (rysowany poza ustawieniem „Ataki gracza”). */
  burst(x: number, y: number, col: number, n: number, speed: number, foe = false): void {
    if (this.lowFx) n = Math.ceil(n / 3);
    n = Math.min(n, BAL.fx.particlesPerStep - this.particlesThisStep);
    this.particlesThisStep += Math.max(0, n);
    for (let i = 0; i < n; i++) {
      const p = this.particles.obtain();
      if (!p) return;
      const a = rng.range(0, Math.PI * 2), s = rng.range(0.3, 1) * speed;
      p.x = x; p.y = y; p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s;
      p.max = p.life = rng.range(0.2, 0.5);
      p.col = col; p.size = rng.chance(0.3) ? 2 : 1; p.foe = foe;
    }
  }

  addFx(kind: Fx['kind'], x: number, y: number, col: number, life: number, foe = false): Fx | null {
    const f = this.fx.obtain();
    if (!f) return null;
    f.kind = kind; f.x = x; f.y = y; f.x2 = x; f.y2 = y; f.r = 0; f.a0 = 0; f.a1 = 0;
    f.col = col; f.life = f.max = life; f.w = 1; f.sprite = ''; f.foe = foe;
    return f;
  }

  addZone(kind: Zone['kind'], x: number, y: number, r: number, damage: number, life: number, slot: number, src: string): Zone | null {
    const z = this.zones.obtain();
    if (!z) return null;
    z.kind = kind; z.x = x; z.y = y; z.r = r; z.damage = damage; z.life = life; z.slot = slot; z.src = src;
    z.t = 0; z.delay = 0; z.angle = 0; z.len = 0; z.tick = 6; z.slow = 0; z.knock = 0; z.phase = this.step;
    return z;
  }

  addShake(v: number): void {
    if (this.shakeEnabled) this.shake = Math.min(12, this.shake + v);
  }

  showBanner(text: string): void {
    this.banner = text;
    this.bannerT = 2.5;
  }

  // ================= zapis =================

  /** Zapis postaci do kontynuacji od poziomu `nextDepth`. */
  toSnapshot(nextDepth: number, inProgress: boolean): RunSnapshot {
    const ab = this.abilities;
    const timer = ({ cd, activeT }: AbilityInst) => ({ cd, activeT });
    // Żywy miniboss po wznowieniu pojawia się ponownie (Polowanie: z ułamkiem HP jak po lochu), zabity już nie.
    const mini = this.enemies.items.find((e) => !e.dead && BIOME_MINIBOSS.includes(e.def.id));
    return {
      hero: this.hero.id, altUlt: this.altUlt || undefined, mode: this.mode, depth: nextDepth, inProgress,
      level: this.level, xp: this.xp, gold: this.gold, kills: this.kills, totalTime: this.totalTime, hp: this.player.hp, maxHp: this.stats.maxHp, shield: this.player.shield,
      weapons: this.weapons.map((w) => [w.def.id, w.level, { ...w.bonus }]),
      passives: this.passives.map((p) => (p.evo ? [p.id, p.level, 1] : [p.id, p.level])),
      abilities: { q: ab.q.level, e: ab.e.level, dash: ab.dash.level, ult: ab.ult.level },
      cards: this.cards.map((c) => [c.id, c.stacks]),
      rerolls: this.rerolls, skips: this.skips, banishes: this.banishes, cardRerolls: this.cardRerolls,
      banished: [...this.banished], ultCharge: this.ultCharge, ultUses: this.ultUses,
      bonus: { ...this.bonus }, basicWeaponId: this.basicWeaponId,
      dmgBySource: [...this.dmgBySource.entries()], taken: [...this.takenBySource.entries()], cardState: { ...this.cardState },
      equipment: { ...this.equipment }, bag: [...this.bag],
      shop: this.shop, elixirsBought: this.elixirsBought, shards: this.shards, healed: this.healed, shopLevel: this.shopLevel, anvilLevel: this.anvilLevel,
      abilityEvo: (Object.keys(ab) as AbilitySlot[]).filter((k) => ab[k].def.evolved),
      stage: inProgress ? {
        time: this.time, hpLow: this.hpLow, kills: this.levelKills, eliteT: this.eliteT, nextEvent: this.nextEvent,
        bossHpFrac: this.boss && !this.dungeon ? this.boss.hp / this.boss.maxHp : this.bossHpFrac,
        bossMaxHp: this.boss && !this.dungeon ? this.boss.maxHp / (1 + this.flag('enemyHp')) : this.bossMaxHp, nextBossAt: this.nextBossAt,
        revivesUsed: this.revivesUsed,
        feat: { ...this.feat }, killTimes: [...this.killTimes],
        bossElapsed: this.bossElapsed + (this.boss && !this.dungeon ? this.boss.age : 0),
        timers: { q: timer(ab.q), e: timer(ab.e), dash: timer(ab.dash), ult: timer(ab.ult) },
        iframes: this.player.iframes,
        buffs: this.buffs.map((b) => ({ ...b, t: Number.isFinite(b.t) ? b.t : null })),
        mini: { t: this.minibossT, done: this.minibossDone && !mini, killed: this.huntKilled, hpFrac: mini ? Math.min(this.huntHpFrac, mini.hp / mini.maxHp) : this.huntHpFrac, paused: this.huntPaused },
        eliteKills: this.eliteKills, swordRolled: this.swordRolled,
        event: this.levelEvent && { ...this.levelEvent }, eventT: this.levelEventT,
      } : undefined,
      expedition: this.expedition ? structuredClone(this.expedition) : undefined,
      dpsEma: this.dpsEma,
      big: [this.bigDmg, this.bigTime],
      augments: [...this.augments],
      resource: this.res,
      power: this.power ? [this.power.id, this.power.level] : undefined,
      pacts: { ...this.pacts },
      bossKills: this.bossKills,
      runHits: this.runHits, hitlessLevels: this.hitlessLevels, feats: [...this.featsRun],
      mats: { ...this.mats },
      scrolls: { ...this.scrolls },
      secrets: [...this.secrets], relics: [...this.relics], pendingRelics: this.pendingRelics,
      dpsLog: [...this.dpsLog],
      highlights: [this.bestCombo, this.bestStreak, this.maxHit, this.maxHitSrc],
      unlockStats: [this.reactions, this.critHits, this.jackpots, [...this.evolvedBases]],
    };
  }

  static fromSnapshot(s: RunSnapshot): Run {
    const run = new Run(s.hero, s.mode, s.depth, false, !!s.altUlt);
    run.level = s.level;
    run.xp = s.xp;
    run.xpNext = BAL.xpToNext(s.level);
    run.gold = s.gold;
    run.kills = s.kills;
    run.totalTime = s.totalTime;
    // Wpisy, których nie ma już w danych gry (np. usunięta karta), są pomijane.
    for (const [id, lvl, bonus] of s.weapons.filter(([id]) => WEAPON_BY_ID[id])) {
      run.addWeapon(id);
      const w = run.weapons[run.weapons.length - 1];
      w.level = lvl;
      w.bonus = { ...bonus };
    }
    run.passives = s.passives.filter(([id]) => PASSIVE_BY_ID[id]).map(([id, level, evo]) => ({ id, level, evo: !!evo }));
    for (const slot of ['q', 'e', 'dash', 'ult'] as AbilitySlot[]) run.abilities[slot].level = s.abilities[slot];
    for (const slot of s.abilityEvo ?? []) if (run.abilities[slot].def.evo) run.abilities[slot].def = evolveAbility(run.abilities[slot].def);
    run.cards = s.cards.filter(([id]) => CARD_BY_ID[id]).map(([id, stacks]) => ({ id, stacks }));
    run.rerolls = s.rerolls; run.skips = s.skips; run.banishes = s.banishes; run.cardRerolls = s.cardRerolls;
    run.banished = new Set(s.banished);
    run.ultCharge = s.ultCharge; run.ultUses = s.ultUses;
    run.bonus = { ...s.bonus };
    run.basicWeaponId = s.basicWeaponId;
    run.dmgBySource = new Map(s.dmgBySource);
    run.takenBySource = new Map(s.taken ?? []);
    run.cardState = { ...s.cardState };
    run.pacts = { ...s.pacts };
    run.mats = { ...run.mats, ...s.mats };
    run.secrets = new Set(s.secrets ?? []);
    run.relics = s.relics ?? [];
    run.pendingRelics = s.pendingRelics ?? 0;
    run.dpsLog = s.dpsLog ?? [];
    if (s.highlights) [run.bestCombo, run.bestStreak, run.maxHit, run.maxHitSrc] = s.highlights;
    if (s.unlockStats) {
      const [reactions, crits, jackpots, evolved] = s.unlockStats;
      Object.assign(run, { reactions, critHits: crits, jackpots });
      run.evolvedBases = new Set(evolved);
    }
    for (const v of run.dmgBySource.values()) run.dmgTotal += v;
    run.dpsMark = run.dmgTotal;
    run.scrolls = { ...run.scrolls, ...s.scrolls };
    run.bossKills = s.bossKills ?? 0;
    run.runHits = s.runHits ?? 0;
    run.hitlessLevels = s.hitlessLevels ?? 0;
    run.featsRun = s.feats ?? [];
    // Przedmioty nieznanych typów (np. z nowszej wersji danych) są pomijane.
    const known = (it: Item | null | undefined): it is Item => !!it && !!BASE_BY_ID[it.base];
    for (const sl of Object.keys(run.equipment) as SlotId[]) {
      const it = s.equipment?.[sl];
      run.equipment[sl] = known(it) && slotKind(sl) === BASE_BY_ID[it.base].kind ? it : null;
    }
    run.bag = (s.bag ?? []).filter(known);
    run.indexEffects();
    run.recomputeStats();
    run.player.hp = Math.min(s.hp, run.stats.maxHp);
    run.elixirsBought = s.elixirsBought ?? 0;
    run.shards = s.shards ?? 0;
    run.healed = s.healed ?? 0;
    run.shopLevel = s.shopLevel ?? 1;
    run.anvilLevel = s.anvilLevel ?? 1;
    run.expedition = s.expedition ? structuredClone(s.expedition) : null;
    run.dpsEma = s.dpsEma ?? 0;
    [run.bigDmg, run.bigTime] = s.big ?? [0, 0];
    run.augments = (s.augments ?? []).filter((id) => AUGMENT_BY_ID[id]);
    if (s.power && BOSS_POWER_BY_ID[s.power[0]]) run.power = { id: s.power[0], level: s.power[1] };
    run.indexAugments();
    run.startLevel(s.depth);
    // Zasób: przerwany poziom wraca z zapisaną wartością, dusze zostają także między poziomami.
    if (s.inProgress || run.hero.resource.kind === 'souls') run.res = s.resource ?? 0;
    // Przerwany poziom: wznowienie od zapisanego postępu (boss, jeśli był, wraca z zapisanym HP).
    if (s.inProgress && s.stage) {
      run.time = s.stage.time;
      run.shrineT = BAL.events.shrineEvery * 0.5;
      // Arena zaczyna się po wznowieniu od pierwszej fali.
      if (run.dungeon) run.dungeon.start = run.time;
      run.hpLow = s.stage.hpLow ?? 1;
      run.levelKills = s.stage.kills;
      run.eliteT = s.stage.eliteT;
      run.nextEvent = s.stage.nextEvent;
      run.bossHpFrac = s.stage.bossHpFrac;
      run.bossMaxHp = s.stage.bossMaxHp ?? 0;
      run.nextBossAt = s.stage.nextBossAt ?? BAL.endlessBossEvery;
      run.revivesUsed = s.stage.revivesUsed ?? 0;
      run.bossElapsed = s.stage.bossElapsed ?? 0;
      if (s.stage.feat) run.feat = { ...s.stage.feat };
      else run.feat.start = run.time; // W starym zapisie brak historii wyczynów sprzed wznowienia.
      run.killTimes = [...(s.stage.killTimes ?? [])];
      run.player.iframes = s.stage.iframes ?? run.player.iframes;
      if (s.stage.mini) {
        const m = s.stage.mini;
        run.minibossT = m.t; run.minibossDone = m.done; run.huntKilled = m.killed; run.huntHpFrac = m.hpFrac; run.huntPaused = m.paused;
      }
      run.eliteKills = s.stage.eliteKills ?? 0;
      run.swordRolled = s.stage.swordRolled ?? false;
      run.levelEventT = s.stage.eventT ?? run.levelEventT;
      if (s.stage.event) {
        run.levelEvent = { ...s.stage.event };
        run.indexEffects();
        run.recomputeStats();
      }
      if (s.stage.buffs) {
        run.buffs = s.stage.buffs.map((b) => ({ ...b, t: b.t ?? Infinity }));
        run.recomputeStats();
      }
      if (s.stage.timers) {
        for (const slot of ['q', 'e', 'dash', 'ult'] as const) {
          const timer = s.stage.timers[slot];
          run.abilities[slot].cd = timer.cd;
          run.abilities[slot].activeT = timer.activeT;
        }
      }
      // startLevel ustawił scenariusz przy zerowym postępie — po przywróceniu postępu jeszcze raz (bez serii uderzeń).
      resetScript(run);
      run.showBanner(`Wznowiono poziom ${s.depth}`);
    }
    // HP z zapisu; rośnie tylko o premie maks. HP, które doszły po zapisie (np. posiłek z obozu wybrany na mapie).
    const maxHp = run.stats.maxHp;
    run.player.hp = Math.min(maxHp, s.hp + Math.max(0, maxHp - (s.maxHp ?? maxHp)));
    run.player.shield = s.shield ?? 0;
    // Sklep przed poziomem, który dopiero się zacznie (zapis między poziomami).
    if (s.shop && !s.inProgress) run.shop = { ...s.shop, items: s.shop.items.map((it) => (known(it) ? it : null)) };
    return run;
  }
}

function newEnemy(): Enemy {
  return {
    _i: -1, uid: 0, def: null!, sprite: '', x: 0, y: 0, kx: 0, ky: 0, hp: 0, maxHp: 0, speed: 0, damage: 0, radius: 4, xp: 0,
    flash: 0, slowT: 0, slowF: 0, stunT: 0, shootT: 0, shootA: 0, age: 0, dead: false, elite: null, boss: false,
    scale: 1, dr: 0, regen: 0, extraRing: false, burstLeft: 0, burstT: 0, touchCd: 0, abilT: 0,
    burnT: 0, burnDps: 0, chill: 0, shockT: 0, poisonT: 0, poisonStacks: 0, poisonUnit: 0, dotT: 0, reactT: 0, brittle: 0, hitStamp: new Int32Array(SLOT_COUNT),
    phase: 0, invuln: 0, actT: 0, dashT: 0, dvx: 0, dvy: 0, z: 0, hidden: false, tx: 0, ty: 0, nextAlt: 0, told: false, sit: 0, summons: 0, traitT: 0, buffT: 0, brandT: 0, brandBoom: false, plague: false, markT: 0, pressT: 0,
  };
}

function newProjectile(): Projectile {
  return {
    _i: -1, x: 0, y: 0, vx: 0, vy: 0, life: 0, damage: 0, radius: 2, pierce: 0, hits: [], sprite: '', src: '',
    kind: 'normal', returning: false, knock: 0, forceCrit: false, t: 0, bounces: 0,
    retarget: 0, split: 0, splitEnd: 0, retMul: 1, blast: 0, drain: 0, dice: 0, sixBlast: false, brand: 0, brandBoom: false,
  };
}

function newBullet(): EnemyBullet {
  return { _i: -1, x: 0, y: 0, vx: 0, vy: 0, life: 0, damage: 0, radius: 2, sprite: 'eb_red', acc: 0, minV: 0, turn: 0, wave: 0, t: 0, src: '' };
}

function newZone(): Zone {
  return {
    _i: -1, kind: 'meteor', x: 0, y: 0, r: 0, angle: 0, len: 0, t: 0, life: 0, delay: 0, damage: 0, tick: 6, phase: 0,
    slot: 0, src: '', slow: 0, knock: 0,
  };
}

function newFx(): Fx {
  return { _i: -1, kind: 'ring', x: 0, y: 0, x2: 0, y2: 0, r: 0, a0: 0, a1: 0, life: 0, max: 0, col: 7, w: 1, sprite: '' };
}
