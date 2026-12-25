import { tr } from '../core/i18n';
import { W, H, type Renderer } from '../core/renderer';
import { C, RAMP } from '../core/palette';
import { drawText, wrapText, textWidth, DESC, descS, descLH, smallS } from '../core/font';
import { hudScale, actionKey, type Action } from '../core/input';
import { sfx } from '../core/audio';
import { heroRecord, type HeroRecord } from '../core/save';
import { drawSprite } from '../gfx/sprites';
import { passiveIcon, PASSIVE_BY_ID } from '../data/passives';
import { CARD_BY_ID } from '../data/cards';
import { BAL } from '../data/balance';
import { Run, HIT_LOG, type Mode, type RunSnapshot } from '../game/run';
import { renderWorld, warmFx } from '../game/render';
import { endSlotRun } from '../game/campaign';
import { mapLog } from '../game/journal';
import { fmt, fmtTime } from '../util/format';
import type { App, Screen } from './app';
import { button, Menu, dim, panel, inside, slot, bar, Scroll, Confirm, drawTip, ring, pill, statTile, tabs, tabRect, sectionTitle, rowBg, tableHead, type Tip } from './widgets';
import { renderHud, messageY, belowHud, hudGap } from './hud';
import { UI, tile } from './theme';
import { drawSkills } from './skills';
import type { AbilitySlot } from '../data/heroes';
import { abilityMaxCd } from '../systems/abilities';
import { offerCount } from '../systems/levelup';
import { LevelUpView } from './levelup';
import { LootView, InventoryView, drawItemSlot, itemTip } from './items';
import { SLOTS, type Item } from '../data/items';
import { CardPickView, rarityColor } from './cards';
import { ShopView } from './shop';
import { SynergyView } from './synergies';
import { BuildView, passiveDesc } from './build';
import { AnvilView } from './anvil';
import { rollShop } from '../data/shop';
import { metaBonus, runEssence, heroMeta, heroTree } from '../data/meta';
import { rollItem } from '../data/items';
import { advanceAct, currentMap, currentNode, isCombat, mapReward, newExpedition, nodeDepth, rollOffer, tierOpen, MAP_RARITY } from '../data/expedition';
import { music } from '../core/music';
import { ExpeditionMapView } from './expedition';
import { Hints, type HintBox } from './hints';
import { HelpScreen } from './help';
import { CodexScreen } from './codex';
import { AUGMENT_BY_ID, augmentWorks } from '../data/augments';
import { MainMenu, HeroSelect, SettingsScreen } from './menus';
import { MetaScreen, affordableUpgrades } from './meta';
import { HERO_BY_ID, resourceDesc } from '../data/heroes';
import { PowerPickView } from './powers';
import { RelicPickView } from './relics';
import { ACHIEVEMENTS } from '../data/achievements';
import { Tutorial } from '../game/tutorial';
import { hasPower, POWER_MAPS, powerId } from '../data/fullpower';
import { FullPowerView } from './fullpower';
import { leadingRoads, roadEssence, roadLevel, roadSigns } from '../data/road';
import { grantUnlocks, grantDiscovery, discoveryCost, discoveryLeft, maxTier, unlocked, type UnlockCtx, type UnlockDef } from '../data/unlocks';
import { heroSkins } from '../data/pacts';
import { FEAT_BY_ID } from '../data/feats';
import { featsOnWin } from '../systems/feats';
import { BESTIARY, BESTIARY_BY_ID, loreBonus, loreMuls } from '../data/bestiary';
import { ENEMIES } from '../data/enemies';
import { BOSS_POWER_BY_ID } from '../data/enemies';
import { WEAPON_BY_ID, WEAPONS, ROLE_BY_SRC, maxLevel } from '../data/weapons';
import { SECRET_BY_ID } from '../data/secrets';

const PEEK_LABELS = ['Build [C]', 'Plecak [I]', 'Synergie [Y]'];

type State = 'play' | 'levelup' | 'cards' | 'power' | 'relic' | 'loot' | 'inventory' | 'shop' | 'anvil' | 'synergies' | 'build' | 'pause' | 'map' | 'end';

/** Krótka blokada wejścia po otwarciu nakładki — żeby wciśnięty akurat klawisz nie wybrał karty. */
const OVERLAY_DELAY = 0.3;
/** Kolejne okno tego samego rodzaju (awanse pod rząd): krócej, ale nie zero — przytrzymany Enter nie wybierze przypadkiem. */
const REPEAT_DELAY = 0.12;
/** Pauza: lewa kolumna z menu (x, szerokość) i drobny tekst podsumowania. */
const PL = 8, PLW = 150;
const PAUSE_TABS = ['Postać', 'Build', 'Umiejętności'];
/** Tor zakładek segmentowych pauzy (x, y, szerokość, wysokość) przy prawej kolumnie zaczynającej się w `px`. */
const PAUSE_TABS_BOX = (px: number): [number, number, number, number] => [px + 6, 11, 246, 18];

/**
 * Ekran rozgrywki: run + nakładki (awans, karta, skrzynia, pauza, ukończenie poziomu, mapa Ekspedycji, koniec runu).
 * Endless: jeden poziom bez końca. Ekspedycja: mapa węzłów (walki, sklepy, kowadła, obozy, skarby) przez 3 akty.
 * Każdy tryb ma własny slot zapisu: wyjście z gry wznawia run, śmierć albo poddanie kasuje slot.
 */
export class GameScreen implements Screen {
  private run: Run;
  private state: State = 'play';
  private levelUp: LevelUpView | null = null;
  private cardPick: CardPickView | null = null;
  private powerPick: PowerPickView | null = null;
  private relicPick: RelicPickView | null = null;
  /** Seria nagród (0.44): ile było w kolejce na początku, ile już otwartych, rodzaj ostatniego okna. */
  private rewardTotal = 0;
  private rewardDone = 0;
  /** Koniec ostatniej serii nagród: nagroda tuż po niej (karta za elitę) dołącza do licznika (REWARD_JOIN). */
  private rewardEnd = { at: -99, total: 0, done: 0 };
  private lastPick: State | null = null;
  /** Plecak przed oknem łupu (nowe przedmioty dla automatycznego ekwipunku). */
  private lootBefore = new Set<Item>();
  private loot: LootView | null = null;
  private inventory: InventoryView | null = null;
  private shop: ShopView | null = null;
  private synergies: SynergyView | null = null;
  private build: BuildView | null = null;
  /** Stan, do którego wraca podgląd broni i pasywek (gra albo pauza). */
  private buildReturn: State = 'pause';
  private synReturn: State = 'pause';
  /** Statystyki diagnostyczne w HUD (F3 / `), nie zapisywane. */
  private diag = false;
  /** Prawa kolumna pauzy: 0 postać (statystyki, bronie), 1 build (pasywki, ekwipunek, karty), 2 umiejętności z opisami. */
  private pausePage = 0;
  private anvil: AnvilView | null = null;
  private map: ExpeditionMapView | null = null;
  /** Stan, do którego wraca kowadło (ekran ukończenia, sklep albo mapa). */
  private anvilReturn: State = 'map';
  /** Stan po zamknięciu sklepu (ekran ukończenia albo mapa) i po nakładkach nagród i pauzie (gra albo mapa). */
  private overlayReturn: State = 'play';
  /** Wczytany zapis między poziomami: run stoi już na następnym poziomie, który jeszcze się nie zaczął. */
  /** Esencja zdobyta w tym runie (ekran końca). */
  private essence = 0;
  /** Stan, do którego wraca ekran ekwipunku (gra albo pauza). */
  private invReturn: State = 'play';
  private toast = '';
  private toastT = 0;
  private delay = 0;
  /** Zegar ekranu (s) i bufor naciśnięć umiejętności: akcja → termin ważności. */
  private clock = 0;
  private castBuf = new Map<Action, number>();
  /**
   * Wybór nagrody (Enter, cyfry) wciśnięty w opóźnieniu nakładki: działa zaraz po nim, zamiast przepaść (playtest 0.62:
   * pierwsze „2” na relikwii zignorowane). Klawisze walki odsiewa wcześniej Input.guardCombat.
   */
  private pickBuf: Action | null = null;
  /** Poddanie: drugie naciśnięcie po chwili (nie podwójne dotknięcie), uzbrojenie wygasa. */
  private confirmQuit = new Confirm();
  private hints: Hints;
  /** Czy ultimate był gotowy w poprzedniej klatce (komunikat „Ultimate ready!” przy zmianie). */
  private ultReady = false;
  /** Odblokowania zdobyte w tym runie (banery po kolei, lista na ekranie końca) i licznik bossów do wykrycia nowego. */
  private unlockQueue: UnlockDef[] = [];
  /** Zdobyta właśnie Pełnia mocy: ekran nagrody nad mapą. */
  private fullPower: FullPowerView | null = null;
  private unlockedRun: UnlockDef[] = [];
  /** Lista odblokowań nad panelem końca ucięta do END_UNLOCK_LINES linii (pełna w zakładce Highlights). */
  private unlockedCut = false;
  private bossSeen = 0;
  private pauseScroll = new Scroll();
  /** Przewijanie zakładek ekranu końca (wyróżnienia, obrażenia, build), zerowane przy zmianie zakładki. */
  private endScroll = new Scroll();
  /** Zakładka Build ekranu końca: opis rzeczy pod kursorem (rysowany na końcu, nad menu) i jej prostokąt. */
  private endTip: [Tip, number, number, number, number] | undefined;
  private pauseMenu: Menu;
  private endMenu: Menu;
  /** Zakładka ekranu końca: obrażenia, wykres DPS, karta buildu. */
  private endPage = 0;
  /** Chwila otwarcia ekranu końca (this.clock): do END_GUARD s strzałki / WASD z walki nie przestawiają menu ani zakładek. */
  private endAt = 0;
  /** Rekordy bohatera sprzed runu (do „pobitych rekordów” w podsumowaniu). */
  private recStart: HeroRecord;

  /** Samouczek (game/tutorial.ts): bez zapisu, rekordów, esencji i odblokowań; gracz nie może zginąć. */
  private readonly tut: Tutorial | null;
  /** Przycisk podsumowania samouczka (ustawiany przy rysowaniu). */
  private tutBtn: [number, number, number, number] = [-99, -99, 0, 0];

  constructor(private readonly app: App, private readonly heroId: string, private readonly mode: Mode, snapshot?: RunSnapshot, tutorial = false) {
    this.run = snapshot ? Run.fromSnapshot(snapshot) : new Run(heroId, mode, 1, true, !!app.save.altUlt?.[heroId]);
    this.tut = tutorial ? new Tutorial() : null;
    this.run.scripted = tutorial;
    // Nowy run: pakty ryzyka wybrane przed startem (ui/pacts.ts) obowiązują do jego końca.
    if (!snapshot && !tutorial && unlocked(app.save, 'pacts')) this.run.pacts = { ...app.save.pacts.chosen };
    this.run.unlocked = new Set(app.save.achievements);
    this.run.content = new Set(app.save.unlocks);
    // Skórka za odznakę Paktu (tylko jeśli nadal zdobyta).
    const skin = app.save.skins[heroId] ?? '';
    this.run.skin = heroSkins(app.save.pacts.best[heroId] ?? 0).some((b) => b.id === skin) ? skin : '';
    this.run.lore = loreMuls(app.save.bestiary);
    this.bossSeen = this.run.bossKills;
    this.recStart = { ...heroRecord(app.save, heroId) };
    this.hints = new Hints(app.save, () => app.persist());
    this.run.cardBans = new Set(app.save.collection.banned);
    this.run.knownCards = new Set(app.save.collection.seen);
    // Rozwój bohatera działa w obu trybach (Ekspedycja i Endless).
    this.run.applyMeta(metaBonus(heroMeta(app.save.meta, heroId), heroTree(heroId)), !snapshot);
    warmFx();
    this.pauseMenu = tutorial ? new Menu([
      { label: () => 'Wznów', act: () => (this.state = this.overlayReturn) },
      { label: () => 'Ustawienia', act: () => app.go(new SettingsScreen(app, this)) },
      { label: () => 'Skip tutorial', act: () => this.endTutorial(true) },
    ], PL + PLW / 2, 51, PLW - 16, 20) : new Menu([
      { label: () => 'Wznów', act: () => (this.state = this.overlayReturn) },
      { label: () => 'Ekwipunek', act: () => this.openInventory('pause') },
      { label: () => 'Bronie i pasywki [C]', act: () => this.openBuild('pause') },
      { label: () => 'Synergie', act: () => this.openSynergies('pause') },
      { label: () => 'Evolution book', act: () => app.go(new CodexScreen(app, this)) },
      { label: () => 'Pomoc', act: () => app.go(new HelpScreen(app, this)) },
      { label: () => 'Ustawienia', act: () => app.go(new SettingsScreen(app, this)) },
      { label: () => 'Zapisz i wyjdź', act: () => { if (this.saveSlot(this.overlayReturn === 'play')) app.go(new MainMenu(app)); } },
      {
        // Poddanie z potwierdzeniem: przepada cały run.
        label: () => (this.confirmQuit.armed ? 'Na pewno? Run przepadnie' : 'Poddaj run'),
        act: () => {
          if (!this.confirmQuit.press()) return;
          this.onRunOver();
        },
      },
    ], PL + PLW / 2, 51, PLW - 16, 20);
    // Każda inna pozycja pauzy (też „Wznów”) rozbraja potwierdzenie poddania.
    for (const it of this.pauseMenu.items.slice(0, -1)) {
      const act = it.act;
      it.act = () => { this.confirmQuit.reset(); act?.(); };
    }
    this.endMenu = new Menu([
      { label: () => this.progressLabel(), act: () => app.go(new MetaScreen(app, new MainMenu(app), heroId)) },
      { label: () => (mode === 'expedition' ? 'Nowa ekspedycja' : 'New Endless run'), act: () => app.go(new HeroSelect(app, mode)) },
      { label: () => 'Menu główne', act: () => app.go(new MainMenu(app)) },
    ], W / 2, END_BOTTOM + 4, 400, 24);
    this.endMenu.boxed = this.endMenu.pairs = true;
    if (mode === 'expedition' && !snapshot) {
      // Pierwsza wyprawa bohatera na Zwykłej, bez Udręki (playtest 0.63: świeży Takezo dostawał Magiczną zapamiętaną z runu Kestry).
      const seen = heroRecord(app.save, heroId).bestExpedition > 0;
      this.run.expedition = newExpedition(seen ? app.save.exTier : 0, maxTier(app.save), !unlocked(app.save, 'forge'));
      this.run.expedition.tormentMax = app.save.tormentMax ?? 0;
      this.run.expedition.power = hasPower(app.save, heroId);
      this.run.expedition.torment = seen ? Math.min(app.save.exTorment ?? 0, this.run.expedition.tormentMax) : 0;
      this.openMap();
    } else if (mode === 'expedition' && !snapshot!.inProgress) {
      // Zapis z mapy: sklep albo kowadło, przy którym gracz wyszedł, albo mapa.
      if (this.run.shop) this.openShop();
      else if (this.run.expedition?.atAnvil) this.openAnvil('map');
      else this.openMap();
    } else {
      this.saveSlot(true);
    }
  }

  /**
   * Zapis slotu trybu. `inProgress` = trwa poziom (wznowienie od zapisanego postępu); inaczej Ekspedycja zapisuje pozycję na mapie.
   */
  private saveSlot(inProgress: boolean): boolean {
    if (this.tut) return true;
    const run = this.run;
    this.syncCollection();
    this.app.save.slots[this.mode] = run.toSnapshot(run.depth, inProgress);
    return this.app.persist();
  }

  /** Przenosi karty zobaczone i wybrane w runie do kolekcji (zapisuje się przy najbliższym persist). */
  private syncCollection(): void {
    const log = this.run.drainCardLog();
    const col = this.app.save.collection;
    for (const id of log.seen) if (!col.seen.includes(id)) col.seen.push(id);
    for (const id of log.picked) col.picks[id] = (col.picks[id] ?? 0) + 1;
    for (const id of this.run.uniquesFound) if (!col.uniques.includes(id)) col.uniques.push(id);
    this.run.uniquesFound.clear();
    for (const id of this.run.secretsFound) if (!col.secrets.includes(id)) col.secrets.push(id);
    this.run.secretsFound.clear();
    // Bestiariusz: zabójstwa per wróg; po przekroczeniu progu bonus działa od razu.
    const best = this.app.save.bestiary, run = this.run;
    for (const [id, n] of Object.entries(run.killsById)) {
      const b = BESTIARY_BY_ID[id], before = best[id] ?? 0;
      best[id] = before + n;
      if (b && loreBonus(b, best[id]) > loreBonus(b, before)) {
        run.lore[id] = 1 + loreBonus(b, best[id]);
        this.showToast(`Bestiariusz: +${Math.round(loreBonus(b, best[id]) * 100)}% obrażeń przeciw ${b.id === 'boss' ? 'bossom' : 'temu wrogowi'}`);
      }
    }
    run.killsById = {};
    // Samouczek nie daje wyczynów ani osiągnięć (te odblokowują bohaterów).
    if (this.tut) { run.featsNew = []; return; }
    // Wyczyny: liczniki w zapisie.
    for (const id of run.featsNew) this.app.save.feats[id] = (this.app.save.feats[id] ?? 0) + 1;
    run.featsNew = [];
    // Osiągnięcia: odblokowują karty w ofertach od razu, także w tym runie.
    const got = this.app.save.achievements;
    for (const a of ACHIEVEMENTS) {
      if (got.includes(a.id) || !a.check(run, this.app.save)) continue;
      got.push(a.id);
      run.unlocked.add(a.id);
      run.showBanner(`Osiągnięcie: ${a.name}!`);
      this.showToast(`Nowa karta w ofertach: ${CARD_BY_ID[a.card].name}`);
      sfx.play('levelup');
    }
  }

  private updateRecords(): void {
    const run = this.run;
    this.syncCollection();
    const rec = heroRecord(this.app.save, this.heroId);
    rec.bestTime = Math.max(rec.bestTime, run.totalTime);
    rec.bestKills = Math.max(rec.bestKills, run.kills);
    rec.bestLevel = Math.max(rec.bestLevel, run.level);
    // Odznaki Paktu: najwyższy poziom Paktu, z którym bohater pokonał bossa.
    const pacts = this.app.save.pacts.best;
    if (run.bossKills > 0 && !run.easy) pacts[this.heroId] = Math.max(pacts[this.heroId] ?? 0, run.pactLevel);
    rec.bestDps = Math.max(rec.bestDps ?? 0, ...run.dpsLog, 0);
    rec.bestCombo = Math.max(rec.bestCombo ?? 0, run.bestCombo);
    rec.bestStreak = Math.max(rec.bestStreak ?? 0, run.bestStreak);
    if (this.mode === 'endless') rec.bestEndless = Math.max(rec.bestEndless, run.totalTime);
    else rec.bestExpedition = Math.max(rec.bestExpedition, run.expedition!.cleared);
  }

  /**
   * Esencja za zakończony run (Rozwój bohatera) — dodawana do zapisu, pokazywana na ekranie końca. Endless daje mniej niż
   * Ekspedycja (BAL.meta.endlessEssenceMul), zależnie od czasu przetrwania, głębi, zabójstw i poziomu postaci.
   */
  private awardEssence(mul = 1): void {
    const h = heroMeta(this.app.save.meta, this.heroId);
    const ex = this.run.expedition;
    if (this.mode === 'endless') mul *= BAL.meta.endlessEssenceMul;
    // Modyfikatory ukończonych map podnoszą esencję (BAL.expedition.rewardEssence na punkt nagrody).
    const mapMul = (1 + (ex?.bonus ?? 0) * BAL.expedition.rewardEssence / 100) * (1 + (ex?.torment ?? 0) * BAL.torment.essence);
    this.essence = runEssence(this.run, ex?.cleared ?? 0, this.run.essenceMul * mul * mapMul);
    h.essence += this.essence;
    h.total += this.essence;
  }

  /** Śmierć albo poddanie: slot trybu czyszczony. Esencja zostaje. */
  private onRunOver(): void {
    this.suggestEasy();
    this.updateRecords();
    this.unlock({});
    this.discover();
    this.awardEssence();
    this.endSlot();
    this.app.persist();
    this.state = 'end';
    this.delay = END_DELAY;
    this.endAt = this.clock;
  }

  /** Wczesne porażki pod rząd (playtest): po dwóch ekran końca proponuje tryb łatwy jednym przyciskiem. */
  private suggestEasy(): void {
    const run = this.run, save = this.app.save, ex = run.expedition;
    if (this.tut || save.settings.easy) return;
    const early = run.outcome === 'dead' && (ex ? ex.act === 1 : run.depth <= 1 && run.totalTime < 240);
    save.earlyDeaths = early ? (save.earlyDeaths ?? 0) + 1 : 0;
    if ((save.earlyDeaths ?? 0) < 2) return;
    this.endMenu.items.unshift({
      label: () => (save.settings.easy ? 'Easy mode on' : 'Too hard? Turn on Easy mode'),
      act: () => {
        if (save.settings.easy) return;
        save.settings.easy = true;
        save.earlyDeaths = 0;
        this.app.persist();
        this.showToast('Easy mode on: weaker enemies (Settings to change)');
        sfx.play('levelup');
      },
    });
    // Na górze, ale nie domyślnie: jedno przypadkowe potwierdzenie nie zmienia trwale ustawień.
    this.endMenu.sel = 1;
  }

  private endSlot(won = false): void {
    const run = this.run;
    endSlotRun(this.app.save, this.mode, run.toSnapshot(run.depth, true), run.outcome === 'dead' ? 'dead' : won ? 'won' : 'quit', run.killedBy);
  }

  /** Poziom (mapa) Ekspedycji ukończony: powrót na mapę (po bossie: następny akt albo koniec wyprawy). Endless nie kończy poziomów. */
  private onLevelCleared(): void {
    const run = this.run;
    if (this.mode === 'expedition') {
      const ex = run.expedition!, m = currentMap(ex)!;
      ex.cleared++;
      (ex.log ??= []).push(mapLog(ex, run.time, run.hpLow));
      ex.bonus += mapReward(m);
      if (m.kind === 'secret' && !ex.voidKey) { ex.voidKey = true; this.showToast('Klucz Pustki! Po ostatnim akcie otworzy się akt 4'); }
      // Błogosławieństwo liczy każdą mapę z walką (także loch); bonusu obozu loch nie używa ani nie zużywa.
      if (ex.blessing && --ex.blessing.maps <= 0) ex.blessing = null;
      if (m.kind !== 'dungeon') ex.camp = null;
      const trail = roadLevel(ex, 'trail');
      if (trail) run.rerolls += BAL.road.trail.rerolls[trail - 1];
      this.updateRecords();
      // Rampa aktów 1-2 (BAL.expedition.ramp.heal, heal2): na niskich poziomach map część życia po każdej mapie.
      const R = BAL.expedition.ramp, heal = !ex.torment && m.kind !== 'boss' ? (ex.act === 1 ? R.heal : ex.act === 2 ? R.heal2 : [])[ex.tier ?? 0] ?? 0 : 0;
      if (heal) run.heal(run.stats.maxHp * heal);
      if (m.kind === 'boss') {
        featsOnWin(run);
        this.unlock({ boss: true, acts: ex.act });
        // Znaki drogi liczone przed zmianą aktu (nowy akt zaczyna z pustą ścieżką).
        const road = leadingRoads(roadSigns(ex));
        if (!advanceAct(ex)) { this.onExpeditionWon(); return; }
        ex.offer = { kind: 'road', ids: road.ids, signs: road.best };
        run.heal(run.stats.maxHp * BAL.levelClearHeal);
        this.showToast(`${ex.act > BAL.expedition.acts ? 'Sekretny akt 4: Pustka' : `Akt ${ex.act}`}! +${Math.round(BAL.levelClearHeal * 100)}% HP`);
      }
      this.openMap();
      this.openPending();
      return;
    }
  }

  /** Ostatni boss pokonany: wyprawa ukończona — rekord, więcej esencji, slot czyszczony. */
  private onExpeditionWon(): void {
    heroRecord(this.app.save, this.heroId).expeditionWins++;
    // Udręka: wygrana na Koszmarze (najwyższy poziom map) albo na Udręce N odblokowuje następny poziom.
    const ex0 = this.run.expedition!, s0 = this.app.save;
    if ((ex0.tier ?? 0) >= MAP_RARITY.length - 1 || (ex0.torment ?? 0) > 0) {
      const next = Math.min(BAL.torment.max, (ex0.torment ?? 0) + 1);
      if (next > (s0.tormentMax ?? 0)) {
        s0.tormentMax = next;
        const u: UnlockDef = { id: `torment${next}`, name: `${tr('Torment')} ${next}`, how: '', hint: 'A harder Expedition level is open: press T on the map before the first fight.', check: () => true };
        this.unlockQueue.push(u);
        this.unlockedRun.push(u);
      }
    }
    this.unlock({ boss: true, acts: this.run.expedition!.act, won: true });
    this.discover(true);
    const X = BAL.expedition;
    this.awardEssence(X.winEssenceMul * roadEssence(this.run.expedition!) * (this.run.expedition!.act > X.acts ? X.voidEssenceMul : 1));
    this.endSlot(true);
    this.app.persist();
    this.state = 'end';
    this.delay = END_DELAY;
    this.endAt = this.clock;
  }

  private showToast(text: string, t = 2.5): void {
    this.toast = text;
    this.toastT = t;
  }

  /** Nowe odblokowania (data/unlocks.ts): zapis, komunikat w menu głównym, banery w grze po kolei. */
  private unlock(c: Partial<UnlockCtx>): void {
    const s = this.app.save, ex = this.run.expedition;
    if (this.tut) return;
    const fresh = grantUnlocks(s, { boss: false, acts: 0, won: false, tier: ex?.tier ?? 0, run: this.run, ...c });
    this.announce(fresh);
  }

  /**
   * Koniec runu (śmierć, poddanie, wygrana): punkty odkryć (BAL.discovery) — każdy run przybliża następną zablokowaną
   * zawartość, nawet bez spełnienia jej warunku.
   */
  private discover(won = false): void {
    if (this.tut) return;
    const D = BAL.discovery, ex = this.run.expedition;
    const acts = ex ? ex.act - (won ? 0 : 1) : 0;
    const pts = D.run + D.act * acts + (this.mode === 'endless' ? Math.floor(this.run.totalTime / 60 / D.endlessMin) : 0);
    this.announce(grantDiscovery(this.app.save, pts));
  }

  /** Nowe odblokowania: zawartość runu od razu, zapis, komunikat w menu głównym, banery w grze po kolei. */
  private announce(fresh: UnlockDef[]): void {
    const s = this.app.save, ex = this.run.expedition;
    this.run.content = new Set(s.unlocks);
    if (!fresh.length) return;
    const last = fresh[fresh.length - 1];
    s.notice = `Unlocked: ${last.name}. ${last.hint}`;
    this.app.persist();
    // Pełnia mocy ma własny ekran nagrody zamiast banera.
    const id = powerId(this.heroId);
    if (fresh.some((u) => u.id === id)) this.fullPower = new FullPowerView(this.run.hero, this.run.heroSprite);
    this.unlockQueue.push(...fresh.filter((u) => u.id !== id));
    this.unlockedRun.push(...fresh);
    // Trwająca wyprawa korzysta od razu (kowadła od następnego aktu, trudność od teraz).
    if (ex) { ex.maxTier = maxTier(s); ex.noForge = !unlocked(s, 'forge'); ex.tormentMax = s.tormentMax ?? 0; }
  }

  /** Samouczek: krok po kroku; gracz nie ginie (wskrzeszenie z pełnym życiem); na końcu Enter / przycisk → pierwsza Ekspedycja. */
  private updateTutorial(dt: number): void {
    const run = this.run, tut = this.tut!, inp = this.app.input;
    if (run.outcome === 'dead') { run.outcome = 'none'; run.player.hp = run.stats.maxHp; run.player.iframes = 2; }
    tut.update(run, dt);
    // Kliknięcie tylko w przycisk i dopiero po chwili: kciuk, który jeszcze steruje, zamykał podsumowanie nieprzeczytane.
    if (tut.summary && tut.t > 2 && (inp.pressed('confirm') || (inp.pressed('click') && inside(inp.mouse.x, inp.mouse.y, ...this.tutBtn)))) this.endTutorial();
  }

  /** Panel samouczka pod licznikiem czasu: krok, tytuł, opis dla urządzenia gracza; na końcu przejście dalej. */
  private renderTutorial(): void {
    const r = this.app.r, g = r.g, tut = this.tut!, { title, body } = tut.text(this.app.input), touch = this.app.input.lastDevice === 'touch';
    if (tut.finished && !tut.summary) return;
    // Większy HUD: panel w wolnym pasie między blokami w górnych rogach (karta bohatera, kolumna przycisków dotykowych);
    // gdy pas jest za wąski, pod blokami (ui/hud.ts hudGap, belowHud).
    let w = 220, x = W / 2 - w / 2, y = 44;
    const [gl, gr] = hudGap(y), fit = Math.min(w, gr - gl - 2 * UI.gap), big = hudScale() > 1;
    if (big && fit >= 160) { w = fit; x = Math.max(gl + UI.gap, Math.min(W / 2 - w / 2, gr - UI.gap - w)); }
    const lines = wrapText(body, w - 16), h = 22 + lines.length * 11 + (tut.finished ? 30 : 0);
    if (big && fit < 160) y = belowHud(x, x + w, y, h + 10);
    panel(r, x, y, w, h);
    drawText(g, title, x + 8, y + 5, C.yellow, { shadow: C.black });
    drawText(g, tut.finished ? '' : `${Math.min(tut.step + 1, tut.total)}/${tut.total}`, x + w - 8, y + 6, C.lavender, { align: 'right', scale: smallS() });
    lines.forEach((l, i) => drawText(g, l, x + 8, y + 18 + i * 11, C.white));
    if (tut.finished) {
      this.tutBtn = [x + 16, y + h - 30, w - 32, 24];
      button(r, ...this.tutBtn, this.app.save.slots.expedition ? 'Continue [Enter]' : 'Choose a hero [Enter]', { active: true });
    } else drawText(g, touch ? 'Pause (top right): skip tutorial' : 'Esc: pause (skip tutorial)', x + w - 8, y + h + 2, C.lavender, { align: 'right', scale: smallS() });
  }

  /**
   * Koniec albo pominięcie samouczka. Ukończony: od razu wybór bohatera pierwszej Ekspedycji; gdy gracz ma już zapisaną wyprawę
   * (samouczek powtarzany z menu), menu główne, żeby jej nie nadpisał. Pominięty: menu z informacją, gdzie wyłączyć podpowiedzi.
   */
  private endTutorial(skipped = false): void {
    const { app } = this;
    app.save.tutorialDone = true;
    if (skipped) app.save.notice ||= 'Tutorial skipped. Start an Expedition. Hints for new mechanics can be turned off in Settings > General.';
    app.persist();
    app.go(skipped || app.save.slots.expedition ? new MainMenu(app) : new HeroSelect(app, 'expedition', true));
  }

  /** Kolejny baner odblokowania, gdy poprzedni komunikat zniknął. */
  private showUnlocks(): void {
    if (!this.unlockQueue.length || this.toastT > 0) return;
    const u = this.unlockQueue.shift()!;
    this.run.showBanner(`Unlocked: ${u.name}`);
    this.showToast(`Unlocked: ${u.name}. ${u.hint}`, 4);
    sfx.play('levelup');
  }

  /** Mapa Ekspedycji między węzłami (zapis pozycji). */
  private openMap(): void {
    this.hints.show('map');
    if (this.run.expedition!.path.length > 1) this.hints.show('road');
    // Trudność: dopiero gdy jest co wybrać (drugi poziom odblokowany), bo na pierwszej wyprawie trzy z czterech są zamknięte.
    if (tierOpen(this.run.expedition!) && (this.run.expedition!.maxTier ?? 3) > 0) this.hints.show('tiers');
    this.map ??= new ExpeditionMapView(this.run, (t) => { this.app.save.exTier = t; this.app.persist(); }, (n) => { this.app.save.exTorment = n; this.app.persist(); }, (text) => { if (text) this.showToast(text); this.saveSlot(false); },
      !this.run.expedition!.power && !hasPower(this.app.save, this.heroId));
    this.overlayReturn = 'map';
    this.state = 'map';
    this.delay = 0.1;
    this.saveSlot(false);
  }

  /** Wybór węzła na mapie: walka zaczyna poziom, reszta działa od razu (węzeł liczy się jako ukończony). */
  private enterNode(lane: number): void {
    const run = this.run, ex = run.expedition!, X = BAL.expedition;
    ex.path.push(lane);
    const kind = currentNode(ex)!;
    sfx.play('select');
    if (isCombat(kind)) {
      run.startLevel(nodeDepth(ex));
      this.overlayReturn = 'play';
      this.state = 'play';
      this.saveSlot(true);
      sfx.play('levelup');
      return;
    }
    run.depth = nodeDepth(ex);
    ex.cleared++;
    switch (kind) {
      case 'treasure':
        run.pendingLoot.push({ source: 'boss', item: rollItem(run.depth, 'boss', run.luck() + X.treasureLuck), title: 'Treasure!' });
        this.saveSlot(false);
        this.openPending();
        break;
      case 'shop':
        run.shop = rollShop(run, run.depth);
        this.saveSlot(false);
        this.openShop();
        break;
      case 'anvil':
        run.shards += X.anvilShards * ex.act;
        run.mats.stone += BAL.forge.anvilStones * ex.act;
        run.mats.ore += BAL.forge.anvilOre * ex.act;
        ex.atAnvil = true;
        this.saveSlot(false);
        this.openAnvil('map');
        break;
      case 'rest':
        run.heal(run.stats.maxHp * X.restHeal);
        run.addBonus('maxHp', X.restMaxHp);
        ex.offer = rollOffer('rest', run.relic('pilgrim') ? 3 : 2);
        this.saveSlot(false);
        break;
      case 'shrine':
        ex.offer = rollOffer('shrine', run.relic('pilgrim') ? 3 : 2);
        this.saveSlot(false);
        break;
    }
  }

  private openAnvil(from: State): void {
    this.hints.show('anvil');
    this.anvil = new AnvilView(this.run, () => this.saveSlot(false));
    this.anvilReturn = from;
    this.state = 'anvil';
    this.delay = 0.1;
  }

  private openShop(): void {
    this.hints.show('shop');
    this.shop = new ShopView(this.run, () => this.saveSlot(false));
    this.state = 'shop';
    this.delay = 0.1;
  }

  /** Podgląd broni i pasywek (ewolucje, fuzje) z gry albo z pauzy. */
  private openBuild(from: State): void {
    this.build = new BuildView(this.run);
    this.buildReturn = from;
    this.state = 'build';
    this.delay = 0.1;
  }

  private openSynergies(from: State): void {
    this.synergies = new SynergyView(this.run);
    this.synReturn = from;
    this.state = 'synergies';
    this.delay = 0.1;
  }

  /**
   * Podgląd przy wyborze (awans, karty, moc, relikwia, łup): C = build (bronie, pasywki, fuzje), I/Tab = plecak,
   * Y = synergie — klawiszem albo klikiem w przyciski pod ofertą; po zamknięciu wraca do tego samego wyboru.
   */
  private peekFromPick(): boolean {
    const inp = this.app.input, m = inp.mouse, from = this.state;
    const hit = (i: number) => inp.pressed('click') && inside(m.x, m.y, ...this.peekBtn(i));
    if (inp.pressed('build') || hit(0)) { this.openBuild(from); return true; }
    if (inp.pressed('inventory') || hit(1)) { this.openInventory(from); return true; }
    if (inp.pressed('synergies') || hit(2)) { this.openSynergies(from); return true; }
    return false;
  }

  private peekBtn(i: number): [number, number, number, number] {
    return [4 + i * 74, H - 20, 72, 18];
  }

  private renderPeekBar(r: Renderer): void {
    PEEK_LABELS.forEach((l, i) => button(r, ...this.peekBtn(i), l, { scale: 0.9 }));
  }

  private openPause(): void {
    this.state = 'pause';
    this.pauseMenu.sel = 0;
    this.confirmQuit.reset();
  }

  private openInventory(from: State): void {
    this.inventory = new InventoryView(this.run);
    this.invReturn = from;
    this.state = 'inventory';
    this.delay = 0.1;
  }

  /** Podpowiedzi i komunikaty zależne od sytuacji w grze (każda podpowiedź raz; skan wrogów co pół sekundy). */
  private gameplayHints(): void {
    if (this.tut) return;
    const run = this.run, h = this.hints;
    if (run.time > 0.5) h.show('move');
    if (run.time > 4 && run.gems.count > 0) h.show('gems');
    if (run.time > 12) h.show('abilities');
    if (run.player.hp < run.stats.maxHp && run.hurtFx > 0) h.show('hurt');
    if (run.boss) h.show('boss');
    if (run.reactions > 0) h.show('reaction');
    if (run.closeAt >= 0) h.show('close');
    if (run.time > 20) h.show('resource');
    if (run.time > 30 && run.terrain.some((t) => (t.x - run.player.x) ** 2 + (t.y - run.player.y) ** 2 < 120 * 120)) h.show('terrain');
    if (run.task) h.show('task');
    if (run.secretsFound.size || run.mapObjects.some((o) => o.kind === 'fountain' || o.kind === 'rune' || o.kind === 'mushroom')) h.show('secret');
    const ready = run.ultCharge >= run.ultNeed() && run.abilities.ult.activeT <= 0;
    if (ready && !this.ultReady) { run.showBanner('Ultimate ready!'); sfx.play('levelup'); h.show('ult'); }
    this.ultReady = ready;
    if (run.step % 30 !== 0) return;
    if (run.pickups.items.some((p) => p.kind === 'chest')) h.show('chest');
    if (run.enemies.items.some((e) => !e.dead && e.elite)) h.show('elite');
    if (Object.values(run.synTiers).some((t) => (t ?? 0) > 0)) h.show('synergy');
  }

  /** Otwiera nakładkę dla zaległych nagród: łup → awans → karta → moc bossa. */
  /**
   * Następna nagroda w kolejce (0.44, playtest 2): najpierw najważniejsze decyzje — relikwia, moc bossa, karty — potem awanse,
   * łup na końcu. Przy ≥3 nagrodach naraz (np. po bossie) licznik „Rewards 4/14” u góry; kolejne okno tego samego rodzaju
   * (np. awanse pod rząd) otwiera się szybciej.
   */
  private openPending(): boolean {
    const run = this.run;
    this.batchLoot();
    const left = run.pendingLoot.length + run.pendingLevels + run.pendingCards.length + run.pendingPowers + run.pendingRelics;
    if (!left) {
      if (this.rewardTotal) this.rewardEnd = { at: this.clock, total: this.rewardTotal, done: this.rewardDone };
      this.rewardTotal = 0; this.rewardDone = 0; this.lastPick = null;
      // Koniec serii nagród na mapie (skarb, bonus mapy, auto-ekwipunek): zapis — łup w kolejce nie wchodzi do zapisu slotu.
      if (this.overlayReturn === 'map' && this.state === 'map') this.saveSlot(false);
      return false;
    }
    const E = this.rewardEnd;
    if (!this.rewardTotal && this.clock - E.at < REWARD_JOIN) { this.rewardDone = E.done + 1; this.rewardTotal = Math.max(E.total, this.rewardDone + left); }
    else if (!this.rewardTotal) { this.rewardDone = 0; this.rewardTotal = left >= 3 ? left : 0; }
    // Nagrody dokładane w trakcie serii (np. karta za elitę) powiększają licznik (0.63, playtest: „Rewards 3/3”, potem jeszcze jedna).
    else { this.rewardDone++; this.rewardTotal = Math.max(this.rewardTotal, this.rewardDone + left); }
    if (run.pendingRelics > 0) {
      run.pendingRelics--;
      this.relicPick = new RelicPickView(run);
      this.state = 'relic';
    } else if (run.pendingPowers > 0) {
      run.pendingPowers--;
      this.powerPick = new PowerPickView(run);
      this.state = 'power';
      this.hints.show('power');
    } else if (run.pendingCards.length > 0) {
      this.cardPick = new CardPickView(run, run.pendingCards.shift()!);
      this.state = 'cards';
      this.hints.show('cards');
    } else if (run.pendingLevels > 0) {
      this.levelUp = new LevelUpView(run);
      this.state = 'levelup';
      this.hints.show('levelup');
      if (this.levelUp.options.some((o) => o.kind === 'augment')) this.hints.show('augment');
      if (this.levelUp.options.some((o) => o.kind === 'fusion')) this.hints.show('fusion');
    } else {
      this.lootBefore = new Set(run.bag);
      this.loot = new LootView(run, run.pendingLoot.shift()!);
      this.state = 'loot';
      this.hints.show('loot');
      if (this.loot.item.unique) this.hints.show('unique');
    }
    this.delay = this.state === this.lastPick ? REPEAT_DELAY : OVERLAY_DELAY;
    this.lastPick = this.state;
    return true;
  }

  /** Run.autoEquip dla nowego łupu; zwraca komunikat o zamianie („Equipped: X (instead of Y) +1”) albo ''. */
  private autoEquipNote(fresh: Item[]): string {
    const sw = this.run.autoEquip(fresh);
    if (!sw.length) return '';
    this.hints.show('gear');
    return `${tr('Equipped')}: ${tr(sw[0].item.name)}${sw[0].old ? ` (${tr('instead of')} ${tr(sw[0].old.name)})` : ''}${sw.length > 1 ? ` +${sw.length - 1}` : ''}`;
  }

  /**
   * Mniej okien łupu przy auto-ekwipunku (Ustawienia): zwykłe i magiczne przedmioty bez unikatu i super-bonusu od razu do
   * plecaka (pełny plecak: rozłożone jak „Wszystko do plecaka”), potem jeden autoEquip i jeden komunikat. Rzadkie i lepsze,
   * unikaty i super dalej w osobnym oknie. Wołane na początku openPending, zanim seria policzy nagrody, więc licznik
   * „Rewards X/Y” ich nie liczy. Samouczek: bez tego (krok „Loot” uczy okna łupu).
   */
  private batchLoot(): void {
    const run = this.run;
    if (!this.app.save.settings.autoEquip || this.tut) return;
    const quick = (it: Item) => it.rarity < 2 && !it.unique && !it.super;
    const items = run.pendingLoot.filter((l) => quick(l.item)).map((l) => l.item);
    if (!items.length) return;
    run.pendingLoot = run.pendingLoot.filter((l) => !quick(l.item));
    const fresh: Item[] = [];
    let gold = 0;
    for (const it of items) {
      if (run.bag.length < BAL.bagSize) { run.stash(it); fresh.push(it); } else gold += run.salvage(it);
    }
    const parts: string[] = [];
    if (fresh.length) parts.push(tr(fresh.length === 1 ? '+1 item to backpack' : `+${fresh.length} items to backpack`));
    if (gold > 0) parts.push(tr(`salvaged: +${fmt(gold)} gold`));
    const swap = fresh.length ? this.autoEquipNote(fresh) : '';
    if (swap) parts.push(swap);
    sfx.play('chest');
    this.showToast(parts.join(', '));
  }

  /** Zapamiętuje naciśnięcia Q/E/uniku/R, które inaczej zginęłyby w endStep (symulacja stoi). */
  private bufferCasts(): void {
    const inp = this.app.input;
    for (const k of CAST_KEYS) if (inp.pressed(k)) this.castBuf.set(k, this.clock + CAST_BUFFER);
  }

  /** Licznik serii nagród nad nakładką („Rewards 4/14”). */
  private renderRewardCounter(r: Renderer): void {
    if (!this.rewardTotal) return;
    const t = `${tr('Rewards')} ${Math.min(this.rewardTotal, this.rewardDone + 1)}/${this.rewardTotal}`;
    drawText(r.g, t, W - 6, 3, C.gold, { align: 'right', outline: C.black, scale: smallS() });
  }

  update(dt: number): void {
    const inp = this.app.input;
    const run = this.run;
    const set = this.app.save.settings;
    this.syncCollection();
    // Dotyk: joystick i przyciski tylko w trakcie rozgrywki (w nakładkach dotyk = klik).
    // Koniec samouczka: bez joysticka, dotyk = klik w przycisk podsumowania.
    inp.touchControls = this.state === 'play' && !this.tut?.finished;
    if (!inp.touchControls) inp.stick = null;
    run.shakeEnabled = set.shake;
    run.aimMode = set.aim;
    run.damageNumbers = set.damageNumbers;
    run.healNumbers = set.healNumbers;
    run.lowFx = true; // pełne efekty (poświaty, cienie, winieta) wyłączone na stałe od 0.30.1
    run.playerFx = set.playerFx;
    run.elemShapes = set.elemShapes;
    run.bgDim = set.bgDim;
    run.bulletOutline = set.bulletOutline;
    run.playerMarker = set.playerMarker;
    run.reduceFlash = set.reduceFlash;
    if (run.easy !== set.easy) { run.easy = set.easy; run.onBuildChanged(); }
    // Statystyki diagnostyczne (F3 / `): tylko na czas sesji; klawisze testowe nadal wymagają trybu debug w Ustawieniach.
    // Wersja wydawana (__DEV_TOOLS__ = false) nie ma żadnego z nich.
    if (__DEV_TOOLS__ && inp.pressed('debug')) this.diag = !this.diag;
    // Wybór obozu / kapliczki zajmuje panel szczegółów, w którym na mapie stoi ramka podpowiedzi: podpowiedzi czekają.
    this.hints.update(dt, this.state === 'map' && run.expedition?.offer ? 'map_offer' : this.state);
    // Mapa: ramka podpowiedzi leży na dalszych węzłach, więc gaśnie, gdy gracz zaczyna wybierać (playtest 0.62).
    if (this.state === 'map' && inp.anyPressed()) this.hints.dismiss();
    // Kowadło i sklep: samo przeglądanie strzałkami zostawia podpowiedź, wejście głębiej (kuźnia, wybór karty) ją zdejmuje.
    if ((this.state === 'anvil' || this.state === 'shop') && (inp.pressed('confirm') || inp.pressed('click'))) this.hints.dismiss();
    // Muzyka: intensywność z liczby wrogów, lochu i wydarzenia; boss na pełno; poza walką ciszej.
    const fight = this.state === 'play' && run.outcome === 'none';
    const crowd = Math.min(1, run.enemies.count / BAL.musicCrowd) * 0.8 + (run.dungeon || run.levelEvent ? 0.2 : 0);
    music.setMood({ intensity: fight ? crowd : 0.08, biome: run.levelInfo.biome, boss: fight && !!run.boss });
    this.clock += dt;
    if (this.delay > 0) {
      this.delay -= dt;
      if (this.state === 'play') this.bufferCasts();
      else if (PICK_STATES.has(this.state)) for (const a of PICK_KEYS) if (inp.pressed(a)) this.pickBuf = a;
      return;
    }
    if (this.pickBuf) {
      if (PICK_STATES.has(this.state)) inp.botPress(this.pickBuf);
      this.pickBuf = null;
    }

    switch (this.state) {
      case 'play':
        if ((inp.pressed('pause') || (set.autoPause && inp.focusLost)) && run.outcome === 'none') { this.openPause(); return; }
        if (inp.pressed('inventory') && run.outcome === 'none') { this.openInventory('play'); return; }
        if (inp.pressed('build') && run.outcome === 'none') { this.openBuild('play'); return; }
        this.toastT = Math.max(0, this.toastT - dt);
        // Zatrzymanie klatki po mocnym trafieniu / zabiciu elity: symulacja stoi przez chwilę (można wyłączyć w Ustawieniach).
        if (run.reviveStop > 0) { run.reviveStop -= dt; this.bufferCasts(); break; }
        if (run.hitstop > 0 && !set.hitstop) run.hitstop = 0;
        if (run.hitstop > 0) { run.hitstop -= dt; this.bufferCasts(); break; }
        this.gameplayHints();
        if (this.tut) this.updateTutorial(dt);
        if (run.bossKills > this.bossSeen) { this.bossSeen = run.bossKills; this.unlock({ boss: true }); }
        this.showUnlocks();
        if (__DEV_TOOLS__ && this.app.save.settings.debug) {
          if (inp.pressed('debugTime')) run.debugAdvance();
          if (inp.pressed('debugLevel')) run.addXp(run.xpNext - run.xp);
          if (inp.pressed('debugLoot')) run.pendingLoot.push(run.rollLoot('boss'));
        }
        // Naciśnięcia z zatrzymania klatki / opóźnienia działają w pierwszym kroku symulacji (jeśli świeże).
        for (const [k, until] of this.castBuf) if (until >= this.clock) inp.botPress(k);
        this.castBuf.clear();
        run.update(dt, inp);
        // Co ~5 s zapis trwającego poziomu — po zamknięciu gry poziom wznowi się z tego miejsca.
        // Bez zapisu, gdy czekają nagrody (awans, karta, moc, łup, relikwia): nie wchodzą do zapisu i przepadłyby po wznowieniu.
        const owed = run.pendingLevels + run.pendingCards.length + run.pendingPowers + run.pendingLoot.length + run.pendingRelics;
        if (run.outcome === 'none' && run.step % 300 === 0 && !owed) this.saveSlot(true);
        if (run.outcome === 'dead') {
          // Gracz zwykle jeszcze wciska unik / ult: ekran końca nie przyjmuje ich jako potwierdzenia (Input.guardCombat).
          inp.guardCombat(END_GUARD);
          if (run.outcomeT <= 0) this.onRunOver();
        } else if (run.outcome === 'victory' && run.outcomeT > 0) {
          // chwila na "Boss pokonany!" zanim pojawią się nagrody
        } else if (!(this.tut && run.bossKills > 0) && this.openPending()) {
          // Nagroda w środku walki: unik (Spacja / A) i ult (R) nie wybierają karty ani nie zużywają losowania.
          inp.guardCombat(REWARD_GUARD);
        } else if (run.outcome === 'victory') {
          this.onLevelCleared();
        }
        break;
      case 'levelup':
        if (this.peekFromPick()) break;
        if (this.levelUp!.update(inp)) {
          run.pendingLevels--;
          this.state = this.overlayReturn;
          this.openPending();
        }
        break;
      case 'cards':
        if (this.peekFromPick()) break;
        if (this.cardPick!.update(inp)) {
          this.state = this.overlayReturn;
          this.openPending();
        }
        break;
      case 'power':
        if (this.peekFromPick()) break;
        if (this.powerPick!.update(inp)) {
          this.state = this.overlayReturn;
          this.openPending();
        }
        break;
      case 'relic':
        if (this.peekFromPick()) break;
        if (this.relicPick!.update(inp)) {
          this.state = this.overlayReturn;
          this.openPending();
        }
        break;
      case 'loot': {
        if (this.peekFromPick()) break;
        const res = this.loot!.update(inp);
        if (res.done) {
          // Najlepszy ekwipunek po łupie (Ustawienia, domyślnie włączone).
          // Tylko nowy łup z tego okna (bez przedmiotów zdjętych ręcznie i unikatów, z zapasem dla założonych).
          const fresh = this.run.bag.filter((x) => !this.lootBefore.has(x));
          const swap = this.app.save.settings.autoEquip && fresh.length ? this.autoEquipNote(fresh) : '';
          if (res.note || swap) this.showToast([res.note, swap].filter(Boolean).join('. '));
          this.state = this.overlayReturn;
          this.openPending();
        }
        break;
      }
      case 'inventory':
        if (this.inventory!.update(inp, dt)) {
          this.state = this.invReturn;
          this.delay = 0.1;
          // Zapis według miejsca runu (jak „Zapisz i wyjdź”): nagroda w trakcie walki = trwający poziom; po wygranej / śmierci
          // zostaje ostatni autozapis (poziom nie jest jeszcze zaliczony).
          if (this.invReturn !== 'play' && this.invReturn !== 'pause' && (this.overlayReturn !== 'play' || this.run.outcome === 'none')) this.saveSlot(this.overlayReturn === 'play');
        }
        break;
      case 'anvil':
        if (this.anvil!.update(inp, dt)) {
          this.state = this.anvilReturn;
          this.delay = 0.1;
          // Wyjście od kowadła z węzła mapy: zapis już bez znacznika.
          if (this.run.expedition?.atAnvil) { this.run.expedition.atAnvil = false; this.saveSlot(false); }
        }
        break;
      case 'synergies':
        if (this.synergies!.update(inp)) { this.state = this.synReturn; this.delay = 0.1; }
        break;
      case 'build':
        if (this.build!.update(inp)) { this.state = this.buildReturn; this.delay = 0.1; }
        break;
      case 'shop': {
        const act = this.shop!.update(inp, dt);
        if (act === 'inventory') this.openInventory('shop');
        else if (act === 'anvil' && !this.run.expedition?.noForge) this.openAnvil('shop');
        else if (act === 'close') { this.run.shop = null; this.openMap(); }
        break;
      }
      case 'map': {
        if (this.fullPower) {
          if (this.fullPower.update(dt, inp)) { this.fullPower = null; sfx.play('select'); }
          break;
        }
        this.toastT = Math.max(0, this.toastT - dt);
        this.showUnlocks();
        const act = this.map!.update(inp);
        if (act === 'menu') this.openPause();
        else if (act === 'inventory') this.openInventory('map');
        else if (act) this.enterNode(act.pick);
        break;
      }
      case 'pause':
        if (inp.pressed('pause')) { this.state = this.overlayReturn; return; }
        // Skrót [C] z etykiety menu pauzy (samouczek nie ma tej pozycji).
        if (inp.pressed('build') && !this.tut) { this.confirmQuit.reset(); this.openBuild('pause'); return; }
        if (inp.pressed('left') || inp.pressed('right')) {
          this.pausePage = (this.pausePage + (inp.pressed('left') ? PAUSE_TABS.length - 1 : 1)) % PAUSE_TABS.length;
          sfx.play('select');
          this.pauseScroll.reset();
        }
        // Build i Umiejętności przewijane (wszystkie karty i pełne opisy).
        if (this.pausePage > 0) this.pauseScroll.update(inp, ...this.pauseArea());
        PAUSE_TABS.forEach((_, i) => { if (inp.pressed('click') && inside(inp.mouse.x, inp.mouse.y, ...this.pauseTab(i)) && this.pausePage !== i) { this.pausePage = i; this.pauseScroll.reset(); sfx.play('select'); } });
        this.pauseMenu.update(inp);
        break;
      case 'end': {
        const page = this.endPage;
        // Klik w zakładkę działa od razu (playtest 0.62: klik w blokadzie podświetlał zakładkę pod kursorem bez zmiany treści).
        END_TABS.forEach((_, i) => { if (inp.pressed('click') && inside(inp.mouse.x, inp.mouse.y, ...this.endTab(i)) && this.endPage !== i) { this.endPage = i; sfx.play('select'); } });
        // Klawisze dopiero po blokadzie: gracz zwykle jeszcze trzyma kierunek ruchu (playtest: W/D przestawiały menu na „Menu główne”).
        if (this.clock - this.endAt >= END_GUARD) {
          this.endMenu.update(inp);
          if (inp.pressed('inventory') || inp.pressed('left') || inp.pressed('right')) {
            this.endPage = (this.endPage + (inp.pressed('left') ? END_TABS.length - 1 : 1)) % END_TABS.length;
            sfx.play('select');
          }
        }
        if (this.endPage !== page) this.endScroll.reset();
        // Listy zakładek przewijane (kółko, przeciąganie palcem, PageUp/PageDown, prawa gałka pada).
        this.endScroll.update(inp, ...this.endArea());
        break;
      }
    }
  }

  render(): void {
    const r = this.app.r;
    const run = this.run;
    renderWorld(run, r, this.state === 'play');
    const between = this.state === 'shop' || this.state === 'anvil' || this.state === 'map' || this.overlayReturn === 'map'
      || (this.state === 'inventory' && (this.invReturn === 'shop' || this.invReturn === 'map'));
    // HUD tylko w trakcie gry: nakładki (pauza, awans, łup, ekwipunek...) zasłaniają go w całości.
    if (this.state === 'play' && !between) renderHud(run, r, this.app.loop, this.diag, this.app.save.settings.debug, this.app.save.settings.minimap, this.app.input);
    if (this.state === 'play' && this.tut) this.renderTutorial();
    switch (this.state) {
      case 'levelup':
        this.levelUp!.render(r);
        this.renderPeekBar(r);
        this.renderRewardCounter(r);
        break;
      case 'cards':
        this.cardPick!.render(r);
        this.renderPeekBar(r);
        this.renderRewardCounter(r);
        break;
      case 'power':
        this.powerPick!.render(r);
        this.renderPeekBar(r);
        this.renderRewardCounter(r);
        break;
      case 'relic':
        this.relicPick!.render(r);
        this.renderPeekBar(r);
        this.renderRewardCounter(r);
        break;
      case 'loot':
        this.loot!.render(r);
        this.renderPeekBar(r);
        this.renderRewardCounter(r);
        break;
      case 'inventory':
        this.inventory!.render(r);
        break;
      case 'shop':
        this.shop!.render(r);
        break;
      case 'synergies':
        this.synergies!.render(r);
        break;
      case 'build':
        this.build!.render(r);
        break;
      case 'anvil':
        this.anvil!.render(r);
        break;
      case 'play':
        if (this.toastT > 0) this.renderPlayToast();
        break;
      case 'map':
        // Ekran nagrody zasłania całą mapę, więc zastępuje ją razem z komunikatami.
        if (this.fullPower) { this.fullPower.render(r); break; }
        this.map!.render(r);
        if (this.toastT > 0) this.renderMapToast();
        break;
      case 'pause':
        this.renderPause();
        break;
      case 'end':
        this.renderEnd();
        break;
    }
    if (this.state !== 'pause' && this.state !== 'end' && !(this.state === 'map' && this.fullPower)) this.hints.render(r, (this.state === 'map' ? this.map?.hintBox() : HINT_BOX[this.state]) ?? null, this.app.input.lastDevice === 'touch');
  }

  /**
   * Komunikat w grze, nad dolnymi blokami (ui/hud.ts messageY). Długi łamie się w górę (ostatnia linia stoi w miejscu),
   * bo na całą szerokość wchodził na „Nowy przedmiot” po lewej. Przy większym HUD-zie o 3 px wyżej, nad napisem strzałki
   * sekretu (ogonki liter leżały na „Ściana 39m”); w pierwszych sekundach stoi tam podpowiedź joysticka, więc bez podniesienia.
   * Nad podpowiedzią (`Hints.playTop`), gdy ta stoi na dole.
   */
  private renderPlayToast(): void {
    const hint = this.hints.playTop(this.app.input.lastDevice === 'touch') ?? H, lines = wrapText(this.toast, PLAY_TOAST_W).slice(0, 2);
    const y = Math.min(messageY() - (hudScale() > 1 && this.run.time > 6 ? 3 : 0), hint - 14);
    lines.forEach((l, i) => drawText(this.app.r.g, l, W / 2, y - (lines.length - 1 - i) * 11, C.yellow, { align: 'center', outline: C.black }));
  }

  /**
   * Komunikat na mapie Ekspedycji: szeroka płytka tuż pod nagłówkiem (playtest 0.62: nad przyciskami leżał na opisie
   * węzła, na wstędze zasłaniał tytuł aktu). Zwykle jedna linia, najwyżej dwie, wygasa pod koniec.
   */
  private renderMapToast(): void {
    const r = this.app.r, maxW = W - 40, lines = wrapText(this.toast, maxW - 12).slice(0, 2);
    const w = Math.max(...lines.map((l) => textWidth(l))) + 12, h = lines.length * 11 + 3, x = W / 2 - w / 2;
    r.withAlpha(Math.min(1, this.toastT * 3), () => {
      tile(r, x, MAP_TOAST_Y, w, h, C.lime, 0.95);
      lines.forEach((l, i) => drawText(r.g, l, W / 2, MAP_TOAST_Y + 1.5 + i * 11, C.lime, { align: 'center', shadow: C.black }));
    });
  }

  /**
   * Pauza: po lewej menu z miejscem w runie, po prawej podsumowanie postaci — statystyki w dwóch kolumnach
   * (wartości domyślne przygaszone), bronie z poziomem i DPS, pasywki z ekwipunkiem i karty. HUD pod spodem ukryty.
   */
  private renderPause(): void {
    const r = this.app.r, g = r.g, run = this.run, s = run.stats, ex = run.expedition;
    r.withAlpha(0.78, () => r.cover(C.black));
    // Lewa kolumna: tytuł, miejsce w runie, menu, ostrzeżenie o poddaniu.
    panel(r, PL, 8, PLW, H - 16);
    drawText(g, 'Pauza', PL + PLW / 2, 15, C.yellow, { align: 'center', scale: 2, outline: C.black });
    const where = [this.tut ? 'Tutorial' : ex ? `Akt ${ex.act}, głębia ${run.depth}` : this.mode === 'endless' ? `Endless, głębia ${run.depth}` : `Etap ${run.depth}`, fmtTime(run.totalTime)].join('   ');
    const pact = run.pactLevel ? tr(`Pakt ${run.pactLevel}`) : '', pw0 = pact ? textWidth(pact) + 8 : 0, ws = Math.min(1, (PLW - 12 - pw0) / textWidth(where)), wx = PL + (PLW - textWidth(where) * ws - pw0) / 2;
    drawText(g, where, wx, 36, C.lgray, { scale: ws });
    if (pact) drawText(g, pact, wx + textWidth(where) * ws + 8, 36, C.red);
    this.pauseMenu.render(r);
    {
      const warn = this.tut ? 'Tutorial: giving up ends the tutorial' : `${this.mode === 'expedition' ? 'Ekspedycja' : 'Endless'}: giving up ends the run (essence stays)`;
      const lines = wrapText(warn, PLW - 16);
      lines.forEach((l, i) => drawText(g, l, PL + PLW / 2, H - 14 - lines.length * 11 + i * 11, C.salmon, { align: 'center' }));
    }

    // Prawa kolumna: zakładki segmentowe (strzałki lewo/prawo albo klik), pierścień ładunku ultimate i wspólny nagłówek.
    const px = PL + PLW + 6, pw = W - px - 8, x0 = px + 10, colW = (pw - 20) / 2;
    panel(r, px, 8, pw, H - 16);
    tabs(r, ...PAUSE_TABS_BOX(px), PAUSE_TABS, this.pausePage);
    {
      // Ładunek R (BoardUI: pierścień postępu): pełny = złoty, z literą klawisza w środku.
      const need = run.ultNeed(), f = Math.min(1, run.ultCharge / Math.max(1, need)), cx = px + pw - 16, cy = 20;
      ring(r, cx, cy, 6.5, 2.5, f, f >= 1 ? C.gold : run.hero.color);
      drawText(g, actionKey('ult'), cx, cy - 4.5, f >= 1 ? C.yellow : C.lgray, { align: 'center', scale: smallS() });
      drawText(g, `${Math.round(f * 100)}%`, cx - 11, cy - 4, f >= 1 ? C.yellow : C.lavender, { align: 'right', scale: smallS() });
    }
    const time = Math.max(1, run.totalTime);
    let totalDmg = 0;
    for (const v of run.dmgBySource.values()) totalDmg += v;
    // Nagłówek: bohater, pigułka poziomu, po prawej DPS (przygaszona etykieta, duża wartość).
    drawText(g, run.hero.name, x0, 32, run.hero.color, { shadow: C.black });
    pill(r, x0 + textWidth(run.hero.name) + 5, 33.5, tr(`poziom postaci ${run.level}`), C.cyan);
    const dps = fmt(Math.round(totalDmg / time)), dpsX = px + pw - 12;
    drawText(g, dps, dpsX, 32, C.gold, { align: 'right', shadow: C.black });
    drawText(g, 'DPS', dpsX - textWidth(dps) - 4, 33.5, C.lavender, { align: 'right', scale: smallS() });
    if (this.pausePage === 2) { this.renderPauseSkills(x0, pw); return; }
    const head = (t: string, y: number) => sectionTitle(r, t, x0, y + 1, pw - 20);
    if (this.pausePage === 1) { this.renderPauseBuild(x0, colW, head); return; }

    // Statystyki: etykieta po lewej, wartość po prawej; wartość bazowa przygaszona, co drugi wiersz z delikatnym tłem.
    head('Statystyki', 47);
    const pct = (v: number) => `${v >= 0 ? '+' : ''}${Math.round(v * 100)}%`;
    const stats: [string, string, boolean][] = [
      ['HP', fmt(s.maxHp), true], ['Pancerz', fmt(s.armor), s.armor > 0],
      // Leczenie: wartość i wspólny sufit na sekundę (BAL.sustain) — regeneracja, kradzież życia i tarcze za zabójstwa razem.
      ['Regeneration', `${s.regen.toFixed(1)}/s (max ${fmt(Math.round(s.maxHp * run.sustainRate()))}/s)`, s.regen > 0],
      ['Leczenie z obrażeń', `${Math.round(s.lifesteal * 100)}% (${(s.lifesteal * BAL.lifestealRate * 100).toFixed(1)}%/s)`, s.lifesteal > 0],
      ['Obrażenia', `x${s.might.toFixed(2)}`, s.might !== 1], ['Krytyk', `${Math.round(s.crit * 100)}% (x${s.critMult.toFixed(1)})`, true],
      ['Szybkość ataku', pct(s.atkSpeed), s.atkSpeed !== 0], ['Szybkość odnowienia', pct(s.cdr), s.cdr !== 0],
      ['Obszar', `x${s.area.toFixed(2)}`, s.area !== 1], ['Pociski', `+${s.amount}`, s.amount > 0],
      ['Czas działania', `x${s.duration.toFixed(2)}`, s.duration !== 1], ['Siła żywiołów', pct(s.elemPower), s.elemPower !== 0],
      ['Szczęście', pct(run.luck()), run.luck() > 0], ['Karty przy awansie', String(offerCount(run)), offerCount(run) !== 3],
    ];
    stats.forEach(([k, v, on], i) => {
      const cx = x0 + (i % 2) * (colW + 8), y = 59 + Math.floor(i / 2) * 11;
      if (Math.floor(i / 2) % 2 === 0) r.withAlpha(0.3, () => r.roundRect(cx - 3, y - 1.5, colW - 2, 13, 2, C.black));
      drawText(g, k, cx, y, on ? C.lgray : C.lavender);
      drawText(g, v, cx + colW - 8, y, on ? C.white : C.lavender, { align: 'right' });
    });

    // Bronie: kafelek na broń (ikona, nazwa, poziom albo pigułka ewolucji, DPS i udział w obrażeniach).
    head('Bronie', 140);
    const best = Math.max(1, ...run.weapons.map((w) => run.dmgBySource.get(w.def.name) ?? 0));
    run.weapons.forEach((w, i) => {
      const cx = x0 + (i % 2) * (colW + 8), y = 154 + Math.floor(i / 2) * 25;
      r.withAlpha(0.35, () => r.roundRect(cx - 3, y - 3, colW - 2, 23, 3, C.black));
      slot(r, cx, y, 18, w.def.evolved ? C.gold : C.slate);
      drawSprite(g, w.def.icon, cx + 9, y + 9);
      const augs = run.augments.filter((id) => augmentWorks(AUGMENT_BY_ID[id], w.def)).length;
      for (let k = 0; k < augs; k++) r.rect(cx + 2 + k * 4, y - 2, 3, 2, C.cyan);
      drawText(g, w.def.name, cx + 22, y - 2, w.def.color, { scale: Math.min(1, (colW - 70) / Math.max(1, textWidth(w.def.name))) });
      if (w.def.evolved) pill(r, cx + 22, y + 9, w.def.fused ? 'fuzja' : 'ewolucja', C.gold);
      else drawText(g, `poz. ${w.level}/${maxLevel(w.def)}`, cx + 22, y + 9, C.lavender, { scale: smallS() });
      const dmg = run.dmgBySource.get(w.def.name) ?? 0;
      drawText(g, fmt(Math.round(dmg / time)), cx + colW - 9, y - 2, C.gold, { align: 'right' });
      bar(r, cx + colW - 41, y + 12, 32, 4, dmg / best, RAMP.gold);
    });
  }

  /**
   * Pauza, zakładka Build: pasywki, ekwipunek i wszystkie karty (przewijane). Pasywka i karta to wiersz z pełnym opisem,
   * czytelny bez myszy; przedmiot pokazuje opis w okienku pod myszą / dotknięciem.
   */
  private renderPauseBuild(x0: number, colW: number, head: (t: string, y: number) => void): void {
    const r = this.app.r, g = r.g, run = this.run, area = this.pauseArea(), oy = this.pauseScroll.begin(r, ...area), w = colW * 2 + 6;
    let y = 47 - oy;
    const row = (icon: string, t: Tip) => {
      const lines = (t.lines ?? []).flatMap(([text, col]) => wrapText(text, (w - 30) / descS()).map((l): [string, number] => [l, col]));
      const h = Math.max(22, 14 + lines.length * descLH() + 2), tagW = Math.min(110, textWidth(t.tag ?? '') * smallS());
      r.withAlpha(0.35, () => r.roundRect(x0 - 3, y, w, h, 3, C.black));
      slot(r, x0, y + 2, 18, t.col);
      drawSprite(g, icon, x0 + 9, y + 11);
      drawText(g, t.title, x0 + 23, y + 1, t.col, { scale: Math.min(1, (w - 36 - tagW) / textWidth(t.title)) });
      if (t.tag) drawText(g, t.tag, x0 + w - 8, y + 2, C.lavender, { align: 'right', scale: tagW / textWidth(t.tag) });
      lines.forEach(([l, col], i) => drawText(g, l, x0 + 23, y + 13 + i * descLH(), col, DESC));
      y += h + 3;
    };
    head('Pasywki', y);
    y += 13;
    for (const p of run.passives) row(passiveIcon(p), passiveTip(p));
    if (!run.passives.length) { drawText(g, 'No passives yet', x0, y - 1, C.lavender); y += 12; }
    head('Ekwipunek', y);
    y += 13;
    const items = SLOTS.map((sl, i): [Item | null, number, number, number, number] => [run.equipment[sl.id], x0 + i * 22, y, 20, 20]);
    for (const [it, ix, iy, size] of items) drawItemSlot(r, it, ix, iy, size, false);
    y += 25;
    head(`Karty (${run.cards.reduce((n, c) => n + c.stacks, 0)})`, y);
    y += 13;
    for (const c of run.cards) row(CARD_BY_ID[c.id].icon!, cardTip(c));
    if (!run.cards.length) { drawText(g, 'Brak kart', x0, y - 1, C.lavender); y += 12; }
    this.pauseScroll.end(r, y + oy - area[1], ...area);
    const m = this.app.input.mouse, at = inside(m.x, m.y, ...area) ? items.find(([it, ...box]) => it && inside(m.x, m.y, ...box)) : undefined;
    if (at) drawTip(r, itemTip(at[0]!), at[1], at[2], at[3], at[4], colW + 40);
  }

  /** Zakładka `i` prawej kolumny pauzy: [x, y, szerokość, wysokość]. */
  private pauseTab(i: number): [number, number, number, number] {
    return tabRect(...PAUSE_TABS_BOX(PL + PLW + 6), PAUSE_TABS.length, i);
  }

  /** Pauza, zakładka umiejętności: poziom, odnowienie, opis i ewolucja każdej umiejętności; pasywka i zasób bohatera. */
  private renderPauseSkills(x0: number, pw: number): void {
    const r = this.app.r, g = r.g, run = this.run;
    const slots: AbilitySlot[] = ['q', 'e', 'dash', 'ult'];
    // Przewijane (opisy w pełnym rozmiarze przy dużym tekście).
    const area = this.pauseArea(), oy = this.pauseScroll.begin(r, ...area);
    let y = drawSkills(r, slots.map((sl) => {
      const a = run.abilities[sl];
      const cd = sl === 'ult' ? `ładunek ${Math.floor(Math.min(run.ultCharge, run.ultNeed()))}/${run.ultNeed()}` : `odnowienie ${abilityMaxCd(run, sl).toFixed(1)} s`;
      return { def: a.def, level: a.level, cd, evo: true };
    }), x0, area[1] + 4 - oy, pw - 22);
    const tw = (pw - 22) / descS();
    for (const [t, col] of [[`Pasywka: ${tr(run.hero.passive.name)}. ${tr(run.hero.passive.desc)}`, C.yellow], [`Zasób: ${tr(run.hero.resource.name)}. ${tr(resourceDesc(run.hero, run.altUlt))}`, run.hero.resource.color]] as const) {
      for (const line of wrapText(t, tw)) { drawText(g, line, x0, y, col, DESC); y += descLH(); }
      y += 3;
    }
    this.pauseScroll.end(r, y + oy - area[1], ...area);
  }

  /** Przewijany obszar zakładki Umiejętności w pauzie (pod imieniem bohatera). */
  private pauseArea(): [number, number, number, number] {
    const px = PL + PLW + 6, pw = W - px - 8;
    return [px + 4, 46, pw - 8, H - 56];
  }

  /** Góra i wysokość panelu zakładek na ekranie końca (zależą od liczby linii informacji). */
  private endY = 98;
  private endH = END_BOTTOM - 98;

  /** Prostokąt zakładki `i` ekranu końca (rysowanie i kliknięcie z jednego miejsca). */
  private endTab(i: number): [number, number, number, number] {
    return tabRect(END_X, this.endY - 18, END_W, 16, END_TABS.length, i);
  }

  /** Przewijany obszar zakładki ekranu końca (Obrażenia: pod nagłówkiem kolumn, który stoi w miejscu). */
  private endArea(): [number, number, number, number] {
    const top = this.endPage === 2 || this.endPage === 3 ? 17 : 2;
    return [END_X + 2, this.endY + top, END_W - 4, this.endH - top - 2];
  }

  private renderEnd(): void {
    const r = this.app.r, g = r.g, run = this.run;
    dim(r);
    const ex = run.expedition;
    // Ekspedycja: zwycięstwo tylko po ostatnim bossie (wcześniejsze zwycięstwa wracają na mapę).
    const won = run.outcome === 'victory' && run.mode !== 'expedition' || (!!ex && run.outcome === 'victory' && ex.act >= BAL.expedition.acts && currentNode(ex) === 'boss');
    const title = won ? (ex ? 'Ekspedycja ukończona!' : 'Zwycięstwo!') : run.outcome === 'dead' ? 'Zginąłeś' : 'Koniec runu';
    drawText(g, title, W / 2, 6, won ? C.yellow : C.salmon, { align: 'center', scale: 2, outline: C.black });
    // Kafelki z najważniejszymi liczbami runu.
    let total = 0;
    for (const v of run.dmgBySource.values()) total += v;
    const tiles: [string, string, number][] = [
      ['Czas', fmtTime(run.totalTime), C.white],
      ['Zabójstwa', fmt(run.kills), C.white],
      ['Poziom postaci', String(run.level), C.white],
      [ex ? 'Akt' : this.mode === 'endless' ? 'Głębia' : 'Etap', ex ? `${ex.act}/${BAL.expedition.acts}` : String(run.depth), C.white],
      ['Średni DPS', fmt(Math.round(total / Math.max(1, run.totalTime))), C.gold],
      ['Złoto', fmt(Math.floor(run.gold)), C.yellow],
    ];
    const tw = (W - 24 - 5 * 4) / 6;
    tiles.forEach(([k, v, col], i) => statTile(r, 12 + i * (tw + 4), 38, tw, 26, k, v, col));
    const modeLine = this.mode === 'endless' ? `Endless: rekord ${fmtTime(heroRecord(this.app.save, this.heroId).bestEndless)}`
      : `Ekspedycja: ukończone węzły ${ex!.cleared}${won ? `, esencja x${BAL.expedition.winEssenceMul}` : ''}`;
    // Linie informacji: przyczyna śmierci, krótkie fakty (po kilka w linii, żeby zostało miejsce na panel) i odblokowania.
    const facts: InfoSeg[] = [[modeLine, C.lgray], [`+${fmt(this.essence)} essence for: ${run.hero.name}`, C.cyan]];
    // Odkrycia (0.61): ile punktów do następnej zablokowanej zawartości (data/unlocks.ts grantDiscovery).
    if (!this.tut && discoveryLeft(this.app.save)) facts.push([`Next discovery: ${this.app.save.discovery ?? 0}/${discoveryCost(this.app.save)}`, C.cyan]);
    // Cel wyprawy, dopóki bohater nie ma Pełni mocy: ile map brakowało do bossa aktu 2.
    if (ex && !hasPower(this.app.save, this.heroId)) facts.push([`Full Power: ${ex.cleared}/${POWER_MAPS} maps`, C.gold]);
    // Odrodzenia (Feniks, Niezłomny, Popiół feniksa): ile zużyto na tej mapie — 0.59, gracz nie zauważył, że Feniks zadziałał wcześniej.
    if (run.flag('revive') > 0) facts.push([`${tr('Revives used on this map')}: ${run.revivesUsed}/${run.flag('revive')}`, C.orange]);
    const feats = [...new Set(run.featsRun)].map((id) => FEAT_BY_ID[id].name).join(', ');
    if (feats) facts.push([`Wyczyny: ${feats}`, C.gold]);
    const info = infoRows(facts);
    // Przyczyna śmierci (0.62, playtest: „nie wiem, co mnie zabiło”): główne źródło z ostatnich HIT_LOG s i śmiertelny cios.
    const k = run.outcome === 'dead' ? run.killedBy : null;
    if (k) {
      const pct = Math.round((100 * k.share) / Math.max(1, k.recent));
      info.unshift([[tr(`Killed by: ${tr(k.src)} (${pct}% of the damage in the last ${HIT_LOG} s, ${k.hits} hits), last hit: ${tr(k.last)} -${fmt(Math.ceil(k.dmg))} HP`), C.salmon]]);
    }
    // Rada pod przyczyną śmierci: wygląd i opis wroga z bestiariusza (tylko wrogowie z wpisem; wpis bossów nie mówi, jak ich unikać).
    const foe = k && BESTIARY.find((b) => b.id !== 'boss' && ENEMIES[b.id].name === k.src);
    if (foe) info.splice(1, 0, [[foe.lore, C.white]]);
    for (const t of this.unlockedLines(END_UNLOCK_LINES)) info.push([[t, C.lime]]);
    let y = 69;
    info.forEach((row, i) => {
      // Wiersz z radą jest wyższy, bo stoi w nim obrazek wroga.
      const tip = foe && i === 1;
      if (tip) { y += 4; drawSprite(g, `${foe.sprite}@0`, W / 2 - textWidth(foe.lore) / 2 - 13, y + 5); }
      drawInfoRow(r, row, y);
      y += tip ? 14 : 10;
    });
    // Panel zakładek zaczyna się tuż pod liniami informacji (bez pustego pasa, gdy ich nie ma).
    this.endY = y + 19;
    this.endH = END_BOTTOM - this.endY;
    // Zakładki: obrażenia, wykres DPS, karta buildu (Tab / strzałki / klik).
    tabs(r, END_X, this.endY - 18, END_W, 16, END_TABS, this.endPage);
    panel(r, END_X, this.endY, END_W, this.endH);
    if (this.endPage === 0) this.renderSummary();
    else if (this.endPage === 1) this.renderHighlights();
    else if (this.endPage === 2) this.renderDamage();
    else if (this.endPage === 3) this.renderTaken();
    else if (this.endPage === 4) this.renderDpsGraph();
    else this.renderBuild();
    this.endMenu.render(r);
    if (this.endPage === 5 && this.endTip) drawTip(r, ...this.endTip);
  }

  /** Przycisk Rozwoju na ekranie końca: od razu mówi, na ile ulepszeń starcza esencji (dokładnie do 9). */
  private progressLabel(): string {
    const name = HERO_BY_ID[this.heroId].name, n = affordableUpgrades(heroMeta(this.app.save.meta, this.heroId), heroTree(this.heroId), 10);
    return n ? `Progression: ${name} (you can afford ${n > 9 ? '10+ upgrades' : n === 1 ? '1 upgrade' : `${n} upgrades`})` : `Progression: ${name}`;
  }

  /**
   * Odblokowania runu na ekranie końca: najwyżej `max` linii po całych nazwach, reszta jako „+N more”
   * (pełna lista w zakładce Highlights). Wcześniej jedna linia wychodziła poza ekran z obu stron (playtest 0.62).
   */
  private unlockedLines(max: number): string[] {
    if (!this.unlockedRun.length) return [];
    const names = this.unlockedRun.map((u) => tr(u.name)), maxW = W - 24;
    const lines = [`${tr('Unlocked')}:`];
    for (let i = 0; i < names.length; i++) {
      const last = lines.length === max, rest = names.length - i - 1;
      const cand = `${lines[lines.length - 1]} ${names[i]}${i < names.length - 1 ? ',' : ''}`;
      // W ostatniej linii zostaje miejsce na „+N more” (chyba że to ostatnia nazwa).
      const fits = textWidth(cand) + (last && rest ? textWidth(` ${tr(`+${rest} more`)}`) : 0) <= maxW;
      if (fits) { lines[lines.length - 1] = cand; continue; }
      if (last) { lines[lines.length - 1] += ` ${tr(`+${names.length - i} more`)}`; this.unlockedCut = true; break; }
      lines.push(`${names[i]}${i < names.length - 1 ? ',' : ''}`);
    }
    return lines;
  }

  /**
   * Ekran końca, wyróżnienia (0.33): najlepsza broń, szczytowy DPS, najmocniejsze trafienie, najdłuższe kombo i seria zabójstw
   * (złota plakietka „Record!”, gdy pobity), a pod spodem lista rekordów bohatera pobitych w tym runie.
   */
  private renderHighlights(): void {
    const r = this.app.r, g = r.g, run = this.run, before = this.recStart, ex = run.expedition;
    const all = [...run.dmgBySource.entries()].sort((a, b) => b[1] - a[1]);
    const total = all.reduce((sum, x) => sum + x[1], 0) || 1;
    // Najlepsza broń to broń (0.62, playtest: kafelek pokazywał reakcję „Toxic Blast”); największe źródło spoza broni
    // (reakcja, synergia, egzekucja) osobnym wierszem pod kafelkami.
    const top = all.find(([name]) => ROLE_BY_SRC[name]), other = all[0] && !ROLE_BY_SRC[all[0][0]] ? all[0] : undefined;
    const topW = top ? run.weapons.find((w) => w.def.name === top[0]) : undefined;
    // Krótki run bez pomiarów: szczyt co najmniej równy średniej.
    const peak = Math.max(total / Math.max(1, run.totalTime), ...run.dpsLog);
    const cards: { title: string; value: string; note: string; icon?: string; rec: boolean }[] = [
      { title: 'Best weapon', value: top ? top[0] : '-', note: top ? `${Math.round((100 * top[1]) / total)}% of damage` : '', icon: topW?.def.icon ?? WEAPONS.find((w) => w.name === top?.[0])?.icon, rec: false },
      { title: 'Peak DPS', value: fmt(Math.round(peak)), note: `average ${fmt(Math.round(total / Math.max(1, run.totalTime)))}`, icon: 'cd_tempest', rec: peak > (before.bestDps ?? 0) && peak > 0 },
      { title: 'Biggest hit', value: fmt(run.maxHit), note: run.maxHitSrc, icon: 'pi_crit', rec: false },
      { title: 'Longest combo', value: String(run.bestCombo), note: 'kills, no hits taken', icon: 'pi_fury', rec: run.bestCombo > (before.bestCombo ?? 0) && run.bestCombo > 0 },
      { title: 'Best kill streak', value: String(run.bestStreak), note: 'quick kills', icon: 'cd_explode', rec: run.bestStreak > (before.bestStreak ?? 0) && run.bestStreak > 0 },
    ];
    const area = this.endArea(), oy = this.endScroll.begin(r, ...area);
    // Niski panel (dużo linii informacji): kafelki bez ikon, żeby podpisy się mieściły (playtest 0.62).
    const big = this.endH >= END_TILE_FULL, cw = (END_W - 24 - 4 * 4) / 5, ch = big ? 48 : 34, y = this.endY + 6 - oy;
    cards.forEach((c, i) => {
      const x = END_X + 12 + i * (cw + 4);
      // Kafelek liczby (BoardUI): ramka złota tylko przy rekordzie, przygaszony tytuł, ikona po lewej, pigułka „Record!” po prawej.
      panel(r, x, y, cw, ch, c.rec ? C.gold : UI.border);
      // Dłuższe tytuły (po polsku „Najmocniejszy cios”) zmniejszone do szerokości kafelka.
      drawText(g, c.title, x + cw / 2, y + 3, C.lavender, { align: 'center', scale: Math.min(smallS(), (cw - 6) / textWidth(c.title)) });
      if (c.icon && big) drawSprite(g, c.icon, x + 13, y + 19);
      if (c.rec && big) pill(r, x + cw - 4, y + 14, 'Record!', C.gold, 'right');
      drawText(g, c.value, x + cw / 2, y + (big ? 27 : 13), c.rec ? C.yellow : C.white, { align: 'center', shadow: C.black, scale: textWidth(c.value) > cw - 6 ? 0.75 : 1 });
      drawText(g, c.note, x + cw / 2, y + (big ? 38 : 24), C.lavender, { align: 'center', scale: Math.min(smallS(), (cw - 6) / Math.max(1, textWidth(c.note))) });
    });
    // Pobite rekordy bohatera (porównanie z zapisem sprzed runu).
    const broke: string[] = [];
    if (run.totalTime > before.bestTime && before.bestTime > 0) broke.push(`Longest run: ${fmtTime(run.totalTime)}`);
    if (run.kills > before.bestKills && before.bestKills > 0) broke.push(`Most kills: ${fmt(run.kills)}`);
    if (run.level > before.bestLevel && before.bestLevel > 0) broke.push(`Highest level: ${run.level}`);
    if (this.mode === 'endless' && run.totalTime > before.bestEndless && before.bestEndless > 0) broke.push(`Endless: ${fmtTime(run.totalTime)}`);
    if (ex && ex.cleared > before.bestExpedition && before.bestExpedition > 0) broke.push(`Expedition: ${ex.cleared} maps`);
    for (const c of cards) if (c.rec && (c.title === 'Peak DPS' ? (before.bestDps ?? 0) : c.title === 'Longest combo' ? (before.bestCombo ?? 0) : (before.bestStreak ?? 0)) > 0) broke.push(`${c.title}: ${c.value}`);
    if (other) drawText(g, `Top source overall: ${other[0]}, ${Math.round((100 * other[1]) / total)}% (not a weapon)`, END_X + 12, y + ch + 5, C.lgray);
    const ly = y + ch + 5 + (other ? 11 : 0);
    // Pierwszy run bohatera: plakietki „Record!” bez wcześniejszych rekordów — zamiast sprzecznego „bez rekordów” (playtest).
    const first = !broke.length && cards.some((c) => c.rec);
    const title = broke.length ? `${tr('Records broken')}: ${broke.length}` : first ? 'Your first records! Beat them next time.' : 'No records broken this time';
    drawText(g, title, END_X + 12, ly, broke.length || first ? C.gold : C.lavender);
    // Pełna lista jako złote pigułki w rzędach; niski panel (dużo linii informacji) przewija się zamiast ucinać.
    let px = END_X + 12, by = ly + 12;
    for (const t of broke) {
      const pw = textWidth(t) * smallS() + 8;
      if (px + pw > END_X + END_W - 12 && px > END_X + 12) { px = END_X + 12; by += 13; }
      px += pill(r, px, by, t, C.gold) + 4;
    }
    by += broke.length ? 15 : 2;
    // Pełna lista odblokowań, gdy nad panelem zmieściła się tylko część.
    if (this.unlockedCut) {
      drawText(g, 'Unlocked this run', END_X + 12, by + 2, C.lime);
      for (const l of wrapText(this.unlockedRun.map((u) => u.name).join(', '), END_W - 32)) { by += 10; drawText(g, l, END_X + 16, by + 2, C.lgray); }
      by += 14;
    }
    this.endScroll.end(r, by + oy - area[1], ...area);
  }

  /**
   * Ocena runu 0-100 z rozbiciem (0.64): postęp (Ekspedycja: węzły z wszystkich aktów, Endless: czas do 25 min), przetrwanie
   * (otrzymane obrażenia na minutę względem maks. HP), tempo zabójstw, bossowie i trudność (poziom map, Udręka, głębia Endless).
   */
  private runGrade(): { score: number; letter: string; col: number; parts: [string, number, number][] } {
    const run = this.run, ex = run.expedition, X = BAL.expedition, min = Math.max(1, run.totalTime / 60);
    let taken = 0;
    for (const v of run.takenBySource.values()) taken += v;
    const clamp = (v: number) => Math.max(0, Math.min(1, v));
    const progress = ex ? (run.outcome === 'victory' && ex.act >= X.acts ? 1 : ex.cleared / (X.acts * X.rows)) : run.totalTime / 1500;
    const parts: [string, number, number][] = [
      ['Progress', Math.round(40 * clamp(progress)), 40],
      ['Survival', Math.round(20 * clamp(1 - (taken / run.stats.maxHp / min - 0.5) / 3.5)), 20],
      ['Kills', Math.round(15 * clamp(run.kills / min / 600)), 15],
      ['Bosses', Math.min(15, run.bossKills * 5), 15],
      ['Difficulty', Math.round(Math.min(10, ex ? (ex.tier ?? 0) * 2.5 + (ex.torment ?? 0) : run.depth - 1)), 10],
    ];
    const score = parts.reduce((s, p) => s + p[1], 0), [letter, , col] = GRADES.find((gr) => score >= gr[1])!;
    return { score, letter, col, parts };
  }

  /**
   * Ekran końca, zakładka Summary (0.64): ocena runu w pierścieniu z rozbiciem punktów i pierścienie udziału obrażeń
   * (bronie / umiejętności i sługi / efekty: reakcje, karty, synergie, moce) — od razu widać, co niosło build.
   */
  private renderSummary(): void {
    const r = this.app.r, g = r.g, run = this.run, top = this.endY + 4, h = this.endH - 8;
    // Niski panel (dużo linii informacji): punkty w dwóch kolumnach, wynik obok nagłówka
    // i pierścienie na tyle małe, żeby kolumny zmieściły się między nimi.
    const low = h < END_SUMMARY_FULL, pitch = low ? Math.min(10, (h - 14) / 3) : 10, ringR = low ? Math.min(18, h / 2 - 2) : Math.min(32, h / 2 - 5);
    // Lewa część: ocena w pierścieniu (wypełnienie = punkty / 100) i rozbicie punktów.
    const gr = this.runGrade(), R = ringR, gx = END_X + 16 + R, gy = top + h / 2;
    ring(r, gx, gy, R, low ? 4 : 5, gr.score / 100, gr.col);
    drawText(g, gr.letter, gx, gy - (low ? 10 : 11), gr.col, { align: 'center', scale: 2, outline: C.black });
    const bx = gx + R + 12, bw = low ? 102 : 128, score = `${gr.score}/100`;
    if (!low) drawText(g, score, gx, gy + 8, C.lgray, { align: 'center', scale: smallS() });
    else drawText(g, score, bx + textWidth('Run grade') + 6, top + 2, C.white);
    drawText(g, 'Run grade', bx, top + 2, C.lavender);
    gr.parts.forEach(([k, v, max], i) => {
      const x = bx + (low ? Math.floor(i / 3) * (bw + 8) : 0), y = top + 14 + (low ? i % 3 : i) * pitch;
      drawText(g, k, x, y, C.lgray, { scale: smallS() });
      bar(r, x + 52, y + 2, bw - 82, 4, v / max, RAMP.gold);
      drawText(g, `${v}/${max}`, x + bw, y, v >= max ? C.yellow : C.white, { align: 'right', scale: smallS() });
    });
    // Prawa część: trzy koncentryczne pierścienie udziału obrażeń z legendą.
    const ab = run.abilities, names = new Set([ab.q, ab.e, ab.dash, ab.ult].map((a) => a.def.name));
    names.add(run.hero.passive.name); names.add(run.hero.resource.name);
    let wpn = 0, abl = 0, total = 0;
    for (const [src, v] of run.dmgBySource) { total += v; if (ROLE_BY_SRC[src]) wpn += v; else if (names.has(src)) abl += v; }
    total ||= 1;
    const groups: [string, number, number][] = [['Weapons', wpn / total, C.gold], ['Abilities and minions', abl / total, C.cyan], ['Effects and reactions', (total - wpn - abl) / total, C.pink]];
    const Rr = ringR, rx = END_X + END_W - 132 - Rr, ry = top + h / 2;
    groups.forEach(([, f, col], i) => ring(r, rx, ry, Rr - i * (low ? 5 : 7), low ? 4 : 5, f, col));
    const lx = rx + Rr + 10;
    drawText(g, 'Damage share', lx, top + 2, C.lavender);
    groups.forEach(([k, f, col], i) => {
      const y = low ? top + 14 + i * pitch : top + 16 + i * 12;
      r.rect(lx, y + 2, 4, 4, col);
      drawText(g, `${Math.round(f * 100)}%`, lx + 8, y, C.white, { scale: smallS() });
      drawText(g, k, lx + 30, y, C.lgray, { scale: Math.min(smallS(), (END_X + END_W - 8 - lx - 30) / Math.max(1, textWidth(k))) });
    });
  }

  /** Ekran końca: obrażenia per źródło (suma, udział i DPS, pasek udziału). */
  private renderDamage(): void {
    const r = this.app.r, g = r.g, run = this.run, x0 = END_X + 12, x1 = END_X + END_W - 12;
    // Tabela (BoardUI): nagłówek kolumn w ciemnym pasie, wiersze na przemian z tłem, wiersz pod myszą podświetlony.
    tableHead(r, x0 - 4, this.endY + 4, x1 - x0 + 8, [['Źródło obrażeń', x0, 'left'], ['Suma', x1 - 110, 'right'], ['Udział', x1 - 55, 'right'], ['DPS', x1, 'right']]);
    const all = [...run.dmgBySource.entries()].sort((a, b) => b[1] - a[1]);
    const total = all.reduce((sum, x) => sum + x[1], 0) || 1, best = all[0]?.[1] || 1;
    // Wszystkie źródła; lista pod nagłówkiem kolumn przewija się (wcześniej 7 wierszy i „+N więcej” bez wglądu w resztę).
    const area = this.endArea(), oy = this.endScroll.begin(r, ...area);
    all.forEach(([name, dmg], i) => {
      const y = area[1] + 2 + i * 11 - oy;
      rowBg(r, x0 - 4, y - 1.5, x1 - x0 + 8, 13, i, area);
      bar(r, x0 + 120, y + 2.5, 140, 4, dmg / best, RAMP.gold);
      drawText(g, name, x0, y, C.white, { scale: Math.min(1, 116 / Math.max(1, textWidth(name))) });
      drawText(g, fmt(dmg), x1 - 110, y, C.gold, { align: 'right' });
      drawText(g, `${Math.round((100 * dmg) / total)}%`, x1 - 55, y, C.lgray, { align: 'right' });
      drawText(g, fmt(dmg / Math.max(1, run.totalTime)), x1, y, C.lgray, { align: 'right' });
    });
    this.endScroll.end(r, all.length * 11 + 4, ...area);
  }

  /** Ekran końca (0.62): obrażenia otrzymane wg źródła (po pancerzu, z tarczą), udział i pasek; źródło śmiertelnego ciosu na czerwono. */
  private renderTaken(): void {
    const r = this.app.r, g = r.g, run = this.run, x0 = END_X + 12, x1 = END_X + END_W - 12;
    tableHead(r, x0 - 4, this.endY + 4, x1 - x0 + 8, [['Źródło obrażeń', x0, 'left'], ['Suma', x1 - 55, 'right'], ['Udział', x1, 'right']]);
    const all = [...run.takenBySource.entries()].sort((a, b) => b[1] - a[1]);
    const area = this.endArea();
    if (!all.length) { drawText(g, 'No damage taken', W / 2, area[1] + 16, C.lavender, { align: 'center' }); return; }
    const total = all.reduce((sum, x) => sum + x[1], 0) || 1, best = all[0][1] || 1, killer = run.outcome === 'dead' ? run.killedBy?.src : undefined;
    const oy = this.endScroll.begin(r, ...area);
    all.forEach(([name, dmg], i) => {
      const y = area[1] + 2 + i * 11 - oy;
      rowBg(r, x0 - 4, y - 1.5, x1 - x0 + 8, 13, i, area);
      bar(r, x0 + 150, y + 2.5, 130, 4, dmg / best, RAMP.red);
      drawText(g, name, x0, y, name === killer ? C.salmon : C.white, { scale: Math.min(1, 140 / Math.max(1, textWidth(name))) });
      if (name === killer) pill(r, x0 + 284, y + 0.5, 'Fatal', C.red);
      drawText(g, fmt(Math.ceil(dmg)), x1 - 55, y, C.salmon, { align: 'right' });
      drawText(g, `${Math.round((100 * dmg) / total)}%`, x1, y, C.lgray, { align: 'right' });
    });
    this.endScroll.end(r, all.length * 11 + 4, ...area);
  }

  /** Ekran końca: wykres DPS w czasie (pomiar co BAL.dpsEvery s). */
  private renderDpsGraph(): void {
    const r = this.app.r, g = r.g, log = this.run.dpsLog;
    if (log.length < 2) { drawText(g, 'Za krótki run na wykres.', W / 2, this.endY + this.endH / 2 - 5, C.lavender, { align: 'center' }); return; }
    const x0 = END_X + 40, x1 = END_X + END_W - 12, y0 = this.endY + 18, y1 = this.endY + this.endH - 14, max = Math.max(1, ...log);
    const avg = log.reduce((a, b) => a + b, 0) / log.length;
    // Szczyt i średnia jako para etykieta + wartość (przygaszona etykieta, wartość w kolorze linii wykresu).
    const pk = fmt(Math.round(max)), av = fmt(avg);
    drawText(g, 'Peak DPS', x0, this.endY + 6, C.lavender, { scale: smallS() });
    drawText(g, pk, x0 + textWidth('Peak DPS') * smallS() + 4, this.endY + 4, C.gold, { shadow: C.black });
    drawText(g, av, x1, this.endY + 4, C.lgray, { align: 'right', shadow: C.black });
    drawText(g, 'Average', x1 - textWidth(av) - 4, this.endY + 6, C.lavender, { align: 'right', scale: smallS() });
    // Skala logarytmiczna: obrażenia rosną wykładniczo, w skali liniowej większość runu leżała płasko przy zerze.
    // Linie siatki i podpisy osi Y co rząd wielkości (co dwa przy dużej rozpiętości).
    const lo = Math.max(1, Math.min(...log.filter((v) => v > 0), max));
    const eLo = Math.floor(Math.log10(lo)), eHi = Math.max(eLo + 1, Math.ceil(Math.log10(max)));
    const py = (v: number) => y1 - ((y1 - y0) * (Math.log10(Math.max(10 ** eLo, v)) - eLo)) / (eHi - eLo);
    const step = Math.ceil((eHi - eLo) / Math.max(1, Math.floor((y1 - y0) / 14)));
    for (let e = eLo; e <= eHi; e += step) {
      const ty = py(10 ** e);
      r.withAlpha(0.4, () => { for (let x = x0 + 2; x < x1; x += 6) r.rect(x, ty, 3, 0.5, C.slate); });
      drawText(g, fmt(10 ** e).replace(".0", ""), x0 - 3, ty - 4, C.lavender, { align: 'right', scale: smallS() });
    }
    r.rect(x0, y1, x1 - x0, 1, C.slate);
    r.rect(x0, y0, 1, y1 - y0, C.slate);
    const ay = py(avg);
    for (let x = x0; x < x1; x += 4) r.rect(x, ay, 2, 1, C.dgray);
    const px = (i: number) => x0 + ((x1 - x0) * i) / (log.length - 1);
    r.withAlpha(0.3, () => { for (let i = 0; i < log.length; i++) r.rect(px(i) - 1, py(log[i]), 2, y1 - py(log[i]), C.dblue); });
    for (let i = 1; i < log.length; i++) r.line(px(i - 1), py(log[i - 1]), px(i), py(log[i]), C.gold);
    drawText(g, '0:00', x0, y1 + 2, C.lavender, { scale: smallS() });
    drawText(g, fmtTime(log.length * BAL.dpsEvery), x1, y1 + 2, C.lavender, { align: 'right', scale: smallS() });
  }

  /**
   * Ekran końca: karta buildu (bohater, przedmioty, bronie, pasywki, wszystkie karty z nazwami, sekrety i moc bossa).
   * Treść przewija się w panelu; opis rzeczy pod myszą albo po dotknięciu ikony w okienku (`drawTip`).
   */
  private renderBuild(): void {
    const r = this.app.r, g = r.g, run = this.run, x0 = END_X + 12, right = END_X + END_W - 12;
    const area = this.endArea(), oy = this.endScroll.begin(r, ...area), top = this.endY + 6 - oy;
    const tips: [Tip, number, number, number, number][] = [];
    // Zwarty nagłówek (niski panel nad menu): bohater w jednym rzędzie z ośmioma przedmiotami, więcej miejsca na karty.
    drawSprite(g, `${run.heroSprite}@0`, x0 + 7, top + 9);
    drawText(g, run.hero.name, x0 + 18, top - 2, run.hero.color, { shadow: C.black });
    drawText(g, `${run.hero.role}   poziom postaci ${run.level}${run.pactLevel ? `   Pakt ${run.pactLevel}` : ''}`, x0 + 18, top + 9, C.lavender, { scale: smallS() });
    SLOTS.forEach((sl, i) => {
      const it = run.equipment[sl.id], ix = right - (SLOTS.length - i) * 20 + 2, iy = top - 1;
      drawItemSlot(r, it, ix, iy, 18, false);
      if (it) tips.push([itemTip(it), ix, iy, 18, 18]);
    });
    // Bronie i pasywki z poziomami.
    let x = x0;
    const wy = top + 22;
    for (const w of run.weapons) {
      slot(r, x, wy, 18, w.def.evolved ? C.gold : C.slate);
      drawSprite(g, WEAPON_BY_ID[w.def.id].icon, x + 9, wy + 9);
      drawText(g, w.def.evolved ? '*' : String(w.level), x + 17, wy + 9, C.white, { align: 'right', outline: C.black, scale: smallS() });
      tips.push([{ title: w.def.name, col: w.def.color, tag: w.def.fused ? 'fuzja' : w.def.evolved ? 'ewolucja' : `poz. ${w.level}/${maxLevel(w.def)}`, lines: [[w.def.desc, C.white]] }, x, wy, 18, 18]);
      x += 20;
    }
    x += 8;
    for (const p of run.passives) {
      slot(r, x, wy, 18);
      drawSprite(g, passiveIcon(p), x + 9, wy + 9);
      drawText(g, String(p.level), x + 17, wy + 9, C.white, { align: 'right', outline: C.black, scale: smallS() });
      tips.push([passiveTip(p), x, wy, 18, 18]);
      x += 20;
    }
    // Karty: wszystkie, ikona i nazwa w trzech kolumnach (wcześniej rząd ikon ucięty do „+N” bez nazw).
    let y = wy + 24;
    if (run.cards.length) {
      const head = `${tr('Karty')} (${run.cards.reduce((n, c) => n + c.stacks, 0)})`, hint = 'Point at or tap an icon: details';
      sectionTitle(r, head, x0, y + 1, right - x0 - textWidth(hint) * smallS() - 6);
      drawText(g, hint, right, y + 1, C.lavender, { align: 'right', scale: smallS() });
      y += 12;
      const cols = 3, colW = (right - x0 - (cols - 1) * 8) / cols;
      run.cards.forEach((c, i) => {
        const def = CARD_BY_ID[c.id], cx = x0 + (i % cols) * (colW + 8), cy = y + Math.floor(i / cols) * 18;
        drawSprite(g, def.icon!, cx + 8, cy + 8);
        const name = `${tr(def.name)}${c.stacks > 1 ? ` x${c.stacks}` : ''}`, room = colW - 22;
        drawText(g, name, cx + 19, cy + 3, def.cursed ? C.hotpink : rarityColor(def.rarity, 0), { scale: Math.max(0.7, Math.min(1, room / textWidth(name))) });
        tips.push([cardTip(c), cx, cy, colW, 17]);
      });
      y += Math.ceil(run.cards.length / cols) * 18 + 2;
    }
    // Sekrety i moc bossa: pełne nazwy, zawijane.
    const extra = [
      ...[...run.secrets].map((id) => SECRET_BY_ID[id]?.name).filter(Boolean).map((n) => tr(n!)),
      run.power ? tr(`Moc: ${BOSS_POWER_BY_ID[run.power.id].name} ${run.power.level}`) : '',
    ].filter(Boolean).join(', ');
    if (extra) for (const l of wrapText(extra, (right - x0) / descS())) { drawText(g, l, x0, y, C.hotpink, DESC); y += descLH(); }
    this.endScroll.end(r, y + oy - area[1] + 2, ...area);
    const m = this.app.input.mouse;
    // Okienko rysowane po menu (renderEnd), żeby menu go nie przykrywało.
    this.endTip = inside(m.x, m.y, ...area) ? tips.find(([, tx, ty, tw, th]) => inside(m.x, m.y, tx, ty, tw, th)) : undefined;
  }
}

/** Opis karty do okienka podpowiedzi: nazwa w kolorze rzadkości, tagi, opis i liczba kopii. */
function cardTip(c: { id: string; stacks: number }): Tip {
  const def = CARD_BY_ID[c.id];
  const lines: [string, number][] = [[def.desc, C.white]];
  if (c.stacks > 1) lines.push([`x${c.stacks}: the effect stacks`, C.lime]);
  return { title: def.name, col: def.cursed ? C.hotpink : rarityColor(def.rarity, 0), tag: def.tags.join(' / '), lines };
}

/** Opis pasywki: premia za poziom, po ewolucji także jej dodatek. */
function passiveTip(p: { id: string; level: number; evo?: boolean }): Tip {
  const def = PASSIVE_BY_ID[p.id], lines: [string, number][] = [[passiveDesc(def), C.white]];
  // Ewolucja dokłada się do premii z poziomów.
  if (p.evo) lines.push([def.evo.desc, C.yellow]);
  return { title: p.evo ? def.evo.name : def.name, col: p.evo ? C.gold : C.white, tag: `poz. ${p.level}`, lines };
}

/**
 * Miejsce podpowiedzi w każdej nakładce (na mapie wyprawy podaje je ExpeditionMapView.hintBox): wolny pas pod przyciskami albo obok nich, tak żeby nie zasłaniała tytułu,
 * legendy ani przycisków (podpis z klawiszami pod spodem może przykryć, podpowiedź mówi to samo).
 */
const HINT_BOX: Partial<Record<string, HintBox>> = {
  // Listy dużych wierszy: pasek tytułu nad wierszami (na dole przyciski sięgają pełnej szerokości), do licznika „Nagrody 14/14” w rogu.
  levelup: { x: 118, y: -1, w: 298 },
  cards: { x: 160, y: -1, w: 256 },
  power: { x: 118, y: -1, w: 298 },
  loot: { x: 8, y: 206, w: 300 },
  shop: { x: 6, y: 232, w: 266, up: true },
  anvil: { x: 180, y: 247, w: 296, up: true }, // pasek opisu pod działaniami (ui/anvil.ts INFO_Y)
};

/** Szerokość komunikatu w grze: na środku, obok „Nowy przedmiot [I]” z lewej (sięga do x = 90). */
const PLAY_TOAST_W = 290;
/** Górna krawędź komunikatu na mapie Ekspedycji: pod nagłówkiem. */
const MAP_TOAST_Y = 30;

/** Zakładki ekranu końca runu i panel pod nimi. */
const END_TABS = ['Summary', 'Highlights', 'Obrażenia', 'Damage taken', 'Wykres DPS', 'Build'];
/** Ocena runu (0.64, pomysł z BoardUI: wynik z rozbiciem): litera od progu punktów, kolor litery. */
const GRADES: [string, number, number][] = [['S', 90, C.gold], ['A', 75, C.lime], ['B', 60, C.cyan], ['C', 40, C.lgray], ['D', 0, C.salmon]];
const END_X = 12, END_W = W - 24, END_BOTTOM = 216;
/** Ekran końca: najwięcej linii listy odblokowań nad panelem i wysokość panelu, od której kafelki Highlights mają ikony. */
const END_UNLOCK_LINES = 2;
const END_TILE_FULL = 64;
/** Od tej wysokości wnętrza panelu zakładka Summary mieści pięć wierszy oceny jeden pod drugim. */
const END_SUMMARY_FULL = 63;

/** Fakty ekranu końca: napisy w swoich kolorach obok siebie, wyśrodkowane; kolejna linia dopiero, gdy brakuje miejsca. */
type InfoSeg = [string, number];
const INFO_W = W - 24, INFO_GAP = 14;
function infoRows(segs: InfoSeg[]): InfoSeg[][] {
  const rows: InfoSeg[][] = [];
  let w = Infinity;
  for (const seg of segs) {
    const sw = textWidth(seg[0]);
    if (w + INFO_GAP + sw > INFO_W) { rows.push([seg]); w = sw; } else { rows[rows.length - 1].push(seg); w += INFO_GAP + sw; }
  }
  return rows;
}
function drawInfoRow(r: Renderer, row: InfoSeg[], y: number): void {
  const total = row.reduce((sum, [t]) => sum + textWidth(t), 0) + (row.length - 1) * INFO_GAP, scale = Math.min(1, INFO_W / total);
  let x = W / 2 - (total * scale) / 2;
  for (const [t, col] of row) { drawText(r.g, t, x, y, col, { shadow: C.black, scale }); x += (textWidth(t) + INFO_GAP) * scale; }
}
/** Ekran końca przyjmuje wejście po chwili: gracz zwykle jeszcze wciska unik (Spacja / A = też potwierdzenie). */
const END_DELAY = 0.6;
/**
 * Blokada klawiszy wspólnych z walką (s, core/input.ts guardCombat) na ekranach otwieranych z walki: koniec runu (liczona
 * od ostatniej klatki animacji śmierci, więc obejmuje END_DELAY) i nagrody (obejmuje OVERLAY_DELAY). Spam ją przedłuża.
 */
const END_GUARD = 1.5;
const REWARD_GUARD = 0.6;
/** Bufor naciśnięć umiejętności w zatrzymaniu klatki i opóźnieniu nakładki (s). */
const CAST_BUFFER = 0.15;
/** Nagroda, która przyszła do tylu s po końcu serii, dołącza do licznika „Rewards N/M” (0.63, playtest: „3/3”, potem karta za elitę). */
const REWARD_JOIN = 2;
const CAST_KEYS: Action[] = ['q', 'e', 'dash', 'ult'];
/** Nakładki nagród i klawisze wyboru buforowane w ich opóźnieniu (pickBuf); ostatnie naciśnięcie wygrywa. */
const PICK_STATES = new Set<State>(['levelup', 'cards', 'power', 'relic', 'loot']);
const PICK_KEYS: Action[] = ['confirm', 'n1', 'n2', 'n3', 'n4'];
