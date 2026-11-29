import type { Unit } from '../combat';
import { drawHeroGothic } from './heroes';
import { drawCreatureGothic } from './creatures';
import {
  drawPainted,
  drawPaintedPose,
  hasAttackArt,
  hasPaintedArt,
  loadUnitArtManifest,
  paintedMotion,
  withAlpha,
} from './painted';
import type { PaintedMotion } from './painted';

export interface UnitLight { accent: string; ground: string }

/* ------------------------------ finish pass ------------------------------ */

interface UidCache {
  canvas: HTMLCanvasElement;
  mask: HTMLCanvasElement;
  rim: HTMLCanvasElement;
  shadow: HTMLCanvasElement;
  key: string;
  k: number;
}

interface PoseCache {
  canvas: HTMLCanvasElement;
  shadow: HTMLCanvasElement;
  flash: HTMLCanvasElement;
  key: string;
  k: number;
}

interface UnitPoseCache {
  idle?: PoseCache;
  attack?: PoseCache;
}

const cache = new Map<number, UidCache>();
const poseCache = new Map<number, UnitPoseCache>();
let poseMask: HTMLCanvasElement | null = null;
let poseRim: HTMLCanvasElement | null = null;
let manifestRequested = false;

/* A single 128x128 grain tile, built once from a seeded LCG. The values stay
 * close to neutral grey so the overlay only breaks up the flat fills. */
let grainCanvas: HTMLCanvasElement | null = null;
const patternCache = new WeakMap<CanvasRenderingContext2D, CanvasPattern>();

function grain(): HTMLCanvasElement {
  if (grainCanvas) return grainCanvas;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  if (!g) return c;
  const img = g.createImageData(128, 128);
  let seed = 0x9e3779b9;
  for (let i = 0; i < img.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const v = 112 + (seed % 33);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  grainCanvas = c;
  return c;
}

function grainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  let p = patternCache.get(ctx);
  if (!p) {
    p = ctx.createPattern(grain(), 'repeat') ?? undefined;
    if (p) patternCache.set(ctx, p);
  }
  return p ?? null;
}

type RGB = [number, number, number];

function parseColor(colour: string): RGB {
  const s = colour.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
  if (hex) {
    const h = hex[1];
    if (h.length === 3) {
      return [
        parseInt(h[0] + h[0], 16),
        parseInt(h[1] + h[1], 16),
        parseInt(h[2] + h[2], 16),
      ];
    }
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
    ];
  }
  const rgb = /^rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)/i.exec(s);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  return [233, 196, 106];
}

function blend(a: RGB, b: RGB): RGB {
  return [
    Math.round((a[0] + b[0]) / 2),
    Math.round((a[1] + b[1]) / 2),
    Math.round((a[2] + b[2]) / 2),
  ];
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function renderRaw(ctx: CanvasRenderingContext2D, u: Unit, time: number): void {
  if (drawPainted(ctx, u, time)) return;
  if (u.side === 'hero' && u.classId) drawHeroGothic(ctx, u.classId, u, time);
  else drawCreatureGothic(ctx, u.body, u.colors as any, u, time, u.side === 'ally');
}

function paintRaw(
  off: CanvasRenderingContext2D,
  u: Unit,
  time: number,
  k: number,
  w: number,
  h: number,
  pose?: 'idle' | 'attack',
): void {
  off.setTransform(1, 0, 0, 1, 0, 0);
  off.clearRect(0, 0, w, h);
  off.save();
  off.setTransform(k, 0, 0, k, 180 * k, 340 * k);
  off.globalAlpha = 1;
  off.globalCompositeOperation = 'source-over';
  off.filter = 'none';
  if (pose) drawPaintedPose(off, u, pose);
  else renderRaw(off, u, time);
  off.restore();
}

function paintFinish(
  off: CanvasRenderingContext2D,
  mask: CanvasRenderingContext2D,
  rim: CanvasRenderingContext2D,
  u: Unit,
  time: number,
  light: UnitLight,
  k: number,
  w: number,
  h: number,
  painted: boolean,
  pose?: 'idle' | 'attack',
): void {
  /* Raw sprite on the offscreen, plus a pristine alpha copy used by every
   * masking step below. */
  paintRaw(off, u, time, k, w, h, pose);
  mask.setTransform(1, 0, 0, 1, 0, 0);
  mask.globalCompositeOperation = 'source-over';
  mask.globalAlpha = 1;
  mask.filter = 'none';
  mask.clearRect(0, 0, w, h);
  mask.drawImage(off.canvas, 0, 0);

  off.setTransform(1, 0, 0, 1, 0, 0);
  off.globalAlpha = 1;
  off.filter = 'none';

  /* (a) grounding: transparent at y -70, ground colour at y 0. */
  const ground = parseColor(light.ground);
  const grad = off.createLinearGradient(0, (340 - 70) * k, 0, 340 * k);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, `rgba(${ground[0]},${ground[1]},${ground[2]},0.55)`);
  off.globalCompositeOperation = 'source-atop';
  off.fillStyle = grad;
  off.fillRect(0, 0, w, h);

  /* (b) grade: multiply the scene accent in, then clip back to the sprite. */
  const accent = parseColor(light.accent);
  off.globalCompositeOperation = 'multiply';
  off.globalAlpha = 0.1;
  off.fillStyle = `rgb(${accent[0]},${accent[1]},${accent[2]})`;
  off.fillRect(0, 0, w, h);
  off.globalCompositeOperation = 'destination-in';
  off.globalAlpha = 1;
  off.drawImage(mask.canvas, 0, 0);

  /* (c) texture: one 128x128 grain tile at low overlay alpha. Painted art
   * already carries its own paint texture, so it skips this step. */
  if (!painted) {
    const pat = grainPattern(off);
    if (pat) {
      off.globalCompositeOperation = 'overlay';
      off.globalAlpha = 0.16;
      off.fillStyle = pat;
      off.fillRect(0, 0, w, h);
      off.globalCompositeOperation = 'destination-in';
      off.globalAlpha = 1;
      off.drawImage(mask.canvas, 0, 0);
    }
  }

  /* (d) rim light: the mask minus itself shifted down-right. */
  const glow = parseColor(u.colors.glow ?? '#ffffff');
  const tint = blend(accent, glow);
  rim.setTransform(1, 0, 0, 1, 0, 0);
  rim.globalCompositeOperation = 'source-over';
  rim.globalAlpha = 1;
  rim.filter = 'none';
  rim.clearRect(0, 0, w, h);
  rim.drawImage(mask.canvas, 0, 0);
  rim.globalCompositeOperation = 'source-in';
  rim.fillStyle = `rgb(${tint[0]},${tint[1]},${tint[2]})`;
  rim.fillRect(0, 0, w, h);
  rim.globalCompositeOperation = 'destination-out';
  rim.drawImage(mask.canvas, 2.2 * k, 2.6 * k);

  off.globalCompositeOperation = 'source-atop';
  off.globalAlpha = 0.55;
  off.drawImage(rim.canvas, 0, 0);

  /* (e) hit flash: a fresh hit (anim.hit near 1, decaying at 4/s) whitens the
   * silhouette for about a tenth of a second. A baked pose keeps the flash
   * separate so it can be tinted at draw time. */
  if (!pose) {
    const flash = u.alive ? Math.max(0, (u.anim.hit - 0.55) / 0.45) : 0;
    if (flash > 0) {
      off.globalCompositeOperation = 'source-atop';
      off.globalAlpha = 0.75 * flash;
      off.fillStyle = '#fff6ec';
      off.fillRect(0, 0, w, h);
    }
  }
  off.globalCompositeOperation = 'source-over';
  off.globalAlpha = 1;
}

function poseScratch(w: number, h: number): { mask: CanvasRenderingContext2D; rim: CanvasRenderingContext2D } | null {
  if (!poseMask || poseMask.width !== w || poseMask.height !== h || !poseRim || poseRim.width !== w || poseRim.height !== h) {
    poseMask = makeCanvas(w, h);
    poseRim = makeCanvas(w, h);
  }
  const mask = poseMask.getContext('2d');
  const rim = poseRim.getContext('2d');
  return mask && rim ? { mask, rim } : null;
}

function ensurePose(
  u: Unit,
  time: number,
  light: UnitLight,
  pose: 'idle' | 'attack',
  k: number,
  w: number,
  h: number,
  sw: number,
  sh: number,
  key: string,
): PoseCache | null {
  let all = poseCache.get(u.uid);
  if (!all) {
    all = {};
    poseCache.set(u.uid, all);
  }

  let p = all[pose];
  if (!p || p.canvas.width !== w || p.canvas.height !== h || p.shadow.width !== sw || p.shadow.height !== sh) {
    p = {
      canvas: makeCanvas(w, h),
      shadow: makeCanvas(sw, sh),
      flash: makeCanvas(w, h),
      key: '',
      k,
    };
    all[pose] = p;
  }
  if (p.key === key && p.k === k) return p;

  const off = p.canvas.getContext('2d');
  const shadow = p.shadow.getContext('2d');
  const flash = p.flash.getContext('2d');
  const scratch = poseScratch(w, h);
  if (!off || !shadow || !flash || !scratch) return null;

  paintFinish(off, scratch.mask, scratch.rim, u, time, light, k, w, h, true, pose);

  /* The same quarter-size silhouette shadow the per-frame path builds. */
  shadow.setTransform(1, 0, 0, 1, 0, 0);
  shadow.globalCompositeOperation = 'source-over';
  shadow.globalAlpha = 1;
  shadow.filter = 'none';
  shadow.clearRect(0, 0, sw, sh);
  shadow.drawImage(scratch.mask.canvas, 0, 0, sw, sh);
  shadow.globalCompositeOperation = 'source-in';
  shadow.fillStyle = 'rgba(4,2,8,0.6)';
  shadow.fillRect(0, 0, sw, sh);
  shadow.globalCompositeOperation = 'source-over';

  /* The pose's mask, tinted once for the hit flash. */
  flash.setTransform(1, 0, 0, 1, 0, 0);
  flash.globalCompositeOperation = 'source-over';
  flash.globalAlpha = 1;
  flash.filter = 'none';
  flash.clearRect(0, 0, w, h);
  flash.drawImage(scratch.mask.canvas, 0, 0);
  flash.globalCompositeOperation = 'source-in';
  flash.fillStyle = '#fff6ec';
  flash.fillRect(0, 0, w, h);
  flash.globalCompositeOperation = 'source-over';
  flash.globalAlpha = 1;

  p.key = key;
  p.k = k;
  return p;
}

function drawFinishedPose(
  ctx: CanvasRenderingContext2D,
  u: Unit,
  time: number,
  light: UnitLight,
  motion: PaintedMotion,
  k: number,
  w: number,
  h: number,
  sw: number,
  sh: number,
): boolean {
  const key = [u.uid, k, u.alive ? 1 : 0, light.accent, light.ground, u.colors.glow].join('|');
  const idle = ensurePose(u, time, light, 'idle', k, w, h, sw, sh, key);
  const attack = hasAttackArt(u) ? ensurePose(u, time, light, 'attack', k, w, h, sw, sh, key) : null;
  if (!idle || (hasAttackArt(u) && !attack)) return false;

  const base = ctx.globalAlpha;
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.translate(motion.tx, motion.ty);
  ctx.rotate(motion.rot);
  ctx.scale(motion.sx, motion.sy);

  ctx.globalAlpha = base;
  ctx.drawImage(idle.shadow, -183, -343, 366, 386);

  if (motion.mix < 1) {
    ctx.globalAlpha = base * (1 - motion.mix);
    ctx.drawImage(idle.canvas, -180, -340, 360, 380);
  }
  if (attack && motion.mix > 0) {
    ctx.globalAlpha = base * motion.mix;
    ctx.drawImage(attack.canvas, -180, -340, 360, 380);
  }

  const flash = u.alive ? Math.max(0, (u.anim.hit - 0.55) / 0.45) : 0;
  if (flash > 0) {
    if (motion.mix < 1) {
      ctx.globalAlpha = base * 0.75 * flash * (1 - motion.mix);
      ctx.drawImage(idle.flash, -180, -340, 360, 380);
    }
    if (attack && motion.mix > 0) {
      ctx.globalAlpha = base * 0.75 * flash * motion.mix;
      ctx.drawImage(attack.flash, -180, -340, 360, 380);
    }
  }

  if (motion.cast > 0) {
    const cx = 0.15 * motion.height;
    const cy = -0.62 * motion.height;
    const radius = 0.45 * motion.height;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = base;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    glow.addColorStop(0, withAlpha(motion.glow, 0.55 * motion.cast));
    glow.addColorStop(1, withAlpha(motion.glow, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    if (motion.mix < 1) {
      ctx.globalAlpha = base * 0.22 * motion.cast * (1 - motion.mix);
      ctx.drawImage(idle.canvas, -180, -340, 360, 380);
    }
    if (attack && motion.mix > 0) {
      ctx.globalAlpha = base * 0.22 * motion.cast * motion.mix;
      ctx.drawImage(attack.canvas, -180, -340, 360, 380);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = base;
  }

  ctx.restore();
  return true;
}

export function drawFinishedUnit(ctx: CanvasRenderingContext2D, u: Unit, time: number, light: UnitLight): void {
  if (!manifestRequested && typeof document !== 'undefined' && window.location.protocol !== 'about:') {
    manifestRequested = true;
    loadUnitArtManifest();
  }

  const m = ctx.getTransform();
  const k = Math.min(2, Math.hypot(m.a, m.b)) || 1;
  const painted = hasPaintedArt(u);

  const w = Math.max(1, Math.ceil(360 * k));
  const h = Math.max(1, Math.ceil(380 * k));
  const sw = Math.max(1, Math.ceil(w / 4));
  const sh = Math.max(1, Math.ceil(h / 4));

  /* Painted units bake their lit idle and attack poses once; the motion
   * transform is all that changes per frame. */
  if (painted) {
    const motion = paintedMotion(u, time);
    if (motion && drawFinishedPose(ctx, u, time, light, motion, k, w, h, sw, sh)) return;
  }

  const frame = Math.floor(time * 30);
  const key = [u.uid, frame, u.alive ? 1 : 0, painted ? 1 : 0].join('|');

  let entry = cache.get(u.uid);
  if (!entry || entry.canvas.width !== w || entry.canvas.height !== h) {
    entry = {
      canvas: makeCanvas(w, h),
      mask: makeCanvas(w, h),
      rim: makeCanvas(w, h),
      shadow: makeCanvas(sw, sh),
      key: '',
      k,
    };
    cache.set(u.uid, entry);
  }

  if (entry.key !== key || entry.k !== k) {
    const off = entry.canvas.getContext('2d');
    const mask = entry.mask.getContext('2d');
    const rim = entry.rim.getContext('2d');
    const shadow = entry.shadow.getContext('2d');
    if (off && mask && rim && shadow) {
      paintFinish(off, mask, rim, u, time, light, k, w, h, painted);
      /* A cheap soft drop shadow: the sprite's alpha, downscaled and tinted once per repaint.
       * Bilinear downscale + upscale gives the blur that used to be re-computed every frame. */
      shadow.setTransform(1, 0, 0, 1, 0, 0);
      shadow.globalCompositeOperation = 'source-over';
      shadow.globalAlpha = 1;
      shadow.filter = 'none';
      shadow.clearRect(0, 0, sw, sh);
      shadow.drawImage(entry.mask, 0, 0, sw, sh);
      shadow.globalCompositeOperation = 'source-in';
      shadow.fillStyle = 'rgba(4,2,8,0.6)';
      shadow.fillRect(0, 0, sw, sh);
      shadow.globalCompositeOperation = 'source-over';
      entry.key = key;
      entry.k = k;
    }
  }

  /* Draw the finished sprite back in the caller's local space, keeping the
   * caller's filter and globalAlpha intact. */
  ctx.save();
  ctx.drawImage(entry.shadow, -183, -343, 366, 386);
  ctx.drawImage(entry.canvas, -180, -340, 360, 380);
  ctx.restore();
}
