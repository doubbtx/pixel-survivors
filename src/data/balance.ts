import type { Stats } from '../entities/types';

/**
 * Wszystkie wzory balansu w jednym miejscu. Czas `t` w sekundach od startu poziomu.
 * Zmieniając liczby tutaj, tuningujesz całą grę bez dotykania systemów.
 */
export const BAL = {
  // --- run ---
  /** Co ile sekund pojawia się elita. */
  eliteEvery: 55,
  /**
   * Zdolność elity (systems/enemies.ts eliteAbility): co `cdMin`-`cdMax` s, z zapowiedzią `windup` s, gdy gracz jest bliżej niż `range`.
   * Elity wręcz: szarża (`chargeSpeed`) i pierścień `ring` pocisków przy lądowaniu; strzelające: na zmianę dwie serie wachlarza
   * `fan` pocisków z wyprzedzeniem ruchu gracza i pierścień z luką (`gapRing`).
   */
  eliteAbility: { cdMin: 2.2, cdMax: 3.2, windup: 0.5, range: 200, chargeSpeed: 210, ring: 12, fan: 6, gapRing: 18 },
  maxEnemies: 1000,
  /** Zasoby wyboru przy level upie na cały run. */
  rerolls: 3,
  skips: 2,
  banishes: 2,
  weaponSlots: 6,
  /**
   * Jakość ulepszeń broni przy awansie (data/upgrades.ts): wagi jakości 0-4 (Zwykłe..Legendarne), Szczęście mnoży wagę
   * jakości q przez (1 + szczęście × luckMul × q); wartości bonusów dla jakości 0-4; +1 pocisk od jakości amountFrom.
   */
  weaponQuality: {
    weights: [62, 24, 9, 4, 1],
    luckMul: 1.5,
    amountFrom: 3,
    values: {
      dmg: [0, 0.06, 0.1, 0.16, 0.25],
      atk: [0, 0.05, 0.08, 0.12, 0.18],
      area: [0, 0.06, 0.1, 0.15, 0.22],
      proj: [0, 0.08, 0.12, 0.18, 0.25],
      amount: [0, 0, 0, 1, 1],
      crit: [0, 0.02, 0.03, 0.05, 0.08],
      elem: [0, 0.08, 0.12, 0.2, 0.3],
    },
  },
  /** Sługi (systems/minions.ts): limit naraz, szybkość, zasięg szukania celu, odstęp ciosów, promień zwarcia, odległość od gracza bez celu. */
  /**
   * Sługi. 0.63.1 (tester Morwen: sługi 68-82% obrażeń w akcie 1, akt 1 Magicznej przechodzony bez ulepszania broni, boss
   * aktu 1 w 1-3 s): limit 40 → 30, duch Zewu dusz 8 → 6 s, bossowie, elity i minibossowie dostają od sług × `bigMul`.
   */
  minions: { cap: 30, speed: 85, range: 180, hitEvery: 0.5, radius: 6, bigRadius: 10, follow: 26, passiveDmg: 12, passiveLife: 6, harvestChance: 0.1, bigMul: 0.5 },
  /**
   * Zasoby bohaterów (systems/resource.ts). Karty: res.gain (+przyrost), res.power (+siła efektu), res.max (+pojemność).
   * focus: trafienie wroga dalej niż `range` daje 1 (najwyżej co `gap` s); +`crit` krytyka za punkt; pełna = darmowa Salwa i zostaje `keep`;
   *        oberwanie zabiera ułamek `hurtLoss`.
   * fury: cios we wroga bliżej niż `meleeR` daje `hit` (co `gap` s), oberwanie `hurt` × ułamek maks. HP × 100, zabójstwo w pobliżu `kill`;
   *       w trakcie budowania do +`might` obrażeń i -`dr` otrzymanych; po `idle` s bez walki opada o `decay`/s.
   *       Pełna furia = Szał na `rage` s (sekret Berserk: × `rageHold`): +`rageMight` obrażeń, +`rageAtk` szybkości ataku,
   *       leczenie `rageLeech` zadanych obrażeń, -`dr` otrzymanych; pasek odlicza czas Szału i spada do zera.
   * heat: Q/E dają `cast`; czary zadają do +`spell` obrażeń; powyżej `burnFrom` tracisz `burn` maks. HP/s (nie zabija); opada `decay`/s;
   *       unik od `ventMin` zrzuca żar: wybuch (promień `ventR`, obrażenia kart `vent` × żar) i płonąca ziemia.
   * souls: zabity wróg bliżej niż `range` daje 1; pełne: sługa za `auto` dusz; R zużywa wszystkie: +`ultDmg` obrażeń sług za duszę,
   *        +1 sługa za każde `ultExtra` dusz.
   */
  /**
   * Tryb łatwy (Ustawienia): o tyle mniej obrażeń i HP wrogów. Boss dodatkowo × (1 - `boss`), bo Niedzielny dochodził do bossa aktu 3
   * w 188 z 420 wypraw, a wygrywał 28 z tych walk (0.73.1, BALANCE.md).
   */
  easy: { dmg: 0.4, hp: 0.25, boss: 0.35 },
  /**
   * Sekretny biom Pustka w Endless (Run.levelFor): po pełnym cyklu biomów, gdy Pakt ma co najmniej `voidPact`
   * albo run trwa co najmniej `voidEndlessTime` s. W Ekspedycji Pustkę otwiera Klucz Pustki (akt 4).
   */
  voidPact: 5,
  voidEndlessTime: 1200,
  /** Muzyka (core/music.ts): tylu wrogów naraz daje pełną intensywność walki (bez bossa). */
  musicCrowd: 140,
  /**
   * Wyczyny (data/feats.ts): Spokój (s bez trafienia), minimalny czas poziomu dla wyczynów poziomowych, Spartanin (maks. poziom postaci),
   * Mistrz kombo (zabójstwa), Łowca elit (elity na poziomie), szybki boss (s), próg HP „Na krawędzi”,
   * Rzeź (zabójstwa w oknie s), passa Nietykalnego (+obrażenia), nagrody: odłamki, losowania kart, złoto (× głębokość).
   */
  feats: { calmAfter: 10, minTime: 60, spartanLevel: 10, combo: 300, elites: 5, speedBoss: 30, edgeHp: 0.15, massacreKills: 250, massacreWindow: 30, streakMight: 0.08, shards: 4, rerolls: 2, gold: 40 },
  /** Odstęp pomiaru DPS do wykresu na ekranie końca (s). */
  dpsEvery: 5,
  /** Bestiariusz (data/bestiary.ts): bonus obrażeń przeciw wrogowi po progach `master` i `legend` zabójstw. */
  bestiary: { master: 0.05, legend: 0.1 },
  /**
   * Pełnia mocy (0.75, data/fullpower.ts, Ekspedycja): wielka moc bohatera za bossa aktu 2, od następnej wyprawy. Trwa, dopóki gracz gra
   * dobrze, i daje tylko atak: bez HP i tarcz, żeby nieuwaga dalej zabijała. `quick`: akt 1 na poziomach map do `tier` (bez Udręki):
   * cel mapy × goal, doświadczenie +xp (wyrównuje krótszy cel), wrogowie nie gonią siły zestawu, boss ma +bossHp życia, a sufit obrażeń
   * wrogów × cap obejmuje tylko zwykłe walki, mapy elit i Zasadzki (z bossem włącznie Niedzielny ginął na nim w 8 z 12 prób zamiast w 3).
   * focus: darmowa Salwa co `every` s przy pełnej Celności; fury: zabójstwo w Szale +kill s, trafienie -hurt s, co `slam` zabójstw darmowy
   * Wstrząs (najwyżej co `gap` s); heat: Kula ognia co `every` s powyżej burnFrom, Q i E grzeją × gain, unik zostawia `keep` żaru (zrzucany do zera nigdy nie dochodził do progu); souls: duch z każdego zabitego w pobliżu, najwyżej `cap`
   * sług naraz; streak: Egzekucja co `every` s przy pełnym kombo; faith: Łaska wzywa Sąd jak za pełną wiarę (najwyżej co `gap` s), trafienie -hurt wiary;
   * rhythm: w Przepływie także cięcia w górę i w dół × dmg. `range`: darmowe użycie tylko z wrogiem w tej odległości.
   */
  fullPower: {
    quick: { tier: 1, goal: 0.6, xp: 0.6, cap: 1.6, bossHp: -0.4 },
    focus: { every: 1, range: 180 },
    fury: { kill: 0.5, hurt: 1.5, slam: 12, gap: 1 },
    heat: { every: 0.7, range: 160, keep: 0.5, gain: 2 },
    souls: { cap: 16 },
    streak: { every: 2, range: 45 },
    faith: { hurt: 15, gap: 2 },
    rhythm: { dmg: 1.6 },
  },
  resource: {
    focus: { max: 40, range: 70, gap: 0.15, crit: 0.005, keep: 0.25, hurtLoss: 0.5, shield: 0.06, shieldCap: 0.18 },
    fury: { max: 100, meleeR: 52, hit: 1, gap: 0.12, hurt: 1.5, kill: 1, might: 0.15, dr: 0.2, idle: 3, decay: 15, rage: 6, rageHold: 1.5, rageMight: 0.4, rageAtk: 0.3, rageLeech: 0.03 },
    heat: { max: 100, cast: 20, spell: 0.6, burnFrom: 75, burn: 0.03, decay: 3, ventMin: 40, ventR: 50, vent: 0.7, ventShield: 0.08, ventShieldCap: 0.2 },
    souls: { max: 30, range: 150, auto: 10, ultDmg: 0.03, ultExtra: 10 },
    /** Kombo (Vesper): +1 za trafienie co `gap` s; obrażenia do +might przy pełnym; Egzekucja +exec za punkt; Taniec ostrzy tnie co danceEvery kroków. */
    streak: { max: 40, gap: 0.08, might: 0.5, exec: 0.04, danceEvery: 6 },
    /**
     * Wiara (Aurel): zabójstwa w `range` (+1, elita 3, boss 10), leczenie +heal za każdy 1% maks. HP. Pełna: Łaska (leczenie i tarcza
     * jako ułamek HP) i zużycie `grace`. Sąd: +judgDmg obrażeń za punkt, +1 cel za judgExtra punktów, Sąd ostateczny zostawia `keep`.
     * Strażnicy leczą `guardHeal` maks. HP trafieniem; Opiekun: tarcza shieldPer za sługę (do shieldCap).
     */
    /**
     * Rytm (Takezo, 0.34.2): +1 za trafienie co `gap` s (odbicie: BAL.resource.parry.rhythm), +atk szybkości ataku za punkt w trakcie budowania;
     * oberwanie zabiera hurtLoss. Pełny: Przepływ na `flow` s (+flowAtk szybkości ataku, +flowDmg obrażeń, Tysiąc cięć
     * odnowiony), pasek opada do zera, potem budowanie od nowa. Iai: poza Przepływem +iai obrażeń za punkt (zużywa Rytm),
     * w Przepływie ×flowIai i Przepływ trwa dalej.
     */
    rhythm: { max: 40, gap: 0.04, hit: 1.5, drain: 16, atk: 0.0075, iai: 0.02, flow: 5, flowAtk: 0.6, flowDmg: 0.2, flowIai: 2 },
    /** Mikiri (pasywka Takezo): szansa na odbicie base + perLevel × (poziom − 1), najwyżej max (razem z flagą passive.parry); po odbiciu iframes s nietykalności (tylko to trafienie); kontra wokół (riposteR), +rhythm rytmu, odbity pocisk: reflect × obrażenia kart. */
    parry: { base: 0.05, perLevel: 0.006, max: 0.35, riposteR: 26, rhythm: 6, reflect: 1.5, iframes: 0.1 },
    faith: { max: 100, range: 150, heal: 0.5, graceHeal: 0.1, graceShield: 0.06, grace: 60, judgDmg: 0.01, judgExtra: 10, keep: 0.3, guardHeal: 0.004, shieldPer: 0.03, shieldCap: 0.18 },
  },
  /**
   * Zadania w trakcie poziomu (data/tasks.ts, systems/tasks.ts): pierwsze po `first` s, kolejne co `every` s; kamień czeka `acceptLife` s
   * w odległości placeMin-placeMax. Łowy: elita w odległości `huntDist` od kamienia. Totem: promień, utrata HP (% na s za wroga, liczonych najwyżej `totemMax`),
   * utrata HP, gdy gracz jest dalej niż `totemGuard`.
   * Krąg: promień. Złoto za zadanie × głębokość. Karna fala: zwykli wrogowie i elity.
   */
  tasks: { first: 40, every: 60, acceptLife: 25, placeMin: 90, placeMax: 150, huntDist: 60, totemR: 40, totemKillR: 70, totemDrain: 1.5, totemMax: 5, totemGuard: 70, totemAlone: 4, circleR: 32, gold: 25, ore: 1, failWave: 16, failElites: 2 },
  /** Poziom broni, od którego przy awansie pojawiają się jej augmenty (data/augments.ts). */
  augmentMinLevel: 3,
  passiveSlots: 6,

  // --- doświadczenie ---
  /** XP potrzebne, by z poziomu `lvl` wejść na `lvl+1`. Rośnie kwadratowo, bez sufitu. */
  xpToNext: (lvl: number) => Math.floor(5 + lvl * 5 + lvl * lvl * 0.6),

  // --- skalowanie wrogów (wykładniczo w czasie; łagodny start: obrażenia od 60% do pełnych w 1. minucie) ---
  enemyHpMul: (t: number) => Math.pow(1.38, t / 60),
  enemyDmgMul: (t: number) => Math.pow(1.22, t / 60) * Math.min(1, 0.45 + t / 300),
  /** Docelowa liczba wrogów na mapie; spawner dąży do niej. */
  targetEnemies: (t: number) => Math.min(1000, 6 + 0.75 * t + 0.004 * t * t),
  /** Odstęp elit maleje w późnej grze (czas fal) do 35% wartości bazowej. */
  eliteGap: (t: number) => Math.max(0.35, 1 - t / 700),
  /** Gęstość salw wrogów (mnożnik liczby pocisków) rośnie po 4. minucie czasu fal, do +60%. */
  patternDensity: (t: number) => 1 + Math.min(0.6, Math.max(0, (t - 240) / 600)),
  /**
   * Siła buildu (0.35.2): HP wrogów = baza × `floor(poziom postaci)` × pogoń. Podłoga to oczekiwana siła na danym poziomie
   * (dopasowana do telemetrii bez sufitu: log(siły) koreluje z poziomem 0.82, z głębokością 0.66), pogoń dopasowuje się
   * do średniego DPS (średnia krocząca `emaSec` s, tylko obrażenia zadane, bez nadwyżki ponad HP wroga), tak by przeciętny
   * wróg ginął w ok. `ttk(t)` s — ale łagodnie: pierwiastek (`chaseExp`), w granicach `chaseMin`-`chaseMax`. Build 4× ponad
   * podłogę zabija 2× szybciej (dawniej 1.3×), najsłabsze buildy dostają do 55% litości. Całość ≥ 1 i ≤ `max` (jak dawniej).
   * Obrażenia wrogów NIE zależą od siły buildu (0.35.1): krzywa `dmg(głębokość, czas na tej głębokości)` zastąpiła
   * `powerMul^0.45`. Dopasowana do 35. percentyla dawnego mnożnika z telemetrii bota (21 runów Endless, 14 Ekspedycji):
   * ×2 na głębokość, w obrębie głębokości rośnie z czasem (najwyżej ×2; na pierwszej głębokości wolniej i najwyżej ×1.6
   * — nowi gracze i słabe buildy), sufit jak dawniej 60^0.45 ≈ 6.3. Wobec dawnego wzoru (ta sama próbka): Endless mediana
   * ×0.84, P90 ×1.6; Ekspedycja mediana ×1.0, P90 ×1.11.
   * Dodatkowo poziom postaci (`levelHp`, `levelDmg` na poziom).
   */
  power: {
    emaSec: 15,
    baseHp: 15,
    ttk: (t: number) => 0.06 + 0.06 * Math.exp(-t / 240),
    floor: (level: number) => Math.pow(1.06, Math.max(0, level - 12)),
    chaseExp: 0.5,
    chaseMin: 0.45,
    // 0.60: sufit 300 / pogoń 8 → 1000 / 12 — od aktu 3 mnożnik stał na suficie przy DPS 50-100× wyższym, wrogowie
    // ginęli na pierścieniu pojawiania (poza kadrem), a akty 3-4 były łatwiejsze niż akt 2.
    chaseMax: 12,
    max: 1000,
    dmg: (depth: number, t: number) => Math.min(6.3, Math.pow(2, depth - 1) * (depth <= 1 ? Math.min(1.6, 1 + t / 300) : Math.min(2, 1 + t / 120))),
    levelHp: 0.01,
    levelDmg: 0.012,
    /**
     * Ekspedycja (0.62, gracz: Koszmarna „bez problemu”): pogoń mocniejsza na wyższych poziomach map (indeks = MAP_RARITY)
     * i na Udręce (`…PerTorment` na poziom), tylko dla buildu ponad `knee` × podłoga: powyżej kolana wykładnik
     * `chaseExp` + `exp`, sufit pogoni `chaseMax` × `max`. Na Koszmarnej build 13× ponad podłogą (Takezo 61, 680K DPS
     * w akcie 3) dostaje HP wrogów ×1.15 od razu (w symulacji ×1.3 po ustaleniu się, bo więcej wrogów żyje), 50× ponad
     * podłogą ×1.35; build do 4× ponad podłogą (przeciętny bot, nowi gracze) bez zmian. Zwykła i Magiczna bez zmian.
     * Sufit całego mnożnika (0.62, weteran: Koszmarna, akt 3, DPS 37M — mnożnik stał na 1000, zwykła mapa przechodzona
     * w miejscu, miniboss Polowania w 3 s): `max` × `top[poziom]` + `topPerTorment` na poziom Udręki.
     */
    // 0.63.1 (gracz: Morwen, Koszmarna w 9 min, ok. 670 obrażeń przez całą wyprawę, średnio 21 mln DPS): pogoń wyżej na Rzadkiej i Koszmarnej.
    tier: { knee: 4, exp: [0, 0, 0.08, 0.16] as number[], max: [1, 1, 1.5, 2.5] as number[], expPerTorment: 0.02, maxPerTorment: 0.1, top: [1, 1, 2, 4] as number[], topPerTorment: 0.4 },
  },
  /**
   * Sytuacje (systems/situations.ts, 0.39): pierwsza po `first` s czasu poziomu, potem co `every` s (po `lateAfter` s czasu fal
   * co `everyLate`), zapowiedź `warn` s, odłożenie o `eventGap` s przy pierścieniu EVENTS, nierozbita wygasa po `expire` s;
   * nagroda za rozbicie: monety, Rytuał: skrzynia elity, gdy obaj przywoływacze zginą w `ritualWindow` s.
   */
  situations: { first: 30, every: [75, 100] as [number, number], everyLate: [60, 80] as [number, number], lateAfter: 600, warn: 2, eventGap: 20, expire: 60, coins: 8, ritualWindow: 20 },
  /**
   * Czytelność (0.40): tryby 'auto' i 'dim' ataków gracza — przygaszenie przy ≥ `on` pociskach wrogów w promieniu (albo
   * w walce z bossem), koniec przy ≤ `off`; 'auto' schodzi do `alpha`, 'dim' z `dim` do `dimMin`. 0.62 (playtest: pociski
   * ginęły w efektach): najwyżej `projDraw` rysowanych pocisków gracza (reszta działa, tylko nie jest rysowana), jasna
   * obwódka pocisków wrogów z alfą `ring`, błysk trafienia bossa / elity najwyżej co `bigFlashGap` s (nie zakrywa zapowiedzi).
   * 0.62 runda 2: zapowiedzi ataków wrogów w warstwie nad efektami gracza z ciemnym podkładem (alfa `tellBack` względem
   * zapowiedzi) i przyciemnionym obszarem uderzeń z ziemi / stożka (`tellShade`); znacznik gracza w tłumie (strzałka nad
   * głową, mocniejsza elipsa) od połowy `markerCrowd` wrogów, pełny przy `markerCrowd` (albo przy przygaszaniu ataków).
   * 0.63: aura o promieniu ponad `auraBig` px bez wypełnienia, plamy meteorów bledsze ponad `meteorMany` stref naraz,
   * promień (laser) rysowany najwyżej na `beamMax` px szerokości (reszta trafienia bladym pasmem).
   * 0.64: pierścienie (fale Świętego światła) i Uświęcona ziemia ponad `auraBig` px bez wypełnienia, brzeg z alfą `bigRingA`.
   * 0.74: `dim` / `dimMin` z 0.35 / 0.2, bo na jasnym podłożu komiksowym tak blade ataki gracza znikały.
   */
  readability: { radius: 110, on: 20, off: 12, ema: 0.3, alpha: 0.55, flashCrowd: 500, dim: 0.55, dimMin: 0.32, projDraw: 300, ring: 0.6, bigFlashGap: 0.5, tellBack: 0.85, tellShade: 0.4, markerCrowd: 150, auraBig: 80, meteorMany: 6, beamMax: 10, bigRingA: 0.35 },
  /** 0.47 (gracz: „biorę bronie dystansowe i samo się wygrywa”; pomiar: wręcz ≈ 30% zabójstw pocisków naprowadzanych).
   * Mnożniki obrażeń/obszaru broni wg wzorca (z ewolucjami) i wg id (prefiks), plus bonus za trafienia z bliska. */
  weaponTune: {
    kind: { aura: { dmg: 1.5, area: 1.3 }, orbit: { dmg: 1.5, area: 1.3 }, cleave: { dmg: 1.35, area: 1.1 }, lash: { dmg: 1.45, area: 1.15 }, nova: { dmg: 1.2, area: 1.1 }, mines: { dmg: 1.25 } } as Record<string, { dmg: number; area?: number }>,
    id: { chain: 0.85 } as Record<string, number>,
  },
  close: { r: 50, bonus: 0.2 },
  /** Cięcia poziome (wzorzec 'lash', katana Takezo, 0.62): najwyżej `rows` rzędów po 2 cięcia (dalsze pociski nie dokładają
   * cięć) i długość cięcia najwyżej `len` px (połowa widoku ma 160 px) — wcześniej przy obszarze ×4 cięcie sięgało 235 px. */
  lash: { rows: 3, len: 150 },
  /** Role broni (0.61, WeaponDef.role): mnożnik obrażeń na bossach, elitach i minibossach (`big`). Pojedynczy cel celuje
   * najpierw w bossa / elitę w zasięgu, a pociski w jeden cel rozchodzą się o `spread` rad zamiast 0.15 (bliżej celu). */
  roles: {
    single: { big: 1.25 },
    crowd: { big: 0.5 },
    hybrid: { big: 1.15 },
    spread: 0.12,
  },
  /** 0.49 (runda 2, Agent 2): strzelcy bliżej (keepDist ×0.75) i po salwie naciskają o `step` px przez `t` s (gdy bliżej niż
   * `near` × keepDist). Trans bitewny: przy ≥ `min` wrogach w pierścieniu bliskiego dystansu −`taken` obrażeń, zabójstwo z bliska
   * leczy `killHeal` maks. HP (wspólny budżet drainHeal). */
  press: { keepMul: 0.75, step: 30, t: 1.5, near: 1.5 },
  /** Scenariusze map (0.56): bezpieczniki rytmu, oddech, gęstość zwykłych fal w trakcie uderzenia, czas „trwania” uderzenia. */
  scripts: { first: 20, gap: 12, last: 0.9, breath: 5, beatDensity: 0.85, beatDur: 10, tierSize: 0.1, size: 1.3 },
  /**
   * Automatyczny ekwipunek po łupie: zamiana przy przewadze oceny o `margin` i `perUpg` pkt za każde ulepszenie założonego.
   * `melee`: profil wag oceny (itemScore) dla buildu z przewagą broni bliskiego zasięgu (`kinds`); reszta wag bez zmian.
   * Ilość (`amount`) zostaje przy domyślnej wadze: orbita, fala, smagnięcie i cięcie rosną z nią liniowo
   * (systems/weapons.ts; cięcia poziome katany tylko do `BAL.lash.rows` rzędów).
   */
  autoEquip: {
    margin: 0.08, perUpg: 0.5,
    melee: { kinds: ['aura', 'orbit', 'cleave', 'lash', 'nova'] as string[], w: { area: 1.4, duration: 0.9 } as Partial<Record<keyof Stats, number>> },
  },
  /** Odrodzenie (Feniks i inne): nietykalność (s) i promień, w którym zwykli wrogowie giną, a pociski znikają. */
  revive: { iframes: 3, r: 130, stop: 1 },
  /** Limit pojedynczego trafienia gracza jako ułamek maks. HP (0.59): `base`, +`perTorment` na poziom Udręki, do `max`. */
  hitCap: { base: 0.4, perTorment: 0.04, max: 0.8 },
  /**
   * Ochrona przed wybuchem obrażeń (0.62, playtest: pełne HP → 0 w 0,5–2 s): obrażenia z ostatnich `window` s powyżej
   * `frac` maks. HP (+`perTorment` na poziom Udręki, do `max`) wchodzą tylko w `over` części. Funkcja rosnąca: więcej
   * trafień dalej znaczy więcej obrażeń, więc stanie w ogniu nadal zabija szybciej niż ruch — tylko wolniej niż w ułamek sekundy.
   */
  burst: { window: 1, frac: 0.3, over: 0.35, perTorment: 0.03, max: 0.6 },
  trance: { min: 3, taken: 0.15, killHeal: 0.002 },
  /** Zasięg wyboru celu broni naprowadzanych (było 200 / 170): strzelają do wrogów bliżej, nie z drugiego końca ekranu. */
  homing: { bolt: 160, chain: 130 },
  /**
   * Łowczyni (pasywka Vesper): najkrótszy odstęp między odnowieniami Ciosu z cienia, s (0.67). Bez niego w tłumie aktów 2-3 cios wracał
   * co 0,7 s, a jego nietykalność obejmowała 74% czasu gry (inni 30-43%); Ekspert kończył nią akt 3 w 45% wypraw, resztą w 6%.
   */
  huntressGap: 3,
  /**
   * Boss słabnie (0.40): po `after` s walki otrzymuje coraz więcej obrażeń, do ×(1 + `max`) po kolejnych `ramp` s
   * (długie walki słabych buildów; bossowie aktów i Endless, bez Króla z kurhanu, strażników i minibossów).
   * W Ekspedycji w tym samym tempie bije mocniej, do ×(1 + `rage`) (0.67): samo słabnięcie premiowało przeczekanie. Aurel i Borgun
   * wygrywali z bossem aktu 1 po 150-210 s stania i leczenia, reszta walczyła 65-105 s.
   */
  bossSoften: { after: 90, ramp: 60, max: 1, rage: 0.6 },
  /**
   * Cechy zachowania elit (R3, 0.41): od `from` s czasu fal. Dowódca: aura `auraR`, wzmocnienie co `stamp` s na `buffT` s
   * (+`speed`, +`dmg`). Rozszczepiacz: `kids` kopii z HP × `kidHp` zwykłego wroga. Sztandar: co `bannerEvery` s strefa `bannerR`
   * na `bannerLife` s (leczenie wrogów `bannerRegen`/s maks. HP, gracz +`bannerTaken` obrażeń). Cień: co `phaseEvery` s
   * znika na `phaseTime` s i pojawia się do `phaseStep` px bliżej gracza.
   */
  eliteTraits: { from: 150, auraR: 70, stamp: 0.25, buffT: 0.35, speed: 0.25, dmg: 0.25, kids: 3, kidHp: 1.5, bannerEvery: 8, bannerR: 50, bannerLife: 6, bannerRegen: 0.03, bannerTaken: 0.2, phaseEvery: 4, phaseTime: 1, phaseStep: 40 },
  /** Relikwie (data/relics.ts, R2): limit, wartości efektów i wad. */
  /** Bronie 0.43: Kości (szansa szóstki: baza + Szczęście × sixLuck, maks. sixMax) i budżet leczenia Sierpa krwi (ułamek maks. HP na sekundę). */
  dice: { six: 1 / 6, sixLuck: 1 / 8, sixMax: 0.5, low: 0.5, high: 1.6, blast: 0.5, blastR: 20, coinEvery: 1 },
  drainPerSec: 0.015,
  /**
   * Odkrycia (0.61, data/unlocks.ts grantDiscovery): punkty za koniec runu (`run`), każdy ukończony akt Ekspedycji
   * (`act`) i co `endlessMin` minut Endless; co `every` punktów otwiera się najbliższa zablokowana zawartość.
   * Pierwsze odkrycia tańsze (0.62, playtest: 4 przegrane runy bez żadnego odblokowania): n-te kosztuje `first[n]` punktów
   * (n = ile zawartości już odblokowane, także z warunków), dalej `every` — nowy gracz dostaje coś po 1. i 2. runie.
   * Od startu otwarte: `goldPerTag` pierwszych złotych kart każdego tagu i `prism` pierwszych pryzmatycznych (data/cards.ts `cardLock`).
   */
  discovery: {
    run: 1, act: 1, endlessMin: 5, every: 3, first: [1, 1, 2] as number[], goldPerTag: 2, prism: 5,
    /** Progi warunków „w jednym runie” (data/unlocks.ts CONTENT); próg synergii = jej poziom (1 = 3 punkty, 2 = 6). */
    goals: { magnet: 25, laser: 40, reactions: 250, crits: 3000, heal: 2500, kills: 3000, synTier: 2, minesMin: 10 },
  },
  /** Kradzież życia (0.60): osobny budżet, ułamek maks. HP na sekundę; wcześniej 2% za każde trafienie = kilka pasków HP na s. */
  // 0.63.2: budżet z samej statystyki — 5% kradzieży = do 2,5% maks. HP/s przy trafianiu (wcześniej stałe 4%/s dla każdej wartości,
  // a ze wspólnym sufitem BAL.sustain każda wartość dawała to samo). Pauza pokazuje oba (Lifesteal „4% (2%/s)”, Regeneration „maks.”).
  lifestealRate: 0.5,
  /**
   * Sufit stałego leczenia (0.63): regeneracja, kradzież życia, Sierp krwi i Piętno razem najwyżej tyle maks. HP na sekundę.
   * Ekspedycja wg poziomu map (Zwykła, Magiczna, Rzadka, Koszmarna) minus `perTorment` za stopień Udręki; Endless: `endless`
   * do głębokości `endlessFrom`, potem mniej o `perDepth`. Nigdy poniżej `min`. Mikstury, obóz i Kielich bez limitu.
   * Weteran 0.62.1: poziom ~170, regeneracja 8,5 HP/s i kradzież życia przykrywały wszystko na Koszmarnej.
   */
  /**
   * Maks. HP bohatera wg poziomu map Ekspedycji (Zwykła, Magiczna, Rzadka, Koszmarna; Udręka jak ostatni). 0.62 podniosło
   * bazowe HP o 15-45% dla nowicjuszy; od Magicznej wraca mniej więcej dawne HP (testerzy: wyższe poziomy za łatwe).
   */
  heroHpTier: [1, 0.85, 0.8, 0.8] as number[],
  // 0.63.2 (gracz: pierwsza wyprawa na Zwykłej do aktu 3, stanie z tarczą): niżej na każdym poziomie, tarcza za zabójstwa w tym samym budżecie.
  sustain: { tier: [0.035, 0.025, 0.018, 0.013] as number[], perTorment: 0.001, endless: 0.025, endlessFrom: 3, perDepth: 0.002, min: 0.008 },
  /** Piętno Aurela (0.43): leczenie za trafienie napiętnowanego (ułamek maks. HP, w budżecie drainPerSec; do Wiary liczy się `faith` leczenia), maks. czas, przedłużanie w Uświęconej ziemi (s/s), tarcza Opiekuna za napiętnowanego w `guardR`, wybuch Włóczni świtu. */
  brand: { heal: 0.003, faith: 0.5, max: 12, shieldCap: 0.1, sanct: 1.5, guardR: 120, shieldPer: 0.02, boom: 0.6, boomR: 24, speed: 260, life: 0.6, width: 9 },
  relics: { max: 3, offer: 3, prismWeak: 2.25, prismResist: 0.25, huntElite: 0.4, huntRegular: 0.1, cloakTime: 1, cloakCd: 8, cloakHp: 0.75, maceTime: 6, maceDmgLoss: 0.15, turncoatHp: 1.5, turncoatAura: 0.5, hornWindow: 15, chaliceHeal: 0.15, bossDmg: 1.25, shopMarkup: 1.25 },
  /** Odstęp próbek telemetrii runu (s). */
  telemetryEvery: 15,
  /** Maks. spawnów na sekundę (żeby fala nie pojawiała się w jednej klatce). */
  spawnRateCap: (t: number) => 4 + t * 0.15,
  eliteHpMul: 20,

  // --- głębokość kampanii (poziom 1, 2, 3...) — mnożniki wykładnicze bez sufitu ---
  depthHpMul: (depth: number) => Math.pow(1.9, depth - 1),
  depthDmgMul: (depth: number) => Math.pow(1.35, depth - 1),
  /** Obrażenia efektów kart rosną z głębokością, żeby karty nie traciły znaczenia. */
  cardPower: (depth: number) => Math.pow(1.3, depth - 1),
  /** Leczenie (ułamek maks. HP) przy przejściu na następny poziom. */
  levelClearHeal: 0.2,

  // --- przedmioty ---
  /** Skalowanie mnożnika obrażeń broni z poziomem przedmiotu (wykładniczo, bez sufitu). */
  itemScale: (ilvl: number) => Math.pow(1.3, ilvl - 1),
  /** Skalowanie HP/regeneracji z przedmiotów (nadąża za wzrostem obrażeń wrogów). */
  itemHpScale: (ilvl: number) => Math.pow(1.25, ilvl - 1),
  /**
   * Teren (systems/terrain.ts): kawałek świata `chunk` px, skład kawałka wg biomu [osłony, beczki, kolce, bagna, lody]
   * (łąka, bagno, pustkowie, otchłań); wolne miejsce przy starcie poziomu i przy graczu. Osłona: promień, HP (trafienia),
   * obrażenia od wybuchu. Beczka: promień, zasięg wybuchu, obrażenia kart. Kolce: promień, cykl i czas wysunięcia (s),
   * obrażenia kart, utrata HP gracza (ułamek maks. HP na tick). Bagno: spowolnienie; lód: przyczepność (wyżej = mniej poślizgu).
   * Arena bossa: promień startowy, końcowy i czas zwężania (s).
   */
  terrain: {
    chunk: 320,
    biomes: [[3, 1, 1, 0, 0], [1, 1, 1, 2, 0], [1, 3, 2, 0, 0], [2, 1, 0, 0, 2], [1, 0, 3, 0, 2]] as const,
    clearStart: 90, clearPlayer: 70,
    coverR: 11, coverHp: 20, blastDmg: 6,
    barrelR: 6, barrelBlast: 42, barrelDmg: 45,
    spikesR: 12, spikeCycle: 2.2, spikeUp: 0.6, spikeDmg: 14, spikeHurt: 0.04,
    poolR: [32, 48] as const, swampSlow: 0.4, iceGrip: 2.5,
    arenaR: 260, arenaMin: 150, arenaTime: 45,
  },
  /**
   * Sekrety map (systems/mapsecrets.ts): odstęp losowania sekretu (s) i wagi rodzajów, czas życia obiektów; fontanna (postój s,
   * koszt × głębokość, użycia), runy (odstęp kamieni, moc, zasadzka), grzyby (liczba, odurzenie s), mimik (szansa zwykłej skrzyni),
   * klucz kurhanu (szansa z elity), Król (mnożnik HP), skarbiec (fale, szansa na unikat), pęknięta ściana (szansa na kawałek terenu).
   */
  secretsMap: {
    every: 70, life: 90,
    weights: [['fountain', 3], ['runes', 2.5], ['mushrooms', 2.5], ['stag', 2]] as const,
    fountainStand: 1.2, fountainCost: 20, fountainUses: 3,
    runeR: 45, runeMight: 0.2, runeSpeed: 0.15, ambush: 10,
    mushrooms: 4, confused: 5,
    mimicChance: 0.25, keyChance: 0.1, kingHp: 1.3, vaultWaves: 2, vaultUnique: 0.5, wallChance: 0.12,
    /** Minibossowie lochów (Strażnik skarbca, Strażnik lochu): odstęp ataków (losowy min-max s), spirala co `spin` s; w szale (< połowy HP) odstępy × `rageMul`, szansa na drugi atak naraz; dalej niż `catchUp` od gracza goni go × `catchUpMul`. */
    /** Obrażenia strażnika areny (Skarbiec, Loch) w Ekspedycji wg aktu (0.74.1: na 3. mapie zabijał 29% prób modelu Niedzielnego, zwykła mapa 6%). */
    guardDmg: [0.65, 1] as number[],
    /**
     * Strażnik areny w Ekspedycji jest tym wytrzymalszy, im szybciej padły fale przed nim: HP × (`guardPar` / czas fal w s)^`guardExp`,
     * co najmniej × 1 i najwyżej × `guardMax` (0.75.1, autor: Loch w akcie 1 w 4 i 5 s bez trafienia). Podłoga z dpsEma karała słabszych:
     * Niedzielny ginął w 18 z 48 prób.
     */
    guardPar: 10, guardExp: 2.5, guardMax: 15,
    warden: { actMin: 1.1, actMax: 1.8, spin: 0.6, rageSpin: 0.42, rageMul: 0.7, rageDouble: 0.35, catchUp: 100, catchUpMul: 2 },
  },
  /**
   * Wydarzenia poziomu (systems/levelevents.ts): co `every` s szansa `chance` na wydarzenie trwające `duration` s.
   * Złota godzina: mnożnik szansy monet. Burza: piorun co stormEvery s, zapowiedź stormWarn s, promień, obrażenia kart,
   * utrata HP gracza (ułamek maks. HP).
   */
  levelEvents: { every: 150, chance: 0.7, duration: 30, goldRain: 9, stormEvery: 0.7, stormWarn: 0.8, stormR: 26, stormDmg: 30, stormHurt: 0.08 },
  /** Kombo: zabójstwa bez oberwania; co `announce` napis, złoto × (1 + kombo × per), najwyżej +maxBonus. */
  combo: { announce: 50, per: 0.002, maxBonus: 1 },
  /**
   * Nowi wrogowie (systems/enemies.ts): obrót tarczy (rad/s) i jej kąt ochrony; kamikaze (dystans zapalenia, lont s, promień,
   * mnożnik obrażeń wybuchu); skoczek (odstęp teleportu, odległość od gracza); przywoływacz (odstęp, liczba nietoperzy);
   * pajęczarz (odstęp sieci, promień, czas, spowolnienie gracza).
   */
  newEnemies: {
    shieldTurn: 1.4, shieldArc: 1.1, kamikazeFuseAt: 22, kamikazeFuse: 0.6, kamikazeR: 32, kamikazeDmg: 2.5,
    blinkEvery: 3.5, blinkMin: 45, blinkMax: 75, summonEvery: 6, summonCount: 3, summonCap: 12, webEvery: 5, webR: 26, webLife: 5, webSlow: 0.5,
  },
  /**
   * Wrogowie biomów (data/enemies.ts, systems/enemies.ts): Dzik (odstęp szarży, zapowiedź s, prędkość, czas pędu), Cierniak
   * (odstęp, liczba kręgów, rozrzut, czas do uderzenia, mnożnik obrażeń), Ropucha (odstęp skoku, czas lotu, wysokość,
   * zasięg, pierścień), Topielec (pod ziemią s, na powierzchni s, zapowiedź s, promień ugryzienia), Salamandra (zasięg, zapowiedź,
   * liczba płomieni, stożek rad), Skorpion (odstęp, celowanie s, prędkość kolca), Rozszczepieniec (dzieci), Odbicie (odstęp,
   * zapowiedź, prędkość, czas pędu).
   */
  biomeEnemies: {
    chargeEvery: 3.2, chargeWarn: 0.75, chargeSpeed: 175, chargeTime: 0.55,
    /** Minibossowie biomów: w Endless pierwszy po `first` s, potem co `every` s; w Ekspedycji na mapie elit przy połowie celu. */
    miniFirst: 150, miniEvery: 240, miniAt: 0.5, miniLeapH: 22,
    mortarEvery: 3.4, mortarCount: 3, mortarSpread: 40, mortarDelay: 1.1, mortarDmg: 1.6, mortarR: 11,
    // Kwas Ropuchy leci tylko `leapLife` s (0.69, ok. 33 jednostki): kto zejdzie z miejsca lądowania, jest bezpieczny.
    leapEvery: 2.2, leapTime: 0.6, leapHeight: 12, leapRange: 70, leapRing: 8, leapLife: 0.6,
    // Zapowiedź ugryzienia 0.7 → 0.9 s (0.67): wyjście z kręgu to ok. 0.4 s biegu, więc przy refleksie 0.3 s zostawało 0 zapasu.
    burrowUnder: 2.6, burrowUp: 2.5, burrowWarn: 0.9, burrowR: 20,
    flameRange: 55, flameWarn: 0.6, flameCount: 7, flameCone: 0.55, flameEvery: 3,
    snipeEvery: 3.6, snipeAim: 0.85, snipeSpeed: 230,
    splitKids: 2,
    orbitEvery: 3.4, orbitWarn: 0.65, orbitSpeed: 240, orbitTime: 0.55,
  },
  /** Pakty ryzyka (data/pacts.ts): esencja × (1 + essencePer × poziom Paktu). */
  pacts: { essencePer: 0.08 },
  /**
   * Kuźnia runiczna (data/forge.ts, systems/forge.ts): litość za porażkę (+szansa), zwój smoka, bonus trybu ryzyka,
   * pęknięcie (mnożnik wartości), naprawa (złoto x koszt ulepszenia, Ruda gwiezdna), progi +6 i +15.
   * Dropy materiałów: szansa zwykłego wroga na kamień, rozkładanie (kamienie za rzadkość), elita (ruda), boss (serca,
   * łzy od depthTear, iskry od depthVoid — rzadko, główna droga to warsztat), zwoje z elit i bossów, materiały za zadanie i loch.
   * Warsztat (CRAFTS): +szansa za poziom kowadła, ułamek składników traconych przy porażce.
   */
  forge: {
    pity: 0.05, dragon: 0.15, risk: 0.1, crackMul: 0.7, repairMul: 2, glowMul: 1.2, divineMul: 1.25,
    stoneChance: 0.004, salvageStones: [0, 1, 1, 2, 3], eliteOre: [1, 2], bossHeart: [1, 2],
    tearChance: 0.15, depthTear: 3, voidChance: 0.08, depthVoid: 5, pactVoid: 10,
    craftPerAnvil: 0.05, craftLoss: 0.5,
    scrollElite: 0.06, scrollBoss: 0.6, dungeonOre: 2, slimeHeart: 1, anvilStones: 2, anvilOre: 1,
  },
  /** Moce bossów (systems/powers.ts): maks. poziom i przyrost obrażeń za poziom. */
  bossPowers: { maxLevel: 3, perLevel: 0.5 },
  /** Szansa, że łup bossa / elity (także skrzynia elity) to unikat (× (1 + Fortuna)). */
  uniques: { boss: 0.08, elite: 0.02 },
  /** Szansa, że zwykły wróg upuści skrzynię z przedmiotem. */
  itemDropChance: 0.0008,
  /** Szczęście zwiększa szansę na skrzynię ze zwykłego wroga: × (1 + szczęście × luckDrop). */
  luckDrop: 1,
  /** Szczęście a karty: +szczęście × gold do szansy na złote, szansa na pryzmatyczne × (1 + szczęście × prism). */
  luckCards: { gold: 0.3, prism: 1 },
  bagSize: 24,

  // --- sklep (węzły sklepu Ekspedycji) ---
  /** Mnożnik cen sklepu z głębokością (jak wartość rozkładania przedmiotów — liniowo). */
  shopScale: (depth: number) => 1 + 0.5 * (depth - 1),
  shopItems: 4,
  /** Cena przedmiotu = wartość rozłożenia × narzut (rozkładanie zakupów nigdy się nie opłaca). */
  shopItemMarkup: 2.5,
  /** Szansa na lepszą jakość przedmiotów w sklepie (jak u elity, ale słabsza). */
  shopItemBoost: 1.15,
  /**
   * Jakość łupu (data/items.ts rollRarity): waga rzadkości i rośnie jak boost^i, boost = (1 + `depth` × (głębokość - 1))
   * × (1 + `luck` × szczęście) × źródło (`boss`, `elite`). Boss nie daje Zwykłych.
   * Szczęśliwy traf: każdy łup (także zwykła skrzynia) z szansą `jackpot` × (1 + Fortuna) to Legendarny przedmiot,
   * a z tego ułamek `jackpotUnique` to unikat — runy, w których los sprzyja, mają być wyraźnie mocniejsze. Od głębokości
   * `jackpotDepth` (0.62, weteran: Legendarny przedmiot już na 1. mapie).
   */
  loot: { depth: 0.1, luck: 0.5, boss: 1.8, elite: 1.3, jackpot: 0.03, jackpotUnique: 0.35, jackpotDepth: 2 },
  /** Odświeżenie przedmiotów: cena bazowa, podwaja się przy każdym użyciu w tym samym sklepie. */
  shopRefresh: 10,
  /** Ceny bazowe usług (× shopScale). */
  shopPrice: { potion: 15, card: 70, reroll: 12, banish: 12, cardReroll: 25, elixir: 40, stone: 10, ore: 30, bless: 60, dragon: 50 },
  /** Zapas usług w jednym sklepie. */
  shopStock: { potion: 1, card: 1, reroll: 2, banish: 1, cardReroll: 1, elixir: 1, stone: 3, ore: 2, bless: 1, dragon: 1 },
  /** Eliksirów w ofercie jednego sklepu. */
  shopElixirs: 2,
  /** Rozbudowa sklepu w runie (poziom 1-max): koszt w złocie, +szczęście przedmiotów i rabat na poziom; +1 przedmiot na poziomach 3 i 5. */
  shopUpgrade: { max: 5, gold: 60, growth: 1.8, luck: 0.25, discount: 0.06 },
  /** Ulepszanie kowadła w runie: koszt, rabat na operacje, lepsze losowania bonusów (najlepszy z kilku), szansa na super-bonus. */
  anvilUpgrade: { max: 5, gold: 50, growth: 1.8, shards: 4, discount: 0.08, superBonus: 0.05 },
  /** Każdy kupiony w runie eliksir podnosi cenę kolejnych. */
  elixirPriceGrowth: 1.35,

  // --- kowadło (między poziomami) ---
  /** Złoto × BAL.shopScale(poziom przedmiotu); odłamki stałe. Jakość: koszty × (obecna jakość + 1). */
  anvil: {
    shardsByRarity: [1, 2, 4, 7, 12],
    upgrade: { gold: 20, shards: 2 },
    /** Ulepszenie: limit, przyrost każdej wartości (ułamek wartości z łupu, losowy z zakresu), wzrost ceny na ulepszenie. */
    maxUpgrades: 15,
    upgradeMin: 0.06,
    upgradeMax: 0.14,
    upgradeCostGrowth: 0.35,
    /** Rozłożenie zwraca taki ułamek złota i odłamków wydanych na przedmiot w kowadle. */
    salvageRefund: 0.25,
    reroll: { gold: 15, shards: 1 },
    /** Przekucie wszystkich bonusów naraz: suma kosztów pojedynczych × tyle. */
    rerollAllMul: 0.7,
    rarity: { gold: 50, shards: 4 },
    transfer: { gold: 30, shards: 6 },
  },

  // --- meta-progresja (data/meta.ts) ---
  meta: {
    /** Koszt kolejnego poziomu węzła = koszt bazowy × tyle^poziom. */
    costGrowth: 1.8,
    /** Następny węzeł gałęzi odblokowuje się, gdy poprzedni ma co najmniej taką część swoich poziomów (w górę). */
    unlockFrac: 0.5,
    /** Esencja za run: za poziom kampanii, za sekundę (dzielnik), za zabójstwa (dzielnik), za poziom postaci. */
    essencePerDepth: 12,
    essenceSecDiv: 20,
    essenceKillDiv: 60,
    essencePerLevel: 1.5,
    /** Esencja za każdą ukończoną mapę Ekspedycji. */
    essencePerMap: 8,
    /** Endless: esencja z tego samego wzoru (głębia, czas, zabójstwa, poziom postaci) × tyle — mniej niż Ekspedycja. */
    endlessEssenceMul: 0.6,
    /** Paragon: poziom = sqrt(cała esencja / dzielnik); każdy poziom daje tyle obrażeń i maks. HP. */
    paragonDiv: 40,
    paragonPct: 0.025,
    /** Prestiż: wymagana wydana esencja; bonus za każdy prestiż (statystyki, esencja). */
    prestigeCost: 1500,
    prestigePct: 0.05,
    prestigeEssence: 0.15,
  },
  /** Zdarzenia mapy (systems/events.ts) i Złoty szlam. */
  events: {
    shrineEvery: 55, shrineMax: 2, shrineLife: 90, shrineCharge: 2, buffTime: 20,
    swordAt: 40, swordChance: 0.4,
    portalEvery: 120, portalChance: 0.6, portalLife: 35,
    dungeonWaves: 3, dungeonWaveSize: 10, arenaR: 150,
    /** Portal powrotny z oczyszczonego lochu: tyle jednostek w bok od środka areny (obok skrzyń, z dala od gracza). */
    exitDx: 44,
    /** Złoty szlam: szansa przy spawnie, minimalny odstęp (s), najwyżej jeden naraz. */
    goldSlimeChance: 0.0005, goldSlimeGap: 90, goldSlimeLife: 25, goldSlimeCoins: 30,
  },
  /** Endless: boss co tyle sekund; każdy pokonany boss podnosi głębokość (trudność). */
  endlessBossEvery: 300,
  /** Waga strzelców w zwykłych falach Endless. Po trzech minutach pełny skład. */
  endlessShooterWeight: (t: number) => 0.4 + 0.6 * Math.min(1, t / 180),
  /** Premie statystyk przy awansie, gdy wszystko jest rozwinięte (stały przyrost, do wyboru jak zwykłe opcje). */
  statBoosts: [
    { stat: 'might', value: 0.04, name: 'Siła', desc: '+4% obrażeń.', icon: 'pi_might' },
    { stat: 'maxHp', value: 15, name: 'Witalność', desc: '+15 maks. HP.', icon: 'pi_heart' },
    { stat: 'atkSpeed', value: 0.03, name: 'Zręczność', desc: '+3% szybkości ataku.', icon: 'pi_fury' },
    { stat: 'armor', value: 1, name: 'Hart', desc: '+1 pancerza.', icon: 'pi_armor' },
    { stat: 'regen', value: 0.15, name: 'Odnowa', desc: '+0.15 HP na sekundę.', icon: 'pi_herb' },
    { stat: 'crit', value: 0.02, name: 'Precyzja', desc: '+2% szansy na krytyk.', icon: 'pi_crit' },
    { stat: 'area', value: 0.03, name: 'Zasięg', desc: 'Ataki i efekty 3% większe.', icon: 'pi_lens' },
    { stat: 'speedBonus', value: 0.03, name: 'Zwinność', desc: '+3% szybkości ruchu.', icon: 'pi_wings' },
    { stat: 'cdr', value: 0.02, name: 'Skupienie', desc: 'Umiejętności odnawiają się 2% szybciej.', icon: 'pi_clock' },
  ] as { stat: keyof Stats; value: number; name: string; desc: string; icon: string }[],
  /**
   * Reakcje żywiołów (dwa stany naraz na wrogu, game/run.ts react): odnowienie na wrogu (s) i parametry.
   * Obrażenia liczone od trafienia wywołującego reakcję (× mnożnik × (1 + flaga reactPower)).
   */
  /**
   * Wierność broni: od poziomu `first` co `every` poziomów, z wciąż jedną bronią (startowa albo jej ewolucja), stopień
   * rośnie o 1, bez limitu. Za stopień: obrażenia tej broni × (1 + dmg) (mnożnikowo), szybkość ataku + atkSpeed,
   * obszar + area, pocisk co `amountEvery` stopni (pierwszy od razu); od 1. stopnia ewolucja bez pasywki.
   * Działa, dopóki broń jest jedna. Dobrane symulacją (jedna broń vs pełny zestaw w Endless).
   */
  loyal: { first: 10, every: 5, dmg: 0.35, atkSpeed: 0.08, area: 0.1, amountEvery: 2 },
  /**
   * Szarża Borguna: uderzenie na końcu × (1 + perHit za staranowanego wroga, maks. maxBonus), Furia za wroga,
   * każde zabójstwo szarżą skraca odnowienie o `refund` (maks. refundMax).
   */
  charge: { impactMul: 1.2, perHit: 0.12, maxBonus: 1.5, fury: 2, refund: 0.1, refundMax: 0.5 },
  /**
   * Odporność bossa na żywioł swojego biomu (indeks = biom: łąka, bagno, pustkowie, otchłań, pustka):
   * stan tego żywiołu się nie nakłada, a obrażenia od niego × mul.
   */
  bossResist: { mul: 0.5, biome: ['lightning', 'poison', 'fire', 'ice', null] as const },
  reactions: {
    /**
     * Odnowienie reakcji na wrogu (s; Katalizator skraca). 0.62: 0.6 → 1 — szybko bijące strefy i aury nakładały truciznę
     * od nowa co trafienie, więc Wybuch toksyn odpalał na każdym wrogu kilka razy na sekundę (omijał limit 10 warstw).
     */
    cd: 1,
    /** Najkrótsze odnowienie jako ułamek `cd` (suma flag `reactCd` nie zejdzie niżej). */
    cdFloor: 0.5,
    /** Najmniejszy odstęp (s) między napisami (i dźwiękami) tej samej reakcji w całym świecie (0.62 r2); reakcja działa zawsze. */
    labelGap: 1.2,
    /** Ogień + Lód: ogłuszenie i obrażenia; zużywa oba stany. */
    steam: { mul: 1.2, stun: 1 },
    /** Błyskawica + Lód: następne trafienie × mul; zużywa lód. */
    shatter: { mul: 2 },
    /**
     * Ogień + Trucizna: wybuch (promień) za wszystkie warstwy trucizny × mul (za sekundę trucizny); zużywa truciznę.
     * 0.62: mul 3 → 1, promień 30 → 20 (wybuch obszarowy z 4-5× największego trafienia dawał 54-64% obrażeń buildu).
     */
    // 0.63.1: wrogowie wokół celu dostają `splash` obrażeń wybuchu (Morwen na Koszmarnej: wybuch 38% obrażeń).
    toxic: { r: 20, mul: 1, splash: 0.3 },
    /** Błyskawica + Trucizna: trucizna przeskakuje na `n` wrogów w promieniu. */
    conduct: { r: 55, n: 3 },
    /** Ogień + Błyskawica: mały wybuch z odrzutem; zużywa porażenie. */
    overload: { r: 22, mul: 0.8, knock: 6 },
  },
  /**
   * Wybuchy z zabójstw i Supernowa (0.62): ułamek maks. HP wroga, tylko w kadrze z marginesem `view` (`Run.inView`).
   * Procent HP nie słabnie, gdy HP wrogów goni DPS gracza (`powerMul`), więc przy dużym tłumie wybuchy zabijały za broń
   * (weteran: Supernowa 34%, Wybuchowe zgony 20%, broń 2-4%).
   * `explode` Wybuchowe zgony (promień `explodeR` × obszar), `synFire` drugi próg synergii Ognia (szansa `synFireChance`),
   * `pyre` super-bonus Ognista dusza (każdy trafiony traci ułamek mniejszego z maks. HP zabitego i własnego, najwyżej raz na
   * `gap` s, `Run.queueExplosion`), `nova` Supernowa: co `every` zabójstw bronią i umiejętnościami (bez wybuchów i reakcji)
   * `pct` maks. HP (bossom `boss`) w promieniu `r` × obszar.
   */
  procs: { view: 10, gap: 1, explode: 0.15, explodeR: 18, synFire: 0.15, synFireChance: 0.1, pyre: 0.25, nova: { every: 50, pct: 0.1, boss: 0.03, r: 60 } },
  /** Ekspedycja (data/expedition.ts): 3 akty map z węzłami. */
  /**
   * Znaki drogi (0.76, data/road.ts): od `strong` znaków jednej drogi w akcie bonus dostaje dwa poziomy zamiast jednego, najwyżej `max`.
   * Tablice wg poziomu bonusu. `essence`: w ostatnim akcie tyle więcej esencji za znak najmocniejszej drogi (przy wygranej).
   * Walka jest na mapie najrzadsza (17% węzłów, Szlak 32%), więc daje najwięcej.
   */
  road: {
    strong: 3, max: 3, essence: 0.05,
    battle: { time: [6, 8, 10], might: [0.5, 0.75, 1], atkSpeed: [0.25, 0.35, 0.5], elites: [0.25, 0.5, 0.75] },
    riches: { cut: [0.2, 0.35, 0.5], slimes: [2, 3, 4] },
    /** `near`: odległość pierwszej kapliczki od gracza, `first`: po tylu sekundach. */
    peace: { rate: [0.5, 1, 2], time: [30, 40, 50], near: [45, 80] as const, first: 1 },
    trail: { rerolls: [1, 2, 3] },
  },
  expedition: {
    acts: 3,
    /** Rzędy mapy aktu (ostatni = boss) i kolumny. */
    rows: 7,
    lanes: 4,
    /** Szansa, że boczna kolumna rzędu jest pusta. */
    emptyChance: 0.3,
    /** Wagi typów węzłów w środkowych rzędach. */
    weights: [['fight', 34], ['elite', 12], ['dungeon', 6], ['treasure', 7], ['shop', 10], ['anvil', 8], ['rest', 9], ['shrine', 8], ['ambush', 5], ['hunt', 5], ['vault', 3]] as const,
    /** Węzły-wydarzenia (0.37): Zasadzka — krótsza mapa (× czasu walki), pierścień co `ambushEvery` s (wrogów: ambushRing + ambushGrow[akt] × numer),
     *  ambushElites[akt] elit od pierścienia ambushEliteFrom; Polowanie — limit czasu (s), HP minibossa ×, mniej zwykłych wrogów, eskorta elit;
     *  areny (loch, skarbiec) — × nagrody modyfikatorów; Mapa elit — skrzynia co N-ta elita. */
    ambushScale: 0.5,
    ambushEvery: 15,
    ambushRing: 18,
    ambushGrow: [3, 6] as number[],
    ambushElites: [1, 2] as number[],
    /** Zmiana zwykłego tłumu Zasadzki wg aktu (0.74.1: w akcie 1 obok pierścieni szedł pełny tłum, BALANCE.md). */
    ambushCrowd: [-0.35, 0] as number[],
    ambushEliteFrom: 4,
    huntLimit: 120,
    /** HP minibossa Polowania wg poziomu map (MAP_RARITY), +`huntHpPerTorment` na poziom Udręki (0.62, weteran: na Koszmarnej ginął w 3-7 s). */
    huntHp: [1.5, 1.5, 2.25, 3] as number[],
    huntHpPerTorment: 0.15,
    /**
     * Podłoga HP minibossa Polowania (0.62, weteran: ginął w 9-12 s w akcie 1 i poniżej 1,5 s w akcie 3, bo HP rośnie z pierwiastkiem
     * mnożnika siły, a DPS liniowo): `huntTtk` s DPS buildu (większe z Run.dpsEma i ostatnich próbek dpsLog) × huntHp / huntHp[0],
     * × (1 + `huntTtkAct` × (akt - 1)). Bot (god): akt 1 przed 9-51 s, po 7-40 s, akt 2 przed 6-34 s, po 5-81 s (2 ucieczki
     * przy ×1.6). Akt 3 dalej 3-11 s: decydują obrażenia procentowe (Supernowa 50% maks. HP elity, wybuchy eskorty).
     */
    huntTtk: 8,
    huntTtkAct: 0.3,
    huntCrowd: -0.3,
    huntEscort: 2,
    arenaReward: 0.5,
    /** Dodatkowi wrogowie w każdej fali areny (Loch, Skarbiec; 0.75.1). */
    arenaCrowd: 5,
    /** Powinowactwa map (0.38): szansa na odporność / podatność węzła, mnożnik podatności, nagroda za odporność (punkty). */
    resistChance: 0.25,
    weakChance: 0.25,
    weakMul: 1.5,
    resistReward: 15,
    eliteChestEvery: 2,
    /** Mapa elit i Zasadzka: karta co N-ta elita (0.62, weteran: ok. 8 ofert kart na jednej mapie elit; plus karta za mapę). */
    eliteCardEvery: 2,
    /** Nagroda modyfikatorów: punkt ilości łupu (%) daje tyle szczęścia przedmiotów (× ułamek) i esencji (× ułamek). */
    rewardLuck: 1,
    rewardEssence: 0.15,
    /** Błogosławieństwo kapliczki działa na tyle kolejnych map z walką. */
    blessingMaps: 3,
    /** Cel pełnego poziomu aktu (boss): czas przetrwania (s) albo liczba zabójstw. */
    objTime: (act: number) => 180 + 40 * act,
    objKills: (act: number) => 500 + 400 * act,
    /** Długość celu zwykłej walki i elity względem pełnego poziomu. */
    fightScale: 0.75,
    /** Długość celu mapy bossa wg aktu (0.63, weteran: w akcie 3 ok. 190 s mielenia przed bossem). */
    bossScale: [1, 0.85, 0.6] as number[],
    /** Cel czasowy zwykłej walki krótszy niż zabójczy (0.37: mapy „przetrwaj” trwały ~4× dłużej niż „pokonaj”, telemetria). */
    surviveScale: 0.5,
    /** Mapa „przetrwaj” kończy się też po tylu zabójstwach (× liczby z mapy „pokonaj”). */
    surviveKills: 1,
    /** HP bossa aktu ponad zwykły wzór (0.37: walki trwały medianę 6-9 s; przy ×4 bot god P50 19 s, P90 119 s — ×3 z zapasem dla słabszych buildów); w dalszych aktach więcej (0.67). */
    bossHp: [3, 3.5, 5] as number[],
    /** Podłoga HP bossa aktu w sekundach DPS (zamiast BAL.bossTtk.boss; 0.67: boss aktu 3 padał Ekspertowi w 44 s, aktu 1 w 113 s).
     *  × BAL.bossTtk.perAct; razem poniżej bossSoften.after, bo dłuższa podłoga karała wściekłością każdego, nie tylko przeczekujących. */
    bossTtk: [30, 40, 55] as number[],
    /**
     * Sufit HP bossa aktu w sekundach DPS w duże cele (Run.bigDps, 0 = bez sufitu; 0.67). HP bossa aktu 3 było u wszystkich
     * podobne, a DPS w jeden cel różnił się 200 razy: do 3 min walki Ekspert wygrywał 10 z 12, powyżej 2 z 22, więc o finale decydowała
     * wylosowana broń, a nie gra. bigDps zaniża prawdziwy DPS w bossa ok. 4 razy, stąd duża liczba. Najmniej `bossCeilMin` × zwykłe HP.
     */
    bossCeil: [0, 0, 700, 300] as number[],
    bossCeilMin: 0.05,
    /**
     * Dodatkowe HP i obrażenia wrogów wg aktu (ułamek; 0.67). Mnożnik siły (BAL.power) ma sufit, a zestaw rośnie dalej,
     * więc akt 3 był łatwiejszy niż akt 2 i 37% Ekspertów kończyło go w pierwszej wyprawie. Akt 1 bez zmian. Akt 4 ma już z samej
     * głębokości 3,6 raza więcej HP niż akt 3: przy tych samych liczbach Skarbiec i boss trwały tam po 12-14 min. Samymi obrażeniami
     * nie da się sterować wygranymi w akcie 3 (0.69: od 0.6 do 2.0 bez wyraźnej różnicy, BALANCE.md).
     */
    actHp: [0, 0.15, 1.6, 0.4] as number[],
    actDmg: [0, 0, 0.6] as number[],
    /** To samo tylko na zwykłych walkach i mapach elit (0.75, autor: cztery mapy aktu 2 ze 100% HP); boss, areny i wydarzenia bez zmian. */
    fightHp: [0, 0.25, 0] as number[],
    fightDmg: [0, 0.25, 0] as number[],
    /** Dodatkowy tłum wrogów na mapach Ekspedycji (flaga enemyCount) w akcie. */
    crowd: (act: number) => 0.6 + 0.3 * act,
    /** Pierwszy węzeł wyprawy (playtest 0.43.2: gracze i boty ginęli tu w 50-100 s): cel zabójstw, mniej wrogów (enemyCount), cisza bez sytuacji, zadań i wydarzeń (s), pierwsza elita (s). */
    gentle: { kills: 300, crowd: -0.5, dmg: -0.35, quiet: 90, stagger: 20, elite: 60, second: 0.5 },
    /**
     * Rampa aktu 1 (0.62, playtest: nowicjusz ginie na 1. mapie, mapy 2-3 to ściana). W akcie 1 głębokość rośnie od 1 do 4,
     * a mnożnik obrażeń wrogów (enemyDmgMul × depthDmgMul × power.dmg) z ok. 0.7 na 1. mapie do ok. 5 na 3. mapie i 28
     * u bossa — od głębokości 3 prawie każde trafienie zatrzymuje się na limicie BAL.hitCap (40% maks. HP). Na niskich
     * poziomach map (wiersz = indeks MAP_RARITY, bez Udręki) ten mnożnik ma sufit `cap[poziom][rząd]` (LevelDef.dmgCap;
     * ostatni = boss aktu, bazowe obrażenia bossa są 5× większe niż Oka) i mniejszy tłum `crowd[poziom][rząd]` (enemyCount,
     * nigdy słabszy niż łagodny start). Na Zwykłej trafienie Oka to najwyżej ok. 3% HP na 1. mapie, 4% na 2., 8-11% na 3.-4.,
     * 13-15% na 5.-6., pocisk bossa ok. 18%. Mniej strzelców `shooters[poziom][rząd]` (flaga shooters: waga strzelców w falach
     * i liczebność linii strzelców scenariusza; boty: 75-100% obrażeń na początku to pociski) i leczenie `heal[poziom]` maks. HP
     * po każdej ukończonej mapie aktu (bot: wchodził na 2. mapę z 7-50% HP, bez leczenia między mapami). Rzadka i wyżej: bez zmian.
     */
    ramp: {
      // 0.63.2 (gracz: pierwsza wyprawa przeszła do aktu 3, „potwory za mało biją, jest ich za mało”): Zwykła ostrzej od 2. mapy.
      cap: [[0.6, 0.9, 1.6, 2.2, 3, 3.8, 0.8], [1, 1.6, 3, 4, 5.5, 7, 1.4]] as number[][],
      crowd: [[-0.5, -0.3, -0.2, -0.1, 0, 0, 0], [-0.5, -0.25, -0.15, -0.1, 0, 0, 0]] as number[][],
      shooters: [[-0.6, -0.6, -0.5, -0.35, -0.2, -0.1, 0], [-0.4, -0.25, -0.15, -0.1, 0, 0, 0]] as number[][],
      heal: [0.2, 0.15] as number[],
      /** To samo w akcie 2 (0.67): słabsi gracze odpadali tu niemal zawsze, dobrzy prawie nie tracą życia, więc im to niewiele daje. */
      heal2: [0.1] as number[],
      /**
       * Akt 2 (0.62, weteran: akt 1 Zwykła bez zagrożenia, 1. mapa aktu 2 na Magicznej zabiła po 35 s, Kultysta 31% HP):
       * bez sufitu mnożnik skakał z 2.6 na 4-14 w pierwszej mapie (głębokość ta sama, 3), tłum rósł o 0.35 (akt), a strzelców
       * przybywało. Sufit `cap2` jak `cap`, rosnący do mniej więcej wartości bez sufitu w połowie mapy na końcu aktu, i mniejszy
       * tłum `crowd2` oraz mniej strzelców `shooters2` w pierwszych rzędach. Rzadka i wyżej: bez zmian.
       */
      // 0.63 (testerzy 0.62: akt 2 Magicznej po Rozwoju bez zagrożenia): Magiczna w akcie 2 z wyższym sufitem, pełnym tłumem
      // i strzelcami od 2. mapy (Zwykła bez zmian).
      cap2: [[3.2, 4, 5.2, 6.8, 8.5, 10.5, 3], [3.6, 5, 7, 9.5, 12.5, 16, 4.5]] as number[][],
      crowd2: [[-0.2, -0.1, 0, 0, 0, 0, 0], [-0.2, 0, 0, 0, 0, 0, 0]] as number[][],
      shooters2: [[-0.15, 0, 0, 0, 0, 0, 0], [-0.15, 0, 0, 0, 0, 0, 0]] as number[][],
      /**
       * Akt 3 (0.75.1, autor zginął dwa razy na mapie 3.1 w 36. s): tylko pierwsza mapa. Bez sufitu obrażenia wrogów skakały o 55-100%
       * względem mapy 2.6, a tłum z 1.2 na 1.5 naraz z ponad dwukrotnym HP (actHp). Dalsze mapy bez zmian.
       */
      cap3: [[9], [13]] as number[][],
      crowd3: [[-0.3], [-0.15]] as number[][],
      shooters3: [[-0.15], [0]] as number[][],
    },
    /** Przesunięcie czasu fal (s) na głębokość — bogatszy skład wrogów w dalszych węzłach. */
    waveOffsetPerDepth: 50,
    /** Elity w węźle elity pojawiają się co eliteEvery × ten mnożnik. */
    eliteEveryMul: 0.35,
    /** O ile rośnie głębokość z każdym aktem. */
    depthPerAct: 2,
    /** Złoto za walkę (× głębokość × chciwość). */
    fightGold: 20,
    /** Obóz: leczenie (ułamek maks. HP) i stały bonus maks. HP. */
    restHeal: 0.5,
    restMaxHp: 10,
    /** Kowadło: darmowe odłamki (× akt). */
    anvilShards: 3,
    /** Fortuna skarbu (lepsza jakość przedmiotu). */
    treasureLuck: 2,
    /** Mnożnik esencji za ukończoną ekspedycję (sekretny akt 4: × voidEssenceMul) i szansa na ukryty węzeł w akcie 2-3. */
    winEssenceMul: 1.5,
    voidEssenceMul: 1.5,
    secretChance: 0.5,
  },

  // --- karty (augmenty) ---
  /** Ile kart można zbanować w kolekcji (zbanowane nie pojawiają się w ofertach). */
  cardBanSlots: 5,
  /** Wybór karty co tyle poziomów postaci. */
  cardEveryLevels: 5,
  cardRerollsStart: 1,
  /** Szansa na złotą/pryzmatyczną ofertę; rośnie z głębokością i poziomem postaci. */
  goldChance: (depth: number, lvl: number) => Math.min(0.5, 0.2 + 0.05 * (depth - 1) + 0.004 * lvl),
  /** Pryzmatyczne (0.62, weteran: 2 pryzmatyczne na 2. mapie): na 1. głębokości rzadziej, dalej jak dawniej. */
  prismChance: (depth: number, lvl: number) => Math.min(0.3, 0.01 + 0.035 * (depth - 1) + 0.002 * lvl),
  /** Maks. liczba eksplozji z efektów kart w jednym kroku (chroni przed reakcją łańcuchową). */
  explosionBudget: 12,
  /**
   * „Soczystość”: zatrzymanie klatki (s) po zabiciu elity / bossa i po mocnym trafieniu gracza (ułamek maks. HP),
   * minimalny odstęp między zatrzymaniami; powyżej tylu wrogów liczby obrażeń tylko dla krytyków (czytelność późnej gry).
   */
  /** Serie zabójstw (0.33): zabójstwa w odstępach najwyżej `gap` s; progi napisów i ich nazwy. Ewolucja: zatrzymanie `evolveFreeze` s. */
  streak: { gap: 0.8, tiers: [25, 60, 120, 250], names: ['Rampage', 'Massacre', 'Carnage', 'Annihilation'], evolveFreeze: 0.35, critFxEvery: 4 },
  juice: { hitstopElite: 0.07, hitstopBoss: 0.3, hitstopHurt: 0.05, hurtBig: 0.15, hitstopGap: 0.4, numbersCritOnly: 350, numbersCrowd: 24, numbersBoss: 10 },
  /** Limity efektów (wydajność przy masowych wybuchach): cząsteczki na krok, efekty wybuchów na krok i odległość scalania, obłoczki śmierci. */
  fx: { particlesPerStep: 160, sparksPerStep: 12, boomsPerStep: 6, boomMerge: 24, poofCap: 140 },
  bossBaseHp: 3200,
  /** Wykładnik mnożnika siły (BAL.power) dla HP bossa: 1 = jak zwykli wrogowie, mniej = krótsze walki. */
  bossPowerExp: 0.5,
  /**
   * Podłoga HP bossa (poza lochem) i minibossa mapy elit / Endless (0.63, weteran: boss aktu 1 padał w ~15 s, minibossy w ~5 s,
   * bez czasu na ich ataki): co najmniej `boss` / `mini` s DPS w duże cele (Run.bigDps: obrażenia elit, minibossów i bossów
   * przez czas walki z nimi — trafienie w ostatnich `engage` s; oba wygaszane z czasem `decay` s, liczone od `minTime` s walki),
   * ×(1 + `perAct` × (akt - 1)), w Endless × głębokość. Run.dpsEma się nie nadaje: liczy tłum i wybuchy (bot: 99 mln przy
   * 0,7 mln w samego bossa). Najwyżej `maxMul` × zwykłe HP (elity zabite jednym trafieniem zawyżają pomiar). Słaby build tej
   * podłogi nie czuje; ratunkiem jest BAL.bossSoften. 0.64: miniboss liczy z większego z bigDps i Run.dpsEma × `emaFrac`
   * (bigDps = 0 przed walką z elitą i zaniża DPS skupiony na jednym celu: elity giną szybko, bez nadwyżki;
   * bot: miniboss aktu 2 przy bigDps 6 tys. padał w 2,7 s).
   */
  bossTtk: { boss: 30, mini: 12, perAct: 0.15, engage: 0.5, decay: 90, minTime: 5, maxMul: 2, emaFrac: 0.25 },

  // --- gracz: diminishing returns tam, gdzie wartości ≥100% psułyby grę ---
  /** Pancerz → mnożnik otrzymywanych obrażeń. 25 pancerza = -50%. Nigdy 0. */
  /** Miękkie limity statystyk procentowych: powyżej progu przyrost maleje (asymptota 2 × próg). */
  softCaps: { crit: 0.6, lifesteal: 0.1, speedBonus: 0.8 } as Partial<Record<keyof Stats, number>>,
  softCap: (v: number, knee: number) => (v <= knee ? v : knee + (v - knee) / (1 + (v - knee) / knee)),
  armorMul: (armor: number) => 25 / (25 + Math.max(0, armor)),
  /** Szybkość ataku → mnożnik odstępu między atakami broni. +100% = ataki 2x częściej. */
  attackSpeedMul: (as: number) => 1 / (1 + Math.max(0, as)),
  /** Redukcja odnowienia umiejętności (cdr) → mnożnik czasu odnowienia. cdr 1.0 = -50%, nigdy 0. */
  cooldownMul: (cdr: number) => 1 / (1 + Math.max(0, cdr)),
  /** Bonus szybkości ruchu → mnożnik z asymptotą 2.5×. */
  speedMul: (bonus: number) => 1 + (1.5 * bonus) / (bonus + 1.5),
  /**
   * Gracz nie ma globalnej nietykalności po trafieniu (z nią duże leczenie dawało nieśmiertelność).
   * Zamiast tego każdy wróg może uderzyć wręcz najwyżej raz na tyle sekund; pociski trafiają zawsze.
   */
  contactCooldown: 0.7,
  /** Czas mignięcia postaci po trafieniu (tylko efekt wizualny). */
  hurtFlash: 0.12,
  /** Tarcza za zabójstwa (pasywka Borguna, karty): ułamek maks. HP za zabójstwo... */
  killShieldPerKill: 0.005,
  /** ...ale nie więcej niż tyle maks. HP na sekundę — szybkie zabijanie nie daje nieskończonej tarczy. */
  killShieldRate: 0.03,
  /**
   * Tarcza za zabójstwa, za napiętnowanych (Aurel), z synergii Tarcz i z nadmiaru leczenia nie rośnie przez tyle sekund po oberwaniu (0.67):
   * u bossa aktu 1 pochłaniała ok. 80% obrażeń Borguna i Aurela stojących w tłumie, więc wygrywali bez uników. Kradzież życia
   * przy pełnym HP działała jak drugi, odnawialny pasek życia. Teraz tarczę trzyma ten, kto unika.
   */
  shieldPause: 2,
  /**
   * Jaka część nadmiaru leczenia zamienia się w tarczę (0.67). Przy całości Aurel z synergią Życie dostawał u bossa aktu 1 ok. 55% HP
   * tarczy na minutę bez żadnego uniku.
   */
  overhealRate: 0.5,

  // --- ładowanie ultimate zabójstwami ---
  ultKillsDefault: 120,
  /** Każde użycie ultimate mnoży próg ładowania (rośnie razem z tempem zabijania). */
  ultGrowth: 1.1,

  // --- bullet hell ---
  /** Promień "rdzenia" gracza dla pocisków wrogów (mniejszy niż postać — uczciwe przeciskanie się przez luki). */
  playerBulletR: 2,
  /** Obrażenia pocisków jako ułamek obrażeń wroga: pocisków jest mało, ale każdy boli (zwykli wrogowie / boss). */
  bulletDmg: 1.35,
  bossBulletDmg: 1.1,

  // --- limity wydajnościowe ---
  gemCap: 450,
  dmgNumberCap: 70,
  particleCap: 1600,
  enemyBulletCap: 2600,
  /** Powyżej tej liczby pocisków zwykli wrogowie wstrzymują ogień (boss strzela zawsze) — czytelność. */
  /** 0.44: 500 → 320 (playtest 2: 400-580 pocisków w 3-6 min); strzelają tylko widoczni (margines shootMargin), a pocisk mocniejszy (bulletDmg). */
  enemyBulletSoftCap: 320,
  /** Twardy limit (salwy w toku obcinane; walka z bossem bez limitu). */
  enemyBulletHardCap: 400,
  /**
   * Limit pocisków na niskich poziomach map Ekspedycji (0.62, playtest: 60-140 pocisków na 2.-3. mapie aktu 1 przy Zwykłej):
   * `base` + `perDepth` × (głębokość - 1), × `tiers[poziom MAP_RARITY]`, najwyżej enemyBulletSoftCap (twardy limit w tej
   * samej proporcji). Rzadka i wyżej, Udręka, Endless i bossowie aktów: bez zmian.
   */
  bulletRamp: { base: 40, perDepth: 35, tiers: [1, 1.5] as number[] },
  /** R4 (0.45): drugie ultimate — liczby (parametry z poziomu ulta: damage, radius, duration, count, blast, dist). */
  altUlt: {
    falconLen: 300, falconW: 10, falconFocus: 0.02,
    quakeWaves: 3, quakeWavesEvo: 5, quakeGap: 0.45, quakeStun: 0.5, quakeFuryStun: 0.6, quakeDmg: 1.6,
    flareDelay: 0.8, flareDmg: 4, flareHeat: 1.5, flareHeatR: 0.5,
    /** Premia do czasu Inferno (karty, węzeł Rozwoju i_inferno) wzmacnia Rozbłysk: +obrażeń na sekundę premii. */
    flareDur: 0.12,
    plagueDmg: 1.2, plagueBudget: 60, plagueR: 60, plagueStacks: 4, plagueSlowT: 5,
    markDelay: 1.5, markDmg: 2.5, markExec: 0.15, markStreak: 0.1,
    bastionTime: 3, bastionPerCount: 0.125, bastionHeal: 0.002,
    mushinDmg: 0.4, mushinCounters: 6, mushinMax: 5,
  },
  /** Udręka (0.46): esencja ×(1 + essence × poziom), maks. poziom. */
  torment: { essence: 0.15, max: 10 },
  /** Maks. awansów z zebrania kryształów całej mapy po bossie / końcu poziomu (0.45, analiza Agenta 2). */
  collectLevels: 3,
  /**
   * Odstęp awansów w walce (0.62, playtest 2: 3 okna awansu w 4 s w tłumie 178 wrogów, śmierć w środku serii): po zamknięciu
   * serii okien awansu następny awans czeka `gap` s czasu walki (XP rośnie dalej, zaległe awanse otwierają się potem jeden po
   * drugim), a bohater ma `grace` s nietykalności na powrót do uników. Koniec mapy, wejście do lochu i samouczek bez odstępu.
   */
  levelGap: { gap: 3, grace: 0.5 },
  shootMargin: 10,
  projectileCap: 2600,

  // --- dropy ---
  meatChance: 0.004,
  magnetChance: 0.0012,
  coinChance: 0.02,
} as const;
