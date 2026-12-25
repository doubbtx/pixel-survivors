import type { Renderer } from '../core/renderer';
import { C } from '../core/palette';
import { drawText } from '../core/font';
import { tr } from '../core/i18n';
import { drawSprite } from '../gfx/sprites';
import { BAL } from '../data/balance';
import type { ExpeditionState, NodeKind } from '../data/expedition';
import { ROADS, leadingRoads, roadAfter, roadLevel, roadOf, roadSigns, roadToEssence, roman, type RoadDef, type RoadId } from '../data/road';
import { drawTip, hovered, inside } from './widgets';
import type { BriefLine } from './node-brief';

/** Pasek znaków pod mapą aktu (data/road.ts): cztery drogi, kropki = znaki z tego aktu, rzymska cyfra = bonus, który już działa. */

const ESSENCE = `Last act: every sign of your strongest road gives +${Math.round(BAL.road.essence * 100)}% essence if you win.`;

/** Droga pod palcem (dotyk nie ma najechania, więc opis otwiera stuknięcie). */
export const roadAt = (px: number, py: number, x: number, y: number, w: number, h: number): RoadId | null =>
  ROADS.find((_, i) => inside(px, py, x + (i * w) / ROADS.length, y, w / ROADS.length, h))?.id ?? null;

/** `open`: droga z opisem otwartym stuknięciem. */
export function drawRoadBar(r: Renderer, ex: ExpeditionState, x: number, y: number, w: number, h: number, open: RoadId | null): void {
  const g = r.g, signs = roadSigns(ex), { ids } = leadingRoads(signs), cw = w / ROADS.length;
  let over: RoadDef | null = null;
  r.roundRect(x, y, w, h, 3, C.black);
  ROADS.forEach((d, i) => {
    const cx = x + i * cw, lvl = roadLevel(ex, d.id), n = signs[d.id], lead = ids.includes(d.id), hot = hovered(cx, y, cw, h) || open === d.id;
    if (hot) over = d;
    if (lead || hot) r.roundRect(cx, y, cw, h, 3, C.slate);
    if (lead || hot) r.roundFrame(cx, y, cw, h, 3, hot ? C.white : d.color, 1);
    drawSprite(g, d.icon, cx + 8, y + h / 2, { scale: 0.8 });
    if (n > BAL.road.strong) drawText(g, `${n}`, cx + 17, y + h / 2 - 5.5, d.color);
    else for (let k = 0; k < BAL.road.strong; k++) r.circle(cx + 18 + k * 4.4, y + h / 2 + (lvl ? 3 : 0), 1.6, k < n ? d.color : C.dgray, true);
    if (lvl) drawText(g, roman(lvl), cx + 23, y, C.white, { align: 'center', scale: 0.75 });
  });
  r.roundFrame(x, y, w, h, 3, C.slate, 0.75);
  if (over) roadTip(r, ex, over, x, y, w, h);
}

function roadTip(r: Renderer, ex: ExpeditionState, d: RoadDef, x: number, y: number, w: number, h: number): void {
  const lvl = roadLevel(ex, d.id), n = roadSigns(ex)[d.id];
  const lines: [string, number][] = [[`${tr('Signs from')}: ${tr(d.from)}`, C.lgray]];
  if (lvl) lines.push([`${tr('You have')}: ${tr(d.desc(lvl))}`, C.lime]);
  if (roadToEssence(ex)) lines.push([ESSENCE, C.cyan]);
  else if (lvl < BAL.road.max) lines.push([`${tr('Most signs when the act boss falls')}: ${tr(d.desc(roadAfter(ex, d.id, n)))}`, C.white]);
  // Szerokość paska: podpowiedź zasłania tylko mapę, nie listę obok.
  drawTip(r, { title: lvl ? `${tr(d.name)} ${roman(lvl)}` : d.name, col: d.color, lines }, x, y, w, h, w);
}

/** Znak węzła w opisie mapy: droga, który to już znak w akcie i co da ta droga. */
export function signOf(ex: ExpeditionState, kind: NodeKind): { road: RoadDef; line: BriefLine } | undefined {
  const road = roadOf(kind);
  if (!road) return undefined;
  const n = roadSigns(ex)[road.id] + 1;
  return { road, line: { name: `${tr(road.name)} ${n}`, desc: roadToEssence(ex) ? 'essence at the end of the run' : road.short, col: road.color } };
}
