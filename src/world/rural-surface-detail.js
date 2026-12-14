// Study-local material detail. World X/Z UVs use tileM, so the closed road,
// its pull-offs and the roadside keep the same scale and phase. The colour
// textures encode linear multipliers as sRGB; meanLinear is measured from the
// encoded bytes so callers can preserve the original material's average tone.
import * as THREE from 'three';
import { mulberry32 } from '../core/rng.js';
import { fbm, normalDataTexture, roughDataTexture, makeTexture } from './proc/textures.js';

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const wrap = (v, n) => ((v % n) + n) % n;
const srgb = (v) => v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055;
const linear = (v) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;

// Wrapped, antialiased strokes. Used as sparse detail in the texture, never as
// another road mesh or a moving screen-space effect.
function stroke(field, size, ax, ay, bx, by, width, value) {
  const dx = bx - ax, dy = by - ay, lenSq = dx * dx + dy * dy;
  const minX = Math.floor(Math.min(ax, bx) - width - 1), maxX = Math.ceil(Math.max(ax, bx) + width + 1);
  const minY = Math.floor(Math.min(ay, by) - width - 1), maxY = Math.ceil(Math.max(ay, by) + width + 1);
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const t = lenSq ? clamp(((x - ax) * dx + (y - ay) * dy) / lenSq) : 0;
    const distance = Math.hypot(x - ax - t * dx, y - ay - t * dy);
    const coverage = clamp(width + .65 - distance);
    if (coverage) {
      const i = wrap(y, size) * size + wrap(x, size);
      field[i] = Math.max(field[i], coverage * value);
    }
  }
}

function asphaltFields() {
  const size = 512, count = size * size;
  const aggregate = fbm(size, 0x7a51a, { octaves: 2, baseCells: 74 });
  const fine = fbm(size, 0x7a51b, { octaves: 2, baseCells: 190 });
  const repair = fbm(size, 0x7a51c, { octaves: 3, baseCells: 8 });
  const wear = fbm(size, 0x7a51d, { octaves: 2, baseCells: 19 });
  const cracks = new Float32Array(count), rng = mulberry32(0x7a51e);
  // A few interrupted 0.5–2 m fractures per 8 m tile. Fine and irregular,
  // rather than a repeated paving grid or oversized black tire tracks.
  for (let c = 0; c < 7; c++) {
    let x = rng() * size, y = rng() * size, angle = rng() * Math.PI * 2;
    const segments = 4 + Math.floor(rng() * 6);
    for (let j = 0; j < segments; j++) {
      angle += (rng() - .5) * .9;
      const length = 5 + rng() * 11, nx = x + Math.cos(angle) * length, ny = y + Math.sin(angle) * length;
      if (rng() > .14) stroke(cracks, size, x, y, nx, ny, .28, .5 + rng() * .35);
      x = nx; y = ny;
    }
  }
  const height = new Float32Array(count), rough = new Float32Array(count), rgb = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    // Isolated, slightly rough-edged repairs give decimetre-scale optical
    // flow. No broad shiny noise fields: the surface must still read as dry.
    const patch = clamp((repair[i] - .70 + (aggregate[i] - .5) * .07) / .12);
    const tone = .72 + (fine[i] - .5) * .19 + (aggregate[i] - .5) * .12
      + (wear[i] - .5) * .045 - patch * .115 - cracks[i] * .17;
    rgb.set([tone, tone, tone], i * 3);
    height[i] = aggregate[i] * .46 + fine[i] * .30 - cracks[i] * .09;
    rough[i] = clamp(.91 + (fine[i] - .5) * .09 - patch * .055 + cracks[i] * .025, .75, 1);
  }
  return { size, tileM: 8, rgb, height, rough, normalStrength: 1.35 };
}

function gravelFields() {
  const size = 256, count = size * size, cells = 57, cellPx = size / cells;
  const fine = fbm(size, 0x6a4e1, { octaves: 2, baseCells: 95 });
  const ground = fbm(size, 0x6a4e2, { octaves: 3, baseCells: 11 });
  const rng = mulberry32(0x6a4e3), sites = [];
  for (let i = 0; i < cells * cells; i++) sites.push({ x: .15 + rng() * .7, y: .15 + rng() * .7, tone: rng() });
  const height = new Float32Array(count), rough = new Float32Array(count), rgb = new Float32Array(count * 3);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const gx = x / cellPx, gy = y / cellPx, cx = Math.floor(gx), cy = Math.floor(gy);
    let first = Infinity, second = Infinity, tone = .5;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const site = sites[wrap(cy + oy, cells) * cells + wrap(cx + ox, cells)];
      const distance = Math.hypot(gx - cx - ox - site.x, gy - cy - oy - site.y);
      if (distance < first) { second = first; first = distance; tone = site.tone; }
      else if (distance < second) second = distance;
    }
    const i = y * size + x, joint = 1 - clamp((second - first) / .20);
    const face = .73 + (tone - .5) * .23 + (fine[i] - .5) * .10 + (ground[i] - .5) * .06 - joint * .13;
    // The base material supplies the gravel colour; this mild variation
    // stays neutral enough to preserve its existing warm roadside tone.
    rgb.set([face, face, face], i * 3);
    height[i] = .40 + (tone - .5) * .12 - joint * .24 + fine[i] * .13;
    rough[i] = clamp(.94 + (fine[i] - .5) * .075 - joint * .025, .8, 1);
  }
  return { size, tileM: 4, rgb, height, rough, normalStrength: 1.1 };
}

function grassFields() {
  const size = 256, count = size * size;
  const clump = fbm(size, 0x9a455, { octaves: 3, baseCells: 12 });
  const grit = fbm(size, 0x9a456, { octaves: 2, baseCells: 85 });
  const soil = fbm(size, 0x9a457, { octaves: 3, baseCells: 7 });
  const tufts = new Float32Array(count), rng = mulberry32(0x9a458);
  for (let n = 0; n < 1100; n++) {
    const x = rng() * size, y = rng() * size, angle = rng() * Math.PI * 2;
    for (let blade = -1; blade <= 1; blade++) {
      const a = angle + blade * .5, length = 1.5 + rng() * 3.5;
      stroke(tufts, size, x, y, x + Math.cos(a) * length, y + Math.sin(a) * length, .18, .3 + rng() * .7);
    }
  }
  const height = new Float32Array(count), rough = new Float32Array(count), rgb = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const bare = clamp((soil[i] - .64) / .25);
    const tone = .73 + (clump[i] - .5) * .18 + (grit[i] - .5) * .07 - bare * .095 + tufts[i] * .075;
    rgb.set([tone, tone, tone], i * 3);
    height[i] = clump[i] * .28 + grit[i] * .12 + tufts[i] * .20 - bare * .05;
    rough[i] = clamp(.96 + (grit[i] - .5) * .05 - bare * .035, .85, 1);
  }
  return { size, tileM: 6, rgb, height, rough, normalStrength: 1.05 };
}

function family(name, fields, anisotropy) {
  const { size, tileM, rgb, height, rough, normalStrength } = fields;
  const bytes = new Uint8Array(size * size * 4); let meanLinear = 0;
  for (let i = 0; i < size * size; i++) {
    for (let c = 0; c < 3; c++) {
      const encoded = Math.round(srgb(clamp(rgb[i * 3 + c])) * 255);
      bytes[i * 4 + c] = encoded;
      meanLinear += linear(encoded / 255);
    }
    bytes[i * 4 + 3] = 255;
  }
  meanLinear /= size * size * 3;
  const map = makeTexture(bytes, size); map.colorSpace = THREE.SRGBColorSpace;
  const normal = makeTexture(normalDataTexture(height, size, normalStrength), size);
  const roughness = makeTexture(roughDataTexture(rough, size), size);
  for (const [kind, texture] of Object.entries({ map, normal, rough: roughness })) {
    texture.name = `Rural ${name} ${kind} · ${tileM} m`;
    texture.anisotropy = anisotropy;
    texture.userData = { family: name, tileM, originalGenerated: true };
  }
  return { map, normal, rough: roughness, meanLinear, tileM };
}

/** Nine shared maps, about 6 MiB including mipmaps; no runtime image requests. */
export function createRuralSurfaceTextures({ anisotropy = 4 } = {}) {
  const strength = Number.isFinite(anisotropy) ? Math.max(1, anisotropy) : 4;
  const pool = {
    asphalt: family('asphalt', asphaltFields(), strength),
    gravel: family('gravel', gravelFields(), strength),
    grass: family('grass', grassFields(), strength),
  };
  let disposed = false;
  pool.dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const group of [pool.asphalt, pool.gravel, pool.grass]) {
      group.map.dispose(); group.normal.dispose(); group.rough.dispose();
    }
  };
  return pool;
}
