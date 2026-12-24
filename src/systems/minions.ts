import { C } from '../core/palette';
import { rng } from '../core/rng';
import { BAL } from '../data/balance';
import type { Run } from '../game/run';

/**
 * Sługi (Morwen, Aurel, karty z tagiem Przywołania): duchy gonią najbliższego wroga w zasięgu i ranią go w zwarciu
 * co BAL.minions.hitEvery; bez celu krążą przy graczu. Znikają po czasie (Nieśmiertelny legion: wybuchają).
 * Świetliści strażnicy (`holy`) leczą gracza trafieniami.
 */
export function spawnMinion(run: Run, x: number, y: number, damage: number, life: number, big: boolean, src: string, burst = false, holy = false): void {
  const m = run.minions.obtain();
  if (!m) return;
  m.x = x + rng.range(-12, 12);
  m.y = y + rng.range(-12, 12);
  m.life = life * run.stats.duration * (1 + run.flag('minionLife'));
  m.damage = damage * (1 + run.flag('minionDmg'));
  m.hitT = 0;
  m.big = big;
  m.burst = burst;
  m.holy = holy;
  m.src = src;
  m.tgt = null;
  m.tgtUid = 0;
  run.burst(m.x, m.y, holy ? C.yellow : C.pink, 6, 30);
}

export function updateMinions(run: Run, dt: number): void {
  const M = BAL.minions, p = run.player;
  const speed = M.speed * (1 + run.flag('minionSpeed'));
  const items = run.minions.items;
  for (let i = items.length - 1; i >= 0; i--) {
    const m = items[i];
    m.life -= dt;
    if (m.life <= 0) {
      if (m.burst) run.explode(m.x, m.y, 30 * run.stats.area, m.damage * 3, m.src, C.pink, 4);
      else run.burst(m.x, m.y, m.holy ? C.gold : C.plum, 6, 25);
      run.minions.release(m);
      continue;
    }
    m.hitT -= dt;
    const r = m.big ? M.bigRadius : M.radius;
    // Cel trzymany między krokami; ponowne szukanie tylko gdy nieważny albo co 8 kroków (rozłożone po indeksie).
    let t = m.tgt;
    if (t && (t.dead || t.hidden || t.uid !== m.tgtUid || (run.step + i) % 8 === 0
      || (t.x - m.x) ** 2 + (t.y - m.y) ** 2 > M.range * M.range)) t = null;
    if (!t) {
      // Najpierw mały promień (gęsty tłum: kilkadziesiąt komórek zamiast ~600), potem pełny zasięg.
      t = run.nearestEnemy(m.x, m.y, 48) ?? run.nearestEnemy(m.x, m.y, M.range);
      m.tgt = t;
      m.tgtUid = t ? t.uid : 0;
    }
    // Bez celu: wraca w pobliże gracza.
    const tx = t ? t.x : p.x, ty = t ? t.y : p.y;
    const dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy) || 1;
    const stop = t ? r + t.radius - 2 : M.follow;
    if (d > stop) {
      const step = Math.min(d - stop, speed * (m.big ? 0.85 : 1) * dt);
      m.x += (dx / d) * step;
      m.y += (dy / d) * step;
    }
    if (t && d <= r + t.radius + 2 && m.hitT <= 0) {
      m.hitT = M.hitEvery;
      run.damageEnemy(t, m.damage * (t.boss || t.elite ? M.bigMul : 1), m.src, { kx: dx, ky: dy, knock: m.big ? 3 : 1 });
      if (m.holy) run.sustain(run.stats.maxHp * BAL.resource.faith.guardHeal * (1 + run.flag('guardHeal')));
    }
  }
  guardShield(run, dt);
}

/** Opiekun (pasywka Aurela, 0.43): co N s tarcza za każdego napiętnowanego wroga w pobliżu; po oberwaniu zegar staje (BAL.shieldPause). */
function guardShield(run: Run, dt: number): void {
  const hp = run.hero.passive;
  if (hp.kind !== 'guardShield' || run.shieldPaused) return;
  const t = (run.cardState.guardShield ?? 0) + dt;
  run.cardState.guardShield = t;
  if (t < Math.max(2, hp.value - run.flag('passive.n'))) return;
  run.cardState.guardShield = 0;
  const B = BAL.brand, p = run.player;
  let n = 0;
  run.enemiesInCircle(p.x, p.y, B.guardR, (e) => { if (e.brandT > 0) n++; });
  if (n) run.addShield(run.stats.maxHp * B.shieldPer * n, B.shieldCap + run.flag('passive.shieldCap'));
}
