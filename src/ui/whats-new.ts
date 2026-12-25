import { W, H } from '../core/renderer';
import { C } from '../core/palette';
import { drawText, wrapText, smallS } from '../core/font';
import { sfx } from '../core/audio';
import type { App, Screen } from './app';
import { panel, titleBar } from './widgets';
import { MainMenu } from './menus';

/** Bieżąca wersja w postaci major.minor (poprawki x.y.z nie pokazują ekranu nowości). */
export const VERSION_KEY = __APP_VERSION__.split('.').slice(0, 2).join('.');

/** Porównanie wersji major.minor liczbowo („0.3” < „0.27”). */
function newer(a: string, b: string): boolean {
  const [a1, a2] = a.split('.').map(Number), [b1, b2] = b.split('.').map(Number);
  return a1 !== b1 ? a1 > b1 : a2 > (b2 || 0);
}

/** Nowości wersji (po angielsku; polski w core/i18n-pl.ts). Najnowsza na górze. */
const NOTES: { version: string; lines: string[] }[] = [
  {
    version: '0.77',
    lines: [
      "New backpack: everything you wear and all 24 backpack slots on one screen, with the full comparison next to them.",
      "Items are equipped only with the Equip button. Auto-equip, the Best gear button and equipping with a second click are gone, and items from the shop go to the backpack.",
      "A green arrow marks items better than what you wear. Loot that is not better goes straight to the backpack, better loot asks you.",
    ],
  },
  {
    version: '0.76',
    lines: [
      "The path you choose now matters: every stop on the map leaves a sign of its road: Battle, Riches, Peace or Trail.",
      "When the act boss falls, the road with the most signs gives you a bonus for the rest of the Expedition. 3 signs make it stronger.",
      "The bar under the map shows your signs. Point at a road or tap it to see what it gives and which stops lead to it.",
      "Road bonuses replace the old random map bonuses.",
      "Dungeons are longer: more enemies, and the faster you clear the waves, the tougher the guard. The first map of act 3 is a bit gentler.",
    ],
  },
  {
    version: '0.75',
    lines: [
      "Every hero has a new goal: Full Power. Defeat the act 2 boss with a hero, and from the next Expedition they fight in a completely different way.",
      "It gives attack, not health. It works as long as you fight well, and a careless hit takes it away.",
      "With Full Power, act 1 on Common and Magic is much faster and its enemies are weaker, but their hits hurt more.",
      "You can always see how far you are: in hero select, on the map and after a defeat. Heroes who already beat act 2 have it right away.",
      "Regular and elite maps of act 2 are harder: enemies have 25% more HP and deal 25% more damage.",
    ],
  },
  {
    version: '0.74',
    lines: [
      "New look: the whole game is now drawn like a comic, with thick ink outlines, flat bright colors and rounder windows.",
      "New models of all seven heroes, every enemy, miniboss and boss. Their size in fights and the difficulty did not change.",
      "New ground, plants and ruins in every biome, and an expedition map with real roads and round stops.",
      "All icons of weapons, items, cards and skills match the new style.",
      "Your attacks are a little less transparent, so they stand out on the brighter ground. You can still change it in Settings.",
    ],
  },
  {
    version: '0.73',
    lines: [
      "Run journal (Records): your last 30 runs with every map, what killed you, where your damage came from and your build. Nothing is sent anywhere: copy a run to show it to someone.",
      "Kestra: full Focus also gives a small shield. She was the only hero without any protection of her own and almost never finished act 3.",
      "Easy mode: bosses hit even softer (61% less damage in total). The boss of act 3 was much harder there than the way to him.",
      "Bigger buttons on the very first screen and after a defeat, easier to hit on a phone.",
      "Fixed: saving and leaving during a boss fight could change the boss's maximum HP when you came back.",
      "Fixed: in long Endless runs, names of biomes and bosses were sometimes in Polish in the English version.",
    ],
  },
  {
    version: '0.72',
    lines: [
      "Less stutter when you enter a map: its ground and enemies are prepared while you choose the route. The longer you look at the map, the smoother the start.",
      "Big crowds in acts 3 and 4 need less computing power, which should help most on slower phones and laptops.",
      "Fixed: for a moment, a new map showed the spot where the previous one ended.",
    ],
  },
  {
    version: '0.71',
    lines: [
      "New art: three bosses and 18 other enemies are drawn from scratch, from the Swamp Queen to the Scorpion.",
      "Slimes, bats, eyes and golems now look different in every biome.",
      "Every biome has new plants, rocks and ruins, including two large landmarks you won't find anywhere else.",
      "Explosions, chests and many weapon, passive and skill icons are redrawn. Meadow bushes and the Void no longer have small red dots that looked like enemy bullets.",
    ],
  },
  {
    version: '0.70',
    lines: [
      "After a defeat you see what the enemy that killed you does and how to avoid it. The offer to turn on Easy mode no longer covers the run score.",
      "The tutorial ends right after its boss and takes you straight to picking a hero for your first Expedition.",
      "The first map shows the whole reward. Difficulty levels appear once you unlock the second one.",
      "Pause, menus and Collection: taller rows that are easier to hit. Build in the pause shows every passive and card in full.",
      "Loot window: big buttons next to the item, and Salvage stands apart so you don't break an item by accident.",
      "Fixed: the lost health number no longer covers the Combo and Banner timers, and the Travel button on the map is no longer in Polish.",
    ],
  },
  {
    version: '0.69',
    lines: [
      "More weapons work in the finals: Star Hail, Gale Bow, Phoenix Staff, Shadow Fan and the arrow and staff hybrids now aim at bosses and elites first, with a 25% damage bonus against them (was 15%).",
      "Easy mode keeps its promise: enemies deal 40% less damage and have 25% less HP in every act. Until now the bonus shrank by act 3.",
      "You no longer lose sight of your hero: warning areas lie under the characters, and only their outlines stay on top.",
      "Fairer fights: Bog Toad acid flies a shorter distance, so leaving the landing spot is enough. Elite Kamikaze now really explodes. Kestra starts with a bit more HP, Borgun with a bit less.",
      "Progress counts for more: each Paragon level gives 2.5% damage and max HP instead of 1%, so upgrades bought between expeditions carry you further.",
    ],
  },
  {
    version: '0.68',
    lines: [
      "Fights are easier to read: elite charges show a red strip, Kamikaze a red blast circle, and a yellow exclamation mark warns of a volley. A dashed line means the Scorpion is still aiming. Enemy bullets stand out more in a crowd.",
      "Cards, boss powers, relics, the anvil and the forge now use the same big rows as level up: the whole effect is visible without extra clicks. The forge shows every value now and after the strike.",
      "Progression: each branch is a tab with five big rows. You see what an upgrade gives now and after buying, its cost or what it needs. A dot marks branches where you can afford something, and the end screen says how many upgrades your essence buys.",
      "Phone: taps just next to a small button count, Settings and Controls have tall rows you can scroll, texts no longer mention keys, and the New item label under the joystick no longer opens the backpack in a fight.",
      "Fixed: putting on an item with less max HP no longer looks like a hit, and passive descriptions now say that the bonus counts per level.",
    ],
  },
  {
    version: '0.67',
    lines: [
      "A fairer start: every hero now has a similar chance against the first boss. Kestra, Ignara and Takezo are tougher, while Borgun and Aurel can no longer win by standing still.",
      "Dodging matters more: shields from kills, healing and synergies stop growing for 2 s after you get hit. After 90 s an expedition boss still weakens, but also hits harder.",
      "Act 3 is a real final: enemies are tougher and hit harder, but the boss has less HP if your weapons are weak against single targets, so dodging decides. Act 2 is gentler and gives back some HP after each map.",
      "Vesper: Shadow Strike resets at most every 3 s. Ignara: releasing heat with a dodge gives a shield. The Drowner warns longer before it bites.",
      "Fixed: Golden Hour, Blood Moon and a boss's weakness no longer disappear after you load a saved game.",
    ],
  },
  {
    version: '0.66',
    lines: [
      "New, more readable interface. In a fight: one bar at the top, a health bar always under your hero, abilities in the bottom right corner. Passives are in Build (C), synergies and resource details in Pause.",
      "Level up and the expedition map are lists of big rows: what you get, what it leads to, the risk and the reward. The selected row shows everything in full.",
      "Equipment: pick a slot and see only the items that fit it, best first. Backpack, loot and shop compare items in one table: Worn, New, Change.",
    ],
  },
  {
    version: '0.65',
    lines: [
      "Endless: fewer ranged enemies in regular waves at the start. Their weight returns to normal over three minutes.",
      "Resuming a run keeps ability cooldowns and feat progress. The game warns you if saving fails.",
    ],
  },
  {
    version: '0.64',
    lines: [
      "New look: menus and in-run screens use cards, big numbers, status pills, segmented tabs and progress rings. Items show Better / Worse at a glance, and the end screen opens on a Summary with a run grade.",
      "Fixes: Aurel's light no longer floods the screen, the dungeon exit portal stands next to the chests, Fever and Pact of Blood are never offered together, and the elite map warns that it is much harder.",
      "Balance: minibosses last longer against strong builds, and Takezo starts tougher.",
    ],
  },
  {
    version: '0.63',
    lines: [
      "Healing has a cap per second: regeneration, life steal and other steady healing add up to a few percent of your max HP each second, less on higher map tiers, Torment and deep Endless. Potions, camps and meat still heal fully.",
      "Bosses and minibosses take longer to kill with strong builds, so you get to see their attacks. The act 3 boss map is shorter.",
      "Magic is harder from act 2, and the extra hero HP from 0.62 stays only on Common. Act 1 on Magic is unchanged.",
      "Clearer late game: no white sheet from Mirror Beam, big auras and meteor showers are fainter, the Scorpion aim line is thicker with a marker, and boss fights show only damage numbers on the boss.",
      "Cursed cards have a red frame and say what they cost. R (reroll) works only a moment after the cards appear, so pressing your ultimate does not waste rerolls. The Rewards counter counts rewards added later, and Recommended values upgrade quality and evolution pieces more.",
    ],
  },
  {
    version: '0.62',
    lines: [
      "When you die, the end screen says what killed you and has a Damage taken tab. Very fast bursts of damage are softened, so you get a moment to react, but standing still is still deadly. Keys you mash in combat (dodge, ultimate) no longer pick cards or skip the end screen.",
      "Easier start: on Common and Magic the first maps of act 1 ramp up gently (fewer shooters and bullets, some HP back after each map), and your first discoveries come after one or two runs. Enemy bullets are drawn on top with a bright rim, bosses flash less, and level-up cards explain why they are Recommended.",
      "Nightmare and Torment: strong builds must keep moving. Very strong builds face tougher enemies, and Takezo's katana covers at most 3 rows of cuts.",
      "Weapons carry your build again: kill explosions, Supernova and reactions are now a bonus (they hit only on screen and no longer chain through the crowd). All heroes except Borgun start tougher, act 2 eases in on Common and Magic, level-ups in combat come at most every 3 s, and Hunt minibosses last longer.",
      "Level-up cards marked Evolution piece! complete an evolution of a weapon or passive you own. Enemy attack warnings are drawn above your effects, hit flashes no longer turn enemies into white blobs, and a marker shows your hero in big crowds.",
    ],
  },
  {
    version: '0.61',
    lines: [
      "Weapons now have roles: single target (great on bosses and elites, aims at them first), crowd (clears hordes, weak on bosses) and hybrid. Go all in on one and suffer on the other side, or mix. The role is shown on level-up cards and in the weapon details.",
      "New players start with part of the weapons, passives and cards; the rest unlocks through play (defeat a boss, reach a level, trigger reactions...). Every finished run also brings you closer to the next discovery. Locked things show how to get them in the Codex and the Collection. If you already played, everything stays unlocked.",
    ],
  },
  {
    version: '0.60',
    lines: [
      "Balance: standing still is no longer safe. Kill explosions, reactions and chain effects no longer crit a second time or set off more explosions, so enemies stop dying off-screen. Lifesteal heals at most 4% of your max HP per second, ranged enemies fire as soon as they are in range, and late acts keep getting harder.",
      "The end screen shows every card, damage source and record (scroll, point or tap an icon for details), and the DPS chart uses a log scale. Phoenix no longer kills elites and minibosses.",
    ],
  },
  {
    version: '0.59',
    lines: [
      "A single hit can take at most 40% of your max HP (more on Torment): glass-cannon builds still hurt, but a boss no longer kills you in one frame. Phoenix and other revives now give 3 s of invulnerability, wipe the enemies around you and clear nearby bullets; the end screen shows revives used on the map.",
      "Phone: no keyboard labels on touch, Backpack and Build buttons next to pause, the same Back button in the top-left of every screen, a HUD size option (Settings > Readability), button names on touch ability slots. With auto-equip on, common and magic loot goes straight to the backpack with one message.",
      "Torment now changes rules: short warnings, no breathers, elites explode into bullets, one fewer level-up option. Auto-equip prefers area and duration for melee builds and never takes off items with a super bonus or uniques. Ult cards only show up for the ultimate you picked. Plus 26 smaller fixes from the code review.",
    ],
  },
  {
    version: '0.58',
    lines: [
      "Big bug-fix pass (code review by a team of agents): a crash when a boss died from your own hit chain, portals during a boss fight, Plague and Mushin fixes, lost loot and revives after resuming, many touch fixes (backpack, shop, map preview, relic swap, double-tap confirmations), keyboard selection no longer stolen by a resting mouse, translations, fire zones from Spark no longer multiply endlessly, and smoother frames with many enemies.",
    ],
  },
  {
    version: '0.57',
    lines: [
      "Scripted maps (prototype, Expedition act 1): every fight has a plan shown on the map (Prologue, Charge, Barrage). Instead of random situations you get planned moments: swarms, charges from several sides, a tough elite, a firing line, fire raining on the ground and a short moment of calm. Tell us how it plays!",
    ],
  },
  {
    version: '0.55',
    lines: [
      "Auto-equip is smarter: it compares stats at the same item level (damage is no longer pushed out by HP late in a run), it only swaps for a clearly better new item (forged items get extra margin), it never puts on uniques or items you took off yourself, and a message tells you what was swapped.",
    ],
  },
  {
    version: '0.53',
    lines: [
      "Best gear: after every loot your best items are equipped automatically (Settings > General, on by default), and the Best gear [R] button in the backpack does it on demand. Uniques and super bonuses count extra, so they are not swapped out for small gains.",
    ],
  },
  {
    version: '0.51',
    lines: [
      "New defaults for readability: your own attacks are dimmed and the camera is set to far (if you never changed these settings). In the late game you can hide your attacks completely in Settings > Readability: they still work.",
    ],
  },
  {
    version: '0.50',
    lines: [
      "Takezo: getting hit no longer drains Rhythm while it builds. Only a hit during Flow (full bar) breaks it, then it drains to zero.",
    ],
  },
  {
    version: '0.49',
    lines: [
      "Melee and pressure: Holy Aura and Orbit Blades reach further, shooters keep a shorter distance and step closer after a volley, and from minute 3 more kamikazes, blinkers and weavers come for you (plus rings of fast enemies every minute after 4:30). Standing still with ranged weapons is riskier now.",
      "Battle trance: with 3 or more enemies right next to you the ring turns turquoise and you take 15% less damage; close kills heal you a little.",
    ],
  },
  {
    version: '0.48',
    lines: [
      "Phone and touch: the ultimate switch and skin are buttons on the hero screen, boss power has a Skip button, Pacts have Reset, a tap cancels key binding, and in the shop, backpack, Progression and cards the first tap shows the description, the second one buys or picks. Tap later map nodes to preview them.",
      "Act 1 map 2 is a bit gentler, Torment rules also show when you pick with the keyboard and the essence counter includes the Torment bonus. The close combat ring is white now. Fewer damage numbers and explosions in huge crowds, a brighter Solar Flare.",
    ],
  },
  {
    version: '0.47',
    lines: [
      "Weapon balance: melee weapons (Holy Aura, Orbit Blades, axe, katana, Holy Light, Mines) hit harder and wider, Chain Lightning is a bit weaker and homing weapons pick targets a little closer. New: hits on enemies right next to you deal +20% damage (a white ring shows it).",
    ],
  },
  {
    version: '0.46',
    lines: [
      "Torment: levels above Nightmare for experienced players. Win an Expedition on Nightmare to open Torment 1, then each win opens the next (up to 10). Press T on the map before the first fight; every level adds one rule and more essence.",
      "Clearer late game: Earthquake, Solar Flare and Death Mark show a visible area, crowds over 500 enemies skip the white hit flash and enemy bullets are capped (except bosses). After the tutorial you land in the main menu.",
    ],
  },
  {
    version: '0.45',
    lines: [
      "Every hero now has a second ultimate to choose from: press R on the hero screen. Kestra: Falcon Shot, Borgun: Earthquake, Ignara: Solar Flare, Morwen: Plague, Vesper: Death Mark, Aurel: Bastion of Light, Takezo: Mushin. Your Progress upgrades and cards for the ultimate work with both.",
      "After a boss you gain at most 3 levels at once from the collected crystals (it used to be up to 27 level ups in a row).",
    ],
  },
  {
    version: '0.44',
    lines: [
      "After a boss the most important choices come first (relic, boss power, cards), then level ups, loot last. A counter in the corner shows how many rewards are left, and level ups in a row open faster.",
      "Loot: 'Take all to backpack' puts this item and the other regular items waiting in the queue into your backpack at once (uniques and legendaries still get their own window).",
      "Readability: only enemies you can see on screen shoot, there are fewer enemy bullets at once (each hits a bit harder), your own big explosions are half transparent and your hero is always drawn on top of your attacks.",
    ],
  },
  {
    version: '0.43.5',
    lines: [
      "Fixes from the second playtest: the Easy mode offer remembers defeats after reloading, Takezo's and Aurel's ability texts are fully translated, Y closes Synergies, situations, quests and events after the quiet start come one by one, DPS shows whole numbers.",
    ],
  },
  {
    version: '0.43.3',
    lines: [
      "Takezo's Flow (full Rhythm) now lasts until you take damage instead of a few seconds.",
    ],
  },
  {
    version: '0.43.2',
    lines: [
      "The first map of an Expedition is gentler: fewer enemies dealing less damage, a shorter goal, and no situations, quests or events in the first 90 seconds.",
      "After two early defeats in a row the end screen offers Easy mode with one button. The end screen says 'Your first records!' on a hero's first run.",
      "Smaller fixes: whole numbers for HP and gold, item totals read 'now', brighter 1-3 keys on cards, the pause menu says 'Tutorial' in the tutorial, map messages no longer cover the buttons.",
    ],
  },
  {
    version: '0.43',
    lines: [
      "Takezo's Rhythm builds faster and stays until you take damage; after a hit it drains to zero.",
      "In the pause menu (Build tab) click or point at a card to see what it does.",
      "Aurel has a new Q, Spear of Light, instead of Guardians: a spear that pierces a whole line of enemies and Brands them. Your hits on Branded enemies heal you, Hallowed Ground makes the Brand last longer and Guardian gives a shield for Branded enemies nearby. Your Aurel upgrades in Progress carry over to the spear.",
      "Takezo's Two Swords now cut like a whip: long horizontal slashes to the side you face, then to the other side.",
    ],
  },
  {
    version: '0.42',
    lines: [
      "Two new weapons for every hero: Blood Sickle (crescents that jump between enemies; evolves with Fang into Reaper's Moon, which heals you a little on every hit) and Dice (random damage, sixes hit harder and Luck rolls more of them; evolves with Horseshoe into Golden Six, whose sixes explode and drop coins). Both have a second evolution too (Hawk Eye, Clover).",
      "While choosing a level up, card, boss power, relic or loot you can look at your build (C), backpack (I) and synergies (Y), or click the buttons in the bottom left. You return to the same choice.",
      "Relics: after an Expedition act boss (and every second Endless boss) pick 1 of 3 relics. They last the whole run (max 3) and each changes a rule of the game with a real price, like the Blood Chalice: elite kills and broken situations heal, but meat no longer does.",
    ],
  },
  {
    version: '0.41',
    lines: [
      "Takezo has his own secret: Ganryū (parry 15 attacks in a row without getting hit).",
      "New elite traits from the second act on: Commander (nearby enemies get faster and stronger), Splitting (breaks into three on death), Bannerman (plants a banner: enemies inside heal, you take more damage) and Phasing (vanishes for a moment, your shots pass through, then reappears closer).",
      "Takezo: his swords reach further (larger area).",
    ],
  },
  {
    version: '0.40',
    lines: [
      "Readability: enemy bullets are drawn above your hits and explosions, and the new automatic setting for your attacks dims them (and damage numbers) when many enemy bullets are close to you.",
      "Expedition survival maps also end once you defeat as many enemies as a kill map asks for, so strong builds finish them faster.",
      "Long boss fights: after 90 seconds a boss weakens and takes more and more damage (up to double).",
      "Heroes: Ignara +10 max HP, Borgun +15% damage, Takezo +8% damage.",
    ],
  },
  {
    version: '0.39',
    lines: [
      "Situations: every minute or so enemies arrive in a formation that asks for a specific answer: a shield wall with shooters behind it, crossfire from four sides, a kamikaze swarm, a ritual of summoners, and one per biome (a stampede, attackers from below, a desert ambush, a mirror dance). A 2-second warning shows where they come from.",
      "Break a formation for a handful of gold; kill both ritual summoners within 20 seconds for an elite chest.",
    ],
  },
  {
    version: '0.38',
    lines: [
      "Expedition maps can be weak to an element (+50% damage from it) or resist one (-50%, its statuses blocked, more loot). The map panel shows your build's element mix from the last map, so you can pick a route that suits it.",
      "Elite maps and ambushes show their elite traits in advance (one trait in act 1, two later).",
      "Automatic quality: when frames get slow, the world is drawn at a lower resolution until the game runs smoothly again.",
    ],
  },
  {
    version: '0.37',
    lines: [
      "New Expedition nodes: Ambush (survive while rings of enemies close in, the last ones with elites), Hunt (kill the biome miniboss and its escort before it escapes, for a boss chest) and Vault (an arena with wardens and treasure).",
      "Balance: elite maps drop a chest from every second elite, dungeons give half the modifier reward, survival maps are shorter and act bosses are tougher.",
      "Fixed a rare softlock where enemies stopped appearing after a boss was pushed out by a full crowd.",
    ],
  },
  {
    version: '0.36',
    lines: [
      "Enemy toughness rewards strong builds: enemies grow with your level and follow your damage only gently, so a much stronger build clears noticeably faster. Fewer damage sponges, steadier difficulty, smaller crowds.",
    ],
  },
  {
    version: '0.35',
    lines: [
      "Enemy damage no longer grows with how strong your build is: it depends on depth and on time spent at that depth, gently in the first minutes.",
      "Expedition map: point at any later node (or press R/X once the act has started) to preview it and highlight every path to it. Maps with a bonus show a green +.",
      "Camps and shrines now offer two bonuses to choose from instead of a random one. Dungeons do not use up camp bonuses.",
      "Difficulty is set before the first node of each act and stays for the whole act. Every lane can now reach a camp or shop before the boss.",
    ],
  },
  {
    version: '0.34',
    lines: [
      "Every weapon type has its own sound (arrows, knives, fire, souls, lightning, beams, blades and more), with slight pitch variations so repeated hits don't sound the same.",
      "Music: its own theme for the menu, every biome (scale, tempo, rhythm, instruments) and a boss theme. Important sounds (boss, evolution, level up, chest) briefly lower the music, and a voice limit keeps crowds from drowning them out.",
    ],
  },
  {
    version: '0.33',
    lines: [
      "Bosses: a third attack in every phase (12 new attacks) and clearer warnings: the attack name appears above the boss, with an aiming line, a ring around the boss or a closing circle under you.",
      "More power: critical hits crack, flash and show '!' (double crits '!!'), evolutions and fusions pause the game for a moment with a fanfare, elite kills and Lucky finds stand out, kill streaks call out Rampage, Massacre, Carnage and Annihilation.",
      "Run summary: a new Highlights tab with the best weapon, peak DPS, biggest hit, longest combo and best kill streak, plus the hero records you broke.",
    ],
  },
  {
    version: '0.32',
    lines: [
      "New hero Takezo, a swordsman with two swords inspired by Miyamoto Musashi. Q Helm Splitter: an overhead strike into a spot in front of you. E Thousand Cuts: slashes in a cone, more of them with attack speed. R Iai: dash, sheathe, and everything on the path is cut.",
      "Takezo's Rhythm: every hit stacks attack speed, it fades out of combat and Iai spends it for a stronger cut. Passive Mikiri: a chance to parry hits and projectiles that grows with your level (parried projectiles fly back). Unlock: win an Expedition with Borgun or Vesper.",
      "Polish: English names inside Polish texts are translated too.",
    ],
  },
  {
    version: '0.31',
    lines: [
      "Every passive now evolves at least two weapons: 20 new weapon evolutions, each a variant of the weapon's evolution with its own profile (homing, splitting, bursting, more or heavier attacks). With several passives you choose the evolution.",
      "Passive evolutions: a passive at max level evolves once you evolved a weapon with it (gold star icon, extra bonus).",
      "New passives: Ember (elemental power) and Whetstone (critical damage).",
      "Level up cards, the build view and the Arsenal show what each passive evolves. New Evolution book in the main menu: all weapon, passive and ability evolutions, fusions, qualities and augments, and how to get them.",
    ],
  },
  {
    version: '0.30',
    lines: [
      "New enemies in every biome, each with its own attack and a warning before it: Boar (charge line), Thornling (seeds into marked circles), Bog Toad (leaps, landing shadow), Drowner (hides under the mud, ripples), Salamander (flame cone), Scorpion (sniper line), Splitter (splits in two) and Reflection (slices across your path).",
      "Biome minibosses with their own attacks: Boar King, Toad Matriarch, Sand Tyrant, Shattered Knight and Void Prism. One appears on every Expedition elite map and from time to time in Endless. They drop an elite chest.",
      "All new enemies and minibosses have Bestiary entries.",
      "Expedition camp (Rest) also gives a random bonus for the next fight: damage, attack speed, HP, experience and gold, or speed.",
      "Glows, shadows and the vignette are gone for a cleaner picture (the Effects option was removed). Icons were straightened and centered.",
      "Fixed: four item icons lost in 0.29.3 (ring, greaves, band, charm) no longer stop the game.",
    ],
  },
  {
    version: '0.29',
    lines: [
      'Text size option (Settings, Readability): Large shows descriptions at full size; long texts scroll (mouse wheel, drag, PageUp / PageDown, right stick).',
      'Reduce flashing option and a photosensitivity warning on first launch.',
      'Change your keys in Settings, General, Controls. Ability keys in the HUD and tutorial follow your choice.',
      'Gamepad: map difficulty on LB / RB, forge options with up / down and RB, RT opens weapons and passives.',
      'Expedition map: clicking a node only selects it. Start with Travel or Enter.',
    ],
  },
  {
    version: '0.28',
    lines: [
      'New players start with a short interactive tutorial (skip it in the pause menu, replay it in Settings).',
      'Gradual unlocks: new players begin with the Expedition and two heroes. Bosses, acts and wins unlock the Anvil, heroes, Endless, Pacts and harder map difficulties.',
      'Your current save keeps everything unlocked.',
      'Collection tabs appear once they have something in them.',
    ],
  },
  {
    version: '0.27',
    lines: [
      'Two modes stay: Expedition and Endless. Hardcore, Training, Quick run, Boss rush and the Daily challenge are gone.',
      'Progression now works in Endless too, and Endless gives essence based on how long you survive.',
      'The Void also opens in Endless (Pact 5+ or 20 minutes). Ascetic and Flawless moved to Expedition and Endless.',
      'The Wayfarer achievement (finish act 1 of an Expedition) replaces the Daily one.',
      'Polish translation now works both ways.',
    ],
  },
];

/** Czy pokazać nowości: zapis z wcześniejszej wersji, w której gracz ich nie widział (nowa gra: od razu oznaczone). */
export function pendingNews(app: App): boolean {
  const s = app.save;
  if (!s.seenVersion) { s.seenVersion = VERSION_KEY; app.persist(); return false; }
  return s.seenVersion !== VERSION_KEY && NOTES.some((n) => newer(n.version, s.seenVersion));
}

/** Okno nowości: lewa krawędź, szerokość i pierwszy wiersz. */
const X = 40, WIN_W = W - 80, TOP = 52;
/** Wysokość nowości jednej wersji: nagłówek i punkty. */
const height = (n: { lines: string[] }) => 20 + n.lines.reduce((h, l) => h + wrapText(l, WIN_W - 34).length * 11 + 3, 0);

/**
 * Ekran „What's new” po aktualizacji: raz, dalej dowolnym klawiszem, przyciskiem albo dotknięciem. Dwie wersje na jednej stronie,
 * jeśli się mieszczą, inaczej starsza na drugiej (aktualizacja o dwie wersje nie gubi zmian z pierwszej).
 */
export class WhatsNewScreen implements Screen {
  private t = 0;
  /** Pierwsza wersja na bieżącej stronie. */
  private from = 0;
  private readonly notes: { version: string; lines: string[] }[];

  constructor(private readonly app: App) {
    this.notes = NOTES.filter((n) => newer(n.version, app.save.seenVersion)).slice(0, 2);
  }

  update(dt: number): void {
    this.t += dt;
    // Krótka blokada, żeby klawisz wciśnięty jeszcze przed ekranem go nie zamknął.
    if (this.t < 0.3 || !this.app.input.anyPressed()) return;
    const next = this.from + this.page().length;
    if (next < this.notes.length) { this.from = next; this.t = 0; sfx.play('select'); return; }
    this.app.save.seenVersion = VERSION_KEY;
    this.app.persist();
    sfx.play('select');
    this.app.go(new MainMenu(this.app));
  }

  /** Wersje na bieżącej stronie: pierwsza zawsze, następna, jeśli zmieści się cała. */
  private page(): { version: string; lines: string[] }[] {
    const rest = this.notes.slice(this.from);
    return rest.length > 1 && TOP + height(rest[0]) + height(rest[1]) <= H - 38 ? rest : rest.slice(0, 1);
  }

  render(): void {
    const r = this.app.r, g = r.g;
    r.clear(C.black);
    titleBar(r, "What's new", 12);
    panel(r, X, 42, WIN_W, H - 76);
    let y = TOP;
    for (const n of this.page()) {
      drawText(g, `Version ${n.version}`, X + 12, y, C.gold);
      y += 14;
      for (const l of n.lines) {
        wrapText(l, WIN_W - 34).forEach((line, i) => {
          if (i === 0) drawText(g, '-', X + 14, y, C.gold);
          drawText(g, line, X + 22, y, C.white);
          y += 11;
        });
        y += 3;
      }
      y += 6;
    }
    if (this.t > 0.3) drawText(g, 'Press any key or tap to continue', W / 2, H - 24, C.lavender, { align: 'center', scale: smallS() });
  }
}
