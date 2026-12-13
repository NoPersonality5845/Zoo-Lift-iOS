// App state, saved to the WebView's localStorage (on the phone only). Export/import is the backup.
import { EXERCISES, DEFAULT_WARMUP_STRETCHES, DEFAULT_COOLDOWN_STRETCHES, demoSearchUrl, slug } from './data.js';

const KEY = 'zoolift.v1';
const VERSION = 1;

export function defaultState() {
  return {
    v: VERSION,
    profile: null, // { name, createdAt }
    settings: {
      theme: 'Sunset',
      unit: 'lb',
      restDefault: 90,
      supersetShortRest: 30,
      upperIncLb: 5,
      lowerIncLb: 10,
      reminder: { on: true, day: 0, hour: 8, minute: 0 }, // day: 0 = Sunday
    },
    exOverrides: {},     // id -> { perHand?, demo?, region? }
    customExercises: [], // [{ id, name, equip, region, perHand, bw, custom: true }]
    routines: [],
    sessions: [],
    active: null,
    weights: [],         // [{ date: 'YYYY-MM-DD', lb }]
  };
}

let state = load();
let saveTimer = null;

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    return migrate(JSON.parse(raw));
  } catch (e) {
    console.error('load failed', e);
    // Keep the unreadable copy so nothing is lost; start fresh.
    try { localStorage.setItem(KEY + '.broken.' + Date.now(), localStorage.getItem(KEY) || ''); } catch (_) { /* full */ }
    return defaultState();
  }
}

function migrate(s) {
  const d = defaultState();
  const out = { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}) } };
  out.settings.reminder = { ...d.settings.reminder, ...((s.settings || {}).reminder || {}) };
  out.v = VERSION;
  return out;
}

export function get() { return state; }

export function save() {
  clearTimeout(saveTimer); saveTimer = null;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.error('save failed', e);
    alertOnce('Your phone is out of space for Zoo-Lift data. Export a backup from Settings.');
  }
}

/** Coalesces rapid saves (typing). flush() writes immediately, e.g. when the app goes to the background. */
export function saveSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 300);
}
export function flush() { if (saveTimer) save(); }

export function update(fn) {
  fn(state);
  save();
}

let alerted = false;
function alertOnce(msg) { if (!alerted) { alerted = true; window.alert(msg); } }

export function exportJson() {
  return JSON.stringify({ app: 'zoo-lift', exportedAt: new Date().toISOString(), data: state }, null, 1);
}

/** Replaces all data with a backup. Returns an error message, or null on success. */
export function importJson(text) {
  let obj;
  try { obj = JSON.parse(text); } catch (e) { return "That file isn't a Zoo-Lift backup."; }
  const data = obj && obj.app === 'zoo-lift' ? obj.data : null;
  if (!data || typeof data !== 'object' || !Array.isArray(data.sessions) || !Array.isArray(data.routines)) {
    return "That file isn't a Zoo-Lift backup.";
  }
  const clean = sanitize(data);
  if (!clean) return "That backup looks damaged, so nothing was changed.";
  try { localStorage.setItem(KEY + '.pre-import', localStorage.getItem(KEY) || ''); } catch (_) { /* full */ }
  state = migrate(clean);
  save();
  return null;
}

const num = (v) => (v === null || v === undefined || v === '' ? null : (isFinite(+v) ? +v : null));
const str = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');

/** Rebuilds a backup with only known fields and types, so a bad file can't break the app. */
function sanitize(d) {
  try {
    const sets = (a) => (Array.isArray(a) ? a.slice(0, 30).map((x) => ({ w: num(x && x.w), r: num(x && x.r), ...(x && 'done' in x ? { done: !!x.done } : {}) })) : []);
    const ids = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string').map((x) => x.slice(0, 80)) : []);
    const ex = (e) => ({
      exId: str(e.exId, 80), name: str(e.name), alts: ids(e.alts), variant: str(e.variant), note: str(e.note, 2000),
      repMin: num(e.repMin), repMax: num(e.repMax), perSide: !!e.perSide, restSec: num(e.restSec),
      perHand: !!e.perHand, bw: !!e.bw, region: ['upper', 'lower', 'core'].includes(e.region) ? e.region : 'upper',
      sets: sets(e.sets),
    });
    const items = (a) => (Array.isArray(a) ? a.map((it) => ({ type: it.type === 'superset' ? 'superset' : 'single', exercises: (Array.isArray(it.exercises) ? it.exercises : []).map(ex) })).filter((it) => it.exercises.length) : []);
    const stretches = (a) => (Array.isArray(a) ? a.map((x) => ({ name: str(x.name), amount: str(x.amount), ...(x && 'done' in x ? { done: !!x.done } : {}) })) : []);
    const phase = (p) => ({ runMin: Math.max(1, Math.min(90, num(p && p.runMin) || 5)), runDone: !!(p && p.runDone), stretches: stretches(p && p.stretches) });
    const date = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
    const set = d.settings || {};
    const out = {
      profile: d.profile && str(d.profile.name) ? { name: str(d.profile.name, 40), createdAt: num(d.profile.createdAt) || Date.now() } : null,
      settings: {
        theme: typeof set.theme === 'string' ? set.theme : 'Sunset',
        unit: set.unit === 'kg' ? 'kg' : 'lb',
        restDefault: num(set.restDefault) ?? 90, supersetShortRest: num(set.supersetShortRest) ?? 30,
        upperIncLb: num(set.upperIncLb) || 5, lowerIncLb: num(set.lowerIncLb) || 10,
        reminder: { on: !!(set.reminder && set.reminder.on), day: Math.max(0, Math.min(6, num(set.reminder && set.reminder.day) || 0)), hour: Math.max(0, Math.min(23, num(set.reminder && set.reminder.hour) ?? 8)), minute: Math.max(0, Math.min(59, num(set.reminder && set.reminder.minute) || 0)) },
      },
      exOverrides: {},
      customExercises: (Array.isArray(d.customExercises) ? d.customExercises : []).map((c) => ({
        id: str(c.id, 80), name: str(c.name), custom: true, equip: str(c.equip, 20) || 'other',
        region: ['upper', 'lower', 'core'].includes(c.region) ? c.region : 'upper', perHand: !!c.perHand, bw: !!c.bw,
      })).filter((c) => c.id && c.name),
      routines: (Array.isArray(d.routines) ? d.routines : []).map((r) => ({
        id: str(r.id, 80), name: str(r.name) || 'Routine', subtitle: str(r.subtitle), note: str(r.note, 2000),
        days: (Array.isArray(r.days) ? r.days : []).map(num).filter((x) => x >= 0 && x <= 6),
        warmup: phase(r.warmup), cooldown: phase(r.cooldown), items: items(r.items),
      })).filter((r) => r.id),
      sessions: (Array.isArray(d.sessions) ? d.sessions : []).map((s) => ({
        id: str(s.id, 80), routineId: str(s.routineId, 80), routineName: str(s.routineName), date: date(s.date),
        startedAt: num(s.startedAt) || 0, endedAt: num(s.endedAt) || 0, totalLb: Math.max(0, num(s.totalLb) || 0),
        warmup: s.warmup ? phase(s.warmup) : null, cooldown: s.cooldown ? phase(s.cooldown) : null, items: items(s.items),
      })).filter((s) => s.id && s.date),
      active: null,
      weights: (Array.isArray(d.weights) ? d.weights : []).map((x) => ({ date: date(x.date), lb: num(x.lb) })).filter((x) => x.date && x.lb > 0),
    };
    for (const [id, o] of Object.entries(d.exOverrides || {})) {
      const demo = typeof o.demo === 'string' && /^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(o.demo) ? o.demo : undefined;
      out.exOverrides[str(id, 80)] = { ...('perHand' in o ? { perHand: !!o.perHand } : {}), ...('bw' in o ? { bw: !!o.bw } : {}), ...(['upper', 'lower', 'core'].includes(o.region) ? { region: o.region } : {}), ...(demo ? { demo } : {}) };
    }
    return out;
  } catch (e) {
    console.error('sanitize failed', e);
    return null;
  }
}

// ---- Exercises -------------------------------------------------------------

export function allExercises() {
  const list = EXERCISES.map((e) => ({ ...e, ...(state.exOverrides[e.id] || {}) }));
  for (const c of state.customExercises) list.push({ ...c, ...(state.exOverrides[c.id] || {}) });
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

export function exerciseById(id) {
  const base = EXERCISES.find((e) => e.id === id) || state.customExercises.find((e) => e.id === id);
  if (!base) return null;
  return { ...base, ...(state.exOverrides[id] || {}) };
}

export function demoUrl(ex) {
  return (ex && ex.demo) || demoSearchUrl(ex ? ex.name : '');
}

const LOWER = /\b(squat|lunge|leg|deadlift|rdl|calf|calves|glute|hip|hamstring|quad|step-?up|swing|thrust|adduct|abduct)\b/i;
const CORE = /\b(plank|crunch|ab|abs|core|sit-?up|leg raise|russian twist)\b/i;

/** Returns the id of a library exercise, creating a custom one for unknown names. */
export function ensureExercise(name, libId, hint = {}) {
  if (libId && exerciseById(libId)) return libId;
  const id = 'c-' + slug(name);
  if (!state.customExercises.find((e) => e.id === id)) {
    const n = name.toLowerCase();
    state.customExercises.push({
      id, name, custom: true,
      equip: /dumbbell|\bdb\b/.test(n) ? 'dumbbell' : /cable/.test(n) ? 'cable' : /barbell|\bbb\b/.test(n) ? 'barbell' : /machine/.test(n) ? 'machine' : 'other',
      region: LOWER.test(n) ? 'lower' : CORE.test(n) ? 'core' : 'upper',
      perHand: /dumbbell|\bdb\b/.test(n) && !/goblet|single|one[- ]arm/.test(n),
      bw: !!hint.bw,
    });
  }
  return id;
}

// ---- Routines --------------------------------------------------------------

export function newId(prefix) {
  return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function emptyRoutine(name = 'New routine') {
  return {
    id: newId('r'), name, subtitle: '', note: '', days: [],
    warmup: { runMin: 10, stretches: DEFAULT_WARMUP_STRETCHES.map((s) => ({ ...s })) },
    cooldown: { runMin: 5, stretches: DEFAULT_COOLDOWN_STRETCHES.map((s) => ({ ...s })) },
    items: [],
  };
}

export function routineExercise(exId, opts = {}) {
  const ex = exerciseById(exId);
  const n = opts.sets || 3;
  return {
    exId, name: ex ? ex.name : opts.name || 'Exercise',
    alts: opts.alts || [], variant: opts.variant || '', note: opts.note || '',
    repMin: opts.repMin ?? 8, repMax: opts.repMax ?? 12, perSide: !!opts.perSide,
    restSec: opts.restSec ?? null,
    sets: opts.setList || Array.from({ length: n }, () => ({ w: null, r: opts.repMin ?? 8 })),
  };
}

/** Builds stored routines from a parsed plan (see parser.js). */
export function routinesFromPlan(plan) {
  if (plan.progression) {
    state.settings.upperIncLb = plan.progression.upperLb;
    state.settings.lowerIncLb = plan.progression.lowerLb;
  }
  return plan.routines.map((pr) => {
    const r = emptyRoutine(pr.name);
    r.subtitle = pr.subtitle; r.note = pr.note; r.days = pr.days;
    r.warmup.runMin = pr.warmupMin; r.cooldown.runMin = pr.cooldownMin;
    r.items = pr.items.map((it) => ({
      type: it.type,
      exercises: it.exercises.map((e) => {
        const exId = ensureExercise(e.name, e.libId, { bw: e.bodyweightSets && e.sets.every((s) => !s.w) });
        const alts = e.alts.map((a) => ensureExercise(a, null));
        return routineExercise(exId, {
          name: e.name, alts, variant: e.variant, note: e.note, repMin: e.repMin, repMax: e.repMax,
          perSide: e.perSide, restSec: e.restSec, setList: e.sets.map((s) => ({ w: s.w, r: s.r })),
        });
      }),
    }));
    return r;
  });
}

export function routinesFromTemplate(tpl) {
  return tpl.routines.map((t) => {
    const r = emptyRoutine(t.name);
    r.subtitle = t.subtitle;
    r.items = t.items.map((it) => {
      const group = Array.isArray(it[0]) ? it : [it];
      return {
        type: group.length > 1 ? 'superset' : 'single',
        exercises: group.map(([name, sets, repMin, repMax, restSec]) => {
          const id = ensureExercise(name, slug(name));
          return routineExercise(id, { sets, repMin, repMax, restSec });
        }),
      };
    });
    return r;
  });
}

// ---- History lookups ---------------------------------------------------------

/** Sets from the most recent finished session that did this exercise. */
export function lastSetsFor(exId) {
  for (let i = state.sessions.length - 1; i >= 0; i--) {
    for (const it of state.sessions[i].items) {
      for (const e of it.exercises) if (e.exId === exId && e.sets.some((s) => s.done)) return { sets: e.sets, date: state.sessions[i].date };
    }
  }
  return null;
}

export function lifetimeLb() {
  return state.sessions.reduce((t, s) => t + (s.totalLb || 0), 0);
}
