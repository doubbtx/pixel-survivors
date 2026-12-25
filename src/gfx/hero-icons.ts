import { C, RAMP } from '../core/palette';
import type { Painter } from './painter';

/**
 * Ikony 16×16 bohaterów Vesper (zabójczyni) i Aurel (kapłan): broń z ewolucją oraz umiejętności z ewolucjami.
 * Te same zasady co w gfx/icons.ts (1 px marginesu, obrys dodaje rejestr sprite'ów).
 */
const TAU = Math.PI * 2;

/** Sztylet od rękojeści (x0, y0) do czubka (x1, y1): ostrze z jasną krawędzią i ciemnym grzbietem, złoty jelec, owinięta rękojeść. */
function dagger(p: Painter, x0: number, y0: number, x1: number, y1: number, blade: number = C.lgray): void {
  const L = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / L, uy = (y1 - y0) / L, nx = -uy, ny = ux;
  const gx = x0 + ux * 3, gy = y0 + uy * 3;
  p.stroke(x0, y0, gx, gy, C.dbrown).spot(x0 + ux, y0 + uy, C.brown);
  p.line(gx, gy, x1, y1, blade).thin(gx + nx * 0.4, gy + ny * 0.4, x1, y1, C.white).thin(gx - nx * 0.6, gy - ny * 0.6, x1 - ux, y1 - uy, C.dgray);
  p.stroke(gx + nx * 1.8, gy + ny * 1.8, gx - nx * 1.8, gy - ny * 1.8, C.gold).px(x1, y1, C.white);
}

/**
 * Katana (Takezo): lekko zakrzywione ostrze z jasną krawędzią tnącą, tsuba (okrągły jelec) i owinięta rękojeść.
 * Od (x0, y0) — koniec rękojeści — do (x1, y1) — sztych. `steel`: rampa ostrza.
 */
function katana(p: Painter, x0: number, y0: number, x1: number, y1: number, steel: readonly number[] = [C.slate, C.lavender, C.lgray, C.white]): void {
  const L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L, nx = -uy, ny = ux;
  const at = (k: number, s: number): [number, number] => [x0 + ux * k + nx * s, y0 + uy * k + ny * s];
  const h = L * 0.3, curve = (k: number) => 0.5 * Math.sin(((k - h) / (L - h)) * Math.PI);
  // Ostrze: wielokąt od jelca do sztychu z lekkim łukiem.
  const top: [number, number][] = [], bot: [number, number][] = [];
  for (let k = h; k <= L - 1; k += 1) { top.push(at(k, 0.75 + curve(k))); bot.push(at(k, -0.55 + curve(k))); }
  p.polyShade([...top, at(L, curve(L) * 0.5), ...bot.reverse()], steel);
  for (let k = h + 0.5; k < L - 1.5; k += 0.5) p.dot(...at(k, 0.45 + curve(k)), steel[3]);
  // Rękojeść z owinięciem i tsuba.
  p.polyShade([at(0, 0.7), at(h - 0.6, 0.7), at(h - 0.6, -0.7), at(0, -0.7)], [C.black, C.navy, C.dblue, C.blue]);
  for (let k = 0.8; k < h - 0.8; k += 1.3) p.dot(...at(k, 0), C.lgray);
  // Tsuba: płaski jelec w poprzek ostrza.
  p.stroke(...at(h - 0.4, -1.5), ...at(h - 0.4, 1.5), C.gold).dot(...at(h - 0.4, -1.2), C.yellow);
}

/** Głowa w kapturze (Vesper) o środku (x, y) i skali `s`: `ramp` = [cień, płaszcz, światło], w czarnym wnętrzu dwoje różowych oczu. */
function hood(p: Painter, x: number, y: number, s: number, ramp: readonly number[]): void {
  const at = (pts: readonly (readonly [number, number])[]): [number, number][] => pts.map(([a, b]) => [x + a * s, y + b * s]);
  p.poly(at([[-5.6, 7], [-5, 1], [-3, -3.6], [0.6, -6], [3.4, -3.4], [5, 1], [5.6, 7]]), ramp[1]).poly(at([[-5.6, 7], [-5, 1], [-3, -3.6], [0.6, -6], [-1.4, -3], [-3, 1.4], [-3, 7]]), ramp[2]).poly(at([[3.4, -3.4], [5, 1], [5.6, 7], [3, 7], [3.6, 1.6]]), ramp[0]);
  p.poly(at([[-2.8, 1.4], [-1.4, -2], [0.8, -3], [2.8, -1.4], [3.4, 1.6], [2, 4.4], [0.4, 5.2], [-1.6, 4.2]]), C.black);
  p.poly(at([[-1.9, 0.2], [0, 1.4], [-1.5, 1.7]]), C.hotpink).poly(at([[2.8, 0.2], [0.9, 1.4], [2.4, 1.7]]), C.hotpink);
}

/** Łuk cięcia (półksiężyc) wokół (cx, cy) od kąta a0 do a1. */
function slashArc(p: Painter, cx: number, cy: number, R: number, a0: number, a1: number, c: number, edge: number = C.white): void {
  for (let a = a0; a <= a1; a += 0.05) {
    const t = (a - a0) / (a1 - a0), w = Math.sin(t * Math.PI) * 1.1;
    p.thin(cx + Math.cos(a) * (R - w), cy + Math.sin(a) * (R - w), cx + Math.cos(a) * (R + w), cy + Math.sin(a) * (R + w), c);
    p.dot(cx + Math.cos(a) * R, cy + Math.sin(a) * R, edge);
  }
}

/** Słup światła (Sąd) o środku x i wysokości od y0 do y1. */
function pillar(p: Painter, x: number, y0: number, y1: number): void {
  p.rect(x - 1, y0, 3, y1 - y0, C.yellow).line(x, y0, x, y1, C.white);
  p.rect(x - 2, y1, 5, 1, C.gold);
}

function halo(p: Painter, cx: number, cy: number, rx: number, c: number = C.yellow): void {
  for (let a = 0; a < TAU; a += 0.15) p.px(cx + Math.cos(a) * rx, cy + Math.sin(a) * rx * 0.35, c);
}

export const HERO_ICONS: Record<string, (p: Painter) => void> = {
  // ===================== bronie =====================
  ic_knives: (p) => { dagger(p, 2, 13, 9, 6); dagger(p, 6, 14, 13, 7); dagger(p, 3, 9, 9, 3); },
  ic_knives_evo: (p) => {
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + 0.4;
      dagger(p, Math.round(8 + Math.cos(a) * 2), Math.round(8 + Math.sin(a) * 2), Math.round(8 + Math.cos(a) * 7), Math.round(8 + Math.sin(a) * 7), C.lavender);
    }
    p.sphere(8, 8, 2, 2, RAMP.night).px(8, 8, C.hotpink);
  },
  // Pierścień światła: jasny środek i dwa rozchodzące się kręgi.
  ic_light: (p) => {
    p.ring(8, 8, 7, 1, C.gold).ring(8, 8, 4.6, 1, C.yellow);
    p.sphere(8, 8, 2.4, 2.4, [C.gold, C.yellow, C.cream, C.white]);
    p.px(8, 1, C.white).px(15, 8, C.white).px(8, 15, C.white).px(1, 8, C.white);
  },
  ic_light_evo: (p) => {
    p.ring(8, 8, 6.5, 1, C.gold);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; p.line(8 + Math.cos(a) * 3, 8 + Math.sin(a) * 3, 8 + Math.cos(a) * 7, 8 + Math.sin(a) * 7, k % 2 ? C.yellow : C.white); }
    p.sphere(8, 8, 2.6, 2.6, [C.orange, C.gold, C.yellow, C.white]);
  },

  // ===================== Vesper =====================
  ab_v_step: (p) => {
    // Cios z cienia: zakapturzona postać wyłania się z ciemności, sztylet już w ruchu.
    for (const [x, y, r] of [[1.8, 13.6, 1.8], [4, 15, 1.6], [13, 14.6, 1.4]] as const) p.sphere(x, y, r, r * 0.8, [C.black, C.navy, C.slate, C.slate]);
    hood(p, 6.6, 6.6, 1, [C.black, C.navy, C.plum]);
    dagger(p, 3.6, 14.4, 15.2, 7.4);
  },
  ab_v_step_evo: (p) => {
    // Widmowy cios: za zabójczynią dwa widma, które powtarzają jej cios.
    hood(p, 12.4, 5, 0.66, [C.navy, C.slate, C.dgray]);
    hood(p, 3.4, 5, 0.66, [C.navy, C.slate, C.dgray]);
    hood(p, 7.8, 7.4, 0.94, [C.black, C.navy, C.plum]);
    dagger(p, 4, 15, 15.4, 9.4, C.salmon);
  },
  ab_v_exec: (p) => {
    for (let a = -0.9; a <= 0.9; a += 0.08) p.px(5 + Math.cos(a - 0.6) * 9, 9 + Math.sin(a - 0.6) * 9, C.salmon);
    for (let a = -0.7; a <= 0.7; a += 0.1) p.px(5 + Math.cos(a - 0.6) * 7, 9 + Math.sin(a - 0.6) * 7, C.white);
    dagger(p, 2, 14, 7, 8);
    p.px(13, 12, C.red).px(12, 13, C.dred);
  },
  ab_v_exec_evo: (p) => {
    p.ring(8, 8, 6.5, 1, C.salmon).ring(8, 8, 5, 1, C.red);
    dagger(p, 4, 12, 12, 4, C.white);
    p.px(2, 3, C.red).px(13, 13, C.red);
  },
  ab_v_vanish: (p) => {
    // Zniknięcie: postać w kapturze rozpływa się w kłębach dymu, z prawej rozsypuje się na drobiny.
    hood(p, 7, 6, 1, [C.navy, C.slate, C.dgray]);
    for (const [x, y, r] of [[2.6, 11.6, 2.4], [12.4, 11.4, 2.2], [6, 13.2, 2.8], [10, 13.4, 2.6], [8, 11, 2]] as const) p.sphere(x, y, r, r * 0.86, [C.dgray, C.lavender, C.lgray, C.white]);
    for (const [x, y, s] of [[12, 3, 1.6], [13.6, 6, 1.4], [11.8, 6.8, 1], [14.6, 1.6, 1], [15, 4, 0.7], [14.4, 8.4, 0.7]] as const) p.rect(x, y, s, s, C.lavender);
  },
  ab_v_dance: (p) => {
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU - 0.3;
      dagger(p, Math.round(8 + Math.cos(a) * 2), Math.round(8 + Math.sin(a) * 2), Math.round(8 + Math.cos(a + 0.8) * 7), Math.round(8 + Math.sin(a + 0.8) * 7));
    }
    for (let a = 0; a < TAU; a += 0.3) p.px(8 + Math.cos(a) * 7, 8 + Math.sin(a) * 7, C.lavender);
  },
  ab_v_dance_evo: (p) => {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU;
      dagger(p, Math.round(8 + Math.cos(a) * 3), Math.round(8 + Math.sin(a) * 3), Math.round(8 + Math.cos(a + 0.6) * 7), Math.round(8 + Math.sin(a + 0.6) * 7), C.white);
    }
    p.sphere(8, 8, 2, 2, RAMP.purple);
  },

  // ===================== Aurel =====================
  ab_a_guard: (p) => {
    // Włócznia światła: złote drzewce po skosie, biały grot, promienie wokół grotu i romb Piętna.
    p.stroke(2, 14.5, 11, 5.5, C.dbrown).thin(2.5, 14, 11, 5.5, C.gold);
    p.poly([[10, 4], [15, 1], [12, 6]], C.white).poly([[10.5, 4.5], [14, 2], [11.8, 5.5]], C.yellow);
    p.px(15, 4, C.yellow).px(12, 0.5, C.yellow).px(15.5, 0.5, C.white);
    p.poly([[3, 4], [5, 2], [7, 4], [5, 6]], C.gold).px(5, 4, C.white);
  },
  ab_a_guard_evo: (p) => {
    // Włócznia świtu: trzy włócznie w wachlarzu ze złotą poświatą.
    halo(p, 8, 13, 6, C.gold);
    for (const [x1, y1] of [[2.5, 2], [8, 0.5], [13.5, 2]] as const) {
      p.thin(8, 14.5, x1, y1 + 2.5, C.gold);
      p.poly([[x1 - 1.2, y1 + 2.5], [x1, y1 - 0.5], [x1 + 1.2, y1 + 2.5]], C.white);
    }
    p.px(8, 10, C.yellow);
  },
  ab_a_sanct: (p) => {
    halo(p, 8, 12, 7, C.gold);
    halo(p, 8, 12, 4.5, C.yellow);
    p.rect(7, 3, 3, 8, C.yellow).rect(5, 5, 7, 2, C.yellow).px(8, 4, C.white).px(8, 6, C.white);
  },
  ab_a_sanct_evo: (p) => {
    p.polyShade([[3, 2], [13, 2], [13, 8], [8, 14.5], [3, 8]], RAMP.gold);
    p.rect(7, 4, 2, 8, C.white).rect(5, 6, 6, 2, C.white);
    halo(p, 8, 14, 6, C.yellow);
  },
  ab_a_step: (p) => {
    for (let a = 0; a < TAU; a += 0.5) p.line(10 + Math.cos(a) * 2, 7 + Math.sin(a) * 2, 10 + Math.cos(a) * 5, 7 + Math.sin(a) * 5, C.yellow);
    p.sphere(10, 7, 2, 2, [C.gold, C.yellow, C.white, C.white]);
    p.line(1, 13, 7, 9, C.cream).line(2, 14, 7, 11, C.lgray);
  },
  ab_a_judge: (p) => { pillar(p, 4, 1, 12); pillar(p, 11, 3, 14); p.px(7, 7, C.white).px(14, 5, C.yellow); },
  ab_a_judge_evo: (p) => {
    // Trzy filary symetrycznie (środek wyższy), złota belka nad nimi; wyrównanie do środka: centerMirror.
    pillar(p, 3, 3, 12); pillar(p, 8, 2, 14); pillar(p, 13, 3, 12);
    p.rect(1, 1, 15, 1, C.gold).rect(1, 1, 15, 0.34, C.yellow);
  },

  // ---------------- Takezo ----------------
  ic_katana: (p) => { katana(p, 2.5, 14, 14, 2.5); katana(p, 13.5, 14, 2, 2.5); },
  ic_katana_evo: (p) => {
    slashArc(p, 8, 8, 6.8, -2.6, -0.5, C.cyan);
    katana(p, 2.5, 14, 14, 2.5, [C.dblue, C.blue, C.cyan, C.white]); katana(p, 13.5, 14, 2, 2.5, [C.dblue, C.blue, C.cyan, C.white]);
  },
  ab_t_slam: (p) => {
    // Cios z góry: miecz pionowo w ziemię, pęknięcia i fala uderzenia.
    p.poly([[1, 13.5], [15, 13.5], [14, 15.2], [2, 15.2]], C.dbrown);
    for (const [x0, x1] of [[8, 3], [8, 13], [8, 5.5], [8, 11]] as const) p.thin(x0, 13.6, x1, 15, C.black);
    slashArc(p, 8, 13.5, 6, Math.PI + 0.3, 2 * Math.PI - 0.3, C.lgray);
    katana(p, 8, 0.5, 8, 13.4);
  },
  ab_t_slam_evo: (p) => {
    p.poly([[0.5, 13.5], [15.5, 13.5], [14.5, 15.5], [1.5, 15.5]], C.dbrown);
    for (const x1 of [1, 4, 12, 15]) p.thin(8, 13.6, x1, 15.4, C.gold);
    slashArc(p, 8, 13.5, 7.2, Math.PI + 0.2, 2 * Math.PI - 0.2, C.gold, C.yellow);
    slashArc(p, 8, 13.5, 4.5, Math.PI + 0.4, 2 * Math.PI - 0.4, C.orange, C.yellow);
    katana(p, 8, 0.5, 8, 13.4, [C.dbrown, C.orange, C.gold, C.yellow]);
  },
  ab_t_flurry: (p) => {
    // Tysiąc cięć: trzy półksiężyce cięć w stożku i miecz w środku.
    slashArc(p, 3, 8, 11, -0.75, 0.75, C.cyan);
    slashArc(p, 3, 8, 8, -0.7, 0.7, C.lgray);
    slashArc(p, 3, 8, 5, -0.6, 0.6, C.cyan);
    katana(p, 1, 10, 12, 4.5);
  },
  ab_t_flurry_evo: (p) => {
    slashArc(p, 8, 8, 7, -0.8, 0.8, C.cyan);
    slashArc(p, 8, 8, 7, Math.PI - 0.8, Math.PI + 0.8, C.cyan);
    slashArc(p, 8, 8, 4.5, -0.7, 0.7, C.white, C.cyan);
    slashArc(p, 8, 8, 4.5, Math.PI - 0.7, Math.PI + 0.7, C.white, C.cyan);
    katana(p, 3, 13, 13, 3, [C.dblue, C.blue, C.cyan, C.white]);
  },
  ab_t_step: (p) => {
    // Praca nóg: stopa w białym tabi na drewnianej gecie, nogawka hakamy i linie pędu.
    for (const [y, x] of [[5.6, 3.6], [8.4, 4.2], [11.2, 3]] as const) p.stroke(0.6, y, x, y, y === 8.4 ? C.white : C.lavender);
    p.polyShade([[5.8, 3], [10.6, 3], [10.6, 6.2], [14.4, 8.4], [15.2, 10.4], [5.4, 10.4]], [C.dgray, C.lavender, C.lgray, C.white]).thin(12.4, 8.2, 12.6, 9.8, C.dgray);
    p.polyShade([[4.4, 0.6], [12.4, 0.6], [11.4, 4.4], [5, 4.4]], RAMP.blue).thin(7, 1, 7, 4, C.navy).thin(9.6, 1, 9.4, 4, C.navy);
    p.stroke(9.4, 10.2, 12, 7.6, C.red).stroke(12, 7.6, 14.2, 10.2, C.red);
    p.polyShade([[4.6, 10.4], [15.6, 10.4], [15.6, 12.2], [4.6, 12.2]], RAMP.wood).thin(4.8, 10.6, 15.2, 10.6, C.tan).rect(6.4, 12.2, 1.8, 2.8, C.dbrown).rect(12, 12.2, 1.8, 2.8, C.dbrown);
  },
  ab_t_iai: (p) => {
    // Iai: miecz w pochwie poziomo i jedna cienka linia cięcia przez całą ikonę.
    p.polyShade([[4, 9.6], [15, 8.6], [15.3, 10], [4.2, 11.2]], [C.black, C.dred, C.red, C.salmon]);
    p.polyShade([[0.8, 10.1], [4.3, 9.7], [4.4, 11.1], [1, 11.5]], [C.black, C.navy, C.dblue, C.blue]);
    p.stroke(4.3, 8.6, 4.5, 12, C.gold).dot(4.2, 9, C.yellow);
    p.thin(0.5, 4, 15.5, 2.5, C.white).thin(0.5, 4.4, 15.5, 2.9, C.cyan);
    p.spot(12, 5.5, C.white).dot(3, 6, C.lgray);
  },
  ab_t_iai_evo: (p) => {
    p.polyShade([[4, 9.6], [15, 8.6], [15.3, 10], [4.2, 11.2]], [C.black, C.navy, C.dblue, C.cyan]);
    p.polyShade([[0.8, 10.1], [4.3, 9.7], [4.4, 11.1], [1, 11.5]], [C.black, C.navy, C.dblue, C.blue]);
    p.stroke(4.3, 8.6, 4.5, 12, C.gold).dot(4.2, 9, C.yellow);
    p.thin(0.5, 1.5, 15.5, 7, C.white).thin(0.5, 7, 15.5, 1.5, C.white).thin(0.5, 1.9, 15.5, 7.4, C.red).thin(0.5, 7.4, 15.5, 1.9, C.red);
  },
};

// ===================== R4: drugie ultimate (0.45) =====================
const ALT_ULT_ICONS: Record<string, (p: Painter) => void> = {
  ab_k_falcon: (p) => {
    // Strzał sokoła: ciężka strzała, za którą rozkładają się złote skrzydła ze światła.
    const u = Math.SQRT1_2, at = (k: number, s: number): [number, number] => [1.6 + (k + s) * u, 14.4 + (s - k) * u];
    for (const d of [-1, 1]) {
      p.poly([at(14, d * 0.6), at(12, d * 4), at(7.6, d * 7.4), at(7.6, d * 5.4), at(5, d * 6), at(5.8, d * 4), at(3.4, d * 3.6), at(6, d * 0.6)], d < 0 ? C.gold : C.orange);
      p.poly([at(13.4, d * 0.6), at(11.4, d * 3), at(8.6, d * 5), at(8.4, d * 3.4), at(6.6, d * 3.4), at(8, d * 0.6)], d < 0 ? C.yellow : C.gold);
    }
    p.poly([at(-1, -0.9), at(14, -0.9), at(14, 0.9), at(-1, 0.9)], C.brown).thin(...at(0, -0.6), ...at(14, -0.6), C.tan);
    p.poly([at(18.6, 0), at(12, -2.6), at(13.4, 0)], C.white).poly([at(18.6, 0), at(12, 2.6), at(13.4, 0)], C.lavender);
    p.poly([at(0.6, -0.8), at(-0.6, -2.4), at(2.8, -2.4), at(4.4, -0.8)], C.salmon).poly([at(0.6, 0.8), at(-0.6, 2.4), at(2.8, 2.4), at(4.4, 0.8)], C.dred);
  },
  ab_b_quake: (p) => {
    // Trzęsienie ziemi: rozdarty grunt z żarem w szczelinie, wyrzucone głazy i łuki fali.
    for (const [r, c] of [[5.4, C.gold], [7.4, C.tan]] as const) for (let a = Math.PI * 1.12; a < Math.PI * 1.88; a += 0.05) p.spot(8 + Math.cos(a) * r, 8.4 + Math.sin(a) * r, c);
    p.poly([[5, 8], [11, 8], [9.8, 12], [9.4, 15.4], [6.6, 15.4], [6.6, 12]], C.rust).poly([[6.2, 8], [9.8, 8], [8.8, 11.6], [8.6, 15.4], [7.4, 15.4], [7.6, 11.6]], C.gold);
    p.polyShade([[0.6, 9.6], [5.2, 6.6], [6.8, 9.4], [5.8, 11.8], [7.2, 15.4], [0.6, 15.4]], RAMP.wood).polyShade([[15.4, 9], [11, 6], [9.2, 9], [10.4, 11.8], [8.8, 15.4], [15.4, 15.4]], RAMP.wood);
    p.stroke(0.8, 9.4, 5, 6.7, C.green).stroke(11.2, 6.2, 15.2, 8.9, C.green).thin(2.4, 10.4, 3.4, 13.4, C.ddbrown).thin(13, 9.6, 12.4, 13, C.ddbrown);
    for (const [x, y, w] of [[8, 5.6, 1.5], [4.4, 4.2, 1], [11.6, 3.8, 1.1]] as const) p.polyShade([[x - w, y + w * 0.5], [x - w * 0.5, y - w], [x + w * 0.7, y - w * 0.8], [x + w, y + w * 0.7]], RAMP.wood);
  },
  ab_i_flare: (p) => {
    // Rozbłysk słońca: jasne słońce z promieniami.
    for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; p.thin(8 + Math.cos(a) * 4, 8 + Math.sin(a) * 4, 8 + Math.cos(a) * 7.5, 8 + Math.sin(a) * 7.5, k % 2 ? C.orange : C.yellow); }
    p.sphere(8, 8, 4, 4, [C.orange, C.gold, C.yellow, C.white]);
  },
  ab_m_plague: (p) => {
    // Zaraza: zielona chmura z czaszką.
    p.sphere(5, 9, 4, 3.5, RAMP.green).sphere(11, 9, 4, 3.5, RAMP.green).sphere(8, 6, 4.5, 4, RAMP.green);
    p.sphere(8, 9, 2.6, 2.4, RAMP.bone).px(7, 9, C.black).px(9, 9, C.black).px(8, 11, C.dgray);
    p.px(2, 3, C.lime).px(14, 2, C.lime).px(13, 14, C.lime);
  },
  ab_v_mark: (p) => {
    // Znak śmierci: czaszka przekreślona dwoma czerwonymi cięciami.
    p.sphere(8, 7.4, 5.4, 5.2, RAMP.bone).polyShade([[4.8, 10.6], [11.2, 10.6], [10.6, 14.4], [5.4, 14.4]], RAMP.bone);
    p.poly([[4, 7], [7, 7.8], [6.6, 10], [4.4, 9.6]], C.black).poly([[12, 7], [9, 7.8], [9.4, 10], [11.6, 9.6]], C.black).poly([[8, 10], [8.8, 11.6], [7.2, 11.6]], C.black);
    for (const x of [6.4, 8, 9.6]) p.thin(x, 12.8, x, 14.2, C.lavender);
    for (const d of [-1, 1]) p.poly([[8 + d * 6.6, 1.8], [8 + d * 0.8, 8.8], [8 - d * 6.4, 14.2], [8 - d * 0.8, 7.2]], C.red).thin(8 + d * 6.2, 2.2, 8 - d * 6, 13.8, C.salmon);
  },
  ab_a_bastion: (p) => {
    // Bastion światła: świetlista kopuła nad tarczą, wrogie pociski rozpryskują się na niej.
    halo(p, 8, 12.8, 6.8, C.gold);
    for (const [r, c] of [[7, C.gold], [6.5, C.yellow], [6, C.cream]] as const) for (let a = Math.PI; a <= TAU; a += 0.04) p.spot(8 + Math.cos(a) * r, 12.6 + Math.sin(a) * r * 1.34, c);
    p.thin(4, 7.4, 6, 5, C.white).thin(3.4, 9, 4, 7.4, C.white);
    p.polyShade([[4.8, 6.6], [11.2, 6.6], [11.2, 10], [8, 14], [4.8, 10]], RAMP.bone).rect(7.4, 7.2, 1.2, 5.4, C.gold).rect(5.6, 8.4, 4.8, 1.2, C.gold);
    for (const [x, y, d] of [[1.6, 3.4, 1], [14.4, 3.4, -1]] as const) p.sphere(x, y, 1.3, 1.3, RAMP.red).dot(x + d * 1.8, y + 1.4, C.white).dot(x + d * 2.2, y - 0.4, C.gold).dot(x + d * 0.4, y + 2.4, C.gold);
  },
  ab_t_mushin: (p) => {
    // Mushin: ensō, krąg jednym pociągnięciem pędzla (grubość gaśnie), i spokojnie uniesiona katana.
    for (let t = 0; t < 1; t += 0.012) { const a = 0.9 + t * 5.5; p.disc(8 + Math.cos(a) * 6.2, 8 + Math.sin(a) * 6.2, 1.5 - t * 1.1, t < 0.35 ? C.cyan : t < 0.75 ? C.lgray : C.lavender); }
    katana(p, 3.6, 13.4, 13.2, 2.8);
  },
};
for (const [id, fn] of Object.entries(ALT_ULT_ICONS)) {
  HERO_ICONS[id] = fn;
  // Ewolucja: ta sama ikona ze złotą gwiazdką w rogu.
  HERO_ICONS[`${id}_evo`] = (p) => { fn(p); p.disc(13, 3, 2.6, C.black); p.poly([[13, 0.4], [13.8, 2.2], [15.6, 3], [13.8, 3.8], [13, 5.6], [12.2, 3.8], [10.4, 3], [12.2, 2.2]], C.gold).px(13, 3, C.white); };
}
