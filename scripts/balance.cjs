// Po npm run dev: node scripts/balance.cjs endless 5 120 > endless.jsonl
// Każda próba ma osobny stan gracza. Bez renderowania, stałe 60 kroków na sekundę.
const { chromium } = require('playwright');
const [mode = 'endless', seeds = '5', seconds = '120'] = process.argv.slice(2);

async function main() {
  if (!['endless', 'expedition'].includes(mode) || ![seeds, seconds].every(x => Number.isSafeInteger(+x) && +x > 0)) {
    throw Error('Użycie: node scripts/balance.cjs endless|expedition liczbaZiaren sekundy');
  }
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  try {
    const p = await b.newPage();
    await p.addInitScript(() => {
      window.requestAnimationFrame = () => 0;
      localStorage.setItem('pixel-survivors-save', JSON.stringify({
        version: 13, settings: { volume: 0, music: 0, hints: false, flashWarned: true }, tutorialDone: true, seenVersion: '9.9',
      }));
    });
    await p.goto(process.env.URL_GAME || 'http://localhost:5173/');
    const heroes = await p.evaluate(async () => (await import('/src/data/heroes.ts')).HEROES.map(h => h.id));
    if (process.env.HERO && !heroes.includes(process.env.HERO)) throw Error('Nieznany bohater');
    for (let seed = 1; seed <= Number(seeds); seed++) {
      // Bot i Input instalują nasłuchy okna. Nowa strona po każdej serii ogranicza ich liczbę.
      if (seed > 1) await p.reload();
      for (const style of ['kite', 'melee']) for (const hero of heroes) {
        if (process.env.HERO && hero !== process.env.HERO) continue;
        const row = await p.evaluate(async args => {
          const { Bot } = await import('/src/dev/bot.ts');
          const { Rng, rng } = await import('/src/core/rng.ts');
          const { loadSave } = await import('/src/core/save.ts');
          const { Input } = await import('/src/core/input.ts');
          const random = new Rng(args.seed);
          Math.random = () => random.next();
          rng.seed(args.seed);
          // Zapis jest odizolowany od poprzednich prób, logika gry działa bez zapisu na dysk.
          let screen = null;
          const app = { ...__screen().app, save: loadSave(), persist: () => true, go(s) { screen = s; } };
          app.input = new Input(app.r, document.createElement('canvas'));
          const bot = new Bot(app, new URLSearchParams({ ...args, runs: '1' }));
          const dt = 1 / 60;
          for (let step = 0; step < (Number(args.time) + 120) * 60; step++) {
            bot.tick(screen, dt);
            if (__bot.done) {
              if (__bot.errors.length) throw Error(__bot.errors.join(', '));
              const r = __bot.runs[0];
              return { ...args, result: r.result, seconds: r.time, kills: r.kills, level: r.level, ult: r.ultUses,
                taken: Object.fromEntries(screen.run.takenBySource), damage: Math.round(screen.run.dmgTotal), top: r.dmg.slice(0, 3), build: r.build };
            }
            screen.update(dt);
            app.input.endStep();
          }
          throw Error('Brak wyniku: ' + screen.state);
        }, { bot: mode, hero, seed, style, time: seconds });
        console.log(JSON.stringify(row));
      }
    }
  } finally { await b.close(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
