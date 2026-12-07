// The Prompter: whisper the line one beat early; late or early and the singer sings a wrong line (Eleven Music inpainting).
import { backdrop, figure, CAST } from './art.js';
const $ = (s, el = document) => el.querySelector(s);
const ACTS = ['act1', 'act2', 'act3', 'act4', 'act5', 'act6'];
const ROMAN = { act1: 'I', act2: 'II', act3: 'III', act4: 'IV', act5: 'V', act6: 'VI' };
const store = {
  get(k, d) { try { const v = localStorage.getItem('prompter.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('prompter.' + k, JSON.stringify(v)); } catch {} },
};
const settings = Object.assign({ offset: 0, windows: 'normal', level: 'maestro' }, store.get('settings', {}));
const LEVELS = { prompter: { name: 'Prompter', every: 4 }, maestro: { name: 'Maestro', every: 10 } };
const WINDOWS = { normal: [0.045, 0.09, 0.14], relaxed: [0.062, 0.122, 0.185], strict: [0.032, 0.062, 0.095] };
const GRADE = [['perfetto', 'Perfetto!', 'perfect', 100], ['bene', 'Bene!', 'good', 70], ['cosi', 'Così così', 'ok', 40]];
const MARK = { C: 0.4, L: 0.88, R: 0.12 };
const LEAD = { act1: 2.6, act2: 2.2, act3: 1.9, act4: 2.6, act5: 2.2, act6: 1.9 };
// lanes per singer; Act VI (Leporello's catalogue) alternates pages: each line in its data carries its own lane
const LANES = { act1: { S: ['C'] }, act2: { G: ['L'], Z: ['R'], A: ['L', 'R'] }, act3: { A: ['L'], V: ['R'], T: ['L', 'R'] }, act4: { N: ['C'] }, act5: { R: ['C'] }, act6: { P: ['L', 'R'] } };
const lanesOf = (id, l) => l.lane ? [l.lane] : LANES[id][l.who];
const actLanes = (id) => [...new Set(Object.values(LANES[id]).flat())];
const single = (id) => actLanes(id).length === 1;
// roses per act: on-time share (lines and, on Maestro, syllables)
const roses = (acc) => acc >= 0.95 ? 3 : acc >= 0.8 ? 2 : acc >= 0.6 ? 1 : 0;
const roseRow = (n) => '<span class="roses" aria-label="' + n + ' of 3 roses">' + [0, 1, 2].map((i) => '<i class="' + (i < n ? 'on' : '') + '"></i>').join('') + '</span>';
const params = new URLSearchParams(location.search);
// film mode (?film=1): the real game on the capture's virtual clock, silent; every sound is logged and tools/filmaudio.py rebuilds the mix
const FILM = !!params.get('film');
const flog = (e) => { if (FILM) (window.__film = window.__film || []).push({ perf: performance.now() / 1000, ...e }); };

let ctx = null, sfx = {}, data = {}, buffers = {};
function audio() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    const master = ctx.createGain(); master.gain.value = 1; ctx.master = master;
    // a missed syllable dulls the whole house for a moment (dip): the music itself stumbles
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; lp.Q.value = 0.7; master.connect(lp).connect(ctx.destination); ctx.lp = lp;
    const fx = ctx.createGain(); fx.gain.value = 0.55; fx.connect(master); ctx.fx = fx;
    if (FILM) master.gain.value = 0;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
async function loadBuf(url) {
  if (buffers[url]) return buffers[url];
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const b = await audio().decodeAudioData(await r.arrayBuffer());
  return (buffers[url] = b);
}
async function loadSfx() {
  const names = ['whisper', 'laugh_small', 'laugh_big', 'gasp', 'applause', 'applause_polite', 'baton', 'page', 'shh', 'murmur'];
  await Promise.all(names.map(async (n) => { try { sfx[n] = await loadBuf('audio/sfx/' + n + '.mp3'); } catch {} }));
}
function playSfx(name, when = 0, gain = 1, rate = 1) {
  const b = sfx[name]; if (!b || !ctx) return null;
  if (FILM) flog({ kind: 'sfx', name, at: when ? (run ? run.filmT0 + (when - run.T0) : performance.now() / 1000 + (when - ctx.currentTime)) : performance.now() / 1000, gain, rate });
  const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
  const g = ctx.createGain(); g.gain.value = gain; s.connect(g).connect(ctx.fx); s.start(Math.max(ctx.currentTime, when)); return s;
}
async function loadAct(id, onProgress) {
  if (!data[id]) data[id] = await (await fetch('data/' + id + '.json')).json();
  const d = data[id];
  const files = [d.orig, ...d.lines.flatMap((l) => l.takes.filter(Boolean).map((t) => t.file))];
  let done = 0;
  await Promise.all(files.map((f) => loadBuf('audio/' + id + '/' + f).then(() => onProgress && onProgress(++done / files.length))));
  return d;
}
const CURVE = (up) => { const a = new Float32Array(32); for (let i = 0; i < 32; i++) { const x = i / 31; a[i] = up ? Math.sin(x * Math.PI / 2) : Math.cos(x * Math.PI / 2); } return a; };
const UP = CURVE(true), DOWN = CURVE(false), XF = 0.04;

// ---------- screens ----------
const app = $('#app');
function show(id) {
  for (const s of app.querySelectorAll('.screen')) s.hidden = s.id !== id; document.body.dataset.screen = id;
  if (id !== 'play') document.querySelectorAll('.bubble').forEach((e) => e.remove());
  window.scrollTo(0, 0);
  if (id === 'menu') { if (history.state) history.replaceState(null, ''); } else if (!history.state) history.pushState({ s: 'in' }, '');
}
// Back in the browser: in an act it pauses (the act stays), anywhere else it returns to the menu
addEventListener('popstate', () => {
  if (run && !run.done && document.body.dataset.screen === 'play') { history.pushState({ s: 'in' }, ''); pause(); return; }
  stopCheck(); if (gagSrc) try { gagSrc.stop(); } catch {} menu();
});

function gags() { return new Set(store.get('gags', [])); }
function addGag(k) { const g = gags(); const isNew = !g.has(k); g.add(k); store.set('gags', [...g]); return isNew; }
let totalGags = 0;

async function menu() {
  show('menu'); stopRun();
  const best = store.get('best', {});
  for (const b of document.querySelectorAll('#level button')) b.setAttribute('aria-pressed', String(b.dataset.level === settings.level));
  let season = 0;
  for (const id of ACTS) {
    const b = best[bestKey(id)]; const el = $('#best-' + id); const n = b ? roses(b.acc) : 0; season += n;
    if (el) el.innerHTML = b ? roseRow(n) + ' ' + Math.round(b.acc * 100) + '% on time · ' + b.score.toLocaleString('en') : 'not played yet';
  }
  const se = $('#season'); if (se) se.innerHTML = roseRow(Math.min(3, Math.round(season / 6))) + ' <b>' + season + '</b> of ' + ACTS.length * 3 + ' roses this season on ' + LEVELS[settings.level].name + '. 60% on time earns a rose, 80% two, 95% three.';
  $('#gagcount').textContent = gags().size + ' / ' + (totalGags || '…');
}
const bestKey = (id) => settings.level === 'maestro' ? id + ':maestro' : id;

// ---------- the run ----------
let run = null;
function stopRun() {
  if (!run) return;
  run.stopped = true; clearInterval(run.tick); cancelAnimationFrame(run.raf);
  flog({ kind: 'stop', act: run.id });
  document.querySelectorAll('.bubble').forEach((e) => e.remove());
  for (const s of run.sources) { try { s.stop(); } catch {} }
  run = null;
}
function songAtPerf(p) {
  let t;
  const ts = ctx.getOutputTimestamp ? ctx.getOutputTimestamp() : null;
  if (ts && ts.contextTime > 0 && ts.performanceTime > 0) t = ts.contextTime + (p - ts.performanceTime) / 1000;
  else t = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) - (performance.now() - p) / 1000;
  if (FILM) return p / 1000 - run.filmT0;
  return t - run.T0 - settings.offset / 1000;
}
const songNow = () => songAtPerf(performance.now());

function buildStage(id) {
  const st = $('#stage');
  st.innerHTML = backdrop(id) + CAST[id].map((c) => '<div class="fig" data-who="' + c.key + '" style="left:' + c.x + '%">' + figure(c.kind) + '</div>').join('') +
    '<div class="footlights">' + Array.from({ length: 14 }, () => '<i></i>').join('') + '</div>';
  const box = $('#rails'); box.dataset.act = id;
  const lanes = actLanes(id); box.dataset.lanes = String(lanes.length);
  box.innerHTML = lanes.map((l) => '<div class="rail" data-lane="' + l + '"><div class="mark"><div class="flame"></div><div class="wick"></div></div><div class="judge"></div></div>').join('') +
    (lanes.length === 1 ? '' : '<div class="keys"><span>F</span><span>J</span></div>');
}

async function startAct(id, opts = {}) {
  audio(); stopRun();
  show('loading'); $('#loadbar').style.width = '0%'; $('#loadtitle').textContent = 'Act ' + ROMAN[id];
  const [d] = await Promise.all([loadAct(id, (p) => { $('#loadbar').style.width = Math.round(p * 100) + '%'; }), sfx.whisper ? null : loadSfx()]);
  show('play'); buildStage(id);
  $('#acttitle').textContent = d.title; $('#actsource').textContent = d.source_ref.opera.split(',')[0] + ' · ' + d.source_ref.librettist;
  $('#sur-it').textContent = ''; $('#sur-en').textContent = '';
  const W = WINDOWS[settings.windows] || WINDOWS.normal;
  const maestro = settings.level === 'maestro';
  const notes = [], lines = d.lines.map((l) => {
    const lanes = lanesOf(id, l);
    const tau = (l.onset_ms - d.flight_ms) / 1000;
    const L = { ...l, lanes, tau, notes: [], syl: [], state: 'pending', s: l.s_ms / 1000, e: l.e_ms / 1000, on: l.onset_ms / 1000 };
    for (const lane of lanes) { const n = { line: L, lane, tau, kind: 'line', state: 'pending', el: null }; L.notes.push(n); notes.push(n); }
    // Maestro: one small cue on every sung syllable (Forced Alignment, snapped to the vocal stem's onsets; tools/sylls.py)
    if (maestro) for (const o of l.sylls || []) {
      const lane = lanes.length === 1 ? lanes[0] : lanes[o.w % 2];
      const n = { line: L, lane, tau: o.t_ms / 1000, kind: 'syl', x: o.x, state: 'pending', el: null }; L.syl.push(n); notes.push(n);
    }
    return L;
  });
  notes.sort((a, b) => a.tau - b.tau);
  const beats = lines.flatMap((L) => (L.sylls || []).map((o) => ({ t: o.t_ms / 1000, L }))).sort((a, b) => a.t - b.t);
  // phones: rails are wider (stacked), and notes travel a little faster so dense syllables stay apart
  const narrow = matchMedia('(max-width:700px)').matches;
  run = { id, d, W, lines, notes, maestro, every: LEVELS[maestro ? 'maestro' : 'prompter'].every, sources: [], score: 0, combo: 0, best: 0, counts: { perfetto: 0, bene: 0, cosi: 0, miss: 0, shh: 0, syl: 0, sylHit: 0 },
    missStreak: 0, heard: [], newGags: 0, beats, bp: 0, route: null, T0: 0, done: false, lead: LEAD[id] * (narrow ? 0.78 : 1), bot: params.get('bot') };
  const from = opts.from || 0;
  const c = ctx, T0 = c.currentTime + 1.9 - from; run.T0 = T0;
  run.filmT0 = performance.now() / 1000 + 1.9 - from;
  if (from) for (const L of lines) {
    if (L.tau < from + 0.1) { L.state = 'skip'; L.shown = L.on < from; L.cleared = L.e < from; for (const n of L.notes) n.state = 'skip'; }
    for (const n of L.syl) if (n.tau < from + 0.1) n.state = 'skip';
  }
  flog({ kind: 'act', act: id, at: run.filmT0, from, file: 'audio/' + id + '/' + d.orig });
  playSfx('baton', c.currentTime + 0.15, 0.9);
  // count-in from the top of an act: the conductor taps three beats (one flight each) and the first tap lands on the fourth
  const cue1 = !from && lines.find((L) => L.state === 'pending');
  if (cue1) { const f = d.flight_ms / 1000, R = run; ['3', '2', '1', 'Tap!'].forEach((lab, k) => { const ts = cue1.tau - (3 - k) * f; if (k < 3) playSfx('baton', T0 + ts, 0.5, 1.3); setTimeout(() => { if (run === R && !R.done) countIn(lab); }, Math.max(0, (T0 + ts - c.currentTime) * 1000)); }); }
  const og = c.createGain(); og.gain.value = 1; og.connect(c.master);
  const src = c.createBufferSource(); src.buffer = buffers['audio/' + id + '/' + d.orig]; src.connect(og); if (from) src.start(c.currentTime + 1.9, from); else src.start(T0);
  run.orig = { gain: og }; run.sources.push(src);
  if (params.get('rec')) {
    const dest = c.createMediaStreamDestination(); c.master.connect(dest);
    const rec = new MediaRecorder(dest.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 128000 }); const chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data); rec.start(); run.rec = { rec, chunks, offset: c.currentTime - T0 };
  }
  $('#score').textContent = '0'; $('#combo').textContent = '';
  $('#teach-maestro').hidden = !maestro;
  const first = (!store.get('taught', false) && id === 'act1') || (maestro && !store.get('taughtM', false));
  $('#teach').hidden = !first; run.teach = first;
  $('#pausebtn').onclick = pause;
  run.tick = setInterval(update, 15);
  const frame = () => { if (!run || run.stopped) return; draw(); run.raf = requestAnimationFrame(frame); };
  run.raf = requestAnimationFrame(frame);
  if (run.bot) botPlay();
  if (opts.pattern) patternPlay(opts.pattern);
}

function laneOf(code) {
  if (!run) return null;
  if (single(run.id)) return 'C';
  if (code === 'KeyF' || code === 'KeyD' || code === 'KeyS' || code === 'ArrowLeft') return 'L';
  if (code === 'KeyJ' || code === 'KeyK' || code === 'KeyL' || code === 'ArrowRight') return 'R';
  return null;
}
function tap(lane, perf) {
  if (!run || run.done || run.paused) return;
  const t = songAtPerf(perf);
  const rail = $('.rail[data-lane="' + lane + '"]'); rail && rail.classList.remove('press'); void (rail && rail.offsetWidth); rail && rail.classList.add('press');
  let best = null;
  for (const n of run.notes) {
    if (n.lane !== lane) continue;
    const dt = t - n.tau;
    if (n.state === 'pending' && Math.abs(dt) <= 0.42 && (!best || Math.abs(dt) < Math.abs(t - best.tau))) best = n;
  }
  if (!best) {
    const late = run.notes.find((n) => n.lane === lane && n.state === 'miss' && !n.tapped && t - n.tau > 0 && t - n.tau < 0.5);
    if (late) { late.tapped = true; judge(lane, 'tardi', 'Tardi!', 'late'); return; }
    run.combo = 0; run.score = Math.max(0, run.score - 25); run.counts.shh++;
    judge(lane, 'shh', 'Shh!', 'not now'); playSfx('shh', 0, 0.7); return;
  }
  const err = t - best.tau, a = Math.abs(err);
  best.err = err; best.tapped = true;
  if (best.kind === 'syl') {
    if (a <= run.W[2]) sylHit(best, a <= run.W[0] ? 0 : a <= run.W[1] ? 1 : 2);
    else { best.state = 'miss'; best.why = 'early'; sylMiss(best); judge(lane, 'presto', 'Presto!', 'too early'); }
    return;
  }
  if (a <= run.W[2]) {
    const g = a <= run.W[0] ? 0 : a <= run.W[1] ? 1 : 2;
    best.state = 'hit'; best.grade = g; flash(lane);
    judge(lane, GRADE[g][0], GRADE[g][1], GRADE[g][2] + ' · ' + (err >= 0 ? '+' : '') + Math.round(err * 1000) + ' ms');
  } else {
    best.state = 'miss'; best.why = 'early';
    judge(lane, 'presto', 'Presto!', 'too early');
  }
  whisper(best, perf);
  settle(best.line);
}
const mult = () => Math.min(4, 1 + Math.floor(run.combo / run.every));
function bump() {
  run.combo++; run.best = Math.max(run.best, run.combo);
  if (run.combo % (run.every * 2) === 0) ovation();
}
function comboText() {
  $('#score').textContent = run.score.toLocaleString('en');
  $('#combo').textContent = run.combo > 1 ? '×' + mult() + ' · ' + run.combo + ' in a row' : '';
}
function sylHit(n, g) {
  n.state = 'hit'; n.grade = g; run.counts.sylHit++; flash(n.lane, true);
  bump(); run.score += Math.round(GRADE[g][3] / 2) * mult(); comboText();
}
function dip() {
  const c = ctx, f = c && c.lp; if (!f) return; const now = c.currentTime;
  f.frequency.cancelScheduledValues(now); f.frequency.setValueAtTime(Math.max(600, f.frequency.value), now);
  f.frequency.exponentialRampToValueAtTime(600, now + 0.03); f.frequency.exponentialRampToValueAtTime(20000, now + 0.42);
  flog({ kind: 'dip' });
}
// the singer's mouth and body move on every sung syllable (the Forced Alignment onsets), in both levels
function countIn(lab) {
  const st = $('#stage'); if (!st) return; const el = document.createElement('div'); el.className = 'count' + (lab.length > 1 ? ' go' : ''); el.textContent = lab; st.appendChild(el); setTimeout(() => el.remove(), 600);
}
function pulse(L) { for (const f of singersOf(L)) { f.classList.remove('syl'); void f.offsetWidth; f.classList.add('syl'); } }
function sylMiss(n) {
  run.counts.syl++; dip();
  if (run.combo >= run.every) playSfx('gasp', 0, 0.35);
  run.combo = 0; comboText(); glance(n.line);
}
// the candle flares on every hit; small for a syllable
function flash(lane, small) {
  const r = $('.rail[data-lane="' + lane + '"]'); if (!r) return;
  const c = small ? 'hit-s' : 'hit'; r.classList.remove('hit', 'hit-s'); void r.offsetWidth; r.classList.add(c);
  const fl = document.querySelector('#stage .footlights'); if (fl) { fl.classList.remove('lit', 'lit-s'); void fl.offsetWidth; fl.classList.add(small ? 'lit-s' : 'lit'); }
}
function singersOf(L) { return [...document.querySelectorAll('#stage .fig')].filter((f) => L.lanes.length > 1 || f.dataset.who === L.who); }
// a missed syllable: the singer glances down at the prompter's box
function glance(L) { for (const f of singersOf(L)) { f.classList.remove('glance'); void f.offsetWidth; f.classList.add('glance'); clearTimeout(f._g); f._g = setTimeout(() => f.classList.remove('glance'), 700); } }
// a long run: the house calls bravo and throws roses
function ovation() {
  playSfx('applause_polite', 0, 0.45); const st = $('#stage'); if (!st) return;
  for (const f of st.querySelectorAll('.fig')) { f.classList.remove('cheer'); void f.offsetWidth; f.classList.add('cheer'); setTimeout(() => f.classList.remove('cheer'), 1300); }
  const b = document.createElement('div'); b.className = 'bravo'; b.textContent = run.combo >= run.every * 6 ? 'Bravissimi!' : 'Bravi!'; st.appendChild(b); setTimeout(() => b.remove(), 1600);
  for (let i = 0; i < Math.min(9, 2 + run.combo / run.every); i++) {
    const r = document.createElement('i'); r.className = 'rose'; r.style.left = (14 + Math.random() * 72) + '%'; r.style.animationDelay = (Math.random() * 0.4).toFixed(2) + 's';
    r.style.setProperty('--rx', (Math.random() * 360 | 0) + 'deg'); st.appendChild(r); setTimeout(() => r.remove(), 2400);
  }
  flog({ kind: 'ovation', combo: run.combo });
}
function judge(lane, cls, word, small) {
  const el = $('.rail[data-lane="' + lane + '"] .judge'); if (!el) return;
  el.className = 'judge ' + cls; el.innerHTML = '<b>' + word + '</b><small>' + small + '</small>';
  void el.offsetWidth; el.classList.add('pop');
}
function settle(L) {
  if (L.state !== 'pending') return;
  const anyMiss = L.notes.some((n) => n.state === 'miss');
  if (!anyMiss && L.notes.some((n) => n.state === 'pending')) return;
  const ok = !anyMiss;
  if (ok) {
    L.state = 'hit';
    const g = Math.max(...L.notes.map((n) => n.grade));
    run.counts[GRADE[g][0]]++;
    bump(); run.missStreak = 0;
    run.score += GRADE[g][3] * mult();
  } else {
    L.state = 'miss'; run.counts.miss++; run.combo = 0;
    run.missStreak++;
    let tier = Math.min(3, run.missStreak);
    let take = L.takes[tier - 1];
    for (let k = tier - 1; !take && k >= 0; k--) take = L.takes[k];
    for (let k = tier; !take && k < 3; k++) take = L.takes[k];
    L.take = take; L.tier = tier;
    if (take) scheduleWrong(L, take);
  }
  for (const n of L.notes) if (n.state === 'pending') n.state = 'miss';
  comboText();
}
function curve(g, arr, t) { try { g.gain.setValueCurveAtTime(arr, t, XF); } catch (e) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(arr[arr.length - 1], t + XF); } }
function scheduleWrong(L, take) {
  const c = ctx, now = c.currentTime;
  const sw = FILM ? Math.max(L.s, songNow() + 0.04) : Math.max(L.s, songNow() + 0.04, (now + 0.03) - run.T0);
  flog({ kind: 'take', act: run.id, line: L.i, sw: run.filmT0 + sw, back: take.to_end ? null : run.filmT0 + L.e, start: run.filmT0 + take.start_ms / 1000, file: 'audio/' + run.id + '/' + take.file });
  const at = run.T0 + sw;
  const buf = buffers['audio/' + run.id + '/' + take.file];
  const g = c.createGain(); g.gain.value = 0; g.connect(c.master);
  const s = c.createBufferSource(); s.buffer = buf; s.connect(g);
  const startAt = run.T0 + take.start_ms / 1000;
  if (startAt >= now + 0.005) s.start(startAt); else s.start(now + 0.005, now + 0.005 - startAt);
  run.sources.push(s);
  const prev = run.route;
  if (prev && prev.back != null && sw < prev.back + XF + 0.005) {
    run.orig.gain.gain.cancelScheduledValues(run.T0 + prev.back);
    prev.g.gain.cancelScheduledValues(run.T0 + prev.back);
    curve(prev.g, DOWN, at);
  } else curve(run.orig.gain, DOWN, at);
  curve(g, UP, at);
  const back = take.to_end ? null : L.e;
  if (back != null) { curve(run.orig.gain, UP, run.T0 + back); curve(g, DOWN, run.T0 + back); }
  run.route = { g, back };
}

function whisper(n, perf) {
  const rail = $('.rail[data-lane="' + n.lane + '"] .mark'); if (!rail) return;
  const who = n.line.who; const figs = [...document.querySelectorAll('.fig')];
  const target = n.line.lanes.length > 1 && LANES[run.id][who].length > 1 && figs.length > 1 ? (n.lane === 'L' ? figs[0] : figs[figs.length - 1]) : figs.find((f) => f.dataset.who === who) || figs[0];
  const a = rail.getBoundingClientRect(), b = target.getBoundingClientRect();
  const el = document.createElement('div'); el.className = 'bubble'; el.textContent = n.line.it.split(' ').slice(0, 3).join(' ') + '…';
  const x0 = a.left + a.width / 2, y0 = a.top, x1 = b.left + b.width * 0.5, y1 = b.top + b.height * 0.2;
  el.style.transform = 'translate(' + x0 + 'px,' + y0 + 'px) translate(-50%,-100%) scale(.7)'; // placed before it is shown (no flash at 0,0)
  document.body.appendChild(el);
  const flight = run.d.flight_ms / 1000, t0 = songAtPerf(perf);
  n.bubble = { el, x0, y0, x1, y1, t0, flight };
  playSfx('whisper', 0, 0.8, 0.95 + Math.random() * 0.1);
}

function update() {
  if (!run || run.paused) return;
  const t = songNow();
  for (const n of run.notes) if (n.state === 'pending' && t > n.tau + run.W[2]) { n.state = 'miss'; n.why = 'none'; if (n.kind === 'syl') sylMiss(n); else settle(n.line); }
  for (const L of run.lines) {
    if (!L.shown && t >= L.on - 0.05) {
      L.shown = true;
      const wrong = L.state === 'miss' && L.take;
      $('#sur-it').textContent = wrong ? L.take.it : L.it; $('#sur-en').textContent = wrong ? L.take.en : L.en;
      $('#surtitle').className = wrong ? 'wrong tier' + L.tier : 'right';
      for (const f of document.querySelectorAll('.fig')) {
        const sings = L.lanes.length > 1 || f.dataset.who === L.who;
        f.classList.toggle('singing', sings);
        if (sings && L.state === 'miss') { f.classList.add('lost'); setTimeout(() => f.classList.remove('lost'), 1400); }
        // a third slip in a row: the singer leans down to the prompter's box and pleads for the words
        f.classList.toggle('plead', sings && L.state === 'miss' && L.tier >= 3);
      }
      if (wrong) {
        const k = run.id + ':' + L.i + ':' + L.takes.indexOf(L.take);
        const isNew = addGag(k); if (isNew) run.newGags++;
        run.heard.push({ it: L.take.it, en: L.take.en, isNew });
        const laugh = L.tier >= 3 ? 'laugh_big' : 'laugh_small';
        // the house laughs after the wrong line, not over it, so the wrong words stay clear
        playSfx(laugh, run.T0 + L.e - 0.1, L.tier >= 2 ? 0.9 : 0.6);
      }
      if (run.teach && L.i >= 1) { $('#teach').hidden = true; run.teach = false; store.set('taught', true); if (run.maestro) store.set('taughtM', true); }
    }
    if (L.shown && !L.cleared && t >= L.e - 0.25) {
      L.cleared = true; for (const f of document.querySelectorAll('.fig')) f.classList.remove('singing', 'plead');
      const clean = L.state === 'hit' && (!run.maestro || (L.syl.length && L.syl.every((n) => n.state === 'hit')));
      if (clean && (run.maestro || run.combo >= 3)) for (const f of singersOf(L)) { f.classList.add('bow'); setTimeout(() => f.classList.remove('bow'), 900); }
    }
  }
  if (!run.done && t > run.d.duration_ms / 1000 - 0.2) curtain();
}

function draw() {
  const t = songNow();
  const rails = {};
  for (const r of document.querySelectorAll('.rail')) rails[r.dataset.lane] = r;
  for (const n of run.notes) {
    const dt = n.tau - t;
    const vis = n.state === 'pending' ? dt < run.lead && dt > -0.5 : false;
    if (!n.el && vis) {
      const el = document.createElement('div');
      if (n.kind === 'syl') { el.className = 'note who-' + n.line.who; el.innerHTML = '<span>' + n.x + '</span>'; }
      else { el.className = 'card who-' + n.line.who + (run.maestro ? ' short' : ''); el.innerHTML = '<i class="head"></i><span class="ital">' + (run.maestro ? n.line.it.split(' ')[0].replace(/[,.;:!?]+$/, '') + '…' : n.line.it) + '</span>'; }
      rails[n.lane].appendChild(el); n.el = el;
    }
    if (n.el) {
      if (n.state !== 'pending') { n.el.classList.add(n.state === 'hit' ? 'gone' : 'dropped'); const e = n.el; n.el = null; setTimeout(() => e.remove(), 450); continue; }
      const p = Math.max(-0.3, dt / run.lead), r = rails[n.lane], w = r.clientWidth, mk = r.querySelector('.mark'), m = mk ? mk.offsetLeft + 2 : w * MARK[n.lane], cw = n.el.offsetWidth;
      // syllable notes are judged at their centre, line cards at the centre of the gold dot on their leading edge
      if (n.kind !== 'syl' && n.hoff == null) { const h = n.el.querySelector('.head'); n.hoff = h ? (n.lane === 'L' ? cw - h.offsetLeft - h.offsetWidth / 2 : h.offsetLeft + h.offsetWidth / 2) : 0; }
      const half = n.kind === 'syl' ? cw / 2 : n.hoff;
      const x = n.lane === 'L' ? m - p * m - cw + half : m + p * (w - m) - half;
      n.el.style.transform = 'translateX(' + x.toFixed(1) + 'px)';
      n.el.classList.toggle('near', Math.abs(dt) < 0.25);
    }
  }
  for (const n of run.notes) {
    const b = n.bubble; if (!b) continue;
    const k = (t - b.t0) / b.flight;
    if (k >= 1.25) { b.el.remove(); n.bubble = null; continue; }
    const q = Math.min(1, Math.max(0, k));
    const cx = (b.x0 + b.x1) / 2, cy = Math.min(b.y0, b.y1) - 120;
    const x = (1 - q) * (1 - q) * b.x0 + 2 * (1 - q) * q * cx + q * q * b.x1;
    const y = (1 - q) * (1 - q) * b.y0 + 2 * (1 - q) * q * cy + q * q * b.y1;
    b.el.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-100%) scale(' + (k >= 1 ? 1 + (k - 1) * 3 : 0.7 + 0.3 * q) + ')';
    b.el.style.opacity = k >= 1 ? String(Math.max(0, 1 - (k - 1) * 4)) : '1';
  }
  while (run.bp < run.beats.length && run.beats[run.bp].t <= t) { const B = run.beats[run.bp++]; if (B.t > t - 0.12) pulse(B.L); }
  const prog = Math.min(1, t / (run.d.duration_ms / 1000));
  $('#progress').style.width = (prog * 100).toFixed(2) + '%';
}

function pause() {
  if (!run || run.done) return;
  if (!run.paused) { run.paused = true; ctx.suspend(); $('#pause').hidden = false; }
}
function resume() { if (!run) return; $('#pause').hidden = true; ctx.resume().then(() => { run.paused = false; }); }

function curtain() {
  run.done = true; clearInterval(run.tick);
  window.__lastResult = { act: run.id, on_time: run.lines.filter((l) => l.state === 'hit').length, lines: run.lines.length, score: run.score, counts: { ...run.counts }, completes: true };
  if (run.rec) {
    const R = run.rec, meta = { act: run.id, offset: R.offset, lines: run.lines.map((l) => ({ i: l.i, state: l.state, tier: l.tier || 0, take: l.take ? l.take.file : null, sung: l.take ? l.take.it : l.it, err: l.notes.map((n) => n.err == null ? null : Math.round(n.err * 1000)) })) };
    setTimeout(() => { R.rec.onstop = () => { const fd = new FormData(); fd.append('meta', JSON.stringify(meta)); fd.append('audio', new Blob(R.chunks, { type: 'audio/webm' }), 'rec.webm'); fetch('api/rec', { method: 'POST', body: fd }).then(() => { window.__recDone = true; }); }; R.rec.stop(); }, 600);
  }
  const n = run.lines.filter((l) => l.state !== 'skip').length, ontime = run.lines.filter((l) => l.state === 'hit').length;
  const sylN = run.notes.filter((x) => x.kind === 'syl' && x.state !== 'skip').length, sylOk = run.counts.sylHit;
  const acc = (ontime + sylOk) / (n + sylN), lineAcc = n ? ontime / n : 0;
  const fullCombo = run.best >= n + sylN && n + sylN > 0;
  window.__lastResult.syllables = sylN; window.__lastResult.syllables_hit = sylOk; window.__lastResult.level = run.maestro ? 'maestro' : 'prompter';
  const verdict = fullCombo ? ['Bravissimo!', 'A standing ovation. Every cue, every word, on the beat.', 'applause']
    : acc >= 0.9 && lineAcc >= 0.9 ? ['Bravissimo!', ontime === n ? 'The house is on its feet. Not one wrong word.' : 'The house is on its feet.', 'applause']
    : Math.min(acc, lineAcc) >= 0.6 ? ['Bravi!', 'A few creative lyrics. The audience is being kind.', 'applause_polite']
      : ['What a comedy!', 'The audience loved it. The maestro did not.', 'laugh_big'];
  playSfx(verdict[2], 0, 0.9);
  const best = store.get('best', {}); const bk = bestKey(run.id); const prev = best[bk];
  if (!prev || run.score > prev.score) { best[bk] = { score: run.score, acc }; store.set('best', best); }
  $('#cc-kicker').innerHTML = 'Curtain call · ' + (run.maestro ? 'Maestro' : 'Prompter') + (prev && run.score > prev.score ? ' · new best' : '') + ' ' + roseRow(roses(acc));
  const nextId = ACTS[ACTS.indexOf(run.id) + 1];
  $('#cc-verdict').textContent = verdict[0]; $('#cc-line').textContent = verdict[1];
  $('#cc-stats').innerHTML = '<div><b>' + ontime + '/' + n + '</b><span>lines on time</span></div><div><b>' + run.score.toLocaleString('en') + '</b><span>score</span></div><div><b>' + run.best + '</b><span>best run</span></div>' +
    (run.maestro ? '<div><b>' + sylOk + '/' + sylN + '</b><span>syllables on the beat</span></div>' : '<div><b>' + run.counts.shh + '</b><span>stray taps (Shh!)</span></div>');
  $('#cc-grades').innerHTML = 'Perfetto <b>' + run.counts.perfetto + '</b> · Bene <b>' + run.counts.bene + '</b> · Così così <b>' + run.counts.cosi + '</b>';
  $('#cc-stage').innerHTML = backdrop(run.id) + CAST[run.id].map((c) => '<div class="fig" style="left:' + c.x + '%">' + figure(c.kind) + '</div>').join('') +
    (acc >= 0.9 ? Array.from({ length: fullCombo ? 14 : 7 }, (_, i) => '<i class="rose" style="left:' + (8 + i * (84 / (fullCombo ? 14 : 7))).toFixed(1) + '%;animation-delay:' + (i * 0.13).toFixed(2) + 's;--rx:' + (i * 47 % 360) + 'deg"></i>').join('') : '');
  $('#cc-heard').innerHTML = run.heard.length ? '<h3>What was sung instead</h3>' + run.heard.map((h) => '<p><i>' + h.it + '</i> <span>' + h.en + '</span>' + (h.isNew ? ' <em>new</em>' : '') + '</p>').join('') : '<p class="clean">Every line as ' + (/Da Ponte/.test(run.d.source_ref.librettist) ? 'Da Ponte' : run.d.source_ref.librettist.split(' ').pop()) + ' wrote it.</p>';
  $('#cc-next').hidden = !nextId; $('#cc-next').onclick = () => startAct(nextId);
  $('#cc-again').onclick = () => startAct(run.id);
  $('#curtain').hidden = false; document.body.classList.add('curtain-down');
  setTimeout(() => show('results'), 1200);
  setTimeout(() => { $('#curtain').hidden = true; document.body.classList.remove('curtain-down'); }, 1300);
}

// ---------- gag reel ----------
async function gagReel() {
  show('gags');
  const g = gags(); const list = $('#gaglist'); list.innerHTML = '';
  for (const id of ACTS) {
    if (!data[id]) data[id] = await (await fetch('data/' + id + '.json')).json();
    const d = data[id];
    const items = d.lines.flatMap((l) => l.takes.map((t, k) => t && { key: id + ':' + l.i + ':' + k, l, t, k })).filter(Boolean);
    list.insertAdjacentHTML('beforeend', '<h3>' + d.title + ' <span>' + items.filter((x) => g.has(x.key)).length + ' / ' + items.length + '</span></h3>');
    const ol = document.createElement('ol');
    for (const l of d.lines) {
      const li = document.createElement('li');
      li.innerHTML = '<div class="gl"><small>' + (l.i + 1) + '</small>' + l.it + '</div><div class="chips"></div>';
      const chips = li.querySelector('.chips');
      l.takes.forEach((t, k) => {
        if (!t) return;
        const key = id + ':' + l.i + ':' + k;
        if (g.has(key)) { const b = document.createElement('button'); b.className = 'chip'; b.title = t.en; b.textContent = t.it; b.onclick = () => playGag(id, t, b); chips.appendChild(b); }
        else chips.insertAdjacentHTML('beforeend', '<span class="chip lockd" title="miss this line ' + (k + 1) + ' in a row">' + ['1st', '2nd', '3rd'][k] + ' slip</span>');
      });
      ol.appendChild(li);
    }
    list.appendChild(ol);
  }
}
let gagSrc = null;
async function playGag(id, t, li) {
  audio(); if (gagSrc) try { gagSrc.stop(); } catch {}
  document.querySelectorAll('#gaglist .playing').forEach((x) => x.classList.remove('playing')); li.classList.add('playing');
  const b = await loadBuf('audio/' + id + '/' + t.file);
  const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.master); s.start(0, 0, t.to_end ? 6.5 : undefined); gagSrc = s;
  s.onended = () => li.classList.remove('playing');
}

// ---------- encore (live inpainting) ----------
async function encore() {
  show('encore');
  if (!data.act1) data.act1 = await (await fetch('data/act1.json')).json();
  const sel = $('#enc-line'); sel.innerHTML = data.act1.lines.map((l) => '<option value="' + l.i + '">' + (l.i + 1) + '. ' + l.it + '</option>').join('');
  $('#enc-status').textContent = ''; $('#enc-play').hidden = true;
  encoreLeft();
}
let encBusy = false;
async function encoreLeft() { try { const h = await (await fetch('api/encore/status', { cache: 'no-store' })).json(); $('#enc-left').textContent = h.enabled ? h.left + ' live encores left today' : 'Live encores are off right now.'; } catch { $('#enc-left').textContent = ''; } }
async function encoreGo(ev) {
  ev.preventDefault(); audio();
  const line = +$('#enc-line').value, text = $('#enc-text').value.trim();
  const st = $('#enc-status');
  if (!text) { st.className = 'err'; st.textContent = 'Write the words to sing first.'; return; }
  if (encBusy) return; encBusy = true;
  $('#enc-go').disabled = true; $('#enc-play').hidden = true;
  st.className = ''; st.textContent = 'The prompter whispers your line… Eleven Music is re-singing line ' + (line + 1) + ' with the orchestra kept, then Scribe listens back to check the words.';
  const mineKey = line + '|' + text.toLowerCase(); const mine = new Set(store.get('mine', []));
  const t0 = performance.now();
  try {
    const r = await fetch('api/encore', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ line, text }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'failed');
    const heard = j.heard != null ? ' Scribe heard: “' + (j.heard || '…') + '”' + (j.recall != null ? ' (' + Math.round(j.recall * 100) + '% of your words' + (j.tries > 1 ? ', after a second take' : '') + ').' : '.') : '';
    st.textContent = (j.cached ? (mine.has(mineKey) ? 'You wrote this one before. Here it is again.' : 'Somebody wrote this one before you. Here it is again.') : 'Eleven Music sang it in ' + ((j.sung_ms || j.ms) / 1000).toFixed(1) + ' s.') + heard;
    mine.add(mineKey); store.set('mine', [...mine].slice(-50));
    const b = await loadBuf(j.url);
    const L = data.act1.lines[line];
    const play = () => {
      if (gagSrc) try { gagSrc.stop(); } catch {}
      const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.master);
      const from = Math.max(0, L.s_ms / 1000 - 3), to = L.e_ms / 1000 + 1;
      s.start(0, from, to - from); gagSrc = s;
      flog({ kind: 'clip', file: j.url, at: performance.now() / 1000, from, dur: to - from });
      $('#enc-sur').innerHTML = '<i>' + j.text + '</i>' + (j.en ? '<span>' + j.en + '</span>' : '');
      $('#enc-sur').classList.remove('on'); const fig = $('#enc-stage .fig'); fig.classList.remove('singing');
      clearTimeout(window.__encT1); clearTimeout(window.__encT2);
      window.__encT1 = setTimeout(() => { $('#enc-sur').classList.add('on'); fig.classList.add('singing'); }, (L.onset_ms / 1000 - from) * 1000);
      window.__encT2 = setTimeout(() => fig.classList.remove('singing'), (L.e_ms / 1000 - 0.3 - from) * 1000);
    };
    $('#enc-play').hidden = false; $('#enc-play').onclick = play; play();
  } catch (e) { st.className = 'err'; st.textContent = String(e.message || e); }
  $('#enc-go').disabled = false; encBusy = false; encoreLeft();
}

// ---------- sound check ----------
let chk = null;
function soundCheck() {
  show('check'); audio();
  const period = 0.8, start = ctx.currentTime + 0.5;
  const click = () => { const b = ctx.createBuffer(1, 2205, 44100), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.sin(i / 44100 * 2 * Math.PI * 1800) * Math.exp(-i / 300); return b; };
  const cb = click(); let next = start;
  chk = { start, period, timer: setInterval(() => { while (next < ctx.currentTime + 0.3) { const s = ctx.createBufferSource(); s.buffer = cb; s.connect(ctx.master); s.start(next); next += period; } }, 50) };
  const loop = () => {
    if (!chk) return;
    const ts = ctx.getOutputTimestamp ? ctx.getOutputTimestamp() : null;
    const ct = ts && ts.contextTime > 0 ? ts.contextTime + (performance.now() - ts.performanceTime) / 1000 : ctx.currentTime - (ctx.outputLatency || 0);
    const ph = (((ct - settings.offset / 1000 - start) % period) + period) % period / period;
    $('#chk-dot').style.transform = 'translateY(' + ((ph < 0.5 ? ph : ph - 1) * 220).toFixed(1) + 'px)';
    $('#chk-ring').classList.toggle('hit', ph < 0.06 || ph > 0.94);
    $('#chk-val').textContent = (settings.offset > 0 ? '+' : '') + settings.offset + ' ms';
    chk.raf = requestAnimationFrame(loop);
  };
  loop();
}
function nudge(ms) { settings.offset = Math.max(-200, Math.min(400, settings.offset + ms)); store.set('settings', settings); }
function stopCheck() { if (chk) { clearInterval(chk.timer); cancelAnimationFrame(chk.raf); chk = null; } }

// ---------- bot (film and tests only: ?bot=good or ?bot=mix) ----------
function botPlay() {
  const plan = run.lines.map((L, i) => run.bot === 'good' ? 0 : run.bot === 'miss' ? null : [0, 0.03, null, 0.25, 0, -0.03, null, null, 0, 0.02, -0.3, 0, null, 0.01, 0, 0][i % 16]);
  const iv = setInterval(() => {
    if (!run || run.done) return clearInterval(iv);
    const t = songNow();
    for (const L of run.lines) {
      if (L.botDone) continue; const e = plan[L.i];
      if (e == null) { L.botDone = true; continue; }
      if (t >= L.tau + e) { L.botDone = true; for (const n of L.notes) tap(n.lane, performance.now()); }
    }
    if (run.maestro) for (const n of run.notes) if (n.kind === 'syl' && !n.botDone && t >= n.tau) { n.botDone = true; if (plan[n.line.i] != null && !(run.bot === 'mix' && n.line.i % 5 === 3 && n.x.length > 2)) tap(n.lane, performance.now()); }
  }, 4);
}

// test patterns (inputs test): exact tap times, judged as if pressed at that instant
function patternPlay(p) {
  const evs = [];
  if (p.type === 'offsets') run.lines.forEach((L, i) => {
    const o = p.offsets_ms[i], so = o == null ? (p.syl_always ? 0 : null) : o;
    if (o != null && L.state !== 'skip') for (const ln of (p.lane === 'auto' ? L.lanes : [p.lane])) evs.push({ t: L.tau + o / 1000, lane: ln });
    // syllables are played even when their line started before 'from' (a film shot that starts mid-line)
    if (so != null && p.syl && run.maestro && !(p.syl_skip || []).includes(i)) for (const n of L.syl || []) if (n.state !== 'skip') evs.push({ t: n.tau + so / 1000, lane: n.lane });
  });
  if (p.type === 'mash') for (let t = p.from_s; t <= Math.min(p.to_s, run.d.duration_ms / 1000); t += p.every_ms / 1000) for (const ln of (p.lane === 'both' ? ['L', 'R'] : [run.id === 'act1' ? 'C' : p.lane])) evs.push({ t, lane: ln });
  evs.sort((a, b) => a.t - b.t); let k = 0;
  const iv = setInterval(() => {
    if (!run || run.done) return clearInterval(iv);
    const now = songNow(), pn = performance.now();
    while (k < evs.length && evs[k].t <= now + 0.02) { const e = evs[k++]; tap(e.lane, pn + (e.t - now) * 1000); }
  }, 3);
}

// ---------- input ----------
const down = new Set();
addEventListener('keydown', (e) => {
  if (document.body.dataset.screen === 'play') {
    if (e.code === 'Escape' || e.code === 'KeyP') { run && (run.paused ? resume() : pause()); return; }
    if (e.code === 'BracketLeft') { nudge(-5); return; } if (e.code === 'BracketRight') { nudge(5); return; }
    if (e.repeat || down.has(e.code)) return; down.add(e.code);
    const lane = run && single(run.id) ? (/^(Space|Key[A-Z]|Enter|Arrow)/.test(e.code) ? 'C' : null) : laneOf(e.code);
    if (lane) { e.preventDefault(); tap(lane, e.timeStamp); }
    else if (e.code === 'Space') e.preventDefault();
  } else if (document.body.dataset.screen === 'check') {
    if (e.code === 'ArrowLeft') nudge(-10); if (e.code === 'ArrowRight') nudge(10);
    if (e.code === 'ArrowDown') nudge(-1); if (e.code === 'ArrowUp') nudge(1);
    if (e.code === 'Escape') { stopCheck(); menu(); }
  } else if (e.code === 'Escape') menu();
});
addEventListener('keyup', (e) => down.delete(e.code));
$('#playfield').addEventListener('pointerdown', (e) => {
  if (!run || e.target.closest('button')) return;
  e.preventDefault();
  // two lanes: side by side they split the screen left and right; stacked (phones) the upper half is the top lane
  let lane = 'C';
  if (!single(run.id)) {
    const rl = $('.rail[data-lane="L"]').getBoundingClientRect(), rr = $('.rail[data-lane="R"]').getBoundingClientRect();
    lane = rl.bottom <= rr.top + 1 ? (e.clientY < (rl.bottom + rr.top) / 2 ? 'L' : 'R') : (e.clientX < innerWidth / 2 ? 'L' : 'R');
  }
  tap(lane, e.timeStamp);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
for (const id of ACTS) $('#go-' + id).onclick = () => startAct(id);
$('#go-gags').onclick = gagReel; $('#go-encore').onclick = encore; $('#go-check').onclick = soundCheck; $('#go-about').onclick = () => show('about');
for (const b of document.querySelectorAll('[data-back]')) b.onclick = () => { stopCheck(); if (gagSrc) try { gagSrc.stop(); } catch {} menu(); };
$('#resume').onclick = resume; $('#quit').onclick = () => { $('#pause').hidden = true; if (ctx.state === 'suspended') ctx.resume(); menu(); };
$('#cc-menu').onclick = menu; $('#cc-gags').onclick = gagReel;
$('#enc-form').onsubmit = encoreGo;
$('#chk-minus').onclick = () => nudge(-10); $('#chk-plus').onclick = () => nudge(10);
for (const b of document.querySelectorAll('#level button')) b.onclick = () => { settings.level = b.dataset.level; store.set('settings', settings); menu(); };
if (params.get('level') && LEVELS[params.get('level')]) settings.level = params.get('level');
$('#win').value = settings.windows; $('#win').onchange = (e) => { settings.windows = e.target.value; store.set('settings', settings); };
Promise.all(ACTS.map(async (id) => { data[id] = await (await fetch('data/' + id + '.json')).json(); return data[id].lines.reduce((a, l) => a + l.takes.filter(Boolean).length, 0); }))
  .then((n) => { totalGags = n.reduce((a, b) => a + b, 0); $('#gagcount').textContent = gags().size + ' / ' + totalGags; });
fetch('numbers.json').then((r) => r.json()).then((n) => { const el = $('#about-numbers'); if (el && n.headline) el.innerHTML = n.headline.map((h) => '<li><b>' + h.value + '</b> ' + h.label + '</li>').join(''); }).catch(() => {});
if (params.get('act') && ACTS.includes(params.get('act'))) { const go = () => { removeEventListener('pointerdown', go); startAct(params.get('act')); }; addEventListener('pointerdown', go); }
$('#poster').innerHTML = backdrop('act1') + '<div class="fig singing" style="left:50%">' + figure('countess') + '</div><div class="poster-card">Dove sono i bei momenti</div>';
$('#enc-stage').innerHTML = backdrop('act1') + '<div class="fig" style="left:50%">' + figure('countess') + '</div>';
menu();
window.__prompter = { get run() { return run; }, startAct, songNow: () => run && songNow(), menu, show, gagReel, encore };
if (FILM) {
  document.body.classList.add('film');
  Promise.all([loadSfx(), ...ACTS.map((a) => loadAct(a))]).then(() => { store.set('taught', true); store.set('taughtM', true); document.body.classList.add('film-ready'); });
  window.__filmMark = () => { window.__film = []; window.__filmMarkPerf = performance.now() / 1000; return window.__filmMarkPerf; };
}
