// Zoo-Lift app: screens, navigation and actions.
import * as store from './store.js';
import { THEMES, TEMPLATES, ANIMALS, STRETCHES } from './data.js';
import { parsePlan } from './parser.js';
import {
  toDisplay, fromDisplay, fmtNum, fmtWeight, sessionVolume, exerciseVolume, closestAnimal, funMultiple,
  lifetimeProgress, newlyPassed, progressionSuggestion, isoDate, weekStart,
} from './logic.js';
import { animalSvg } from './animals.js';
import { esc, ICON, toast, Native, openLink, lineChart, shortDate, longDate, fmtClock, fmtRest } from './ui.js';

const S = () => store.get();
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Screen state that isn't saved.
const ui = {
  route: 'home', params: {}, stack: [],
  sheet: null, // { kind, ...data }
  importText: '', importPlan: null,
  openNotes: {}, histEx: null, exSearch: '', pickerSearch: '',
  summary: null,
};

// ---------------------------------------------------------------------------
// Navigation

function go(route, params = {}, { replace = false } = {}) {
  if (!replace) ui.stack.push({ route: ui.route, params: ui.params });
  ui.route = route; ui.params = params; ui.sheet = null;
  render(true);
}
function goBack() {
  if (ui.sheet) { ui.sheet = null; render(); return true; }
  const prev = ui.stack.pop();
  if (!prev) return false;
  ui.route = prev.route; ui.params = prev.params;
  render(true);
  return true;
}
function goTab(route) { ui.stack = []; ui.route = route; ui.params = {}; ui.sheet = null; render(true); }

window.ZL = {
  back() {
    if (ui.sheet) { ui.sheet = null; render(); return true; }
    if (ui.route === 'session') { ui.stack = []; ui.route = 'home'; render(true); return true; }
    if (ui.route === 'summary') { closeSummary(); return true; }
    if (ui.stack.length) return goBack();
    if (ui.route !== 'home' && S().profile) { goTab('home'); return true; }
    return false;
  },
  onFileOpened(text) {
    if (!text) { toast("Couldn't read that file."); return; }
    if (!confirm('Replace everything in Zoo-Lift with this backup?')) return;
    const err = store.importJson(text);
    if (err) toast(err); else { applyTheme(); scheduleReminder(); toast('Backup restored'); goTab('home'); }
  },
  onFileSaved(result) {
    if (result === 'ok') toast('Backup saved');
    else if (result === 'error') toast("Couldn't save the backup");
  },
};

// ---------------------------------------------------------------------------
// Theme + reminder

function applyTheme() {
  const t = THEMES[S().settings.theme] || THEMES.Sunset;
  const r = document.documentElement.style;
  r.setProperty('--bg', t.bg); r.setProperty('--card', t.card); r.setProperty('--card2', t.card2);
  r.setProperty('--line', t.line); r.setProperty('--text', t.text); r.setProperty('--muted', t.muted);
  r.setProperty('--accent', t.accent); r.setProperty('--on-accent', t.onAccent); r.setProperty('--accent-text', t.accentText);
  r.setProperty('--done', t.done);
  document.documentElement.style.colorScheme = t.dark ? 'dark' : 'light';
  Native.call('setBars', t.bg, !t.dark);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = t.bg;
}

function scheduleReminder() {
  const st = S();
  const rem = st.settings.reminder;
  if (!st.profile) return;
  if (rem.on) {
    Native.call('scheduleWeighIn', rem.day + 1, rem.hour, rem.minute, 'Weekly weigh-in',
      `Morning, ${st.profile.name}. Time for your weekly weigh-in.`);
  } else {
    Native.call('cancelWeighIn');
  }
}

// ---------------------------------------------------------------------------
// Render

let lastRoute = null;
function render(scrollTop = false) {
  const app = document.getElementById('app');
  const st = S();
  let html;
  try {
    if (!st.profile) html = screenOnboarding();
    else {
      const fn = SCREENS[ui.route] || SCREENS.home;
      html = fn(ui.params);
    }
  } catch (e) {
    console.error(e);
    ui.sheet = null;
    html = `<section class="screen no-tabs"><h1>Something went wrong</h1><p class="muted">Your data is still saved. Export a backup, then go back home.</p>
      <button class="btn block" data-act="export">Export backup</button><button class="btn ghost block" data-act="tab" data-route="home">Back home</button>
      <p class="tiny muted">${esc(e.message)}</p></section>`;
  }
  app.innerHTML = html;
  document.getElementById('sheet-root').innerHTML = ui.sheet ? renderSheet() : '';
  if (scrollTop || lastRoute !== ui.route) window.scrollTo(0, 0);
  lastRoute = ui.route;
  tickRest();
}

function tabs(active) {
  const b = (route, icon, label) => `<button data-act="tab" data-route="${route}" class="${active === route ? 'on' : ''}" ${active === route ? 'aria-current="page"' : ''}>${icon}${label}</button>`;
  return `<nav class="tabs" aria-label="Main">${b('home', ICON.workout, 'Workout')}${b('history', ICON.history, 'History')}${b('zoo', ICON.zoo, zooTitle())}</nav>`;
}

function zooTitle() { return `${S().profile.name}'s Zoo`; }
function unit() { return S().settings.unit === 'kg' ? 'kg' : 'lb'; }
function w(lb) { return lb == null ? '' : toDisplay(lb, unit()); }
function greet() {
  const h = new Date().getHours();
  return h < 12 ? 'Morning' : h < 18 ? 'Afternoon' : 'Evening';
}

// ---------------------------------------------------------------------------
// Onboarding

const onboard = { name: '', weight: '', unit: 'lb' };
function screenOnboarding() {
  const ready = onboard.name.trim() && +onboard.weight > 0;
  return `<section class="screen no-tabs">
    <div class="center" style="padding-top:8px">${animalSvg('african-elephant', 170, 'Elephant mascot')}</div>
    <div class="center stack tight"><h1>Welcome to Zoo-Lift</h1><p class="muted">Two quick things and you're ready to lift.</p></div>
    <div class="card">
      <label class="field">First name<input class="input" data-bind="onboard.name" value="${esc(onboard.name)}" autocomplete="given-name" placeholder="Your first name"></label>
      <div class="field"><label for="ob-w">Body weight</label>
        <div class="row"><input id="ob-w" class="input grow" inputmode="decimal" data-bind="onboard.weight" value="${esc(onboard.weight)}" placeholder="0">
          <div class="seg" role="group" aria-label="Weight unit"><button data-act="ob-unit" data-u="lb" class="${onboard.unit === 'lb' ? 'on' : ''}">lb</button><button data-act="ob-unit" data-u="kg" class="${onboard.unit === 'kg' ? 'on' : ''}">kg</button></div></div>
        <span class="tiny muted">Your first weigh-in. Also sets the weight unit for the whole app.</span></div>
    </div>
    <div class="card soft"><div class="row">${ICON.bell}<span class="small bold grow">${Native.has() ? "Every Sunday at 8:00 AM you'll get a reminder to log your weight. You can change it in Settings." : "Every Sunday the home screen will remind you to log your weight. You can change the day in Settings."}</span></div></div>
    <button class="btn big block" data-act="ob-done" ${ready ? '' : 'disabled'} id="ob-done">${ready ? `Let's lift, ${esc(onboard.name.trim())}!` : 'Enter your name and weight'}</button>
  </section>`;
}

// ---------------------------------------------------------------------------
// Home

function todayRoutines() {
  const d = new Date().getDay();
  return S().routines.filter((r) => r.days.includes(d));
}

function screenHome() {
  const st = S();
  const today = todayRoutines();
  const name = st.profile.name;
  const line = st.active ? 'Your workout is waiting.' : today.length ? `It's ${today.map((r) => esc(r.name)).join(' or ')} day.` : st.routines.length ? 'Pick a routine to start.' : "Let's set up your first routine.";
  let html = `<section class="screen">
    <div class="top"><div class="titles"><span class="eyebrow">${esc(DAY_LONG[new Date().getDay()])}</span><h1>${greet()}, ${esc(name)}</h1><p class="muted">${line}</p></div>
      <button class="icon-btn" data-act="go" data-route="settings" aria-label="Settings">${ICON.gear}</button></div>`;
  if (st.active) {
    html += `<button class="card tap" data-act="resume" style="background:var(--accent);color:var(--on-accent);border:none"><span class="eyebrow" style="color:inherit">In progress</span><h2>${esc(st.active.routineName)}</h2><span class="small bold">Tap to keep going</span></button>`;
  }
  if (weighInDue()) {
    html += `<div class="card soft"><div class="row">${ICON.scale}<div class="grow"><h3>Weigh-in day, ${esc(name)}</h3><p class="small muted">Log this week's weight.</p></div><button class="btn sm" data-act="log-weight">Log</button></div></div>`;
  }
  if (!st.routines.length) {
    html += `<div class="card"><h2>Add your routines</h2><p class="muted small">Paste your plan from Obsidian, start from a template, or build one from scratch.</p>
      <button class="btn block" data-act="new-routine">${ICON.plus}New routine</button></div>`;
  } else {
    const ordered = [...today, ...st.routines.filter((r) => !today.includes(r))];
    for (const r of ordered) {
      const isToday = today.includes(r);
      const count = r.items.reduce((t, it) => t + it.exercises.length, 0);
      const last = [...st.sessions].reverse().find((s) => s.routineId === r.id);
      html += `<div class="card ${isToday ? '' : ''}">
        <div class="row between"><div class="grow"><span class="eyebrow">${isToday ? 'Today' : r.days.length ? r.days.map((d) => DAY_SHORT[d]).join(' · ') : 'Any day'}</span>
          <h2>${esc(r.name)}</h2>${r.subtitle ? `<p class="small muted">${esc(r.subtitle)}</p>` : ''}</div>
          <button class="icon-btn" data-act="go" data-route="routine" data-id="${esc(r.id)}" aria-label="Edit ${esc(r.name)}">${ICON.edit}</button></div>
        <p class="small muted">${count} exercises${last ? ` · last done ${esc(shortDate(last.date))}` : ''}</p>
        <button class="btn block ${isToday || st.active ? '' : 'soft'}" data-act="start" data-id="${esc(r.id)}" ${st.active ? 'disabled' : ''}>Start ${esc(r.name)}</button></div>`;
    }
    html += `<button class="btn ghost block" data-act="new-routine">${ICON.plus}New routine</button>`;
  }
  html += `</section>${tabs('home')}`;
  return html;
}

function weighInDue() {
  const st = S();
  const ws = isoDate(weekStart(new Date()));
  const has = st.weights.some((x) => x.date >= ws);
  return !has && new Date().getDay() === st.settings.reminder.day;
}

// ---------------------------------------------------------------------------
// Routine editor

function findRoutine(id) { return S().routines.find((r) => r.id === id); }

/** Label for an exercise: "3" for a single, "B2" for the 2nd exercise of the 2nd superset. */
function itemTag(items, ii, ei) {
  if (items[ii].type !== 'superset') return String(ii + 1);
  const n = items.slice(0, ii + 1).filter((it) => it.type === 'superset').length;
  return String.fromCharCode(64 + Math.min(n, 26)) + (ei + 1);
}

function screenRoutine({ id }) {
  const r = findRoutine(id);
  if (!r) return screenHome();
  const days = DAY_SHORT.map((d, i) => `<button class="chip ${r.days.includes(i) ? 'on' : ''}" data-act="toggle-day" data-id="${esc(r.id)}" data-day="${i}" aria-pressed="${r.days.includes(i)}">${d}</button>`).join('');
  let html = `<section class="screen no-tabs">
    <div class="row"><button class="icon-btn" data-act="back" aria-label="Back">${ICON.back}</button><h1 class="grow" style="font-size:26px">Edit routine</h1></div>
    <div class="card">
      <label class="field">Name<input class="input" data-bind="routine.name" data-id="${esc(r.id)}" value="${esc(r.name)}"></label>
      <label class="field">Subtitle<input class="input" data-bind="routine.subtitle" data-id="${esc(r.id)}" value="${esc(r.subtitle)}" placeholder="e.g. Push & quads"></label>
      <div class="field">Days<div class="row wrap">${days}</div></div>
      <label class="field">Routine note<input class="input" data-bind="routine.note" data-id="${esc(r.id)}" value="${esc(r.note)}" placeholder="e.g. Take sets close to failure"></label>
    </div>
    ${phaseEditor(r, 'warmup', 'Warm-up', 'Run', STRETCHES.dynamic)}
    <h2 style="margin-top:6px">Exercises</h2>`;
  r.items.forEach((it, ii) => {
    const sup = it.type === 'superset';
    html += `<div class="card ${sup ? 'superset' : ''}">`;
    if (sup) html += `<div class="row between"><span class="eyebrow">Superset</span><button class="chip" data-act="unlink" data-id="${esc(r.id)}" data-i="${ii}">Split up</button></div>`;
    it.exercises.forEach((e, ei) => {
      const lib = store.exerciseById(e.exId);
      html += `${ei ? '<div class="divider"></div>' : ''}<div class="stack">
        <div class="row"><span class="tag">${itemTag(r.items, ii, ei)}</span><div class="grow"><div class="ex-name">${esc(e.name)}</div>
          <div class="tiny muted">${e.sets.length} sets · ${esc(e.repMin ?? '?')}${e.repMax && e.repMax !== e.repMin ? '–' + esc(e.repMax) : ''} reps${e.perSide ? ' per side' : ''} · rest ${esc(fmtRest(e.restSec ?? S().settings.restDefault))}${lib && lib.perHand ? ' · per hand' : ''}${lib && lib.bw ? ' · bodyweight' : ''}</div></div>
          <button class="icon-btn" data-act="edit-ex" data-id="${esc(r.id)}" data-i="${ii}" data-j="${ei}" aria-label="Edit ${esc(e.name)}">${ICON.edit}</button></div>
        ${e.alts.length ? `<p class="tiny muted">${ICON.swap.replace('width="22" height="22"', 'width="14" height="14"')} Swap: ${e.alts.map((a) => esc((store.exerciseById(a) || {}).name || a)).join(', ')}</p>` : ''}
      </div>`;
    });
    html += `<div class="row wrap">
      <button class="chip" data-act="move-item" data-id="${esc(r.id)}" data-i="${ii}" data-dir="-1" aria-label="Move up" ${ii === 0 ? 'disabled' : ''}>${ICON.up}</button>
      <button class="chip" data-act="move-item" data-id="${esc(r.id)}" data-i="${ii}" data-dir="1" aria-label="Move down" ${ii === r.items.length - 1 ? 'disabled' : ''}>${ICON.down}</button>
      ${ii < r.items.length - 1 ? `<button class="chip" data-act="link-next" data-id="${esc(r.id)}" data-i="${ii}">${ICON.link2} Superset with next</button>` : ''}
      <button class="chip" data-act="del-item" data-id="${esc(r.id)}" data-i="${ii}" aria-label="Remove">${ICON.trash}</button></div></div>`;
  });
  html += `<button class="btn ghost block" data-act="pick-ex" data-id="${esc(r.id)}">${ICON.plus}Add exercise</button>
    ${phaseEditor(r, 'cooldown', 'Cool-down', 'Walk/run', STRETCHES.static)}
    <button class="btn danger block" data-act="del-routine" data-id="${esc(r.id)}">Delete routine</button>
  </section>`;
  return html;
}

function phaseEditor(r, key, title, runLabel, pool) {
  const p = r[key];
  const list = p.stretches.map((s, i) => `<div class="check-row"><div class="grow"><div class="bold">${esc(s.name)}</div><div class="tiny muted">${esc(s.amount || '')}</div></div>
    <button class="icon-btn plain" data-act="del-stretch" data-id="${esc(r.id)}" data-k="${key}" data-i="${i}" aria-label="Remove ${esc(s.name)}">${ICON.trash}</button></div>`).join('');
  const missing = pool.filter((s) => !p.stretches.some((x) => x.name === s.name));
  return `<div class="card"><div class="row between"><h2>${title}</h2>
      <label class="row small bold">${runLabel} <input class="num-input" style="width:60px" inputmode="numeric" data-bind="routine.${key}.runMin" data-id="${esc(r.id)}" value="${esc(p.runMin)}"> min</label></div>
    <div>${list || '<p class="small muted">No stretches.</p>'}</div>
    ${missing.length ? `<div class="row wrap">${missing.map((s) => `<button class="chip" data-act="add-stretch" data-id="${esc(r.id)}" data-k="${key}" data-name="${esc(s.name)}">${ICON.plus.replace('width="22" height="22"', 'width="14" height="14"')} ${esc(s.name)}</button>`).join('')}</div>` : ''}
  </div>`;
}

// ---------------------------------------------------------------------------
// Import

function screenImport() {
  const plan = ui.importPlan;
  let html = `<section class="screen no-tabs">
    <div class="row"><button class="icon-btn" data-act="back" aria-label="Back">${ICON.back}</button><h1 class="grow" style="font-size:26px">Paste my plan</h1></div>
    <p class="muted small">Copy your plan from Obsidian (or any notes app) and paste it here. Days, exercises, sets, rest, form notes, supersets and "(or …)" swaps are picked up.</p>
    <textarea class="textarea" data-bind="importText" placeholder="## Day 1: Workout A&#10;#### 1. Low-Incline Dumbbell Press&#10;- Protocol: 3 Sets x 6–10 Reps | 2 min rest&#10;- Set 1: 35 lbs x 10 reps">${esc(ui.importText)}</textarea>
    <button class="btn block" data-act="parse-plan">Read my plan</button>`;
  if (plan) {
    if (!plan.routines.length) {
      html += `<div class="card soft"><p class="bold">${esc(plan.warnings[0] || 'Nothing found.')}</p></div>`;
    } else {
      html += `<h2>Here's what I found</h2>`;
      for (const r of plan.routines) {
        html += `<div class="card"><div><span class="eyebrow">${r.days.length ? r.days.map((d) => DAY_SHORT[d]).join(' · ') : 'Any day'}</span><h2>${esc(r.name)}</h2>${r.subtitle ? `<p class="small muted">${esc(r.subtitle)}</p>` : ''}</div>
          <p class="tiny muted">Warm-up run ${r.warmupMin} min · cool-down ${r.cooldownMin} min</p>`;
        r.items.forEach((it, i) => {
          html += `<div class="stack tight" style="${it.type === 'superset' ? 'border-left:3px solid var(--accent);padding-left:10px' : ''}">${it.type === 'superset' ? '<span class="eyebrow">Superset</span>' : ''}`;
          for (const e of it.exercises) {
            const sets = e.sets.map((s) => `${s.w == null ? '__' : w(s.w)}×${s.r ?? '__'}`).join(', ');
            html += `<div><span class="bold">${i + 1}. ${esc(e.name)}</span>${e.libId ? '' : ' <span class="pill">new</span>'}
              <div class="tiny muted">${e.sets.length} × ${esc(e.repMin ?? '?')}${e.repMax && e.repMax !== e.repMin ? '–' + esc(e.repMax) : ''}${e.perSide ? ' per side' : ''}${e.restSec ? ' · rest ' + esc(fmtRest(e.restSec)) : ''} · ${esc(sets)} ${unit()}</div>
              ${e.alts.length ? `<div class="tiny accent bold">⇄ Swap: ${e.alts.map(esc).join(', ')}</div>` : ''}
              ${e.variant ? `<div class="tiny muted">Note: ${esc(e.variant)}</div>` : ''}</div>`;
          }
          html += '</div>';
        });
        html += '</div>';
      }
      if (plan.progression) html += `<div class="card soft"><p class="small bold">Progression rule found: +${plan.progression.upperLb} lb upper body, +${plan.progression.lowerLb} lb lower body when you hit the top of the rep range on every set.</p></div>`;
      if (plan.warnings.length) html += `<div class="card soft">${plan.warnings.map((x) => `<p class="small">${esc(x)}</p>`).join('')}</div>`;
      html += `<p class="small muted">Anything wrong? Save, then fix it in the routine editor.</p>
        <button class="btn big block" data-act="save-plan">Save ${plan.routines.length} routine${plan.routines.length > 1 ? 's' : ''}</button>`;
    }
  }
  html += '</section>';
  return html;
}

// ---------------------------------------------------------------------------
// Templates

function screenTemplates() {
  let html = `<section class="screen no-tabs"><div class="row"><button class="icon-btn" data-act="back" aria-label="Back">${ICON.back}</button><h1 class="grow" style="font-size:26px">Templates</h1></div>
    <p class="muted small">Starting points for when you want to switch things up. Everything is editable after you add it.</p>`;
  for (const t of TEMPLATES) {
    html += `<div class="card"><h2>${esc(t.name)}</h2><p class="small muted">${esc(t.blurb)}</p>`;
    for (const r of t.routines) {
      const names = r.items.map((it) => (Array.isArray(it[0]) ? it.map((x) => x[0]).join(' + ') : it[0])).join(' · ');
      html += `<p class="small"><span class="bold">${esc(r.name)}:</span> <span class="muted">${esc(names)}</span></p>`;
    }
    html += `<button class="btn soft block" data-act="add-template" data-id="${esc(t.id)}">Add ${t.routines.length} routines</button></div>`;
  }
  return html + '</section>';
}

// ---------------------------------------------------------------------------
// Session

function sessionExercise(re) {
  const lib = store.exerciseById(re.exId) || { name: re.name, region: 'upper' };
  const last = store.lastSetsFor(re.exId);
  const prev = last ? last.sets : null;
  const exInfo = { ...lib, repMin: re.repMin, repMax: re.repMax, sets: re.sets };
  const suggestion = progressionSuggestion(exInfo, prev, S().settings);
  return {
    exId: re.exId, name: lib.name, perHand: !!lib.perHand, bw: !!lib.bw, region: lib.region || 'upper',
    repMin: re.repMin, repMax: re.repMax, perSide: re.perSide, restSec: re.restSec, note: re.note, variant: re.variant,
    alts: [...re.alts], prev: prev ? prev.map((s) => ({ w: s.w, r: s.r, done: s.done })) : null, suggestion,
    sets: re.sets.map((ps, i) => {
      const l = prev && prev[i] && prev[i].done ? prev[i] : null;
      return { w: l ? l.w : ps.w, r: l ? l.r : ps.r, done: false };
    }),
  };
}

function startSession(routineId) {
  const r = findRoutine(routineId);
  if (!r) return;
  const lastSame = [...S().sessions].reverse().find((s) => s.routineId === r.id);
  store.update((st) => {
    st.active = {
      id: store.newId('s'), routineId: r.id, routineName: r.name, date: isoDate(new Date()), startedAt: Date.now(), phase: 'warmup',
      warmup: { runMin: lastSame?.warmup?.runMin ?? r.warmup.runMin, runDone: false, stretches: r.warmup.stretches.map((s) => ({ ...s, done: false })) },
      cooldown: { runMin: lastSame?.cooldown?.runMin ?? r.cooldown.runMin, runDone: false, stretches: r.cooldown.stretches.map((s) => ({ ...s, done: false })) },
      note: r.note,
      items: r.items.map((it) => ({ type: it.type, exercises: it.exercises.map(sessionExercise) })),
      rest: null, runTimer: null,
    };
  });
  keepAwake(true);
  ui.stack = [];
  go('session', {}, { replace: true });
}

function nextSet(sess) {
  for (let ii = 0; ii < sess.items.length; ii++) {
    const it = sess.items[ii];
    const rounds = Math.max(...it.exercises.map((e) => e.sets.length));
    if (it.type === 'superset') {
      for (let k = 0; k < rounds; k++) for (let ei = 0; ei < it.exercises.length; ei++) {
        const s = it.exercises[ei].sets[k];
        if (s && !s.done) return { ii, ei, k };
      }
    } else {
      const k = it.exercises[0].sets.findIndex((s) => !s.done);
      if (k >= 0) return { ii, ei: 0, k };
    }
  }
  return null;
}

function screenSession() {
  const sess = S().active;
  if (!sess) return screenHome();
  if (sess.phase === 'warmup' || sess.phase === 'cooldown') return screenPhase(sess);
  return screenWorkout(sess);
}

function screenPhase(sess) {
  const key = sess.phase;
  const p = sess[key];
  const isWarm = key === 'warmup';
  const total = p.stretches.length + 1;
  const done = p.stretches.filter((s) => s.done).length + (p.runDone ? 1 : 0);
  const timer = sess.runTimer && sess.runTimer.phase === key ? sess.runTimer : null;
  const box = (on) => `class="checkbox ${on ? 'on' : ''}"`;
  return `<section class="screen no-tabs">
    <div class="top"><div class="titles"><span class="eyebrow">${isWarm ? 'Step 1 · Warm-up' : 'Last step · Cool-down'} · ${done} of ${total} done</span><h1>${esc(sess.routineName)}</h1></div>
      ${isWarm ? `<button class="btn ghost sm" data-act="phase-next">Skip</button>` : ''}</div>
    <div class="card">
      <div class="row">${ICON.run}<h2 class="grow">${isWarm ? 'Warm-up run' : 'Cool-down walk/run'}</h2>
        <button ${box(p.runDone)} data-act="toggle-run" aria-label="${p.runDone ? 'Uncheck' : 'Check off'} the run">${p.runDone ? ICON.check : ''}</button></div>
      <div class="row">
        <button class="icon-btn" data-act="run-min" data-d="-1" aria-label="One minute less">${ICON.minus}</button>
        <div class="grow center">${timer ? `<span class="big-number" style="font-size:40px" id="run-left">${fmtClock((timer.endsAt - Date.now()) / 1000)}</span>` : `<span class="big-number" style="font-size:40px">${esc(p.runMin)}</span><span class="bold"> min</span>`}</div>
        <button class="icon-btn" data-act="run-min" data-d="1" aria-label="One minute more">${ICON.plus}</button>
        <button class="btn sm" data-act="run-timer">${timer ? 'Stop' : 'Start'}</button>
      </div>
      <span class="tiny muted">Change it each workout · saved to your history · not counted in the animal total</span>
    </div>
    <div class="card"><h2>${isWarm ? 'Stretches' : 'Static stretches'}</h2><div>
      ${p.stretches.map((s, i) => `<div class="check-row"><div class="grow"><div class="bold">${esc(s.name)}</div><div class="tiny muted">${esc(s.amount || '')}</div></div>
        <button class="chip" data-act="demo-name" data-name="${esc(s.name + ' stretch')}" aria-label="Watch ${esc(s.name)} demo">${ICON.play}Demo</button>
        <button ${box(s.done)} data-act="toggle-stretch" data-i="${i}" aria-label="${s.done ? 'Uncheck' : 'Check off'} ${esc(s.name)}">${s.done ? ICON.check : ''}</button></div>`).join('') || '<p class="small muted">No stretches in this routine.</p>'}
    </div></div>
    ${isWarm ? `<button class="btn big block" data-act="phase-next">Start workout</button>` : `<button class="btn big block" data-act="finish">Finish &amp; see your animal</button><button class="btn ghost block" data-act="phase-back">Back to exercises</button>`}
  </section>`;
}

const FINISH_CTA = `<div class="bottom-cta"><button class="btn big block" data-act="phase-next">Finish</button></div>`;

function screenWorkout(sess) {
  const cur = nextSet(sess);
  const done = sess.items.filter((it) => it.exercises.every((e) => e.sets.every((s) => s.done))).length;
  const elapsed = Math.floor((Date.now() - sess.startedAt) / 60000);
  let html = `<section class="screen no-tabs with-bar">
    <div class="top"><div class="titles"><span class="eyebrow">${esc(DAY_LONG[new Date().getDay()])} · ${elapsed} min</span><h1>${esc(sess.routineName)}</h1>${sess.note ? `<p class="small muted">${esc(sess.note)}</p>` : ''}</div></div>`;
  sess.items.forEach((it, ii) => {
    const sup = it.type === 'superset';
    const allDone = it.exercises.every((e) => e.sets.every((s) => s.done));
    html += `<div class="card ${sup && !allDone ? 'superset' : ''} ${allDone ? 'done' : ''}" id="item-${ii}">`;
    if (sup) {
      const rounds = Math.max(...it.exercises.map((e) => e.sets.length));
      const roundNow = cur && cur.ii === ii ? cur.k + 1 : allDone ? rounds : 1;
      html += `<div class="row between"><span class="eyebrow">Superset</span><span class="tiny bold muted">Round ${roundNow} of ${rounds}</span></div>`;
    }
    it.exercises.forEach((e, ei) => {
      const tag = itemTag(sess.items, ii, ei);
      const noteOpen = ui.openNotes[`${ii}-${ei}`];
      const ev = exerciseVolume(e);
      html += `${ei ? '<div class="divider"></div>' : ''}<div class="stack">
        <div class="ex-head"><span class="tag">${tag}</span><div class="grow"><div class="ex-name">${esc(e.name)}</div>
          <div class="tiny muted">${esc(e.repMin ?? '?')}${e.repMax && e.repMax !== e.repMin ? '–' + esc(e.repMax) : ''} reps${e.perSide ? ' per side' : ''} · rest ${esc(fmtRest(restFor(sess, ii, ei, 0, true)))}${e.perHand ? ' · per hand, counts ×2' : ''}${e.bw ? ' · bodyweight' : ''}${e.variant ? ' · ' + esc(e.variant) : ''}</div></div>
          <button class="chip" data-act="demo" data-ii="${ii}" data-ei="${ei}" aria-label="Watch ${esc(e.name)} demo">${ICON.play}Demo</button></div>
        <div class="row wrap">
          ${e.note ? `<button class="chip ${noteOpen ? 'on' : ''}" data-act="toggle-note" data-key="${ii}-${ei}" aria-expanded="${!!noteOpen}">${ICON.note.replace('width="22" height="22"', 'width="16" height="16"')}Form</button>` : ''}
          ${e.alts.length ? `<button class="chip" data-act="swap" data-ii="${ii}" data-ei="${ei}">${ICON.swap.replace('width="22" height="22"', 'width="16" height="16"')}Swap</button>` : ''}
          ${ev ? `<span class="pill">${fmtNum(toDisplay(ev, unit()))} ${unit()} lifted</span>` : ''}
        </div>
        ${noteOpen ? `<div class="note-box">${esc(e.note)}</div>` : ''}
        ${e.suggestion ? `<div class="suggest"><span class="grow">↑ Hit ${esc(e.suggestion.hit.join('/'))} last time. Try <span class="accent">${esc(fmtWeight(e.suggestion.to, unit()))}</span> × ${e.suggestion.reps}</span><button class="btn sm" data-act="apply-sugg" data-ii="${ii}" data-ei="${ei}">Apply</button><button class="icon-btn plain" data-act="dismiss-sugg" data-ii="${ii}" data-ei="${ei}" aria-label="Dismiss">✕</button></div>` : ''}
        <div class="sets-head"><span>SET</span><span>LAST</span><span class="center">${unit().toUpperCase()}</span><span class="center">REPS</span><span></span></div>
        ${e.sets.map((s, k) => {
          const isCur = cur && cur.ii === ii && cur.ei === ei && cur.k === k;
          const p = e.prev && e.prev[k];
          const prevTxt = p && p.done ? `${p.w == null ? '–' : w(p.w)} × ${p.r ?? '–'}` : '–';
          return `<div class="set-row ${s.done ? 'done' : isCur ? 'current' : ''}">
            <span class="num">${k + 1}</span><span class="prev">${esc(prevTxt)}</span>
            <input class="num-input" inputmode="decimal" aria-label="Set ${k + 1} weight" data-bind="set.w" data-ii="${ii}" data-ei="${ei}" data-k="${k}" value="${s.w == null ? '' : esc(w(s.w))}" placeholder="${e.bw ? 'BW' : ''}">
            <input class="num-input" inputmode="numeric" aria-label="Set ${k + 1} reps" data-bind="set.r" data-ii="${ii}" data-ei="${ei}" data-k="${k}" value="${s.r == null ? '' : esc(s.r)}">
            <button class="checkbox ${s.done ? 'on' : isCur ? 'current' : ''}" data-act="check-set" data-ii="${ii}" data-ei="${ei}" data-k="${k}" aria-label="${s.done ? 'Uncheck' : 'Check off'} set ${k + 1}">${s.done ? ICON.check : ''}</button>
          </div>`;
        }).join('')}
        <div class="row"><button class="chip" data-act="add-set" data-ii="${ii}" data-ei="${ei}">${ICON.plus.replace('width="22" height="22"', 'width="14" height="14"')} Set</button>
          ${e.sets.length > 1 ? `<button class="chip" data-act="remove-set" data-ii="${ii}" data-ei="${ei}">${ICON.minus.replace('width="22" height="22"', 'width="14" height="14"')} Set</button>` : ''}</div>
      </div>`;
    });
    html += '</div>';
  });
  html += `<p class="small muted center">${done} of ${sess.items.length} done · Finish takes you to the cool-down</p></section>`;
  html += sess.rest ? restBar(sess) : FINISH_CTA;
  return html;
}

/** One native buzz for whichever timer ends next (rest or run), so it fires with the screen off. */
function syncAlarm() {
  const a = S().active;
  const ends = [a && a.rest && a.rest.endsAt, a && a.runTimer && a.runTimer.endsAt].filter(Boolean);
  const next = ends.length ? Math.min(...ends) - Date.now() : 0;
  Native.call('restAlarm', next > 0 ? Math.round(next) : 0);
}

function restFor(sess, ii, ei, k, forLabel = false) {
  const it = sess.items[ii];
  const e = it.exercises[ei];
  const long = e.restSec ?? S().settings.restDefault;
  if (forLabel) return long;
  if (it.type === 'superset') {
    // Short rest while another exercise in this round is still to do; the full rest after the round.
    const laterInRound = it.exercises.some((x, xi) => xi !== ei && x.sets[k] && !x.sets[k].done);
    if (laterInRound) return S().settings.supersetShortRest;
  }
  return long;
}

function restBar(sess) {
  const r = sess.rest;
  const left = Math.max(0, (r.endsAt - Date.now()) / 1000);
  const kind = r.kind || (r.label || 'Rest').replace(/, then .*$/, '');
  return `<div class="restbar" role="timer" aria-live="off">
    <div class="rb-top">${ICON.timer}<span class="time" id="rest-left">${fmtClock(left)}</span>
      <span class="rb-kind">${esc(kind)}</span></div>
    <div class="rb-btns"><button data-act="rest-adj" data-d="-15" aria-label="15 seconds less">−15s</button><button data-act="rest-adj" data-d="15" aria-label="15 seconds more">+15s</button>
    <button data-act="rest-skip" aria-label="Skip rest">Skip</button></div>
    <div class="bar" id="rest-bar" style="width:${Math.min(100, (left / r.total) * 100)}%"></div></div>`;
}

let restTimer = null, restBuzzed = null;
function tickRest() {
  clearInterval(restTimer);
  const sess = S().active;
  if (!sess || ui.route !== 'session') return;
  const hasRest = sess.phase === 'workout' && sess.rest;
  const hasRun = sess.runTimer && sess.runTimer.phase === sess.phase;
  if (!hasRest && !hasRun) return;
  restTimer = setInterval(() => {
    const now = Date.now();
    const st = S().active;
    if (!st) { clearInterval(restTimer); return; }
    if (st.phase === 'workout' && st.rest) {
      const left = (st.rest.endsAt - now) / 1000;
      const el = document.getElementById('rest-left');
      const bar = document.getElementById('rest-bar');
      if (el) el.textContent = fmtClock(left);
      if (bar) bar.style.width = Math.max(0, Math.min(100, (left / st.rest.total) * 100)) + '%';
      if (left <= 0) {
        if (restBuzzed !== st.rest.endsAt) { restBuzzed = st.rest.endsAt; toast('Rest is up'); beep(); }
        store.update((s) => { s.active.rest = null; });
        // Swap just the bar so a reps box being typed in keeps the keyboard.
        const bar = document.querySelector('.restbar');
        if (bar && isTyping()) {
          bar.outerHTML = FINISH_CTA;
          clearInterval(restTimer);
        } else render();
      }
    }
    if (st.runTimer && st.runTimer.phase === st.phase) {
      const left = (st.runTimer.endsAt - now) / 1000;
      const el = document.getElementById('run-left');
      if (el) el.textContent = fmtClock(left);
      if (left <= 0) {
        toast(st.phase === 'warmup' ? 'Warm-up run done' : 'Cool-down done');
        store.update((s) => { s.active.runTimer = null; s.active[s.active.phase].runDone = true; });
        if (!isTyping()) render();
      }
    }
  }, 500);
}

/** Keep the screen awake during a workout: native on Android, Wake Lock in the browser (iPhone). */
let wakeLock = null;
function keepAwake(on) {
  if (Native.has()) { Native.call('keepScreenOn', on); return; }
  if (!on) { if (wakeLock) wakeLock.release().catch(() => {}); wakeLock = null; return; }
  if (wakeLock || !navigator.wakeLock) return;
  navigator.wakeLock.request('screen').then((l) => { wakeLock = l; l.addEventListener('release', () => { if (wakeLock === l) wakeLock = null; }); }).catch(() => {});
}
// The browser drops the wake lock when the app is hidden; take it back on return mid-workout.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S().active) keepAwake(true); });

/** Short beep when rest ends (browser only; Android buzzes natively). */
let audioCtx = null;
function beep() {
  if (Native.has()) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    audioCtx.resume();
    [0, 0.25].forEach((t) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = 880; g.gain.setValueAtTime(0.25, audioCtx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + t + 0.2);
      o.connect(g).connect(audioCtx.destination); o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + 0.2);
    });
  } catch (e) { /* no sound available */ }
}

function finishSession() {
  const st = S();
  const sess = st.active;
  if (!sess) return;
  const before = store.lifetimeLb();
  const total = sessionVolume(sess);
  const done = {
    id: sess.id, routineId: sess.routineId, routineName: sess.routineName, date: sess.date,
    startedAt: sess.startedAt, endedAt: Date.now(), totalLb: total,
    warmup: sess.warmup, cooldown: sess.cooldown,
    items: sess.items.map((it) => ({ type: it.type, exercises: it.exercises.map((e) => ({
      exId: e.exId, name: e.name, perHand: e.perHand, bw: e.bw, region: e.region, repMin: e.repMin, repMax: e.repMax,
      sets: e.sets.map((s) => ({ w: s.w, r: s.r, done: !!s.done })),
    })) })),
  };
  store.update((s) => { s.sessions.push(done); s.active = null; });
  Native.call('restAlarm', 0);
  keepAwake(false);
  ui.summary = { id: done.id, passed: newlyPassed(before, before + total) };
  ui.stack = [];
  go('summary', {}, { replace: true });
}

function closeSummary() { ui.summary = null; goTab('home'); }

// ---------------------------------------------------------------------------
// Summary

function screenSummary() {
  const st = S();
  const sess = st.sessions.find((s) => s.id === (ui.summary && ui.summary.id)) || st.sessions[st.sessions.length - 1];
  if (!sess) return screenHome();
  const total = sess.totalLb;
  const { animal } = closestAnimal(total);
  const fun = funMultiple(total, animal.id);
  const mins = Math.max(1, Math.round((sess.endedAt - sess.startedAt) / 60000));
  const sets = sess.items.reduce((t, it) => t + it.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0), 0);
  const reps = sess.items.reduce((t, it) => t + it.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).reduce((b, s) => b + (+s.r || 0), 0), 0), 0);
  const exCount = sess.items.reduce((t, it) => t + it.exercises.filter((e) => e.sets.some((s) => s.done)).length, 0);
  const rows = sess.items.flatMap((it) => it.exercises).filter((e) => e.sets.some((s) => s.done)).map((e) => {
    const v = exerciseVolume(e);
    return `<div class="row between" style="padding:8px 0;border-top:1px solid var(--line)"><span>${esc(e.name)}</span><span class="bold">${e.bw ? 'bodyweight' : v ? fmtNum(toDisplay(v, unit())) + ' ' + unit() : 'no weight logged'}</span></div>`;
  }).join('');
  const passed = ui.summary && ui.summary.passed && ui.summary.passed.length ? ui.summary.passed[ui.summary.passed.length - 1] : null;
  return `<section class="screen no-tabs">
    <div class="center stack tight"><span class="eyebrow">Workout complete · ${esc(sess.routineName)} · ${mins} min</span>
      <h1>${total > 0 ? `${esc(st.profile.name)}, you lifted ${esc(aName(animal.name))}!` : `Nice work, ${esc(st.profile.name)}!`}</h1></div>
    <div class="art-box">${animalSvg(animal.id, 220, animal.name)}</div>
    <div class="center stack tight"><div class="big-number">${fmtNum(toDisplay(total, unit()))} ${unit()}</div>
      <div class="bold">About ${esc(aName(animal.name))}${animal.extinct ? ' (extinct)' : ''} · ~${fmtNum(toDisplay(animal.lb, unit()))} ${unit()}</div>
      ${fun ? `<div class="small muted">…or ${fun.count} ${esc(plural(fun.animal.name, fun.count))}</div>` : ''}</div>
    ${passed ? `<div class="card soft center"><span class="bold">${esc(st.profile.name)} passed ${esc(/^\d/.test(passed.name) ? passed.name : aName(passed.name))} all-time! 🎉</span></div>` : ''}
    <div class="row">${[[exCount, 'exercises'], [sets, 'sets'], [reps, 'reps']].map(([v, l]) => `<div class="card grow center" style="padding:10px"><h2>${v}</h2><span class="tiny muted">${l}</span></div>`).join('')}</div>
    <div>${rows}</div>
    <button class="btn big block" data-act="close-summary">Done</button>
  </section>`;
}

function lowerName(name) {
  return /^(African|Asian|Argentinosaurus|T\. rex)/.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1);
}
function aName(name) {
  return (/^[aeiou]/i.test(name) ? 'an ' : 'a ') + lowerName(name);
}

function plural(name, n) {
  if (n === 1) return name;
  if (/^T\. rex$/.test(name)) return 'T. rexes';
  if (/moose$/i.test(name)) return name;
  if (/rhino$|hippo$|kangaroo$/i.test(name)) return name + 's';
  if (/sh$|ch$/i.test(name)) return name + 'es';
  if (/us$/.test(name)) return name.replace(/us$/, 'uses');
  return name + 's';
}

// ---------------------------------------------------------------------------
// Zoo

function screenZoo() {
  const st = S();
  const life = store.lifetimeLb();
  const pr = lifetimeProgress(life);
  const shown = pr.passed || ANIMALS[0];
  const fun = life > 0 ? funMultiple(life, shown.id) : null;
  const last = st.sessions[st.sessions.length - 1];
  const headline = !pr.passed ? `Your first animal: ${aName(pr.next.name)}` : pr.passedCount > 1 ? `You've lifted ${pr.passedCount} blue whales` : `You've lifted ${aName(shown.name)}`;
  const ladder = ANIMALS.map((a) => {
    const got = life >= a.lb, isNext = pr.nextCount <= 1 && a.id === pr.next.id;
    return `<div class="cell ${got ? '' : 'locked'} ${isNext ? 'next' : ''}"><div class="pic">${animalSvg(a.id, 52, a.name)}</div><span class="nm">${esc(a.name)}</span><span class="wt">${isNext ? 'Next · ' : ''}${fmtNum(toDisplay(a.lb, unit()))}&nbsp;${unit()}</span></div>`;
  }).join('');
  return `<section class="screen">
    <div class="top"><div class="titles"><span class="eyebrow">Lifetime${st.sessions.length ? ' · since ' + esc(shortDate(st.sessions[0].date)) : ''}</span><h1>${esc(zooTitle())}</h1></div>
      <button class="icon-btn" data-act="go" data-route="settings" aria-label="Settings">${ICON.gear}</button></div>
    <div class="art-box">${animalSvg(pr.passed ? shown.id : pr.next.id, 200, shown.name)}</div>
    <div class="center stack tight"><div class="big-number">${fmtNum(toDisplay(life, unit()))} ${unit()}</div>
      <div class="bold">${esc(headline)}</div>${fun && pr.passed ? `<div class="small muted">…or ${fun.count} ${esc(plural(fun.animal.name, fun.count))}, all-time</div>` : ''}</div>
    <div class="card"><div class="row between"><h3>Next up: ${pr.nextCount > 1 ? `blue whale #${pr.nextCount}` : esc(pr.next.name)}</h3><span class="small bold accent">${Math.floor(pr.pct * 100)}%</span></div>
      <div class="progress" role="progressbar" aria-valuenow="${Math.floor(pr.pct * 100)}" aria-valuemin="0" aria-valuemax="100" aria-label="Progress to next animal"><div style="width:${Math.min(100, pr.pct * 100)}%"></div></div>
      <span class="small muted">${fmtNum(toDisplay(pr.toGo, unit()))} ${unit()} to go${last && last.totalLb ? ` · about ${Math.max(1, Math.ceil(pr.toGo / last.totalLb))} more sessions like your last` : ''}</span></div>
    ${last ? `<div class="card soft"><div class="row"><span class="tag">+</span><div class="grow"><div class="bold">+${fmtNum(toDisplay(last.totalLb, unit()))} ${unit()} · ${esc(last.routineName)}</div><div class="tiny muted">${esc(longDate(last.date))} · ${st.sessions.length} session${st.sessions.length > 1 ? 's' : ''} so far</div></div></div></div>` : ''}
    <div class="card"><h3>The animal ladder</h3><div class="ladder">${ladder}</div></div>
  </section>${tabs('zoo')}`;
}

// ---------------------------------------------------------------------------
// History

function screenHistory() {
  const st = S();
  const weights = [...st.weights].sort((a, b) => a.date.localeCompare(b.date));
  const latest = weights[weights.length - 1];
  const exIds = [...new Set(st.sessions.flatMap((s) => s.items.flatMap((it) => it.exercises.filter((e) => e.sets.some((x) => x.done && +x.w > 0)).map((e) => e.exId))))];
  if (ui.histEx && !exIds.includes(ui.histEx)) ui.histEx = null;
  const exId = ui.histEx || exIds[0];
  const exPoints = [];
  if (exId) {
    for (const s of st.sessions) for (const it of s.items) for (const e of it.exercises) {
      if (e.exId !== exId) continue;
      const best = Math.max(0, ...e.sets.filter((x) => x.done).map((x) => +x.w || 0));
      if (best > 0) exPoints.push({ label: shortDate(s.date), y: toDisplay(best, unit()) });
    }
  }
  const sessions = [...st.sessions].reverse().slice(0, 40);
  return `<section class="screen">
    <div class="top"><div class="titles"><h1>History</h1></div><button class="icon-btn" data-act="go" data-route="settings" aria-label="Settings">${ICON.gear}</button></div>
    <div class="card"><div class="row between"><div><h2>Body weight</h2><p class="small muted">${latest ? `${esc(fmtWeight(latest.lb, unit()))} on ${esc(shortDate(latest.date))}` : 'No entries yet'} · weekly on ${DAY_LONG[st.settings.reminder.day]}s</p></div>
      <button class="btn sm" data-act="log-weight">Log</button></div>
      ${lineChart(weights.map((x) => ({ label: shortDate(x.date), y: toDisplay(x.lb, unit()) })), { unit: 'body weight' })}</div>
    <div class="card"><h2>Exercise progress</h2>
      ${exIds.length ? `<select class="select" data-bind="histEx" aria-label="Exercise">${exIds.map((id) => `<option value="${esc(id)}" ${id === exId ? 'selected' : ''}>${esc((store.exerciseById(id) || { name: id }).name)}</option>`).join('')}</select>
      <p class="tiny muted">Heaviest set each session (${unit()})</p>${lineChart(exPoints, { unit: 'weight' })}` : '<p class="small muted">Finish a workout to see charts here.</p>'}</div>
    <h2>Sessions</h2>
    ${sessions.length ? sessions.map((s) => {
      const a = closestAnimal(s.totalLb).animal;
      return `<button class="card tap" data-act="session-detail" data-id="${esc(s.id)}"><div class="row">${animalSvg(a.id, 48, a.name)}<div class="grow"><div class="bold">${esc(s.routineName)}</div><div class="tiny muted">${esc(longDate(s.date))} · ${fmtNum(toDisplay(s.totalLb, unit()))} ${unit()}${s.warmup && s.warmup.runDone ? ` · ${esc(s.warmup.runMin)} min warm-up run` : ''}</div></div></div></button>`;
    }).join('') : '<p class="small muted">No workouts yet.</p>'}
  </section>${tabs('history')}`;
}

// ---------------------------------------------------------------------------
// Settings

function screenSettings() {
  const st = S();
  const set = st.settings;
  const themes = Object.entries(THEMES).map(([name, t]) => `<button data-act="theme" data-name="${esc(name)}" aria-label="Use ${esc(name)} theme" aria-pressed="${set.theme === name}">
    <span class="swatch ${set.theme === name ? 'on' : ''}"><span style="background:${t.bg}"><i style="background:${t.accent}"></i></span></span>${esc(name === 'Sunset' ? 'Sunset Orange' : name)}</button>`).join('');
  const num = (bind, val, label, suffix) => `<div class="row between" style="min-height:52px"><span class="bold">${label}</span><span class="row small bold"><input class="num-input" style="width:70px" inputmode="numeric" data-bind="${bind}" value="${esc(val)}">${suffix}</span></div>`;
  const rem = set.reminder;
  return `<section class="screen no-tabs">
    <div class="row"><button class="icon-btn" data-act="back" aria-label="Back">${ICON.back}</button><h1 class="grow" style="font-size:28px">Settings</h1></div>
    <div class="card"><div class="row between"><h2>Colour theme</h2><span class="small bold accent">${esc(set.theme === 'Sunset' ? 'Sunset Orange' : set.theme)}</span></div><div class="theme-grid">${themes}</div></div>
    <div class="card">
      <label class="field">First name<input class="input" data-bind="profile.name" value="${esc(st.profile.name)}"></label>
      <div class="row between" style="min-height:52px"><span class="bold">Weight unit</span><div class="seg"><button data-act="unit" data-u="lb" class="${set.unit === 'lb' ? 'on' : ''}">lb</button><button data-act="unit" data-u="kg" class="${set.unit === 'kg' ? 'on' : ''}">kg</button></div></div>
    </div>
    <div class="card"><h2>Rest timers</h2>
      ${num('settings.restDefault', set.restDefault, 'Rest between sets', 'sec')}
      ${num('settings.supersetShortRest', set.supersetShortRest, 'Superset short rest', 'sec')}
      <p class="tiny muted">Exercises with their own rest (like "2 min rest" in your plan) use that, and supersets use it after each round.</p></div>
    <div class="card"><h2>Progression suggestions</h2>
      ${num('settings.upperIncLb', toDisplay(set.upperIncLb, set.unit), 'Upper body step', set.unit)}
      ${num('settings.lowerIncLb', toDisplay(set.lowerIncLb, set.unit), 'Lower body step', set.unit)}
      <p class="tiny muted">When every set hits the top of its rep range, the next workout suggests this much more weight.</p></div>
    <div class="card"><div class="row between"><h2>Weekly weigh-in</h2><div class="seg"><button data-act="rem-on" data-v="1" class="${rem.on ? 'on' : ''}">On</button><button data-act="rem-on" data-v="0" class="${rem.on ? '' : 'on'}">Off</button></div></div>
      <div class="row"><select class="select grow" data-bind="rem.day" aria-label="Reminder day">${DAY_LONG.map((d, i) => `<option value="${i}" ${rem.day === i ? 'selected' : ''}>${d}</option>`).join('')}</select>
        <input class="input" style="width:150px" type="time" data-bind="rem.time" aria-label="Reminder time" value="${String(rem.hour).padStart(2, '0')}:${String(rem.minute).padStart(2, '0')}"></div>
      ${Native.has() ? '' : '<p class="tiny muted">On iPhone the reminder shows on the home screen; phone notifications are Android only.</p>'}</div>
    <div class="card" style="padding:4px 14px">
      <button class="list-btn" data-act="go" data-route="exercises"><div class="grow"><div class="bold">Exercises &amp; demo videos</div><div class="tiny muted">Swap YouTube links, per-hand weights</div></div><span class="chev">›</span></button>
      <button class="list-btn" data-act="go" data-route="templates"><div class="grow"><div class="bold">Routine templates</div><div class="tiny muted">For when you want to switch it up</div></div><span class="chev">›</span></button>
      <button class="list-btn" data-act="export"><div class="grow"><div class="bold">Export backup</div><div class="tiny muted">Save everything to a file</div></div><span class="chev">›</span></button>
      <button class="list-btn" data-act="import"><div class="grow"><div class="bold">Restore backup</div><div class="tiny muted">Replaces what's in the app</div></div><span class="chev">›</span></button>
    </div>
    <p class="tiny muted center">Zoo-Lift ${esc(Native.call('appVersion') || 'web')} · animal weights are typical adult estimates</p>
  </section>`;
}

function screenExercises() {
  const q = ui.exSearch.trim().toLowerCase();
  const list = store.allExercises().filter((e) => !q || e.name.toLowerCase().includes(q));
  return `<section class="screen no-tabs">
    <div class="row"><button class="icon-btn" data-act="back" aria-label="Back">${ICON.back}</button><h1 class="grow" style="font-size:26px">Exercises</h1></div>
    <input class="input" data-bind="exSearch" value="${esc(ui.exSearch)}" placeholder="Search exercises" aria-label="Search exercises">
    <p class="tiny muted">Demo buttons open a YouTube Shorts search for the exercise. Paste a specific Short to pin it.</p>
    <div class="card" style="padding:4px 14px">${list.map((e) => `<button class="list-btn" data-act="edit-lib" data-id="${esc(e.id)}"><div class="grow"><div class="bold">${esc(e.name)}</div>
      <div class="tiny muted">${esc(e.equip)} · ${esc(e.region)}${e.perHand ? ' · per hand' : ''}${e.bw ? ' · bodyweight' : ''}${e.demo ? ' · pinned video' : ''}</div></div><span class="chev">›</span></button>`).join('')}</div>
  </section>`;
}

// ---------------------------------------------------------------------------
// Sheets

function renderSheet() {
  const sh = ui.sheet;
  let body = '';
  if (sh.kind === 'new-routine') {
    body = `<h2>New routine</h2>
      <button class="list-btn" data-act="new-paste">${ICON.paste}<div class="grow"><div class="bold">Paste my plan</div><div class="tiny muted">From Obsidian or any notes app</div></div><span class="chev">›</span></button>
      <button class="list-btn" data-act="new-template">${ICON.grid}<div class="grow"><div class="bold">From a template</div><div class="tiny muted">Push/Pull/Legs, Upper/Lower and more</div></div><span class="chev">›</span></button>
      <button class="list-btn" data-act="new-blank">${ICON.edit}<div class="grow"><div class="bold">Build from scratch</div><div class="tiny muted">Pick exercises from the library</div></div><span class="chev">›</span></button>`;
  } else if (sh.kind === 'log-weight') {
    body = `<h2>Log your weight</h2><div class="row"><input class="input grow" id="weight-in" inputmode="decimal" placeholder="0" aria-label="Body weight" value="${esc(sh.value || '')}"><span class="bold">${unit()}</span></div>
      <button class="btn block" data-act="save-weight">Save</button>`;
  } else if (sh.kind === 'swap') {
    const e = S().active.items[sh.ii].exercises[sh.ei];
    body = `<h2>Swap ${esc(e.name)}</h2><p class="small muted">Swaps this exercise for today. Sets you've checked stay logged.</p>
      ${e.alts.map((id) => { const x = store.exerciseById(id); return `<button class="list-btn" data-act="do-swap" data-id="${esc(id)}">${ICON.swap}<div class="grow bold">${esc(x ? x.name : id)}</div><span class="chev">›</span></button>`; }).join('')}`;
  } else if (sh.kind === 'edit-ex') {
    const r = findRoutine(sh.id); const e = r.items[sh.i].exercises[sh.j];
    body = `<h2>${esc(e.name)}</h2>
      <div class="row"><label class="field grow">Sets<input class="input" inputmode="numeric" data-bind="rex.sets" value="${e.sets.length}"></label>
        <label class="field grow">Reps from<input class="input" inputmode="numeric" data-bind="rex.repMin" value="${esc(e.repMin ?? '')}"></label>
        <label class="field grow">to<input class="input" inputmode="numeric" data-bind="rex.repMax" value="${esc(e.repMax ?? '')}"></label></div>
      <div class="row"><label class="field grow">Starting weight (${unit()})<input class="input" inputmode="decimal" data-bind="rex.weight" value="${esc(e.sets[0] && e.sets[0].w != null ? w(e.sets[0].w) : '')}"></label>
        <label class="field grow">Rest (sec)<input class="input" inputmode="numeric" data-bind="rex.restSec" value="${esc(e.restSec ?? '')}" placeholder="${S().settings.restDefault}"></label></div>
      <label class="field">Form note<input class="input" data-bind="rex.note" value="${esc(e.note)}"></label>
      <div class="field">Swap options<div class="row wrap">${e.alts.map((a, ai) => `<button class="chip on" data-act="del-alt" data-ai="${ai}">${esc((store.exerciseById(a) || {}).name || a)} ✕</button>`).join('')}
        <button class="chip" data-act="pick-alt">${ICON.plus.replace('width="22" height="22"', 'width="14" height="14"')} Add swap</button></div></div>
      <button class="btn block" data-act="close-sheet">Done</button>`;
  } else if (sh.kind === 'pick-ex') {
    const q = ui.pickerSearch.trim().toLowerCase();
    const list = store.allExercises().filter((e) => !q || e.name.toLowerCase().includes(q)).slice(0, 60);
    body = `<h2>${sh.forAlt ? 'Add a swap option' : 'Add exercise'}</h2>
      <input class="input" data-bind="pickerSearch" value="${esc(ui.pickerSearch)}" placeholder="Search or type a new name" aria-label="Search exercises" id="picker-q">
      ${q && !list.some((e) => e.name.toLowerCase() === q) ? `<button class="list-btn" data-act="pick-new">${ICON.plus}<div class="grow bold">Create "${esc(ui.pickerSearch.trim())}"</div></button>` : ''}
      <div id="picker-list">${list.map((e) => `<button class="list-btn" data-act="pick" data-id="${esc(e.id)}"><div class="grow"><div class="bold">${esc(e.name)}</div><div class="tiny muted">${esc(e.equip)} · ${esc(e.region)}</div></div></button>`).join('')}</div>`;
  } else if (sh.kind === 'edit-lib') {
    const e = store.exerciseById(sh.id);
    body = `<h2>${esc(e.name)}</h2>
      <label class="field">Demo video link<input class="input" data-bind="lib.demo" value="${esc(e.demo || '')}" placeholder="Paste a YouTube Short link (optional)"></label>
      <p class="tiny muted">Leave empty to open a YouTube Shorts search for "${esc(e.name)}".</p>
      <button class="chip" data-act="demo-id" data-id="${esc(e.id)}">${ICON.play} Test the demo</button>
      <div class="row between" style="min-height:52px"><span class="bold">Weight is per hand (counts ×2)</span><div class="seg"><button data-act="lib-flag" data-f="perHand" data-v="1" class="${e.perHand ? 'on' : ''}">Yes</button><button data-act="lib-flag" data-f="perHand" data-v="0" class="${e.perHand ? '' : 'on'}">No</button></div></div>
      <div class="row between" style="min-height:52px"><span class="bold">Bodyweight (not counted)</span><div class="seg"><button data-act="lib-flag" data-f="bw" data-v="1" class="${e.bw ? 'on' : ''}">Yes</button><button data-act="lib-flag" data-f="bw" data-v="0" class="${e.bw ? '' : 'on'}">No</button></div></div>
      <div class="row between" style="min-height:52px"><span class="bold">Body part</span><div class="seg">${['upper', 'lower', 'core'].map((g) => `<button data-act="lib-region" data-v="${g}" class="${e.region === g ? 'on' : ''}">${g}</button>`).join('')}</div></div>
      <button class="btn block" data-act="close-sheet">Done</button>`;
  } else if (sh.kind === 'session-detail') {
    const s = S().sessions.find((x) => x.id === sh.id);
    body = `<h2>${esc(s.routineName)}</h2><p class="small muted">${esc(longDate(s.date))} · ${fmtNum(toDisplay(s.totalLb, unit()))} ${unit()}${s.warmup ? ` · warm-up ${esc(s.warmup.runMin)} min${s.warmup.runDone ? '' : ' (skipped)'}` : ''}${s.cooldown ? ` · cool-down ${esc(s.cooldown.runMin)} min${s.cooldown.runDone ? '' : ' (skipped)'}` : ''}</p>
      ${s.items.flatMap((it) => it.exercises).map((e) => `<div class="stack tight" style="padding:8px 0;border-top:1px solid var(--line)"><div class="bold">${esc(e.name)}</div><div class="small muted">${e.sets.map((x) => x.done ? `${x.w == null ? '–' : esc(w(x.w))}×${esc(x.r ?? '–')}` : '<s>skipped</s>').join(' · ')}</div></div>`).join('')}
      <button class="btn danger block" data-act="del-session" data-id="${esc(s.id)}">Delete this session</button>`;
  }
  return `<div class="sheet-wrap" data-act="close-sheet-bg"><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${body}</div></div>`;
}

// ---------------------------------------------------------------------------
// Actions

const A = {
  tab: (el) => goTab(el.dataset.route),
  go: (el) => go(el.dataset.route, { id: el.dataset.id }),
  back: () => goBack(),
  'close-sheet': () => { ui.sheet = null; render(); },
  'close-sheet-bg': (el, ev) => { if (ev.target === el) { ui.sheet = null; render(); } },

  'ob-unit': (el) => { onboard.unit = el.dataset.u; render(); },
  'ob-done': () => {
    const name = onboard.name.trim().split(/\s+/)[0];
    const kg = onboard.unit === 'kg';
    const lb = fromDisplay(onboard.weight, onboard.unit);
    if (!name || !(lb > 0)) return;
    store.update((st) => {
      st.profile = { name: name.charAt(0).toUpperCase() + name.slice(1), createdAt: Date.now() };
      st.settings.unit = kg ? 'kg' : 'lb';
      st.weights.push({ date: isoDate(new Date()), lb });
    });
    Native.call('requestNotifications');
    scheduleReminder();
    goTab('home');
  },

  'new-routine': () => { ui.sheet = { kind: 'new-routine' }; render(); },
  'new-paste': () => { ui.importPlan = null; go('import'); },
  'new-template': () => go('templates'),
  'new-blank': () => {
    const r = store.emptyRoutine('New routine');
    store.update((st) => st.routines.push(r));
    go('routine', { id: r.id });
  },
  'parse-plan': () => {
    ui.importPlan = parsePlan(ui.importText);
    render();
  },
  'save-plan': () => {
    const plan = ui.importPlan;
    store.update((st) => { st.routines.push(...store.routinesFromPlan(plan)); });
    toast(`Added ${plan.routines.length} routine${plan.routines.length > 1 ? 's' : ''}`);
    ui.importText = ''; ui.importPlan = null;
    goTab('home');
  },
  'add-template': (el) => {
    const t = TEMPLATES.find((x) => x.id === el.dataset.id);
    store.update((st) => { st.routines.push(...store.routinesFromTemplate(t)); });
    toast(`Added ${t.name}`);
    goTab('home');
  },

  start: (el) => startSession(el.dataset.id),
  resume: () => { ui.stack = []; go('session', {}, { replace: true }); },

  // Routine editing
  'toggle-day': (el) => store.update(() => { const r = findRoutine(el.dataset.id); const d = +el.dataset.day; r.days = r.days.includes(d) ? r.days.filter((x) => x !== d) : [...r.days, d].sort(); }) || render(),
  'del-stretch': (el) => { store.update(() => { findRoutine(el.dataset.id)[el.dataset.k].stretches.splice(+el.dataset.i, 1); }); render(); },
  'add-stretch': (el) => {
    const pool = [...STRETCHES.dynamic, ...STRETCHES.static];
    const s = pool.find((x) => x.name === el.dataset.name);
    store.update(() => { findRoutine(el.dataset.id)[el.dataset.k].stretches.push({ ...s }); });
    render();
  },
  'move-item': (el) => {
    store.update(() => { const r = findRoutine(el.dataset.id); const i = +el.dataset.i; const j = i + +el.dataset.dir; if (j < 0 || j >= r.items.length) return; [r.items[i], r.items[j]] = [r.items[j], r.items[i]]; });
    render();
  },
  'link-next': (el) => {
    store.update(() => { const r = findRoutine(el.dataset.id); const i = +el.dataset.i; const a = r.items[i], b = r.items[i + 1]; a.exercises.push(...b.exercises); a.type = 'superset'; r.items.splice(i + 1, 1); });
    render();
  },
  unlink: (el) => {
    store.update(() => { const r = findRoutine(el.dataset.id); const i = +el.dataset.i; const it = r.items[i]; r.items.splice(i, 1, ...it.exercises.map((e) => ({ type: 'single', exercises: [e] }))); });
    render();
  },
  'del-item': (el) => {
    if (!confirm('Remove this exercise from the routine?')) return;
    store.update(() => { findRoutine(el.dataset.id).items.splice(+el.dataset.i, 1); });
    render();
  },
  'del-routine': (el) => {
    const r = findRoutine(el.dataset.id);
    if (!confirm(`Delete ${r.name}? Your past workouts stay in History.`)) return;
    store.update((st) => { st.routines = st.routines.filter((x) => x.id !== r.id); });
    goTab('home');
  },
  'edit-ex': (el) => { ui.sheet = { kind: 'edit-ex', id: el.dataset.id, i: +el.dataset.i, j: +el.dataset.j }; render(); },
  'pick-ex': (el) => { ui.pickerSearch = ''; ui.sheet = { kind: 'pick-ex', id: el.dataset.id }; render(); },
  'pick-alt': () => { ui.pickerSearch = ''; ui.sheet = { ...ui.sheet, kind: 'pick-ex', forAlt: true, back: { ...ui.sheet } }; render(); },
  'del-alt': (el) => {
    const sh = ui.sheet;
    store.update(() => { findRoutine(sh.id).items[sh.i].exercises[sh.j].alts.splice(+el.dataset.ai, 1); });
    render();
  },
  pick: (el) => pickExercise(el.dataset.id),
  'pick-new': () => {
    const name = ui.pickerSearch.trim().replace(/\b([a-z])/g, (m) => m.toUpperCase());
    let id;
    store.update(() => { id = store.ensureExercise(name, null); });
    pickExercise(id);
  },

  // Session
  'toggle-run': () => { store.update((st) => { const p = st.active[st.active.phase]; p.runDone = !p.runDone; }); render(); },
  'toggle-stretch': (el) => { store.update((st) => { const s = st.active[st.active.phase].stretches[+el.dataset.i]; s.done = !s.done; }); render(); },
  'run-min': (el) => { store.update((st) => { const p = st.active[st.active.phase]; p.runMin = Math.max(1, Math.min(90, p.runMin + +el.dataset.d)); }); render(); },
  'run-timer': () => {
    store.update((st) => {
      const a = st.active;
      if (a.runTimer && a.runTimer.phase === a.phase) a.runTimer = null;
      else a.runTimer = { phase: a.phase, endsAt: Date.now() + a[a.phase].runMin * 60000 };
    });
    syncAlarm();
    render();
  },
  'phase-next': () => {
    const a = S().active;
    if (a.phase === 'workout') {
      const left = a.items.reduce((t, it) => t + it.exercises.reduce((x, e) => x + e.sets.filter((s) => !s.done).length, 0), 0);
      if (left && !confirm(`${left} set${left > 1 ? 's are' : ' is'} not checked off. Go to the cool-down anyway?`)) return;
    }
    store.update((st) => { st.active.phase = st.active.phase === 'warmup' ? 'workout' : 'cooldown'; st.active.runTimer = null; st.active.rest = null; });
    syncAlarm();
    render(true);
  },
  'phase-back': () => { store.update((st) => { st.active.phase = 'workout'; st.active.runTimer = null; }); render(true); },
  finish: () => finishSession(),
  'check-set': (el) => {
    const ii = +el.dataset.ii, ei = +el.dataset.ei, k = +el.dataset.k;
    store.update((st) => {
      const a = st.active;
      const e = a.items[ii].exercises[ei];
      const s = e.sets[k];
      s.done = !s.done;
      if (s.done) {
        if (s.r == null && e.repMin != null) s.r = e.repMin;
        const sec = restFor(a, ii, ei, k);
        const nx = nextSet(a);
        a.rest = sec > 0 && nx ? { endsAt: Date.now() + sec * 1000, total: sec, kind: sec < (e.restSec ?? st.settings.restDefault) ? 'Short rest' : 'Rest' } : null;
      } else {
        a.rest = null;
      }
    });
    syncAlarm();
    render();
  },
  'rest-adj': (el) => { store.update((st) => { const r = st.active.rest; if (!r) return; r.endsAt += +el.dataset.d * 1000; r.total = Math.max(r.total, (r.endsAt - Date.now()) / 1000); }); syncAlarm(); render(); },
  'rest-skip': () => { store.update((st) => { st.active.rest = null; }); syncAlarm(); render(); },
  'add-set': (el) => {
    store.update((st) => { const e = st.active.items[+el.dataset.ii].exercises[+el.dataset.ei]; const last = e.sets[e.sets.length - 1] || {}; e.sets.push({ w: last.w ?? null, r: last.r ?? e.repMin, done: false }); });
    render();
  },
  'remove-set': (el) => {
    store.update((st) => { const e = st.active.items[+el.dataset.ii].exercises[+el.dataset.ei]; if (e.sets.length > 1) e.sets.pop(); });
    render();
  },
  'toggle-note': (el) => { ui.openNotes[el.dataset.key] = !ui.openNotes[el.dataset.key]; render(); },
  demo: (el) => {
    const e = S().active.items[+el.dataset.ii].exercises[+el.dataset.ei];
    openLink(store.demoUrl(store.exerciseById(e.exId) || { name: e.name }));
  },
  'demo-name': (el) => openLink(store.demoUrl({ name: el.dataset.name })),
  'demo-id': (el) => openLink(store.demoUrl(store.exerciseById(el.dataset.id))),
  swap: (el) => { ui.sheet = { kind: 'swap', ii: +el.dataset.ii, ei: +el.dataset.ei }; render(); },
  'do-swap': (el) => {
    const { ii, ei } = ui.sheet;
    store.update((st) => {
      const old = st.active.items[ii].exercises[ei];
      const re = { exId: el.dataset.id, repMin: old.repMin, repMax: old.repMax, perSide: old.perSide, restSec: old.restSec, note: old.note, variant: '', alts: [old.exId, ...old.alts.filter((x) => x !== el.dataset.id)], sets: old.sets.map((s) => ({ w: null, r: s.r })) };
      const fresh = sessionExercise(re);
      // Keep anything already checked off.
      fresh.sets = fresh.sets.map((s, k) => (old.sets[k] && old.sets[k].done ? { ...old.sets[k] } : s));
      st.active.items[ii].exercises[ei] = fresh;
    });
    ui.sheet = null;
    toast('Swapped for today');
    render();
  },
  'apply-sugg': (el) => {
    store.update((st) => {
      const e = st.active.items[+el.dataset.ii].exercises[+el.dataset.ei];
      for (const s of e.sets) if (!s.done) { s.w = e.suggestion.to; s.r = e.suggestion.reps; }
      e.suggestion = null;
    });
    render();
  },
  'dismiss-sugg': (el) => { store.update((st) => { st.active.items[+el.dataset.ii].exercises[+el.dataset.ei].suggestion = null; }); render(); },
  'close-summary': () => closeSummary(),

  // History / weight
  'log-weight': () => {
    const latest = [...S().weights].sort((a, b) => a.date.localeCompare(b.date)).pop();
    ui.sheet = { kind: 'log-weight', value: latest ? w(latest.lb) : '' };
    render();
    setTimeout(() => { const i = document.getElementById('weight-in'); if (i) { i.focus(); i.select(); } }, 50);
  },
  'save-weight': () => {
    const v = document.getElementById('weight-in').value;
    const lb = fromDisplay(v, unit());
    if (!(lb > 0)) { toast('Enter your weight'); return; }
    const date = isoDate(new Date());
    store.update((st) => { st.weights = st.weights.filter((x) => x.date !== date); st.weights.push({ date, lb }); });
    ui.sheet = null; toast('Weight logged'); render();
  },
  'session-detail': (el) => { ui.sheet = { kind: 'session-detail', id: el.dataset.id }; render(); },
  'del-session': (el) => {
    if (!confirm('Delete this workout from your history? Its weight comes off your zoo total too.')) return;
    store.update((st) => { st.sessions = st.sessions.filter((s) => s.id !== el.dataset.id); });
    ui.sheet = null; render();
  },

  // Settings
  theme: (el) => { store.update((st) => { st.settings.theme = el.dataset.name; }); applyTheme(); render(); },
  unit: (el) => { store.update((st) => { st.settings.unit = el.dataset.u; }); render(); },
  'rem-on': (el) => { store.update((st) => { st.settings.reminder.on = el.dataset.v === '1'; }); if (el.dataset.v === '1') Native.call('requestNotifications'); scheduleReminder(); render(); },
  export: () => {
    const name = `zoo-lift-backup-${isoDate(new Date())}.json`;
    if (Native.has()) Native.call('saveFile', name, store.exportJson());
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([store.exportJson()], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); }
  },
  import: () => {
    if (Native.has()) Native.call('openFile');
    else {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
      inp.onchange = () => inp.files[0] && inp.files[0].text().then((t) => window.ZL.onFileOpened(t));
      inp.click();
    }
  },
  'edit-lib': (el) => { ui.sheet = { kind: 'edit-lib', id: el.dataset.id }; render(); },
  'lib-flag': (el) => { store.update((st) => { const o = st.exOverrides[ui.sheet.id] = st.exOverrides[ui.sheet.id] || {}; o[el.dataset.f] = el.dataset.v === '1'; }); render(); },
  'lib-region': (el) => { store.update((st) => { const o = st.exOverrides[ui.sheet.id] = st.exOverrides[ui.sheet.id] || {}; o.region = el.dataset.v; }); render(); },
};

function pickExercise(id) {
  const sh = ui.sheet;
  if (sh.forAlt) {
    const b = sh.back;
    store.update(() => { const e = findRoutine(b.id).items[b.i].exercises[b.j]; if (!e.alts.includes(id) && e.exId !== id) e.alts.push(id); });
    ui.sheet = b;
  } else {
    store.update(() => { findRoutine(sh.id).items.push({ type: 'single', exercises: [store.routineExercise(id)] }); });
    ui.sheet = null;
    toast('Exercise added');
  }
  render();
}

// Text inputs: write to state without a full re-render (keeps the keyboard open).
function onInput(el) {
  const b = el.dataset.bind;
  const v = el.value;
  const st = S();
  switch (b) {
    case 'onboard.name': onboard.name = v; refreshOnboardButton(); return;
    case 'onboard.weight': onboard.weight = v.replace(/[^0-9.]/g, ''); refreshOnboardButton(); return;
    case 'importText': ui.importText = v; return;
    case 'exSearch': ui.exSearch = v; debounceRender(); return;
    case 'pickerSearch': ui.pickerSearch = v; debounceRender(true); return;
    case 'routine.name': case 'routine.subtitle': case 'routine.note': {
      const r = findRoutine(el.dataset.id); r[b.split('.')[1]] = v; store.saveSoon(); return;
    }
    case 'routine.warmup.runMin': case 'routine.cooldown.runMin': {
      const r = findRoutine(el.dataset.id); const n = parseInt(v, 10); if (n > 0) { r[b.split('.')[1]].runMin = Math.min(90, n); store.saveSoon(); } return;
    }
    case 'set.w': case 'set.r': {
      const a = st.active; if (!a) return;
      const s = a.items[+el.dataset.ii].exercises[+el.dataset.ei].sets[+el.dataset.k];
      if (b === 'set.w') s.w = v === '' ? null : fromDisplay(v, unit());
      else s.r = v === '' ? null : parseInt(v, 10) || 0;
      store.saveSoon(); return;
    }
    case 'profile.name': if (v.trim()) { st.profile.name = v.trim().slice(0, 40); store.saveSoon(); } return;
    case 'settings.restDefault': case 'settings.supersetShortRest': {
      const n = parseInt(v, 10); if (n >= 0 && n <= 900) { st.settings[b.split('.')[1]] = n; store.save(); } return;
    }
    case 'settings.upperIncLb': case 'settings.lowerIncLb': {
      const n = fromDisplay(v, unit()); if (n > 0) { st.settings[b.split('.')[1]] = n; store.save(); } return;
    }
    case 'rem.time': {
      const [h, m] = v.split(':').map(Number); if (!isNaN(h)) { st.settings.reminder.hour = h; st.settings.reminder.minute = m || 0; store.save(); scheduleReminder(); } return;
    }
    case 'lib.demo': {
      const url = v.trim();
      const o = st.exOverrides[ui.sheet.id] = st.exOverrides[ui.sheet.id] || {};
      if (!url) delete o.demo; else if (/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(url)) o.demo = url; else return;
      store.save(); return;
    }
    case 'rex.sets': case 'rex.repMin': case 'rex.repMax': case 'rex.weight': case 'rex.restSec': case 'rex.note': {
      const sh = ui.sheet; const e = findRoutine(sh.id).items[sh.i].exercises[sh.j];
      const f = b.split('.')[1];
      if (f === 'note') e.note = v;
      else if (f === 'sets') { let n = parseInt(v, 10); if (!(n >= 1)) return; n = Math.min(12, n); while (e.sets.length < n) e.sets.push({ ...(e.sets[e.sets.length - 1] || { w: null, r: e.repMin }) }); e.sets.length = n; }
      else if (f === 'weight') { const lb = v === '' ? null : fromDisplay(v, unit()); for (const s of e.sets) s.w = lb; }
      else if (f === 'restSec') e.restSec = v === '' ? null : Math.max(0, parseInt(v, 10) || 0);
      else { const n = v === '' ? null : parseInt(v, 10); e[f] = n; }
      store.saveSoon(); return;
    }
    default:
  }
}

function onChange(el) {
  const b = el.dataset.bind;
  const st = S();
  if (b === 'histEx') { ui.histEx = el.value; render(); }
  else if (b === 'profile.name') { store.save(); scheduleReminder(); }
  else if (b === 'rem.day') { st.settings.reminder.day = +el.value; store.save(); scheduleReminder(); }
  else if (b && b.startsWith('rex.')) render();
  else if (b && b.startsWith('routine.')) render();
}

function refreshOnboardButton() {
  const btn = document.getElementById('ob-done');
  if (!btn) return;
  const ready = onboard.name.trim() && +onboard.weight > 0;
  btn.disabled = !ready;
  btn.textContent = ready ? `Let's lift, ${onboard.name.trim().split(/\s+/)[0]}!` : 'Enter your name and weight';
}

let rTimer;
function debounceRender(keepFocus) {
  clearTimeout(rTimer);
  rTimer = setTimeout(() => {
    const active = document.activeElement;
    const bind = active && active.dataset ? active.dataset.bind : null;
    const pos = active && active.selectionStart;
    render();
    if (bind) {
      const again = document.querySelector(`[data-bind="${bind}"]`);
      if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (_) { /* number inputs */ } }
    }
  }, 180);
}

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = A[el.dataset.act];
  if (fn) { ev.preventDefault(); fn(el, ev); }
});
document.addEventListener('input', (ev) => { if (ev.target.dataset && ev.target.dataset.bind) onInput(ev.target); });
document.addEventListener('change', (ev) => { if (ev.target.dataset && ev.target.dataset.bind) onChange(ev.target); });
document.addEventListener('visibilitychange', () => { if (document.hidden) store.flush(); else if (!isTyping()) render(); });
window.addEventListener('pagehide', () => store.flush());

function isTyping() {
  const a = document.activeElement;
  return !!(a && a.matches && a.matches('input, textarea, select'));
}

const SCREENS = {
  home: screenHome, routine: screenRoutine, import: screenImport, templates: screenTemplates,
  session: screenSession, summary: screenSummary, zoo: screenZoo, history: screenHistory,
  settings: screenSettings, exercises: screenExercises,
};

applyTheme();
if (S().active) { ui.route = 'session'; keepAwake(true); }
// iPhone/browser version: cache the app so it opens offline from the home screen.
if (!Native.has()) {
  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch((e) => console.warn('sw', e));
  // Ask the browser not to clear saved workouts when space runs low.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}
render();
