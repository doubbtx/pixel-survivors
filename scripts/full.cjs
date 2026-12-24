/**
 * Pełny test rozgrywki: cała Ekspedycja (z aktem 4), długi Endless i losowe klawisze w sklepie, kowadle, ekwipunku i pauzie.
 * Gra bot (src/dev/bot.ts), ale kroki idą tak szybko, jak pozwala procesor (bez czekania na klatki), a skrypt pilnuje stanu:
 *  - liczby gracza, wrogów i pocisków skończone, HP w zakresie, złoto i odłamki nieujemne,
 *  - zapis: co kilka minut gry i na mapie „zamyka” grę i wznawia ją z localStorage, porównując stan przed i po,
 *  - zacięcia: ekran bez postępu przez `STUCK` s czasu ekranu,
 *  - rysowanie: `render()` co `DRAW` kroków (błędy brakujących sprite'ów).
 *
 *   npm run dev                      (w drugim terminalu)
 *   node scripts/full.cjs mode=expedition              (wszyscy bohaterowie, nietykalny bot, do końca aktu 4)
 *   node scripts/full.cjs mode=endless time=2400       (40 minut gry)
 *   opcje: hero=kestra,borgun  seed=1  god=0 (bot może zginąć)  void=0 (bez Klucza Pustki)  torment=N  tier=1-4  jobs=3  lang=pl
 *
 * Wiersz JSON na run, kod wyjścia 1 przy błędach.
 */
const { chromium } = require('playwright');
const args = { mode: 'expedition', seed: '1', god: '1', void: '1', jobs: '3', torment: '0', tier: '1', lang: 'en',
  ...Object.fromEntries(process.argv.slice(2).map((a) => a.split('='))) };
args.time ??= args.mode === 'endless' ? '2400' : '12000';

/** Działa w przeglądarce: jeden run od początku do końca. Woła się porcjami, żeby strona mogła odetchnąć. */
async function setup(a) {
  const { Bot } = await import('/src/dev/bot.ts');
  const { Rng, rng } = await import('/src/core/rng.ts');
  const { loadSave, writeSave } = await import('/src/core/save.ts');
  const { Input } = await import('/src/core/input.ts');
  const { GameScreen } = await import('/src/ui/game-screen.ts');
  const { BAL } = await import('/src/data/balance.ts');
  const { trMisses } = await import('/src/core/i18n.ts');
  const random = new Rng(Number(a.seed));
  Math.random = () => random.next();
  rng.seed(Number(a.seed));
  const LONG_MAP = 900, STUCK = 60, DRAW = 90, dt = 1 / 60;
  const problems = new Map();
  const bad = (t) => problems.set(t, (problems.get(t) ?? 0) + 1);
  let screen = null;
  const base = window.__screen().app;
  const app = { ...base, save: loadSave(), persist: () => writeSave(app.save) || (bad('zapis: writeSave = false'), false), go(s) { screen = s; } };
  app.input = new Input(app.r, document.createElement('canvas'));
  const bot = new Bot(app, new URLSearchParams({ ...a, bot: a.mode, runs: '1' }));
  bot.tick(null, dt); // pierwszy ekran gry
  const MONKEY = { shop: ['up', 'down', 'left', 'right', 'confirm', 'confirm', 'reroll'], anvil: ['up', 'down', 'left', 'right', 'confirm', 'confirm', 'reroll', 'banish', 'n1', 'n2', 'n3', 'n4', 'skip', 'back'],
    inventory: ['up', 'down', 'left', 'right', 'confirm', 'skip', 'reroll'], build: ['left', 'right', 'inventory'], synergies: ['up', 'down'], pause: ['left', 'right'] };
  let steps = 0, prev = '', same = 0, lastT = -1, budget = 0, resumes = 0, resumeAt = 180 + random.next() * 60, mapResume = false, lastPath = -1, peak = { enemies: 0, bullets: 0, step: 0 };
  const visited = {}, acts = {};

  /** Pola, które muszą przetrwać zapis i wczytanie. Na mapie bez premii poprzedniego poziomu (następny liczy je od nowa). */
  const picture = (r, inProgress) => {
    const hp = Math.round(r.player.hp * 100) / 100, buffs = r.buffs, ult = r.abilities.ult, rage = r.rageT, active = ult.activeT;
    if (!inProgress) { r.buffs = []; r.rageT = 0; ult.activeT = 0; }
    r.recomputeStats();
    const out = JSON.parse(JSON.stringify(fields(r)));
    // Bonusy ukończonej mapy (złoto, doświadczenie) też należą do poprzedniego poziomu.
    if (!inProgress) { out.stats.greed /= 1 + r.flag('mapGold'); out.stats.growth /= 1 + r.flag('mapXp'); }
    r.buffs = buffs; r.rageT = rage; ult.activeT = active;
    r.recomputeStats();
    r.player.hp = Math.min(hp, r.stats.maxHp);
    for (const k of ['aug.orbit', 'sec.berserk']) delete out.cardState[k]; // chwilowe liczniki, celowo zerowane na starcie poziomu
    if (inProgress) { out.hp = hp; out.buffs = buffs.map((b) => [b.name, Number.isFinite(b.t) ? b.t : 'poziom']); }
    return out;
  };
  const fields = (r) => ({
    level: r.level, xp: r.xp, xpNext: r.xpNext, gold: r.gold, shards: r.shards, kills: r.kills, totalTime: r.totalTime, shield: r.player.shield, stats: r.stats,
    weapons: r.weapons.map((w) => [w.def.id, w.level, w.bonus]), passives: r.passives.map((x) => [x.id, x.level, !!x.evo]), cards: r.cards, relics: r.relics, augments: r.augments, power: r.power, pacts: r.pacts,
    equipment: r.equipment, bag: r.bag, mats: r.mats, scrolls: r.scrolls, cardState: r.cardState, secrets: [...r.secrets], expedition: r.expedition, time: r.time, levelKills: r.levelKills,
    rerolls: r.rerolls, skips: r.skips, banishes: r.banishes, ult: r.ultCharge, synTiers: r.synTiers, bossKills: r.bossKills, abil: Object.fromEntries(Object.entries(r.abilities).map(([k, v]) => [k, [v.level, !!v.def.evolved]])),
  });
  const diff = (x, y, path, out) => {
    if (typeof x === 'number' && typeof y === 'number') { if (Math.abs(x - y) > 1e-6 * Math.max(1, Math.abs(x))) out.push([path, x, y]); return; }
    if (x && y && typeof x === 'object' && typeof y === 'object') { for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) diff(x[k], y[k], path ? path + '.' + k : k, out); return; }
    if (x !== y && !(x == null && y == null)) out.push([path, x, y]);
  };
  const resume = (inProgress) => {
    screen.saveSlot(inProgress);
    const before = picture(screen.run, inProgress), save = loadSave(), slot = save.slots[a.mode];
    if (!slot) { bad('wznowienie: pusty slot'); return; }
    app.save = save;
    const next = new GameScreen(app, slot.hero, a.mode, slot);
    const out = [];
    const after = picture(next.run, inProgress);
    if (!inProgress) { delete before.time; delete after.time; delete before.levelKills; delete after.levelKills; }
    diff(before, after, '', out);
    for (const [p, x, y] of out) bad(`wznowienie (${inProgress ? 'walka' : 'mapa'}) ${p.replace(/\.\d+/g, '.#')}: np. ${JSON.stringify(x)?.slice(0, 60)} → ${JSON.stringify(y)?.slice(0, 60)}`);
    bot.cur = next; screen = next; resumes++;
  };
  const finite = (o, keys, what) => { for (const k of keys) if (typeof o[k] === 'number' && Number.isNaN(o[k])) bad(`NaN: ${what}.${k}`); };
  const check = (run) => {
    const p = run.player;
    finite(p, ['x', 'y', 'hp', 'vx', 'vy', 'shield'], 'player');
    finite(run, ['xp', 'xpNext', 'gold', 'shards', 'dmgTotal', 'ultCharge', 'res', 'totalTime', 'dpsEma'], 'run');
    for (const [k, v] of Object.entries(run.stats)) if (typeof v === 'number' && !Number.isFinite(v)) bad(`stats.${k} = ${v}`);
    if (p.hp > run.stats.maxHp + 0.01) bad('HP ponad maksimum');
    if (run.gold < 0 || run.shards < 0) bad('ujemne złoto albo odłamki');
    for (const [k, v] of Object.entries({ ...run.mats, ...run.scrolls })) if (v < 0) bad(`ujemny materiał ${k}`);
    if (run.bag.length > BAL.bagSize) bad('plecak ponad limit');
    for (const e of run.enemies.items) { finite(e, ['x', 'y', 'hp', 'maxHp'], `wróg ${e.def.id}`); if (e.hp <= 0 && !e.dead) bad(`żywy wróg z HP <= 0: ${e.def.id}`); if (!Number.isFinite(e.maxHp)) bad(`HP nieskończone: ${e.def.id}`); }
    for (const b of run.bullets.items) finite(b, ['x', 'y', 'vx', 'vy', 'damage'], `pocisk ${b.src}`);
    for (const b of run.projectiles?.items ?? []) finite(b, ['x', 'y', 'vx', 'vy', 'damage'], `strzał ${b.src}`);
    peak.enemies = Math.max(peak.enemies, run.enemies.count); peak.bullets = Math.max(peak.bullets, run.bullets.count);
  };

  window.__chunk = (ms) => {
    const until = performance.now() + ms, B = window.__bot;
    while (performance.now() < until && !B.done) {
      const gs = screen, run = gs.run, st = gs.state;
      try {
        visited[st] = (visited[st] ?? 0) + 1;
        const ex = run.expedition;
        if (ex) {
          acts[ex.act] ??= Math.round(run.totalTime);
          if (a.void === '1' && ex.act === 3) ex.voidKey = true;
          if (st === 'map' && ex.path.length !== lastPath) { lastPath = ex.path.length; mapResume = random.next() < 0.35; }
          if (st === 'map' && mapResume && !(gs.delay > 0) && !ex.offer) { mapResume = false; resume(false); continue; }
          if (st === 'map' && ex.offer && random.next() < 0.002) { resume(false); continue; }
        }
        const owed = run.pendingLevels + run.pendingCards.length + run.pendingPowers + run.pendingLoot.length + run.pendingRelics;
        if (st === 'play' && run.totalTime > resumeAt && !owed && run.outcome === 'none' && !run.dungeon && !(run.rageT > 0) && !(run.abilities.ult.activeT > 0)) { resumeAt = run.totalTime + 180 + random.next() * 120; resume(true); continue; }
        // Ekwipunek, build, synergie i pauza co jakiś czas w walce.
        if (st === 'play' && run.outcome === 'none' && steps % 7200 === 3600) app.input.botPress(['inventory', 'build', 'pause'][(steps / 7200 | 0) % 3]);
        if (st !== prev) budget = MONKEY[st] ? 400 : 0;
        // Zacięcie: ten sam stan i czas gry stoi.
        if (st === prev && run.totalTime === lastT) same++; else same = 0;
        prev = st; lastT = run.totalTime;
        if (same === STUCK * 60) { bad(`zacięcie w stanie ${st}`); B.done = true; break; }
        // Mapa Ekspedycji bez końca (cel albo boss nie do zaliczenia).
        if (ex && st === 'play' && run.time > LONG_MAP) { bad(`mapa trwa ponad ${LONG_MAP} s`); break; }
        if (budget > 0) { budget--; if (steps % 8 === 0) app.input.botPress(MONKEY[st][random.next() * MONKEY[st].length | 0]); if (a.mode === 'expedition' && a.god === '1') run.gold = Math.max(run.gold, 1); }
        // Karta kupiona w sklepie: trzeba ją wybrać („Wstecz” jej nie zamyka).
        else if (st === 'shop' && gs.shop?.cardPick) { if (steps % 30 === 0) app.input.botPress('n1'); }
        else {
          bot.tick(screen, dt);
          // Loch: bot ucieka pod przeciwną ścianę, poza zasięg broni, a wolne golemy go nie dogonią — podejdź do najbliższego wroga.
          if (st === 'play' && run.dungeon && !run.dungeon.cleared) {
            const p = run.player;
            let best = null, bd = Infinity;
            for (const e of run.enemies.items) { const d = Math.hypot(e.x - p.x, e.y - p.y); if (!e.dead && d < bd) { bd = d; best = e; } }
            if (best && bd > 90) app.input.botMove((best.x - p.x) / bd, (best.y - p.y) / bd);
          }
        }
        if (B.done) break;
        const t0 = performance.now();
        screen.update(dt);
        peak.step = Math.max(peak.step, Math.round(performance.now() - t0));
        if (screen.run && steps % 60 === 0) check(screen.run);
        if (steps % DRAW === 0 || st !== prev) { screen.render(); }
        app.input.endStep();
      } catch (e) {
        bad(`wyjątek (${st}): ${e.message} @ ${String(e.stack).split('\n').slice(1, 4).map((s) => s.trim().replace(/https?:\/\/[^/]+/, '').replace(/\?t=\d+/, '')).join(' < ')}`);
        app.input.endStep();
        if ([...problems.values()].some((n) => n > 500)) { B.done = true; }
      }
      steps++;
    }
    const r = B.runs[0], run = screen?.run, long = [...problems.keys()].some((k) => k.startsWith('mapa trwa'));
    if (long) B.done = true;
    return { done: B.done, info: (B.done && !long) || !run ? undefined : { visited, acts, node: run.levelInfo?.name, goal: run.levelInfo?.objective, time: Math.round(run.time), progress: run.objectiveProgress(), boss: run.boss && { id: run.boss.def.id, hp: run.boss.hp / run.boss.maxHp, age: Math.round(run.boss.age) }, dungeon: run.dungeon, enemies: run.enemies.count, foes: run.enemies.items.slice(0, 5).map((e) => [e.def.id, e.dead, e.hidden, e.hp / e.maxHp, e.x - run.player.x, e.y - run.player.y].map((v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v))), dps: Math.round(run.dpsEma), problems: [...problems].map(([k, n]) => `${n}× ${k}`) }, t: run ? Math.round(run.totalTime) : 0, act: run?.expedition?.act, state: screen?.state,
      ...(B.done ? { row: { hero: a.hero, seed: a.seed, result: r?.result ?? 'przerwany', time: r?.time ?? Math.round(run?.totalTime ?? 0), level: r?.level ?? run?.level, kills: r?.kills, act: r?.act, acts, maps: r?.maps?.length, bosses: r?.bosses, resumes, visited, peak,
        maxSrc: r?.dmg?.slice(0, 4), wpn: r?.build, errors: B.errors, missing: [...trMisses], problems: [...problems].map(([k, n]) => `${n}× ${k}`) } } : {}) };
  };
}

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  const url = process.env.URL_GAME || 'http://localhost:5173/';
  let fail = false;
  const open = async () => {
    const ctx = await b.newContext({ viewport: { width: 960, height: 540 } }), p = await ctx.newPage();
    await p.addInitScript((lang) => {
      window.requestAnimationFrame = () => 0;
      if (!localStorage.getItem('pixel-survivors-save')) localStorage.setItem('pixel-survivors-save', JSON.stringify({ version: 13, settings: { lang, volume: 0, music: 0, hints: false, flashWarned: true }, tutorialDone: true, seenVersion: '9.9' }));
    }, args.lang);
    await p.goto(url);
    return p;
  };
  const p0 = await open();
  const all = await p0.evaluate(async () => (await import('/src/data/heroes.ts')).HEROES.map((h) => h.id));
  await p0.context().close();
  const queue = (args.hero ? args.hero.split(',') : all).slice();
  await Promise.all(Array.from({ length: Math.min(Number(args.jobs), queue.length) }, async () => {
    while (queue.length) {
      const hero = queue.shift();
      const p = await open(), errs = [];
      p.on('pageerror', (e) => errs.push(e.message));
      await p.evaluate(setup, { ...args, hero });
      const t0 = Date.now();
      let s;
      do s = await p.evaluate(() => window.__chunk(1500)); while (!s.done && Date.now() - t0 < Number(args.limit ?? 9) * 60e3);
      const row = s.row ? { ...s.row, info: s.info } : { hero, result: 'limit czasu testu', time: s.t, act: s.act, state: s.state, info: s.info, problems: ['limit czasu testu'] };
      row.errors = [...(row.errors ?? []), ...errs]; row.wall = Math.round((Date.now() - t0) / 1000);
      // Bot przestał rozpoznawać ekran (np. src zmienione przy działającym serwerze): run się urwał, więc niczego nie sprawdził.
      if (row.result === 'przerwany') row.problems.push('run przerwany, uruchom serwer od nowa');
      if (row.errors.length || row.problems.length || row.missing?.length) fail = true;
      console.log(JSON.stringify(row));
      await p.context().close();
    }
  }));
  await b.close();
  process.exit(fail ? 1 : 0);
})();
