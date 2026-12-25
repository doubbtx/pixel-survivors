/**
 * Ikony gry z grafiki proceduralnej: bohaterka (Kestra) na kobaltowym tle z komiksowymi promieniami, w pikselowym powiększeniu.
 * Zapisuje public/icon-512.png, icon-192.png, apple-touch-icon.png (180) i favicon-32.png (Vite kopiuje public/ do dist).
 *
 *   npm run dev            (w drugim terminalu)
 *   node scripts/icons.cjs [url]
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const url = process.argv[2] ?? 'http://localhost:5173/';
const out = path.join(__dirname, '..', 'public');
const SIZES = [['icon-512.png', 512], ['icon-192.png', 192], ['apple-touch-icon.png', 180], ['favicon-32.png', 32]];

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto(url);
  await p.waitForTimeout(1200);
  fs.mkdirSync(out, { recursive: true });
  for (const [name, size] of SIZES) {
    const data = await p.evaluate(async (size) => {
      const m = await import('/src/gfx/sprites.ts');
      const { PAL, C } = await import('/src/core/palette.ts');
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = false;
      // Tło: zaokrąglony kwadrat i promienie w dwóch odcieniach kobaltu (kolory interfejsu), na dole trawa z konturem.
      const rad = size * 0.18;
      g.beginPath();
      g.roundRect(0, 0, size, size, rad);
      g.clip();
      g.fillStyle = PAL[C.slate];
      g.fillRect(0, 0, size, size);
      g.fillStyle = PAL[C.navy];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, d = Math.PI / 24;
        g.beginPath();
        g.moveTo(size / 2, size * 0.52);
        g.lineTo(size / 2 + Math.cos(a - d) * size, size * 0.52 + Math.sin(a - d) * size);
        g.lineTo(size / 2 + Math.cos(a + d) * size, size * 0.52 + Math.sin(a + d) * size);
        g.fill();
      }
      g.fillStyle = PAL[C.green];
      g.strokeStyle = PAL[C.black];
      g.lineWidth = size * 0.02;
      g.beginPath();
      g.ellipse(size / 2, size * 1.12, size * 0.8, size * 0.34, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      // Ziemia: ciemna elipsa cienia pod stopami.
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.beginPath();
      g.ellipse(size / 2, size * 0.86, size * 0.26, size * 0.05, 0, 0, Math.PI * 2);
      g.fill();
      // Bohaterka w całości, wyśrodkowana, możliwie duża (favicon: tylko głowa i tułów).
      const s = m.getSprite('kestra@0');
      const small = size < 64;
      const k = small ? size / (s.w * 0.62) : (size * 0.78) / s.h;
      const w = s.w * k, h = s.h * k;
      g.drawImage(s.img, (size - w) / 2, small ? size * 0.04 : size * 0.88 - h, w, h);
      // Ramka w kolorze złota.
      g.lineWidth = Math.max(1, size * 0.02);
      g.strokeStyle = PAL[C.gold];
      g.beginPath();
      g.roundRect(g.lineWidth / 2, g.lineWidth / 2, size - g.lineWidth, size - g.lineWidth, rad);
      g.stroke();
      return c.toDataURL('image/png');
    }, size);
    fs.writeFileSync(path.join(out, name), Buffer.from(data.split(',')[1], 'base64'));
    console.log(name, size);
  }
  await b.close();
})();
