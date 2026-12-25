/**
 * Test układu: przechodzi ekrany menu i gry (po angielsku i po polsku) i zgłasza napisy, które wychodzą poza ekran,
 * wystają poza swoje okno / kafelek / przycisk albo nachodzą na inny napis. Przechwytuje `fillText` i `roundRect`
 * (z przycinaniem przewijanych list), więc sprawdza to, co faktycznie widać. Na końcu wypisuje napisy bez tłumaczenia
 * (`trMisses` z core/i18n.ts) z odwiedzonych ekranów w obu językach.
 *
 *   npm run dev                      (w drugim terminalu)
 *   node scripts/layout.cjs                  (oba języki)
 *   node scripts/layout.cjs lang=pl only=menu   (only: menu | game)
 *   warianty: hints=1 (podpowiedzi włączone), small=1 (Text size Normal), wide=1 (ekran 20:9), touch=1 (sterowanie dotykiem), pad=1 (przyciski pada w napisach),
 *             hud=1.5 (rozmiar HUD-u; domyślnie 1; progi wystawania i rozmiaru ramek liczone w jednostkach skalowanego bloku)
 *
 * Zrzuty sprawdzanych ekranów: /tmp/layout-shots/<język>/. Podpowiedzi wyłączone (mają własne miejsca, HINT_BOX).
 * Celowe nakładanie nie jest zgłaszane: napis przemalowany na początku innego (np. czerwona nazwa modyfikatora mapy)
 * i plakietka poziomu „LV” na krawędzi portretu w HUD. Kod wyjścia 1, gdy coś wystaje, były błędy strony albo brak tłumaczeń.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')));
const url = args.url ?? 'http://localhost:5173/';
const langs = args.lang ? [args.lang] : ['en', 'pl'];

/** Ekran z kodu: moduł z src/ui, klasa i dodatkowe argumenty konstruktora (`B` = menu główne jako ekran powrotu). */
const go = (mod, cls, extra = '') => ({ js: `(async()=>{const s=window.__screen();const M=await import('/src/ui/menus.ts');const X=await import('/src/ui/${mod}.ts');s.app.go(new X.${cls}(s.app${extra}));})()`, wait: 800 });
const B = ',new M.MainMenu(s.app)';
const R = 'const s=window.__screen(),r=s.run;';
/** Rozwój wszystkich bohaterów: poziomy kolejnych wierszy każdej gałęzi i esencja. */
const META = (levels, essence) => `(async()=>{const T=await import('/src/data/meta.ts'),m=window.__screen().app.save.meta;for(const id in T.HERO_TREES){const h=T.heroMeta(m,id),at={};h.essence=${essence};h.total=54321;h.nodes={};for(const n of T.HERO_TREES[id]){const i=at[n.branch]=(at[n.branch]??-1)+1;h.nodes[n.id]=Math.min(n.max,${levels}[i]);}}})()`;
/** Kolekcja: co siódma karta i część reszty nieodkryte, komplet banów, zabójstwa i wyczyny na różnych progach. */
const COLL = `(async()=>{const I=(m)=>import('/src/data/'+m+'.ts'),s=window.__screen().app.save,ids=(l,f)=>l.filter(f).map((x)=>x.id);
const C=(await I('cards')).CARDS,U=(await I('items')).UNIQUES,X=(await I('secrets')).SECRETS,E=(await I('bestiary')).BESTIARY,A=(await I('achievements')).ACHIEVEMENTS,F=(await I('feats')).FEATS,{BAL}=await I('balance');
s.collection.seen=ids(C,(_,i)=>i%7);s.collection.banned=s.collection.seen.slice(-BAL.cardBanSlots);s.collection.picks=Object.fromEntries(s.collection.seen.map((id)=>[id,1234]));s.collection.uniques=ids(U,(_,i)=>i%3);s.collection.secrets=ids(X,(_,i)=>i%3);
s.achievements=ids(A,(_,i)=>i%3);s.bestiary=Object.fromEntries(E.map((b,i)=>[b.id,i%5?b.legend:3]));s.feats=Object.fromEntries(ids(F,(_,i)=>i%2).map((id)=>[id,123]));})()`;
/** Dziennik runów: wyprawa z kompletem map, najdłuższymi nazwami źródeł i przedmiotów, run Endless, poddanie i wygrana. */
const RUNS = `(async()=>{const I=(m)=>import('/src/data/'+m+'.ts'),s=window.__screen().app.save,long=(l,n)=>l.map((x)=>x.name).sort((a,b)=>b.length-a.length).slice(0,n);
const W=(await I('weapons')).WEAPONS,P=(await I('passives')).PASSIVES,C=(await I('cards')).CARDS,R=(await I('relics')).RELICS,E=Object.values((await I('enemies')).ENEMIES),U=(await I('items')).UNIQUES;
const K=['fight','elite','ambush','hunt','dungeon','vault','boss'],maps=[1,2,3,4].flatMap((a)=>K.map((k,i)=>[a,i+1,k,45+i*37,100-i*15])),foe=long(E,8);
const run={at:Date.UTC(2026,11,25,4,10),v:'0.73.0',mode:'expedition',hero:'takezo',end:'dead',time:5430,level:123,kills:123456,easy:true,depth:1,act:4,cleared:27,tier:3,torment:10,killer:{src:foe[0],share:80,last:foe[1],dmg:1234,hits:12,recent:100},
maps,dealt:long(W,8).map((n,i)=>[n,30-i*3]),taken:foe.map((n,i)=>[n,30-i*3]),weapons:W.slice(-6).map((w)=>[w.id,8]),passives:P.slice(0,6).map((p)=>[p.id,5]),cards:C.slice(0,24).map((c,i)=>[c.id,1+i%3]),relics:R.slice(0,3).map((x)=>x.id),items:long(U,6).map((n,i)=>[n,i%6])};
s.journal=[run,{...run,hero:'kestra',end:'won',torment:0,easy:false,killer:undefined},{...run,mode:'endless',end:'quit',maps:[],act:undefined,cleared:undefined,tier:undefined,torment:undefined,killer:undefined},...Array(12).fill({...run,end:'quit'})];})()`;
/** Kolekcja: zaznacza kartę z danym polem (bohatera, z osiągnięcia, przeklętą) - pod kartą jest wtedy najwięcej dopisków. */
const CARD = (field) => `(async()=>{const s=window.__screen(),C=(await import('/src/data/cards.ts')).CARDS,O={silver:0,gold:1,prism:2},L=[...C].sort((a,b)=>O[a.rarity]-O[b.rarity]||Number(!!a.hero)-Number(!!b.hero));s.sel=L.findIndex((c)=>c['${field}']);})()`;
const right = (prefix, n) => Array.from({ length: n }, (_, i) => ({ k: 'ArrowRight', w: 300, chk: `${prefix}${i + 2}` }));

const MENU = [
  { chk: 'main' }, { k: 'ArrowDown', w: 200, chk: 'main_endless' },
  go('menus', 'SlotScreen', ",'expedition'"), { chk: 'slot_expedition' },
  go('menus', 'SlotScreen', ",'endless'"), { chk: 'slot_endless' },
  go('menus', 'HeroSelect', ",'expedition'"), { chk: 'hero1' }, ...right('hero', 3),
  // Pełnia mocy każdego bohatera: najpierw cel i postęp, potem zdobyta (gwiazdka na liście), na końcu pozostałe zakładki ostatniego bohatera.
  ...Array.from({ length: 6 }, (_, i) => ({ k: 'ArrowDown', w: 150, chk: `hero_power${i + 2}`, has: 'Defeat the act 2 boss|Pokonaj bossa aktu 2' })),
  { js: `(async()=>{window.__screen().app.save.unlocks.push(...(await import('/src/data/unlocks.ts')).POWERS.map((u)=>u.id));})()`, wait: 200, chk: 'hero_power_won', has: 'Yours|Zdobyta' },
  { k: 'ArrowLeft', w: 300, chk: 'hero_last3' }, { k: 'ArrowLeft', w: 300, chk: 'hero_last2' },
  // Rozwój: nowy gracz, pierwszy zakup (przycisk w zaznaczonym wierszu), potem każda gałąź każdego bohatera w trakcie rozwoju (wiersz pełny, kupiony, dostępny, za drogi, zablokowany), na końcu komplet.
  go('meta', 'MetaScreen', B), { chk: 'meta_new' }, { js: META('[0,0,0,0,0]', 25), chk: 'meta_first' }, { js: META('[5,3,2,1,0]', 100) },
  ...Array.from({ length: 7 }, (_, h) => [...(h ? [{ k: 'KeyE', w: 100 }] : []), ...Array.from({ length: 5 }, (_, b) => ({ k: 'ArrowRight', w: 100, chk: `meta${h + 1}_${b + 1}` }))]).flat(),
  { js: META('[5,5,5,5,1]', 123456) }, { k: 'ArrowDown', w: 100, chk: 'meta_full' },
  // Kolekcja: nowy gracz, potem wszystkie zakładki z prawie pełnym zapisem (część rzeczy nieodkryta) i najdłuższe opisy pod kartą.
  go('collection', 'CollectionScreen', B), { chk: 'collection' }, { k: 'Tab', w: 400, chk: 'arsenal' },
  { js: COLL }, go('collection', 'CollectionScreen', B), { chk: 'coll_cards' }, { k: 'KeyB', w: 100, chk: 'coll_limit' },
  ...['arsenal', 'uniques', 'secrets', 'bestiary', 'achievements', 'feats'].map((t) => ({ k: 'Tab', w: 300, chk: `coll_${t}` })), { k: 'Tab', w: 200 },
  ...['hero', 'unlock', 'cursed'].map((f) => ({ js: CARD(f), wait: 200, chk: `coll_card_${f}` })),
  go('codex', 'CodexScreen', B), { chk: 'codex1' }, ...right('codex', 4),
  go('menus', 'RecordsScreen'), { chk: 'records' }, { k: 'Tab', w: 200, chk: 'journal_empty' }, { js: RUNS, wait: 400, chk: 'journal' },
  { js: `(()=>{window.__screen().journal.body.y=1e4;})()`, wait: 200, chk: 'journal_bottom' }, { k: 'ArrowDown', w: 200, chk: 'journal_won' }, { k: 'ArrowDown', w: 200, chk: 'journal_endless' }, { k: 'Enter', w: 300, chk: 'journal_copied' },
  go('help', 'HelpScreen', B), { chk: 'help1' }, ...right('help', 8),
  go('menus', 'SettingsScreen', B), { chk: 'settings1' }, ...Array.from({ length: 4 }, (_, i) => ({ k: 'Tab', w: 300, chk: `settings${i + 2}` })),
  go('controls', 'ControlsScreen', B), { chk: 'controls' },
  go('pacts', 'PactScreen', B), { chk: 'pacts' },
  // Nowości dwóch ostatnich wersji (zapis testowy „widział” wszystkie, więc ekran był pusty); klawisz = druga strona, jeśli jest.
  { js: `(()=>{window.__screen().app.save.seenVersion='0.1';})()` }, go('whats-new', 'WhatsNewScreen'), { chk: 'whats_new' }, { k: 'ArrowDown', w: 500, chk: 'whats_new2' },
  // Nowy gracz: ostrzeżenie o błyskach, menu i wybór bohatera z zablokowanymi bohaterami i trybem (zapis testowy ma odblokowane wszystko).
  { js: `(()=>{Object.assign(window.__screen().app.save,{unlocks:[],achievements:[],records:{}});})()` },
  go('flash-warning', 'FlashWarningScreen', ',()=>s'), { chk: 'new_flash', ok: 's.menu.lineH>=22' },
  go('menus', 'MainMenu'), { chk: 'new_main' }, { k: 'ArrowDown', w: 200, chk: 'new_main_endless' },
  go('menus', 'HeroSelect', ",'expedition'"), { chk: 'new_hero1', has: 'Locked|Zablokowan' },
  ...Array.from({ length: 6 }, (_, i) => ({ k: 'ArrowDown', w: 200, chk: `new_hero${i + 2}` })),
];

const GAME = [
  go('menus', 'HeroSelect', ",'expedition'"), { k: 'Enter', w: 1500, chk: 'map', has: 'Full Power|Pełnia mocy' }, { k: 'ArrowDown', w: 400, chk: 'map2' }, { k: 'Digit4', w: 400, chk: 'map_tier4' },
  // Nagroda za bossa aktu 2 (Pełnia mocy), po kolei dla każdego bohatera.
  ...['kestra', 'borgun', 'ignara', 'morwen', 'vesper', 'aurel', 'takezo'].map((h) => ({ js: `(async()=>{const s=window.__screen(),{HERO_BY_ID:H}=await import('/src/data/heroes.ts'),{FullPowerView:V}=await import('/src/ui/fullpower.ts');s.fullPower=new V(H.${h},H.${h}.sprite);})()`, wait: 1000, chk: `full_power_${h}`, on: 'map', has: 'next Expedition|następnej Ekspedycji' })),
  { k: 'Enter', w: 400, chk: 'map_back', on: 'map', no: 'next Expedition|następnej Ekspedycji' },
  // Bonus drogi po akcie: remis trzech dróg z najdłuższymi opisami, potem podpowiedź każdej drogi na pasku znaków.
  ...[['battle', 'riches', 'peace'], ['trail']].map((ids, i) => ({ js: `(()=>{${R}const ex=r.expedition;ex.road={battle:1,riches:1,peace:1,trail:1};ex.offer={kind:'road',ids:${JSON.stringify(ids)},signs:3};})()`, wait: 300, chk: `map_road${i}`, on: 'map', has: 'III' })),
  { k: 'Enter', w: 300, chk: 'map_road_got', on: 'map', ok: 'r.expedition.road.trail===3&&!r.expedition.offer' },
  ...[0, 1, 2, 3].map((i) => ({ js: `(()=>{${R}r.expedition.road={battle:2,riches:2,peace:2,trail:2};})()`, m: [22 + i * 37, 239], wait: 200, chk: `map_road_tip${i}`, on: 'map', has: 'You have|Masz' })),
  { js: `(()=>{${R}delete r.expedition.road;})()`, m: [300, 262], wait: 200 },
  { k: 'Enter', w: 3000, js: `(()=>{${R}r.player.hp=1e6;r.stats.maxHp=1e6;})()`, chk: 'play' },
  { k: 'F6', w: 900, chk: 'levelup', on: 'levelup' }, { k: 'Digit1', w: 500 },
  { js: `(()=>{${R}r.stats.choices=1;r.levelGapT=0;})()` }, { k: 'F6', w: 900, chk: 'levelup4', on: 'levelup' }, { k: 'Digit1', w: 500 },
  { k: 'F6', w: 500 }, { k: 'Digit1', w: 300 }, { k: 'F6', w: 500 }, { k: 'Digit1', w: 300 }, { k: 'F6', w: 500 }, { k: 'Digit1', w: 300 },
  // Od tego miejsca bez przypadkowych awansów i łupu (przesuwały kolejność okien); "on" pilnuje, że sprawdzany jest właściwy ekran.
  { js: `(()=>{${R}r.xp=0;r.xpNext=1e12;r.pendingLevels=0;r.pendingLoot.length=0;s.state='play';r.pendingLoot.push(r.rollLoot('boss'));})()` }, { k: 'KeyD', w: 900, chk: 'loot', on: 'loot' }, { k: 'Enter', w: 500 },
  { js: `(()=>{${R}for(let i=0;i<4;i++){let l;do l=r.rollLoot('boss');while(l.item.unique||l.item.super||l.item.rarity>3||l.item.rarity<2);r.pendingLoot.push(l);}})()` }, { k: 'KeyD', w: 900, chk: 'loot2', on: 'loot', ok: 's.loot.menu.lineH>=24&&s.loot.menu.items.length>3' },
  { k: 'ArrowDown', w: 150 }, { k: 'Enter', w: 500, chk: 'loot3' }, { k: 'ArrowDown', w: 150 }, { k: 'Enter', w: 500, chk: 'loot4' }, { k: 'Enter', w: 500 }, { k: 'Enter', w: 500 },
  // Seria łupu: zwykłe i magiczne przedmioty nie lepsze od założonych od razu do plecaka, jeden komunikat (game-screen batchLoot).
  { js: `(()=>{${R}let l;do l=r.rollLoot('elite');while(['ring','signet','band'].includes(l.item.base));l.item.rarity=1;delete l.item.super;delete l.item.unique;r.equip({...l.item});for(let i=0;i<3;i++)r.pendingLoot.push({...l,item:{...l.item}});})()`, wait: 400, chk: 'loot_batch' },
  // Najdłuższy komunikat w grze: dwie linie obok „Nowy przedmiot” (losowe nazwy trafiały na to raz na kilkanaście testów).
  { js: `(()=>{${R}s.showToast(s.toast+', '+s.toast,1.2);})()`, wait: 200, chk: 'loot_batch2' },
  // Trafienie w trakcie kombo: „-N” pod wierszem „Kombo”.
  { js: `(()=>{${R}s._hp=r.stats.maxHp;r.player.hp=r.stats.maxHp=9999;})()`, wait: 300 }, { js: `(()=>{${R}r.combo=234;r.player.hp=9000;})()`, wait: 60, chk: 'hit_combo', on: 'play', has: '^-[\\d.,]+K?$' },
  // Mniejsze maks. HP po zmianie ekwipunku ucina nadmiar życia: to nie oberwanie, więc bez „-N” (wrogowie i pociski znikają, żeby nikt nie trafił naprawdę).
  { js: `(()=>{${R}for(const e of r.enemies.items)e.dead=true;r.player.hp=r.stats.maxHp=9999;})()`, wait: 1200 }, { js: `(()=>{${R}for(const e of r.enemies.items)e.dead=true;r.combo=234;r.player.hp=r.stats.maxHp=s._hp;})()`, wait: 80, chk: 'less_max_hp', on: 'play', no: '^-[\\d.,]+K?$' },
  { js: `(()=>{${R}r.pendingLoot.length=0;s.state='play';r.pendingCards.push('boss');})()` }, { k: 'KeyD', w: 1200, chk: 'cards', on: 'cards' },
  // Najdłuższe treści: przeklęta karta, posiadane kopie i nowe progi synergii z długimi premiami.
  { js: `(async()=>{${R}const {CARD_BY_ID:C}=await import('/src/data/cards.ts');r.addCard('s_might');Object.assign(r.tagPts,{Tarcze:5,'Życie':8,'Klątwa':1});s.cardPick.cards=[C.g_overheal,C.c_ritual,C.s_might];})()`, wait: 200, chk: 'cards_long', on: 'cards' }, { k: 'Digit3', w: 500 },
  { js: `(()=>{${R}r.power=null;r.pendingPowers++;})()` }, { k: 'KeyD', w: 1200, chk: 'power', on: 'power' }, { k: 'Digit1', w: 500 },
  { js: `(()=>{${R}r.pendingPowers++;})()` }, { k: 'KeyD', w: 1200, chk: 'power_change', on: 'power' }, { k: 'KeyX', w: 500 },
  // Relikwie: wszystkie po trzy (najdłuższe opisy), potem wymiana przy komplecie i licznik nagród w rogu.
  { js: `(()=>{${R}r.relics=[];r.pendingRelics++;})()` }, { k: 'KeyD', w: 1200, chk: 'relic', on: 'relic' },
  ...[3, 6].map((n) => ({ js: `(async()=>{${R}const {RELICS}=await import('/src/data/relics.ts');s.relicPick.offer.splice(0,9,...RELICS.slice(${n},${n}+3));})()`, wait: 200, chk: `relic${n}`, on: 'relic' })),
  { js: `(()=>{${R}r.relics=['warhorn','turncoat','pilgrim'];s.rewardTotal=14;s.rewardDone=3;})()` }, { k: 'Digit1', w: 600, chk: 'relic_swap', on: 'relic' }, { k: 'Escape', w: 500 },
  { k: 'KeyI', w: 700, chk: 'inventory', on: 'inventory' }, { k: 'ArrowRight ArrowRight', w: 300, chk: 'inventory2' },
  // Pełny plecak: najdłuższe przedmioty, wybór miejsca na pierścień, pusty slot, komunikat.
  { js: `(()=>{${R}while(r.bag.length<24)r.stash(r.rollLoot('boss').item);const v=s.inventory,b=v.bag();v.select(b.sort((x,y)=>(y.unique?9:0)+y.affixes.length-(x.unique?9:0)-x.affixes.length)[0]);})()`, wait: 300, chk: 'inventory_full', on: 'inventory' },
  { js: `(()=>{${R}const v=s.inventory,g=()=>{let i;do i=r.rollLoot('boss').item;while(i.base!=='ring');return i;};r.equipment.ring1=g();r.equipment.ring2=g();const n=g();r.bag[0]=n;v.select(n);})()`, wait: 300, chk: 'inventory_ring', on: 'inventory', ok: 's.inventory.ringChoice()' },
  // Klikanie przedmiotu i strzałki tylko zaznaczają; zakłada przycisk, a stuknięcie zaraz po nim już nie zdejmuje.
  { js: `(()=>{${R}const v=s.inventory,n=v.sel,at=(x,y,dt=1)=>v.update({pressed:(a)=>a==='click',mouse:{x,y}},dt),worn=()=>JSON.stringify(r.equipment);
    const was=worn(),c=v.cells().find((q)=>q.key===n),hit=()=>at(c.x+5,c.y+5);hit();hit();hit();
    for(const k of ['left','up','right','down','reroll'])v.update({pressed:(a)=>a===k,mouse:{x:-1,y:-1}},1);
    window._idle=worn()===was;hit();const b=v.wearBtn(),slot=v.target(n);at(b[0]+5,b[1]+5);at(b[0]+5,b[1]+5,0.05);window._worn=r.equipment[slot]===n&&r.bag.length===24;})()`, wait: 300, chk: 'inventory_click', on: 'inventory', ok: 'window._idle&&window._worn' },
  { js: `(()=>{${R}const v=s.inventory;v.select('amulet');})()`, wait: 300, chk: 'inventory_slot', on: 'inventory' },
  { js: `(()=>{${R}r.equipment.helmet=null;const v=s.inventory;v.select('helmet');v.say('Plecak pełny, stary przedmiot rozłożony: +12345 zł');})()`, wait: 200, chk: 'inventory_note', on: 'inventory' }, { k: 'Escape', w: 600 },
  { k: 'KeyC', w: 700, chk: 'build', on: 'build' }, { k: 'ArrowDown', w: 300, chk: 'build2' }, { k: 'Tab', w: 500, chk: 'build_elements' }, { k: 'Escape', w: 600 }, { k: 'Escape', w: 600 },
  { js: `(()=>{${R}r.ultCharge=34.54999999999996;s.openPause&&s.openPause();})()`, wait: 600, chk: 'pause1', on: 'pause' }, { k: 'ArrowRight', w: 400, chk: 'pause2' }, { k: 'ArrowRight', w: 400, chk: 'pause3' },
  // Pauza z długim runem: komplet Paktów, 16 kart i komplet pasywek, góra i dół listy.
  { js: `(async()=>{${R}const C=(await import('/src/data/cards.ts')).CARDS,P=(await import('/src/data/passives.ts')).PASSIVES;const K=(await import('/src/data/pacts.ts')).PACTS;s._keep=[r.cards,r.passives,r.pacts,r.totalTime];r.cards=[...C].sort((a,b)=>b.desc.length-a.desc.length).slice(0,16).map((c,i)=>({id:c.id,stacks:1+i%3}));r.passives=P.slice(0,6).map((p,i)=>({...r.passives[0],id:p.id,level:5,evo:i%2>0}));r.pacts=Object.fromEntries(K.map((k)=>[k.id,k.max]));r.totalTime=5999;})()`, wait: 300, k: 'ArrowLeft', chk: 'pause_full' },
  { js: `window.__screen().pauseScroll.y=9999`, wait: 200, chk: 'pause_full_end' }, { js: `(()=>{${R}[r.cards,r.passives,r.pacts,r.totalTime]=s._keep;})()` },
  { k: 'ArrowDown ArrowDown ArrowDown', w: 200 }, { k: 'Enter', w: 700, chk: 'synergies', on: 'synergies' }, { k: 'Escape', w: 600 },
  { js: `(async()=>{${R}const m=await import('/src/data/shop.ts');r.gold=5000;r.shop=m.rollShop(r,r.depth);s.openShop('map');})()`, wait: 900, chk: 'shop', on: 'shop' },
  { k: 'ArrowRight', w: 300, chk: 'shop2' }, { k: 'ArrowDown ArrowDown', w: 300, chk: 'shop3' },
  { js: `(()=>{${R}r.shop=null;s.state='play';s.openAnvil('play');})()`, wait: 900, chk: 'anvil', on: 'anvil' },
  // Najdłuższe treści: legendarny przedmiot +11 z kompletem bonusów i super-bonusem, potem pęknięty; wszystkie etapy kowadła.
  { js: `(async()=>{${R}const I=await import('/src/data/items.ts');const mk=(k,u)=>{let i=I.rollItem(6,'boss',0,k,4);for(let t=0;t<200&&!i.super;t++)i=I.rollItem(6,'boss',0,k,4);for(let n=0;n<u;n++){I.upgradeItem(i);if(n===2)I.addForgeAffix(i);}return i;};
    r.equipment.weapon=mk('weapon',11);r.equipment.helmet=mk('helmet',4);r.equipment.helmet.cracked=true;r.equipment.weapon.pity=0.1;s.anvil.reveal(0);})()` },
  { k: 'Enter', w: 500, chk: 'anvil2' }, { k: 'Enter', w: 500, chk: 'anvil_forge' }, { js: `(()=>{${R}Object.assign(s.anvil.opts,{dragon:true,risk:true});})()`, wait: 200, chk: 'anvil_forge_risk' }, { k: 'Escape', w: 500 },
  { k: 'ArrowDown ArrowDown Enter', w: 450, chk: 'anvil_reforge' }, { k: 'Escape', w: 500 },
  { k: 'ArrowDown Enter', w: 450, chk: 'anvil_move' }, { k: 'ArrowDown', w: 400, chk: 'anvil_move_to' }, { k: 'Escape Escape', w: 450 },
  { js: `(()=>{${R}s.anvil.reveal(1);})()`, wait: 300, chk: 'anvil_cracked' }, { k: 'KeyB', w: 500, chk: 'anvil_workshop' },
  { js: `(()=>{${R}s.state='play';for(const h of Object.values(s.app.save.meta.heroes))h.essence=99999;r.player.hp=0;r.outcome='dead';r.outcomeT=0.2;r.killedBy={src:'Strażnik skarbca',share:2679,last:'Strażnik skarbca',dmg:1234,hits:12,recent:4321};r.takenBySource=new Map([['Strażnik skarbca',4321],['Shattered Knight',900],['Kultysta',500],['Bombardment',300],['Kolce',12]]);})()`, wait: 2500, chk: 'end1', on: 'end' }, ...right('end', 5),
  // Druga wczesna porażka z rzędu w Ekspedycji: propozycja trybu łatwego skraca panel, a linii informacji jest
  // najwięcej (najdłuższa rada z bestiariusza, odrodzenia, wyczyny, odblokowania).
  { js: `(async()=>{const {GameScreen:G}=await import('/src/ui/game-screen.ts'),a=window.__screen().app;a.save.earlyDeaths=1;a.save.unlocks=[];a.save.seenHints=[];a.go(new G(a,'morwen','expedition'));})()`, wait: 900 },
  // Pierwsza mapa nowego gracza (trudność zablokowana): z podpowiedzią (hints=1) opis zaznaczonej mapy razem z nagrodą mieści się bez przewijania.
  { js: `(async()=>{${R}const row=r.expedition.map[0],n=row.find((x)=>x);for(let i=0;i<4;i++)row[i]??={...n};s.map.sel=0;})()`, wait: 300, chk: 'map_first', on: 'map', ok: 's.map.modScroll.max<=0' },
  { js: `(()=>{${R}s.state='play';r.addCard('p_phoenix');r.featsRun=['massacre','combo','speedboss'];r.player.hp=0;r.outcome='dead';r.outcomeT=0.2;r.killedBy={src:'Shattered Knight',share:2679,last:'Shattered Knight',dmg:1234,hits:12,recent:4321};r.takenBySource=new Map([['Shattered Knight',4321],['Kolce',12]]);r.dmgBySource=new Map([['Strzała',900],['Salwa',300],['Burza',100]]);})()`, wait: 2500 },
  { js: `(async()=>{${R}s.unlockedRun=(await import('/src/data/unlocks.ts')).UNLOCKS.slice(0,30);})()`, wait: 200, chk: 'end_easy1', on: 'end', ok: 's.endMenu.lineH>=22&&s.endMenu.items.length>3', has: 'Easy mode|tryb łatwy' }, { js: '0', chk: 'end_easy_tip', has: 'broken mirror|pękniętym lustrze' }, ...right('end_easy', 5),
  // Samouczek: najdłuższe kroki (unik, łup) i podsumowanie po bossie.
  { js: `(async()=>{const {GameScreen:G}=await import('/src/ui/game-screen.ts'),a=window.__screen().app;a.go(new G(a,'kestra','endless',undefined,true));})()`, wait: 900 },
  { js: `(()=>{${R}s.tut.step=3;s.tut.next(r);})()`, wait: 300, chk: 'tut_dodge', on: 'play' }, { js: `(()=>{${R}s.tut.step=5;s.tut.next(r);})()`, wait: 300, chk: 'tut_loot', on: 'play' },
  { js: `(()=>{${R}for(const p of r.pickups.items)p.dead=true;r.pendingLoot.length=0;s.state='play';s.tut.step=7;s.tut.next(r);})()`, wait: 2200, chk: 'tut_end', on: 'play', has: 'Tutorial complete|Samouczek ukończony' },
];

const PATCH = () => {
  const P = CanvasRenderingContext2D.prototype;
  const st = { on: false, items: [], seq: 0 };
  window.__ov = st;
  // Skala z wysokości (270 logicznych), przesunięcie OX na szerokich ekranach: współrzędne interfejsu 0..480.
  const K = () => document.querySelector('canvas').height / 270;
  const OX = () => (document.querySelector('canvas').width / K() - 480) / 2;
  const box = (g, x, y, w, h) => { const t = g.getTransform(), k = K(); return [(t.a * x + t.e) / k - OX(), (t.d * y + t.f) / k, (t.a * w) / k, (t.d * h) / k]; };
  // Skala rysowania względem interfejsu (bloki HUD-u przy większym rozmiarze HUD-u): progi liczone w jednostkach bloku.
  const sc = (g) => g.getTransform().a / K();
  const oRR = P.roundRect;
  P.roundRect = function (x, y, w, h, r) { if (st.on && this.canvas.isConnected) { const b = box(this, x, y, w, h); if (w >= 12 && h >= 8) st.items.push({ k: 'r', b, i: st.seq++ }); } return oRR.call(this, x, y, w, h, r); };
  // Przycinanie (przewijane listy): ostatni prostokąt ścieżki + stos save/restore.
  let lastRect = null; const clipStack = []; let clipNow = null;
  const oRect = P.rect; P.rect = function (x, y, w, h) { if (this.canvas.isConnected) lastRect = box(this, x, y, w, h); return oRect.call(this, x, y, w, h); };
  const oSave = P.save; P.save = function () { if (this.canvas.isConnected) clipStack.push(clipNow); return oSave.call(this); };
  const oRes = P.restore; P.restore = function () { if (this.canvas.isConnected) clipNow = clipStack.pop() ?? null; return oRes.call(this); };
  const oClip = P.clip; P.clip = function (...a) { if (this.canvas.isConnected && lastRect) clipNow = lastRect; return oClip.apply(this, a); };
  const oFT = P.fillText;
  P.fillText = function (s, x, y) {
    if (st.on && this.canvas.isConnected && s.trim()) {
      const m = this.measureText(s);
      const b = box(this, x - m.actualBoundingBoxLeft, y - m.actualBoundingBoxAscent, m.actualBoundingBoxLeft + m.actualBoundingBoxRight, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent);
      let bb = b;
      if (clipNow) {
        const [cx, cy, cw, ch] = clipNow, x0 = Math.max(b[0], cx), y0 = Math.max(b[1], cy), x1 = Math.min(b[0] + b[2], cx + cw), y1 = Math.min(b[1] + b[3], cy + ch);
        if (x1 - x0 < 1 || y1 - y0 < 1) return oFT.call(this, s, x, y);
        bb = [x0, y0, x1 - x0, y1 - y0];
      }
      st.items.push({ k: 't', s, b: bb, i: st.seq++, col: String(this.fillStyle), sc: sc(this) });
    }
    return oFT.call(this, s, x, y);
  };
};

async function run(lang, name, steps, report, errs, misses) {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: args.wide ? 1800 : 1440, height: 810 }, hasTouch: !!args.touch });
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.addInitScript(PATCH);
  await p.goto(url);
  await p.evaluate(async ({ lang, ...a }) => {
    const u = await import('/src/data/unlocks.ts');
    localStorage.setItem('pixel-survivors-save', JSON.stringify({
      version: 10, unlocks: [...u.ALL_UNLOCKS], tutorialDone: true, seenVersion: '9.9.9',
      settings: { flashWarned: true, debug: true, lang, volume: 0, music: 0, textLarge: !a.small, hints: !!a.hints, hudScale: +(a.hud ?? 1) },
    }));
  }, { lang, ...args });
  await p.reload(); await p.waitForTimeout(1500);
  // Słowa, które słowniki znają tylko z drugiego języka. `trMisses` widzi polski po polskich literach, więc „Wyrusz” przechodziło.
  const alien = new Set(await p.evaluate(async (lang) => {
    const big = (m) => Object.values(m).find((x) => x && typeof x === 'object' && Object.keys(x).length > 100);
    const pl = big(await import('/src/core/i18n-pl.ts')), en = big(await import('/src/core/i18n-en.ts'));
    const words = (...a) => new Set(a.flat().join(' ').toLowerCase().match(/[a-ząćęłńóśźż]{3,}/g));
    const P = words(Object.values(pl), Object.keys(en)), E = words(Object.keys(pl), Object.values(en));
    return lang === 'en' ? [...P].filter((w) => !E.has(w)) : [...E].filter((w) => !P.has(w));
  }, lang));
  const tag = ['hints', 'small', 'wide', 'touch', 'pad', 'hud'].filter((k) => args[k]).join('-'), dir = `/tmp/layout-shots/${tag ? tag + '-' : ''}${lang}`, ox = args.wide ? (1800 / 3 - 480) / 2 : 0;
  fs.mkdirSync(dir, { recursive: true });
  for (const st of steps) {
    if (st.k) for (const key of st.k.split(' ')) { await p.keyboard.press(key, { delay: 50 }); await p.waitForTimeout(st.w ?? 250); }
    if (st.js) await p.evaluate(st.js);
    if (st.m) await (args.touch ? p.touchscreen.tap((st.m[0] + ox) * 3, st.m[1] * 3) : p.mouse.move((st.m[0] + ox) * 3, st.m[1] * 3)); // na dotyku stuknięcie zamiast najechania
    if (st.wait) await p.waitForTimeout(st.wait);
    if (st.on) await p.waitForFunction((on) => window.__screen().state === on, st.on, { timeout: 6000 }).catch(() => {}); // inny ekran zgłasza niżej
    if (!st.chk) continue;
    if (args.touch) await p.evaluate(() => { const i = window.__screen().app.input; i.lastDevice = 'touch'; i.touchControls = true; });
    if (args.pad) await p.evaluate(() => { window.__screen().app.input.lastDevice = 'pad'; });
    const items = await p.evaluate(() => new Promise((res) => requestAnimationFrame(() => { const o = window.__ov; o.items = []; o.seq = 0; o.on = true; requestAnimationFrame(() => { o.on = false; res(o.items); }); })));
    await p.screenshot({ path: `${dir}/${name}_${st.chk}.png` });
      const texts = items.filter((x) => x.k === 't'), rects = items.filter((x) => x.k === 'r');
      const issues = [];
      if (st.on) { const at = await p.evaluate(() => window.__screen().state); if (at !== st.on) issues.push(`WRONG SCREEN "${at}" zamiast "${st.on}"`); }
      // Napis, który musi być (`has`) albo nie może się pojawić (`no`).
      if (st.ok && !(await p.evaluate(`(()=>{${R}return !!(${st.ok});})()`))) issues.push(`NOT TRUE ${st.ok}`);
      if (st.has && !texts.some((t) => new RegExp(st.has).test(t.s))) issues.push(`MISSING /${st.has}/`);
      for (const t of texts) if (st.no && new RegExp(st.no).test(t.s)) issues.push(`UNWANTED "${t.s}"`);
      // Liczba bez zaokrąglenia („34.54999999999996/120”).
      for (const t of new Set(texts.map((t) => t.s))) if (/\d\.\d{3}/.test(t)) issues.push(`RAW NUMBER "${t}"`);
      // Klawisze i przyciski pada w nawiasach („[View]”) są wspólne dla obu języków.
      for (const t of new Set(texts.map((t) => t.s))) if (!t.startsWith('Language /') && (t.replace(/\[.*?\]/g, '').toLowerCase().match(/[a-ząćęłńóśźż]{3,}/g) ?? []).some((w) => alien.has(w))) issues.push(`LANGUAGE "${t}"`);
      const E = 0.6;
      // unikalne napisy (cień/obrys = ten sam napis przesunięty)
      const uniq = [];
      for (const t of texts) if (!uniq.some((u) => u.s === t.s && Math.abs(u.b[0] - t.b[0]) < 1.5 && Math.abs(u.b[1] - t.b[1]) < 1.5)) uniq.push(t);
      for (const t of uniq) {
        const [x, y, w, h] = t.b;
        if (x < -ox - E || y < -E || x + w > 480 + ox + E || y + h > 270 + E) issues.push(`OFFSCREEN "${t.s}" @${x.toFixed(0)},${y.toFixed(0)} w${w.toFixed(0)}`);
        // najmniejszy wcześniejszy prostokąt zawierający środek napisu
        const mx = x + w / 2, my = y + h / 2;
        const cont = rects.filter((r) => r.i < t.i && mx >= r.b[0] && my >= r.b[1] && mx < r.b[0] + r.b[2] && my < r.b[1] + r.b[3] && r.b[2] * r.b[3] < 480 * 270 * 0.9)
          .sort((a, c) => a.b[2] * a.b[3] - c.b[2] * c.b[3])[0];
        if (cont) {
          const [rx, ry, rw, rh] = cont.b;
          const L = rx - x, R = x + w - (rx + rw), T = ry - y, Bo = y + h - (ry + rh);
          // Tolerancja w jednostkach bloku: wystawanie o ułamek piksela w skali 1 zostaje ułamkiem po powiększeniu HUD-u.
          const parts = [['L', L], ['R', R], ['T', T], ['B', Bo]].filter(([, v]) => v > E * Math.max(1, t.sc ?? 1)).map(([k, v]) => k + v.toFixed(1));
          if (parts.length) issues.push(`SPILL "${t.s}" ${parts.join(' ')} box@${cont.b.map((v) => v.toFixed(0)).join(',')}`);
        }
      }
      for (let a = 0; a < uniq.length; a++) for (let c = a + 1; c < uniq.length; c++) {
        const A = uniq[a].b, B = uniq[c].b;
        if (uniq[a].s === uniq[c].s) continue;
        const ix = Math.min(A[0] + A[2], B[0] + B[2]) - Math.max(A[0], B[0]), iy = Math.min(A[1] + A[3], B[1] + B[3]) - Math.max(A[1], B[1]);
        if (ix > 1 && iy > 1.5) issues.push(`OVERLAP "${uniq[a].s}" x "${uniq[c].s}" (${ix.toFixed(1)}x${iy.toFixed(1)})`);
      }
      report.push({ lang, shot: `${name}_${st.chk}`, n: uniq.length, issues: issues.filter(allowed) });
  }
  // Napisy bez tłumaczenia (core/i18n.ts zbiera je na serwerze deweloperskim): ten sam moduł co w grze.
  for (const m of await p.evaluate(async () => [...(await import('/src/core/i18n.ts')).trMisses])) misses.add(m);
  await b.close();
}

/** Celowe: napis przemalowany na początku dłuższego (nazwa modyfikatora), plakietka „LV” na krawędzi portretu, plakietki pod podpowiedzią. */
function allowed(issue) {
  const m = issue.match(/^OVERLAP "(.*)" x "(.*)" \(/);
  if (m && (m[1].startsWith(m[2]) || m[2].startsWith(m[1]))) return false;
  if (/^SPILL "LV \d+"/.test(issue)) return false;
  // Jednoznakowe plakietki węzłów mapy („+” bonusu) pod ramką podpowiedzi (hints=1): podpowiedź celowo leży na dalekich węzłach.
  if (m && (m[1].length === 1 || m[2].length === 1)) return false;
  return true;
}

(async () => {
  const report = [], errs = [], misses = new Set();
  for (const lang of langs) {
    if (args.only !== 'game') await run(lang, 'menu', MENU, report, errs, misses);
    if (args.only !== 'menu') await run(lang, 'game', GAME, report, errs, misses);
  }
  let bad = 0;
  for (const r of report) {
    if (!r.issues.length) continue;
    bad += r.issues.length;
    console.log(`== [${r.lang}] ${r.shot} (${r.n} napisów)`);
    for (const i of r.issues.slice(0, 20)) console.log('   ' + i);
  }
  console.log(`Ekrany: ${report.length}, problemy: ${bad}, błędy strony: ${errs.length}, bez tłumaczenia: ${misses.size}`);
  for (const e of errs) console.log('   ' + e);
  for (const m of misses) console.log('   brak tłumaczenia ' + m);
  process.exit(bad || errs.length || misses.size ? 1 : 0);
})();
