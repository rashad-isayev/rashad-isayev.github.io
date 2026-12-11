import { makeNoise } from './noise.js';
import { canvas, dataTexture } from './maps.js';

/**
 * The paper of the whole series: a warm, uncoated book wove.
 *
 * One tile is generated once and used twice: as the texture of the 3D page
 * block and as the background of the HTML pages laid on top of it, so the
 * printed page and the physical book are visibly the same sheet.
 *
 * What makes it read as paper rather than a flat colour:
 *   - formation: the faint cloudiness left by fibres settling unevenly;
 *   - fibres: short, thin, slightly curved strokes, mostly lighter or darker
 *     by only a few percent;
 *   - a very few specks, as in any real stock.
 * Everything is periodic, so the tile repeats without seams.
 */
export const PAPER = {
  color: [244, 238, 225], // #f4eee1, the CSS --paper
  size: 512, // px per tile
  cm: 14, // centimetres of paper one tile covers in the 3D book
};

let cached = null;

export function paperCanvas() {
  if (cached) return cached;
  const S = PAPER.size;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const { fbm, noise2, random } = makeNoise(4721);
  const img = ctx.createImageData(S, S);
  const [r0, g0, b0] = PAPER.color;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      // Formation (large, soft) plus a fine tooth.
      const f = fbm(x / 64, y / 64, S / 64, S / 64, 4) - 0.5;
      const tooth = noise2(x / 2.2, y / 2.2, S / 2.2, S / 2.2) - 0.5;
      const d = f * 9 + tooth * 4;
      const i = (y * S + x) * 4;
      img.data[i] = r0 + d;
      img.data[i + 1] = g0 + d * 0.97;
      img.data[i + 2] = b0 + d * 0.9;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Fibres, drawn three times with offsets so they wrap across the edges.
  const fibre = (x, y, len, ang, bend, light, alpha) => {
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        ctx.beginPath();
        const x0 = x + ox;
        const y0 = y + oy;
        const x1 = x0 + Math.cos(ang) * len;
        const y1 = y0 + Math.sin(ang) * len;
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo((x0 + x1) / 2 + bend, (y0 + y1) / 2 - bend, x1, y1);
        ctx.strokeStyle = light ? `rgba(255,252,244,${alpha})` : `rgba(120,98,66,${alpha})`;
        ctx.lineWidth = 0.55;
        ctx.stroke();
      }
    }
  };
  for (let i = 0; i < 900; i++) {
    fibre(random() * S, random() * S, 4 + random() * 14, random() * Math.PI * 2, (random() - 0.5) * 6, random() > 0.45, 0.05 + random() * 0.08);
  }
  // A few specks.
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = `rgba(70,55,38,${0.12 + random() * 0.2})`;
    ctx.beginPath();
    ctx.arc(random() * S, random() * S, 0.4 + random() * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  cached = c;
  return c;
}

/** The paper as a repeating Three.js texture, `w` × `h` centimetres per UV unit. */
export function paperTexture3D(w, h) {
  const t = dataTexture(paperCanvas(), { repeat: true });
  t.repeat.set(w / PAPER.cm, h / PAPER.cm);
  return t;
}

/**
 * Publishes the same tile to CSS as --paper-texture. The HTML pages are
 * 760 px tall for a 24 cm page, so the tile is sized to cover the same
 * 14 cm of paper there.
 */
export function publishPaperToCss(pagePxPerCm = 760 / 24.16) {
  const c = paperCanvas();
  c.toBlob((blob) => {
    if (!blob) return;
    const root = document.documentElement.style;
    root.setProperty('--paper-texture', `url(${URL.createObjectURL(blob)})`);
    root.setProperty('--paper-tile', `${Math.round(PAPER.cm * pagePxPerCm)}px`);
  }, 'image/png');
}
