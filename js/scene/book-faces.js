import { canvas, dataTexture, normalFromHeight, heightFromCanvas } from './procedural/maps.js';
import { seededRandom } from '../core/math.js';

/**
 * Artwork for the portfolio series: spines, covers and endpapers, drawn with
 * real typography into four aligned canvases:
 *
 *   color    what you see
 *   height   relief: cloth weave, leather grain, raised bands, and every
 *            tooled line and letter pressed slightly into the material
 *            (converted to a normal map, so the light rakes across it)
 *   surface  G = roughness, B = metalness (gold foil shines; cloth does not)
 *
 * Coordinates in the drawing helpers are centimetres from the top-left.
 */
export const SERIES = {
  W: 17,
  H: 25,
  board: 0.32,
  leather: '#33241b',
  foil: '#caa765',
  paper: '#f4eee1',
  edge: '#ece3cf',
  bands: [2.3, 5.9, 17.9, 21.6], // raised bands on the spine (cm from head)
};

const FONT = 'Literata';

export function createFace(wcm, hcm, ppc, seed = 1) {
  const w = Math.round(wcm * ppc);
  const h = Math.round(hcm * ppc);
  const color = canvas(w, h);
  const height = canvas(w, h);
  const surface = canvas(w, h);
  const ctx = color.getContext('2d');
  const hctx = height.getContext('2d');
  const sctx = surface.getContext('2d');
  hctx.fillStyle = 'rgb(128,128,128)';
  hctx.fillRect(0, 0, w, h);
  const P = (cm) => cm * ppc;
  const rand = seededRandom(seed);

  const api = {
    w: wcm,
    h: hcm,
    P,
    rand,
    ctx,
    hctx,
    sctx,

    /** Bookcloth: tight crossing threads, slightly irregular. */
    cloth(x, y, cw, ch, col, rough = 0.9) {
      ctx.fillStyle = col;
      ctx.fillRect(P(x), P(y), P(cw), P(ch));
      sctx.fillStyle = `rgb(0,${Math.round(rough * 255)},0)`;
      sctx.fillRect(P(x), P(y), P(cw), P(ch));
      const step = Math.max(2, ppc * 0.045);
      for (let yy = P(y); yy < P(y + ch); yy += step) {
        const a = (rand() - 0.5) * 0.08;
        ctx.fillStyle = a > 0 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${-a})`;
        ctx.fillRect(P(x), yy, P(cw), step / 2);
        hctx.fillStyle = 'rgba(160,160,160,0.5)';
        hctx.fillRect(P(x), yy, P(cw), step / 2);
      }
      for (let xx = P(x); xx < P(x + cw); xx += step) {
        hctx.fillStyle = 'rgba(100,100,100,0.35)';
        hctx.fillRect(xx, P(y), step / 2, P(ch));
        if (rand() > 0.6) {
          ctx.fillStyle = `rgba(0,0,0,${rand() * 0.04})`;
          ctx.fillRect(xx, P(y), step / 2, P(ch));
        }
      }
      // Dye is never perfectly even across a sheet of cloth.
      for (let i = 0; i < (cw * ch) / 30 + 3; i++) {
        const r = P(2 + rand() * 5);
        const gx = P(x + rand() * cw);
        const gy = P(y + rand() * ch);
        const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
        g.addColorStop(0, rand() > 0.5 ? 'rgba(255,240,220,0.035)' : 'rgba(0,0,0,0.05)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(gx - r, gy - r, 2 * r, 2 * r);
      }
      // Slubs.
      for (let i = 0; i < cw * ch * 1.2; i++) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
        ctx.fillRect(P(x + rand() * cw), P(y + rand() * ch), P(0.3 + rand() * 0.7), Math.max(1, step / 2));
      }
    },

    /** Goatskin: fine pebbled grain, soft tonal mottling, worn highlights. */
    leather(x, y, cw, ch, col, rough = 0.58) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(P(x), P(y), P(cw), P(ch));
      ctx.clip();
      hctx.save();
      hctx.beginPath();
      hctx.rect(P(x), P(y), P(cw), P(ch));
      hctx.clip();
      ctx.fillStyle = col;
      ctx.fillRect(P(x), P(y), P(cw), P(ch));
      sctx.fillStyle = `rgb(0,${Math.round(rough * 255)},0)`;
      sctx.fillRect(P(x), P(y), P(cw), P(ch));
      for (let i = 0; i < (cw * ch) / 6 + 6; i++) {
        const r = P(0.8 + rand() * 3);
        const gx = P(x + rand() * cw);
        const gy = P(y + rand() * ch);
        const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
        g.addColorStop(0, rand() > 0.5 ? 'rgba(255,225,190,0.06)' : 'rgba(10,5,0,0.1)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(gx - r, gy - r, 2 * r, 2 * r);
      }
      const n = cw * ch * ppc * 0.9;
      for (let i = 0; i < n; i++) {
        const gx = P(x + rand() * cw);
        const gy = P(y + rand() * ch);
        const r = Math.max(0.6, ppc * (0.015 + rand() * 0.03));
        hctx.fillStyle = rand() > 0.5 ? 'rgba(175,175,175,0.6)' : 'rgba(85,85,85,0.6)';
        hctx.beginPath();
        hctx.arc(gx, gy, r, 0, Math.PI * 2);
        hctx.fill();
        if (rand() > 0.7) {
          ctx.fillStyle = 'rgba(0,0,0,0.08)';
          ctx.fillRect(gx, gy, r, r);
        }
      }
      ctx.restore();
      hctx.restore();
    },

    /** A tooled line: gold foil or blind (pressed, no colour). */
    rule(x1, y1, x2, y2, width, { foil = true, depth = 70 } = {}) {
      const draw = (c) => {
        c.lineWidth = P(width);
        c.beginPath();
        c.moveTo(P(x1), P(y1));
        c.lineTo(P(x2), P(y2));
        c.stroke();
      };
      press(draw, foil, depth);
    },

    box(x, y, bw, bh, width, opts) {
      api.rule(x, y, x + bw, y, width, opts);
      api.rule(x + bw, y, x + bw, y + bh, width, opts);
      api.rule(x + bw, y + bh, x, y + bh, width, opts);
      api.rule(x, y + bh, x, y, width, opts);
    },

    text(str, x, y, size, { foil = true, weight = 500, italic = false, track = 0.12, rotate = 0, align = 'center', depth = 60 } = {}) {
      const draw = (c) => {
        c.save();
        c.translate(P(x), P(y));
        if (rotate) c.rotate(rotate);
        c.font = `${italic ? 'italic ' : ''}${weight} ${P(size)}px ${FONT}`;
        c.textAlign = align;
        c.textBaseline = 'middle';
        if ('letterSpacing' in c) c.letterSpacing = `${P(size * track)}px`;
        c.fillText(str, 0, 0);
        c.restore();
      };
      press(draw, foil, depth, true);
    },

    dot(x, y, r, opts = {}) {
      press((c) => {
        c.beginPath();
        c.arc(P(x), P(y), P(r), 0, Math.PI * 2);
        c.fill();
      }, opts.foil ?? true, opts.depth ?? 60, true);
    },

    /** Raised band across a spine: a rounded ridge under the leather. */
    band(y, w) {
      const g = hctx.createLinearGradient(0, P(y - 0.28), 0, P(y + 0.28));
      g.addColorStop(0, 'rgba(128,128,128,0)');
      g.addColorStop(0.5, 'rgba(235,235,235,1)');
      g.addColorStop(1, 'rgba(128,128,128,0)');
      hctx.fillStyle = g;
      hctx.fillRect(0, P(y - 0.28), P(w), P(0.56));
      const c = ctx.createLinearGradient(0, P(y - 0.3), 0, P(y + 0.3));
      c.addColorStop(0, 'rgba(0,0,0,0.25)');
      c.addColorStop(0.35, 'rgba(255,235,210,0.16)');
      c.addColorStop(0.6, 'rgba(0,0,0,0.0)');
      c.addColorStop(1, 'rgba(0,0,0,0.3)');
      ctx.fillStyle = c;
      ctx.fillRect(0, P(y - 0.3), P(w), P(0.6));
    },

    /** Gentle shading: e.g. the joint groove where a cover hinges. */
    shade(x, y, sw, sh, from, to, horizontal = true) {
      const g = horizontal ? ctx.createLinearGradient(P(x), 0, P(x + sw), 0) : ctx.createLinearGradient(0, P(y), 0, P(y + sh));
      g.addColorStop(0, from);
      g.addColorStop(1, to);
      ctx.fillStyle = g;
      ctx.fillRect(P(x), P(y), P(sw), P(sh));
    },

    groove(x, y, gh, width) {
      // A pressed channel in the height map plus a soft shadow line.
      hctx.fillStyle = 'rgba(60,60,60,1)';
      hctx.fillRect(P(x - width / 2), P(y), P(width), P(gh));
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(P(x - width / 2), P(y), P(width), P(gh));
    },

    finish({ normalStrength = 2.4 } = {}) {
      const hf = heightFromCanvas(height);
      const normal = normalFromHeight(hf, w, h, normalStrength, false);
      return {
        map: dataTexture(color, { repeat: false }),
        normalMap: dataTexture(normal, { srgb: false, repeat: false }),
        surface: dataTexture(surface, { srgb: false, repeat: false }),
      };
    },
  };

  function press(draw, foil, depth, fill = false) {
    // Height: pressed in.
    hctx.save();
    hctx.fillStyle = hctx.strokeStyle = `rgb(${128 - depth},${128 - depth},${128 - depth})`;
    draw(hctx);
    hctx.restore();
    ctx.save();
    if (foil) {
      ctx.fillStyle = ctx.strokeStyle = SERIES.foil;
      draw(ctx);
      // Foil highlights a touch uneven, as hand-tooled gold is.
      ctx.globalCompositeOperation = 'source-atop';
      ctx.restore();
      sctx.save();
      sctx.fillStyle = sctx.strokeStyle = 'rgb(0,112,235)'; // satin, not mirror
      draw(sctx);
      sctx.restore();
    } else {
      ctx.fillStyle = ctx.strokeStyle = 'rgba(0,0,0,0.2)';
      draw(ctx);
      ctx.restore();
    }
    void fill;
  }

  return api;
}

/* ------------------------------------------------------------------------ */

/** Spine: espresso leather, four raised bands, coloured title label. */
export function drawSpine(design, T) {
  const { H, bands } = SERIES;
  const f = createFace(T, H, 72, design.seed);
  f.leather(0, 0, T, H, SERIES.leather, 0.72);
  // Rounded spine: darker towards both joints.
  f.shade(0, 0, T * 0.32, H, 'rgba(0,0,0,0.3)', 'rgba(0,0,0,0)');
  f.shade(T * 0.68, 0, T * 0.32, H, 'rgba(0,0,0,0)', 'rgba(0,0,0,0.32)');
  for (const y of bands) f.band(y, T);
  // Title label: a panel of coloured leather between the 2nd and 3rd band.
  const ly = bands[1] + 0.55;
  const lh = bands[2] - bands[1] - 1.1;
  f.leather(0.25, ly, T - 0.5, lh, design.cloth, 0.62);
  f.box(0.25, ly, T - 0.5, lh, 0.025, { foil: false, depth: 40 });
  f.text(design.title.toUpperCase(), T / 2, ly + lh / 2, Math.min(0.95, T * 0.34), { rotate: Math.PI / 2, track: 0.22, weight: 600 });
  // Volume numeral in the second compartment.
  f.text(design.volume, T / 2, (bands[0] + bands[1]) / 2, 0.62, { weight: 600, track: 0.08 });
  // Owner's device in the fourth compartment.
  f.text('R I', T / 2, (bands[2] + bands[3]) / 2, 0.42, { foil: false, weight: 600, track: 0.3, depth: 55 });
  // A single gilt fillet at head and tail.
  for (const y of [0.9, H - 0.9]) f.rule(0.15, y, T - 0.15, y, 0.035);
  return f.finish({ normalStrength: 3 });
}

/** Front cover: quarter leather, cloth sides, leather corners, gilt title. */
export function drawCover(design, { back = false } = {}) {
  const { W, H } = SERIES;
  const f = createFace(W, H, 52, design.seed + (back ? 7 : 3));
  const lw = 3.1; // leather from the spine onto the board
  f.cloth(0, 0, W, H, design.cloth);
  // Leather corners at the fore-edge (for a back cover the spine is on the right).
  const sx = back ? 0 : W;
  const dir = back ? 1 : -1;
  for (const cy of [0, H]) {
    const ydir = cy === 0 ? 1 : -1;
    const tri = (c) => {
      c.save();
      c.beginPath();
      c.moveTo(f.P(sx), f.P(cy));
      c.lineTo(f.P(sx + dir * 3.4), f.P(cy));
      c.lineTo(f.P(sx), f.P(cy + ydir * 3.4));
      c.closePath();
      c.clip();
    };
    for (const c of [f.ctx, f.hctx, f.sctx]) tri(c);
    f.leather(Math.min(sx, sx + dir * 3.4), Math.min(cy, cy + ydir * 3.4), 3.4, 3.4, SERIES.leather, 0.72);
    for (const c of [f.ctx, f.hctx, f.sctx]) c.restore();
    f.rule(sx + dir * 3.4, cy, sx, cy + ydir * 3.4, 0.03, { foil: false, depth: 50 });
  }
  // Leather over the spine side, with a gilt fillet where it meets the cloth.
  const lx = back ? W - lw : 0;
  f.leather(lx, 0, lw, H, SERIES.leather, 0.72);
  const fx = back ? W - lw : lw;
  f.rule(fx, 0, fx, H, 0.035, { foil: false, depth: 55 });
  // Joint: the groove the cover hinges on, right beside the spine.
  const jx = back ? W - 0.55 : 0.55;
  f.groove(jx, 0, H, 0.12);
  f.shade(back ? W - 0.9 : 0, 0, 0.9, H, back ? 'rgba(0,0,0,0)' : 'rgba(0,0,0,0.22)', back ? 'rgba(0,0,0,0.22)' : 'rgba(0,0,0,0)');

  if (!back) {
    // Blind-tooled panel on the cloth; gilt title, subtitle and volume.
    const cx = lw + (W - lw) / 2;
    f.box(lw + 1.2, 1.2, W - lw - 2.4, H - 2.4, 0.03, { foil: false, depth: 45 });
    // Only the title is gilt; everything else is stamped blind into the cloth.
    f.text(design.title.toUpperCase(), cx, H * 0.36, 1.0, { weight: 600, track: 0.26 });
    f.rule(cx - 0.9, H * 0.36 + 1.0, cx + 0.9, H * 0.36 + 1.0, 0.025, { foil: false, depth: 50 });
    f.text(design.subtitle, cx, H * 0.36 + 1.9, 0.54, { foil: false, italic: true, weight: 400, track: 0.02, depth: 55 });
    f.text(design.volume, cx, H - 3.0, 0.62, { weight: 600, track: 0.1 });
  } else {
    f.box(1.2, 1.2, W - lw - 2.4, H - 2.4, 0.03, { foil: false, depth: 45 });
  }
  return f.finish({ normalStrength: 2.2 });
}

/** Endpapers: the same printed pattern throughout the series, in each volume's colour. */
export function drawEndpaper(design, { spineRight = false } = {}) {
  const { W, H } = SERIES;
  const f = createFace(W, H, 24, design.seed + (spineRight ? 13 : 11));
  const { ctx, P } = f;
  // Turn-ins: the cover cloth (and the leather of the spine and corners) is
  // wrapped over the board edges, and the endpaper is pasted down inside it.
  // When the book lies open this border is what frames the pages.
  const ti = 1.5; // width of the turn-in, cm
  f.cloth(0, 0, W, H, design.cloth, 0.88);
  const spineX = spineRight ? W - 3.1 : 0;
  f.leather(spineX, 0, 3.1, ti, SERIES.leather, 0.72);
  f.leather(spineX, H - ti, 3.1, ti, SERIES.leather, 0.72);
  const foreX = spineRight ? 0 : W - 2.6;
  for (const cy of [0, H - 2.6]) f.leather(foreX, cy, 2.6, 2.6, SERIES.leather, 0.72);
  // The board's edge rolls over: a little darker where the cloth turns.
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = P(0.12);
  ctx.strokeRect(P(0.06), P(0.06), P(W - 0.12), P(H - 0.12));

  // The pastedown: paper laid over the turn-ins, with a faint lifted edge.
  const x0 = spineRight ? ti : 0.1;
  const x1 = spineRight ? W - 0.1 : W - ti;
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(P(x0 - 0.05), P(ti - 0.05), P(x1 - x0 + 0.1), P(H - 2 * ti + 0.1));
  ctx.fillStyle = '#efe7d6';
  ctx.fillRect(P(x0), P(ti), P(x1 - x0), P(H - 2 * ti));
  f.sctx.fillStyle = 'rgb(0,235,0)';
  f.sctx.fillRect(P(x0), P(ti), P(x1 - x0), P(H - 2 * ti));
  f.hctx.fillStyle = 'rgb(150,150,150)';
  f.hctx.fillRect(P(x0), P(ti), P(x1 - x0), P(H - 2 * ti));
  ctx.save();
  ctx.beginPath();
  ctx.rect(P(x0), P(ti), P(x1 - x0), P(H - 2 * ti));
  ctx.clip();
  ctx.strokeStyle = design.cloth;
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = P(0.03);
  // A quiet lattice of small arcs, like a printed paste paper.
  for (let y = 0.6; y < H; y += 1.2) {
    for (let x = ((y / 1.2) % 2) * 0.6 + 0.3; x < W; x += 1.2) {
      ctx.beginPath();
      ctx.arc(P(x), P(y), P(0.32), Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
  }
  ctx.restore();
  return f.finish({ normalStrength: 1.6 });
}

/**
 * Page edges: fine sheets of paper seen edge-on. `vertical` draws the sheet
 * lines as columns (for the fore-edge, whose texture runs across the
 * thickness); the head (top edge) is stained in the volume's colour.
 */
export function drawPageEdge(design, { head = false, vertical = false } = {}) {
  const f = createFace(8, 8, 32, design.seed + (head ? 21 : vertical ? 25 : 23));
  const { ctx, P } = f;
  ctx.fillStyle = head ? design.cloth : SERIES.edge;
  ctx.fillRect(0, 0, P(8), P(8));
  f.sctx.fillStyle = head ? 'rgb(0,150,0)' : 'rgb(0,235,0)';
  f.sctx.fillRect(0, 0, P(8), P(8));
  for (let i = 0; i < P(8); i += 1.6) {
    const a = head ? 0.05 + f.rand() * 0.1 : 0.04 + f.rand() * 0.1;
    ctx.fillStyle = head ? `rgba(0,0,0,${a})` : `rgba(110,90,60,${a})`;
    f.hctx.fillStyle = 'rgba(90,90,90,0.6)';
    if (vertical) {
      ctx.fillRect(i, 0, 0.8, P(8));
      f.hctx.fillRect(i, 0, 0.8, P(8));
    } else {
      ctx.fillRect(0, i, P(8), 0.8);
      f.hctx.fillRect(0, i, P(8), 0.8);
    }
  }
  const out = f.finish({ normalStrength: 1.2 });
  for (const key of ['map', 'normalMap', 'surface']) out[key].wrapS = out[key].wrapT = 1000; // RepeatWrapping
  return out;
}
