const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const key = 'pixel-survivors-save';
const backup = key + '-backup';
let server, save, Run, BAL, featsOnBoss, newExpedition, spawnEnemy, updateSpawner, store;
before(async () => {
  const { createServer } = await import('vite');
  server = await createServer({ server: { middlewareMode: true, ws: false, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
  save = await server.ssrLoadModule('/src/core/save.ts');
  ({ Run } = await server.ssrLoadModule('/src/game/run.ts'));
  ({ newExpedition } = await server.ssrLoadModule('/src/data/expedition.ts'));
  ({ spawnEnemy, updateSpawner } = await server.ssrLoadModule('/src/systems/spawner.ts'));
  ({ BAL } = await server.ssrLoadModule('/src/data/balance.ts'));
  ({ featsOnBoss } = await server.ssrLoadModule('/src/systems/feats.ts'));
});
after(async () => { await server?.close(); });
beforeEach(() => {
  store = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: k => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
  } });
});

for (const mode of ['endless', 'expedition']) {
  test(mode + ': wznowienie nie zmienia nagród ani odnowienia', () => {
    const run = new Run('kestra', mode);
    run.level = 12;
    run.time = 300;
    run.runHits = 2;
    Object.assign(run.feat, { hits: 2, dashes: 1, casts: 5, combo: true, massacre: true, elites: 2 });
    run.killTimes = [298, 299];
    run.abilities.q.cd = 5;
    run.abilities.dash.cd = 1;
    run.abilities.ult.activeT = 2;
    run.player.iframes = 0.3;
    const data = save.loadSave();
    data.slots[mode] = run.toSnapshot(1, true);
    assert.ok(save.writeSave(data));
    const resumed = Run.fromSnapshot(save.loadSave().slots[mode]);
    assert.deepEqual(resumed.feat, run.feat);
    assert.deepEqual(resumed.killTimes, run.killTimes);
    assert.equal(resumed.player.iframes, 0.3);
    for (const slot of ['q', 'e', 'dash', 'ult']) {
      assert.equal(resumed.abilities[slot].cd, run.abilities[slot].cd);
      assert.equal(resumed.abilities[slot].activeT, run.abilities[slot].activeT);
    }
    assert.deepEqual(featsOnBoss(resumed, 60), featsOnBoss(run, 60));
    assert.deepEqual(resumed.pendingCards, run.pendingCards);
    assert.equal(resumed.gold, run.gold);
    assert.equal(resumed.shards, run.shards);
  });
}

test('migracja 12, brak ustawień i starszy etap bez liczników', () => {
  const slot = new Run('kestra', 'endless').toSnapshot(1, true);
  delete slot.stage.timers;
  delete slot.stage.feat;
  slot.stage.time = 80;
  const old = JSON.stringify({ version: 12, settings: null, discovery: 45, slots: { endless: slot } });
  store.set(key, old);
  const data = save.loadSave();
  assert.equal(data.version, 13);
  assert.equal(data.discovery, 45);
  assert.equal(data.settings.lang, 'en');
  assert.equal(Run.fromSnapshot(data.slots.endless).feat.start, 80);
  assert.ok(save.writeSave(data));
  assert.equal(store.get(backup), old);
});

test('błąd zapisu i ponowienie bez utraty stanu', () => {
  const data = save.loadSave();
  data.discovery = 45;
  assert.ok(save.writeSave(data));
  data.discovery = 65;
  const write = localStorage.setItem;
  localStorage.setItem = () => { throw Error('quota'); };
  assert.equal(save.writeSave(data), false);
  assert.ok(save.saveWarning);
  assert.equal(JSON.parse(store.get(key)).discovery, 45);
  localStorage.setItem = write;
  assert.ok(save.writeSave(data));
  assert.equal(save.saveWarning, '');
  assert.equal(save.loadSave().discovery, 65);
});

test('nowszy zapis i zmiana w innej karcie pozostają nienaruszone', () => {
  const data = save.loadSave();
  const newer = JSON.stringify({ version: 14, extra: true });
  store.set(key, newer);
  assert.equal(save.writeSave(data), false);
  assert.equal(save.writeSave(save.loadSave()), false);
  assert.equal(store.get(key), newer);
});

test('odzyskanie kopii nie nadpisuje uszkodzonego oryginału', () => {
  store.set(key, '{');
  store.set(backup, JSON.stringify({ version: 12, discovery: 33 }));
  const data = save.loadSave();
  assert.equal(data.discovery, 33);
  assert.equal(save.writeSave(data), false);
  assert.equal(store.get(key), '{');
});

test('niepełny zapis odnowień nie powoduje awarii przy kontynuacji', () => {
  const slot = new Run('kestra', 'endless').toSnapshot(1, true);
  delete slot.stage.timers.dash;
  const text = JSON.stringify({ version: 13, slots: { endless: slot } });
  store.set(key, text);
  const data = save.loadSave();
  assert.equal(data.slots.endless, null);
  assert.equal(save.writeSave(data), false);
  assert.equal(store.get(key), text);
});

test('kolejny zapis przed pojawieniem się bossa zachowuje czas i HP', () => {
  const run = new Run('kestra', 'endless');
  run.boss = { hp: 50, maxHp: 200, age: 38 };
  const again = Run.fromSnapshot(run.toSnapshot(1, true)).toSnapshot(1, true);
  assert.equal(again.stage.bossElapsed, 38);
  assert.equal(again.stage.bossHpFrac, 0.25);
  assert.equal(run.toSnapshot(2, false).stage, undefined);
});

/** Zapis i wczytanie jak w grze: przez JSON (Infinity nie przetrwa go samo z siebie). */
const again = (run, inProgress = true) => Run.fromSnapshot(JSON.parse(JSON.stringify(run.toSnapshot(run.depth, inProgress))));

test('wznowienie zachowuje premie poziomu, tarczę i jednorazowe losowania', () => {
  const run = new Run('kestra', 'endless');
  run.buffs.push({ name: 'Moc run', stats: { might: 0.5 }, t: Infinity }, { name: 'Lekkość', stats: { speedBonus: 0.5 }, t: 7 });
  run.recomputeStats();
  run.player.shield = 12;
  run.swordRolled = true;
  run.minibossT = 33;
  const back = again(run);
  assert.deepEqual(back.buffs, run.buffs);
  assert.equal(back.stats.might, run.stats.might);
  assert.equal(back.player.shield, 12);
  assert.equal(back.swordRolled, true);
  assert.equal(back.minibossT, 33);
});

test('wielokrotne wznowienie nie leczy o premię maks. HP', () => {
  let run = new Run('kestra', 'expedition');
  run.expedition = newExpedition(0, 0, true);
  run.expedition.path.push(0);
  run.expedition.blessing = { id: 'vigor', maps: 3 };
  run.startLevel(1);
  const max = run.stats.maxHp;
  run.player.hp = 20;
  for (const inProgress of [true, true, false, false]) {
    run = again(run, inProgress);
    assert.equal(run.stats.maxHp, max);
    assert.equal(run.player.hp, 20);
  }
  // Posiłek z obozu wybrany na mapie po zapisanym poziomie: +40 raz, jak przy zwykłym wejściu na mapę.
  run.expedition.camp = 'feast';
  run = again(run, false);
  assert.equal(run.player.hp, 60);
  run = again(run, false);
  assert.equal(run.player.hp, 60);
});

test('wznowienie zachowuje trwające wydarzenie poziomu i wściekłość bossa', () => {
  let run = new Run('kestra', 'expedition');
  run.levelEvent = { id: 'gold', t: 12 };
  run.levelEventT = 40;
  run.indexEffects(); run.recomputeStats();
  const back = again(run);
  assert.deepEqual(back.levelEvent, { id: 'gold', t: 12 });
  assert.equal(back.levelEventT, 40);
  assert.equal(back.stats.greed, run.stats.greed);
  // Starszy zapis bez tych pól: bez wydarzenia, bez awarii.
  const old = JSON.parse(JSON.stringify(run.toSnapshot(run.depth, true)));
  delete old.stage.event; delete old.stage.eventT;
  assert.equal(Run.fromSnapshot(old).levelEvent, null);
  // Walka z bossem trwająca 150 s: po wznowieniu boss dalej jest osłabiony i bije mocniej.
  const boss = { age: 150, dead: false, hp: 50, maxHp: 100, def: { id: 'boss' } };
  run = new Run('kestra', 'expedition');
  run.expedition = newExpedition();
  run.boss = boss;
  const soft = run.bossSoftMul(boss), rage = run.bossRageMul();
  assert.ok(soft > 1.9 && rage > 1.5);
  const next = again(run);
  next.boss = { ...boss, age: 0 };
  assert.equal(next.bossSoftMul(next.boss), soft);
  assert.equal(next.bossRageMul(), rage);
});

test('boss aktu 3: HP zależy od obrażeń w duże cele, także po wznowieniu', () => {
  const run = new Run('kestra', 'expedition');
  run.expedition = newExpedition();
  run.expedition.act = 3;
  run.bigDmg = 1e3; run.bigTime = 10;
  run.powerMul = 200;
  const back = again(run);
  assert.equal(back.bigDps(), 100);
  back.powerMul = 200;
  const hp = (r) => { r.levelInfo = { ...r.levelInfo, boss: true }; const e = spawnEnemy(r, 'boss', 150, 0), v = e.maxHp; r.boss = null; e.dead = true; return v; };
  const weak = hp(run);
  assert.equal(weak, 100 * BAL.expedition.bossCeil[2]);
  assert.equal(hp(back), weak);
  // Mocniejszy zestaw dostaje więcej HP, a bez pomiaru zostaje pełne HP.
  run.bigDmg = 1e6;
  assert.ok(hp(run) > weak);
  run.bigDmg = run.bigTime = 0;
  assert.ok(hp(run) > weak);
});

test('boss: wznowienie walki nie zmienia jego maks. HP', () => {
  const run = new Run('kestra', 'expedition');
  run.expedition = newExpedition(0, 0, true);
  const map = run.expedition.map;
  run.expedition.path = map.map((row, i) => (i === map.length - 1 ? row.findIndex((n) => n?.kind === 'boss') : 0));
  run.startLevel(1);
  assert.ok(run.levelInfo.boss);
  const e = spawnEnemy(run, 'boss', 150, 0), max = e.maxHp;
  e.hp = max / 2;
  // Dwa zapisy pod rząd (drugi przed pojawieniem się bossa), a potem powrót z dużo mocniejszym zestawem.
  const fight = (easy) => {
    const next = again(again(run));
    next.easy = easy;
    next.onBuildChanged();
    next.powerMul = 200;
    next.bigDmg = 1e9; next.bigTime = 10;
    next.objectiveProgress = () => 1;
    updateSpawner(next, 1 / 60);
    return next.boss;
  };
  const b = fight(false);
  assert.ok(Math.abs(b.maxHp / max - 1) < 1e-6, `maks. HP × ${b.maxHp / max}`);
  assert.ok(Math.abs(b.hp / max - 0.5) < 0.01, `HP × ${b.hp / max}`);
  // Tryb łatwy włączony między zapisem a powrotem nadal osłabia bossa.
  assert.ok(Math.abs(fight(true).maxHp / max - (1 - BAL.easy.hp)) < 1e-6);
});

test('miniboss: zabity nie wraca po wznowieniu, żywy wraca (na Polowaniu z ułamkiem HP)', () => {
  const run = new Run('kestra', 'expedition');
  run.expedition = newExpedition(0, 0, true);
  run.expedition.path.push(0);
  run.startLevel(1);
  run.minibossDone = true;
  run.eliteKills = 3;
  assert.equal(again(run).minibossDone, true);
  assert.equal(again(run).eliteKills, 3);
  const e = spawnEnemy(run, 'boarking', 50, 0, { elite: [] });
  e.hp = e.maxHp / 4;
  assert.equal(again(run).minibossDone, false);
  assert.equal(again(run).huntHpFrac, 0.25);
});

test('tryb łatwy: w każdym akcie tyle mniej obrażeń i HP wrogów, ile obiecują Ustawienia', () => {
  for (const act of [1, 2, 3, 4]) {
    const run = new Run('kestra', 'expedition');
    run.expedition = newExpedition(0, 0, true);
    run.expedition.act = act;
    run.expedition.path.push(0);
    run.startLevel(1);
    const foe = (id) => { const e = spawnEnemy(run, id, 150, 0); e.dead = true; run.boss = null; return e; };
    const hard = foe('slime'), hardBoss = foe('boss');
    run.easy = true;
    run.onBuildChanged();
    const easy = foe('slime'), easyBoss = foe('boss');
    assert.ok(Math.abs(easy.damage / hard.damage - (1 - BAL.easy.dmg)) < 0.01, `akt ${act}: obrażenia × ${easy.damage / hard.damage}`);
    assert.ok(Math.abs(easy.maxHp / hard.maxHp - (1 - BAL.easy.hp)) < 0.01, `akt ${act}: HP × ${easy.maxHp / hard.maxHp}`);
    assert.ok(Math.abs(easyBoss.damage / hardBoss.damage - (1 - BAL.easy.dmg) * (1 - BAL.easy.boss)) < 0.01, `akt ${act}: obrażenia bossa × ${easyBoss.damage / hardBoss.damage}`);
  }
});

test('dziennik runów: śmierć, porzucenie i wygrana zapisują przebieg, stary i uszkodzony zapis się wczytuje', async () => {
  const { endSlotRun } = await server.ssrLoadModule('/src/game/campaign.ts');
  const { journalText, mapLog, JOURNAL_MAX } = await server.ssrLoadModule('/src/game/journal.ts');
  const data = save.loadSave();
  const run = new Run('kestra', 'expedition');
  run.expedition = newExpedition();
  run.expedition.path = [run.expedition.map[0].findIndex(Boolean)];
  run.expedition.log = [mapLog(run.expedition, 45.4, 0.61)];
  run.expedition.cleared = 1;
  run.expedition.path.push(run.expedition.map[1].findIndex(Boolean));
  run.time = 30;
  run.player.iframes = 0;
  run.hurtPlayer(run.stats.maxHp * 0.2, 'Dzik');
  assert.ok(run.hpLow < 1);
  // Najniższe HP mapy przeżywa wznowienie.
  assert.equal(Run.fromSnapshot(JSON.parse(JSON.stringify(run.toSnapshot(1, true)))).hpLow, run.hpLow);
  const killedBy = { src: 'Dzik', share: 80, last: 'Dzik', dmg: 34, hits: 3, recent: 100 };
  endSlotRun(data, 'expedition', run.toSnapshot(1, true), 'dead', killedBy);
  endSlotRun(data, 'expedition', run.toSnapshot(1, true), 'quit');
  endSlotRun(data, 'expedition', run.toSnapshot(1, false), 'won');
  const [won, quit, dead] = data.journal;
  assert.deepEqual([dead.end, dead.cleared, dead.maps.length, dead.maps[0].slice(3), dead.maps[1].slice(3)], ['dead', 1, 2, [45, 61], [30, 0]]);
  assert.deepEqual([dead.killer.src, dead.taken[0]], ['Dzik', ['Dzik', 100]]);
  assert.equal(quit.maps[1][4], Math.round(run.hpLow * 100));
  assert.equal(won.maps.length, 1);
  const text = journalText(data.journal);
  assert.ok(text.includes('80%') && text.includes('45s 61%') && !text.includes('undefined') && !text.includes('NaN'), text);
  for (let i = 0; i < JOURNAL_MAX + 5; i++) endSlotRun(data, 'expedition', run.toSnapshot(1, true), 'quit');
  assert.equal(data.journal.length, JOURNAL_MAX);
  assert.ok(save.writeSave(data));
  assert.equal(save.loadSave().journal.length, JOURNAL_MAX);
  for (const broken of [undefined, 'x']) {
    store.set(key, JSON.stringify({ ...data, journal: broken }));
    assert.deepEqual(save.loadSave().journal, []);
  }
});

test('angielskie nazwy biomów i bossów także w kolejnych cyklach Endless', async () => {
  const { tr, setLang } = await server.ssrLoadModule('/src/core/i18n.ts');
  const { levelDef } = await server.ssrLoadModule('/src/data/levels.ts');
  setLang('en');
  for (let depth = 1; depth <= 40; depth++) {
    const { name, bossName } = levelDef(depth);
    for (const s of [name, bossName]) assert.notEqual(tr(s), s, s);
  }
  assert.equal(tr('Królowa Bagien II'), 'Swamp Queen II');
});

test('Pełnia mocy: przyznana za bossa aktu 2 tym bohaterem, poza zwykłymi odblokowaniami, zostaje w zapisie wyprawy', async () => {
  const { grantUnlocks, ALL_UNLOCKS, POWERS } = await server.ssrLoadModule('/src/data/unlocks.ts');
  const { POWER_MAPS, hasPower } = await server.ssrLoadModule('/src/data/fullpower.ts');
  const { levelAt } = await server.ssrLoadModule('/src/data/expedition.ts');
  const none = { boss: false, acts: 0, won: false, tier: 0 }, data = save.loadSave();
  save.heroRecord(data, 'kestra').bestExpedition = POWER_MAPS - 1;
  save.heroRecord(data, 'borgun').bestExpedition = POWER_MAPS;
  grantUnlocks(data, none);
  assert.deepEqual([hasPower(data, 'kestra'), hasPower(data, 'borgun')], [false, true]);
  assert.ok(POWERS.length === 7 && !POWERS.some((u) => ALL_UNLOCKS.includes(u.id)));
  const run = new Run('borgun', 'expedition');
  run.expedition = newExpedition();
  run.expedition.power = true;
  run.expedition.path = [run.expedition.map[0].findIndex(Boolean)];
  const again = Run.fromSnapshot(JSON.parse(JSON.stringify(run.toSnapshot(1, true))));
  assert.equal(again.expedition.power, true);
  // Szybki akt 1 skraca każdą mapę, także pierwszą, i nie dotyczy aktu 2 ani wyższych trudności.
  const goal = (l) => l.objective.count ?? l.objective.time ?? 0;
  const node = { kind: 'fight', rarity: 0, mods: [], name: 'x' };
  assert.ok(goal(levelAt(1, 0, node, 0, true)) < goal(levelAt(1, 0, node, 0, false)));
  assert.deepEqual(levelAt(2, 1, node, 0, true), levelAt(2, 1, node, 0, false));
  assert.deepEqual(levelAt(1, 2, { ...node, rarity: 2 }, 0, true), levelAt(1, 2, { ...node, rarity: 2 }, 0, false));
});

test('znaki drogi: liczone z trasy, remis zostawia wybór, bonus działa i przechodzi przez zapis', async () => {
  const { roadSigns, leadingRoads, roadAfter, roadPrice, roadFlags, ROADS } = await server.ssrLoadModule('/src/data/road.ts');
  const { NODE_INFO, advanceAct } = await server.ssrLoadModule('/src/data/expedition.ts');
  const { rollShop, servicePrice } = await server.ssrLoadModule('/src/data/shop.ts');
  const { offerCount } = await server.ssrLoadModule('/src/systems/levelup.ts');
  const { spawnEnemy } = await server.ssrLoadModule('/src/systems/spawner.ts');
  const { updateEvents } = await server.ssrLoadModule('/src/systems/events.ts');
  const { BAL } = await server.ssrLoadModule('/src/data/balance.ts');
  // Każdy rodzaj węzła poza bossem należy do dokładnie jednej drogi.
  for (const k of Object.keys(NODE_INFO)) assert.equal(ROADS.filter((d) => d.kinds.includes(k)).length, k === 'boss' ? 0 : 1, k);
  const run = new Run('kestra', 'expedition'), ex = run.expedition = newExpedition();
  const walk = (kinds) => { ex.map = [...kinds, 'boss'].map((kind) => [null, { kind, rarity: 0, mods: [], name: 'x' }, null, null]); ex.path = ex.map.map(() => 1); };
  walk(['fight', 'elite', 'shop', 'hunt', 'rest', 'ambush']);
  assert.deepEqual(roadSigns(ex), { battle: 3, riches: 1, peace: 1, trail: 1 });
  assert.deepEqual(leadingRoads(roadSigns(ex)), { best: 3, ids: ['battle'] });
  walk(['fight', 'fight', 'shop', 'dungeon', 'rest', 'elite']);
  assert.deepEqual(leadingRoads(roadSigns(ex)), { best: 2, ids: ['riches', 'trail'] });
  assert.deepEqual([roadAfter(ex, 'battle', 2), roadAfter(ex, 'battle', 3)], [1, 2]);
  ex.road = { battle: 2 };
  assert.deepEqual([roadAfter(ex, 'battle', 2), roadAfter(ex, 'battle', 4)], [3, BAL.road.max]);
  // Zapis i nowy akt nie gubią bonusu ani czekającego wyboru.
  assert.ok(advanceAct(ex));
  ex.offer = { kind: 'road', ids: ['riches', 'trail'], signs: 2 };
  const again = Run.fromSnapshot(JSON.parse(JSON.stringify(run.toSnapshot(1, false))));
  assert.deepEqual([again.expedition.road, again.expedition.offer], [{ battle: 2 }, { kind: 'road', ids: ['riches', 'trail'], signs: 2 }]);
  // Walka: elita wzmacnia ataki na chwilę, kolejna odnawia czas zamiast się dokładać.
  ex.path = [ex.map[0].findIndex(Boolean)];
  run.startLevel(3);
  const might = run.stats.might, kill = () => { const e = spawnEnemy(run, 'slime', 50, 0, { elite: [] }); run.killEnemy(e); };
  kill(); const once = run.stats.might; kill();
  assert.ok(Math.abs(once - might - BAL.road.battle.might[1]) < 1e-9 && run.stats.might === once);
  assert.equal(run.buffs.filter((b) => b.t === BAL.road.battle.time[1]).length, 1);
  assert.equal(roadFlags(ex).eliteRate, BAL.road.battle.elites[1]);
  // Skarby, Szlak, Spokój.
  const full = servicePrice(rollShop(run, 3), 'card'), picks = offerCount(run);
  ex.road = { riches: 2, trail: 2, peace: 1 };
  assert.ok(Math.abs(servicePrice(rollShop(run, 3), 'card') / full - roadPrice(ex)) < 0.02 && roadPrice(ex) < 0.7);
  assert.equal(offerCount(run), picks + 1);
  run.startLevel(3);
  for (let i = 0; i < 90; i++) { run.time += 1 / 60; updateEvents(run, 1 / 60); }
  const shrine = run.mapObjects.find((o) => o.kind === 'shrine');
  assert.ok(shrine && Math.hypot(shrine.x, shrine.y) <= BAL.road.peace.near[1] + 20);
});

test('ekwipunek: zakupy zawsze idą do plecaka, pierścień zastępuje słabszy, pełny plecak niczego nie gubi', async () => {
  const { rollItem, SLOTS } = await server.ssrLoadModule('/src/data/items.ts');
  const { rollShop } = await server.ssrLoadModule('/src/data/shop.ts');
  const { buyItem } = await server.ssrLoadModule('/src/systems/shop.ts');
  const run = new Run('kestra', 'expedition');
  run.expedition = newExpedition(); run.gold = 1e6; run.shop = rollShop(run, 3);
  const ring = (rarity) => { let it; do it = rollItem(20, 0, rarity); while (it.base !== 'ring' || it.unique || it.super); return it; };
  // Zakup przy pustych slotach: do plecaka, nic nie zakłada się samo (klikanie w plecaku sprawdza scripts/layout.cjs).
  assert.ok(buyItem(run, 0).ok);
  assert.equal(run.bag.length, 1);
  assert.ok(SLOTS.every((s) => !run.equipment[s.id]));
  const strong = ring(3), weak = ring(0), next = ring(2);
  for (const [a, b, want] of [[null, null, 'ring1'], [strong, null, 'ring2'], [null, weak, 'ring1'], [strong, weak, 'ring2'], [weak, strong, 'ring1']]) {
    run.equipment.ring1 = a; run.equipment.ring2 = b;
    assert.equal(run.slotFor(next), want);
  }
  while (run.bag.length < BAL.bagSize) run.stash(ring(0));
  const gold = run.gold;
  assert.equal(buyItem(run, 1).ok, false);
  assert.deepEqual([run.gold, run.unequip('ring2'), run.equipment.ring2 === strong, run.bag.length], [gold, false, true, BAL.bagSize]);
});
