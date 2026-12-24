const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const key = 'pixel-survivors-save';
const backup = key + '-backup';
let server, save, Run, featsOnBoss, store;
before(async () => {
  const { createServer } = await import('vite');
  server = await createServer({ server: { middlewareMode: true, ws: false, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
  save = await server.ssrLoadModule('/src/core/save.ts');
  ({ Run } = await server.ssrLoadModule('/src/game/run.ts'));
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
