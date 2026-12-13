// Pure workout maths: totals, animal matching, progression suggestions, unit conversion.
import { ANIMALS } from './data.js';

export const LB_PER_KG = 2.20462;

export function toDisplay(lb, unit) {
  if (lb == null || lb === '') return '';
  if (unit === 'kg') return round(lb / LB_PER_KG, 0.5);
  return round(lb, 0.5);
}
export function fromDisplay(v, unit) {
  if (v === '' || v == null || isNaN(+v)) return null;
  return unit === 'kg' ? +v * LB_PER_KG : +v;
}
export function round(v, step) {
  return Math.round(v / step) * step;
}
export function fmtNum(n) {
  return Math.round(n).toLocaleString('en-US');
}
export function fmtWeight(lb, unit) {
  const v = toDisplay(lb, unit);
  return (Number.isInteger(v) ? v.toLocaleString('en-US') : v.toFixed(1)) + ' ' + unit;
}

/** Weight lifted by one completed set, in lb. Bodyweight moves and empty sets count 0. */
export function setVolume(ex, set) {
  if (!set || !set.done || ex.bw) return 0;
  const w = +set.w || 0, r = +set.r || 0;
  return w * r * (ex.perHand ? 2 : 1);
}

export function exerciseVolume(ex) {
  return (ex.sets || []).reduce((t, s) => t + setVolume(ex, s), 0);
}

export function sessionVolume(session) {
  let t = 0;
  for (const it of session.items || []) for (const ex of it.exercises) t += exerciseVolume(ex);
  return t;
}

/** Animal closest to a total (compared on a ratio scale), plus a fun multiple of a well-known animal. */
export function closestAnimal(lb) {
  if (!lb || lb <= 0) return { animal: ANIMALS[0], ratio: 0 };
  let best = ANIMALS[0], bestDiff = Infinity;
  for (const a of ANIMALS) {
    const d = Math.abs(Math.log(lb / a.lb));
    if (d < bestDiff) { best = a; bestDiff = d; }
  }
  return { animal: best, ratio: lb / best.lb };
}

/** "…or 23 grizzly bears": a different animal that gives a fun whole-ish number between 2 and 99. */
export function funMultiple(lb, exceptId) {
  const options = ANIMALS.filter((a) => a.id !== exceptId && lb / a.lb >= 2 && lb / a.lb < 100);
  if (!options.length) return null;
  // Prefer a count around 5–30: big enough to be funny, small enough to picture.
  options.sort((a, b) => Math.abs(Math.log(lb / a.lb / 12)) - Math.abs(Math.log(lb / b.lb / 12)));
  const a = options[0];
  const n = lb / a.lb;
  return { animal: a, count: n >= 10 ? Math.round(n) : Math.round(n * 10) / 10 };
}

/** Lifetime view: the biggest animal passed and the next one (blue whales count up after the ladder ends). */
export function lifetimeProgress(lb) {
  const top = ANIMALS[ANIMALS.length - 1];
  if (lb >= top.lb) {
    const count = Math.floor(lb / top.lb);
    const next = (count + 1) * top.lb;
    return { passed: top, passedCount: count, next: top, nextCount: count + 1, toGo: next - lb, pct: (lb - count * top.lb) / top.lb };
  }
  let passed = null, next = ANIMALS[0];
  for (const a of ANIMALS) {
    if (lb >= a.lb) passed = a; else { next = a; break; }
  }
  return { passed, passedCount: passed ? 1 : 0, next, nextCount: 1, toGo: next.lb - lb, pct: lb / next.lb };
}

/** Animals newly passed when a session moves the lifetime total from `before` to `after`. */
export function newlyPassed(before, after) {
  const out = ANIMALS.filter((a) => before < a.lb && after >= a.lb);
  const top = ANIMALS[ANIMALS.length - 1];
  const wb = Math.floor(before / top.lb), wa = Math.floor(after / top.lb);
  if (wa > wb && wa > 1) out.push({ ...top, name: `${wa} blue whales` });
  return out;
}

/**
 * Double progression: if every planned set of an exercise hit the top of its rep range last time,
 * suggest adding weight (+5 lb upper body, +10 lb lower body by default) and resetting to the bottom of the range.
 */
export function progressionSuggestion(ex, lastSets, settings) {
  if (!lastSets || !lastSets.length || ex.bw || ex.repMax == null) return null;
  const done = lastSets.filter((s) => s.done);
  const planned = Math.max(ex.sets ? ex.sets.length : 0, 1);
  if (done.length < planned) return null;
  if (!done.every((s) => +s.r >= ex.repMax && +s.w > 0)) return null;
  const heaviest = Math.max(...done.map((s) => +s.w));
  if (!done.every((s) => +s.w === heaviest)) return null;
  const inc = ex.region === 'lower' ? settings.lowerIncLb : settings.upperIncLb;
  return { from: heaviest, to: heaviest + inc, reps: ex.repMin ?? ex.repMax, hit: done.map((s) => +s.r) };
}

export function weekStart(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - d.getDay()); // Sunday
  return d;
}

export function isoDate(d) {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}
