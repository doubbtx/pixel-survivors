import { BAL } from '../data/balance';
import { WEAPON_BY_ID } from '../data/weapons';
import { BIOME_MINIBOSS } from '../data/enemies';
import { currentMap, isCombat, mapReward, nextLanes, type NodeKind } from '../data/expedition';
import { heroMeta, heroTree, nodeCost, nodeUnlocked } from '../data/meta';
import { ALL_UNLOCKS, POWERS, heroUnlocked } from '../data/unlocks';
import { HEROES } from '../data/heroes';
import { itemScore } from '../data/items';
import { ELIXIR_BY_ID } from '../data/shop';
import type { CardDef } from '../data/cards';
import type { Item } from '../data/items';
import { Rng } from '../core/rng';
import type { Action } from '../core/input';
import { generateOptions, optionScore, type Option } from '../systems/levelup';
import { buyElixir, buyItem, buyService } from '../systems/shop';
import { forgeAttempt, forgeBlock, forgeChance, type ForgeOpts } from '../systems/forge';
import { GameScreen } from '../ui/game-screen';
import type { App, Screen } from '../ui/app';

/**
 * Symulowani gracze (tylko serwer deweloperski, uruchamia scripts/players.cjs): osiem typów różniących się refleksem,
 * spostrzegawczością, wyborem ulepszeń, trasą i zakupami. W odróżnieniu od dev/bot.ts mogą zginąć, więc mierzą trudność.
 * To modele, nie ludzie: pokazują różnice między stylami i regresje, a nie to, czy gra bawi.
 */
export type PlayerId = 'beginner' | 'casual' | 'expert' | 'exploiter' | 'afk' | 'speedrunner' | 'unlucky' | 'completionist';
type Taste = 'random' | 'casual' | 'best' | 'economy' | 'defence' | 'speed' | 'novelty';

interface Profile {
  name: string;
  /** Refleks (s): tyle mija od zobaczenia sytuacji do ruchu. */
  react: number;
  /** Jaką część wrogich pocisków w ogóle zauważa. */
  see: number;
  /** Na ile sekund do przodu przewiduje. */
  horizon: number;
  /** Szansa, że w danej decyzji pójdzie w przypadkową stronę. */
  slip: number;
  /** Średni odstęp prób użycia umiejętności (s; 0 = nie używa) i czy czeka na dobry moment. */
  cast: number;
  timing: boolean;
  /** Szansa na unik, gdy trafienie jest nieuchronne. */
  dash: number;
  taste: Taste;
  /** Waga węzłów mapy (brak = 1) i czy trasa zależy od HP i złota. */
  route: Partial<Record<NodeKind, number>>;
  plans: boolean;
  /** Zakupy w sklepie i kucie; najniższa akceptowana szansa kucia (1 = tylko pewne). */
  shops: boolean;
  forge: number;
  /** Jak chętnie zbacza do zadań, kapliczek, portali i skrzyń (0 = wcale). */
  explore: number;
  still?: boolean;
  /** Wczytuje grę ponownie, gdy zaraz zginie. */
  reloads?: boolean;
  /** Dostaje najsłabszą z trzech wylosowanych ofert. */
  unlucky?: boolean;
}

const CASUAL: Omit<Profile, 'name'> = {
  react: 0.3, see: 0.75, horizon: 0.6, slip: 0.06, cast: 1.6, timing: false, dash: 0.35, taste: 'casual',
  route: { treasure: 3, rest: 2, shop: 2 }, plans: true, shops: true, forge: 0.9, explore: 0.5,
};
const EXPERT: Omit<Profile, 'name'> = {
  react: 0.17, see: 0.98, horizon: 0.9, slip: 0, cast: 0.25, timing: true, dash: 0.9, taste: 'best',
  route: { treasure: 6, shop: 4, anvil: 4, shrine: 3, elite: 2, secret: 6 }, plans: true, shops: true, forge: 0.6, explore: 0.6,
};

export const PLAYERS: Record<PlayerId, Profile> = {
  beginner: { name: 'Początkujący', react: 0.45, see: 0.45, horizon: 0.35, slip: 0.18, cast: 3.5, timing: false, dash: 0.1, taste: 'random', route: {}, plans: false, shops: false, forge: 1, explore: 0.3 },
  casual: { name: 'Niedzielny', ...CASUAL },
  expert: { name: 'Ekspert', ...EXPERT },
  exploiter: { name: 'Kombinator', ...EXPERT, taste: 'economy', route: { treasure: 9, shop: 7, anvil: 6, secret: 9, shrine: 3, rest: 3 }, forge: 0.3, reloads: true },
  afk: { name: 'AFK', ...CASUAL, still: true, cast: 0, dash: 0, taste: 'defence', route: { rest: 4, treasure: 4, shop: 3, shrine: 3 }, explore: 0 },
  speedrunner: { name: 'Speedrunner', ...EXPERT, taste: 'speed', route: { treasure: 6, shrine: 6, rest: 5, shop: 4, anvil: 4 }, shops: false, forge: 1, explore: 0 },
  unlucky: { name: 'Pechowiec', ...CASUAL, unlucky: true },
  completionist: { name: 'Kolekcjoner', ...EXPERT, react: 0.24, see: 0.9, dash: 0.6, taste: 'novelty', route: { secret: 9, vault: 5, hunt: 4, dungeon: 4, elite: 3, treasure: 3, anvil: 3, shrine: 3 }, explore: 1 },
};

/** Waga wyboru kart i pasywek dla gustu: tagi synergii (nazwy z data/cards.ts) i id pasywek. */
const LIKES: Partial<Record<Taste, { tags: string[]; passives: string[] }>> = {
  defence: { tags: ['Tarcze', 'Życie'], passives: ['armor', 'heart', 'herb', 'fang'] },
  economy: { tags: [], passives: ['horseshoe', 'clover', 'magnet'] },
  speed: { tags: ['Szybkość', 'Pociski'], passives: ['might', 'fury', 'wings', 'dup'] },
};
const ECO_STATS = ['luck', 'greed', 'growth', 'choices', 'magnet'] as const;
const DEF_STATS = ['maxHp', 'regen', 'armor', 'lifesteal'] as const;
const GOALS = new Set(['portal', 'shrine', 'sword', 'stairs', 'barrow', 'grove', 'fountain']);
/** Mapa dłuższa niż tyle s = nie do przejścia tym stylem. */
const STUCK_MAP = 900;
const DIRS = Array.from({ length: 16 }, (_, i) => [Math.cos((i / 16) * Math.PI * 2), Math.sin((i / 16) * Math.PI * 2)]);

/** Walka z bossem: czas (s), trafienia w gracza i w % maks. HP: obrażenia, ile pochłonęła tarcza, ile wyleczono; `won` = boss padł. */
export interface BossFight { node: string; t: number; hits: number; taken: number; shield: number; healed: number; level: number; won: boolean }

export interface PlayerRun {
  type: PlayerId; hero: string; result: string; act: number; maps: number; time: number; level: number; kills: number;
  /** Co zabiło, udział źródeł w otrzymanych obrażeniach, wczytania zapisu, czasy walk z bossami i mapy (rodzaj, czas, najniższe HP). */
  death?: string; taken: [string, number][]; reloads: number; bosses: BossFight[]; log: string[];
  gold: number; build: string[]; unlocked: string[]; missing: number; achievements: number;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export class SimPlayer {
  readonly runs: PlayerRun[] = [];
  done = false;
  private readonly p: Profile;
  private readonly rnd: Rng;
  private gs: any = null;
  private wait = 0;
  /** Decyzje ruchu w drodze (refleks): kiedy zadziałają i w którą stronę. */
  private queue: { at: number; x: number; y: number; dash: boolean }[] = [];
  private move = [0, 0];
  private thinkAt = 0;
  private castAt = 0;
  private noticed = new WeakMap<object, { t: number; seen: boolean }>();
  private bites = new WeakMap<object, { x: number; y: number; t: number; r: number }>();
  /** Zapowiedziane ataki po linii (szarże, strzały Skorpiona, płomienie): jeden wpis na atak, żeby zauważyć go albo przeoczyć raz. */
  private aims = new WeakMap<object, { t: number }>();
  private seenView: unknown = null;
  private taken = new Set<string>();
  private reloads = 0;
  private reloadAt = -99;
  private bosses: BossFight[] = [];
  /** Stan na początku trwającej walki z bossem. */
  private fight: { t: number; hits: number; taken: number; healed: number; hp: number; run: any } | null = null;
  private log: string[] = [];
  private mapT = 0;
  private hpMin = 1;
  private node = '';
  private startUnlocks: string[] = [];

  /** `runs` = ile wypraw pod rząd na tym samym zapisie (rozwój i odblokowania zostają); `open` = wszystko odblokowane od początku; `acts` = koniec próby po tylu aktach; `power` = Pełnia mocy od pierwszej wyprawy. */
  constructor(private readonly app: App, private readonly type: PlayerId, private readonly hero: string, seed: number,
    private readonly count: number, private readonly tier: number, private readonly scum: boolean, open: boolean, private readonly acts = 9, power = false) {
    this.p = PLAYERS[type];
    this.rnd = new Rng(seed * 7919 + 13);
    if (open) app.save.unlocks = [...ALL_UNLOCKS];
    if (power) app.save.unlocks.push(...POWERS.map((u) => u.id));
  }

  /** Wołane co krok przed `screen.update`. */
  tick(screen: Screen | null, dt: number): void {
    if (this.done) return;
    if (!(screen instanceof GameScreen)) { this.start(); return; }
    this.gs = screen;
    const gs = this.gs, run = gs.run, state: string = gs.state;
    if (state === 'end') { this.finish(run.outcome === 'dead' ? 'dead' : 'won'); return; }
    if (run.expedition.act > this.acts) { this.finish('stop'); return; }
    if (state === 'play') { this.play(run, dt); return; }
    this.queue.length = 0;
    this.wait -= dt;
    if (this.wait > 0 || gs.delay > 0) return;
    this.wait = 0.15;
    this.choose(state, run);
  }

  private press(a: Action): void { this.app.input.botPress(a); }
  private pickKey(i: number): void { this.press((['n1', 'n2', 'n3', 'n4'] as const)[i]); }
  private weighted(w: number[]): number {
    let r = this.rnd.next() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < w.length; i++) if ((r -= w[i]) < 0) return i;
    return w.length - 1;
  }

  // --- wybory poza walką ---

  private choose(state: string, run: any): void {
    switch (state) {
      case 'levelup': this.levelUp(run); break;
      case 'cards': this.card(run, this.gs.cardPick); break;
      case 'power': case 'relic': this.press('confirm'); break;
      case 'loot': {
        const it = this.gs.loot.item as Item, better = itemScore(it) > itemScore(run.equipment[run.slotFor(it)]);
        const wear = this.p.taste === 'random' ? this.rnd.chance(0.5) : better;
        this.gs.loot.menu.sel = wear ? 0 : run.bag.length < BAL.bagSize ? 1 : 2;
        this.press('confirm');
        break;
      }
      case 'map': this.map(run); break;
      case 'shop':
        if (this.gs.shop.cardPick) { this.card(run, this.gs.shop.cardPick); break; }
        if (this.p.shops && this.seenView !== this.gs.shop) { this.seenView = this.gs.shop; this.shopping(run); if (this.gs.shop.cardPick) break; }
        this.press('back');
        break;
      case 'anvil': if (this.p.shops) this.smith(run); this.press('back'); break;
      case 'pause': this.press('pause'); break;
      default: this.press('back');
    }
  }

  private optionValue(run: any, o: Option): number {
    const like = LIKES[this.p.taste];
    let s = optionScore(run, o);
    if (like?.passives.includes(o.id)) s += 45;
    if (like && o.tags.some((t) => like.tags.includes(t))) s += 20;
    if (this.p.taste === 'novelty' && !this.taken.has(o.id)) s += 25;
    // Ekspert dba o przeżycie: do kilku poziomów obrony pasywki HP i pancerza są tak dobre jak ulepszenie broni.
    if (this.p.taste === 'best' && (o.id === 'heart' || o.id === 'armor')) s += 14;
    return s;
  }

  private levelUp(run: any): void {
    const v = this.gs.levelUp;
    if (this.p.unlucky && this.seenView !== v) {
      this.seenView = v;
      const worth = (os: Option[]) => Math.max(...os.map((o) => optionScore(run, o)));
      for (let i = 0; i < 2; i++) { const alt = generateOptions(run, v.options.length); if (alt.length && worth(alt) < worth(v.options)) v.options = alt; }
    }
    const os: Option[] = v.options;
    if (!os.length) { this.press('skip'); return; }
    let i = this.rnd.int(0, os.length - 1);
    if (this.p.taste !== 'random' && !(this.p.taste === 'casual' && this.rnd.chance(0.3))) {
      const vals = os.map((o) => this.optionValue(run, o));
      i = vals.indexOf(Math.max(...vals));
      if (vals[i] < 24 && run.rerolls > 0 && this.p.taste !== 'casual') { this.press('reroll'); return; }
    }
    this.taken.add(os[i].id);
    this.pickKey(i);
  }

  private card(run: any, v: any): void {
    const cards: CardDef[] = v.cards;
    if (this.p.unlucky && this.seenView !== v) {
      this.seenView = v;
      cards.sort((a, b) => this.cardValue(run, a) - this.cardValue(run, b));
      if (cards.length > 1) cards.pop(); // najlepsza karta oferty „nie trafiła się”
    }
    const vals = cards.map((c) => this.cardValue(run, c));
    const i = this.p.taste === 'random' || (this.p.taste === 'casual' && this.rnd.chance(0.3)) ? this.rnd.int(0, cards.length - 1) : vals.indexOf(Math.max(...vals));
    this.taken.add(cards[i].id);
    this.pickKey(i);
  }

  private cardValue(run: any, c: CardDef): number {
    const st = { ...c.stats, ...c.mul } as Record<string, number>, like = LIKES[this.p.taste];
    let s = c.cursed ? -8 : 0;
    for (const t of c.tags) s += Math.min(6, run.tagPts[t] ?? 0) * 0.6 + (like?.tags.includes(t) ? 6 : 0);
    if (this.p.taste === 'economy') { s += ECO_STATS.filter((k) => st[k]).length * 8; if (Object.keys(c.flags ?? {}).some((f) => /gold|luck|loot|shard/i.test(f))) s += 8; }
    if (this.p.taste === 'defence') { s += DEF_STATS.filter((k) => (st[k] ?? 0) > 0).length * 6; }
    if (this.p.taste === 'novelty' && !this.app.save.collection.picks[c.id]) s += 12;
    return s;
  }

  private map(run: any): void {
    const ex = run.expedition, v = this.gs.map;
    if (ex.offer) { this.pickKey(this.rnd.int(0, ex.offer.ids.length - 1)); return; }
    const lanes = nextLanes(ex);
    if (!lanes.length) return;
    if (ex.path.length === 0 && ex.act === 1 && (ex.tier ?? 0) !== Math.min(this.tier, ex.maxTier ?? 0)) { this.pickKey(Math.min(this.tier, ex.maxTier ?? 0)); return; }
    const row = ex.map[ex.path.length], hp = run.player.hp / run.stats.maxHp;
    const w = lanes.map((l) => {
      const m = row[l], k: NodeKind = m.kind;
      let x = this.p.route[k] ?? 1;
      if (this.p.plans) {
        if (k === 'rest') x *= hp < 0.5 ? 5 : hp > 0.85 ? 0.4 : 1;
        if (k === 'shop' && run.gold < 60) x *= 0.3;
        if ((k === 'elite' || k === 'hunt' || k === 'ambush') && hp < 0.6) x *= 0.3;
        if (this.p.taste === 'economy' && isCombat(k)) x += mapReward(m) / 20;
        x = x * x; // plan: zwykle najlepszy węzeł, czasem inny
      }
      return x;
    });
    v.sel = this.weighted(w);
    this.press('confirm');
  }

  private shopping(run: any): void {
    const hp = run.player.hp / run.stats.maxHp;
    if (hp < 0.6) buyService(run, 'potion');
    run.shop.items.forEach((it: Item | null, i: number) => {
      if (it && itemScore(it) > itemScore(run.equipment[run.slotFor(it)]) + 1 && buyItem(run, i).ok && run.bag.includes(it)) run.equip(it);
    });
    const want = this.p.taste === 'defence' ? DEF_STATS : this.p.taste === 'economy' ? ECO_STATS : null;
    for (const id of [...run.shop.elixirs]) if (!want || (want as readonly string[]).includes(ELIXIR_BY_ID[id].stat)) buyElixir(run, id);
    if (this.p.taste === 'economy' || this.p.taste === 'novelty') buyService(run, 'reroll');
    this.gs.shop.buy({ kind: 'service', id: 'card' }); // przez widok: karta wymaga wyboru
  }

  private smith(run: any): void {
    const o: ForgeOpts = { bless: false, dragon: false, talisman: false, risk: false };
    for (const slot of ['weapon', 'armor', 'helmet', 'gloves', 'boots', 'amulet', 'ring1', 'ring2']) {
      for (let i = 0; i < 6; i++) {
        const it = run.equipment[slot] as Item | null;
        if (!it || forgeBlock(run, it, o) || forgeChance(it, o).total < this.p.forge) break;
        forgeAttempt(run, it, o);
      }
    }
  }

  // --- walka ---

  private play(run: any, dt: number): void {
    const inp = this.app.input, p = run.player, now = run.totalTime, hp = p.hp / run.stats.maxHp;
    this.track(run, dt, hp);
    if (run.time > STUCK_MAP) { this.finish('stuck'); return; }
    // Kombinator: tuż przed śmiercią „Zapisz i wyjdź” i „Kontynuuj” (plansza wraca bez wrogów).
    if (this.p.reloads && this.scum && hp < 0.3 && now - this.reloadAt > 3 && !run.dungeon && run.enemies.count > 8
      && !(run.pendingLevels + run.pendingCards.length + run.pendingLoot.length + run.pendingPowers + run.pendingRelics)) { this.reload(); return; }
    if (now >= this.thinkAt) {
      this.thinkAt = now + Math.max(0.08, this.p.react * 0.5);
      const d = this.decide(run);
      this.queue.push({ at: now + this.p.react, ...d });
    }
    while (this.queue.length && this.queue[0].at <= now) {
      const q = this.queue.shift()!;
      this.move = [q.x, q.y];
      if (q.dash) this.press('dash');
    }
    if (this.move[0] || this.move[1]) inp.botMove(this.move[0], this.move[1]);
    if (this.p.cast > 0 && now >= this.castAt) {
      this.castAt = now + this.p.cast * (0.6 + this.rnd.next() * 0.8);
      let near = 0;
      for (const e of run.enemies.items) if (!e.dead && Math.hypot(e.x - p.x, e.y - p.y) < 100) near += e.boss || e.elite ? 4 : 1;
      if (!this.p.timing) this.press((['q', 'e', 'ult'] as const)[this.rnd.int(0, 2)]);
      else { if (near >= 3) { this.press('q'); this.press('e'); } if (near >= 8 || run.boss || hp < 0.4) this.press('ult'); }
    }
  }

  /** Kierunek ruchu: 16 stron i postój, każda oceniona przez przewidziane trafienia, tłok i cel. */
  private decide(run: any): { x: number; y: number; dash: boolean } {
    const p = run.player, P = this.p, stay = { x: 0, y: 0, dash: false };
    if (P.still && !run.dungeon?.cleared) return stay;
    if (this.rnd.chance(P.slip)) { const d = DIRS[this.rnd.int(0, 15)]; return { x: d[0], y: d[1], dash: false }; }
    const speed = run.stats.speed * BAL.speedMul(run.stats.speedBonus);
    // Doświadczony gracz uwzględnia, gdzie będzie, zanim ręka zareaguje.
    const lead = P.timing ? P.react : 0, x0 = p.x + this.move[0] * speed * lead, y0 = p.y + this.move[1] * speed * lead;
    const melee = ['cleave', 'lash'].includes(WEAPON_BY_ID[run.hero.weapon]?.kind ?? ''), want = melee ? 30 : 85;
    const foes: any[] = [];
    let close: any = null, cd = Infinity;
    for (const e of run.enemies.items) {
      if (e.dead || e.hidden) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < cd) { cd = d; close = e; }
      if (d < 130) foes.push(e);
    }
    const shots: any[] = [];
    for (const b of run.bullets.items) if (Math.hypot(b.x - p.x, b.y - p.y) < 150 && this.notices(b)) shots.push(b);
    const zones = run.strikes.filter((s: any) => s.t < P.horizon + 0.6 && Math.hypot(s.x - p.x, s.y - p.y) < 120 && this.notices(s));
    // Topielec pod błotem: krąg ugryzienia widać na ekranie jak każdą strefę.
    for (const e of run.enemies.items) {
      if (e.dead || !e.hidden || e.def.behavior !== 'burrow' || e.phase !== 2) { this.bites.delete(e); continue; }
      const z = this.bites.get(e) ?? { x: e.tx, y: e.ty, t: 0, r: BAL.biomeEnemies.burrowR };
      z.t = e.actT;
      this.bites.set(e, z);
      if (Math.hypot(z.x - p.x, z.y - p.y) < 120 && this.notices(z)) zones.push(z);
    }
    const lanes = this.lanes(run);
    const goal = this.goal(run), T = [0.25, 0.5, 0.75, 1].map((f) => f * P.horizon);
    const arena = run.arena as { x: number; y: number; r: number } | null;
    let best = stay, top = -Infinity, danger = 0;
    for (let i = -1; i < 16; i++) {
      const dx = i < 0 ? 0 : DIRS[i][0], dy = i < 0 ? 0 : DIRS[i][1];
      let s = i < 0 ? -0.05 : 0, hits = 0;
      for (const t of T) {
        const x = x0 + dx * speed * t, y = y0 + dy * speed * t, at = t + lead, late = 1.4 - t / P.horizon;
        for (const b of shots) {
          const d = Math.hypot(b.x + b.vx * at - x, b.y + b.vy * at - y), hit = b.radius + BAL.playerBulletR + 3;
          if (d < hit) hits += 1.2 * late; else if (d < hit + 8) s -= 0.12 * late;
        }
        for (const e of foes) {
          const d = Math.max(0, Math.hypot(e.x - x, e.y - y) - e.speed * at * 0.8), hit = e.radius + p.r + 3;
          if (d < hit) hits += (e.boss ? 1.5 : 0.7) * late; else if (d < hit + 25) s -= (e.boss ? 0.3 : 0.1) * (1 - (d - hit) / 25);
        }
        for (const z of zones) if (Math.hypot(z.x - x, z.y - y) < (z.r ?? BAL.levelEvents.stormR) + p.r) hits += z.t < at + 0.25 ? 1.5 : 0.3;
        for (const l of lanes) {
          const rx = x - l.x, ry = y - l.y, along = rx * l.ux + ry * l.uy;
          if (along < -l.r || along > l.len + l.r) continue;
          const off = Math.abs(rx * l.uy - ry * l.ux);
          if (off < l.r) hits += 1.2 * late; else if (off < l.r + 6) s -= 0.12 * late;
        }
        if (arena && Math.hypot(x - arena.x, y - arena.y) > arena.r - 12) s -= 0.4;
      }
      for (const t of run.terrain) if (t.kind === 'spikes' && Math.hypot(t.x - x0 - dx * 16, t.y - y0 - dy * 16) < t.r + p.r) s -= 0.6;
      if (i === -1 || (dx === this.move[0] && dy === this.move[1])) danger = Math.max(danger, hits);
      s -= hits;
      if (goal) s += 0.5 * goal.w * (Math.hypot(goal.x - x0, goal.y - y0) - Math.hypot(goal.x - x0 - dx * 20, goal.y - y0 - dy * 20)) / 20;
      // Zasięg broni: podejść, gdy nikogo nie ma w pobliżu; broń dystansowa trzyma odstęp.
      if (close && cd > want) s += (goal ? 0.1 : 0.3) * ((close.x - x0) * dx + (close.y - y0) * dy) / (cd || 1);
      if (s > top) { top = s; best = { x: dx, y: dy, dash: false }; }
    }
    best.dash = danger >= 1 && this.rnd.chance(P.dash);
    return best;
  }

  /**
   * Pasy zapowiedzianych ataków, które widać na ekranie (game/render.ts drawTell, drawBossTell): szarża dzika, Odbicia, elity,
   * strażnika i bossa, zablokowana linia Skorpiona, stożek Salamandry, a także miejsce lądowania Ropuchy i lont Kamikaze.
   */
  private lanes(run: any): { x: number; y: number; ux: number; uy: number; len: number; r: number }[] {
    const p = run.player, B = BAL.biomeEnemies, out: { x: number; y: number; ux: number; uy: number; len: number; r: number }[] = [];
    for (const e of run.enemies.items) {
      if (e.dead || e.hidden || e.dashT <= 0 || Math.hypot(e.x - p.x, e.y - p.y) > 270) { this.aims.delete(e); continue; }
      const kind = e.def.behavior, body = e.radius * e.scale + p.r + 2, shot = 3 + BAL.playerBulletR + 2;
      // Skorpion celuje za graczem, więc schodzić z linii warto dopiero po zablokowaniu kąta.
      if (kind === 'sniper' && e.dashT > B.snipeAim * 0.4) { this.aims.delete(e); continue; }
      const a = this.aims.get(e) ?? { t: 0 };
      a.t = e.dashT;
      this.aims.set(e, a);
      if (!this.notices(a)) continue;
      const add = (ang: number, len: number, r: number) => out.push({ x: e.x, y: e.y, ux: Math.cos(ang), uy: Math.sin(ang), len, r });
      if (kind === 'sniper') add(e.shootA, 260, shot);
      else if (kind === 'flamer') for (const k of [-0.7, 0, 0.7]) add(e.shootA + k * B.flameCone, 60, shot + 3);
      else if (kind === 'leaper') out.push({ x: e.tx, y: e.ty, ux: 1, uy: 0, len: 0, r: body });
      else if (kind === 'kamikaze') out.push({ x: e.x, y: e.y, ux: 1, uy: 0, len: 0, r: BAL.newEnemies.kamikazeR + p.r });
      else {
        const go = kind === 'charger' ? B.chargeTime : kind === 'orbiter' ? B.orbitTime : e.elite && kind !== 'warden' && !e.boss ? 0.4 : 0.5;
        add(Math.atan2(e.dvy, e.dvx), Math.hypot(e.dvx, e.dvy) * Math.min(e.dashT, go), body);
      }
    }
    return out;
  }

  /** Pocisk albo strefa: gracz zauważa je raz (pula obiektów, więc po ponownym użyciu losowane od nowa). */
  private notices(o: any): boolean {
    const t = o.t ?? 0, was = this.noticed.get(o);
    if (was && (o.radius === undefined ? was.t >= t : t >= was.t)) { was.t = t; return was.seen; }
    const seen = this.rnd.chance(this.p.see);
    this.noticed.set(o, { t, seen });
    return seen;
  }

  /** Dokąd iść, gdy jest bezpiecznie: wyjście z lochu, obiekty i zadania, skrzynie, mięso przy niskim HP, kryształy. */
  private goal(run: any): { x: number; y: number; w: number } | null {
    const p = run.player, hp = p.hp / run.stats.maxHp, P = this.p;
    let best: { x: number; y: number; w: number } | null = null, bv = 0;
    const add = (o: { x: number; y: number }, v: number, reach: number) => {
      const d = Math.hypot(o.x - p.x, o.y - p.y), s = v * (1 - d / reach);
      if (d < reach && s > bv) { bv = s; best = { x: o.x, y: o.y, w: Math.min(1.4, 0.6 + v * 0.2) }; }
    };
    for (const o of run.mapObjects) if (o.kind === 'exit') add(o, 9, 2000); else if (GOALS.has(o.kind) && !run.boss && hp > 0.5) add(o, 3 * P.explore, 500);
    if (run.task && P.explore > 0 && hp > 0.5 && (!run.task.started || ['totem', 'circle'].includes(run.task.def.kind))) add(run.task, 3.5 * P.explore, 500);
    if (P.taste === 'speed' && run.boss) add(run.boss, 0.8, 400);
    for (const k of run.pickups.items) add(k, k.kind === 'meat' ? (hp < 0.7 ? 5 : 0.3) : 2.5, 260);
    for (const g of run.gems.items) if (!g.flying) add(g, 1, 170);
    return best;
  }

  private reload(): void {
    this.reloads++;
    this.reloadAt = this.gs.run.totalTime;
    this.gs.saveSlot(true);
    this.queue.length = 0;
    this.gs = new GameScreen(this.app, this.gs.heroId, 'expedition', JSON.parse(JSON.stringify(this.app.save.slots.expedition)));
    this.app.go(this.gs);
  }

  // --- pomiar i kolejne runy ---

  private track(run: any, dt: number, hp: number): void {
    const map = currentMap(run.expedition);
    const node = `${run.expedition.act}.${run.expedition.path.length} ${map?.kind}`;
    if (node !== this.node) { this.endMap(); this.node = node; }
    this.mapT += dt;
    this.hpMin = Math.min(this.hpMin, hp);
    const boss = run.boss ?? run.enemies.items.find((e: any) => !e.dead && BIOME_MINIBOSS.includes(e.def.id) && run.levelInfo.objective.kind === 'hunt');
    if (boss && !this.fight) this.fight = { t: 0, hits: run.runHits, taken: run.takenSoFar(), healed: run.healed, hp: run.player.hp, run };
    else if (!boss && this.fight) this.endFight(run, true);
    if (this.fight) this.fight.t += dt;
  }

  private endFight(run: any, won: boolean): void {
    const f = this.fight!, pct = (v: number) => Math.round((v / run.stats.maxHp) * 100), taken = run.takenSoFar() - f.taken, healed = run.healed - f.healed;
    this.fight = null;
    // Po wczytaniu zapisu liczniki obrażeń są zerowane, więc ta walka nie daje pomiaru.
    if (f.run !== run) return;
    const lost = f.hp + healed - Math.max(0, run.player.hp);
    this.bosses.push({ node: this.node, t: Math.round(f.t), hits: run.runHits - f.hits, taken: pct(taken), shield: pct(Math.max(0, taken - lost)), healed: pct(healed), level: run.level, won });
  }

  private endMap(): void {
    if (this.node) this.log.push(`${this.node} ${Math.round(this.mapT)}s ${Math.round(Math.max(0, this.hpMin) * 100)}%`);
    this.mapT = 0; this.hpMin = 1;
  }

  private finish(result: string): void {
    const run = this.gs.run, save = this.app.save;
    this.endMap();
    if (this.fight) this.endFight(run, false);
    if (result === 'stuck' || result === 'stop') this.gs.onRunOver();
    const all = [...run.takenBySource.entries()] as [string, number][], sum = all.reduce((a, [, v]) => a + v, 0) || 1;
    this.runs.push({
      type: this.type, hero: run.hero.id, result, act: run.expedition.act, maps: run.expedition.cleared, time: Math.round(run.totalTime), level: run.level, kills: run.kills,
      death: result === 'dead' ? run.killedBy?.src : undefined, taken: all.sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => [k, Math.round((v / sum) * 100) / 100]),
      reloads: this.reloads, bosses: this.bosses, log: this.log, gold: Math.round(run.gold),
      build: [...run.weapons.map((w: any) => `${w.def.id}${w.level}`), ...run.passives.map((x: any) => `${x.id}${x.level}`)],
      unlocked: save.unlocks.filter((id) => !this.startUnlocks.includes(id)), missing: ALL_UNLOCKS.filter((id) => !save.unlocks.includes(id)).length, achievements: save.achievements.length,
    });
    this.start();
  }

  /** Rozwój między wyprawami: najtańszy dostępny węzeł, dopóki starcza esencji. */
  private spend(hero: string): void {
    const h = heroMeta(this.app.save.meta, hero), tree = heroTree(hero);
    for (;;) {
      const next = tree.filter((n) => (h.nodes[n.id] ?? 0) < n.max && nodeUnlocked(h, tree, n))
        .map((n) => ({ n, cost: nodeCost(n, h.nodes[n.id] ?? 0) })).sort((a, b) => a.cost - b.cost)[0];
      if (!next || next.cost > h.essence) return;
      h.essence -= next.cost;
      h.nodes[next.n.id] = (h.nodes[next.n.id] ?? 0) + 1;
    }
  }

  private start(): void {
    if (this.runs.length >= this.count) { this.done = true; return; }
    // Kolekcjoner gra kolejnymi odblokowanymi bohaterami, reszta zostaje przy swoim.
    const open = HEROES.filter((h) => heroUnlocked(this.app.save, h.id)).map((h) => h.id);
    const hero = this.type === 'completionist' && this.runs.length ? open[this.runs.length % open.length] : this.hero;
    this.spend(hero);
    this.app.save.slots.expedition = null;
    this.startUnlocks = [...this.app.save.unlocks];
    this.queue = []; this.move = [0, 0]; this.thinkAt = this.castAt = 0; this.reloads = 0; this.reloadAt = -99;
    this.bosses = []; this.fight = null; this.log = []; this.node = ''; this.mapT = 0; this.hpMin = 1;
    this.gs = new GameScreen(this.app, hero, 'expedition');
    this.app.go(this.gs);
  }
}
