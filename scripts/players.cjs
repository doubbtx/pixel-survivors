/**
 * Typy graczy w Ekspedycji (src/dev/players.ts): Początkujący, Niedzielny, Ekspert, Kombinator, AFK, Speedrunner, Pechowiec,
 * Kolekcjoner. Mogą zginąć, więc porównują trudność i style gry. Te same ziarna = te same warunki przed i po zmianie.
 *
 *   npm run dev                      (w drugim terminalu)
 *   node scripts/players.cjs                                       (8 typów × 3 bohaterów startowych × 2 ziarna)
 *   node scripts/players.cjs type=expert,afk hero=kestra seeds=5   (wybrane)
 *   node scripts/players.cjs type=completionist runs=8 seeds=1     (8 wypraw pod rząd na jednym zapisie, z rozwojem)
 *   opcje: save=open (wszystko odblokowane; domyślnie nowy gracz)  tier=0-3 (trudność map)  scum=0 (Kombinator bez wczytywania)
 *          power=1 (Pełnia mocy od pierwszej wyprawy)
 *          acts=1 (koniec próby po 1. akcie: szybkie porównanie początku gry)  first=1 (pierwsze ziarno)  jobs=4  limit=6 (minuty na serię)  out=plik.jsonl (pełne wyniki)
 *
 * W trakcie nie zmieniaj src ani package.json (serwer przeładuje stronę). Tabela na końcu; kod wyjścia 1 przy wyjątkach i zacięciach.
 */
const fs = require('fs');
const { chromium } = require('playwright');
const args = { type: 'all', hero: 'kestra,borgun,takezo', seeds: '2', first: '1', runs: '1', save: 'fresh', tier: '0', scum: '1', jobs: '4', limit: '6', out: '', acts: '9', power: '0',
  ...Object.fromEntries(process.argv.slice(2).map((a) => a.split('='))) };

/** Działa w przeglądarce: jeden gracz i jego runy, bez rysowania. */
async function setup(a) {
  const { SimPlayer } = await import('/src/dev/players.ts');
  const { Rng, rng } = await import('/src/core/rng.ts');
  const { loadSave } = await import('/src/core/save.ts');
  const { Input } = await import('/src/core/input.ts');
  const random = new Rng(a.seed), dt = 1 / 60, errors = [];
  Math.random = () => random.next();
  // Zegar gry zamiast prawdziwego (blokady podwójnego naciśnięcia w oknach): wynik nie zależy od szybkości komputera.
  const real = performance.now.bind(performance);
  let clock = 1e5;
  performance.now = () => clock;
  rng.seed(a.seed);
  let screen = null, idle = 0, last = -1;
  const app = { ...window.__screen().app, save: loadSave(), persist: () => true, go(s) { screen = s; } };
  app.input = new Input(app.r, document.createElement('canvas'));
  const sim = new SimPlayer(app, a.type, a.hero, a.seed, a.runs, a.tier, a.scum, a.open, a.acts, a.power);
  window.__chunk = (ms) => {
    const until = real() + ms;
    while (real() < until && !sim.done && errors.length < 5) {
      try {
        sim.tick(screen, dt);
        if (sim.done) break;
        screen.update(dt);
      } catch (e) { errors.push(`${e.message} @ ${String(e.stack).split('\n').slice(1, 3).join(' < ').replace(/https?:\/\/[^/]+/g, '')}`); }
      // Zacięcie: czas gry stoi od minuty (okno, którego gracz nie umie zamknąć).
      idle = screen?.run?.totalTime === last ? idle + 1 : 0;
      last = screen?.run?.totalTime;
      if (idle > 3600) { errors.push(`zacięcie w stanie ${screen.state}`); break; }
      app.input.endStep();
      clock += dt * 1000;
    }
    return { done: sim.done || idle > 3600 || errors.length >= 5, runs: sim.done ? sim.runs : undefined, errors, at: screen?.run ? [sim.runs.length, screen.state, Math.round(screen.run.totalTime)] : null };
  };
}

const med = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
const time = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  const open = async () => {
    const ctx = await b.newContext(), p = await ctx.newPage();
    await p.addInitScript(() => {
      window.requestAnimationFrame = () => 0;
      let n = 1;
      Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647; // losowania przy wczytaniu strony też stałe
      localStorage.setItem('pixel-survivors-save', JSON.stringify({ version: 13, settings: { volume: 0, music: 0, hints: false, flashWarned: true }, tutorialDone: true, seenVersion: '9.9' }));
    });
    await p.goto(process.env.URL_GAME || 'http://localhost:5173/');
    return p;
  };
  const p0 = await open();
  const { names, heroes } = await p0.evaluate(async () => ({
    names: Object.fromEntries(Object.entries((await import('/src/dev/players.ts')).PLAYERS).map(([k, v]) => [k, v.name])),
    heroes: (await import('/src/data/heroes.ts')).HEROES.map((h) => h.id),
  }));
  await p0.context().close();
  const types = args.type === 'all' ? Object.keys(names) : args.type.split(','), who = args.hero === 'all' ? heroes : args.hero.split(',');
  const wrong = [...types.filter((t) => !names[t]), ...who.filter((h) => !heroes.includes(h))];
  if (wrong.length) throw Error(`Nieznane: ${wrong.join(', ')}. Typy: ${Object.keys(names).join(', ')}; bohaterowie: ${heroes.join(', ')}`);
  const queue = [], rows = [];
  let failed = false;
  for (let s = 0; s < Number(args.seeds); s++) for (const type of types) for (const hero of who) queue.push({ type, hero, seed: Number(args.first) + s });
  await Promise.all(Array.from({ length: Math.min(Number(args.jobs), queue.length) }, async () => {
    while (queue.length) {
      const job = queue.shift(), p = await open(), t0 = Date.now();
      await p.evaluate(setup, { ...job, runs: Number(args.runs), tier: Number(args.tier), scum: args.scum !== '0', open: args.save === 'open', acts: Number(args.acts), power: args.power === '1' });
      let s;
      do s = await p.evaluate(() => window.__chunk(1000)); while (!s.done && Date.now() - t0 < Number(args.limit) * 60e3);
      if (s.errors.length || !s.runs) { failed = true; console.log(`BŁĄD ${JSON.stringify(job)}: ${s.errors.join(' | ') || `limit czasu testu, stan ${JSON.stringify(s.at)}`}`); }
      (s.runs ?? []).forEach((r, i) => { const row = { ...r, seed: job.seed, run: i + 1 }; rows.push(row); if (args.out) fs.appendFileSync(args.out, JSON.stringify(row) + '\n'); });
      console.error(`${job.type} ${job.hero} z${job.seed}: ${Math.round((Date.now() - t0) / 1000)} s testu, ${time((s.runs ?? []).reduce((n, r) => n + r.time, 0))} gry`);
      await p.context().close();
    }
  }));
  await b.close();
  console.log(['typ'.padEnd(13), 'runy', 'wygrane', 'mapy (mediana, najdalej)', 'akt≥2', 'czas', 'poziom', 'najczęstsza śmierć'].join(' | '));
  for (const t of types) {
    const r = rows.filter((x) => x.type === t);
    if (!r.length) continue;
    const by = {};
    for (const x of r) if (x.result !== 'won' && x.result !== 'stop') { const k = x.result === 'stuck' ? '(mapa bez końca)' : x.death ?? '?'; by[k] = (by[k] ?? 0) + 1; }
    const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, n]) => `${k} ×${n}`).join(', ');
    const rel = r.reduce((n, x) => n + x.reloads, 0);
    console.log([names[t].padEnd(13), String(r.length).padStart(4), `${r.filter((x) => x.result === 'won').length}`.padStart(7), `${med(r.map((x) => x.maps))}, ${Math.max(...r.map((x) => x.maps))}`.padStart(24),
      String(r.filter((x) => x.act >= 2).length).padStart(5), time(med(r.map((x) => x.time))), String(med(r.map((x) => x.level))).padStart(6), top + (rel ? ` [wczytań: ${rel}]` : '')].join(' | '));
  }
  if (Number(args.runs) > 1) for (const r of rows) console.log(`${names[r.type]} z${r.seed} run ${r.run}: ${r.hero} ${r.result} mapy ${r.maps} akt ${r.act} ${time(r.time)}, nowe: ${r.unlocked.join(', ') || '-'} (zostało ${r.missing}), osiągnięcia ${r.achievements}`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
