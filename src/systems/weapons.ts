import { rng } from '../core/rng';
import { sfx, type SfxName } from '../core/audio';
import { C } from '../core/palette';
import { BAL } from '../data/balance';
import { weaponStatsAt, type WeaponKind, type WeaponStats } from '../data/weapons';
import type { Enemy, WeaponInst } from '../entities/types';
import type { Run } from '../game/run';
import { powerOn, rhythmAtk } from './resource';

/** Statystyki broni po uwzględnieniu statystyk gracza (moc, obszar, szybkość ataku, ilość…). */
export interface EffWeapon extends WeaponStats {
  /** Odstęp między trafieniami tego samego wroga, w krokach (dla broni ciągłych). */
  hitSteps: number;
}

export function effectiveStats(run: Run, w: WeaponInst): EffWeapon {
  const s = weaponStatsAt(w.def, w.level);
  const st = run.stats;
  const b = w.bonus;
  // Rytm (zasób Takezo) dokłada szybkość ataku na bieżąco, bez przeliczania statystyk.
  const cooldown = s.cooldown * BAL.attackSpeedMul(st.atkSpeed + rhythmAtk(run) + (b.atk ?? 0));
  // Żarłoczne ostrza (augment): orbita rośnie z zabójstwami na tym poziomie.
  const grow = w.def.kind === 'orbit' ? 1 + (run.cardState['aug.orbit'] ?? 0) : 1;
  // Klapki Berserkera (unikat): bronie kierunkowe strzelają w kierunku ruchu za wielokrotność obrażeń.
  const facing = AIMED.has(w.def.kind) ? 1 + run.flag('facing') : 1;
  return {
    damage: s.damage * st.might * (1 + (b.dmg ?? 0)) * facing,
    cooldown,
    amount: Math.max(0, s.amount + st.amount + (b.amount ?? 0)),
    speed: s.speed * st.projSpeed * (1 + (b.proj ?? 0)),
    area: s.area * st.area * grow * (1 + (b.area ?? 0)),
    duration: s.duration * st.duration,
    pierce: s.pierce,
    knock: s.knock,
    hitSteps: Math.max(4, Math.round(cooldown * 60)),
  };
}

/** Bronie celujące w kierunku (flaga `facing` odbiera im auto-celowanie). */
const AIMED = new Set<WeaponKind>(['bolt', 'boomerang', 'laser', 'cleave', 'lash']);

/** Kąt patrzenia gracza, gdy flaga `facing` wyłącza auto-celowanie; inaczej null. */
function facingAngle(run: Run): number | null {
  return run.flag('facing') > 0 ? Math.atan2(run.player.fy, run.player.fx) : null;
}

/** Promień orbity — wspólny dla logiki i renderu. */
export const orbitRadius = (area: number) => 36 * area;
export const auraRadius = (area: number) => 32 * area;

type Behavior = (run: Run, w: WeaponInst, s: EffWeapon, dt: number) => void;

/** Odlicza czas odnowienia; zwraca true, gdy broń ma wystrzelić w tym kroku. */
function ready(w: WeaponInst, s: EffWeapon, dt: number): boolean {
  w.timer -= dt;
  if (w.timer > 0) return false;
  w.timer += s.cooldown;
  if (w.timer < 0) w.timer = s.cooldown;
  return true;
}

/** N najbliższych wrogów w zasięgu (posortowanych po odległości). */
function nearestN(run: Run, n: number, range: number): Enemy[] {
  const p = run.player;
  const cand = run.hash.list(p.x, p.y, range).filter((e) => !e.dead && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 <= range * range);
  cand.sort((a, b) => (a.x - p.x) ** 2 + (a.y - p.y) ** 2 - ((b.x - p.x) ** 2 + (b.y - p.y) ** 2));
  return cand.slice(0, n);
}

/** Broń pojedynczego celu (rola 'single'): boss albo najbliższa elita w zasięgu; inne bronie i brak takiego celu — null. */
function focusTarget(run: Run, w: WeaponInst, range: number): Enemy | null {
  if (w.def.role !== 'single') return null;
  const p = run.player, b = run.boss;
  if (b && !b.dead && (b.x - p.x) ** 2 + (b.y - p.y) ** 2 <= range * range) return b;
  let best: Enemy | null = null, bd = range * range;
  const n = run.hash.query(p.x, p.y, range, run.qa);
  for (let i = 0; i < n; i++) {
    const e = run.qa[i], d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
    if (e.elite && !e.dead && d <= bd) { best = e; bd = d; }
  }
  return best;
}

function fireProjectile(run: Run, w: WeaponInst, s: EffWeapon, angle: number, forceCrit: boolean): void {
  const boomerang = w.def.kind === 'boomerang';
  const pr = run.spawnProjectile({
    x: run.player.x, y: run.player.y, angle, speed: s.speed, damage: s.damage, src: w.def.name,
    sprite: w.def.proj ?? 'bolt', kind: boomerang ? 'boomerang' : w.def.proj === 'arrow' ? 'arrow' : 'normal',
    pierce: s.pierce, life: boomerang ? s.duration * 2 + 1.5 : s.duration, radius: 3 * s.area, knock: s.knock, forceCrit,
  });
  if (!pr) return;
  if (boomerang) pr.t = -s.duration; // bumerang: t<0 = lot w przód
  // Augmenty pocisków (data/augments.ts).
  if (run.augOn(w, 'bolt_seek') || run.augOn(w, 'staff_seek') || run.augOn(w, 'souls_seek') || run.augOn(w, 'knives_seek')) pr.retarget = 2;
  if (run.augOn(w, 'bolt_split')) pr.split = 1;
  if (run.augOn(w, 'arrow_split')) pr.splitEnd = 1;
  if (run.augOn(w, 'boom_return')) pr.retMul = 2;
  if (run.augOn(w, 'staff_blast')) pr.blast = 0.5;
  // Hybrydy z fuzji (data/weapons.ts): wybuch, rozszczepienie, naprowadzanie.
  const hy = w.def.hybrid;
  if (hy?.blast) pr.blast = Math.max(pr.blast, hy.blast);
  if (hy?.split) pr.split = 1;
  if (hy?.seek) pr.retarget = 2;
  if (hy?.drain) pr.drain = hy.drain;
  if (hy?.dice) { pr.dice = hy.dice; pr.sixBlast = !!hy.sixBlast; }
}

/** Pocisk-odłamek z augmentu (bez dalszych augmentów). */
export function shardProjectile(run: Run, x: number, y: number, angle: number, damage: number, src: string, sprite: string, pierce = 0): void {
  run.spawnProjectile({ x, y, angle, speed: 170, damage, src, sprite, kind: sprite === 'arrow' ? 'arrow' : 'normal', pierce, life: 0.45, radius: 2 });
}

/** Pierścień światła: promień bazowy, czas rozchodzenia się (s) i liczba kroków. */
const NOVA_R = 62, NOVA_T = 0.3, NOVA_STEPS = 8;

/** Dźwięk wystrzału broni (0.34): wg wzorca, a dla pocisków wg rodzaju pocisku. */
function weaponSound(w: WeaponInst): SfxName {
  const d = w.def;
  switch (d.kind) {
    case 'bolt': return d.proj === 'arrow' ? 'w_arrow' : d.proj === 'knife' || d.proj === 'sickle' || d.proj === 'dice' || d.proj === 'gdice' ? 'w_knife' : d.proj === 'ember' || d.proj === 'sun' ? 'w_fire' : d.proj === 'soul' ? 'w_soul' : 'w_bolt';
    case 'chain': return 'w_chain';
    case 'nova': return 'w_nova';
    case 'laser': return 'w_laser';
    case 'meteor': return 'w_meteor';
    case 'boomerang': return 'w_boom';
    case 'mines': return 'w_mine';
    case 'cleave': case 'lash': return 'w_cleave';
    default: return 'w_bolt';
  }
}

const BEHAVIORS: Record<WeaponKind, Behavior> = {
  /** Pociski w najbliższych wrogów; nadmiar pocisków rozchodzi się wachlarzem. */
  bolt(run, w, s, dt) {
    if (!ready(w, s, dt)) return;
    let amount = s.amount;
    let crit = false;
    // Pasywka "co N-ta salwa" działa tylko na broń podstawową bohatera.
    const hp = run.hero.passive;
    const every = Math.max(2, hp.value - run.flag('passive.n'));
    if (hp.kind === 'nthVolley' && w.def.id === run.basicWeaponId && ++w.shots % every === 0) {
      amount += 2 + run.flag('passive.extra');
      crit = true;
    }
    const face = facingAngle(run);
    if (face !== null) {
      for (let i = 0; i < amount; i++) fireProjectile(run, w, s, face + (i - (amount - 1) / 2) * 0.15, crit);
      sfx.play(weaponSound(w));
      return;
    }
    // Pojedynczy cel: cała salwa w bossa / elitę, kolejne pociski w ten sam cel ciasno (rola 'single').
    const focus = focusTarget(run, w, BAL.homing.bolt);
    const targets = focus ? [focus] : nearestN(run, amount, BAL.homing.bolt);
    if (targets.length === 0) { w.timer = 0.1; return; }
    const spread = w.def.role === 'single' ? BAL.roles.spread : 0.15;
    for (let i = 0; i < amount; i++) {
      const t = targets[i % targets.length];
      const base = Math.atan2(t.y - run.player.y, t.x - run.player.x);
      const extra = Math.floor(i / targets.length);
      const off = extra === 0 ? 0 : (extra % 2 ? 1 : -1) * Math.ceil(extra / 2) * spread;
      fireProjectile(run, w, s, base + off, crit);
    }
    sfx.play(weaponSound(w));
  },

  /** Ostrza krążą stale; każdy wróg trafiany co `hitSteps`. */
  orbit(run, w, s, dt) {
    w.angle += s.speed * dt;
    const n = Math.max(1, s.amount);
    const R = orbitRadius(s.area);
    const p = run.player;
    const grow = run.augOn(w, 'orbit_grow');
    // Ciskane ostrza (augment): co 3 s każde ostrze wylatuje na zewnątrz.
    const fling = run.augOn(w, 'orbit_fling') && (w.timer -= dt) <= 0;
    if (fling) w.timer = 3;
    for (let k = 0; k < n; k++) {
      const a = w.angle + (k * Math.PI * 2) / n;
      const bx = p.x + Math.cos(a) * R, by = p.y + Math.sin(a) * R;
      run.enemiesInCircle(bx, by, 4 * s.area, (e) => {
        if (!run.canHit(e, w.slot, s.hitSteps)) return;
        run.damageEnemy(e, s.damage, w.def.name, { kx: e.x - p.x, ky: e.y - p.y, knock: s.knock });
        if (grow && e.dead) run.cardState['aug.orbit'] = Math.min(0.6, (run.cardState['aug.orbit'] ?? 0) + 0.03);
      });
      if (fling) shardProjectile(run, bx, by, a, s.damage * 0.6, w.def.name, w.def.proj ?? 'blade', 2);
    }
  },

  /** Pole wokół gracza: tick obrażeń + spowolnienie. */
  aura(run, w, s, dt) {
    if (!ready(w, s, dt)) return;
    const p = run.player;
    // Puls (augment): co 4. tick fala z mocnym odrzutem; Wysysanie: leczenie za trafionych.
    const pulse = run.augOn(w, 'aura_pulse') && ++w.shots % 4 === 0;
    const R = auraRadius(s.area) * (pulse ? 1.3 : 1);
    let hits = 0;
    run.enemiesInCircle(p.x, p.y, R, (e) => {
      run.damageEnemy(e, s.damage * (pulse ? 1.5 : 1), w.def.name, { kx: e.x - p.x, ky: e.y - p.y, knock: pulse ? 8 : s.knock });
      e.slowT = 0.6;
      e.slowF = Math.max(e.slowF, 0.35);
      hits++;
    });
    if (pulse) { const f = run.addFx('ring', p.x, p.y, w.def.color, 0.3); if (f) f.r = R; }
    if (hits && run.augOn(w, 'aura_drain')) run.sustain(run.stats.maxHp * Math.min(0.01, hits * 0.002));
  },

  /** Błyskawica: pierwszy cel najbliższy, potem skoki do najbliższego nietrafionego. */
  chain(run, w, s, dt) {
    if (!ready(w, s, dt)) return;
    const p = run.player;
    const hit: number[] = [];
    const stun = run.augOn(w, 'chain_stun') ? 0.3 : 0, burst = run.augOn(w, 'chain_burst');
    for (let c = 0; c < s.amount; c++) {
      let cur = c === 0 ? run.nearestEnemy(p.x, p.y, BAL.homing.chain) : run.nearestEnemy(p.x + rng.range(-80, 80), p.y + rng.range(-60, 60), 120, hit);
      let fx = p.x, fy = p.y, any = false;
      for (let j = 0; j <= s.pierce && cur; j++) {
        hit.push(cur.uid);
        const f = run.addFx('line', fx, fy, j % 2 ? C.white : w.def.color, 0.15);
        if (f) { f.x2 = cur.x; f.y2 = cur.y; }
        fx = cur.x; fy = cur.y;
        any = true;
        run.damageEnemy(cur, s.damage, w.def.name, { stun });
        cur = run.nearestEnemy(fx, fy, 55 * s.area, hit);
      }
      // Przeładowany łańcuch (augment): wybuch na ostatnim celu.
      if (burst && any) run.explode(fx, fy, 22 * s.area, s.damage * 0.6, w.def.name, w.def.color, 2);
    }
    if (hit.length) sfx.play(weaponSound(w));
    else w.timer = 0.2;
  },

  /**
   * Pierścień światła (Aurel): rozchodzi się z bohatera do promienia NOVA_R × obszar w NOVA_T s, każdego wroga trafia raz
   * i odpycha od środka. Kolejne pierścienie (ilość) co 0.25 s. Strzela tylko, gdy jakiś wróg jest w zasięgu.
   */
  nova(run, w, s, dt) {
    if (!ready(w, s, dt)) return;
    const p = run.player, R = NOVA_R * s.area;
    if (!run.nearestEnemy(p.x, p.y, R)) { w.timer = 0.2; return; }
    const mend = run.augOn(w, 'light_mend');
    for (let k = 0; k < Math.max(1, s.amount); k++) {
      run.schedule(k * 0.25, () => {
        const x = run.player.x, y = run.player.y, hit = new Set<number>();
        let healed = 0;
        for (let i = 1; i <= NOVA_STEPS; i++) {
          run.schedule((i * NOVA_T) / NOVA_STEPS, () => {
            const rr = (R * i) / NOVA_STEPS;
            run.enemiesInCircle(x, y, rr, (e) => {
              if (hit.has(e.uid)) return;
              hit.add(e.uid);
              run.damageEnemy(e, s.damage, w.def.name, { kx: e.x - x, ky: e.y - y, knock: s.knock });
              // Kojące światło (augment): leczenie za trafionych (do 1% HP na pierścień).
              if (mend && healed < 10) { healed++; run.sustain(run.stats.maxHp * 0.001); }
            });
            // Pierścień rysowany co drugi krok (0.64: mniej warstw naraz), trafienia dalej co krok.
            if (i % 2 === 0) { const f = run.addFx('ring', x, y, i === NOVA_STEPS ? C.white : w.def.color, 0.12); if (f) f.r = rr; }
          });
        }
        sfx.play(weaponSound(w));
      });
    }
  },

  /** Meteoryty spadają na losowych wrogów w pobliżu (strefa z opóźnieniem). */
  meteor(run, w, s, dt) {
    if (!ready(w, s, dt)) return;
    sfx.play(weaponSound(w));
    const p = run.player;
    const focus = focusTarget(run, w, 140);
    const cand = run.hash.list(p.x, p.y, 140).filter((e) => !e.dead);
    for (let i = 0; i < s.amount; i++) {
      const t = focus ?? (cand.length ? rng.pick(cand) : null);
      const x = t ? t.x : p.x + rng.range(-100, 100);
      const y = t ? t.y : p.y + rng.range(-70, 70);
      const z = run.addZone('meteor', x, y, 20 * s.area, s.damage, 0, w.slot, w.def.name);
      if (z) { z.delay = s.duration + i * 0.12; z.knock = s.knock; }
    }
  },

  /** Bumerang: lot w kierunku celu, potem powrót do gracza (logika w systems/projectiles). */
  boomerang(run, w, s, dt) {
    if (!ready(w, s, dt)) return;
    sfx.play(weaponSound(w));
    const p = run.player;
    const t = focusTarget(run, w, 180) ?? run.nearestEnemy(p.x, p.y, 180);
    const base = facingAngle(run) ?? (t ? Math.atan2(t.y - p.y, t.x - p.x) : Math.atan2(p.fy, p.fx));
    const spread = w.def.role === 'single' ? BAL.roles.spread : 0.5;
    for (let i = 0; i < s.amount; i++) fireProjectile(run, w, s, base + (i - (s.amount - 1) / 2) * spread, false);
  },

  /** Promień: strefa 'beam' przyczepiona do gracza na czas `duration`. */
  laser(run, w, s, dt) {
    if (!ready(w, s, dt)) return;
    const p = run.player;
    const t = run.nearestEnemy(p.x, p.y, 200);
    const base = facingAngle(run) ?? (t ? Math.atan2(t.y - p.y, t.x - p.x) : Math.atan2(p.fy, p.fx));
    for (let i = 0; i < s.amount; i++) {
      const a = base + (i - (s.amount - 1) / 2) * 0.35;
      const z = run.addZone('beam', p.x, p.y, 3 * s.area, s.damage, s.duration, w.slot, w.def.name);
      if (z) { z.angle = a; z.len = 170; z.tick = 6; }
      // Rozszczepienie światła (augment): dwa krótsze promienie pod kątem.
      if (run.augOn(w, 'laser_prism')) for (const d of [-0.5, 0.5]) {
        const zz = run.addZone('beam', p.x, p.y, 2 * s.area, s.damage * 0.5, s.duration, w.slot, w.def.name);
        if (zz) { zz.angle = a + d; zz.len = 85; zz.tick = 6; }
      }
    }
    sfx.play(weaponSound(w));
  },

  /** Miny wokół gracza: uzbrajają się, wybuchają przy wrogu albo po czasie. */
  mines(run, w, s, dt) {
    if (!ready(w, s, dt)) return;
    sfx.play(weaponSound(w));
    const p = run.player;
    for (let i = 0; i < s.amount; i++) {
      const z = run.addZone('mine', p.x + rng.range(-18, 18), p.y + rng.range(-18, 18), 22 * s.area, s.damage, s.duration, w.slot, w.def.name);
      if (z) z.knock = s.knock;
    }
  },

  /** Cięcie łukiem ±60° przed graczem; kolejne cięcia rozkładają się po okręgu. */
  lash(run, w, s, dt) {
    if (!ready(w, s, dt)) return;
    // Strona: kierunek patrzenia w poziomie; kolejne cięcia na zmianę w przeciwną stronę i rzędami wyżej / niżej.
    // 0.62: najwyżej BAL.lash.rows rzędów (2 cięcia na rząd). Z +10 pocisków 12 cięć w 6 rzędach przykrywało cały ekran
    // i pierścień pojawiania wrogów — 85% zabójstw poza kadrem, strzelcy ginęli przed pierwszą salwą.
    const side0 = run.player.fx < 0 ? -1 : 1, n = Math.min(2 * BAL.lash.rows, Math.max(1, Math.round(s.amount))), row = 15 * s.area;
    for (let k = 0; k < n; k++) {
      const side = k % 2 ? -side0 : side0, r = Math.floor(k / 2), dy = r === 0 ? 0 : (r % 2 ? -1 : 1) * Math.ceil(r / 2) * row;
      run.schedule(k * 0.07, () => lashCut(run, w, s, side, dy, false));
      // Pełnia mocy Takezo: w Przepływie te same cięcia także w górę i w dół.
      if (powerOn(run)) run.schedule(k * 0.07 + 0.03, () => lashCut(run, w, s, side, dy, true));
    }
    sfx.play(weaponSound(w));
  },

  cleave(run, w, s, dt) {
    if (!ready(w, s, dt)) return;
    const p = run.player;
    const R = 26 * s.area;
    const t = focusTarget(run, w, R + 30) ?? run.nearestEnemy(p.x, p.y, R + 30);
    const base = facingAngle(run) ?? (t ? Math.atan2(t.y - p.y, t.x - p.x) : Math.atan2(p.fy, p.fx));
    let hits = 0;
    for (let k = 0; k < Math.max(1, s.amount); k++) {
      const a = base + (k * Math.PI * 2) / Math.max(1, s.amount);
      run.enemiesInCircle(p.x, p.y, R, (e) => {
        let d = Math.atan2(e.y - p.y, e.x - p.x) - a;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        if (Math.abs(d) > 1.05) return;
        run.damageEnemy(e, s.damage, w.def.name, { kx: e.x - p.x, ky: e.y - p.y, knock: s.knock });
        hits++;
      });
      // Fala ostrza (augment): przebijająca fala w kierunku cięcia.
      // Startuje na krawędzi cięcia (nie trafia drugi raz tych samych), szeroka jak cięcie, przelatuje przez teren.
      if (run.augOn(w, 'axe_wave')) {
        const pr = run.spawnProjectile({ x: p.x + Math.cos(a) * R * 0.6, y: p.y + Math.sin(a) * R * 0.6, angle: a, speed: 190, damage: s.damage * 0.7, src: w.def.name, kind: 'wave', pierce: 999, life: 0.65, radius: 9 * s.area, knock: s.knock });
        if (pr) pr.bounces = 0;
      }
      const f = run.addFx('arc', p.x, p.y, w.def.color, 0.15);
      if (f) { f.r = R; f.a0 = a - 1.05; f.a1 = a + 1.05; }
    }
    // Krwawe cięcie (augment): leczenie za trafionych.
    if (hits && run.augOn(w, 'axe_blood')) run.sustain(Math.min(5, hits * 0.5));
    sfx.play(weaponSound(w));
  },
};

/** Jedno cięcie bicza: pas od bohatera w stronę `side` (±1), przesunięty w bok o `off`; `up`: pionowo (góra / dół) zamiast poziomo. */
function lashCut(run: Run, w: WeaponInst, s: EffWeapon, side: number, off: number, up: boolean): void {
  const p = run.player, L = Math.min(BAL.lash.len, 58 * s.area), h = 7 * s.area, reach = side * L / 2;
  const cx = p.x + (up ? off : reach), cy = p.y + (up ? reach : off), hw = up ? h : L / 2, hh = up ? L / 2 : h, dmg = up ? s.damage * BAL.fullPower.rhythm.dmg : s.damage;
  run.enemiesInCircle(cx, cy, L / 2 + h + 8, (e) => {
    if (Math.abs(e.x - cx) > hw + e.radius || Math.abs(e.y - cy) > hh + e.radius) return;
    run.damageEnemy(e, dmg, w.def.name, { kx: up ? 0 : side, ky: up ? side : 0, knock: s.knock });
  });
  const f = up ? run.addFx('slash', cx, p.y + side * 4, C.gold, 0.16) : run.addFx('slash', p.x + side * 4, cy, w.def.color, 0.16);
  if (f) { f.x2 = up ? cx : p.x + side * L; f.y2 = up ? p.y + side * L : cy; f.w = h; }
}

export function updateWeapons(run: Run, dt: number): void {
  for (const w of run.weapons) BEHAVIORS[w.def.kind](run, w, effectiveStats(run, w), dt);
}
