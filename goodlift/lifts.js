// ¿oodLift — panca, stacco, trazioni, dip, muscle up.
// Copyright (C) 2026 Manuel Ferrante Coaching — AGPL-3.0-or-later (vedi LICENSE).
//
// Stessa struttura dello squat (engine.js): ogni alzata ha le sue soglie in cima,
// una lista di controlli (fermi, posizione chiave, nessuna discesa…) e il verdetto:
// un controllo sbagliato = NO REP; un dettaglio non visibile = GOOD LIFT con nota.
// Le soglie segnate "provvisoria" vanno tarate su video reali di alzate valide e no rep.

import { deg, angleAt, dist, median, buildSeries, fmt, unclear, findReps, countReps, assemble } from './core.js';

// ── soglie ─────────────────────────────────────────────────────────────
// Le distanze sono in frazioni di un segmento del corpo (braccio = spalla-gomito-polso,
// corpo = anca-caviglia × 1,9), così valgono a qualsiasi distanza dal telefono.
const HOLD = { holdSec: 1.0, holdToleranceSec: 0.12, holdSlackSec: 0.45 };

export const BENCH = {
  ...HOLD,
  holdSec: 0.8, holdToleranceSec: 0.08, // fermo al petto: 0,8 s (deciso con Manuel), un fotogramma di tolleranza
  lockElbowDeg: 155, lockRelDeg: 14,  // braccia tese: gomito oltre 155° o entro 14° dal più teso visto
  topRatio: 0.12,                      // in alto: bilanciere entro il 12% del braccio dal punto più alto
  downRatio: 0.3,                      // "è scesa": bilanciere sceso del 30% del braccio
  chestNearRatio: 0.06,                // al petto: entro il 6% del braccio dal punto più basso
  stillRatio: 0.035,                   // fermo: movimento massimo, in frazione del braccio
  // Gomito all'altezza della spalla: regola accessoria. Sdraiati la misura è meno precisa, quindi
  // è no rep solo se il gomito resta chiaramente sopra la spalla; vicino alla soglia è "al limite".
  elbowMinDeg: -3, elbowBorderlineDeg: 4, elbowFailDeg: -12, elbowOrangeDeg: -30,
  dropRatio: 0.08, dropMinSec: 0.15,   // discesa vera del bilanciere durante la spinta (sotto: tremolio del modello)
  // Sedere e piedi: il tremolio del modello su bacino e piedi arriva a 0,7-1,2 busti in panche valide
  // (12 dic, tutte le panche di Manuel): non abbastanza preciso per un no rep. Oltre mezzo busto =
  // arancione "occhio alla tecnica" con l'invito a controllare nel video.
  buttRiseRatio: 0.5,
  feetRiseRatio: 0.5,
};

export const DEADLIFT = {
  ...HOLD,
  lockKneeDeg: 160, lockHipDeg: 160, lockRelDeg: 12,
  minRangeRatio: 0.15,                 // il bilanciere deve salire almeno così (frazione del corpo)
  liftRatio: 0.06,                     // il bilanciere si è staccato da terra
  topRatio: 0.05,                      // in chiusura: bilanciere vicino al punto più alto
  stillRatio: 0.025,
  dropRatio: 0.03, dropMinSec: 0.1,
  shoulderTolRatio: 0.02,              // spalla al massimo così davanti al bilanciere (provvisoria)
};

export const PULLUP = {
  ...HOLD,
  hangElbowDeg: 150, hangRelDeg: 15,
  pullRatio: 0.15,                     // ha iniziato a tirare: spalle salite del 15% del braccio
  stillRatio: 0.045,
  kipRatio: 0.07, kipWindowSec: 0.7,   // spalle che scendono prima di tirare = kip (provvisoria)
  legSwingDegPerSec: 320,              // gambe: oltre questa velocità è uno scatto (provvisoria)
  kneeKickDegPerSec: 450,
  chinBelowMouth: 1.0,                 // mento ≈ bocca + 1× (bocca − naso) in verticale
  barAboveWristRatio: 0.06,            // la sbarra sta un po' sopra il polso (presa)
  chinMarginRatio: 0,                  // quanto il mento deve superare la sbarra (provvisoria)
  chinGuessOkRatio: 0.4,               // mento non visibile: spalle entro 0,4 braccia sotto le mani = valida (provvisoria)
  chinGuessFailRatio: 0.5,             // oltre 0,5 braccia = no rep a impressione (provvisoria)
};

export const DIP = {
  ...HOLD,
  lockElbowDeg: 155, lockRelDeg: 14,
  topRatio: 0.1, downRatio: 0.2,
  stillRatio: 0.04,
  // tutta la spalla (deltoide posteriore) sotto il gomito: il punto della spalla è il centro
  // dell'articolazione, più basso del bordo del deltoide → serve qualche grado oltre l'orizzontale
  // (Manuel, 4 dic: 9433 con 3,7° no rep; 7642 3,2-3,7° no rep, 4,4-6° dubbie).
  depthMinDeg: 4, depthBorderlineDeg: 3,
  dropRatio: 0.08, dropMinSec: 0.15, // discesa vera (sotto: tremolio del modello, 7834)
};

export const MUSCLEUP = {
  ...HOLD,
  hangElbowDeg: 150, hangRelDeg: 15,
  pullRatio: 0.15,
  stillRatio: 0.045,
  kipRatio: 0.07, kipWindowSec: 0.7,
  aboveBarRatio: 0.12,                 // sopra la sbarra: spalle sopra il polso di almeno così
  supportHipRatio: 0.3,                // …e anca entro 0,3 braccia dalle mani (in appoggio, non sporto con lo slancio)
  highAboveRatio: 0.45,                // …o molto sopra (gomito misurato male), anche senza braccia tese
  topElbowDeg: 150, topRelDeg: 15,
  // ginocchio: tolleranza + il rumore della misura; poco oltre = valida in arancione (Manuel, 4 dic:
  // 9501 1ª-2ª valide con ~25-33°, 9398 ~26-36° no rep o arancione, 3ª di 9501 ~87° no rep)
  // ginocchio piegato (dai verdetti di Manuel, 12 dic): fino a ~19° valida (9501: 18-19°), da ~20° arancione
  // "occhio al kip" (7636 20°, 7828 21°, 9398 27-28°), oltre 45° no rep (9501, 3ª: 85°)
  kneeOrangeFromDeg: 19.5, kneeFailDeg: 45, kneeNoiseMinDeg: 4,
};

// ── strumenti comuni ───────────────────────────────────────────────────
const pct = (arr, p) => { const s = arr.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
const NOT_SEEN = lift => unclear('Non ti vedo nel video. Riprendi tutto il corpo, con il telefono fermo.', lift);

function prepare(frames, width, height, lift, need) {
  if (frames.filter(f => f.lm).length < 8) return { error: NOT_SEEN(lift) };
  const b = buildSeries(frames, width, height, 0.3);
  const vis = Math.min(...need.map(k => b.visibility[k]));
  if (!(vis >= 0.21)) return { error: unclear('Non vedo bene braccia e busto. Riprendi tutto il corpo nell\'inquadratura.', lift) };
  const { S, E, W, H, K, A } = b.series;
  const t = b.t;
  const series = (P, Q) => t.map((_, i) => P[i] && Q[i] ? dist(P[i], Q[i]) : NaN);
  b.arm = median(t.map((_, i) => S[i] && E[i] && W[i] ? dist(S[i], E[i]) + dist(E[i], W[i]) : NaN));
  b.torso = median(series(S, H));
  b.body = median(series(H, A)) * 1.9;
  b.elbow = t.map((_, i) => S[i] && E[i] && W[i] ? angleAt(S[i], E[i], W[i]) : NaN);
  b.knee = t.map((_, i) => H[i] && K[i] && A[i] ? angleAt(H[i], K[i], A[i]) : NaN);
  b.hip = t.map((_, i) => S[i] && H[i] && K[i] ? angleAt(S[i], H[i], K[i]) : NaN);
  b.y = P => t.map((_, i) => P[i]?.y);
  b.present = frames.map(f => !!f.lm); // persona presente nel fotogramma (anche se in parte coperta)
  // Ripresa da davanti o da dietro: le due spalle sono ben separate (di lato quasi coincidono).
  // Si giudica lo stesso; quello che da davanti non si vede diventa una nota.
  const shoulderSpread = median(frames.map(f => {
    const l = f.lm?.[11], r = f.lm?.[12];
    return l && r && l.visibility > 0.6 && r.visibility > 0.6 ? Math.abs(l.x - r.x) * width : NaN;
  }));
  b.frontal = shoulderSpread > 0.45 * b.torso;
  // da dietro la spalla sinistra sta a sinistra nell'immagine (da davanti a destra): la faccia non si vede
  const lr = median(frames.map(f => f.lm && f.lm[11].visibility > 0.6 && f.lm[12].visibility > 0.6 ? (f.lm[11].x - f.lm[12].x) * width : NaN));
  b.fromBehind = lr < -0.12 * b.torso; // anche di tre quarti da dietro (8885: -0,2 al limite)
  return b;
}

// Il punto `y` dovrebbe solo salire (y che cala, in pixel) tra from e to: trova una discesa
// di almeno thr che dura almeno minSec. Restituisce l'indice di inizio o -1.
function reversal(t, y, from, to, thr, minSec) {
  let runMin = Infinity, runStart = -1;
  for (let i = from; i <= to; i++) {
    if (!Number.isFinite(y[i])) continue;
    runMin = Math.min(runMin, y[i]);
    if (y[i] - runMin > thr) {
      if (runStart < 0) runStart = i;
      if (t[i] - t[runStart] >= minSec - 1e-6) return runStart;
    } else runStart = -1;
  }
  return -1;
}

// Velocità angolare massima (°/s) di una serie di angoli tra from e to.
function peakRate(t, a, from, to) {
  // velocità tenuta per almeno due fotogrammi di fila: un salto di un fotogramma solo è il modello che
  // sbaglia un punto (9051: 1277°/s in un fotogramma, trazione valida), non uno scatto vero
  const r = [];
  for (let i = Math.max(1, from); i <= to; i++) r[i] = Number.isFinite(a[i]) && Number.isFinite(a[i - 1]) ? Math.abs(a[i] - a[i - 1]) / (t[i] - t[i - 1]) : NaN;
  let peak = 0, at = -1;
  for (let i = Math.max(1, from); i < to; i++) { const v = Math.min(r[i], r[i + 1]); if (v > peak) { peak = v; at = i; } }
  return { peak, at };
}

// Ripetizione vera: la persona c'è per buona parte del tempo e le braccia si piegano davvero.
// Ripetizione vera = l'atleta la fa davvero: si vede per quasi tutto il movimento, le braccia
// si piegano davvero e, se il video non finisce prima, torna indietro.
// Da davanti il gomito piegato può sembrare quasi dritto: vale anche una corsa ampia delle spalle.
const bentArms = (b, hasData, minElbow = 125) => ({ fd, bottom, up, end }) => {
  // se dopo la ripetizione la persona sparisce (esce, qualcuno le passa davanti), si conta fin lì
  while (end > fd && !b.present[end]) end--;
  let seen = 0, bent = false, lo = Infinity, hi = -Infinity;
  for (let i = fd; i <= end; i++) {
    if (b.present[i]) seen++;
    if (b.elbow[i] < minElbow) bent = true;
    const y = b.series.S[i]?.y; if (Number.isFinite(y)) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
  }
  // corsa misurata anche un po' prima della ripetizione (da dove parte)
  for (let i = Math.max(0, fd - Math.round(0.6 / b.dt)); i < fd; i++) { const y = b.series.S[i]?.y; if (Number.isFinite(y)) { lo = Math.min(lo, y); hi = Math.max(hi, y); } }
  // gomito visto male (di fronte, trazioni veloci zavorrate 7640): basta che le spalle salgano di mezzo braccio
  return seen >= Math.max(3, 0.7 * (end - fd + 1)) && (bent || hi - lo >= 0.5 * b.arm);
};
// Fine serie: quando scendi dalla sbarra o dalle parallele, o lasci il bilanciere, e ti riposi
// mentre il video continua, il corpo si abbassa e le braccia si piegano come in una ripetizione.
// Ma le mani non sono più al loro posto: una ripetizione vera ha le mani in presa nel punto chiave.
// ok(i) → true/false, o null se in quel fotogramma non si vede.
const handsOn = (t, ok, at) => {
  let good = 0, seen = 0;
  for (let i = 0; i < t.length; i++) {
    if (Math.abs(t[i] - t[at]) > 0.15) continue;
    const v = ok(i); if (v == null) continue;
    seen++; if (v) good++;
  }
  return !seen || 2 * good >= seen;
};
const both = (f, g) => r => f(r) && g(r);
// Ripetizione vera a dip e trazioni: le mani restano in presa, i polsi non si spostano (nei video
// veri meno di un centesimo del braccio). A fine serie (piedi a terra, mani lasciate, ci si piega a
// sganciare il disco o si scende dalla sbarra) le spalle si muovono ma i polsi si staccano.
const handsStill = b => {
  const wy = b.y(b.series.W);
  return ({ desc, fd, bottom }) => {
    const from = desc >= 0 ? desc : Math.max(0, fd - 3);
    const ref = wy[from]; if (!Number.isFinite(ref)) return true;
    for (let i = from; i <= bottom; i++) if (Number.isFinite(wy[i]) && Math.abs(wy[i] - ref) > 0.15 * b.arm) return false;
    return true;
  };
};
// Fine serie a dip e trazioni: l'ultima "ripetizione" in cui le mani lasciano la presa (polsi che si
// spostano di quasi mezzo braccio: si scende, si lasciano le parallele o la sbarra) non è una ripetizione.
// Durante le ripetizioni vere i polsi restano lì (sbarra che flette, telefono in mano: ~0,2 braccia).
const dropLastIfHandsLeave = (b, reps) => {
  const last = reps[reps.length - 1]; if (!last) return reps;
  const wy = b.y(b.series.W), ref = wy[last.desc];
  if (!Number.isFinite(ref)) return reps;
  const to = last.up >= 0 ? last.up : last.end; // fino al ritorno: dopo può scendere dalla sbarra
  for (let i = last.desc; i <= to; i++) if (Number.isFinite(wy[i]) && Math.abs(wy[i] - ref) > 0.4 * b.arm) return reps.slice(0, -1);
  return reps;
};
const firstFrom = (arr, from, cond) => { for (let i = Math.max(0, from); i < arr.length; i++) if (cond(i)) return i; return -1; };
const lastBefore = (from, cond) => { for (let i = from; i >= 0; i--) if (cond(i)) return i; return -1; };

// ── PANCA ──────────────────────────────────────────────────────────────
// Discesa · fermo di 0,8 s al petto · gomito almeno all'altezza della spalla · spinta senza
// discese · chiusura a braccia tese · sedere e piedi sempre giù. (Start e rack non si giudicano.)
export function analyzeBench(frames, width, height, cfg = BENCH) {
  const b = prepare(frames, width, height, 'panca', ['S', 'E', 'W']);
  if (b.error) return b.error;
  // In panca l'atleta è sdraiato: busto orizzontale (di lato) o, ripreso dai piedi o dalla testa, busto
  // cortissimo rispetto alle spalle. Se la persona vista sta in piedi (lo spotter: il primo modello a
  // volte non vede chi è sdraiato, 8776, 8778) non è una panca: si dice "non riesco" e parte il secondo occhio.
  const lying = [];
  {
    const ly = [], ends = [];
    for (const f of frames) {
      const l = f.lm; if (!l) { lying.push(NaN); continue; }
      const sx = (l[11].x + l[12].x) / 2 * width, sy = (l[11].y + l[12].y) / 2 * height, hx = (l[23].x + l[24].x) / 2 * width, hy = (l[23].y + l[24].y) / 2 * height;
      ly.push(Math.abs(sx - hx) / (Math.abs(sx - hx) + Math.abs(sy - hy) + 1e-6)); lying.push(ly[ly.length - 1]);
      ends.push(Math.abs(l[11].x - l[12].x) * width / (Math.hypot(sx - hx, sy - hy) + 1e-6));
    }
    if (ly.length && median(ly) < 0.4 && median(ends) < 0.9) return unclear('Non vedo nessuno sdraiato sulla panca. Riprendi la panca di lato, con tutto il corpo nell\'inquadratura.', 'panca');
  }
  const { t, dt, series: { S, E, W, H, A, T }, arm, torso, elbow } = b;
  let bar = b.y(W);
  // il polso del lato scelto fuori dall'immagine o coperto (9282): il bilanciere è orizzontale, la
  // sua altezza si legge dall'altro polso, se quello si vede bene
  {
    const ok = (lm, k) => lm && (lm[k]?.visibility ?? 0) >= 0.5 && lm[k].x > 0.01 && lm[k].x < 0.99 && lm[k].y > 0.01 && lm[k].y < 0.99;
    const [mine, other] = b.side === 'right' ? [16, 15] : [15, 16];
    const n = frames.filter(f => f.lm).length || 1;
    const bad = k => frames.filter(f => f.lm && !ok(f.lm, k)).length / n;
    if (bad(mine) > 0.5 && bad(other) < 0.35) bar = frames.map(f => ok(f.lm, other) ? f.lm[other].y * height : NaN);
  }
  const hasData = t.map((_, i) => !!(S[i] && E[i] && W[i]));
  const top = pct(bar, 0.08);
  const lockElb = Math.min(cfg.lockElbowDeg, pct(elbow, 0.9) - cfg.lockRelDeg);
  // bilanciere seguito nell'immagine (app.js: mani coperte dal rack o dai dischi): i gomiti visti dal
  // modello non sono affidabili, chiusura e ripetizione si leggono dal bilanciere
  const tracked = !!frames.barTracked;
  // Chiusura a braccia tese = il bilanciere torna alla sua altezza massima (come nelle altre ripetizioni).
  // Il gomito visto di scorcio (ripresa dai piedi, di tre quarti) sembra piegato anche quando è teso: non
  // si usa (7644, 7836, n16, 9282 davano "non hai chiuso" in ripetizioni valide).
  void lockElb;
  const locked = t.map((_, i) => bar[i] <= top + cfg.topRatio * arm);
  // Ripetizioni: andata e ritorno del bilanciere, in braccia.
  const reps = countReps(t, bar.map(y => y / arm), { minAmp: 0.18 }).filter(r => {
    let seen = 0, gap = 0, last = -1;
    for (let i = r.fd; i <= r.end; i++) if (b.present[i]) { if (last >= 0) gap = Math.max(gap, t[i] - t[last]); last = i; seen++; }
    // il modello perde l'atleta per un attimo al petto (n07): se c'è prima e dopo, la ripetizione c'è
    return seen >= Math.max(3, 0.6 * (r.end - r.fd + 1)) || (seen >= 3 && b.present[r.fd] && last >= r.end - 2 && gap <= 1.6);
  }).filter((r, k, all) => {
    // appena sdraiato, le mani dal petto al bilanciere sui ganci (n24) sembrano una ripetizione: se
    // l'atleta è entrato nel video da meno di 2 s e la ripetizione dopo arriva molto più tardi, non conta
    if (k !== 0 || all.length < 2) return true;
    const first = b.present.findIndex(Boolean);
    return !(first >= 0 && t[first] > 1 && t[r.desc] - t[first] < 2 && t[all[1].fd] - t[r.end] > 8);
  }).filter((r, k, all) => {
    // l'ultima "ripetizione" mentre l'atleta si tira su a sedere o si alza (dopo aver rimesso il
    // bilanciere, n24) non conta: subito dopo il busto è dritto
    if (k !== all.length - 1) return true;
    const lyAll = median(lying.filter(Number.isFinite));
    if (!(lyAll >= 0.6)) return true;
    const after = []; for (let i = r.bottom; i < t.length && t[i] <= t[r.bottom] + 2; i++) if (Number.isFinite(lying[i])) after.push(lying[i]);
    const before = []; for (let i = r.bottom; i >= 0 && t[i] >= t[r.bottom] - 1; i--) if (Number.isFinite(lying[i])) before.push(lying[i]);
    return !(after.length >= 4 && median(after) < 0.3 * lyAll && before.length >= 3 && median(before) < 0.5 * lyAll);
  }).map(r => {
    // chiusura a braccia tese tra il petto e la ripetizione dopo (se i gomiti si vedono)
    let up = -1, seenElb = false;
    for (let i = r.bottom; i <= r.end; i++) { if (Number.isFinite(elbow[i])) seenElb = true; if (locked[i]) { up = i; break; } }
    if (up < 0 && r.up >= 0 && (!seenElb || tracked)) up = r.up;
    return { ...r, up };
  });
  if (!reps.length) return unclear('Non ho visto una panca completa: il bilanciere non scende al petto e risale. Riprendi tutta l\'alzata, fino alle braccia tese, con il telefono all\'altezza della panca.', 'panca');
  // gomito rispetto alla spalla: di lato l'angolo del braccio; da davanti (piedi o testa) conta
  // il dislivello gomito-spalla, rapportato alla lunghezza del braccio
  const upper = pct(t.map((_, i) => S[i] && E[i] ? dist(S[i], E[i]) : NaN), 0.9);
  const hum = t.map((_, i) => !S[i] || !E[i] ? NaN : b.frontal
    ? deg(Math.asin(Math.max(-1, Math.min(1, (E[i].y - S[i].y) / upper))))
    : deg(Math.atan2(E[i].y - S[i].y, Math.abs(E[i].x - S[i].x))));
  const hy = b.y(H);
  const foot = t.map((_, i) => (T[i] || A[i])?.y);
  const thr = cfg.stillRatio * arm;
  const pauses = [];

  const judged = reps.map(({ desc: descStart, fd: firstDown, bottom, up: upIdx, end: repEnd }, k) => {
    const checks = [], warnings = [];
    // fermo al petto: tratto più lungo vicino al punto più basso in cui il bilanciere è fermo
    const near = i => Number.isFinite(bar[i]) && bar[i] >= bar[bottom] - cfg.chestNearRatio * arm;
    let pa = bottom, pb = bottom, lo = bar[bottom], hi = bar[bottom];
    while (pa - 1 > firstDown && near(pa - 1) && Math.max(hi, bar[pa - 1]) - Math.min(lo, bar[pa - 1]) <= thr) { pa--; lo = Math.min(lo, bar[pa]); hi = Math.max(hi, bar[pa]); }
    while (pb + 1 <= repEnd && near(pb + 1) && Math.max(hi, bar[pb + 1]) - Math.min(lo, bar[pb + 1]) <= thr) { pb++; lo = Math.min(lo, bar[pb]); hi = Math.max(hi, bar[pb]); }
    const pause = t[pb] - t[pa] + dt;
    checks.push(pause >= cfg.holdSec - cfg.holdToleranceSec
      ? { id: 'chestHold', label: `Fermo al petto (${fmt(cfg.holdSec)} s)`, status: 'pass', detail: `Fermo di ${fmt(pause)} s al petto prima della spinta.`, t: [t[pa], t[pb] + dt] }
      // il fermo è un comando del giudice («press»): valida, ma in arancione (occhio ai comandi)
      : { id: 'chestHold', label: `Fermo al petto (${fmt(cfg.holdSec)} s)`, status: 'cmd', detail: pause < 0.25 ? 'Nessun fermo al petto: il bilanciere rimbalza. In gara aspetta il comando «press».' : `Fermo al petto di solo ${fmt(pause)} s: in gara aspetta il comando «press» (circa ${fmt(cfg.holdSec)} s).`, t: [t[pa], t[pb] + dt] });

    pauses.push({ a: t[pa], b: t[pb] + dt, dur: pause });
    const key = { start: descStart >= 0 ? t[descStart] : t[firstDown], focus: (t[pa] + t[pb]) / 2, end: upIdx >= 0 ? t[upIdx] : null };

    // gomito almeno all'altezza della spalla (regola accessoria)
    let depth = -Infinity, depthIdx = bottom;
    for (let i = firstDown; i <= repEnd; i++) if ((Math.abs(t[i] - t[bottom]) <= 0.3 || (i >= pa && i <= pb)) && hum[i] > depth) { depth = hum[i]; depthIdx = i; }
    const over = depth - cfg.elbowMinDeg;
    if (!Number.isFinite(depth)) checks.push({ id: 'depth', label: 'Gomito all\'altezza della spalla', status: 'unknown', detail: 'Al petto non vedo bene spalla e gomito.' });
    else if (over >= 0) checks.push({ id: 'depth', label: 'Gomito all\'altezza della spalla', status: 'pass', detail: 'Il gomito scende all\'altezza della spalla.', t: [t[depthIdx], t[depthIdx]], value: depth });
    else if (depth >= cfg.elbowFailDeg) {
      checks.push({ id: 'depth', label: 'Gomito all\'altezza della spalla', status: 'pass', detail: 'Al limite: il gomito arriva appena all\'altezza della spalla.', t: [t[depthIdx], t[depthIdx]], value: depth });
      warnings.push('Gomito al limite: porta il bilanciere bene al petto.');
    } else if (depth >= cfg.elbowOrangeDeg) {
      // Manuel (4 dic, 7836): regola accessoria che anche in gara si arbitra in modi diversi → arancione
      checks.push({ id: 'depth', label: 'Gomito all\'altezza della spalla', status: 'cmd', detail: 'Gomito un po\' sopra la spalla: in gara porta l\'omero almeno parallelo al terreno.', t: [t[depthIdx], t[depthIdx]], value: depth });
    } else if (reps.length >= 3 && reps[k].amp >= 0.85 * median(reps.map(r => r.amp))) {
      // il bilanciere scende quanto nelle altre ripetizioni (7836): il gomito "alto" è un errore del modello
      checks.push({ id: 'depth', label: 'Gomito all\'altezza della spalla', status: 'cmd', detail: 'Il gomito sembra sopra la spalla, ma il bilanciere scende come nelle altre: controllalo nel video.', t: [t[depthIdx], t[depthIdx]], value: depth });
    } else checks.push({ id: 'depth', label: 'Gomito all\'altezza della spalla', status: 'fail', close: depth >= cfg.elbowOrangeDeg - cfg.elbowBorderlineDeg, detail: 'Discesa corta: il gomito resta sopra la spalla.', t: [t[depthIdx], t[depthIdx]], value: depth });

    // ripresa da lontano (braccio di pochi pixel, 7644): il 4% del braccio è meno dell'errore del
    // modello sul polso; la discesa deve superare anche l'1,2% dell'immagine
    // solo fino alla chiusura: dopo, il bilanciere che riscende è la ripetizione dopo (o il ritorno sui ganci)
    const drop = reversal(t, bar, pb, upIdx >= 0 ? upIdx : repEnd, Math.max(cfg.dropRatio * arm, 0.012 * height), cfg.dropMinSec);
    checks.push(drop >= 0
      ? { id: 'noDrop', label: 'Spinta senza discese del bilanciere', status: 'fail', detail: 'Il bilanciere è sceso durante la spinta.', t: [t[drop], t[drop]] }
      : { id: 'noDrop', label: 'Spinta senza discese del bilanciere', status: 'pass', detail: 'Spinta continua.' });

    checks.push(upIdx >= 0 ? { id: 'lockout', label: 'Chiusura a braccia tese', status: 'pass', detail: 'Braccia tese in chiusura.', t: [t[upIdx], t[upIdx]] }
      : { id: 'lockout', label: 'Chiusura a braccia tese', status: t[t.length - 1] - t[bottom] < 1.5 ? 'unknown' : 'fail', detail: t[t.length - 1] - t[bottom] < 1.5 ? 'Il video finisce prima della chiusura.' : 'Non hai chiuso l\'alzata a braccia tese.' });

    // Sedere e piedi: dal secondo di fermo a braccia tese (con l'arco già impostato) fino alla
    // chiusura devono restare giù. Il riferimento è la posizione durante quel fermo, quindi l'arco
    // lombare non conta; conta solo un sollevamento vero, che dura almeno un quinto di secondo.
    const from = descStart >= 0 ? descStart : firstDown, to = upIdx >= 0 ? upIdx : repEnd;
    const span = Math.max(1, Math.round(0.2 / dt));
    const riseOf = y => {
      const base = median(y.slice(Math.max(0, from - Math.round(0.6 / dt)), from + 1));
      if (!Number.isFinite(base)) return null;
      let rise = 0, at = -1;
      for (let i = from; i + span - 1 <= to; i++) {
        let low = -Infinity, ok = true;
        for (let j = i; j < i + span; j++) { if (!Number.isFinite(y[j])) { ok = false; break; } low = Math.max(low, y[j]); }
        if (ok && base - low > rise) { rise = base - low; at = i; }
      }
      return { rise, at };
    };
    // ripresa dalla testa o dai piedi: il bacino è dietro il busto e il modello lo inventa (anca
    // "vista" al 100% ma ginocchia e caviglie a zero, 9284). Senza le gambe non si giudica.
    const butt = b.visibility.H >= 0.5 && b.visibility.K >= 0.3 ? riseOf(hy) : null;
    checks.push(!butt ? { id: 'butt', label: 'Sedere sempre sulla panca', status: 'unknown', detail: 'Non vedo bene il bacino.' }
      : butt.rise > cfg.buttRiseRatio * torso ? { id: 'butt', label: 'Sedere sempre sulla panca', status: 'cmd', detail: 'Sembra che il sedere si alzi dalla panca: controllalo nel video (da qui il punto del bacino non è abbastanza preciso per dare no rep).', t: [t[butt.at], t[butt.at]], value: butt.rise / torso }
        : { id: 'butt', label: 'Sedere sempre sulla panca', status: 'pass', detail: 'Il sedere resta sulla panca.', value: butt.rise / torso });
    const feet = (b.visibility.T >= 0.5 || b.visibility.A >= 0.5) ? riseOf(foot) : null;
    checks.push(!feet ? { id: 'feet', label: 'Piedi sempre a terra', status: 'unknown', detail: 'Non vedo bene i piedi.' }
      : feet.rise > cfg.feetRiseRatio * torso ? { id: 'feet', label: 'Piedi sempre a terra', status: 'cmd', detail: 'Sembra che un piede si alzi: controllalo nel video (da qui il punto del piede non è abbastanza preciso per dare no rep).', t: [t[feet.at], t[feet.at]], value: feet.rise / torso }
        : { id: 'feet', label: 'Piedi sempre a terra', status: 'pass', detail: 'I piedi restano a terra.', value: feet.rise / torso });
    return { checks, warnings, key };
  });

  return assemble('panca', b, judged, [], {
    path: { a: 'W', label: 'Traiettoria bilanciere' },
    trail: 'W',
    focus: {
      // la cosa che conta in panca: il fermo al petto
      point: i => W[i] || null,
      label: i => {
        const p = pauses.find(q => t[i] >= q.a - 0.45 && t[i] <= q.b + 0.45);
        if (!p) return null;
        return p.dur >= cfg.holdSec - cfg.holdToleranceSec ? [`FERMO AL PETTO ${fmt(p.dur)} s`, false] : p.dur < 0.25 ? ['NESSUN FERMO AL PETTO', 'cmd'] : [`FERMO AL PETTO SOLO ${fmt(p.dur)} s`, 'cmd'];
      },
    },
    dropText: 'IL BILANCIERE SCENDE',
  });
}

// ── STACCO ─────────────────────────────────────────────────────────────
// Partenza libera · nessuna discesa del bilanciere · chiusura a gambe tese con la spalla
// dietro il bilanciere. (Il "giù" non si giudica.)
export function analyzeDeadlift(frames, width, height, cfg = DEADLIFT) {
  const b = prepare(frames, width, height, 'stacco', ['S', 'W', 'H', 'K', 'A']);
  if (b.error) return b.error;
  const { t, series: { S, W, H, K, T, Hl }, body, knee, hip } = b;
  const bar = b.y(W);
  const hasData = t.map((_, i) => !!(S[i] && W[i] && H[i] && K[i]));
  const floor = pct(bar, 0.92), top = pct(bar, 0.08);
  if (!(floor - top > cfg.minRangeRatio * body)) return unclear('Non ho visto uno stacco: il bilanciere non sale abbastanza. Controlla di aver caricato il video giusto.', 'stacco');
  const lockKnee = Math.min(cfg.lockKneeDeg, pct(knee, 0.9) - cfg.lockRelDeg);
  const lockHip = Math.min(cfg.lockHipDeg, pct(hip, 0.9) - cfg.lockRelDeg);
  // la chiusura si misura tra il primo e l'ultimo momento con le mani al bilanciere a terra: prima e
  // dopo (si arriva, si va via) le mani lungo i fianchi senza bilanciere stanno più in alto
  const near = t.map((_, i) => bar[i] > floor - cfg.liftRatio * body);
  const f1 = near.indexOf(true), f2 = near.lastIndexOf(true);
  const inSet = f2 - f1 >= 10 ? bar.map((v, i) => (i >= f1 && i <= f2 ? v : NaN)) : bar;
  const lockTop = Math.max(top, pct(inSet, 0.08));
  const locked = t.map((_, i) => knee[i] >= lockKnee && hip[i] >= lockHip && bar[i] <= lockTop + cfg.topRatio * body);
  const firstData = hasData.indexOf(true);
  // Per lo stacco la ripetizione va da terra alla chiusura: "giù" = bilanciere vicino a terra.
  const onFloor = t.map((_, i) => bar[i] > floor - cfg.liftRatio * body);
  // Bilanciere seguito nell'immagine (app.js, plates.js trackBar): si contano le tirate sul disco, che è
  // il bilanciere vero (le mani il modello le vede male: 6139 e n03 contavano 1 e 3 tirate su 5 e 9).
  // Tirata = il disco sale da terra (almeno il 10% del corpo) e ci torna, salita vista davvero.
  if (frames.barTracked) {
    const rs = countReps(t, bar.map(y => -y / body), { minAmp: 0.1, maxGap: 1 }).map(r => {
      let lk = -1, seenLegs = false;
      for (let i = r.fd; i <= r.end; i++) { if (Number.isFinite(knee[i]) && Number.isFinite(hip[i])) seenLegs = true; if (locked[i]) { lk = i; break; } }
      if (lk < 0 && !seenLegs) lk = r.bottom; // gambe non viste: la chiusura non si giudica
      // la tirata parte dall'ultimo istante con il bilanciere a terra prima di salire
      const low = -bar[r.desc] / body;
      let ls = r.desc;
      for (let i = r.bottom; i >= r.desc; i--) if (Number.isFinite(bar[i]) && -bar[i] / body <= low + 0.15 * r.amp) { ls = i; break; }
      // una tirata vera si vede passare per le altezze intermedie (almeno 2 fotogrammi tra il 20% e l'80%
      // della salita); un salto di colpo è il disco scambiato con un altro cerchio (6139 nel browser)
      let mid = 0;
      for (let i = ls; i <= r.bottom; i++) { const v = -bar[i] / body - low; if (v >= 0.2 * r.amp && v <= 0.8 * r.amp) mid++; }
      return { ls, lk, seen: r.desc > 0, mid };
    }).filter(r => r.mid >= 2);
    return judgeDeadlift(rs);
  }
  const reps = [];
  let from = firstData;
  while (from >= 0 && from < t.length) {
    let ls = firstFrom(bar, from, i => bar[i] < floor - cfg.liftRatio * body);
    if (ls < 0) break;
    const lk = firstFrom(locked, ls, i => locked[i]);
    // La tirata parte dall'ultimo istante in cui il bilanciere è a terra: i movimenti delle mani
    // mentre ci si prepara (o un bilanciere che si stacca e si riappoggia) non sono "discese".
    for (let i = (lk >= 0 ? lk : t.length - 1); i > ls; i--) if (onFloor[i]) { ls = i + 1; break; }
    let seen = 0; const stopAt = lk >= 0 ? lk : t.length - 1;
    for (let i = ls; i <= stopAt; i++) if (hasData[i]) seen++;
    // falso allarme (persona che esce dall'inquadratura, video senza nessuno): si ignora
    if (seen < Math.max(3, 0.5 * (stopAt - ls + 1))) { if (lk < 0) break; from = lk + 1; continue; }
    reps.push({ ls, lk, seen: ls > from + 1 || (from > firstData) });
    if (lk < 0) break;
    const back = firstFrom(onFloor, lk, i => onFloor[i]);
    if (back < 0) break;
    from = back;
  }
  // il disco seguito nell'immagine non è salito (app.js): non era una tirata
  if (frames.skipReps) for (let k = reps.length - 1; k >= 0; k--) if (frames.skipReps.some(s => Math.abs(s - t[reps[k].ls]) < 0.05)) reps.splice(k, 1);
  // Prima e dopo la serie (si arriva al bilanciere, lo si lascia e si va via) le mani salgono e
  // scendono come in una tirata, ma il bilanciere resta a terra: non sono ripetizioni.
  // - prima: "tirata" che parte prima che le mani siano mai state al bilanciere a terra
  // - dopo: l'ultima, con un appoggio a terra brevissimo prima, e poi la persona si allontana
  if (reps.length > 1) {
    const floorFirst = onFloor.indexOf(true);
    if (floorFirst >= 0 && reps[0].ls <= floorFirst) reps.shift();
  }
  if (reps.length > 1) {
    const r = reps[reps.length - 1];
    let f0 = r.ls - 1; while (f0 > 0 && onFloor[f0 - 1]) f0--;
    const shortTouch = t[r.ls] - t[Math.max(0, f0)] < 0.6;
    const hx = H.map(p => p?.x), endX = r.lk >= 0 ? hx[r.lk] : NaN;
    let away = false;
    if (r.lk >= 0) for (let i = r.lk; i < t.length && t[i] - t[r.lk] <= 2; i++) if (Number.isFinite(hx[i]) && Number.isFinite(endX) && Math.abs(hx[i] - endX) > 0.3 * body) away = true;
    if (shortTouch && away) reps.pop();
  }
  return judgeDeadlift(reps);

  function judgeDeadlift(reps) {
    if (!reps.length) return unclear('Non ho visto uno stacco: il bilanciere non si stacca da terra.', 'stacco');
    const toes = median(t.map((_, i) => T[i] && Hl[i] ? T[i].x - Hl[i].x : NaN));

    const aheads = [];
    const judged = reps.map(({ ls: liftStart, lk: lockIdx, seen: startSeen }, k) => {
      const checks = [], warnings = [];
      const drop = reversal(t, bar, liftStart, lockIdx >= 0 ? lockIdx : t.length - 1, cfg.dropRatio * body, cfg.dropMinSec);
      checks.push(drop >= 0
        ? { id: 'noDrop', label: 'Tirata senza discese del bilanciere', status: 'fail', detail: 'Il bilanciere è sceso durante la tirata.', t: [t[drop], t[drop]] }
        : { id: 'noDrop', label: 'Tirata senza discese del bilanciere', status: startSeen ? 'pass' : 'unknown', detail: startSeen ? 'Tirata continua.' : 'Il video inizia con il bilanciere già staccato da terra.' });

      if (lockIdx < 0) {
        let peak = liftStart; for (let i = liftStart; i < t.length; i++) if (bar[i] < bar[peak]) peak = i;
        const short = t[t.length - 1] - t[peak] < 0.6;
        checks.push({ id: 'lockout', label: 'Chiusura a gambe e anche tese', status: short ? 'unknown' : 'fail', detail: short ? 'Il video finisce prima della chiusura.' : 'Chiusura incompleta: ginocchia o anche non distese.' });
      } else checks.push({ id: 'lockout', label: 'Chiusura a gambe e anche tese', status: 'pass', detail: 'Ginocchia e anche distese.', t: [t[lockIdx], t[lockIdx]] });

      let ahead = NaN;
      if (lockIdx >= 0) {
        const facing = Number.isFinite(toes) && Math.abs(toes) > 2 ? Math.sign(toes)
          : Math.sign(median(t.slice(liftStart, liftStart + 6).map((_, j) => K[liftStart + j] && H[liftStart + j] ? K[liftStart + j].x - H[liftStart + j].x : NaN)) || 1);
        const vals = [];
        for (let i = lockIdx; i < t.length && t[i] - t[lockIdx] <= 0.6; i++) if (S[i] && W[i]) vals.push((S[i].x - W[i].x) * facing);
        ahead = median(vals);
      }
      aheads.push(ahead);
      if (b.frontal) checks.push({ id: 'shoulder', label: 'Spalla dietro il bilanciere', status: 'unknown', detail: 'Da davanti non si vede se la spalla è dietro il bilanciere: per questo controllo riprendi di lato.' });
      else if (!Number.isFinite(ahead)) checks.push({ id: 'shoulder', label: 'Spalla dietro il bilanciere', status: 'unknown', detail: 'In chiusura non vedo bene spalla e bilanciere.' });
      else checks.push(ahead > cfg.shoulderTolRatio * body
        ? { id: 'shoulder', label: 'Spalla dietro il bilanciere', status: 'fail', detail: 'In chiusura la spalla resta davanti al bilanciere.', t: [t[lockIdx], t[lockIdx]] }
        : { id: 'shoulder', label: 'Spalla dietro il bilanciere', status: 'pass', detail: 'In chiusura la spalla è dietro il bilanciere.', t: [t[lockIdx], t[lockIdx]] });

      // comando «giù»: in chiusura si resta fermi finché il giudice non lo dà. Se il bilanciere riparte
      // verso terra quasi subito: valida, ma in arancione (occhio ai comandi)
      if (lockIdx >= 0) {
        const lockY = Math.min(...bar.slice(lockIdx, lockIdx + 3).filter(Number.isFinite));
        const goes = firstFrom(bar, lockIdx, i => bar[i] > lockY + 0.06 * body);
        if (goes >= 0) {
          const hold = t[goes] - t[lockIdx];
          checks.push(hold >= 0.4
            ? { id: 'downCmd', label: 'Fermo in chiusura (comando «giù»)', status: 'pass', detail: `Fermo di ${fmt(hold)} s in chiusura.`, t: [t[lockIdx], t[goes]] }
            : { id: 'downCmd', label: 'Fermo in chiusura (comando «giù»)', status: 'cmd', detail: `Riabbassi subito (${fmt(hold)} s): in gara resta fermo finché il giudice non dà il comando «giù».`, t: [t[lockIdx], t[goes]] });
        }
      }
      // chiusa ma il video finisce prima che il bilanciere torni a terra: valida, con una nota
      if (lockIdx >= 0 && firstFrom(onFloor, lockIdx, i => onFloor[i]) < 0) warnings.push('Il video finisce prima che riporti il bilanciere a terra: non l\'ho potuto vedere, ma l\'alzata è già completa.');
      return { checks, warnings, key: { start: t[liftStart], focus: lockIdx >= 0 ? t[lockIdx] : t[liftStart], end: lockIdx >= 0 ? t[lockIdx] : null } };
    });

    return assemble('stacco', b, judged, [], {
      path: { a: 'W', label: 'Traiettoria bilanciere' },
      trail: 'W',
      focus: {
        a: 'S', b: 'H',
        vline: i => W[i] ? W[i].x : null, // linea verticale del bilanciere
        label: () => { const a = aheads.find(Number.isFinite); return !Number.isFinite(a) ? null : a > cfg.shoulderTolRatio * body ? ['SPALLA DAVANTI AL BILANCIERE', true] : ['SPALLA DIETRO IL BILANCIERE', false]; },
      },
      dropText: 'IL BILANCIERE SCENDE',
    });
  }
}

// ── TRAZIONI ───────────────────────────────────────────────────────────
// Niente kip di spalla · gambe fluide, senza scatti · mento sopra la sbarra · ritorno a braccia
// tese. (Start e giù non si giudicano.)
// Appeso o no si capisce dalla geometria del braccio, non dal resto del video: appeso a braccia
// tese la spalla sta sotto la mano di circa un braccio. Così non disturbano i momenti in piedi
// prima di saltare alla sbarra, o le ripetizioni in serie.
function hangPhases(b, cfg, allowAbove = false) {
  const { t, arm, elbow } = b;
  const sy = b.y(b.series.S), wy = b.y(b.series.W);
  const rel = t.map((_, i) => sy[i] - wy[i]); // quanto la spalla è sotto la mano
  const hangElb = Math.min(cfg.hangElbowDeg, pct(elbow, 0.9) - cfg.hangRelDeg);
  const low = t.map((_, i) => rel[i] >= 0.72 * arm);                // tornato giù
  const hang = t.map((_, i) => low[i] && elbow[i] >= hangElb);       // giù e a braccia tese
  const pulled = i => rel[i] < 0.55 * arm && (allowAbove || rel[i] > -0.3 * arm);
  const hasData = t.map((_, i) => !!(b.series.S[i] && b.series.E[i] && b.series.W[i]));
  // nel muscle up la transizione è velocissima e il gomito piegato si vede poco: basta che le spalle
  // arrivino all'altezza delle mani
  const real = allowAbove
    ? ({ fd, end }) => { while (end > fd && !b.present[end]) end--; let seen = 0, high = false; for (let i = fd; i <= end; i++) { if (b.present[i]) seen++; if (rel[i] < 0.2 * arm) high = true; } return seen >= Math.max(3, 0.7 * (end - fd + 1)) && high; }
    : bentArms(b, hasData);
  const grip = median(wy.filter((_, i) => hang[i])); // le mani sulla sbarra
  const onBar = ({ bottom }) => !Number.isFinite(grip) || handsOn(t, i => Number.isFinite(wy[i]) ? Math.abs(wy[i] - grip) <= 0.3 * arm : null, bottom);
  // mani ferme in presa solo a trazioni (nel muscle up i polsi ruotano sopra la sbarra)
  // Ripetizioni: le spalle salgono verso le mani e tornano giù (in braccia). Si parte appesi (mani sopra
  // le spalle) e nel punto più alto le mani sono ancora sulla sbarra: così non contano i momenti in
  // piedi, il salto alla sbarra o la discesa a fine serie.
  // Muscle up: sopra la sbarra = spalle sopra le mani E anca all'altezza della sbarra (veri: anca tra
  // -0,1 e 0,3 braccia dalla sbarra; in piedi a terra con le mani lungo i fianchi le spalle sono "sopra le
  // mani" ma l'anca sta 2-4 braccia più in basso, n21, 7636). Il punto chiave è il più alto tra questi.
  const hy = b.y(b.series.H);
  const topOf = r => {
    let best = -1;
    for (let i = r.fd; i <= r.end; i++) {
      if (!(rel[i] <= -0.1 * arm)) continue;
      if (Number.isFinite(grip) && Number.isFinite(hy[i]) && hy[i] - grip > 1.2 * arm) continue;
      if (best < 0 || rel[i] < rel[best]) best = i;
    }
    return best;
  };
  const reps = countReps(t, rel.map(r => -r / arm), { minAmp: 0.35 }).filter(r => {
    let seen = 0; for (let i = r.fd; i <= r.end; i++) if (b.present[i]) seen++;
    if (!(seen >= Math.max(3, 0.6 * (r.end - r.fd + 1)))) return false;
    // appeso alla partenza (il punto più vicino visto, entro mezzo secondo)
    let r0 = NaN;
    for (let d = 0; !Number.isFinite(r0) && d < t.length; d++) for (const i of [r.desc - d, r.desc + d]) if (Number.isFinite(rel[i]) && Math.abs(t[i] - t[r.desc]) <= 0.5) { r0 = rel[i]; break; }
    if (!(r0 >= 0.3 * arm)) return false;
    // mani sulla sbarra: a trazioni nel punto più alto; nel muscle up alla partenza (sopra la sbarra i
    // polsi ruotano e il modello li vede male)
    if (!allowAbove) return onBar(r);
    return onBar({ bottom: r.desc }) && topOf(r) >= 0;
  }).map(r => allowAbove ? { ...r, bottom: topOf(r) } : r);
  if (!allowAbove) reps.splice(0, reps.length, ...dropLastIfHandsLeave(b, reps));
  return { sy, hang, low, reps };
}

function kipCheck(b, cfg, hang, pullStart, sy) {
  const { t, arm } = b;
  const holdIdx = lastBefore(pullStart, i => hang[i]);
  if (holdIdx < 0) return { id: 'kip', label: 'Niente kip di spalla', status: 'unknown', detail: 'Non vedo la partenza da appeso.' };
  const ref = median(sy.slice(Math.max(0, holdIdx - Math.round(0.5 / b.dt)), holdIdx + 1));
  let dip = 0, at = -1;
  for (let i = holdIdx; i <= pullStart; i++) if (t[pullStart] - t[i] <= cfg.kipWindowSec && sy[i] - ref > dip) { dip = sy[i] - ref; at = i; }
  return dip > cfg.kipRatio * arm
    ? { id: 'kip', label: 'Niente kip di spalla', status: 'fail', detail: 'Kip di spalla: le spalle scendono e risalgono per prendere slancio.', t: [t[at], t[at]] }
    : { id: 'kip', label: 'Niente kip di spalla', status: 'pass', detail: 'Partenza pulita, senza slancio.' };
}

// Traiettoria a corpo libero o zavorrato: un solo pulsante, "Traiettoria dischi". Si parte dai
// piedi; se nell'immagine si trova il disco appeso alla cintura (app.js, plates.js) si segue lui.
function feet(b) {
  const { t, series: { A, T } } = b;
  return { pts: t.map((_, i) => T[i] && A[i] ? { x: (T[i].x + A[i].x) / 2, y: (T[i].y + A[i].y) / 2 } : A[i] || T[i] || null), label: 'Traiettoria dischi' };
}

export function analyzePullup(frames, width, height, cfg = PULLUP) {
  const b = prepare(frames, width, height, 'trazioni', ['S', 'E', 'W']);
  if (b.error) return b.error;
  const { t, series: { S, E, W, H, K, M, N }, arm } = b;
  const hasData = t.map((_, i) => !!(S[i] && E[i] && W[i]));
  const { sy, hang, reps } = hangPhases(b, cfg);
  const nextPull = k => (k + 1 < reps.length ? reps[k + 1].fd : t.length);
  if (!reps.length) return unclear('Non ho visto una trazione: le spalle non salgono abbastanza. Riprendi con la sbarra nell\'inquadratura.', 'trazioni');
  const barY = median(b.y(W)) - cfg.barAboveWristRatio * arm;
  // La sbarra nell'immagine può essere inclinata (telefono più in basso e di lato): passa per le due
  // mani. Il mento si confronta con la sbarra nel punto in cui sta il mento, non con un polso solo.
  const hand = id => {
    const ps = frames.filter(f => f.lm && (f.lm[id]?.visibility ?? 0) > 0.5 && f.lm[id].y < Math.min(f.lm[11].y, f.lm[12].y)).map(f => ({ x: f.lm[id].x * width, y: f.lm[id].y * height }));
    return ps.length >= 5 ? { x: median(ps.map(p => p.x)), y: median(ps.map(p => p.y)) } : null;
  };
  const hl = hand(15), hr = hand(16);
  // La testa sta in mezzo alle mani: il punto della sbarra che conta per il mento è il centro del
  // bilanciere, a metà tra le due mani. Ripresa di tre quarti (sbarra in diagonale) il mento nell'immagine
  // cade vicino alla mano più vicina al telefono, ma la sbarra davanti alla testa è il centro (7640).
  const barAt = () => hl && hr ? (hl.y + hr.y) / 2 - cfg.barAboveWristRatio * arm : barY;
  const chin = t.map((_, i) => M[i] && N[i] ? M[i].y + cfg.chinBelowMouth * Math.max(0, M[i].y - N[i].y) : N[i] ? N[i].y + 0.12 * arm : NaN);
  const thigh = t.map((_, i) => H[i] && K[i] ? deg(Math.atan2(K[i].x - H[i].x, K[i].y - H[i].y)) : NaN);
  const margins = [], guessed = [];

  const judged = reps.map(({ desc: hangStart, fd: pullStart, bottom: topIdx, up: downIdx }, k) => {
    const checks = [], warnings = [];
    checks.push(kipCheck(b, cfg, hang, pullStart, sy));

    if (!(b.visibility.K >= 0.4)) checks.push({ id: 'legs', label: 'Gambe senza scatti', status: 'unknown', detail: 'Non vedo bene le gambe.' });
    else {
      const from = Math.max(0, pullStart - Math.round(0.3 / b.dt));
      const sw = peakRate(t, thigh, from, topIdx), kk = peakRate(t, b.knee, from, topIdx);
      const bad = sw.peak > cfg.legSwingDegPerSec ? sw : kk.peak > cfg.kneeKickDegPerSec ? kk : null;
      checks.push(bad
        ? { id: 'legs', label: 'Gambe senza scatti', status: 'fail', detail: 'Scatto delle gambe che aiuta la tirata.', t: [t[bad.at], t[bad.at]], value: Math.max(sw.peak, kk.peak) }
        : { id: 'legs', label: 'Gambe senza scatti', status: 'pass', detail: 'Gambe ferme o in movimento fluido.', value: Math.max(sw.peak, kk.peak) });
    }

    let best = Infinity, chinIdx = topIdx;
    for (let i = pullStart; i < t.length && (downIdx < 0 || i <= downIdx); i++) if (Math.abs(t[i] - t[topIdx]) <= 0.3 && chin[i] < best) { best = chin[i]; chinIdx = i; }
    const key = { start: hangStart >= 0 ? t[hangStart] : t[pullStart], focus: t[chinIdx], end: downIdx >= 0 ? t[downIdx] : null };
    // Mento non visibile (ripresa da dietro, testa fuori o coperta): si giudica a impressione da
    // quanto le spalle arrivano vicino alle mani. Mento alla sbarra ≈ spalle sotto le mani di circa
    // un quarto di braccio. Valida con nota; no rep solo se le spalle restano chiaramente basse.
    if (b.fromBehind || !Number.isFinite(best)) {
      let rel = Infinity, at = topIdx;
      for (let i = pullStart; i < t.length && (downIdx < 0 || i <= downIdx); i++) {
        if (Math.abs(t[i] - t[topIdx]) > 0.3 || !S[i] || !W[i]) continue;
        const r = (S[i].y - W[i].y) / arm; if (r < rel) { rel = r; at = i; }
      }
      key.focus = t[at];
      guessed.push({ a: t[at] - 0.45, b: t[at] + 0.45, ok: rel <= cfg.chinGuessFailRatio });
      if (!Number.isFinite(rel)) checks.push({ id: 'chin', label: 'Mento sopra la sbarra', status: 'unknown', detail: 'In alto non vedo né la testa né le spalle.' });
      else if (rel <= cfg.chinGuessOkRatio) checks.push({ id: 'chin', label: 'Mento sopra la sbarra', status: 'pass', detail: 'Il mento non si vede bene, ma a impressione supera la sbarra: le spalle arrivano vicino alle mani.', t: [t[at], t[at]] });
      else if (rel <= cfg.chinGuessFailRatio) checks.push({ id: 'chin', label: 'Mento sopra la sbarra', status: 'pass', detail: 'Al limite: il mento non si vede bene e a impressione arriva appena alla sbarra.', t: [t[at], t[at]] });
      else checks.push({ id: 'chin', label: 'Mento sopra la sbarra', status: 'fail', close: rel <= cfg.chinGuessFailRatio + 0.1, detail: 'Il mento non si vede bene, ma le spalle restano lontane dalle mani: a impressione il mento non supera la sbarra.', t: [t[at], t[at]] });
      warnings.push('Il mento non si vede bene nel video (ripresa da dietro o testa coperta): il giudizio sul mento è a impressione. Per un giudizio sicuro riprendi di lato, con la testa nell\'inquadratura.');
    } else {
    const margin = barAt(M[chinIdx]?.x ?? N[chinIdx]?.x) - best; // positivo = mento sopra la sbarra
    // Faccia alla sbarra con la testa all'indietro: il modello mette naso e bocca troppo in basso
    // (visto sui video di Manuel: mento nettamente sopra, punti sulla sbarra). Se la faccia arriva
    // alla sbarra e le spalle vicino alle mani, il mento non si misura bene: valida con nota.
    let rel = Infinity;
    for (let i = pullStart; i < t.length && (downIdx < 0 || i <= downIdx); i++) {
      if (Math.abs(t[i] - t[topIdx]) > 0.3 || !S[i] || !W[i]) continue;
      rel = Math.min(rel, (S[i].y - W[i].y) / arm);
    }
    // Telefono molto più in basso della sbarra (7640): il mento, dietro la sbarra, sembra più basso di
    // quanto è. Conta la geometria del corpo: spalle arrivate vicino alle mani come nelle trazioni valide
    // (0,25-0,41 braccia nei video di Manuel) e faccia vicino alla sbarra.
    const nose = N[chinIdx] ? (barAt(N[chinIdx].x) - N[chinIdx].y) / arm : -Infinity;
    const faceAtBar = (nose >= -0.12 && margin > -0.25 * arm && rel <= cfg.chinGuessOkRatio) || (nose >= -0.35 && margin > -0.4 * arm && rel <= cfg.chinGuessOkRatio + 0.02);
    margins.push(margin);
    if (faceAtBar && margin < cfg.chinMarginRatio * arm) guessed.push({ a: t[chinIdx] - 0.45, b: t[chinIdx] + 0.45, ok: true });
    checks.push(margin >= cfg.chinMarginRatio * arm
      ? { id: 'chin', label: 'Mento sopra la sbarra', status: 'pass', detail: margin < 0.04 * arm ? 'Al limite: il mento arriva appena sopra la sbarra.' : 'Il mento supera la sbarra.', t: [t[chinIdx], t[chinIdx]], value: margin / arm }
      : faceAtBar
        ? { id: 'chin', label: 'Mento sopra la sbarra', status: 'pass', detail: 'La faccia arriva alla sbarra con la testa all\'indietro: da questa ripresa il mento non si misura bene, a impressione la supera.', t: [t[chinIdx], t[chinIdx]], value: margin / arm }
        : { id: 'chin', label: 'Mento sopra la sbarra', status: 'fail', close: margin > -0.04 * arm, detail: 'Il mento non supera la sbarra.', t: [t[chinIdx], t[chinIdx]], value: margin / arm });
    if (margin >= 0 && margin < 0.04 * arm) warnings.push('Mento al limite: un giudice severo potrebbe darla no rep.');
    if (faceAtBar && margin < cfg.chinMarginRatio * arm) warnings.push('Con la testa all\'indietro il mento non si misura bene: l\'ho giudicato a impressione. Per un giudizio sicuro riprendi di lato, con il telefono all\'altezza della sbarra.');
    }

    // giù a braccia tese: tra il ritorno in basso e la tirata successiva
    const ext = downIdx < 0 ? -1 : firstFrom(hang, downIdx, i => hang[i] && i < nextPull(k));
    const L = 'Ritorno a braccia tese';
    if (downIdx < 0 || (ext < 0 && !hasData.slice(downIdx, nextPull(k)).some(Boolean))) {
      const short = t[t.length - 1] - t[topIdx] < 1.5;
      checks.push({ id: 'lockout', label: L, status: short ? 'unknown' : 'fail', detail: short ? 'Il video finisce prima del ritorno a braccia tese.' : 'Non sei tornato giù a braccia tese.' });
    } else if (ext < 0) {
      checks.push({ id: 'lockout', label: L, status: 'fail', detail: 'Sei tornato giù ma senza distendere del tutto le braccia.', t: [t[downIdx], t[downIdx]] });
    } else checks.push({ id: 'lockout', label: L, status: 'pass', detail: 'Ritorno giù a braccia tese.', t: [t[ext], t[ext]] });
    return { checks, warnings, key };
  });

  return assemble('trazioni', b, judged, [], {
    path: feet(b),
    trail: 'S',
    focus: {
      a: 'M', b: 'N', hline: () => barY, point: i => Number.isFinite(chin[i]) && M[i] ? { x: M[i].x, y: chin[i] } : null,
      label: i => {
        const g = guessed.find(q => t[i] >= q.a && t[i] <= q.b);
        if (g) return g.ok ? ['MENTO SOPRA (A IMPRESSIONE)', false] : ['MENTO SOTTO (A IMPRESSIONE)', true];
        if (b.fromBehind) return null;
        const m = barAt(M[i]?.x ?? N[i]?.x) - chin[i]; return !Number.isFinite(m) ? null : m >= cfg.chinMarginRatio * arm ? ['MENTO SOPRA LA SBARRA', false] : ['MENTO SOTTO LA SBARRA', true];
      },
    },
  });
}

// ── DIP ────────────────────────────────────────────────────────────────
// In basso la spalla scende sotto il gomito · salita senza discese · chiusura a braccia tese.
// (Start e giù non si giudicano.)
export function analyzeDip(frames, width, height, cfg = DIP) {
  const b = prepare(frames, width, height, 'dip', ['S', 'E', 'W']);
  if (b.error) return b.error;
  const { t, series: { S, E, W }, arm, elbow } = b;
  const sy = b.y(S);
  const hasData = t.map((_, i) => !!(S[i] && E[i] && W[i]));
  const top = pct(sy, 0.08);
  const lockElb = Math.min(cfg.lockElbowDeg, pct(elbow, 0.9) - cfg.lockRelDeg);
  // gomito teso e spalle in alto (col gomito ben teso basta tornare vicino alla cima: n05 a 176° e 0,11 braccia)
  const locked = t.map((_, i) => elbow[i] >= lockElb && sy[i] <= top + (elbow[i] >= lockElb + 10 ? 2 : 1) * cfg.topRatio * arm);
  const wy = b.y(W), grip = median(wy.filter((_, i) => locked[i])); // le mani sulle parallele
  const onBars = ({ bottom }) => !Number.isFinite(grip) || handsOn(t, i => Number.isFinite(wy[i]) ? Math.abs(wy[i] - grip) <= 0.3 * arm : null, bottom);
  // Ripetizioni: le spalle scendono rispetto alle mani e tornano su (in braccia). Misurate rispetto
  // alle mani, così il telefono in mano non conta.
  const reps = countReps(t, t.map((_, i) => S[i] && W[i] ? (S[i].y - W[i].y) / arm : NaN), { minAmp: 0.25 }).filter(r => {
    let seen = 0; for (let i = r.fd; i <= r.end; i++) if (b.present[i]) seen++;
    if (!(seen >= Math.max(3, 0.6 * (r.end - r.fd + 1)))) return false;
    // nel dip le mani stanno ferme sulle parallele e si muovono le spalle (polsi ≤ 0,11 braccia, spalle
    // 0,3-0,5 nei video veri). Se i polsi si muovono più delle spalle è un'altra cosa: salire sulle
    // parallele (n05), sistemarsi la cintura in piedi (n06)
    const z = r.up >= 0 ? r.up : r.end;
    const range = P => { const ys = []; for (let i = r.fd; i <= z; i++) if (P[i]) ys.push(P[i].y); ys.sort((x, y) => x - y); return ys.length >= 3 ? (ys[Math.floor(ys.length * 0.9)] - ys[Math.floor(ys.length * 0.1)]) / arm : NaN; };
    const wr = range(W), sr = range(S);
    return !(wr > 0.25 && wr > 1.2 * sr);
  }).map(r => {
    let up = -1, seenElb = false;
    for (let i = r.bottom; i <= r.end; i++) { if (Number.isFinite(elbow[i])) seenElb = true; if (locked[i]) { up = i; break; } }
    if (up < 0 && r.up >= 0 && !seenElb) up = r.up;
    return { ...r, up };
  });
  reps.splice(0, reps.length, ...dropLastIfHandsLeave(b, reps));
  if (!reps.length) return unclear('Non ho visto un dip: le spalle non scendono abbastanza. Riprendi con le parallele nell\'inquadratura.', 'dip');
  // spalla rispetto al gomito: di lato l'angolo del braccio; da davanti il braccio va indietro
  // e conta solo il dislivello spalla-gomito, rapportato alla lunghezza del braccio
  const upper = pct(t.map((_, i) => S[i] && E[i] ? dist(S[i], E[i]) : NaN), 0.9);
  const ang = t.map((_, i) => !S[i] || !E[i] ? NaN : b.frontal
    ? deg(Math.asin(Math.max(-1, Math.min(1, (S[i].y - E[i].y) / upper))))
    : deg(Math.atan2(S[i].y - E[i].y, Math.abs(S[i].x - E[i].x))));

  const judged = reps.map(({ desc: descStart, fd: firstDown, bottom, up: upIdx, end: repEnd }, k) => {
    const checks = [], warnings = [];
    let depth = -Infinity, depthIdx = bottom;
    for (let i = firstDown; i <= repEnd; i++) if (Math.abs(t[i] - t[bottom]) <= 0.3 && ang[i] > depth) { depth = ang[i]; depthIdx = i; }
    const key = { start: descStart >= 0 ? t[descStart] : t[firstDown], focus: t[depthIdx], end: upIdx >= 0 ? t[upIdx] : null };
    if (!Number.isFinite(depth)) return { unclear: 'In basso non vedo bene spalla e gomito. Riprendi esattamente di lato.', checks, warnings, key };
    const over = depth - cfg.depthMinDeg;
    if (over >= 0) {
      checks.push({ id: 'depth', label: 'Spalla sotto il gomito', status: 'pass', detail: over < cfg.depthBorderlineDeg ? 'Al limite: la spalla arriva appena all\'altezza del gomito.' : 'La spalla scende sotto il gomito.', t: [t[depthIdx], t[depthIdx]], value: depth });
      if (over < cfg.depthBorderlineDeg) warnings.push('Profondità al limite: un giudice severo potrebbe darla no rep.');
    } else checks.push({ id: 'depth', label: 'Spalla sotto il gomito', status: 'fail', close: -over < cfg.depthBorderlineDeg, detail: 'Dip alto: la spalla resta sopra il gomito.', t: [t[depthIdx], t[depthIdx]], value: depth });

    const drop = reversal(t, sy, bottom, repEnd, cfg.dropRatio * arm, cfg.dropMinSec);
    checks.push(drop >= 0
      ? { id: 'noDrop', label: 'Salita senza discese', status: 'fail', detail: 'Durante la salita sei sceso di nuovo.', t: [t[drop], t[drop]] }
      : { id: 'noDrop', label: 'Salita senza discese', status: 'pass', detail: 'Salita continua.' });

    checks.push(upIdx >= 0 ? { id: 'lockout', label: 'Chiusura a braccia tese', status: 'pass', detail: 'Braccia tese in chiusura.', t: [t[upIdx], t[upIdx]] }
      : { id: 'lockout', label: 'Chiusura a braccia tese', status: t[t.length - 1] - t[bottom] < 1.2 ? 'unknown' : 'fail', detail: t[t.length - 1] - t[bottom] < 1.2 ? 'Il video finisce prima della chiusura.' : 'Non hai chiuso a braccia tese.' });
    return { checks, warnings, key };
  });

  return assemble('dip', b, judged, [], {
    path: feet(b),
    trail: 'S',
    focus: {
      a: 'S', b: 'E',
      ref: i => !S[i] || !E[i] ? null : b.frontal ? E[i].y + Math.sin(cfg.depthMinDeg * Math.PI / 180) * upper : E[i].y - Math.tan(cfg.depthMinDeg * Math.PI / 180) * Math.abs(S[i].x - E[i].x),
      label: i => { const o = ang[i] - cfg.depthMinDeg; return !Number.isFinite(o) ? null : o >= cfg.depthBorderlineDeg ? ['PROFONDITÀ OK', false] : o >= 0 ? ['PROFONDITÀ AL LIMITE', false] : ['SPALLA SOPRA IL GOMITO', true]; },
    },
    dropText: 'SCENDI DI NUOVO',
  });
}

// ── MUSCLE UP ──────────────────────────────────────────────────────────
// Niente kip di spalla · anca fluida, nessuno scatto · ginocchio sempre teso (5° di tolleranza) ·
// sopra la sbarra a braccia tese. (Start e giù non si giudicano.)
export function analyzeMuscleUp(frames, width, height, cfg = MUSCLEUP) {
  const b = prepare(frames, width, height, 'muscleup', ['S', 'E', 'W']);
  if (b.error) return b.error;
  const { t, series: { S, E, W }, arm, elbow, knee, hip } = b;
  const hasData = t.map((_, i) => !!(S[i] && E[i] && W[i]));
  const { sy, hang, reps: pulls } = hangPhases(b, cfg, true);
  if (!pulls.length) return unclear('Non ho visto un muscle up: le spalle non salgono abbastanza. Riprendi con la sbarra nell\'inquadratura.', 'muscleup');
  const wy = b.y(W);
  const barY = median(wy.filter((_, i) => hang[i])) || median(wy); // la sbarra: dove stanno le mani da appeso
  const topElb = Math.min(cfg.topElbowDeg, pct(elbow, 0.9) - cfg.topRelDeg);
  // sopra la sbarra = spalle sopra le mani (che sono sulla sbarra) e braccia tese
  const aboveTight = t.map((_, i) => sy[i] < wy[i] - cfg.aboveBarRatio * arm && elbow[i] >= topElb);
  // In cima, col busto in avanti e le mani che ruotano sulla sbarra, il modello sbaglia spesso il
  // gomito (9501: braccia quasi tese, misurate a 80-100°). Spalle ben sopra le mani per almeno due
  // fotogrammi = sopra la sbarra lo stesso.
  const high = t.map((_, i) => sy[i] < wy[i] - cfg.highAboveRatio * arm);
  const lockedTop = t.map((_, i) => aboveTight[i] || (high[i] && (high[i - 1] || high[i + 1])));
  // Spalle sopra la sbarra ma braccia non distese (Manuel, 4 dic, 7638: in allenamento non le stende
  // per non stressare il gomito): valida in arancione, "in gara stendile".
  // (rispetto alla sbarra vera, non al polso: nell'oscillazione il modello a volte mette i polsi giù)
  const ov = i => sy[i] < barY - cfg.aboveBarRatio * arm && sy[i] < wy[i] - cfg.aboveBarRatio * arm;
  const over = t.map((_, i) => ov(i) && (ov(i - 1) || ov(i + 1)));
  // In appoggio sopra la sbarra l'anca arriva vicino alle mani (veri: 0,1-0,2 braccia sotto). Sporgersi
  // sopra la sbarra con lo slancio e ricadere lascia l'anca lontana (9398, 3ª: 0,4): non è sopra.
  const hy = b.y(b.series.H);
  const support = i => !Number.isFinite(hy[i]) || !Number.isFinite(wy[i]) || hy[i] - wy[i] <= cfg.supportHipRatio * arm;
  const above = t.map((_, i) => (lockedTop[i] || over[i]) && support(i));
  // Durante la transizione le braccia possono distendersi un attimo: non è una nuova ripetizione.
  // Una tirata che non arriva sopra la sbarra si unisce a quella che segue subito dopo.
  for (let k = 0; k < pulls.length - 1;) {
    const p = pulls[k], q = pulls[k + 1];
    const reached = above.slice(p.fd, p.end + 1).some(Boolean);
    if (!reached && t[q.fd] - t[p.end] < 1.0) { pulls.splice(k, 2, { ...p, end: q.end, up: q.up }); } else k++;
  }

  const judged = pulls.map(({ desc: hangStart, fd: pullStart, up, end }, k) => {
    const checks = [], warnings = [];
    const topIdx = firstFrom(above, pullStart, i => above[i] && i <= end);
    const lockIdx = firstFrom(lockedTop, pullStart, i => lockedTop[i] && i <= end);
    checks.push(kipCheck(b, cfg, hang, pullStart, sy));

    // ginocchio e anca si guardano fino alla chiusura sopra (braccia tese), o fino in cima
    let stop = lockIdx >= 0 ? lockIdx : end;
    if (lockIdx < 0 && topIdx >= 0) { stop = topIdx; while (stop < end && above[stop + 1]) stop++; }
    if (!(b.visibility.K >= 0.4 && b.visibility.A >= 0.3)) checks.push({ id: 'knee', label: 'Ginocchia tese', status: 'unknown', detail: 'Non vedo bene le gambe.' });
    else {
      const refFrom = hangStart >= 0 ? Math.max(0, hangStart - Math.round(0.6 / b.dt)) : Math.max(0, pullStart - Math.round(0.4 / b.dt));
      const refK = knee.slice(refFrom, pullStart + 1).filter(Number.isFinite);
      const base = median(refK);
      const sd = refK.length > 2 ? Math.sqrt(refK.reduce((a, v) => a + (v - base) ** 2, 0) / refK.length) : 0;
      void sd;
      let minK = Infinity, at = -1;
      // solo dove ginocchio e caviglia si vedono bene: nella transizione veloce il modello li inventa
      // (9501: "ginocchio a 5°" con visibilità 0,3)
      const [kId, aId] = b.side === 'right' ? [26, 28] : [25, 27];
      const seen = i => Math.min(frames[i]?.lm?.[kId]?.visibility ?? 0, frames[i]?.lm?.[aId]?.visibility ?? 0) >= 0.5;
      // e piegato in almeno due fotogrammi (uno solo storto è il modello che sbaglia): il secondo più basso
      const low = []; for (let i = pullStart; i <= stop; i++) if (seen(i) && Number.isFinite(knee[i])) low.push([knee[i], i]);
      low.sort((a, b) => a[0] - b[0]);
      if (low.length) [minK, at] = low[Math.min(1, low.length - 1)];
      const bend = base - minK;
      checks.push(!Number.isFinite(bend) ? { id: 'knee', label: 'Ginocchia tese', status: 'unknown', detail: 'Non vedo bene le gambe.' }
        : bend > cfg.kneeFailDeg ? { id: 'knee', label: 'Ginocchia tese', status: 'fail', detail: `Ginocchio piegato di circa ${fmt(bend, 0)}° durante l'alzata.`, t: [t[at], t[at]], value: bend }
        : bend > cfg.kneeOrangeFromDeg ? { id: 'knee', label: 'Ginocchia tese', status: 'cmd', detail: `Ginocchio un po' piegato (circa ${fmt(bend, 0)}°): un giudice severo può non darla.`, t: [t[at], t[at]], value: bend }
          : { id: 'knee', label: 'Ginocchia tese', status: 'pass', detail: 'Ginocchia tese per tutta l\'alzata.', value: bend });
    }
    // anca: si può flettere (Manuel: "anca si flette il giusto", fino a ~80°): conta il ginocchio. Lo
    // "scatto d'anca" non dà più no rep (9398, 9501).
    if (topIdx < 0) {
      const short = t[t.length - 1] - t[pullStart] < 1.2;
      checks.push({ id: 'top', label: 'Sopra la sbarra a braccia tese', status: short ? 'unknown' : 'fail', detail: short ? 'Il video finisce prima della chiusura.' : 'Non sei arrivato sopra la sbarra a braccia tese.' });
    } else {
      checks.push(lockIdx >= 0
        ? { id: 'top', label: 'Sopra la sbarra a braccia tese', status: 'pass', detail: 'Chiusura sopra la sbarra a braccia tese.', t: [t[lockIdx], t[lockIdx]] }
        : { id: 'top', label: 'Sopra la sbarra a braccia tese', status: 'cmd', detail: 'Sopra la sbarra, ma le braccia non si distendono: in gara stendile.', t: [t[topIdx], t[topIdx]] });
    }
    // arrivato sopra a braccia tese ma il video finisce prima che torni giù: valida, con una nota
    if (topIdx >= 0 && up < 0) warnings.push('Il video finisce prima che torni giù dalla sbarra: non l\'ho potuto vedere, ma l\'alzata è già completa.');
    // fine della ripetizione: quando torna giù dalla sbarra, o l'ultimo fotogramma in cui si vede
    let last = end; while (last > pullStart && !b.present[last]) last--;
    return { checks, warnings, key: { start: hangStart >= 0 ? t[hangStart] : t[pullStart], focus: topIdx >= 0 ? t[topIdx] : t[pullStart], end: up >= 0 ? t[up] : t[last] } };
  });

  return assemble('muscleup', b, judged, [], {
    path: { ...feet(b), bar: () => barY },
    trail: 'S',
    focus: {
      a: 'S', b: 'E', hline: () => barY,
      label: i => !Number.isFinite(sy[i]) ? null : above[i] ? ['SOPRA LA SBARRA', false] : null,
    },
  });
}
