import { PAL, C, type Ramp } from '../core/palette';
import { ell, poly, type Shape } from './shapes';

/** Jasność kolorów palety (0..1) i kolory pomijane przy przemalowaniu (czerń, biel, skóra). */
const LUMA = PAL.map((hex) => {
  const v = parseInt(hex.slice(1), 16);
  return Math.min(0.999, (0.3 * (v >> 16) + 0.59 * ((v >> 8) & 255) + 0.11 * (v & 255)) / 255 * 1.25);
});
/** Kolory palety jako piksele ImageData (kolejność bajtów RGBA w pamięci little-endian). */
const ABGR = PAL.map((hex) => {
  const v = parseInt(hex.slice(1), 16);
  return (0xff000000 | ((v & 255) << 16) | (v & 0xff00) | (v >> 16)) >>> 0;
});
const KEEP = new Set<number>([C.black, C.white, C.skin, C.tan, C.peach]);

/**
 * "Malarz" sprite'ów: rysuje indeksami palety na małej siatce w stylu komiksowym: płaski kolor, jeden twardy cień od dołu z prawej,
 * jasny brzeg od światła (lewa góra) i kontur tuszu. Współrzędne podaje się w jednostkach projektu (w × h), a obraz ma `res`
 * pikseli na jednostkę. Podstawą jest `cel` (część z cieniem i konturem na tym, co leży pod spodem); `sphere`, `polyShade` i `block`
 * to jego skróty dla prostych kształtów. `line` ma grubość jednostki, `stroke` 2 pikseli, `thin` i `dot` jednego piksela obrazu.
 * Kod gry odwołuje się tylko do nazw sprite'ów.
 */
export class Painter {
  private readonly d: Int16Array;
  /** Wymiary siatki obrazu (piksele). */
  private readonly fw: number;
  private readonly fh: number;
  /** Piksele obrazu na jednostkę rysunku (`out` · `k`). */
  readonly res: number;
  /** Grubość konturu tuszu dodawanego w `canvas` (piksele obrazu); 0 = bez konturu. */
  private ink = 0;

  /** `out` = piksele obrazu na piksel logiczny gry, `k` = pomniejszenie rysunku (kontur zostaje tej samej grubości). */
  constructor(readonly w: number, readonly h: number, private readonly out = 1, k = 1) {
    this.res = out * k;
    this.fw = Math.ceil(w * this.res);
    this.fh = Math.ceil(h * this.res);
    this.d = new Int16Array(this.fw * this.fh).fill(-1);
  }

  /**
   * Ikony (0.30.1): gdy rysunek jest prawie symetryczny w poziomie (różnica z lustrem ≤ `tol`), ale jego oś leży obok
   * środka płótna (np. `line`/`px` od x=8 zajmują 8..9, a `disc` jest liczony wokół 8,0), przesuwa całość o tyle pikseli
   * obrazu, żeby oś wypadła na środku. Nie przesuwa, gdy rysunek dotknąłby brzegu (obrys potrzebuje marginesu).
   */
  centerMirror(tol = 0.15): this {
    const { fw, fh, d } = this;
    let n = 0, x0 = fw, x1 = -1;
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) if (d[y * fw + x] >= 0) { n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
    if (!n) return this;
    let best = Infinity, bestSh = 0;
    for (let sh = -6; sh <= 6; sh++) {
      let mis = 0;
      for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
        const m = fw - 1 - x + sh, a = d[y * fw + x] >= 0, b = m >= 0 && m < fw && d[y * fw + m] >= 0;
        if (a !== b) mis++;
      }
      if (mis < best || (mis === best && Math.abs(sh) < Math.abs(bestSh))) { best = mis; bestSh = sh; }
    }
    // Oś lustra: (fw - 1 + sh) / 2; przesunięcie o -sh/2 (zaokrąglone do całego piksela obrazu).
    const dx = -Math.round(bestSh / 2);
    if (!dx || best / n > tol || x0 + dx < 1 || x1 + dx > fw - 2) return this;
    const src = d.slice();
    d.fill(-1);
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) if (src[y * fw + x] >= 0) d[y * fw + x + dx] = src[y * fw + x];
    return this;
  }

  /** Piksel obrazu (drobny). */
  private set(fx: number, fy: number, c: number): void {
    if (fx >= 0 && fy >= 0 && fx < this.fw && fy < this.fh) this.d[fy * this.fw + fx] = c;
  }

  private at(fx: number, fy: number): number {
    return fx >= 0 && fy >= 0 && fx < this.fw && fy < this.fh ? this.d[fy * this.fw + fx] : -1;
  }

  /** Jednostka projektu (res × res pikseli obrazu). */
  px(x: number, y: number, c: number): this {
    const fx = Math.floor(x * this.res), fy = Math.floor(y * this.res);
    for (let j = 0; j < this.res; j++) for (let i = 0; i < this.res; i++) this.set(fx + i, fy + j, c);
    return this;
  }

  /** Pojedynczy piksel obrazu w punkcie projektu (detale w stylu 32-bit; przy res 1 to samo co px). */
  dot(x: number, y: number, c: number): this {
    this.set(Math.floor(x * this.res), Math.floor(y * this.res), c);
    return this;
  }

  get(x: number, y: number): number {
    return this.at(Math.floor(x * this.res), Math.floor(y * this.res));
  }

  rect(x: number, y: number, w: number, h: number, c: number): this {
    const r = this.res;
    for (let fy = Math.floor(y * r); fy < Math.floor((y + h) * r); fy++) for (let fx = Math.floor(x * r); fx < Math.floor((x + w) * r); fx++) this.set(fx, fy, c);
    return this;
  }

  /** Plama: `dist(x, y)` w jednostkach projektu zwraca odległość znormalizowaną (≤ 1 = wnętrze); `edge` zwęża ją o połowę miękkiego brzegu. */
  soft(dist: (x: number, y: number) => number, c: number, edge = 0.3): this {
    const r = this.res;
    for (let fy = 0; fy < this.fh; fy++) for (let fx = 0; fx < this.fw; fx++) if (dist((fx + 0.5) / r, (fy + 0.5) / r) <= 1 - edge / 2) this.set(fx, fy, c);
    return this;
  }

  /**
   * Część w stylu komiksowym. Z rampy bierze trzy najjaśniejsze kolory (cień, baza, światło). `sh` = grubość cienia i `hl` = jasnego
   * brzegu w jednostkach (0 = brak), `ink` = kontur tuszu tam, gdzie część leży na czymś już narysowanym.
   */
  cel(s: Shape, ramp: Ramp, sh = 1.2, hl = 0.7, ink = true): this {
    const r = this.res, n = ramp.length, base = ramp[Math.max(0, n - 2)], dark = ramp[Math.max(0, n - 3)], light = ramp[n - 1];
    const x0 = Math.floor(s.box[0] * r) - 1, y0 = Math.floor(s.box[1] * r) - 1, w = Math.ceil(s.box[2] * r) + 2 - x0, h = Math.ceil(s.box[3] * r) + 2 - y0;
    const m = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (s.in((x + x0 + 0.5) / r, (y + y0 + 0.5) / r)) m[y * w + x] = 1;
    const at = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x] === 1;
    const sx = Math.round(sh * 0.75 * r), sy = Math.round(sh * r), hx = Math.round(hl * 0.8 * r), hy = Math.round(hl * r);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (m[y * w + x]) this.set(x + x0, y + y0, sh && !at(x + sx, y + sy) ? dark : hl && !at(x - hx, y - hy) ? light : base);
      else if (ink && this.at(x + x0, y + y0) >= 0 && (at(x + 1, y) || at(x - 1, y) || at(x, y + 1) || at(x, y - 1))) this.set(x + x0, y + y0, C.black);
    }
    return this;
  }

  /** Jednolita plama kształtu (bez cienia), domyślnie bez konturu: źrenice, wzory, usta. */
  flat(s: Shape, c: number, ink = false): this {
    return this.cel(s, [c], 0, 0, ink);
  }

  /** Część o zwykłych proporcjach cienia i konturu dla swojej wielkości (drobne detale bez konturu). */
  private auto(s: Shape, size: number, ramp: Ramp): this {
    return this.cel(s, ramp, size < 1.6 ? 0.34 : Math.min(2.4, size * 0.2), size < 2.4 ? 0.34 : Math.min(1, size * 0.09), size >= 2.6);
  }

  /** Elipsa z cieniem. `ramp` od cienia do światła. */
  sphere(cx: number, cy: number, rx: number, ry: number, ramp: Ramp): this {
    return this.auto(ell(cx, cy, rx, ry), Math.min(rx, ry) * 2, ramp);
  }

  /** Prostokąt z cieniem (metal, kamień, drewno). */
  block(x: number, y: number, w: number, h: number, ramp: Ramp): this {
    return this.auto(poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]), Math.min(w, h), ramp);
  }

  /** Linia grubości jednej jednostki, krokowana co piksel obrazu (gładsze skosy przy res > 1). */
  line(x0: number, y0: number, x1: number, y1: number, c: number): this {
    const r = this.res, n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1) * r;
    for (let i = 0; i <= n; i++) {
      const fx = Math.round((x0 + ((x1 - x0) * i) / n) * r), fy = Math.round((y0 + ((y1 - y0) * i) / n) * r);
      for (let j = 0; j < r; j++) for (let k = 0; k < r; k++) this.set(fx + k, fy + j, c);
    }
    return this;
  }

  /** Linia grubości jednego piksela obrazu (cięciwy, szwy, fałdy, krawędzie w stylu 32-bit). */
  thin(x0: number, y0: number, x1: number, y1: number, c: number): this {
    const r = this.res, n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1 / r) * r;
    for (let i = 0; i <= n; i++) this.set(Math.floor((x0 + ((x1 - x0) * i) / n) * r), Math.floor((y0 + ((y1 - y0) * i) / n) * r), c);
    return this;
  }

  /** Kropka 2×2 piksele obrazu: detal dekoracji (drobniejszy niż jednostka `px`, wyraźniejszy niż `dot`). */
  spot(x: number, y: number, c: number): this {
    const fx = Math.floor(x * this.res), fy = Math.floor(y * this.res);
    return this.dotAt(fx, fy, c).dotAt(fx + 1, fy, c).dotAt(fx, fy + 1, c).dotAt(fx + 1, fy + 1, c);
  }

  /** Linia grubości 2 pikseli obrazu (łodygi, trzciny, drzewce): środek między `line` a `thin`. */
  stroke(x0: number, y0: number, x1: number, y1: number, c: number): this {
    const r = this.res, n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1 / r) * r;
    for (let i = 0; i <= n; i++) {
      const fx = Math.floor((x0 + ((x1 - x0) * i) / n) * r), fy = Math.floor((y0 + ((y1 - y0) * i) / n) * r);
      this.dotAt(fx, fy, c).dotAt(fx + 1, fy, c).dotAt(fx, fy + 1, c).dotAt(fx + 1, fy + 1, c);
    }
    return this;
  }

  private dotAt(fx: number, fy: number, c: number): this {
    this.set(fx, fy, c);
    return this;
  }

  /** Wypełniony wielokąt (test środka piksela obrazu). */
  poly(pts: [number, number][], c: number): this {
    const r = this.res, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const left = Math.max(0, Math.floor(Math.min(...xs) * r)), right = Math.min(this.fw - 1, Math.ceil(Math.max(...xs) * r));
    for (let fy = Math.floor(Math.min(...ys) * r); fy <= Math.ceil(Math.max(...ys) * r); fy++) {
      for (let fx = left; fx <= right; fx++) {
        let inside = false;
        const px = (fx + 0.5) / r, py = (fy + 0.5) / r;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i], [xj, yj] = pts[j];
          if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
        }
        if (inside) this.set(fx, fy, c);
      }
    }
    return this;
  }

  /** Wypełniony dysk jednym kolorem. */
  disc(cx: number, cy: number, rad: number, c: number): this {
    const r = this.res;
    for (let fy = Math.floor((cy - rad) * r); fy <= Math.ceil((cy + rad) * r); fy++) {
      for (let fx = Math.floor((cx - rad) * r); fx <= Math.ceil((cx + rad) * r); fx++) if (((fx + 0.5) / r - cx) ** 2 + ((fy + 0.5) / r - cy) ** 2 <= rad * rad) this.set(fx, fy, c);
    }
    return this;
  }

  /** Pierścień o grubości `w` (jednostki projektu). */
  ring(cx: number, cy: number, rad: number, w: number, c: number): this {
    const r = this.res;
    for (let fy = Math.floor((cy - rad) * r); fy <= Math.ceil((cy + rad) * r); fy++) {
      for (let fx = Math.floor((cx - rad) * r); fx <= Math.ceil((cx + rad) * r); fx++) {
        const d = Math.hypot((fx + 0.5) / r - cx, (fy + 0.5) / r - cy);
        if (d <= rad && d > rad - w) this.set(fx, fy, c);
      }
    }
    return this;
  }

  /** Wielokąt z cieniem (tarcza, liść, kropla). */
  polyShade(pts: [number, number][], ramp: Ramp): this {
    const s = poly(pts), [x0, y0, x1, y1] = s.box;
    let area = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) area += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
    // Średnia grubość: pole przez dłuższy bok ramki (ostrza i kolce to detale, choć są długie).
    return this.auto(s, Math.min(x1 - x0, y1 - y0, (Math.abs(area) / 2 / Math.max(x1 - x0, y1 - y0)) * 1.4), ramp);
  }

  /** Obrys 1 piksel wokół rysunku (wymaga wolnego marginesu) i gruby kontur tuszu w `canvas`; `c` = barwna obwódka pocisków. */
  outline(c: number = C.black): this {
    this.ink = c === C.black ? 1 : 2;
    const src = this.d.slice(), { fw, fh } = this;
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
      if (src[y * fw + x] >= 0) continue;
      if ((x > 0 && src[y * fw + x - 1] >= 0) || (x < fw - 1 && src[y * fw + x + 1] >= 0) || (y > 0 && src[(y - 1) * fw + x] >= 0) || (y < fh - 1 && src[(y + 1) * fw + x] >= 0)) this.d[y * fw + x] = c;
    }
    return this;
  }

  /**
   * Przemalowanie (skórki bohaterów): każdy kolor poza czernią, bielą i odcieniami skóry zamienia się na kolor rampy
   * o podobnej jasności.
   */
  recolor(ramp: readonly number[]): this {
    for (let i = 0; i < this.d.length; i++) {
      const c = this.d[i];
      if (c < 0 || KEEP.has(c)) continue;
      this.d[i] = ramp[Math.min(ramp.length - 1, Math.floor(LUMA[c] * ramp.length))];
    }
    return this;
  }

  /** Zamiana wybranych kolorów na inne (odmiany wrogów): klucz = kolor, wartość = nowy kolor; reszta zostaje. */
  swap(map: Record<number, number>): this {
    for (let i = 0; i < this.d.length; i++) this.d[i] = map[this.d[i]] ?? this.d[i];
    return this;
  }

  /** Gruby kontur tuszu bez obrysu na siatce (postacie rysowane do samego brzegu płótna). */
  inkEdge(): this {
    this.ink = 2;
    return this;
  }

  /** Obraz z dodatkowym konturem tuszu grubości `T` pikseli obrazu (płótno większe o margines, środek w tym samym miejscu). */
  private inked(c: HTMLCanvasElement, T: number): HTMLCanvasElement {
    const m = this.out, w = this.fw + 2 * m, h = this.fh + 2 * m;
    c.width = w; c.height = h;
    const g = c.getContext('2d')!, img = g.createImageData(w, h), px = new Uint32Array(img.data.buffer), ink = ABGR[C.black];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = this.at(x - m, y - m);
      if (v >= 0) { px[y * w + x] = ABGR[v]; continue; }
      let near = false;
      for (let j = -T; j <= T && !near; j++) for (let i = -T; i <= T; i++) if (i * i + j * j <= T * T + 0.5 && this.at(x - m + i, y - m + j) >= 0) { near = true; break; }
      if (near) px[y * w + x] = ink;
    }
    g.putImageData(img, 0, 0);
    RES.set(c, this.out);
    return c;
  }

  /** Obraz sprite'a; `canvasRes` zwraca liczbę jego pikseli na piksel logiczny (rozmiar logiczny = obraz / canvasRes). */
  canvas(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    if (this.ink && this.out > 1) return this.inked(c, this.ink);
    c.width = this.fw;
    c.height = this.fh;
    const g = c.getContext('2d')!, img = g.createImageData(this.fw, this.fh), px = new Uint32Array(img.data.buffer);
    for (let i = 0; i < this.d.length; i++) if (this.d[i] >= 0) px[i] = ABGR[this.d[i]];
    g.putImageData(img, 0, 0);
    RES.set(c, this.out);
    return c;
  }
}

/** Rozdzielczość obrazów z Painter.canvas() (rozmiar logiczny sprite'a = obraz / res). */
const RES = new WeakMap<HTMLCanvasElement, number>();

/** Rozdzielczość grafiki świata w stylu 32-bit (piksele obrazu na jednostkę); ikony interfejsu zostają przy 1. */
export const HI = 3;
export const canvasRes = (c: HTMLCanvasElement): number => RES.get(c) ?? 1;
