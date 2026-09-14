/**
 * generate-icons.cjs
 *
 * Renders the ResQBite favicon.svg faithfully into PNG at four sizes.
 * Source of truth: frontend/public/favicon.svg (the exact logo used on the website).
 *
 * Uses only Node.js built-ins (zlib, Buffer, Math).
 * No external image/canvas dependencies required.
 *
 * SVG source is 200×200 viewBox. Every element is reproduced here at
 * the proportional scale for the target canvas size.
 *
 * For the maskable icon, the design is centered with ~10% safe-zone padding
 * on all sides (per the maskable icon spec) while preserving the full logo.
 */

"use strict";

const fs   = require("fs");
const path = require("path");
const zlib = require("zlib");

// ─── Colour helpers ───────────────────────────────────────────────────────────

function hex(h) {
  h = h.replace("#", "");
  return [parseInt(h.slice(0,2),16), parseInt(h.slice(2,4),16), parseInt(h.slice(4,6),16)];
}

// All colours from favicon.svg
const C = {
  white:       hex("#ffffff"),
  green:       hex("#2D6A3F"),
  greenLight:  hex("#3A7D50"),
  terra:       hex("#C56B4B"),
  terraRim:    hex("#D4795A"),
  terraDark:   hex("#A64D45"),
  terraFruit:  hex("#B85C3C"),
  fruitShine:  hex("#E07A5F"),
  gold:        hex("#C9973A"),
  goldDark:    hex("#B8862E"),
};

// ─── PNG encoder (pure Node) ──────────────────────────────────────────────────

let _crc;
function crcTable() {
  if (_crc) return _crc;
  _crc = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    _crc[n] = c;
  }
  return _crc;
}
function crc32(buf) {
  const t = crcTable();
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = (c >>> 8) ^ t[(c ^ buf[i]) & 0xff];
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const tb = Buffer.from(type, "ascii");
  const lb = Buffer.alloc(4); lb.writeUInt32BE(data.length, 0);
  const cb = Buffer.alloc(4); cb.writeUInt32BE(crc32(Buffer.concat([tb, data])), 0);
  return Buffer.concat([lb, tb, data, cb]);
}
function buildPng(pixels, w, h) {
  const sig  = Buffer.from([137,80,78,71,13,10,26,10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w,0); ihdr.writeUInt32BE(h,4);
  ihdr[8]=8; ihdr[9]=6; // RGBA
  const rows = [];
  for (let y = 0; y < h; y++) {
    rows.push(0); // filter None
    for (let x = 0; x < w; x++) {
      const i = (y*w+x)*4;
      rows.push(pixels[i], pixels[i+1], pixels[i+2], pixels[i+3]);
    }
  }
  const idat = zlib.deflateSync(Buffer.from(rows), { level: 9 });
  return Buffer.concat([sig, pngChunk("IHDR",ihdr), pngChunk("IDAT",idat), pngChunk("IEND",Buffer.alloc(0))]);
}

// ─── Pixel canvas ─────────────────────────────────────────────────────────────

function makeCanvas(w, h) {
  const p = new Uint8Array(w * h * 4); // all transparent
  return p;
}

function setPixel(p, w, x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= w || y >= w) return;
  const i = (y*w+x)*4;
  if (a >= 255) {
    p[i]=r; p[i+1]=g; p[i+2]=b; p[i+3]=255;
  } else {
    // alpha blend over existing
    const sa = a/255, da = p[i+3]/255;
    const oa = sa + da*(1-sa);
    if (oa < 0.0001) return;
    p[i]   = Math.round((r*sa + p[i]  *da*(1-sa))/oa);
    p[i+1] = Math.round((g*sa + p[i+1]*da*(1-sa))/oa);
    p[i+2] = Math.round((b*sa + p[i+2]*da*(1-sa))/oa);
    p[i+3] = Math.round(oa*255);
  }
}

// ─── Drawing primitives ───────────────────────────────────────────────────────

/**
 * Fill a rectangle, clipped to canvas.
 */
function fillRect(p, sz, x0, y0, w, h, rgb) {
  for (let y = Math.max(0,Math.floor(y0)); y < Math.min(sz, Math.ceil(y0+h)); y++)
    for (let x = Math.max(0,Math.floor(x0)); x < Math.min(sz, Math.ceil(x0+w)); x++)
      setPixel(p, sz, x, y, rgb[0], rgb[1], rgb[2], 255);
}

/**
 * Fill a rounded rectangle.
 * x0,y0,w,h,r are in canvas-pixel space.
 */
function fillRoundedRect(p, sz, x0, y0, w, h, r, rgb, alpha) {
  alpha = alpha === undefined ? 255 : alpha;
  const x1 = x0+w, y1 = y0+h;
  for (let y = Math.max(0, Math.floor(y0)); y < Math.min(sz, Math.ceil(y1)); y++) {
    for (let x = Math.max(0, Math.floor(x0)); x < Math.min(sz, Math.ceil(x1)); x++) {
      let inside = true;
      // top-left corner
      if (x < x0+r && y < y0+r) {
        const dx=x-(x0+r), dy=y-(y0+r);
        inside = dx*dx+dy*dy <= r*r;
      } else if (x >= x1-r && y < y0+r) {
        const dx=x-(x1-r), dy=y-(y0+r);
        inside = dx*dx+dy*dy <= r*r;
      } else if (x < x0+r && y >= y1-r) {
        const dx=x-(x0+r), dy=y-(y1-r);
        inside = dx*dx+dy*dy <= r*r;
      } else if (x >= x1-r && y >= y1-r) {
        const dx=x-(x1-r), dy=y-(y1-r);
        inside = dx*dx+dy*dy <= r*r;
      }
      if (inside) setPixel(p, sz, x, y, rgb[0], rgb[1], rgb[2], alpha);
    }
  }
}

/**
 * Fill a circle.
 */
function fillCircle(p, sz, cx, cy, r, rgb, alpha) {
  alpha = alpha === undefined ? 255 : alpha;
  const r2 = r*r;
  for (let y = Math.max(0, Math.floor(cy-r)); y < Math.min(sz, Math.ceil(cy+r)); y++) {
    for (let x = Math.max(0, Math.floor(cx-r)); x < Math.min(sz, Math.ceil(cx+r)); x++) {
      const dx=x-cx, dy=y-cy;
      if (dx*dx+dy*dy <= r2) setPixel(p, sz, x, y, rgb[0], rgb[1], rgb[2], alpha);
    }
  }
}

/**
 * Fill an ellipse.
 */
function fillEllipse(p, sz, cx, cy, rx, ry, rgb, alpha) {
  alpha = alpha === undefined ? 255 : alpha;
  for (let y = Math.max(0, Math.floor(cy-ry)); y < Math.min(sz, Math.ceil(cy+ry)); y++) {
    for (let x = Math.max(0, Math.floor(cx-rx)); x < Math.min(sz, Math.ceil(cx+rx)); x++) {
      const dx=(x-cx)/rx, dy=(y-cy)/ry;
      if (dx*dx+dy*dy <= 1) setPixel(p, sz, x, y, rgb[0], rgb[1], rgb[2], alpha);
    }
  }
}

/**
 * Draw a stroked line from (x0,y0) to (x1,y1) with given width.
 */
function strokeLine(p, sz, x0, y0, x1, y1, lw, rgb, alpha) {
  alpha = alpha === undefined ? 255 : alpha;
  const dx = x1-x0, dy = y1-y0;
  const len = Math.sqrt(dx*dx+dy*dy);
  if (len < 0.001) return;
  const steps = Math.ceil(len * 2);
  const hw = lw/2;
  for (let i = 0; i <= steps; i++) {
    const t = i/steps;
    const cx = x0 + dx*t, cy = y0 + dy*t;
    fillCircle(p, sz, cx, cy, hw, rgb, alpha);
  }
}

/**
 * Stroke a cubic bezier curve from P0 to P3 via P1, P2.
 * nSteps controls resolution.
 */
function strokeCubicBezier(p, sz, p0, p1, p2, p3, lw, rgb, alpha, nSteps) {
  alpha = alpha === undefined ? 255 : alpha;
  nSteps = nSteps || 200;
  const hw = lw/2;
  let px = p0[0], py = p0[1];
  for (let i = 1; i <= nSteps; i++) {
    const t = i/nSteps;
    const mt = 1-t;
    const nx = mt*mt*mt*p0[0] + 3*mt*mt*t*p1[0] + 3*mt*t*t*p2[0] + t*t*t*p3[0];
    const ny = mt*mt*mt*p0[1] + 3*mt*mt*t*p1[1] + 3*mt*t*t*p2[1] + t*t*t*p3[1];
    strokeLine(p, sz, px, py, nx, ny, lw, rgb, alpha);
    px=nx; py=ny;
  }
}

/**
 * Stroke a quadratic bezier from P0 to P2 via P1.
 */
function strokeQuadBezier(p, sz, p0, p1, p2, lw, rgb, alpha, nSteps) {
  alpha = alpha === undefined ? 255 : alpha;
  nSteps = nSteps || 200;
  let px = p0[0], py = p0[1];
  for (let i = 1; i <= nSteps; i++) {
    const t = i/nSteps;
    const mt = 1-t;
    const nx = mt*mt*p0[0] + 2*mt*t*p1[0] + t*t*p2[0];
    const ny = mt*mt*p0[1] + 2*mt*t*p1[1] + t*t*p2[1];
    strokeLine(p, sz, px, py, nx, ny, lw, rgb, alpha);
    px=nx; py=ny;
  }
}

/**
 * Fill the bowl body: a quadratic bezier triangle shape.
 * SVG path: M 55 108 Q 55 148, 100 152 Q 145 148, 145 108 Z
 * Filled by scanline between the two quad bezier sides + straight top.
 */
function fillBowlBody(p, sz, s, rgb) {
  // Scale a point from 200-space to sz-space
  const sc = (v) => v * s;

  // Top edge: straight line from (55,108) to (145,108)
  const topY = sc(108);
  const leftX  = sc(55);
  const rightX = sc(145);
  // Left bezier: (55,108) Q (55,148) (100,152)
  // Right bezier: (145,108) Q (145,148) (100,152)
  // Bottom point: (100,152)

  const nSteps = 300;
  // For each y scanline in the filled region, find left and right x
  const minY = Math.floor(topY);
  const maxY = Math.ceil(sc(152));

  for (let py = minY; py <= maxY; py++) {
    // Find x on left bezier at this y
    let lx = null, rx = null;
    for (let i = 0; i <= nSteps; i++) {
      const t = i/nSteps;
      const mt = 1-t;
      // left bezier: p0=(55,108), p1=(55,148), p2=(100,152)
      const bx = mt*mt*sc(55) + 2*mt*t*sc(55) + t*t*sc(100);
      const by = mt*mt*sc(108) + 2*mt*t*sc(148) + t*t*sc(152);
      if (Math.abs(by - py) < 1.0) { lx = bx; break; }
    }
    for (let i = 0; i <= nSteps; i++) {
      const t = i/nSteps;
      const mt = 1-t;
      // right bezier: p0=(145,108), p1=(145,148), p2=(100,152)
      const bx = mt*mt*sc(145) + 2*mt*t*sc(145) + t*t*sc(100);
      const by = mt*mt*sc(108) + 2*mt*t*sc(148) + t*t*sc(152);
      if (Math.abs(by - py) < 1.0) { rx = bx; break; }
    }
    if (lx === null) lx = leftX;
    if (rx === null) rx = rightX;
    if (py <= topY) { lx = leftX; rx = rightX; }
    for (let px = Math.max(0,Math.floor(lx)); px <= Math.min(sz-1,Math.ceil(rx)); px++) {
      setPixel(p, sz, px, py, rgb[0], rgb[1], rgb[2], 255);
    }
  }
}

/**
 * Fill the large leaf: M 30 190 C 10 140, 20 80, 80 70 C 60 110, 50 155, 30 190 Z
 * Two cubic beziers forming a closed leaf shape.
 */
function fillLargeLeaf(p, sz, s, rgb) {
  // We rasterise by drawing very thick bezier strokes to fill,
  // combined with a flood approach using horizontal scanlines.
  // For a cleaner result we'll rasterise both bezier edges and fill between them.

  const nSteps = 400;
  // Bezier 1 (outer): P0=(30,190) P1=(10,140) P2=(20,80) P3=(80,70)
  // Bezier 2 (inner): P0=(80,70) P1=(60,110) P2=(50,155) P3=(30,190)

  const sc = v => v * s;

  // Sample both beziers
  const outer = [], inner = [];
  for (let i = 0; i <= nSteps; i++) {
    const t = i/nSteps, mt = 1-t;
    outer.push([
      mt*mt*mt*sc(30) + 3*mt*mt*t*sc(10) + 3*mt*t*t*sc(20) + t*t*t*sc(80),
      mt*mt*mt*sc(190) + 3*mt*mt*t*sc(140) + 3*mt*t*t*sc(80) + t*t*t*sc(70),
    ]);
    inner.push([
      mt*mt*mt*sc(80) + 3*mt*mt*t*sc(60) + 3*mt*t*t*sc(50) + t*t*t*sc(30),
      mt*mt*mt*sc(70) + 3*mt*mt*t*sc(110) + 3*mt*t*t*sc(155) + t*t*t*sc(190),
    ]);
  }

  // Build polygon points: outer forward + inner forward
  const poly = [...outer, ...inner];

  // Fill polygon using scanline
  const minY = Math.floor(Math.min(...poly.map(pt=>pt[1])));
  const maxY = Math.ceil(Math.max(...poly.map(pt=>pt[1])));

  for (let py = minY; py <= maxY; py++) {
    const xs = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i+1) % poly.length];
      if ((a[1] <= py && b[1] > py) || (b[1] <= py && a[1] > py)) {
        const t = (py - a[1]) / (b[1] - a[1]);
        xs.push(a[0] + t*(b[0]-a[0]));
      }
    }
    xs.sort((a,b)=>a-b);
    for (let j = 0; j < xs.length-1; j+=2) {
      for (let px = Math.max(0,Math.floor(xs[j])); px <= Math.min(sz-1,Math.ceil(xs[j+1])); px++) {
        setPixel(p, sz, px, py, rgb[0], rgb[1], rgb[2], 255);
      }
    }
  }
}

/**
 * Fill the small leaf: M 155 30 C 175 20, 185 50, 165 65 C 155 50, 152 38, 155 30 Z
 */
function fillSmallLeaf(p, sz, s, rgb) {
  const sc = v => v * s;
  const nSteps = 200;
  const bezier1 = [], bezier2 = [];
  // Bezier 1: (155,30) C (175,20) (185,50) (165,65)
  for (let i = 0; i <= nSteps; i++) {
    const t=i/nSteps, mt=1-t;
    bezier1.push([
      mt*mt*mt*sc(155)+3*mt*mt*t*sc(175)+3*mt*t*t*sc(185)+t*t*t*sc(165),
      mt*mt*mt*sc(30)+3*mt*mt*t*sc(20)+3*mt*t*t*sc(50)+t*t*t*sc(65),
    ]);
  }
  // Bezier 2: (165,65) C (155,50) (152,38) (155,30)
  for (let i = 0; i <= nSteps; i++) {
    const t=i/nSteps, mt=1-t;
    bezier2.push([
      mt*mt*mt*sc(165)+3*mt*mt*t*sc(155)+3*mt*t*t*sc(152)+t*t*t*sc(155),
      mt*mt*mt*sc(65)+3*mt*mt*t*sc(50)+3*mt*t*t*sc(38)+t*t*t*sc(30),
    ]);
  }
  const poly = [...bezier1, ...bezier2];
  const minY = Math.floor(Math.min(...poly.map(pt=>pt[1])));
  const maxY = Math.ceil(Math.max(...poly.map(pt=>pt[1])));
  for (let py = minY; py <= maxY; py++) {
    const xs = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i+1) % poly.length];
      if ((a[1] <= py && b[1] > py) || (b[1] <= py && a[1] > py)) {
        const t=(py-a[1])/(b[1]-a[1]);
        xs.push(a[0]+t*(b[0]-a[0]));
      }
    }
    xs.sort((a,b)=>a-b);
    for (let j = 0; j < xs.length-1; j+=2) {
      for (let px = Math.max(0,Math.floor(xs[j])); px <= Math.min(sz-1,Math.ceil(xs[j+1])); px++) {
        setPixel(p, sz, px, py, rgb[0], rgb[1], rgb[2], 255);
      }
    }
  }
}

/**
 * Stroke an arc defined in SVG arc notation.
 * SVG: M 100 10 A 90 90 0 0 1 190 100 A 90 90 0 0 1 155 170
 * Two arcs on a circle of radius 90 centred at (100,100):
 *   Arc 1: from angle -90° to 0°
 *   Arc 2: from angle 0° to ~37° (endpoint (155,170))
 */
function strokeSvgArc(p, sz, s, lw, rgb) {
  // Circle centre (100,100), radius 90, in SVG space
  // Arc from (100,10) → (190,100) → (155,170)
  // Angles: (100,10) is -90°, (190,100) is 0°, (155,170) is atan2(70,55)
  const sc = v => v * s;
  const cx = sc(100), cy = sc(100), r = sc(90);
  const startAngle = -Math.PI/2;          // point (100,10)
  const midAngle   = 0;                    // point (190,100)
  const endAngle   = Math.atan2(sc(170)-cy, sc(155)-cx); // ~38.7°

  const hw = lw/2;
  // Draw two arc segments
  const segments = [
    [startAngle, midAngle],
    [midAngle, endAngle],
  ];
  for (const [a0, a1] of segments) {
    const steps = Math.ceil(Math.abs(a1-a0) * r * 2);
    let prevX = cx + r*Math.cos(a0), prevY = cy + r*Math.sin(a0);
    for (let i = 1; i <= steps; i++) {
      const a = a0 + (a1-a0)*i/steps;
      const nx = cx + r*Math.cos(a), ny = cy + r*Math.sin(a);
      strokeLine(p, sz, prevX, prevY, nx, ny, lw, rgb);
      prevX=nx; prevY=ny;
    }
  }
}

// ─── Main render: the exact favicon.svg artwork ───────────────────────────────

/**
 * Render the ResQBite favicon.svg at target canvas size `sz`.
 * `s` = sz/200  (the scale factor from SVG viewBox to pixel space)
 *
 * For maskable icons, the content is scaled down to 80% and centred,
 * with the remaining 20% filled with white (matching the SVG background)
 * to provide safe-zone padding.
 */
function renderFavicon(sz, maskable) {
  const pixels = makeCanvas(sz, sz);

  // Scale factor: SVG is 200×200
  const svgSize = 200;
  let s, offsetX, offsetY;

  if (maskable) {
    // Scale content to 80% of canvas to respect safe zone (10% padding each side)
    s = (sz * 0.80) / svgSize;
    offsetX = sz * 0.10;
    offsetY = sz * 0.10;
  } else {
    s = sz / svgSize;
    offsetX = 0;
    offsetY = 0;
  }

  // Helper: scale + offset a coordinate
  const sc  = v => v * s + offsetX;   // x
  const scy = v => v * s + offsetY;   // y
  const sr  = v => v * s;             // radius / size (no offset)

  // ── 1. White background with rounded corners (rx=32 in 200-space) ──────────
  if (maskable) {
    // For maskable: fill entire canvas white first, then draw logo in centre
    for (let i = 0; i < pixels.length; i+=4) {
      pixels[i]=255; pixels[i+1]=255; pixels[i+2]=255; pixels[i+3]=255;
    }
    fillRoundedRect(pixels, sz, offsetX, offsetY, sr(200), sr(200), sr(32), C.white);
  } else {
    fillRoundedRect(pixels, sz, 0, 0, sz, sz, sr(32), C.white);
  }

  // ── 2. Outer green arc: M 100 10 A 90 90 0 0 1 190 100 A 90 90 0 0 1 155 170
  // Stroke width 14 in 200-space
  {
    const cx = sc(100), cy = scy(100), r = sr(90);
    const startAngle = -Math.PI/2;
    const midAngle   = 0;
    const endAngle   = Math.atan2(scy(170)-cy, sc(155)-cx);
    const lw = sr(14);
    const segs = [[startAngle, midAngle], [midAngle, endAngle]];
    for (const [a0, a1] of segs) {
      const steps = Math.max(60, Math.ceil(Math.abs(a1-a0) * r * 3));
      let prevX = cx+r*Math.cos(a0), prevY = cy+r*Math.sin(a0);
      for (let i = 1; i <= steps; i++) {
        const a = a0+(a1-a0)*i/steps;
        const nx = cx+r*Math.cos(a), ny = cy+r*Math.sin(a);
        strokeLine(pixels, sz, prevX, prevY, nx, ny, lw, C.green);
        prevX=nx; prevY=ny;
      }
    }
  }

  // ── 3. Large leaf (bottom-left) ─────────────────────────────────────────────
  // M 30 190 C 10 140, 20 80, 80 70 C 60 110, 50 155, 30 190 Z
  {
    const nSteps = 500;
    const outer = [], inner = [];
    for (let i = 0; i <= nSteps; i++) {
      const t=i/nSteps, mt=1-t;
      outer.push([
        mt*mt*mt*sc(30)+3*mt*mt*t*sc(10)+3*mt*t*t*sc(20)+t*t*t*sc(80),
        mt*mt*mt*scy(190)+3*mt*mt*t*scy(140)+3*mt*t*t*scy(80)+t*t*t*scy(70),
      ]);
      inner.push([
        mt*mt*mt*sc(80)+3*mt*mt*t*sc(60)+3*mt*t*t*sc(50)+t*t*t*sc(30),
        mt*mt*mt*scy(70)+3*mt*mt*t*scy(110)+3*mt*t*t*scy(155)+t*t*t*scy(190),
      ]);
    }
    const poly = [...outer, ...inner];
    const minY = Math.floor(Math.min(...poly.map(pt=>pt[1])));
    const maxY = Math.ceil(Math.max(...poly.map(pt=>pt[1])));
    for (let py = minY; py <= maxY; py++) {
      const xs = [];
      for (let i = 0; i < poly.length; i++) {
        const a=poly[i], b=poly[(i+1)%poly.length];
        if ((a[1]<=py&&b[1]>py)||(b[1]<=py&&a[1]>py)) {
          xs.push(a[0]+(py-a[1])/(b[1]-a[1])*(b[0]-a[0]));
        }
      }
      xs.sort((a,b)=>a-b);
      for (let j=0;j<xs.length-1;j+=2)
        for (let px=Math.max(0,Math.floor(xs[j]));px<=Math.min(sz-1,Math.ceil(xs[j+1]));px++)
          setPixel(pixels,sz,px,py,C.green[0],C.green[1],C.green[2],255);
    }
    // Leaf vein: M 30 190 C 50 150, 65 110, 80 70  stroke #ffffff width 2.5
    strokeCubicBezier(pixels,sz,
      [sc(30),scy(190)],[sc(50),scy(150)],[sc(65),scy(110)],[sc(80),scy(70)],
      sr(2.5), C.white, 255, 200);
  }

  // ── 4. Small leaf (top-right) ───────────────────────────────────────────────
  // M 155 30 C 175 20, 185 50, 165 65 C 155 50, 152 38, 155 30 Z
  {
    const nSteps = 200;
    const b1=[], b2=[];
    for (let i=0;i<=nSteps;i++) {
      const t=i/nSteps,mt=1-t;
      b1.push([mt*mt*mt*sc(155)+3*mt*mt*t*sc(175)+3*mt*t*t*sc(185)+t*t*t*sc(165),
               mt*mt*mt*scy(30)+3*mt*mt*t*scy(20)+3*mt*t*t*scy(50)+t*t*t*scy(65)]);
      b2.push([mt*mt*mt*sc(165)+3*mt*mt*t*sc(155)+3*mt*t*t*sc(152)+t*t*t*sc(155),
               mt*mt*mt*scy(65)+3*mt*mt*t*scy(50)+3*mt*t*t*scy(38)+t*t*t*scy(30)]);
    }
    const poly=[...b1,...b2];
    const minY=Math.floor(Math.min(...poly.map(pt=>pt[1])));
    const maxY=Math.ceil(Math.max(...poly.map(pt=>pt[1])));
    for (let py=minY;py<=maxY;py++) {
      const xs=[];
      for (let i=0;i<poly.length;i++) {
        const a=poly[i],b=poly[(i+1)%poly.length];
        if ((a[1]<=py&&b[1]>py)||(b[1]<=py&&a[1]>py))
          xs.push(a[0]+(py-a[1])/(b[1]-a[1])*(b[0]-a[0]));
      }
      xs.sort((a,b)=>a-b);
      for (let j=0;j<xs.length-1;j+=2)
        for (let px=Math.max(0,Math.floor(xs[j]));px<=Math.min(sz-1,Math.ceil(xs[j+1]));px++)
          setPixel(pixels,sz,px,py,C.green[0],C.green[1],C.green[2],255);
    }
  }

  // ── 5. Bowl body: M 55 108 Q 55 148, 100 152 Q 145 148, 145 108 Z ──────────
  {
    const nSteps = 400;
    const topY = scy(108);
    const left=[], right=[];
    for (let i=0;i<=nSteps;i++) {
      const t=i/nSteps,mt=1-t;
      // left curve: (55,108) Q (55,148) (100,152)
      left.push([mt*mt*sc(55)+2*mt*t*sc(55)+t*t*sc(100),
                 mt*mt*scy(108)+2*mt*t*scy(148)+t*t*scy(152)]);
      // right curve: (145,108) Q (145,148) (100,152)
      right.push([mt*mt*sc(145)+2*mt*t*sc(145)+t*t*sc(100),
                  mt*mt*scy(108)+2*mt*t*scy(148)+t*t*scy(152)]);
    }
    // Top edge: straight from (55,108) to (145,108)
    const poly = [[sc(55),topY], ...left.slice(1), ...[...right].reverse().slice(1), [sc(145),topY]];
    const minY=Math.floor(Math.min(...poly.map(pt=>pt[1])));
    const maxY=Math.ceil(Math.max(...poly.map(pt=>pt[1])));
    for (let py=minY;py<=maxY;py++) {
      const xs=[];
      for (let i=0;i<poly.length;i++) {
        const a=poly[i],b=poly[(i+1)%poly.length];
        if ((a[1]<=py&&b[1]>py)||(b[1]<=py&&a[1]>py))
          xs.push(a[0]+(py-a[1])/(b[1]-a[1])*(b[0]-a[0]));
      }
      xs.sort((a,b)=>a-b);
      for (let j=0;j<xs.length-1;j+=2)
        for (let px=Math.max(0,Math.floor(xs[j]));px<=Math.min(sz-1,Math.ceil(xs[j+1]));px++)
          setPixel(pixels,sz,px,py,C.terra[0],C.terra[1],C.terra[2],255);
    }
  }

  // ── 6. Bowl rim ellipse: cx=100 cy=108 rx=45 ry=10  fill #D4795A ───────────
  fillEllipse(pixels,sz, sc(100),scy(108), sr(45),sr(10), C.terraRim);

  // ── 7. Bowl inner shadow: M 62 115 Q 100 122, 138 115  stroke #A64D45 w=2 ──
  strokeQuadBezier(pixels,sz,
    [sc(62),scy(115)],[sc(100),scy(122)],[sc(138),scy(115)],
    sr(2), C.terraDark, 255, 150);

  // ── 8. Broccoli (left) ──────────────────────────────────────────────────────
  // <circle cx="76" cy="97" r="10" fill="#2D6A3F"/>
  fillCircle(pixels,sz, sc(76),scy(97), sr(10), C.green);
  // <circle cx="68" cy="101" r="8" fill="#2D6A3F"/>
  fillCircle(pixels,sz, sc(68),scy(101), sr(8), C.green);
  // <circle cx="84" cy="100" r="7" fill="#3A7D50"/>
  fillCircle(pixels,sz, sc(84),scy(100), sr(7), C.greenLight);
  // stem: <rect x="74" y="105" width="4" height="6" rx="2" fill="#2D6A3F"/>
  fillRoundedRect(pixels,sz, sc(74),scy(105), sr(4),sr(6), sr(2), C.green);

  // ── 9. Tomato / fruit (right) ────────────────────────────────────────────────
  // <circle cx="124" cy="99" r="11" fill="#C56B4B"/>
  fillCircle(pixels,sz, sc(124),scy(99), sr(11), C.terra);
  // <circle cx="124" cy="99" r="11" fill="#B85C3C" opacity="0.5"/>
  fillCircle(pixels,sz, sc(124),scy(99), sr(11), C.terraFruit, 128);
  // shine: <circle cx="120" cy="95" r="3.5" fill="#E07A5F" opacity="0.7"/>
  fillCircle(pixels,sz, sc(120),scy(95), sr(3.5), C.fruitShine, 178);
  // stem: M 124 88 C 122 84, 126 82, 127 86  stroke #2D6A3F w=2.5
  strokeCubicBezier(pixels,sz,
    [sc(124),scy(88)],[sc(122),scy(84)],[sc(126),scy(82)],[sc(127),scy(86)],
    sr(2.5), C.green, 255, 60);

  // ── 10. Grain / seed dots (centre) ──────────────────────────────────────────
  // <circle cx="100" cy="96" r="3.5" fill="#C9973A"/>
  fillCircle(pixels,sz, sc(100),scy(96), sr(3.5), C.gold);
  // <circle cx="107" cy="100" r="3" fill="#C9973A"/>
  fillCircle(pixels,sz, sc(107),scy(100), sr(3), C.gold);
  // <circle cx="93" cy="100" r="3" fill="#C9973A"/>
  fillCircle(pixels,sz, sc(93),scy(100), sr(3), C.gold);
  // <circle cx="101" cy="104" r="2.5" fill="#B8862E"/>
  fillCircle(pixels,sz, sc(101),scy(104), sr(2.5), C.goldDark);

  // ── 11. Steam wisps ─────────────────────────────────────────────────────────
  // M 93 78 C 90 70, 96 63, 93 55  stroke #C9973A w=4 opacity=0.85
  strokeCubicBezier(pixels,sz,
    [sc(93),scy(78)],[sc(90),scy(70)],[sc(96),scy(63)],[sc(93),scy(55)],
    sr(4), C.gold, Math.round(0.85*255), 120);
  // M 107 75 C 104 67, 110 60, 107 52  stroke #C9973A w=3.5 opacity=0.75
  strokeCubicBezier(pixels,sz,
    [sc(107),scy(75)],[sc(104),scy(67)],[sc(110),scy(60)],[sc(107),scy(52)],
    sr(3.5), C.gold, Math.round(0.75*255), 120);

  return pixels;
}

// ─── Generate and write all four icon files ───────────────────────────────────

const outDir = path.resolve(__dirname, "../public");

const icons = [
  { size: 192, name: "pwa-192x192.png",          maskable: false },
  { size: 512, name: "pwa-512x512.png",           maskable: false },
  { size: 512, name: "pwa-512x512-maskable.png",  maskable: true  },
  { size: 180, name: "apple-touch-icon.png",      maskable: false },
];

for (const { size, name, maskable } of icons) {
  const pixels = renderFavicon(size, maskable);
  const buf    = buildPng(pixels, size, size);
  fs.writeFileSync(path.join(outDir, name), buf);
  console.log(`✓  ${name}  (${size}×${size}, ${buf.length} bytes)`);
}

console.log("\nAll icons written to public/ — source: favicon.svg artwork");
