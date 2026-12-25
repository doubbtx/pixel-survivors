/**
 * Kształty do rysowania części sprite'ów (`Painter.cel`): test „czy punkt jest w środku” i ramka, w jednostkach projektu.
 * Składa się je przez `join` (suma), `cut` (wycięcie) i `clip` (część wspólna).
 */
export type P2 = [number, number];
export interface Shape {
  in: (x: number, y: number) => boolean;
  /** x0, y0, x1, y1. */
  box: readonly [number, number, number, number];
}

/** Elipsa, opcjonalnie obrócona o `rot` radianów. */
export function ell(cx: number, cy: number, rx: number, ry: number, rot = 0): Shape {
  const c = Math.cos(rot), s = Math.sin(rot), mx = rot ? Math.max(rx, ry) : rx, my = rot ? Math.max(rx, ry) : ry;
  return {
    in: (x, y) => { const dx = x - cx, dy = y - cy, u = (dx * c + dy * s) / rx, v = (dy * c - dx * s) / ry; return u * u + v * v <= 1; },
    box: [cx - mx, cy - my, cx + mx, cy + my],
  };
}

/** Wielokąt o ostrych rogach. */
export function poly(q: P2[]): Shape {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of q) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return {
    in: (x, y) => {
      let r = false;
      for (let i = 0, j = q.length - 1; i < q.length; j = i++) if (q[i][1] > y !== q[j][1] > y && x < ((q[j][0] - q[i][0]) * (y - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) r = !r;
      return r;
    },
    box: [x0, y0, x1, y1],
  };
}

/** Miękki kształt przez punkty (zamknięta krzywa Catmulla-Roma). */
export function blob(q: P2[]): Shape {
  const out: P2[] = [], n = q.length;
  for (let i = 0; i < n; i++) {
    const a = q[(i + n - 1) % n], b = q[i], c = q[(i + 1) % n], d = q[(i + 2) % n];
    for (let k = 0; k < 6; k++) {
      const t = k / 6, t2 = t * t, t3 = t2 * t;
      const at = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3);
      out.push([at(0), at(1)]);
    }
  }
  return poly(out);
}

/** Kapsuła (kończyna, kij, palec) o promieniach `r0` i `r1` na końcach. */
export function cap(x0: number, y0: number, x1: number, y1: number, r0: number, r1 = r0): Shape {
  const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy || 1, m = Math.max(r0, r1);
  return {
    in: (x, y) => { const t = Math.min(1, Math.max(0, ((x - x0) * dx + (y - y0) * dy) / l)), r = r0 + (r1 - r0) * t; return (x - x0 - dx * t) ** 2 + (y - y0 - dy * t) ** 2 <= r * r; },
    box: [Math.min(x0, x1) - m, Math.min(y0, y1) - m, Math.max(x0, x1) + m, Math.max(y0, y1) + m],
  };
}

export const join = (...s: Shape[]): Shape => ({
  in: (x, y) => s.some((a) => a.in(x, y)),
  box: [Math.min(...s.map((a) => a.box[0])), Math.min(...s.map((a) => a.box[1])), Math.max(...s.map((a) => a.box[2])), Math.max(...s.map((a) => a.box[3]))],
});
export const cut = (a: Shape, b: Shape): Shape => ({ in: (x, y) => a.in(x, y) && !b.in(x, y), box: a.box });
export const clip = (a: Shape, b: Shape): Shape => ({ in: (x, y) => a.in(x, y) && b.in(x, y), box: a.box });
/** Lustro względem pionowej osi x = `ax`. */
export const mirror = (a: Shape, ax: number): Shape => ({ in: (x, y) => a.in(2 * ax - x, y), box: [2 * ax - a.box[2], a.box[1], 2 * ax - a.box[0], a.box[3]] });
