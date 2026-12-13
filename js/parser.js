// Turns a pasted workout plan (Obsidian Markdown or plain text) into routines.
// Works offline with line-by-line rules; the import screen shows the result for review before saving.
import { EXERCISES, slug } from './data.js';

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAY_ABBR = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}\u{1F1E6}-\u{1F1FF}]/gu;
const KG_TO_LB = 2.20462;

const byKey = new Map();
for (const ex of EXERCISES) {
  for (const k of [ex.name, ...ex.aliases]) byKey.set(normKey(k), ex);
}

export function normKey(s) {
  return String(s).toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/\b(\w+?)s\b/g, '$1').replace(/\b(dumbbell)\b/g, 'db');
}

/** Finds a library exercise for a name, or null. */
export function matchExercise(name) {
  if (!name) return null;
  const k = normKey(name);
  if (byKey.has(k)) return byKey.get(k);
  const noParens = normKey(name.replace(/\([^)]*\)/g, ' '));
  if (byKey.has(noParens)) return byKey.get(noParens);
  // Token overlap: every library token present in the name, longest match wins.
  const toks = new Set(noParens.split(' '));
  const EQUIP = ['db', 'barbell', 'bb', 'cable', 'machine', 'smith', 'kettlebell', 'kb', 'band', 'weighted', 'calf'];
  let best = null, bestScore = 0;
  for (const [key, ex] of byKey) {
    const kt = key.split(' ');
    if (kt.length < 2) continue;
    if (!kt.every((t) => toks.has(t))) continue;
    // A name that mentions equipment the candidate lacks is a different exercise (dumbbell vs barbell press).
    if (EQUIP.some((e) => toks.has(e) && !kt.includes(e))) continue;
    if (kt.length / toks.size < 0.6) continue;
    if (kt.length > bestScore) { best = ex; bestScore = kt.length; }
  }
  return best;
}

function clean(raw) {
  let s = raw.replace(EMOJI, '').replace(/\t/g, ' ');
  let heading = 0;
  const h = s.match(/^\s*(#{1,6})\s+/);
  if (h) { heading = h[1].length; s = s.slice(h[0].length); }
  s = s.replace(/^\s*>\s?/, '')                    // blockquote
    .replace(/^\s*[-*+]\s+(\[[ xX]\]\s*)?/, '')    // list marker + checkbox
    .replace(/^\s*\[[ xX]\]\s*/, '')
    .replace(/~~/g, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/(^|\s)\*(\S.*?\S|\S)\*(?=\s|$)/g, '$1$2')
    .replace(/==(.+?)==/g, '$1')
    .replace(/\[\[([^\]|]+)(\|([^\]]+))?\]\]/g, (m, a, b, c) => c || a)
    .replace(/\s+/g, ' ')
    .trim();
  return { text: s, heading };
}

function toSeconds(n, unit) {
  const v = parseFloat(n);
  return /^m/i.test(unit) ? Math.round(v * 60) : Math.round(v);
}

export function parseProtocol(t) {
  const out = {};
  const m = t.match(/(\d+)\s*(?:sets?)?\s*[x×*]\s*(\d+)\s*(?:(?:[-–—]|to)\s*(\d+))?\s*(?:reps?)?/i);
  if (m) {
    out.sets = +m[1];
    out.repMin = +m[2];
    out.repMax = m[3] ? +m[3] : +m[2];
  } else {
    const m2 = t.match(/(\d+)\s*sets?\s*(?:of)\s*(\d+)\s*(?:(?:[-–—]|to)\s*(\d+))?/i);
    if (m2) { out.sets = +m2[1]; out.repMin = +m2[2]; out.repMax = m2[3] ? +m2[3] : +m2[2]; }
  }
  if (/per\s*(leg|side|arm)|each\s*(leg|side|arm)/i.test(t)) out.perSide = true;
  const r = t.match(/(\d+(?:\.\d+)?)\s*(min(?:ute)?s?|sec(?:ond)?s?|s)\b\.?\s*(?:of\s*)?rest/i) ||
    t.match(/rest\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(min(?:ute)?s?|sec(?:ond)?s?|s)\b/i);
  if (r) out.restSec = toSeconds(r[1], r[2]);
  return out;
}

/** One "35 lbs x 10 reps" style chunk → {w (lb or null), r (or null), bw}. */
export function parseSetChunk(t) {
  const s = t.replace(/^\s*set\s*\d+\s*:\s*/i, '').trim();
  const bw = /\b(bw|bodyweight|body weight)\b/i.test(s);
  let w = null, r = null;
  const at = s.match(/@\s*(\d+(?:\.\d+)?)\s*(lbs?|pounds?|kgs?|kilos?)?/i);
  if (at && !bw) {
    w = parseFloat(at[1]);
    if (at[2] && /^k/i.test(at[2])) w = Math.round(w * KG_TO_LB * 10) / 10;
    const rm = s.match(/(\d+)\s*(?:reps?|x)/i) || s.match(/[x×*]\s*(\d+)/i);
    return { w, r: rm ? +rm[1] : null, bw };
  }
  const wm = s.match(/(\d+(?:\.\d+)?)\s*(lbs?|pounds?|kgs?|kilos?)?\s*(?=[x×*@]|$|\s)/i);
  const xr = s.match(/[x×*]\s*(\d+|_+)/i);
  if (xr && /\d/.test(xr[1])) r = +xr[1];
  if (!bw && wm && !(xr && wm.index > xr.index)) {
    w = parseFloat(wm[1]);
    if (wm[2] && /^k/i.test(wm[2])) w = Math.round(w * KG_TO_LB * 10) / 10;
  }
  if (bw) w = 0;
  // "10 reps" alone, with no "x"
  if (r == null && !xr) {
    const rm = s.match(/(\d+)\s*reps?/i);
    if (rm) r = +rm[1];
    if (w != null && rm && +rm[1] === w) w = null;
  }
  return { w, r, bw };
}

function splitLabel(seg) {
  let s = seg.trim();
  let label = null;
  // Labels can repeat ("Curls: Curls: 20 lbs"), take the first and drop the rest.
  let m;
  while ((m = s.match(/^([A-Za-z][A-Za-z .'-]{1,40}?)\s*:\s*(.*)$/)) && !/^set\s*\d/i.test(m[1])) {
    if (!label) label = m[1].trim();
    s = m[2];
  }
  return { label, body: s };
}

const GRIP_WORDS = /\b(grip|stance|stride|width|wide|narrow|neutral|close|tempo|pause)\b/i;
const EQUIP_WORDS = /^(machine|cable|dumbbell|db|barbell|bb|smith|band|kettlebell|kb|bodyweight)$/i;

/** "Barbell Back Squat (or Heel-Elevated Goblet Squat)" → {name, alts, variant} */
export function splitName(raw) {
  let name = raw.replace(/\s*\(superset\)\s*/i, ' ').replace(/\s+/g, ' ').trim();
  const alts = [];
  let variant = '';
  if (matchExercise(name) && byKey.has(normKey(name))) return { name, alts, variant };
  name = name.replace(/\(([^)]*)\)/g, (m, inner) => {
    const t = inner.trim();
    const orAlt = t.match(/^or\s+(.+)$/i);
    if (orAlt) { alts.push(orAlt[1].trim()); return ' '; }
    if (/\bor\b/i.test(t) && GRIP_WORDS.test(t)) { variant = t; return ' '; }
    if (GRIP_WORDS.test(t)) { variant = t; return ' '; }
    if (byKey.has(normKey(name.replace(m, ' ')))) return ' ';
    if (t.length <= 6) return ' ';
    variant = variant || t;
    return ' ';
  }).replace(/\s+/g, ' ').trim();
  // "Inverted Row or Assisted Pull-Up"
  if (!byKey.has(normKey(name)) && /\sor\s/i.test(name)) {
    const [a, ...rest] = name.split(/\s+or\s+/i);
    const b = rest.join(' or ');
    if (a.trim().split(' ').length > 1 || matchExercise(a)) {
      name = a.trim();
      alts.unshift(b.trim());
    }
  }
  // "(or Machine)" → "Machine Lateral Raise"
  const words = name.split(' ');
  for (let i = 0; i < alts.length; i++) {
    if (alts[i].split(' ').length === 1 && EQUIP_WORDS.test(alts[i])) {
      let found = null;
      for (let k = 1; k <= Math.min(3, words.length); k++) {
        const cand = alts[i] + ' ' + words.slice(-k).join(' ');
        const ex = matchExercise(cand);
        if (ex && byKey.has(normKey(cand)) || (ex && k === Math.min(3, words.length))) { found = ex ? ex.name : cand; break; }
      }
      alts[i] = found || (alts[i] + ' ' + words.slice(-2).join(' '));
    }
  }
  return { name, alts, variant };
}

function newExercise(rawName) {
  const { name, alts, variant } = splitName(rawName);
  const lib = matchExercise(name);
  return {
    name: lib ? lib.name : titleCase(name),
    libId: lib ? lib.id : null,
    alts: alts.map((a) => { const m = matchExercise(a); return m ? m.name : titleCase(a); }),
    variant,
    note: '',
    sets: [],
    setCount: null,
    repMin: null,
    repMax: null,
    perSide: false,
    restSec: null,
  };
}

function titleCase(s) {
  return s.replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

function parseDays(t) {
  const lower = t.toLowerCase();
  const found = [];
  const re = /\b(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?:day|sday|nesday|rsday|urday)?\b/g;
  let m;
  while ((m = re.exec(lower))) {
    const idx = DAY_ABBR.indexOf(m[1].slice(0, 3));
    if (idx >= 0 && !found.includes(idx)) found.push(idx);
  }
  return found;
}

function minutes(t) {
  const m = t.match(/(\d+)\s*(?:[-–—]\s*(\d+)\s*)?min/i);
  if (!m) return null;
  return { min: +m[1], max: m[2] ? +m[2] : +m[1] };
}

const NOTES_HEADING = /\b(progression|rules|notes?|tips|nutrition|faq|summary|references?)\b/i;
const IGNORE_HEADING = /^(exercises?|workout|main lifts?|accessories)$/i;
const DAY_HEADING = /^(?:day\s*\d+|week\s*\d+\s*day\s*\d+|workout\s+[a-z0-9]\b|session\s+[a-z0-9]\b|(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?)day\b)/i;

export function parsePlan(input) {
  const lines = String(input || '').replace(/\r\n?/g, '\n').split('\n');
  const plan = { title: '', routines: [], scheduleDays: [], progression: null, warnings: [], globalWarmupMin: null, globalCooldownMin: null, planNote: '' };
  let routine = null;
  let ex = null;          // current exercise (or the first of a superset)
  let item = null;        // current item {type, exercises}
  let lastField = null;   // for continuation lines of a note
  let section = 'plan';   // plan | routine | notes
  let pendingTitle = '';

  const startRoutine = (title) => {
    let name = title.replace(/^(day\s*\d+|week\s*\d+\s*day\s*\d+)\s*[:\-–—.]\s*/i, '').trim();
    let subtitle = '';
    const pm = name.match(/^(.*?)\s*\((.+)\)\s*$/);
    if (pm && pm[1]) { name = pm[1].trim(); subtitle = pm[2].trim(); }
    if (!name) name = title.trim();
    const dayM = name.match(/^((?:sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?)day)\s*[:\-–—.]\s*(.+)$/i);
    let days = [];
    if (dayM) {
      days = parseDays(dayM[1]); name = dayM[2].trim();
      const pm2 = name.match(/^(.*?)\s*\((.+)\)\s*$/);
      if (pm2 && pm2[1]) { name = pm2[1].trim(); subtitle = pm2[2].trim(); }
    }
    else if (/^(sun|mon|tues?|wed(nes)?|thu(rs)?|fri|sat(ur)?)day$/i.test(name)) days = parseDays(name);
    routine = { name, subtitle, note: '', days, warmupMin: null, cooldownMin: null, items: [] };
    plan.routines.push(routine);
    ex = null; item = null; lastField = null; section = 'routine';
  };

  const addItem = (rawName) => {
    if (!routine) startRoutine(pendingTitle || 'Imported routine');
    const isSuperset = /\bsuperset\b/i.test(rawName) || /\s(&|\+)\s/.test(rawName) && /\bsuperset\b/i.test(rawName);
    let names = [rawName];
    if (isSuperset) {
      names = rawName.replace(/\(?\s*superset\s*\)?/ig, ' ').split(/\s+(?:&|\+|and|\/)\s+/i).map((s) => s.trim()).filter(Boolean);
    }
    const exercises = names.map(newExercise);
    item = { type: exercises.length > 1 ? 'superset' : 'single', exercises };
    routine.items.push(item);
    ex = exercises[0];
    lastField = null;
  };

  for (const raw of lines) {
    const { text: t, heading } = clean(raw);
    if (!t || /^[-=_*]{3,}$/.test(t)) { lastField = null; continue; }

    // Headings and day markers
    if (heading || DAY_HEADING.test(t)) {
      const plain = t.replace(/:$/, '');
      if (IGNORE_HEADING.test(plain)) continue;
      const numbered = plain.match(/^(\d+)[.)]\s+(.+)$/);
      if (numbered && section === 'routine') { addItem(numbered[2]); continue; }
      if (NOTES_HEADING.test(plain) && !DAY_HEADING.test(plain)) { section = 'notes'; ex = null; item = null; continue; }
      if (DAY_HEADING.test(plain) || (routine && routine.items.length)) { startRoutine(plain); continue; }
      if (!plan.title && heading === 1) plan.title = plain;
      pendingTitle = plain;
      section = routine ? 'routine' : 'plan';
      continue;
    }

    if (section === 'notes') {
      const up = t.match(/(\d+(?:\.\d+)?)\s*(lbs?|kg)\s*for\s*upper/i);
      const lo = t.match(/(\d+(?:\.\d+)?)\s*(lbs?|kg)\s*for\s*lower/i);
      if (up || lo) {
        const conv = (m) => (m ? (/kg/i.test(m[2]) ? +m[1] * KG_TO_LB : +m[1]) : null);
        plan.progression = { upperLb: conv(up) ?? 5, lowerLb: conv(lo) ?? 10 };
      }
      continue;
    }

    const field = t.match(/^([A-Za-z][A-Za-z \-/]{1,30}?)\s*:\s*(.*)$/);
    const key = field ? field[1].toLowerCase().trim() : '';
    const val = field ? field[2] : '';

    if (field && /^(weekly )?schedule|^days?$|^frequency$/.test(key)) { plan.scheduleDays = parseDays(val); continue; }
    if (field && /^warm[\s-]?up$/.test(key)) {
      const m = minutes(val);
      if (routine) routine.warmupMin = m ? m.min : routine.warmupMin; else plan.globalWarmupMin = m ? m.min : null;
      continue;
    }
    if (field && /^cool[\s-]?down$/.test(key)) {
      const m = minutes(val);
      if (routine) routine.cooldownMin = m ? m.min : routine.cooldownMin; else plan.globalCooldownMin = m ? m.min : null;
      continue;
    }
    if (field && /^(intensity( target)?|goal|focus)$/.test(key) && !ex) {
      if (routine) routine.note = (routine.note ? routine.note + ' ' : '') + val; else plan.planNote = val;
      continue;
    }

    // Set lines
    const setLine = t.match(/^set\s*(\d+)\s*[:.\-]\s*(.*)$/i);
    if (setLine && item) {
      const idx = +setLine[1] - 1;
      const segs = setLine[2].split('|');
      segs.forEach((seg, si) => {
        const { label, body } = splitLabel(seg);
        let target = item.exercises[si] || item.exercises[0];
        if (label && item.exercises.length > 1) {
          const lm = matchExercise(label);
          const byLabel = item.exercises.find((e) => (lm && e.name === lm.name) || normKey(e.name).includes(normKey(label)) || normKey(label).includes(normKey(e.name).split(' ').pop()));
          if (byLabel) target = byLabel;
        }
        const s = parseSetChunk(body);
        target.sets[idx] = { w: s.w, r: s.r };
        if (s.bw) target.bodyweightSets = true;
      });
      lastField = null;
      continue;
    }

    // Protocol / form lines
    if (field && /^(protocol|sets?( and reps)?|scheme|prescription|volume)$/.test(key) && ex) {
      const p = parseProtocol(val);
      for (const e of item.exercises) {
        if (p.sets) { e.setCount = p.sets; e.repMin = p.repMin; e.repMax = p.repMax; }
        if (p.perSide) e.perSide = true;
        if (p.restSec) e.restSec = p.restSec;
      }
      lastField = null;
      continue;
    }
    if (field && /^(form( focus)?|cues?|notes?|tips?|technique|coaching)$/.test(key) && ex) {
      for (const e of item.exercises) e.note = val;
      lastField = 'note';
      continue;
    }

    // Exercise lines: "1. Name", "A1. Name", or an inline "Name 3x8-10 @ 135"
    const numbered = t.match(/^(?:([A-Z])(\d)|(\d+))[.)]\s+(.+)$/);
    if (numbered && section !== 'plan' || numbered && routine) {
      const name = numbered[4];
      const inline = parseProtocol(name);
      const cut = name.replace(/[,:\-–—]?\s*\d+\s*(?:sets?)?\s*[x×*]\s*\d+.*$/i, '').trim();
      if (numbered[1] && item && item.letter === numbered[1]) {
        const e = newExercise(cut);
        item.exercises.push(e); item.type = 'superset'; ex = e;
      } else {
        addItem(cut);
        if (numbered[1]) item.letter = numbered[1];
      }
      applyInline(item.exercises[item.exercises.length - 1], inline, name);
      continue;
    }
    if (numbered && !routine) {
      // A numbered line before any routine heading: start an unnamed routine.
      addItem(numbered[4].replace(/[,:\-–—]?\s*\d+\s*(?:sets?)?\s*[x×*]\s*\d+.*$/i, '').trim());
      applyInline(ex, parseProtocol(numbered[4]), numbered[4]);
      continue;
    }
    const inlineOnly = !field && t.match(/^([A-Za-z][A-Za-z0-9 ()'&\-/]+?)\s*[,:\-–—]?\s+(\d+)\s*(?:sets?)?\s*[x×*]\s*(\d+)/i);
    if (inlineOnly && (routine || pendingTitle)) {
      addItem(inlineOnly[1]);
      applyInline(ex, parseProtocol(t), t);
      continue;
    }

    // Continuation of a multi-line note
    if (lastField === 'note' && ex) {
      for (const e of item.exercises) e.note = (e.note + ' ' + t).trim();
      continue;
    }
    if (section === 'plan' && field && !routine) {
      if (/intensity|target|goal/i.test(key)) plan.planNote = val;
    }
  }

  finalize(plan);
  return plan;
}

function applyInline(e, p, text) {
  if (!e) return;
  if (p.sets) { e.setCount = p.sets; e.repMin = p.repMin; e.repMax = p.repMax; }
  if (p.restSec) e.restSec = p.restSec;
  if (p.perSide) e.perSide = true;
  const w = text.match(/@\s*(\d+(?:\.\d+)?)\s*(lbs?|kg)?/i);
  if (w && p.sets) {
    let lb = parseFloat(w[1]);
    if (w[2] && /kg/i.test(w[2])) lb = Math.round(lb * KG_TO_LB * 10) / 10;
    e.sets = Array.from({ length: p.sets }, () => ({ w: lb, r: p.repMin }));
  }
}

function finalize(plan) {
  plan.routines = plan.routines.filter((r) => r.items.length);
  if (!plan.routines.length) plan.warnings.push("Couldn't find any exercises. Check that each exercise is on its own line.");
  const days = plan.scheduleDays;
  plan.routines.forEach((r, i) => {
    if (r.warmupMin == null) r.warmupMin = plan.globalWarmupMin ?? 10;
    if (r.cooldownMin == null) r.cooldownMin = plan.globalCooldownMin ?? 5;
    if (!r.note && plan.planNote) r.note = plan.planNote;
    if (r.days.length) { /* set by a weekday heading */ }
    else if (days.length === plan.routines.length) r.days = [days[i]];
    else if (days.length > plan.routines.length && plan.routines.length) {
      r.days = days.filter((d, di) => di % plan.routines.length === i);
    }
    for (const it of r.items) {
      for (const e of it.exercises) {
        const count = Math.max(e.setCount || 0, e.sets.filter(Boolean).length, e.sets.length) || 3;
        const sets = [];
        for (let k = 0; k < count; k++) {
          const s = e.sets[k] || {};
          sets.push({ w: s.w ?? null, r: s.r ?? (e.repMin ?? null) });
        }
        e.sets = sets;
        if (e.repMin == null) {
          const reps = sets.map((s) => s.r).filter((x) => x != null);
          if (reps.length) { e.repMin = Math.min(...reps); e.repMax = Math.max(...reps); }
        }
        delete e.setCount;
        if (!e.libId) plan.warnings.push(`"${e.name}" isn't in the exercise library yet. It will be added as a new exercise.`);
      }
      delete it.letter;
    }
  });
}

export { DAYS };
