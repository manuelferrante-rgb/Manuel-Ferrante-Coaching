// ¿oodLift — interfaccia.
// Copyright (C) 2026 Manuel Ferrante Coaching — AGPL-3.0-or-later (vedi LICENSE).
import { FilesetResolver, PoseLandmarker } from './vendor/mediapipe/vision_bundle.js';
import { LIFTS, endMessage } from './judge.js?v=20261229e';
import { pickPerson, countPeople } from './core.js';
import { trackPlate, trackBelt, trackPatch, barFromPlate, barFromLine, plateStayed } from './plates.js?v=20261229g';
import { cameraShift, stabilize } from './motion.js';
import { secondEye, resetSecondEye, stats as secondStats } from './second.js';
import { saveResult, videoCopy, archiveOn } from './archive.js?v=20261230d';

const $ = id => document.getElementById(id);
const GOLD = '#c9a35a', RED = '#e5484d', WHITE = '#f5f5f0', ORANGE = '#f08c2e';
const MAX_SECONDS = 120; // serie lunghe con pause (n04: 8 squat in 107 s). Manuel: "analizza quello che serve"
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32]];

// Safari < 16 non ha roundRect: ripiego su un rettangolo semplice.
if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h) { this.rect(x, y, w, h); };

const state = { lift: null, vision: null, models: {}, live: null, result: null, urls: [], facing: 'environment' };
// Con ?debug nell'indirizzo i dati dell'analisi restano accessibili dalla console (utile per chi contribuisce).
if (new URLSearchParams(location.search).has('debug')) window.__goodlift = state;

// ── navigazione ─────────────────────────────────
function show(screen) {
  if (document.body.dataset.screen === 'home' && screen !== 'home') history.pushState({ screen }, '', '#' + screen);
  document.body.dataset.screen = screen;
  window.scrollTo(0, 0);
}
let JOB = 0; // analisi in corso: cambia quando se ne avvia un'altra o si torna alla prima schermata
function goHome() {
  JOB++;
  stopLive();
  state.copy?.stop();
  for (const id of ['scan-video', 'replay-video']) { const v = $(id); v.pause(); v.removeAttribute('src'); v.load(); }
  state.urls.forEach(u => URL.revokeObjectURL(u)); state.urls = [];
  state.result = null;
  $('save-video').hidden = true;
  document.body.dataset.screen = 'home';
  if (location.hash) history.replaceState(null, '', location.pathname);
}
document.querySelectorAll('[data-home]').forEach(b => b.addEventListener('click', () => history.state ? history.back() : goHome()));
window.addEventListener('popstate', goHome);

// L'alzata la sceglie la persona (griglia nella prima schermata, ricordata).
// Per le prove: ?lift=squat (o panca, stacco, trazioni, dip, muscleup) la impone.

// ── modelli MediaPipe (caricati solo quando servono) ──
const QS = new URLSearchParams(location.search);
const QS_LIFT = LIFTS[QS.get('lift')] ? QS.get('lift') : null; // per le prove: ?lift=squat
// L'alzata la sceglie la persona (griglia nella prima schermata, ricordata per la volta dopo).
// FORCED = l'alzata dell'analisi in corso: con l'alzata scelta il riconoscimento non serve.
let FORCED = QS_LIFT;
const MODEL_OVERRIDE = QS.get('model');        // es. ?model=lite per i test
const DELEGATE_OVERRIDE = QS.get('delegate');  // es. ?delegate=CPU
// Il modello si salva nel telefono la prima volta: dalle volte dopo parte subito, anche offline.
const modelUrl = kind => new URL(`models/pose_landmarker_${kind}.task`, import.meta.url).href;
async function modelBuffer(kind) {
  try {
    const cache = await caches.open('goodlift-models-v1');
    let res = await cache.match(modelUrl(kind));
    if (!res) {
      res = await fetch(modelUrl(kind));
      if (!res.ok) return null;
      await cache.put(modelUrl(kind), res.clone());
    }
    return new Uint8Array(await res.arrayBuffer());
  } catch { return null; } // niente Cache API (es. navigazione privata): si scarica normalmente
}
const loading = {};
async function getModel(kind) {
  if (kind === 'heavy' && MODEL_OVERRIDE) kind = MODEL_OVERRIDE;
  if (state.models[kind]) return state.models[kind];
  return (loading[kind] ??= createModel(kind).finally(() => { delete loading[kind]; }));
}
// Analisi: modalità "immagine", cioè ogni fotogramma cerca da capo tutte le persone. In modalità
// "video" il modello insegue le persone già trovate e, se ce n'è più di una (giudici, spotter),
// spesso perde l'atleta. La diretta resta in modalità video (più leggera).
async function createModel(kind, mode = kind === 'lite' ? 'VIDEO' : 'IMAGE') {
  state.vision ??= await FilesetResolver.forVisionTasks(new URL('vendor/mediapipe/wasm', import.meta.url).href.replace(/\/$/, ''));
  const buf = await modelBuffer(kind);
  const opts = delegate => ({
    baseOptions: buf ? { modelAssetBuffer: buf, delegate } : { modelAssetPath: modelUrl(kind), delegate },
    runningMode: mode, numPoses: 1,
    minPoseDetectionConfidence: 0.3, minPosePresenceConfidence: 0.3, minTrackingConfidence: 0.3,
  });
  let model;
  if (DELEGATE_OVERRIDE) model = await PoseLandmarker.createFromOptions(state.vision, opts(DELEGATE_OVERRIDE));
  else try { model = await PoseLandmarker.createFromOptions(state.vision, opts('GPU')); }
  catch { model = await PoseLandmarker.createFromOptions(state.vision, opts('CPU')); }
  model.__numPoses = 1; model.__mode = mode;
  return (state.models[kind] = model);
}
let lastTs = 0;
const nextTs = () => (lastTs = Math.max(lastTs + 1, Math.round(performance.now())));
const detect = (model, video) => model.__mode === 'IMAGE' ? model.detect(video) : model.detectForVideo(video, nextTs());
const toPoses = res => (res?.landmarks ?? []).map(lm => lm.map(p => ({ x: p.x, y: p.y, visibility: p.visibility ?? 1 })));

// ── disegno ─────────────────────────────────────
function fitCanvas(canvas) {
  const r = canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return { ctx: canvas.getContext('2d'), w, h, dpr };
}
function setAspect(stage, video) {
  if (video.videoWidth && video.videoHeight) stage.style.setProperty('--ar', video.videoWidth / video.videoHeight);
}
function sideOf(lm) {
  const v = ids => ids.reduce((a, i) => a + (lm[i]?.visibility ?? 0), 0);
  return v([11, 23, 25, 27]) >= v([12, 24, 26, 28]) ? { S: 11, H: 23, K: 25, A: 27 } : { S: 12, H: 24, K: 26, A: 28 };
}
function angle(a, b, c, w, h) {
  const v1x = (a.x - b.x) * w, v1y = (a.y - b.y) * h, v2x = (c.x - b.x) * w, v2y = (c.y - b.y) * h;
  return Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y))))) * 180 / Math.PI;
}
function drawSkeleton(ctx, lm, w, h, { color = GOLD, width = 2.5, glow = 0, alpha = 1, dpr = 1 } = {}) {
  if (!lm) return;
  ctx.save();
  ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = width * dpr; ctx.lineCap = 'round';
  if (glow) { ctx.shadowColor = color; ctx.shadowBlur = glow * dpr; }
  ctx.beginPath();
  for (const [a, b] of BONES) {
    if ((lm[a].visibility ?? 1) < 0.4 || (lm[b].visibility ?? 1) < 0.4) continue;
    ctx.moveTo(lm[a].x * w, lm[a].y * h); ctx.lineTo(lm[b].x * w, lm[b].y * h);
  }
  ctx.stroke();
  ctx.shadowBlur = 0; ctx.fillStyle = WHITE;
  for (const i of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    if ((lm[i].visibility ?? 1) < 0.4) continue;
    ctx.beginPath(); ctx.arc(lm[i].x * w, lm[i].y * h, 3.2 * dpr, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
function tag(ctx, text, x, y, dpr, color = GOLD, bg = 'rgba(13,13,13,.78)') {
  ctx.save();
  ctx.font = `${12.5 * dpr}px "DM Mono", monospace`;
  const pad = 6 * dpr, tw = ctx.measureText(text).width;
  ctx.fillStyle = bg; ctx.strokeStyle = color; ctx.lineWidth = 1 * dpr;
  ctx.beginPath(); ctx.roundRect(x, y - 11 * dpr, tw + pad * 2, 22 * dpr, 5 * dpr); ctx.fill(); ctx.stroke();
  ctx.fillStyle = color; ctx.textBaseline = 'middle'; ctx.fillText(text, x + pad, y);
  ctx.restore();
}
function corners(ctx, w, h, dpr) {
  const m = 14 * dpr, l = 26 * dpr;
  ctx.save(); ctx.strokeStyle = GOLD; ctx.lineWidth = 2 * dpr; ctx.globalAlpha = .8;
  ctx.beginPath();
  for (const [x, y, sx, sy] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]]) {
    ctx.moveTo(x, y + l * sy); ctx.lineTo(x, y); ctx.lineTo(x + l * sx, y);
  }
  ctx.stroke(); ctx.restore();
}

// Effetto "scan raggi X": griglia, linea di scansione, scheletro luminoso e angoli.
function drawScan(canvas, lm) {
  const { ctx, w, h, dpr } = fitCanvas(canvas);
  ctx.clearRect(0, 0, w, h);
  ctx.save(); ctx.strokeStyle = 'rgba(201,163,90,.07)'; ctx.lineWidth = 1;
  const step = w / 10;
  for (let x = step; x < w; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = step; y < h; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  ctx.restore();
  const y = ((performance.now() / 1700) % 1) * h;
  const g = ctx.createLinearGradient(0, y - 90 * dpr, 0, y);
  g.addColorStop(0, 'rgba(201,163,90,0)'); g.addColorStop(1, 'rgba(201,163,90,.22)');
  ctx.fillStyle = g; ctx.fillRect(0, y - 90 * dpr, w, 90 * dpr);
  ctx.save(); ctx.strokeStyle = GOLD; ctx.lineWidth = 2 * dpr; ctx.shadowColor = GOLD; ctx.shadowBlur = 14 * dpr;
  ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); ctx.restore();
  corners(ctx, w, h, dpr);
  if (lm) {
    drawSkeleton(ctx, lm, w, h, { glow: 16, width: 2.6, dpr });
    // gli angoli che contano per l'alzata scelta
    const left = (lm[11].visibility ?? 0) + (lm[23].visibility ?? 0) >= (lm[12].visibility ?? 0) + (lm[24].visibility ?? 0);
    const id = left ? { S: 11, E: 13, W: 15, H: 23, K: 25, A: 27 } : { S: 12, E: 14, W: 16, H: 24, K: 26, A: 28 };
    const vw = $('scan-video').videoWidth || w, vh = $('scan-video').videoHeight || h;
    const ang = (a, b, c) => angle(lm[id[a]], lm[id[b]], lm[id[c]], vw, vh);
    const TAGS = {
      squat: [['KNEE', 'H', 'K', 'A'], ['HIP', 'S', 'H', 'K']],
      stacco: [['HIP', 'S', 'H', 'K'], ['KNEE', 'H', 'K', 'A']],
      panca: [['ELBOW', 'S', 'E', 'W']],
      trazioni: [['ELBOW', 'S', 'E', 'W'], ['KNEE', 'H', 'K', 'A']],
      dip: [['ELBOW', 'S', 'E', 'W']],
      muscleup: [['KNEE', 'H', 'K', 'A'], ['ELBOW', 'S', 'E', 'W']],
    }[state.lift] || [];
    // stacco: la spalla deve finire dietro il bilanciere (linea verticale del bilanciere = le mani)
    if (state.lift === 'stacco' && (lm[id.S].visibility ?? 0) > 0.4 && (lm[id.W].visibility ?? 0) > 0.4) {
      const bx = lm[id.W].x * w;
      ctx.save(); ctx.setLineDash([6 * dpr, 6 * dpr]); ctx.strokeStyle = 'rgba(245,245,240,.6)'; ctx.lineWidth = 1.2 * dpr;
      ctx.beginPath(); ctx.moveTo(bx, 0); ctx.lineTo(bx, h); ctx.stroke(); ctx.restore();
      tag(ctx, 'SHOULDER', lm[id.S].x * w + 12 * dpr, lm[id.S].y * h, dpr);
    }
    for (const [name, a, b, c] of TAGS) {
      const v = ang(a, b, c), p = lm[id[b]];
      if (Number.isFinite(v) && (p.visibility ?? 1) > 0.4) tag(ctx, `${name} ${Math.round(v)}°`, p.x * w + 12 * dpr, p.y * h, dpr);
    }
    // trazioni: il mento (sotto la bocca)
    if (state.lift === 'trazioni' && (lm[0].visibility ?? 0) > 0.5) {
      const m = lm[left ? 9 : 10], n = lm[0];
      const cy = m.y + Math.max(0, m.y - n.y);
      ctx.save(); ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(m.x * w, cy * h, 4 * dpr, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      tag(ctx, 'CHIN', m.x * w + 12 * dpr, cy * h, dpr);
    }
  }
}

// ── analisi di un video (caricato o registrato) ──
// Dove si muove l'atleta: il punto che fa l'alzata (anca nello squat, bilanciere in panca e stacco,
// spalle a corpo libero). Serve a saltare i tempi morti prima e dopo.
const MOVER = { squat: [23, 24], panca: [15, 16], stacco: [15, 16], trazioni: [11, 12], dip: [11, 12], muscleup: [11, 12] };
function activeWindow(track, lift, total) {
  const ids = MOVER[lift] || [23, 24];
  const pts = track.filter(f => f.lm).map(f => ({ t: f.t, y: (f.lm[ids[0]].y + f.lm[ids[1]].y) / 2 }));
  if (pts.length < 6) return [0, total];
  const ys = pts.map(p => p.y).sort((a, b) => a - b);
  const rest = ys[ys.length >> 1];
  const amp = Math.max(...pts.map(p => Math.abs(p.y - rest)));
  if (amp < 0.05) return [0, total]; // nessun movimento chiaro: si analizza tutto
  const act = pts.filter(p => Math.abs(p.y - rest) > 0.35 * amp);
  // margine: 2 s prima e dopo, per vedere i fermi (1 s) con un po' di respiro
  return [Math.max(0, act[0].t - 2.2), Math.min(total, act[act.length - 1].t + 2.2)];
}

async function analyzeVideo(url, { recordedSec = null, blob = null, track = null } = {}) {
  show('scan');
  state.copy?.stop(); state.copy = null; // archivio: la copia nuova parte dal replay di questo video
  try { state.copy = videoCopy(); } catch (e) { console.warn(e); }
  $('scan-error').textContent = '';
  const setPct = p => { $('scan-bar').style.width = p + '%'; $('scan-pct').textContent = Math.round(p) + '%'; };
  setPct(0);
  $('scan-label').textContent = 'Analisi in corso…';
  const video = $('scan-video'), canvas = $('scan-canvas');
  // l'effetto scansione parte subito, prima ancora che il video sia pronto
  let lastLm = null, raf = 0, alive = true;
  const anim = () => { if (!alive) return; drawScan(canvas, lastLm); raf = requestAnimationFrame(anim); };
  anim();
  const stop = msg => { alive = false; cancelAnimationFrame(raf); $('scan-error').textContent = msg; };

  // modello e video si preparano insieme
  // MediaPipe fa il giro, il secondo occhio (YOLOX + RTMPose) ricontrolla quando serve. ?secondo = solo il
  // secondo occhio (provato il 21 dic: più veloce ma meno preciso, 38/55 contro 51/55; resta per le prove).
  const ONLY2 = QS.has('secondo');
  const job = ++JOB;
  const modelP = ONLY2 ? Promise.resolve(null) : getModel('heavy').then(async m => {
    // In palestra ci sono quasi sempre altre persone (giudici, spotter): si cercano fino a 3 persone
    // e poi pickPerson sceglie chi fa l'alzata. Con una sola, il modello può agganciare un giudice.
    // Si parte cercando tutti (modalità immagine); se nei primi fotogrammi c'è una persona sola si
    // passa subito alla modalità veloce (samplePlaying).
    if (m.__numPoses !== 3 || m.__mode !== 'IMAGE') { await m.setOptions({ runningMode: 'IMAGE', numPoses: 3 }); m.__numPoses = 3; m.__mode = 'IMAGE'; }
    return m;
  });
  modelP.catch(() => {});
  const T0 = performance.now(); state.timing = {}; // tempi (per ?debug)
  try { await loadVideo(video, url); }
  catch (e) { console.error(e); return stop(INAPP ? 'Questo video non si apre nel browser di questa app. Aprilo in Safari o Chrome (tocca ··· in alto e «Apri nel browser»).' : 'Questo video non si apre in questo browser. Prova con un video .mp4, oppure registrati direttamente dall\'app.'); }
  setAspect($('scan-stage'), video);
  const vw = video.videoWidth, vh = video.videoHeight;
  const total = Math.min(MAX_SECONDS, await videoDuration(video, recordedSec));

  // Dove sta l'alzata: se ti sei registrato dall'app lo sappiamo già dalla diretta.
  state.lift = FORCED || null; state.ask = null; state.sure = null; state.chosen = false;
  const win = track?.length > 10 ? activeWindow(track, state.lift, total) : [0, total];

  let model;
  try { model = await modelP; }
  catch (e) { console.error(e); return stop('Non riesco a caricare il giudice. Controlla la connessione e riprova.'); }

  // Un solo giro sul video. Il video scorre (molto più veloce che saltare da un fotogramma
  // all'altro, soprattutto su iPhone) e la velocità si adatta: veloce quando sei fermo o non
  // c'è nessuno, più lento quando ti muovi, così l'alzata ha sempre ~12 fotogrammi al secondo.
  // Mentre analizza, mostra già quello che trova: le ripetizioni viste finora e com'erano.
  let lastPartial = -Infinity, lastHtml = '';
  const partial = frames => {
    try {
      const raw = frames.filter((f, i) => i === 0 || f.t > frames[i - 1].t + 1e-4);
      if (!state.lift) return;
      const r = LIFTS[state.lift].analyze(pickPerson(raw, state.lift, vw, vh), vw, vh);
      const reps = r.reps || [];
      if (!reps.length) return;
      const ok = reps.filter(x => x.verdict === 'good').length;
      const html = `<p class="sum">Finora: ${reps.length} ${reps.length === 1 ? 'ripetizione' : 'ripetizioni'} · ${ok} ${ok === 1 ? 'valida' : 'valide'} (provvisorio)</p>`
        + reps.map(x => `<span class="rep ${x.verdict}${x.cmd ? ' cmd' : ''}">${x.n}º</span>`).join('');
      if (html !== lastHtml) { $('scan-reps').innerHTML = html; lastHtml = html; } // si aggiorna solo se cambia
    } catch { /* risultato parziale non disponibile */ }
  };
  $('scan-reps').innerHTML = '';
  const onPose = (t, poses, frames) => {
    const lm = pickPerson([{ t: 0, poses }], state.lift, vw, vh)[0].lm;
    if (lm) lastLm = lm;
    setPct(100 * Math.min(1, (t - win[0]) / Math.max(0.01, win[1] - win[0])));
    if (frames && t - lastPartial >= 0.75 && frames.length >= 10) { lastPartial = t; liveUpdate(frames); if (!state.live) partial(frames); }
    return lm;
  };
  const gone = () => job !== JOB;
  state.timing.ready = performance.now() - T0;
  // Ripetizione per ripetizione: appena una è finita (l'atleta è tornato in partenza e il video è andato
  // avanti ancora un po') il suo giudizio è definitivo e si mostra subito; intanto si guardano le altre.
  let frozen = [];
  const liveUpdate = (frames, second = false) => {
    if (gone() || state.lift === 'stacco') return; // stacco: le tirate si contano sul disco, alla fine
    try {
      const raw = frames.filter((f, i) => i === 0 || f.t > frames[i - 1].t + 1e-4);
      if (raw.length < 10) return;
      const clean = pickPerson(raw, state.lift, vw, vh);
      clean.secondEye = second;
      const r = LIFTS[state.lift].analyze(clean, vw, vh);
      const lastT = raw[raw.length - 1].t;
      let added = false;
      // a metà video si mostra solo una ripetizione chiaramente vera: finita da un po' e ampia come le altre
      const amps = (r.reps || []).map(x => x.amp).filter(Number.isFinite).sort((a, b) => a - b), medAmp = amps[amps.length >> 1];
      for (const x of r.reps || []) {
        if (x.verdict === 'unclear' || x.end == null || lastT - x.end < 0.8) continue;
        if ((r.reps.length < 2 && lastT - x.end < 1.5) || (Number.isFinite(medAmp) && Number.isFinite(x.amp) && x.amp < 0.75 * medAmp)) continue;
        if (frozen.some(f => Math.abs(f.focus - x.focus) < 0.35)) continue;
        frozen.push(x); added = true;
      }
      if (!frozen.length) return;
      frozen.sort((a, b) => a.focus - b.focus);
      const shown = withReps(r, frozen);
      shown.trim = [Math.max(0, frozen[0].start - 0.5), total];
      if (!state.live) {
        state.live = { job, url, blob };
        state.last = { raw, prep: { frames: raw, shift: null }, url, blob, vw, vh, total, win };
        showResult(shown, clean, url, blob);
        $('live-note').hidden = false;
        if (second) { $('live-text').textContent = 'Controllo più preciso…'; $('reps').classList.add('checking'); }
      } else if (added || state.result) updateResult(shown, clean);
      if (!second) $('live-pct').textContent = `${Math.round(100 * Math.min(1, (lastT - win[0]) / Math.max(0.01, win[1] - win[0])))}%`;
    } catch (e) { console.warn(e); }
  };
  state.live = null;
  // a salti (stesso video = stesso risultato); ?play per la vecchia analisi mentre il video scorre
  let lastLive = -Infinity;
  let frames = ONLY2 ? await sampleSecond(video, win[0], win[1], total, (t, a, b) => { setPct(100 * Math.min(1, (t - a) / Math.max(0.01, b - a))); }, lm => { if (lm) lastLm = lm; }, gone,
    fs => { const t = fs[fs.length - 1]?.t ?? 0; if (t - lastLive >= 0.75) { lastLive = t; liveUpdate(fs); if (!state.live) partial(fs); } })
    : QS.has('play') ? await samplePlaying(video, model, win[0], win[1], onPose, gone) : null;
  if (frames === null) frames = await sampleSeeking(video, model, win[0], win[1], total, onPose, gone);
  if (!frames) { alive = false; return; } // l'utente è tornato indietro
  let raw = frames.filter((f, i) => i === 0 || f.t > frames[i - 1].t + 1e-4);
  state.timing.sampled = performance.now() - T0;
  let prep = prepare(raw, vw, vh);
  let { clean, result } = judge(prep, FORCED || recognizeLift(prep, vw, vh), vw, vh);
  state.timing.judged = performance.now() - T0;

  // Secondo occhio: se MediaPipe non riesce a giudicare, o nello squat la sua anca/ginocchio in buca
  // non tornano con quelli dell'altro modello (busto coperto dai dischi), si rifà l'analisi con
  // l'altro modello, che trova le articolazioni una per una e regge le parti coperte.
  state.second = null; state.prep2 = null; state.raw2 = null;
  if (!QS.has('nosecond') && !ONLY2) {
    try {
      // Manuel (21 dic): prima la correttezza, poi la velocità. Il secondo occhio parte se il primo giro non
      // riesce a giudicare, vede la persona capovolta, perde l'atleta a tratti o una ripetizione, o (squat)
      // la profondità in buca è incerta.
      const seen = clean.filter(f => f.lm).length / Math.max(1, clean.length);
      const repLost = (result.reps || []).some(r => r.verdict === 'unclear' && r.unclear !== endMessage(state.lift)); // (tagliata dalla fine del video: il secondo occhio non aiuta)
      const why = result.verdict === 'unclear' ? (result.warnings[0] === endMessage(state.lift) ? null : 'unclear')
        : state.lift !== 'panca' && flippedShare(clean) >= 0.3 ? 'flipped'
        : seen < 0.75 || repLost ? 'gaps'
        : state.lift === 'squat' ? await depthDisagrees(video, result, clean, vw, vh, gone) : null;
      state.second = { why };
      if (why) {
        $('scan-label').textContent = 'Controllo più preciso…';
        if (state.live?.job === job) { $('live-text').textContent = 'Controllo più preciso…'; $('live-pct').textContent = ''; $('reps').classList.add('checking'); }
        // se il primo modello non ha trovato l'atleta (es. vede solo lo spotter) il pezzo con l'alzata
        // non si può stimare dai suoi punti: si guarda tutto il video
        const w2 = why === 'depth' && clean.some(f => f.lm) ? activeWindow(clean, state.lift, total) : win;
        // anche il secondo occhio mostra le ripetizioni una alla volta (le sue sostituiscono quelle del primo giro)
        const frozen1 = frozen; frozen = []; let last2 = -Infinity;
        const f2 = await sampleSecond(video, Math.max(win[0], w2[0]), Math.min(win[1], w2[1]), total, (t, from, to) => { const p = 100 * Math.min(1, (t - from) / Math.max(0.01, to - from)); setPct(p); if (state.live?.job === job) $('live-pct').textContent = `${Math.round(p)}%`; }, lm => { if (lm) lastLm = lm; }, gone,
          fs => { const t = fs[fs.length - 1]?.t ?? 0; if (t - last2 >= 0.75) { last2 = t; liveUpdate(fs, true); } });

        if (f2 === false) { alive = false; return; }
        // con i punti del secondo occhio anche l'alzata si riconosce meglio
        const before = { lift: state.lift, ask: state.ask };
        const prep2 = prepare(f2, vw, vh);
        state.prep2 = prep2; state.raw2 = f2; // tenuti per la pillola: se si cambia alzata si prova anche con questi punti
        const { clean: c2, result: r2 } = judge(prep2, FORCED || recognizeLift(prep2, vw, vh), vw, vh);
        state.second.verdict = r2.verdict; state.second.frames = c2; // per ?debug
        if (r2.verdict !== 'unclear') { raw = f2; prep = prep2; clean = c2; result = r2; state.second.used = true; }
        else { frozen = frozen1; Object.assign(state, before); } // non è servito: restano le ripetizioni del primo giro
      }
    } catch (e) { console.warn(e); }
    state.timing.second = performance.now() - T0; state.timing.secondEye = { ...secondStats };
  }
  // ultimi calcoli (disco, traiettoria, verdetto finale): per qualche secondo il disegno delle linee si ferma; il
  // video continua e le linee si tolgono finché non c'è il risultato finale (Manuel, 30 dic: niente salti né fermi)
  await holdReplay();
  if (gone()) return;
  // panca: se le mani si vedono male (dietro il montante del rack o i dischi) le ripetizioni si perdono;
  // il disco invece si vede bene: si segue lui per sapere dov'è il bilanciere
  if (state.lift === 'panca' && result.verdict !== 'unclear') {
    // vista dai piedi o dalla testa: il bilanciere è una linea tra le mani, si segue lei (plates.js)
    let done = false;
    try {
      if (raw.some(f => f.gray)) {
        const sel = pickPerson(prep.frames, 'panca', vw, vh);
        const B = barFromLine(sel, raw.map(f => f.gray), GRAY_W, Math.round(GRAY_W * vh / vw), vw, vh, prep.shift);
        state.benchLine = B ? { found: B.found, sep: B.sep } : null; // per ?debug
        if (B) { const r2 = LIFTS.panca.analyze(B.filled, vw, vh); if (r2.verdict !== 'unclear') { if (r2.replay) r2.replay.shift = result.replay?.shift; result = r2; done = true; } }
      }
    } catch (e) { console.warn(e); }
    if (!done) try { const r3 = benchWithPlate(raw, prep, clean, result, vw, vh); if (r3) ({ clean, result } = r3); } catch (e) { console.warn(e); }
  }
  if (state.lift === 'stacco' && result.verdict !== 'unclear') {
    try { const r3 = deadliftWithPlate(raw, prep, result, vw, vh); if (r3) ({ result } = r3); } catch (e) { console.warn(e); }
  }
  alive = false; cancelAnimationFrame(raf);
  state.raw = raw; // per ?debug
  // tutto quello che serve per rigiudicare subito con un'altra alzata (pillola "SQUAT ▾")
  state.last = { raw, prep, prep2: state.prep2, raw2: state.raw2, url, blob, vw, vh, total, win };
  // le ripetizioni già mostrate restano come sono; si aggiungono quelle trovate dopo
  // Alla fine conta il giudizio sulla serie intera: le ripetizioni già mostrate che lo confermano restano
  // identiche; quelle che non sono ripetizioni vere spariscono; si aggiungono quelle nuove. Con il secondo
  // occhio vale il suo risultato.
  if (frozen.length && result.verdict !== 'unclear') {
    const fin = result.reps || [];
    const amps = fin.map(x => x.amp).filter(Number.isFinite).sort((a, b) => a - b), med = amps[amps.length >> 1];
    const merged = fin.map(x => frozen.find(f => Math.abs(f.focus - x.focus) < 0.35 && f.verdict === x.verdict) || x);
    // una ripetizione già mostrata, ampia come le altre, che il giudizio finale non ritrova (il modello l'ha
    // vista diversa) resta: si tolgono solo i movimenti piccoli presi per ripetizioni
    for (const f of frozen) {
      if (fin.some(x => Math.abs(x.focus - f.focus) < 0.35 || (f.focus >= x.start && f.focus <= (x.end ?? x.focus)))) continue;
      if (Number.isFinite(f.amp) && (!Number.isFinite(med) || f.amp >= 0.75 * med)) merged.push(f);
    }
    merged.sort((a, b) => a.focus - b.focus);
    result = withReps(result, merged);
  } else if (frozen.length && state.result?.result) result = withReps(state.result.result, frozen);
  finish(result, clean, !!state.live && state.live.job === job);
  state.timing.plate = performance.now() - T0;
  // archivio (se acceso): risultato e punti subito, il video leggero mentre gira il replay
  // archivio (se acceso): risultato e punti subito; la copia leggera del video parte ora, dopo il verdetto (non
  // rallenta niente) e va avanti da sola anche se si torna alla prima schermata
  if (archiveOn()) {
    const copy = state.copy; // registrata dal replay da quando è comparso il risultato
    if (copy && replay.video && (replay.video.ended || (replay.video.paused && replay.video.currentTime >= replay.range[1] - 0.05))) copy.stop(); // replay già arrivato in fondo
    saveResult({ result, raw, vw, vh, total, second: state.second?.used }).then(id => { if (id) copy?.send(id); else copy?.stop(); });
  }
}

// Ultimi ritocchi e risultato a schermo (anche quando si cambia alzata dalla pillola).
function finish(result, clean, inPlace = false) {
  const { raw, url, blob, vw, vh, total, win } = state.last;
  try { attachPlate(result, raw, vw, vh); } catch (e) { console.warn(e); }
  if (total >= MAX_SECONDS) result.warnings.unshift(`Ho analizzato solo i primi ${MAX_SECONDS} secondi: per i prossimi video taglia il pezzo con l'alzata.`);
  // replay: dall'inizio della prima ripetizione a poco dopo la fine dell'ultima
  const keys = result.reps || [];
  result.trim = keys.length
    ? [Math.max(0, Math.min(...keys.map(k => k.start)) - 0.5), Math.min(total, Math.max(...keys.map(k => k.end ?? k.focus)) + 1.6)]
    : [win[0], win[1]];
  state.live = null; // giudizio finito: il logo passa dal ¿ al verdetto
  if (inPlace && document.body.dataset.screen === 'result') { updateResult(result, clean); replay.range = result.trim; resumeReplay(); }
  else showResult(result, clean, url, blob);
  $('live-note').hidden = true; $('reps').classList.remove('checking'); $('live-text').textContent = 'Sto guardando le altre ripetizioni…'; state.live = null;
}
// Risultato fatto con alcune ripetizioni (quelle già giudicate): verdetto, riepilogo e punteggio ricalcolati.
function withReps(r, list) {
  const reps = list.map((x, k) => ({ ...x, n: k + 1 }));
  const judged = reps.filter(x => x.verdict !== 'unclear');
  if (!judged.length) return r;
  const valid = judged.filter(x => x.verdict === 'good').length;
  const main = reps.find(x => x.verdict === 'norep') || reps.find(x => x.cmd) || judged[0];
  const sc = judged.map(x => x.score).filter(Number.isFinite);
  return {
    ...r, reps, verdict: judged.some(x => x.verdict === 'norep') ? 'norep' : 'good', mainRep: main.n, checks: main.checks, tips: main.tips,
    command: judged.some(x => x.cmd), borderline: main.verdict === 'good' && !!main.borderline, close: main.verdict === 'norep' && !!main.close,
    missing: judged.filter(x => x.key?.ok == null).length,
    score: sc.length ? Math.round(sc.reduce((a, b) => a + b, 0) / sc.length) : r.score,
    summary: `${valid} ${valid === 1 ? 'valida' : 'valide'} su ${reps.length}`,
    replay: r.replay && { ...r.replay, focusTs: reps.map(x => x.focus) },
  };
}

// Rigiudica lo stesso video con un'altra alzata: niente nuova analisi, solo il giudizio (istantaneo).
// Se con quell'alzata non si trova niente (es. panca: il primo modello vede solo lo spotter in piedi,
// non chi è sdraiato) si guarda di nuovo il video con il secondo occhio, che trova tutte le persone.
async function rejudge(lift) {
  const L = state.last; if (!L) return;
  state.ask = null; state.chosen = true; // scelta dalla persona: niente più domande
  FORCED = QS_LIFT || lift; setPick(lift); // la prossima volta parte già da questa
  const lost = r => r.verdict === 'unclear' && r.warnings[0] !== endMessage(lift);
  let out = judge(L.prep, lift, L.vw, L.vh);
  if (lost(out.result) && L.prep2) { const o2 = judge(L.prep2, lift, L.vw, L.vh); if (!lost(o2.result)) { out = o2; L.raw = L.raw2 || L.raw; } }
  if (lost(out.result) && !L.prep2 && !QS.has('nosecond')) {
    show('scan');
    $('scan-error').textContent = ''; $('scan-reps').innerHTML = '';
    $('scan-label').textContent = 'Riguardo il video con più attenzione…';
    const setPct = p => { $('scan-bar').style.width = p + '%'; $('scan-pct').textContent = Math.round(p) + '%'; };
    setPct(0);
    const video = $('scan-video'), canvas = $('scan-canvas');
    let lastLm = null, alive = true;
    const anim = () => { if (!alive) return; drawScan(canvas, lastLm); requestAnimationFrame(anim); };
    anim();
    const gone = () => document.body.dataset.screen !== 'scan';
    try {
      const f2 = await sampleSecond(video, L.win[0], L.win[1], L.total, (t, a, b) => setPct(100 * Math.min(1, (t - a) / Math.max(0.01, b - a))), lm => { if (lm) lastLm = lm; }, gone);
      alive = false;
      if (f2 === false) return;
      L.prep2 = prepare(f2, L.vw, L.vh); L.raw2 = f2;
      const o2 = judge(L.prep2, lift, L.vw, L.vh);
      if (!lost(o2.result)) { out = o2; L.raw = f2; }
      else state.lift = lift;
    } catch (e) { alive = false; console.warn(e); }
  }
  finish(out.result, out.clean);
}

function flippedShare(clean) {
  const fs = clean.filter(f => f.lm && f.lm[11].visibility > 0.5 && f.lm[23].visibility > 0.5);
  if (!fs.length) return 0;
  const bad = fs.filter(f => { const l = f.lm, sy = (l[11].y + l[12].y) / 2, hy = (l[23].y + l[24].y) / 2, sx = (l[11].x + l[12].x) / 2, hx = (l[23].x + l[24].x) / 2;
    return sy - hy > 0.6 * Math.abs(sx - hx) && sy > hy + 0.03; }).length; // spalle sotto l'anca, busto non orizzontale
  return bad / fs.length;
}

// L'alzata la sceglie la persona (griglia nella prima schermata).
function recognizeLift() { return state.lift || 'squat'; }

// Giudizio: si sceglie l'atleta e si giudica. Se il telefono si è mosso (video fatto a mano),
// prima si toglie il movimento dell'inquadratura, così non cambia il verdetto. Il replay rimette
// lo spostamento (result.replay.shift) per disegnare le linee sopra il video vero.
function prepare(raw, vw, vh) {
  const T = performance.now();
  let shift = null;
  try { shift = cameraShift(raw, GRAY_W, Math.round(GRAY_W * vh / vw)); } catch (e) { console.warn(e); }
  state.timing.motion = performance.now() - T; state.shift = shift; // per ?debug
  return { frames: stabilize(raw, shift), shift, secondEye: !!raw.secondEye };
}
function judge({ frames, shift }, lift, vw, vh) {
  state.lift = lift;
  const clean = pickPerson(frames, lift, vw, vh);
  clean.secondEye = !!arguments[0].secondEye; // punti del secondo occhio: le soglie hanno la loro correzione
  const result = LIFTS[lift].analyze(clean, vw, vh);
  if (result.replay) result.replay.shift = shift && shift.map(s => ({ x: s.dx * vw, y: s.dy * vh }));
  // lo scheletro si disegna dove sta davvero nel video
  return { clean: shift ? clean.map(f => ({ ...f, lm: f.lm?.orig ?? f.lm })) : clean, result };
}

const STEP = 1 / 12; // un fotogramma analizzato ogni 1/12 di secondo di video

// Copia in piccolo e in scala di grigi del fotogramma: serve a trovare il disco nell'immagine.
const GRAY_W = 180;
let grayCanvas = null;
function grabGray(video) {
  try {
    const gh = Math.round(GRAY_W * video.videoHeight / video.videoWidth);
    grayCanvas ??= document.createElement('canvas');
    if (grayCanvas.width !== GRAY_W || grayCanvas.height !== gh) { grayCanvas.width = GRAY_W; grayCanvas.height = gh; }
    const ctx = grayCanvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(video, 0, 0, GRAY_W, gh);
    const d = ctx.getImageData(0, 0, GRAY_W, gh).data, g = new Uint8Array(GRAY_W * gh);
    for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
    return g;
  } catch { return null; }
}

// La traiettoria va disegnata dove sta davvero il bilanciere (la punta, sul lato vicino al telefono)
// o il disco: lo si cerca nell'immagine come cerchio e lo si segue. Se non si trova (disco visto di
// taglio, ripresa frontale) resta la stima dalla posizione del corpo.
// Il disco nell'immagine, fotogramma per fotogramma (coordinate della copia in grigio), partendo dal
// punto del corpo che lo tiene (mani, spalle o ginocchia).
function plateTrack(result, raw, vw, vh) {
  const R = result.replay; if (!R?.series || !raw.some(f => f.gray)) return null;
  const key = { squat: 'S', panca: 'W', stacco: 'W', trazioni: 'K', dip: 'K', muscleup: 'K' }[result.lift] || 'S';
  const sc = GRAY_W / vw, gh = Math.round(GRAY_W * vh / vw);
  const { H, A } = R.series;
  const lens = R.t.map((_, i) => H[i] && A[i] ? Math.hypot(H[i].x - A[i].x, H[i].y - A[i].y) * 1.9 : NaN).filter(Number.isFinite).sort((a, b) => a - b);
  const body = lens.length ? lens[lens.length >> 1] * sc : 0;
  const frames = raw.map((f, i) => {
    const p = R.series[key][i], o = R.shift?.[i] || { x: 0, y: 0 };
    return { gray: f.gray, seed: p ? { x: (p.x + o.x) * sc, y: (p.y + o.y) * sc } : null };
  });
  const belt = ['trazioni', 'dip', 'muscleup'].includes(result.lift);
  const at = (s, i) => { const p = s?.[i], o = R.shift?.[i] || { x: 0, y: 0 }; return p ? { x: (p.x + o.x) * sc, y: (p.y + o.y) * sc } : null; };
  const found = belt ? trackBelt(raw.map((f, i) => ({ gray: f.gray, knee: at(R.series.K, i), hip: at(H, i) })), GRAY_W, gh, body)
    : trackPlate(frames, GRAY_W, gh, body);
  state.plate = { frames: raw.length, gray: frames.filter(f => f.gray).length, seeds: frames.filter(f => f.seed).length, body, found: found.filter(Boolean).length }; // per ?debug
  return { found, sc, body };
}

// Stacco: l'altezza del bilanciere si prende dal disco seguito nell'immagine (plates.js barFromPlate).
function deadliftWithPlate(raw, prep, result, vw, vh) {
  if (!raw.some(f => f.gray)) return null;
  const gh = Math.round(GRAY_W * vh / vw);
  const sel = pickPerson(prep.frames, 'stacco', vw, vh); // punti stabilizzati, stessi indici di raw
  const B = barFromPlate(sel, raw.map(f => f.gray), GRAY_W, gh, vw, vh, prep.shift);
  state.deadPlate = { found: B?.found ?? 0, frames: raw.length, y: B?.plateY, t: sel.map(f => f.t), body: B?.body }; // per ?debug
  if (!B) return null;
  const r2 = LIFTS.stacco.analyze(B.filled, vw, vh);
  state.deadPlate.before = (result.reps || []).length; state.deadPlate.after = (r2.reps || []).length;
  // il disco si vede bene proprio quando il corpo "tira" ma resta fermo a terra: il bilanciere non si è
  // staccato (prova fallita, atleta che si rialza senza bilanciere: 180 kg in gara, IMG_6526). Quella
  // non è una tirata: si toglie. Se il disco non si vede in quel momento, decide il corpo.
  const t = sel.map(f => f.t);
  const sc = GRAY_W / vw;
  const still = rep => {
    const from = rep.start - 0.3, to = (rep.end ?? rep.focus ?? rep.start) + 0.3;
    const i0 = t.findIndex(x => x >= from); let i1 = -1;
    for (let i = 0; i < t.length; i++) if (t[i] <= to) i1 = i;
    if (i0 < 0 || i1 < i0) return false;
    const p = plateStayed(B, i0, i1);
    (state.deadPlate.stillInfo ||= []).push({ t: rep.start, ...p, lim: 0.08 * B.body * sc }); // per ?debug
    // il bilanciere staccato sale almeno del 10-15% del corpo: sotto l'8% è il disco rimasto giù
    return p.n >= 3 && p.seen >= 0.6 * p.n && p.rise < 0.08 * B.body * sc && p.atGround;
  };
  // tirata per tirata (29 dic: disco scuro su fondo scuro visto solo a tratti, col solo disco 3 tirate su 5
  // e due "chiusure incomplete"). Le tirate del corpo restano, tranne quelle col disco visto fermo a terra;
  // si aggiungono quelle che solo il disco ha visto. Gambe e spalla si giudicano sul corpo.
  const win = r => { const a = r.start - 0.3, b = (r.end ?? r.focus ?? r.start) + 0.3; let i0 = -1, i1 = -1; for (let i = 0; i < t.length; i++) if (t[i] >= a && t[i] <= b) { if (i0 < 0) i0 = i; i1 = i; } return [i0, i1]; };
  const covered = r => { const [i0, i1] = win(r); if (i0 < 0) return false; let n = 0, f = 0; for (let i = i0; i <= i1; i++) { n++; if (B.tr[i]) f++; } return n >= 3 && f >= 0.5 * n; };
  const plateList = r2.verdict === 'unclear' ? [] : (r2.reps || []);
  const overlaps = (a, b) => a.start - 0.5 <= (b.end ?? b.focus ?? b.start) && b.start - 0.5 <= (a.end ?? a.focus ?? a.start);
  const body = result.verdict === 'unclear' ? [] : (result.reps || []);
  const merged = [];
  for (const r of body) {
    if (still(r)) continue; // disco fermo a terra: non si è staccato
    const p = plateList.find(q => overlaps(q, r));
    // dove il disco si vede bene la sua ripetizione è più precisa (chiusura, bilanciere che riscende),
    // tranne se è proprio lui a non trovare la chiusura che il corpo vede (disco perso in alto, st3)
    merged.push(p && covered(r) && !(p.lock === 'fail' && r.lock === 'ok') ? p : r);
  }
  for (const p of plateList) if (!body.some(r => overlaps(p, r))) merged.push(p); // tirate che il corpo non ha visto
  merged.sort((a, b) => a.start - b.start);
  state.deadPlate.merged = merged.length;
  const same = merged.length === body.length && merged.every((r, k) => r === body[k]);
  if (same) return null;
  if (!merged.length) return { result: r2.verdict === 'unclear' ? r2 : { ...r2, reps: [] } };
  const base = body.length ? result : r2;
  if (base.replay && base === r2) base.replay.shift = result.replay?.shift;
  return { result: withReps(base, merged) };
}

// arancione: "ai comandi" (fermo al petto, giù nello stacco) o "alla tecnica" (gomito in panca, ginocchia
// e braccia nel muscle up)
function cmdWord(result) {
  return (result.reps || []).filter(r => r.cmd).every(r => r.orange === 'fermo') ? 'ai comandi' : 'alla tecnica';
}

function attachPlate(result, raw, vw, vh) {
  const R = result.replay; if (!R?.path) return;
  const P = plateTrack(result, raw, vw, vh); if (!P) return;
  const { found, sc } = P, n = found.filter(Boolean).length;
  if (n < 0.4 * raw.length) return;
  // a corpo libero/zavorrato il disco si muove con l'atleta: un cerchio fermo nello sfondo
  // (un'altra macchina, un disco appoggiato) non è il suo, e allora restano i piedi
  if (['trazioni', 'dip', 'muscleup'].includes(result.lift)) {
    const span = arr => { const v = arr.filter(Number.isFinite).sort((a, b) => a - b); return v.length ? v[Math.floor(0.95 * (v.length - 1))] - v[Math.floor(0.05 * (v.length - 1))] : 0; };
    const plateMove = span(found.map(c => c ? c.y / sc : NaN)), hipMove = span(R.series.H.map(p => p ? p.y : NaN));
    if (!(plateMove > 0.4 * hipMove)) return;
  }
  // squat e panca: il disco sta all'altezza del bilanciere (spalle nello squat, mani in panca). Un cerchio
  // lontano da lì è altro (la testa sotto il bilanciere, un faretto, un tubo: 7648): resta la stima dal corpo
  if (['squat', 'panca'].includes(result.lift)) {
    const k = result.lift === 'squat' ? 'S' : 'W';
    const dys = found.map((c, i) => { const p = R.series[k][i], o = R.shift?.[i] || { x: 0, y: 0 }; return c && p ? Math.abs(c.y / sc - o.y - p.y) : NaN; })
      .filter(Number.isFinite).sort((a, b) => a - b);
    if (!dys.length || dys[dys.length >> 1] > 0.12 * P.body / sc) return;
  }
  R.path = { ...R.path, a: null, real: true, pts: found.map(c => c && { x: c.x / sc, y: c.y / sc }) };
}

// Panca con le mani poco visibili (dietro il montante del rack o i dischi): le ripetizioni si perdono.
// Il bilanciere, con mani e disco, si segue nell'immagine (plates.js, trackPatch) partendo da un
// fotogramma a braccia tese in cui le mani si vedono bene; i polsi si mettono lì e si rigiudica.
// Si tiene solo se trova più ripetizioni.
function benchWithPlate(raw, prep, clean, result, vw, vh) {
  if (!raw.some(f => f.gray)) return null;
  const vis = lm => Math.max(lm[15]?.visibility ?? 0, lm[16]?.visibility ?? 0);
  const poor = clean.filter(f => !f.lm || vis(f.lm) < 0.5).length;
  // mani viste male in tanti fotogrammi, o proprio al petto (dove si misura il fermo: coperte, il
  // modello le lascia ferme e il fermo sembra lungo)
  const tOf = clean.map(f => f.t);
  const atChest = (result.reps || []).some(r => { const c = r.focus; return Number.isFinite(c) && clean.some((f, i) => Math.abs(tOf[i] - c) <= 0.4 && (!f.lm || vis(f.lm) < 0.5)); });
  if (poor < 0.15 * clean.length && !atChest) return null; // mani viste bene: non serve
  const shift = prep.shift, sc = GRAY_W / vw, gh = Math.round(GRAY_W * vh / vw);
  const sel = pickPerson(prep.frames, 'panca', vw, vh); // punti stabilizzati, stessi indici di raw
  const o = i => shift?.[i] ? { x: shift[i].dx * vw, y: shift[i].dy * vh } : { x: 0, y: 0 };
  // partenza: il polso visto meglio, a braccia tese (bilanciere in alto), nel fotogramma in cui si vede
  // meglio (l'altro polso, coperto, il modello lo inventa)
  const kOf = lm => ((lm[15]?.visibility ?? 0) >= (lm[16]?.visibility ?? 0) ? 15 : 16);
  const cand = sel.map((f, i) => f.lm && raw[i]?.gray && vis(f.lm) > 0.6 ? i : -1).filter(i => i >= 0);
  if (cand.length < 5) return null;
  const ys = cand.map(i => sel[i].lm[kOf(sel[i].lm)].y).sort((p, q) => p - q), high = ys[Math.floor(0.3 * (ys.length - 1))];
  const st = cand.filter(i => sel[i].lm[kOf(sel[i].lm)].y <= high).reduce((p, i) => (vis(sel[i].lm) > vis(sel[p].lm) ? i : p));
  const L = sel[st].lm, K = kOf(L);
  const arm = 2 * Math.hypot((L[11].x - L[13].x) * vw, (L[11].y - L[13].y) * vh) * sc;
  const at = k => ({ x: (L[k].x * vw + o(st).x) * sc, y: (L[k].y * vh + o(st).y) * sc });
  const w0 = at(K);
  const tr = trackPatch(raw, GRAY_W, gh, st, { x: w0.x, y: w0.y, w: 0.8 * arm, h: 0.5 * arm });
  if (tr.filter(Boolean).length < 0.8 * raw.length) return null;
  const o15 = { x: w0.x - tr[st].x, y: w0.y - tr[st].y }, o16 = o15;
  // dove il modello ha perso la persona (coperta) si tiene il corpo del fotogramma vicino: in panca
  // l'atleta sdraiato si muove poco, conta il bilanciere
  const near = i => { for (let k = 0; k < 24; k++) for (const j of [i - k, i + k]) if (sel[j]?.lm) return sel[j].lm; return null; };
  const filled = sel.map((f, i) => {
    const src = f.lm || near(i); if (!src || !tr[i]) return f;
    const lm = src.map(p => ({ ...p }));
    for (const [k, of] of [[15, o15], [16, o16]]) lm[k] = { x: ((tr[i].x + of.x) / sc - o(i).x) / vw, y: ((tr[i].y + of.y) / sc - o(i).y) / vh, visibility: 0.9 };
    // per disegnare: i punti veri del video (con lo spostamento del telefono)
    Object.defineProperty(lm, 'orig', { value: lm.map(p => ({ ...p, x: p.x + o(i).x / vw, y: p.y + o(i).y / vh })) });
    return { ...f, lm };
  });
  filled.barTracked = true;
  const r2 = LIFTS.panca.analyze(filled, vw, vh);
  const n = r => r.reps ? r.reps.length : r.verdict === 'unclear' ? 0 : 1;
  state.benchPlate = { poor, start: st, before: n(result), after: n(r2), arm: Math.round(arm), w0, track: tr.map(c => c && Math.round(c.y)), reps: (r2.reps || []).map(x => x.focus) }; // per ?debug
  if (r2.verdict === 'unclear' || n(r2) < n(result)) return null;
  if (r2.replay) r2.replay.shift = shift && shift.map(s => ({ x: s.dx * vw, y: s.dy * vh }));
  return { clean: filled.map(f => ({ ...f, lm: f.lm?.orig ?? f.lm })), result: r2 };
}

// Analisi mentre il video scorre. Restituisce null se il browser non lo permette.
async function samplePlaying(video, model, from, to, onPose, gone) {
  if (!('requestVideoFrameCallback' in video)) return null;
  await seekTo(video, from);
  return new Promise(resolve => {
    const frames = [];
    let lastT = -1, cost = 0.06, stillFor = 0, prev = null, done = false, rate = 1;
    // Più persone? Si guarda nei primi fotogrammi: se c'è solo l'atleta, la ricerca di altre persone
    // si spegne e l'analisi va veloce (il modello segue l'atleta da un fotogramma all'altro).
    const probe = { left: 6, one: 0, many: false, switching: false };
    state.people = { probe };
    const ids = MOVER[state.lift] || [23, 24];
    const finish = ok => { if (done) return; done = true; video.pause(); video.playbackRate = 1; resolve(ok ? frames : null); };
    const onFrame = (_, meta) => {
      if (done) return;
      if (gone()) { done = true; video.pause(); return resolve(false); }
      const t = meta?.mediaTime ?? video.currentTime;
      if (t >= to - 1e-3) return finish(true);
      if (t - lastT >= STEP * 0.75) {
        const c0 = performance.now();
        let poses = [];
        try { poses = toPoses(detect(model, video)); } catch (e) { console.warn(e); }
        cost = 0.7 * cost + 0.3 * (performance.now() - c0) / 1000;
        const c1 = performance.now();
        frames.push({ t, poses, gray: grabGray(video) });
        const c2 = performance.now();
        if (probe.left > 0 && model.__mode === 'IMAGE') {
          const n = countPeople(poses, video.videoWidth, video.videoHeight);
          if (n > 1) probe.many = true; else if (n === 1) probe.one++;
          if (--probe.left === 0 && !probe.many && probe.one >= 4) probe.switching = true;
        }
        const lm = onPose(t, poses, frames);
        const tm = state.timing; tm.detect = (tm.detect || 0) + (c1 - c0); tm.gray = (tm.gray || 0) + (c2 - c1); tm.onPose = (tm.onPose || 0) + (performance.now() - c2); tm.n = (tm.n || 0) + 1;
        // fermo o assente → si va più veloce; in movimento → ~12 fotogrammi al secondo
        // si guarda tutto ciò che si può muovere (anca, mani, spalle): con il video caricato l'alzata
        // non si conosce ancora, e in panca il bilanciere che scende non va saltato a 4×
        const pairs = [ids, [23, 24], [15, 16], [11, 12]];
        const y = lm ? pairs.map(([a, b]) => (lm[a].y + lm[b].y) / 2) : null;
        const moving = y != null && prev != null && y.some((v, k) => Math.abs(v - prev[k]) / Math.max(1e-3, t - lastT) > 0.05);
        stillFor = moving ? 0 : stillFor + (t - lastT > 0 ? t - lastT : 0);
        prev = y; lastT = t;
        const base = Math.max(0.25, Math.min(2, 0.85 * STEP / cost));
        // da fermo si corre (fino a 4×): niente da giudicare. In panca no: il fermo al petto va misurato bene.
        const cap = state.lift === 'panca' ? 2 : 4;
        const want = stillFor > 0.6 ? Math.min(cap, base * 4) : base;
        if (Math.abs(want - rate) / rate > 0.12) { rate = want; video.playbackRate = rate; }
      }
      if (probe.switching) {
        probe.switching = false;
        video.pause();
        model.setOptions({ runningMode: 'VIDEO', numPoses: 1 })
          .then(() => { model.__mode = 'VIDEO'; model.__numPoses = 1; state.people.single = true; })
          .catch(e => console.warn(e))
          .finally(() => { if (done) return; video.requestVideoFrameCallback(onFrame); video.play().catch(() => finish(false)); });
        return;
      }
      video.requestVideoFrameCallback(onFrame);
    };
    video.onended = () => finish(true);
    video.requestVideoFrameCallback(onFrame);
    video.muted = true;
    video.play().catch(() => finish(false));
  });
}

// Femore in buca (di lato): positivo = anca sotto il ginocchio. Si usa il lato più visibile.
function femurOf(lm) {
  const v = i => lm[i]?.visibility ?? 0;
  const [h, k] = v(23) + v(25) >= v(24) + v(26) ? [23, 25] : [24, 26];
  if (v(h) < 0.3 || v(k) < 0.3) return NaN;
  return Math.atan2(lm[h].y - lm[k].y, Math.abs(lm[h].x - lm[k].x)) * 180 / Math.PI;
}
function suspicious(best, clean) {
  const v = i => best.lm[i]?.visibility ?? 0;
  const [h, k] = v(23) + v(25) >= v(24) + v(26) ? [23, 25] : [24, 26];
  if (v(h) < 0.8 || v(k) < 0.8) return true;
  const f0 = femurOf(best.lm);
  const near = clean.filter(f => f !== best && f.lm && Math.abs(f.t - best.t) <= 0.25).map(f => femurOf(f.lm)).filter(Number.isFinite).sort((a, b) => a - b);
  if (!near.length || !Number.isFinite(f0)) return true;
  return Math.abs(f0 - near[near.length >> 1]) > 12;
}
// Controllo veloce dello squat: nel punto più basso di ogni ripetizione si guarda anche con il
// secondo occhio (un fotogramma per ripetizione). Se anca e ginocchio non tornano, si rifà tutto.
async function depthDisagrees(video, result, clean, vw, vh, gone) {
  if (result.warnings.some(w => w.startsWith('Ripresa da davanti'))) return null; // da davanti si misura in altro modo
  const reps = result.reps || [result];
  for (const r of reps) {
    const c = r.checks?.find(x => x.id === 'depth');
    if (!c?.t) continue;
    const t = c.t[0];
    let best = null;
    for (const f of clean) if (f.lm && (!best || Math.abs(f.t - t) < Math.abs(best.t - t))) best = f;
    // Il secondo occhio si scarica solo se serve: si controlla solo se MediaPipe in buca è incerto
    // (anca o ginocchio poco visibili, femore che salta da un fotogramma all'altro).
    if (best && !suspicious(best, clean)) continue;
    if (gone()) return null;
    await seekTo(video, t);
    resetSecondEye();
    const poses = await secondEye(video, vw, vh, 3);
    // la persona del secondo occhio è quella più vicina all'atleta scelto da MediaPipe (le anche)
    const mid = lm => ({ x: (lm[23].x + lm[24].x) / 2, y: (lm[23].y + lm[24].y) / 2 });
    const a = best && mid(best.lm);
    const p = a ? poses.sort((p, q) => Math.hypot(mid(p).x - a.x, mid(p).y - a.y) - Math.hypot(mid(q).x - a.x, mid(q).y - a.y))[0] : poses[0];
    if (!p) continue;
    const f2 = femurOf(p), f1 = best ? femurOf(best.lm) : NaN;
    (state.secondCheck ??= []).push({ t, mediapipe: f1, second: f2 });
    if (!Number.isFinite(f2)) continue;
    if (!Number.isFinite(f1) || Math.abs(f2 - f1) > 10) return 'depth';
  }
  return null;
}

// Analisi a salti con il secondo occhio, solo nel pezzo con l'alzata.
async function sampleSecond(video, from, to, total, onProgress, onLm, gone, onFrames) {
  resetSecondEye();
  // 8 fotogrammi al secondo (bastano anche per il fermo al petto); da fermo si saltano 3 fotogrammi alla
  // volta e, appena qualcosa si muove, si torna indietro a prendere quelli saltati (come il primo giro)
  const step = 1 / 8, n = Math.floor((to - from) / step + 1e-6);
  const frames = [], done = new Set();
  const grab = async k => {
    const t = Math.min(from + k * step, Math.max(0, total - 0.02));
    await seekTo(video, t);
    let poses = [];
    try { poses = await secondEye(video, video.videoWidth, video.videoHeight, 3); } catch (e) { console.warn(e); }
    done.add(k);
    return { t: video.currentTime, poses, gray: grabGray(video) };
  };
  const key = poses => { const lm = pickPerson([{ t: 0, poses }], state.lift, video.videoWidth, video.videoHeight)[0].lm; return lm ? [[23, 24], [15, 16], [11, 12]].map(([a, b]) => (lm[a].y + lm[b].y) / 2) : null; };
  let prev = null, prevT = 0, still = 0;
  for (let k = 0; k <= n;) {
    if (gone()) return false;
    const f = await grab(k);
    const y = key(f.poses);
    const moving = !y || !prev || y.some((v, j) => Math.abs(v - prev[j]) / Math.max(1e-3, f.t - prevT) > 0.05);
    if (moving && still > 0.6) for (let j = k - 1; j >= 0 && !done.has(j); j--) { if (gone()) return false; frames.push(await grab(j)); }
    still = moving ? 0 : still + (f.t - prevT);
    prev = y; prevT = f.t;
    frames.push(f);
    onLm(pickPerson([{ t: 0, poses: f.poses }], state.lift, video.videoWidth, video.videoHeight)[0].lm);
    onProgress(f.t, from, to);
    if (onFrames) { frames.sort((p, q) => p.t - q.t); onFrames(frames); }
    k += still > 0.6 ? 3 : 1;
  }
  frames.sort((p, q) => p.t - q.t);
  const out = frames.filter((f, i) => i === 0 || f.t > frames[i - 1].t + 1e-4);
  out.secondEye = true;
  return out;
}

// Analisi "a salti": un fotogramma ogni STEP secondi, sempre agli stessi istanti. Così lo stesso video dà
// sempre lo stesso risultato, su qualsiasi telefono (mentre il video scorre, invece, quali fotogrammi si
// riescono ad analizzare dipende da quanto è veloce il telefono: risultati diversi a ogni prova).
async function sampleSeeking(video, model, from, to, total, onPose, gone) {
  const frames = [];
  const probe = { left: 6, one: 0, many: false };
  state.people = { probe };
  const n = Math.floor((to - from) / STEP + 1e-6);
  const base = lastTs + 1000; // in modalità veloce il modello usa il tempo del video, non l'orologio
  const at = k => Math.min(from + k * STEP, Math.max(0, total - 0.02));
  const done = new Set();
  const grab = async k => {
    const t = at(k);
    await seekTo(video, t);
    let poses = [];
    // modalità veloce: tempi in ordine crescente (si torna indietro solo in modalità immagine)
    try { poses = toPoses(model.__mode === 'IMAGE' ? model.detect(video) : model.detectForVideo(video, (lastTs = Math.max(lastTs + 1, Math.round(base + t * 1000))))); } catch (e) { console.warn(e); }
    done.add(k);
    return { t, poses, gray: grabGray(video) };
  };
  // Da fermo (nessun punto del corpo si muove per più di 0,6 s) si salta 3 fotogrammi alla volta; appena
  // qualcosa si muove si torna indietro a prendere quelli saltati. La scelta dipende solo dal video.
  const ids = MOVER[state.lift] || [23, 24];
  const key = poses => { const lm = pickPerson([{ t: 0, poses }], state.lift, video.videoWidth, video.videoHeight)[0].lm; return lm ? [ids, [23, 24], [15, 16], [11, 12]].map(([a, b]) => (lm[a].y + lm[b].y) / 2) : null; };
  let prev = null, prevT = 0, still = 0;
  for (let k = 0; k <= n;) {
    if (gone()) return false;
    const f = await grab(k);
    const y = key(f.poses);
    const moving = !y || !prev || y.some((v, j) => Math.abs(v - prev[j]) / Math.max(1e-3, f.t - prevT) > 0.05);
    if (moving && still > 0.6 && model.__mode === 'IMAGE') {
      // movimento dopo un salto: si riempiono i fotogrammi saltati
      for (let j = k - 1; j >= 0 && !done.has(j); j--) frames.push(await grab(j));
    }
    still = moving ? 0 : still + (f.t - prevT);
    prev = y; prevT = f.t;
    frames.push(f);
    if (probe.left > 0 && model.__mode === 'IMAGE') {
      const c = countPeople(f.poses, video.videoWidth, video.videoHeight);
      if (c > 1) probe.many = true; else if (c === 1) probe.one++;
      if (--probe.left === 0 && !probe.many && probe.one >= 4) {
        try { await model.setOptions({ runningMode: 'VIDEO', numPoses: 1 }); model.__mode = 'VIDEO'; model.__numPoses = 1; state.people.single = true; } catch (e) { console.warn(e); }
      }
    }
    frames.sort((p, q) => p.t - q.t);
    onPose(f.t, f.poses, frames);
    k += still > 0.6 ? 3 : 1;
  }
  return frames;
}

// Carica un video in modo che i fotogrammi siano leggibili. Su iPhone (Safari) il video non
// decodifica niente finché non parte la riproduzione: lo si avvia muto per un attimo e lo si ferma.
function waitFor(video, events, ms) {
  return new Promise((res, rej) => {
    const ok = () => { clean(); res(); };
    const ko = () => { clean(); rej(new Error('decode')); };
    const to = setTimeout(() => { clean(); rej(new Error('timeout')); }, ms);
    const clean = () => { clearTimeout(to); events.forEach(e => video.removeEventListener(e, ok)); video.removeEventListener('error', ko); };
    events.forEach(e => video.addEventListener(e, ok));
    video.addEventListener('error', ko);
  });
}
async function loadVideo(video, url) {
  video.muted = true; video.defaultMuted = true; video.playsInline = true;
  video.setAttribute('muted', ''); video.setAttribute('playsinline', '');
  video.preload = 'auto';
  video.src = url;
  video.load();
  if (video.readyState < 1) await waitFor(video, ['loadedmetadata'], 20000);
  if (video.readyState < 2) {
    const ready = waitFor(video, ['loadeddata', 'canplay', 'playing'], 15000);
    try { await video.play(); } catch { /* può fallire senza tocco: ci pensa il seek */ }
    if (video.readyState < 2) { video.currentTime = 0.001; }
    await ready.catch(() => { if (video.readyState < 2) throw new Error('nodata'); });
  }
  video.pause();
}

// I video registrati dal browser (webm) spesso non dichiarano la durata: la si ricava così.
async function videoDuration(video, fallback) {
  if (Number.isFinite(video.duration) && video.duration > 0) return video.duration;
  await new Promise(res => {
    const done = () => { video.removeEventListener('durationchange', done); res(); };
    video.addEventListener('durationchange', done);
    video.currentTime = 1e7;
    setTimeout(done, 3000);
  });
  const d = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : (fallback || 10);
  await seekTo(video, 0);
  return d;
}
function seekTo(video, t) {
  return new Promise(res => {
    let done = false;
    const finish = () => { if (done) return; done = true; video.removeEventListener('seeked', onSeeked); res(); };
    const onSeeked = () => {
      // il fotogramma nuovo è pronto da leggere (a video fermo il segnale "nuovo fotogramma" spesso non
      // arriva: si aspetta solo se il fotogramma non è ancora decodificato)
      if (video.readyState >= 2) requestAnimationFrame(() => finish());
      else if ('requestVideoFrameCallback' in video) { video.requestVideoFrameCallback(() => finish()); setTimeout(finish, 400); }
      else finish();
    };
    video.addEventListener('seeked', onSeeked);
    if (Math.abs(video.currentTime - t) < 1e-3 && video.readyState >= 2) { finish(); return; }
    video.currentTime = t;
    setTimeout(finish, 2500);
  });
}

// ── risultato + replay ──────────────────────────
const TEXT = { good: 'GOOD LIFT', norep: 'NO REP', unclear: 'NON RIESCO A GIUDICARE' };
const ICON = { pass: '✓', fail: '✕', unknown: '–', cmd: '!' };
const GREEN = '#3ecf6e';
const repColor = r => !r || r.verdict === 'unclear' ? WHITE : r.verdict === 'norep' ? RED : r.cmd ? ORANGE : GREEN;
const repsOf = result => result.reps || [];
const secs = x => `${(Math.round(x * 10) / 10).toString().replace('.', ',')} s`;

function showResult(result, frames, url, blob) {
  state.result = { result, frames };
  show('result');
  renderResult(result, url, blob);
  setupReplay(url, result, frames);
  selectRep(result.mainRep || 1, false);
}
// Aggiorna la pagina del risultato senza toccare il video (ripetizioni nuove, analisi finita).
function updateResult(result, frames) {
  const sel = state.selRep || 1;
  state.result = { result, frames };
  renderResult(result);
  selectRep(Math.min(sel, (result.reps || []).length || 1), false);
}
function renderResult(result, url, blob) {
  const v = $('verdict');
  // mentre arrivano le ripetizioni il logo resta il ¿ (lampeggia); il ✓ o la ✕ solo a giudizio finito
  const pending = !!state.live;
  const was = v.className;
  v.className = 'verdict ' + result.verdict + (pending ? ' show pending' : was.includes('show') && !was.includes('pending') ? ' show' : '');
  $('vtext').textContent = TEXT[result.verdict];
  const name = LIFTS[result.lift].name;
  const reps = repsOf(result);
  if (result.verdict === 'unclear') $('vsub').textContent = result.warnings[0];
  else {
    const bad = reps.find(r => r.verdict === 'norep'), cmd = reps.filter(r => r.cmd);
    const allGood = reps.every(r => r.verdict === 'good');
    const head = reps.length === 1 ? `${name}: ` : !allGood || bad || cmd.length || result.borderline ? `${reps.length} ripetizioni, ${result.summary}. ` : `${reps.length} ripetizioni: `;
    $('vsub').textContent = head + (bad ? (reps.length > 1 ? `${bad.n}ª: ` : '') + bad.reason
      : cmd.length ? `Valida, ma occhio ${cmdWord(result)}${reps.length > 1 ? ` (${cmd.length === reps.length ? 'tutte' : cmd.map(r => r.n + 'ª').join(', ')})` : ''}.`
      : result.borderline ? 'valida, ma al limite.' : reps.length === 1 ? 'alzata valida.' : allGood ? 'tutte valide.' : '');
  }
  $('lift-name').textContent = name;
  $('lift-menu').hidden = true; $('lift-pill').setAttribute('aria-expanded', 'false');
  // non riesco a giudicare (e non perché il video è tagliato): forse l'alzata scelta non è quella giusta
  const lost = result.verdict === 'unclear' && result.warnings[0] !== endMessage(result.lift);
  $('lift-ask').hidden = !lost;
  $('lift-ask').innerHTML = lost ? `Non è ${name.toLowerCase()}? <b>Tocca l'alzata giusta qui sopra</b>.` : '';
  $('lift-ask').dataset.lift = '';
  $('vlimit').hidden = !(result.verdict === 'good' && result.borderline && !result.command);
  $('vcmd').hidden = !(result.verdict === 'good' && result.command);
  $('vcmd').textContent = 'Valida · occhio ' + cmdWord(result);
  $('vclose').hidden = !(result.verdict === 'norep' && result.close);
  $('vbadge').hidden = !(result.verdict === 'good' && result.missing);
  if (!pending) requestAnimationFrame(() => requestAnimationFrame(() => v.classList.add('show')));

  // pannello: alzata, punteggio, una pastiglia per ripetizione con il suo punteggio
  $('panel').hidden = !reps.length;
  $('pn-lift').textContent = name;
  $('pn-score').innerHTML = Number.isFinite(result.score) ? `${result.score}<small>/100</small>` : '';
  // corto, su due righe brevi: "5 REP" e "5/5 VALIDE" (Manuel, 30 dic)
  const nValid = reps.filter(r => r.verdict === 'good').length;
  $('pn-sum').innerHTML = reps.length ? `${reps.length} rep<br>${nValid}/${reps.length} ${nValid === 1 ? 'valida' : 'valide'}` : '';
  $('reps').innerHTML = reps.map(r =>
    `<button class="rep ${r.verdict}${r.cmd ? ' cmd' : ''}" data-n="${r.n}" aria-label="${r.n}ª ripetizione: ${r.verdict === 'good' ? 'valida' : r.verdict === 'norep' ? 'no rep' : 'non giudicabile'}${r.score != null ? ', ' + r.score + ' punti' : ''}"><span>${r.n}º</span><b>${r.score ?? '–'}</b></button>`).join('');
  $('reps').querySelectorAll('.rep').forEach(btn => btn.addEventListener('click', () => selectRep(+btn.dataset.n, true)));
  $('pn-cap').innerHTML = result.replay?.barLabel ? '<span class="shine">scorri il cursore</span>' : '';
  const warns = result.verdict === 'unclear' ? result.warnings.slice(1) : result.warnings;
  $('warns').innerHTML = warns.map(w => `<li>${w}</li>`).join('');

  if (blob) {
    const a = $('save-video'); a.hidden = false; a.href = url;
    a.download = `goodlift-${result.lift}-${new Date().toISOString().slice(0, 10)}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`;
  }
  $('rp-path').textContent = 'Traiettoria'; // (bilanciere o dischi: una sola parola, i bottoni stanno su una riga)
  $('rp-path').hidden = !result.replay?.path;
}

// pillola dell'alzata: apre l'elenco; scegliendo un'alzata si rigiudica subito lo stesso video
function openLiftMenu(cur) {
  const m = $('lift-menu');
  m.innerHTML = Object.entries(LIFTS).map(([id, l]) => `<button data-lift="${id}" aria-pressed="${id === cur}">${l.name}</button>`).join('');
  m.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { if (b.dataset.lift !== cur) rejudge(b.dataset.lift); else m.hidden = true; }));
  m.hidden = false; $('lift-pill').setAttribute('aria-expanded', 'true');
}
$('lift-pill').addEventListener('click', () => {
  if ($('lift-menu').hidden) openLiftMenu(state.result?.result?.lift);
  else { $('lift-menu').hidden = true; $('lift-pill').setAttribute('aria-expanded', 'false'); }
});
$('lift-ask').addEventListener('click', () => openLiftMenu(state.result?.result?.lift));

function selectRep(n, seek) {
  const result = state.result?.result; if (!result) return;
  const rep = repsOf(result)[n - 1] || null;
  const checks = rep ? rep.checks : result.checks;
  state.selRep = n;
  $('reps').querySelectorAll('.rep').forEach(b => b.classList.toggle('sel', +b.dataset.n === n));
  $('checks').innerHTML = (checks || []).map((c, i) => `<li><button class="check ${c.status}" data-i="${i}"><span class="ci">${ICON[c.status]}</span><span><b>${c.label}</b><span>${c.status === 'unknown' ? 'Non visibile: ' + c.detail : c.detail}</span></span></button></li>`).join('');
  $('checks').querySelectorAll('.check').forEach(b => b.addEventListener('click', () => {
    const c = checks[+b.dataset.i];
    if (c.t) seekReplay(Math.max(0, c.t[0] - 0.3), true);
  }));
  // numeri della ripetizione
  const rows = [];
  if (rep) {
    if (Number.isFinite(rep.pause)) rows.push(['Fermo al petto', secs(rep.pause)]);
    // velocità e RPE nello stesso riquadro
    if (Number.isFinite(rep.speed)) rows.push([`Velocità${Number.isFinite(rep.rpe) ? ' · RPE stimato' : ''}`,
      `${rep.speed.toFixed(2).replace('.', ',')} m/s${Number.isFinite(rep.rpe) ? `<small>RPE ${String(rep.rpe).replace('.', ',')}</small>` : ''}`]);
  }
  $('pn-stats').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  $('pn-detail').textContent = '';
  // consiglio: cosa sistemare (no rep) o cosa migliorare (valida ma al limite o arancione)
  const verdict = rep ? rep.verdict : result.verdict;
  const tips = (rep ? rep.tips : result.tips) || [];
  $('tips').hidden = !tips.length || verdict === 'unclear';
  $('tips').classList.toggle('fix', verdict === 'norep');
  const cmdRep = rep ? rep.cmd : result.command;
  $('tips').classList.toggle('cmd', !!cmdRep && verdict === 'good');
  $('tips-title').textContent = verdict === 'norep' ? 'Come sistemarla' : cmdRep ? 'Occhio ' + (rep?.orange === 'fermo' ? 'ai comandi' : 'alla tecnica') : 'Da migliorare';
  $('tips-list').innerHTML = tips.map(t => `<li>${t}</li>`).join('');
  if (seek && rep) seekReplay(Math.max(0, rep.start - 0.3), false, false); // il video va lì, la pagina resta ferma
}
const replay = { video: null, raf: 0, keyPaused: false, slow: false, path: 'path', range: [0, Infinity] };
// ultimi calcoli (vedi analyzeVideo): il video continua, si tolgono solo le linee finché non c'è il risultato
// finale (prima: o linee ferme che poi saltavano, o fermo immagine di 2-3 s)
async function holdReplay() {
  const v = replay.video;
  if (state.live && document.body.dataset.screen === 'result' && v) {
    const c = $('replay-canvas'); c.getContext('2d').clearRect(0, 0, c.width, c.height);
    $('live-text').textContent = 'Ultimo controllo…';
  }
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); // le linee spariscono prima dei calcoli
}
function resumeReplay() { /* il video non si è fermato: niente da fare */ }
function setPathButtons() {
  $('rp-path').classList.toggle('on', replay.path === 'path'); $('rp-path').setAttribute('aria-pressed', replay.path === 'path');
}
function setupReplay(url, result, frames) {
  const video = $('replay-video'), canvas = $('replay-canvas'), chart = $('pn-chart');
  // finché il video del replay non è pronto si vede un fotogramma del video (non il riquadro nero)
  try {
    const sv = $('scan-video');
    if (sv.videoWidth) {
      const c = document.createElement('canvas'); c.width = 360; c.height = Math.round(360 * sv.videoHeight / sv.videoWidth);
      c.getContext('2d').drawImage(sv, 0, 0, c.width, c.height);
      video.poster = c.toDataURL('image/jpeg', 0.7);
    }
  } catch (e) { /* niente */ }
  replay.video = video; replay.keyPaused = false;
  replay.range = result.trim || [0, Infinity];
  video.loop = false;
  loadVideo(video, url).then(() => {
    setAspect($('replay-stage'), video);
    video.currentTime = replay.range[0];
    video.playbackRate = replay.slow ? 0.5 : 1;
    video.play().catch(() => {});
  }).catch(e => console.error(e));
  $('rp-slow').classList.toggle('on', replay.slow); $('rp-slow').setAttribute('aria-pressed', replay.slow);
  setPathButtons();
  cancelAnimationFrame(replay.raf);
  const draw = () => {
    // si guarda solo l'alzata: niente tempi morti prima e dopo
    if (!video.paused && video.currentTime >= replay.range[1]) {
      video.pause();
      if (!state.live) state.copy?.stop(); // fine del primo giro col verdetto finale: la copia è pronta
    }
    state.copy?.draw(video); // archivio: copia leggera mentre il replay gira
    // sempre il risultato più recente (durante l'analisi si aggiunge una ripetizione alla volta)
    drawReplay(canvas, video, state.result?.result || result, state.result?.frames || frames);
    drawChart(chart, video, state.result?.result || result);
    // (niente pause automatiche: il video si ferma sul punto chiave solo con il bottone "Punto chiave")
    replay.raf = requestAnimationFrame(draw);
  };
  draw();
}
function seekReplay(t, pause, scroll = true) {
  const v = replay.video; if (!v) return;
  replay.keyPaused = t;
  v.currentTime = t;
  if (pause) v.pause(); else v.play().catch(() => {});
  if (scroll) $('replay-stage').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
// Grafico del pannello: tenendo premuto e trascinando la linea bianca si va avanti e indietro nel video.
{
  const chart = $('pn-chart');
  let drag = false;
  const toTime = e => {
    const r = chart.getBoundingClientRect(), R = state.result?.result?.replay; if (!R) return null;
    const t = R.t, a = Math.max(t[0], replay.range[0]), b = Math.min(t[t.length - 1], replay.range[1]);
    const pad = 6, x = Math.max(0, Math.min(1, (e.clientX - r.left - pad) / Math.max(1, r.width - 2 * pad)));
    return a + x * (b - a);
  };
  const go = e => { const t = toTime(e); if (t == null || !replay.video) return; replay.keyPaused = t; replay.video.pause(); replay.video.currentTime = t; };
  chart.addEventListener('pointerdown', e => { drag = true; chart.setPointerCapture(e.pointerId); go(e); e.preventDefault(); });
  chart.addEventListener('pointermove', e => { if (drag) go(e); });
  const up = () => { drag = false; };
  chart.addEventListener('pointerup', up); chart.addEventListener('pointercancel', up);
}
$('rp-play').addEventListener('click', () => { const v = replay.video; if (!v) return; replay.keyPaused = false; v.currentTime = replay.range[0]; v.playbackRate = replay.slow ? 0.5 : 1; v.play().catch(() => {}); });
$('rp-slow').addEventListener('click', () => {
  replay.slow = !replay.slow; $('rp-slow').classList.toggle('on', replay.slow); $('rp-slow').setAttribute('aria-pressed', replay.slow);
  if (replay.video) replay.video.playbackRate = replay.slow ? 0.4 : 1;
});
$('rp-path').addEventListener('click', () => { replay.path = replay.path === 'path' ? null : 'path'; setPathButtons(); });
$('rp-key').addEventListener('click', () => {
  const r = state.result?.result; if (!r) return;
  const rep = repsOf(r)[(state.selRep || 1) - 1];
  const k = rep ? rep.focus : null;
  if (k != null) seekReplay(k, true);
});

function nearest(ts, t) {
  let lo = 0, hi = ts.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (ts[m] < t) lo = m + 1; else hi = m; }
  return lo > 0 && Math.abs(ts[lo - 1] - t) < Math.abs(ts[lo] - t) ? lo - 1 : lo;
}
// la ripetizione in corso (dall'inizio a poco dopo la fine)
const repAt = (reps, now) => reps.find(r => now >= r.start - 0.3 && now <= (r.end ?? r.focus) + 0.5) || null;

// Disegno sul video, come nell'esempio di Manuel: linee sulle articolazioni (verdi se va bene,
// rosse se no), angolo in diretta sulle articolazioni e sul punto che conta, traiettoria tratteggiata.
function drawReplay(canvas, video, result, frames) {
  const { ctx, w, h, dpr } = fitCanvas(canvas);
  ctx.clearRect(0, 0, w, h);
  const R = result.replay;
  if (!R || !frames.length || !video.videoWidth) return;
  const ts = R.t, S = R.series;
  const now = video.currentTime, i = nearest(ts, now);
  const sx = w / video.videoWidth, sy = h / video.videoHeight;
  // telefono che si muove: i punti del giudizio sono "fermi", per disegnarli si rimette lo spostamento
  const off = k => R.shift?.[k] || { x: 0, y: 0 };
  const Pk = (p, k) => p && { x: (p.x + off(k).x) * sx, y: (p.y + off(k).y) * sy };
  // squat: il punto anca del modello sta più in alto dell'articolazione vera; si disegna dove il giudice
  // la misura (ruotata attorno al ginocchio della correzione), così linea e gradi dicono la stessa cosa
  const hipFix = (h, k) => {
    if (!R.hipOffsetDeg || !h || !k) return h;
    // piena con il femore orizzontale (in buca), niente con il femore verticale (in piedi)
    const dx = h.x - k.x, dy = h.y - k.y, sgn = dx >= 0 ? 1 : -1, c = dx * dx / Math.max(1, dx * dx + dy * dy);
    const a = R.hipOffsetDeg * c * Math.PI / 180;
    return { x: k.x + dx * Math.cos(a) - sgn * dy * Math.sin(a), y: k.y + sgn * dx * Math.sin(a) + dy * Math.cos(a) };
  };
  const P = key => Pk(key === 'H' ? hipFix(S.H?.[i], S.K?.[i]) : S[key]?.[i], i);
  const reps = repsOf(result), rep = repAt(reps, now);

  // colore: dopo il punto chiave quello della ripetizione; prima, verde appena la posizione è giusta
  let ok = null;
  if (R.metric && R.threshold != null && Number.isFinite(R.metric[i])) ok = R.metric[i] >= R.threshold;
  else if (R.keyOk) ok = R.keyOk(i);
  const after = rep && now >= rep.focus - 0.04;
  const col = after ? repColor(rep) : ok ? GREEN : WHITE;

  // linee del corpo (il lato visto meglio) e punti sulle articolazioni
  const bones = [['S', 'E'], ['E', 'W'], ['S', 'H'], ['H', 'K'], ['K', 'A']];
  const keySeg = R.seg ? R.seg.join() : '';
  ctx.save(); ctx.lineCap = 'round';
  for (const [a, b] of bones) {
    const A = P(a), B = P(b); if (!A || !B) continue;
    const isKey = keySeg === a + ',' + b || keySeg === b + ',' + a;
    ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = (isKey ? 7 : 5) * dpr;
    ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
    ctx.strokeStyle = col; ctx.globalAlpha = isKey ? 1 : 0.85; ctx.lineWidth = (isKey ? 4.5 : 2.6) * dpr;
    if (isKey) { ctx.shadowColor = col; ctx.shadowBlur = 10 * dpr; }
    ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;
  }
  for (const k of ['S', 'E', 'W', 'H', 'K', 'A']) {
    const p = P(k); if (!p) continue;
    ctx.fillStyle = '#0d0d0d'; ctx.strokeStyle = col; ctx.lineWidth = 2 * dpr;
    ctx.beginPath(); ctx.arc(p.x, p.y, 4.5 * dpr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();

  // angoli in diretta: ginocchio, anca, gomito
  const ang = (a, b, c) => { const A = S[a]?.[i], B = S[b]?.[i], C = S[c]?.[i]; return A && B && C ? angle(A, B, C, 1, 1) : NaN; };
  const small = (text, p, dx = 9, dy = -9) => {
    ctx.save(); ctx.font = `600 ${11 * dpr}px "DM Mono", ui-monospace, monospace`; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(text).width, x = Math.min(w - tw - 6 * dpr, p.x + dx * dpr), y = Math.max(10 * dpr, p.y + dy * dpr);
    ctx.fillStyle = 'rgba(13,13,13,.72)'; ctx.fillRect(x - 3 * dpr, y - 8 * dpr, tw + 6 * dpr, 16 * dpr);
    ctx.fillStyle = WHITE; ctx.fillText(text, x, y); ctx.restore();
  };
  for (const [a, b, c] of [['H', 'K', 'A'], ['S', 'H', 'K'], ['S', 'E', 'W']]) {
    const v = ang(a, b, c), p = P(b);
    if (p && Number.isFinite(v) && b !== R.joint) small(`${Math.round(v)}°`, p);
  }

  // traiettoria del bilanciere (o dei dischi): tratteggiata, una ripetizione alla volta
  const PATH = replay.path && R.path;
  if (PATH && rep) {
    const pt = k => PATH.pts ? (PATH.real ? (PATH.pts[k] && { x: PATH.pts[k].x * sx, y: PATH.pts[k].y * sy }) : Pk(PATH.pts[k], k)) : Pk(S[PATH.a]?.[k], k);
    const k0 = nearest(ts, rep.start), upto = Math.min(i, nearest(ts, (rep.end ?? ts[ts.length - 1]) + 0.4));
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const stroke = (color, width, dash) => {
      ctx.strokeStyle = color; ctx.lineWidth = width * dpr; ctx.setLineDash(dash.map(d => d * dpr));
      ctx.beginPath(); let on = false;
      for (let q = k0; q <= upto; q++) { const p = pt(q); if (!p) { on = false; continue; } if (on) ctx.lineTo(p.x, p.y); else { ctx.moveTo(p.x, p.y); on = true; } }
      ctx.stroke();
    };
    stroke('rgba(0,0,0,.55)', 4, [7, 6]); stroke(GOLD, 2.2, [7, 6]);
    ctx.setLineDash([]);
    const c = pt(upto);
    if (c) { ctx.fillStyle = GOLD; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 1.5 * dpr; ctx.beginPath(); ctx.arc(c.x, c.y, 5 * dpr, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }

  // riferimenti: la sbarra (trazioni, muscle up), la verticale del bilanciere (stacco)
  const dashed = (a, b) => { ctx.save(); ctx.strokeStyle = 'rgba(245,245,240,.6)'; ctx.lineWidth = 1.4 * dpr; ctx.setLineDash([8 * dpr, 7 * dpr]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore(); };
  if (R.hline != null) { const y = (R.hline + off(i).y) * sy; dashed({ x: 0, y }, { x: w, y }); }
  if (R.vline && rep && now >= rep.focus - 0.6) { const p = P(R.vline); if (p) dashed({ x: p.x, y: 0 }, { x: p.x, y: h }); }

  // il punto che conta: etichetta grande con il valore in diretta
  const jp = R.point ? Pk(R.point(i), i) : P(R.joint);
  if (jp) {
    ctx.save(); ctx.fillStyle = col; ctx.strokeStyle = '#0d0d0d'; ctx.lineWidth = 2 * dpr;
    ctx.beginPath(); ctx.arc(jp.x, jp.y, 7 * dpr, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    // vicino al punto chiave si mostra il valore misurato nella ripetizione (quello del verdetto)
    const li = rep && Math.abs(now - rep.focus) < 0.4 ? nearest(ts, rep.focus) : i;
    const inRep = rep && Math.abs(now - rep.focus) <= 1; // solo vicino al punto chiave (non in piedi)
    const lab = R.label && inRep ? R.label(li) : null;
    if (lab) tag(ctx, lab, Math.max(8 * dpr, Math.min(jp.x + 14 * dpr, w - 210 * dpr)), Math.min(h - 18 * dpr, jp.y + 22 * dpr), dpr, col === WHITE ? GOLD : col);
  }

  // in alto: numero della ripetizione e punteggio
  if (rep) {
    const text = `${rep.n}ª  ${rep.score != null && after ? rep.score : '··'}`;
    ctx.save(); ctx.font = `${26 * dpr}px "Bebas Neue", Impact, sans-serif`; ctx.textBaseline = 'top';
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(13,13,13,.72)'; ctx.fillRect(w - tw - 22 * dpr, 10 * dpr, tw + 14 * dpr, 30 * dpr);
    ctx.fillStyle = after ? repColor(rep) : WHITE; ctx.fillText(text, w - tw - 15 * dpr, 13 * dpr); ctx.restore();
  }
}

// Grafico nel pannello: altezza del bilanciere (o del corpo) nel tempo, ripetizioni colorate per
// verdetto e il punto in cui si trova il video.
function drawChart(canvas, video, result) {
  const R = result.replay; if (!R?.bar || canvas.offsetParent === null) return;
  const { ctx, w, h, dpr } = fitCanvas(canvas);
  ctx.clearRect(0, 0, w, h);
  const t = R.t, [a, b] = [Math.max(t[0], replay.range[0]), Math.min(t[t.length - 1], replay.range[1])];
  if (!(b > a)) return;
  const ys = []; for (let k = 0; k < t.length; k++) if (t[k] >= a && t[k] <= b && Number.isFinite(R.bar[k])) ys.push(R.bar[k]);
  if (ys.length < 2) return;
  let lo = Math.min(...ys), hi = Math.max(...ys); if (hi - lo < 1) hi = lo + 1;
  const pad = 6 * dpr, X = x => pad + (x - a) / (b - a) * (w - 2 * pad), Y = y => pad + (y - lo) / (hi - lo) * (h - 2 * pad); // in alto = bilanciere in alto
  for (const r of repsOf(result)) {
    const x0 = X(Math.max(a, r.start, r.focus - 3)), x1 = X(Math.min(b, r.end ?? r.focus + 0.5));
    ctx.fillStyle = repColor(r) + '22'; if (repColor(r) === WHITE) ctx.fillStyle = 'rgba(245,245,240,.08)';
    ctx.fillRect(x0, 0, Math.max(1, x1 - x0), h);
    ctx.fillStyle = repColor(r); ctx.fillRect(X(r.focus) - 1 * dpr, h - 4 * dpr, 2 * dpr, 4 * dpr);
  }
  ctx.save(); ctx.strokeStyle = GOLD; ctx.lineWidth = 2 * dpr; ctx.lineJoin = 'round'; ctx.beginPath();
  let on = false;
  for (let k = 0; k < t.length; k++) {
    if (t[k] < a || t[k] > b || !Number.isFinite(R.bar[k])) { on = false; continue; }
    if (on) ctx.lineTo(X(t[k]), Y(R.bar[k])); else { ctx.moveTo(X(t[k]), Y(R.bar[k])); on = true; }
  }
  ctx.stroke(); ctx.restore();
  const now = Math.max(a, Math.min(b, video.currentTime));
  ctx.fillStyle = WHITE; ctx.fillRect(X(now) - 0.75 * dpr, 0, 1.5 * dpr, h);
}

// ── modalità live ───────────────────────────────
// Browser interno di un'app (Instagram, Facebook, TikTok…: link in bio e storie). Spesso la fotocamera
// non parte o il video non si carica: lo si dice solo se succede davvero (niente avviso fisso: Manuel).
const INAPP = /Instagram|FBAN|FBAV|FB_IAB|FBIOS|musical_ly|BytedanceWebview|TikTok|Snapchat|LinkedInApp|Line\//i.test(navigator.userAgent);
const OPEN_OUT = 'Aprilo in <b>Safari</b> o <b>Chrome</b>: tocca <b>···</b> in alto a destra e scegli <b>«Apri nel browser»</b>.';
async function startLive() {
  if (document.body.dataset.screen !== 'live') show('live');
  $('live-stage').classList.toggle('mirror', state.facing === 'user');
  $('flip-label').textContent = state.facing === 'user' ? 'Posteriore' : 'Frontale';
  $('live-error').textContent = ''; $('live-msg').textContent = 'Accendo la fotocamera…';
  const video = $('live-video');
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: state.facing, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  } catch (e) {
    console.warn(e);
    $('live-msg').textContent = '';
    $('live-error').innerHTML = INAPP ? 'Il browser di questa app non dà la fotocamera. ' + OPEN_OUT + ' Oppure torna indietro e <b>carica un video</b>.'
      : 'Non riesco ad accedere alla fotocamera. Consenti l\'accesso dalle impostazioni del browser, oppure torna indietro e <b>carica un video</b>.';
    return;
  }
  video.srcObject = stream;
  await video.play().catch(() => {});
  await new Promise(r => video.videoWidth ? r() : (video.onloadedmetadata = r));
  setAspect($('live-stage'), video);
  state.live = { stream, rec: null, chunks: [], startedAt: 0, timer: 0, step: 0, track: [] };
  $('live-msg').textContent = 'Carico il giudice…';
  let model;
  try { model = await getModel('lite'); } catch (e) { console.error(e); }
  $('live-msg').textContent = '';
  const canvas = $('live-canvas');
  let lastRun = 0;
  const loop = () => {
    if (!state.live || state.live.stream !== stream) return;
    const now = performance.now();
    if (model && video.readyState >= 2 && now - lastRun > 60) {
      lastRun = now;
      let lm = null;
      try { lm = pickPerson([{ t: 0, poses: toPoses(model.detectForVideo(video, nextTs())) }], state.lift, video.videoWidth, video.videoHeight)[0].lm; } catch { /* frame non pronto */ }
      const { ctx, w, h, dpr } = fitCanvas(canvas);
      ctx.clearRect(0, 0, w, h);
      corners(ctx, w, h, dpr);
      drawSkeleton(ctx, lm, w, h, { glow: 10, width: 2.4, dpr });
      $('live-msg').textContent = lm ? '' : 'Non ti vedo: mettiti di lato, con tutto il corpo nell\'inquadratura.';
      // traccia della diretta: serve dopo a saltare i tempi morti senza rianalizzare tutto
      if (state.live.rec) state.live.track.push({ t: (now - state.live.startedAt) / 1000, lm });
    }
    requestAnimationFrame(loop);
  };
  loop();
}

function pickMime() {
  const opts = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  return opts.find(m => window.MediaRecorder?.isTypeSupported?.(m)) || '';
}
function toggleRec() {
  const L = state.live; if (!L) return;
  if (!L.rec) {
    if (!window.MediaRecorder) { $('live-error').textContent = 'Questo browser non può registrare video. Usa "Carica un video".'; return; }
    const mimeType = pickMime();
    const rec = new MediaRecorder(L.stream, mimeType ? { mimeType } : undefined);
    L.chunks = []; L.rec = rec; L.track = [];
    rec.ondataavailable = e => e.data.size && L.chunks.push(e.data);
    rec.onstop = () => {
      const blob = new Blob(L.chunks, { type: rec.mimeType || mimeType || 'video/webm' });
      const secs = (performance.now() - L.startedAt) / 1000;
      const url = URL.createObjectURL(blob); state.urls.push(url);
      stopLive();
      analyzeVideo(url, { recordedSec: secs, blob, track: L.track });
    };
    rec.start(250);
    L.startedAt = performance.now();
    $('rec').classList.add('on'); $('rec').setAttribute('aria-label', 'Ferma');
    $('live-hint').textContent = 'Fai la tua alzata. Quando hai finito, premi di nuovo per fermare.';
    L.timer = setInterval(() => {
      const s = Math.floor((performance.now() - L.startedAt) / 1000);
      $('rec-time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      if (s >= MAX_SECONDS) toggleRec();
    }, 250);
  } else {
    clearInterval(L.timer);
    if (L.rec.state !== 'inactive') L.rec.stop();
  }
}
function stopLive() {
  const L = state.live; if (!L) return;
  clearInterval(L.timer);
  if (L.rec && L.rec.state !== 'inactive') { L.rec.onstop = null; L.rec.stop(); }
  L.stream.getTracks().forEach(tr => tr.stop());
  $('live-video').srcObject = null;
  state.live = null;
  $('rec').classList.remove('on'); $('rec-time').textContent = '0:00';
  $('live-hint').textContent = 'Mettiti di lato, con tutto il corpo nell\'inquadratura, e premi il pallino rosso.';
}

// ── avvio ───────────────────────────────────────
// scelta dell'alzata: un tocco, resta evidenziata e ricordata per la volta dopo
const STORE_KEY = 'goodlift-lift';
try { state.pick = LIFTS[localStorage.getItem(STORE_KEY)] ? localStorage.getItem(STORE_KEY) : null; } catch { state.pick = null; }
function setPick(id) {
  state.pick = id;
  try { localStorage.setItem(STORE_KEY, id); } catch { /* niente memoria: va bene lo stesso */ }
  document.querySelectorAll('#lift-grid button').forEach(b => b.setAttribute('aria-pressed', b.dataset.pick === id));
  $('home-error').textContent = '';
}
document.querySelectorAll('#lift-grid button').forEach(b => b.addEventListener('click', () => setPick(b.dataset.pick)));
if (state.pick) setPick(state.pick);
const needPick = () => {
  FORCED = QS_LIFT || state.pick;
  if (FORCED) return false;
  $('home-error').textContent = 'Prima tocca l\'alzata qui sopra.';
  const g = $('lift-grid'); g.classList.remove('shake'); void g.offsetWidth; g.classList.add('shake');
  return true;
};
$('btn-live').addEventListener('click', () => {
  $('home-error').textContent = '';
  if (needPick()) return;
  if (!navigator.mediaDevices?.getUserMedia) { $('home-error').innerHTML = INAPP ? 'Questo browser non dà la fotocamera. ' + OPEN_OUT : 'Questo browser non dà accesso alla fotocamera. Usa "Carica un video".'; return; }
  startLive();
});
// Su iPhone, dopo la scelta, il telefono prepara il video per qualche secondo prima di passarlo alla
// pagina: appena si torna dalla galleria si mostra già la schermata di analisi ("Apro il video…"),
// così non sembra bloccato. Se si annulla la scelta si torna indietro.
let picking = false;
const openingScreen = () => {
  show('scan'); $('scan-error').textContent = ''; $('scan-reps').innerHTML = '';
  $('scan-label').textContent = 'Apro il video…'; $('scan-bar').style.width = '0%'; $('scan-pct').textContent = '';
};
$('btn-upload').addEventListener('click', () => { if (needPick()) return; picking = true; $('file').click(); });
const pickerClosed = () => {
  if (!picking) return;
  setTimeout(() => { if (picking && document.body.dataset.screen === 'home') openingScreen(); }, 250);
};
window.addEventListener('focus', pickerClosed);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pickerClosed(); });
const stillOpening = () => document.body.dataset.screen === 'scan' && $('scan-label').textContent === 'Apro il video…';
$('file').addEventListener('cancel', () => { picking = false; if (stillOpening()) goHome(); });
// browser senza il segnale "annullato": se dopo un minuto e mezzo non è arrivato nessun video, si torna indietro
window.addEventListener('focus', () => setTimeout(() => { if (picking && stillOpening()) { picking = false; goHome(); } }, 90000));
$('file').addEventListener('change', e => {
  // L'input ha "multiple": su iPhone così la galleria seleziona il video con un tocco (spunta)
  // invece di aprirne l'anteprima. Si analizza il primo video scelto.
  const f = e.target.files?.[0]; e.target.value = '';
  picking = false;
  if (!f) { if (stillOpening()) goHome(); return; }
  const url = URL.createObjectURL(f); state.urls.push(url);
  analyzeVideo(url);
});
$('rec').addEventListener('click', toggleRec);
$('flip').addEventListener('click', () => {
  if (state.live?.rec) return; // non durante la registrazione
  state.facing = state.facing === 'user' ? 'environment' : 'user';
  stopLive(); startLive();
});
// Il giudice si prepara appena si apre la pagina, in background: mentre scegli l'alzata,
// ti registri o cerchi il video in galleria, lui si scarica e si avvia. Così anche la prima
// analisi parte subito. La volta dopo è già salvato nel telefono.
// (Con "risparmio dati" attivo si aspetta che l'utente scelga cosa fare.)
const preloadJudge = () => {
  modelBuffer('lite').catch(() => {});      // solo download: serve per la diretta
  if (!QS.has('secondo')) getModel('heavy').catch(() => {}); // download + avvio: serve per l'analisi
};
if (navigator.connection?.saveData) {
  document.querySelectorAll('[data-preload]').forEach(el => el.addEventListener('pointerdown', preloadJudge, { once: true }));
} else if (document.readyState === 'complete') setTimeout(preloadJudge, 300);
else window.addEventListener('load', () => setTimeout(preloadJudge, 300), { once: true });
