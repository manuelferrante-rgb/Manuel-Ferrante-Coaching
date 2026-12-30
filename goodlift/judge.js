// ¿oodLift — il giudice delle alzate (versione semplice, 12 dic 2026).
// Copyright (C) 2026 Manuel Ferrante Coaching — AGPL-3.0-or-later (vedi LICENSE).
//
// Un punto di riferimento per alzata, misurato con angoli e posizioni del corpo, più la chiusura:
//   squat     anca sotto il ginocchio (femore oltre il parallelo) · gambe tese
//   panca     bilanciere al petto · fermo 0,65 s (se corto: valida arancione) · braccia tese
//   stacco    spalla dietro il bilanciere · gambe tese
//   trazioni  mento sopra la sbarra · ritorno a braccia tese
//   dip       spalla sotto il gomito · braccia tese
//   muscle up sopra la sbarra · braccia tese (se no: valida arancione)
// Tutto il resto è una nota, non un no rep. Ogni ripetizione ha un punteggio da 0 a 100.
// Il conteggio delle ripetizioni (countReps, core.js) è quello provato sui 56 video di Manuel.
// Non dipende dal DOM: si prova anche in Node (tests/verifica/prova.mjs).

import { LM, deg, angleAt, dist, median, buildSeries, fmt, countReps, unclear } from './core.js';
export { LM };

// ── regole (le soglie da toccare sono solo queste) ─────────────────────────
export const RULES = {
  squat: {
    // Il punto "anca" del modello sta più in alto dell'articolazione (~14% del femore): il femore
    // misurato è ~8° più alto del vero (12 dic, 41 ripetizioni con il verdetto di Manuel).
    hipOffsetDeg: 8,
    // con i punti del secondo occhio (RTMPose) l'anca sta ancora più in alto: tarato sui 55 video (21 dic)
    hipOffsetSecondDeg: 16,
    // anca sotto il ginocchio, con 2° di tolleranza per l'errore del modello (alleggerita il 12 dic:
    // sui verdetti di Manuel 35/40 d'accordo, con la soglia severa di prima 33/40)
    depthMinDeg: -2,
    scaleDeg: 15,            // 15° oltre la soglia = profondità piena (punteggio)
  },
  panca: { pauseSec: 0.65, pauseTolSec: 0.08, chestRel: 0.45, lockArm: 0.2 },
  stacco: { dropBody: 0.05, shoulderTol: 0.02, lockKneeDeg: 160, lockHipDeg: 160, lockRelDeg: 12 },
  trazioni: { chinBelowMouth: 1.0, barAboveWrist: 0.06, guessOk: 0.42, noseOk: -0.35 },
  dip: { secondOffsetDeg: 6, depthMinDeg: 2.5, scaleDeg: 10, lockElbowDeg: 155, lockRelDeg: 14 },
  muscleup: { kneeFailDeg: 45, aboveBar: 0.12, highAbove: 0.45, supportHip: 0.3, topElbowDeg: 150, topRelDeg: 15 },
};

const NAMES = { squat: 'Squat', panca: 'Panca', stacco: 'Stacco', trazioni: 'Trazioni', dip: 'Dip', muscleup: 'Muscle up' };
const END = {
  squat: 'gambe tese', stacco: 'gambe e anche tese', panca: 'braccia tese', dip: 'braccia tese',
  trazioni: 'braccia tese in basso', muscleup: 'sopra la sbarra',
};
export const endMessage = lift => `Il video finisce prima della fine dell'alzata: riprendi tutta l'alzata, fino a ${END[lift]}.`;

const TIPS = {
  squat: { key: 'Scendi di più: l\'anca deve andare sotto il ginocchio.', lock: 'In alto distendi del tutto le ginocchia.', limit: 'Profondità al limite: scendi un paio di centimetri in più.' },
  panca: { key: 'Porta il bilanciere fino al petto.', lock: 'Chiudi a braccia tese.', pause: 'Al petto fermati un attimo in più (in gara aspetta il «press»).' },
  stacco: { hitch: 'Tira in modo continuo: il bilanciere non deve mai tornare giù prima della chiusura.', key: 'In chiusura porta le spalle dietro il bilanciere.', lock: 'Chiudi con ginocchia e anche distese.' },
  trazioni: { key: 'Tira più in alto: il mento deve superare la sbarra.', lock: 'Torna giù a braccia tese.', limit: 'Mento al limite: tira ancora qualche centimetro.' },
  dip: { key: 'Scendi di più: la spalla deve andare sotto il gomito.', lock: 'In alto distendi le braccia.', limit: 'Profondità al limite: scendi ancora un po\'.' },
  muscleup: { kip: 'Niente kip: tieni le gambe tese e tira con le braccia.', key: 'Arriva sopra la sbarra con tutto il busto.' },
};

// ── strumenti ─────────────────────────────────────────────────────────────
const pct = (arr, p) => { const s = arr.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
const clamp01 = x => Math.max(0, Math.min(1, x));
const firstFrom = (n, from, cond) => { for (let i = Math.max(0, from); i < n; i++) if (cond(i)) return i; return -1; };
const NOT_SEEN = lift => unclear('Non ti vedo nel video. Riprendi tutto il corpo, con il telefono fermo.', lift);
const seenEnough = (b, r) => { let s = 0; for (let i = r.fd; i <= r.end; i++) if (b.present[i]) s++; return s >= Math.max(3, 0.6 * (r.end - r.fd + 1)); };

function prepare(frames, width, height, lift, need) {
  if (frames.filter(f => f.lm).length < 8) return { error: NOT_SEEN(lift) };
  const b = buildSeries(frames, width, height, 0.3);
  if (!(Math.min(...need.map(k => b.visibility[k])) >= 0.21)) return { error: unclear('Non vedo bene braccia e busto. Riprendi tutto il corpo nell\'inquadratura.', lift) };
  const { S, E, W, H, K, A } = b.series, t = b.t;
  const len = (P, Q) => t.map((_, i) => P[i] && Q[i] ? dist(P[i], Q[i]) : NaN);
  b.arm = median(t.map((_, i) => S[i] && E[i] && W[i] ? dist(S[i], E[i]) + dist(E[i], W[i]) : NaN));
  b.torso = median(len(S, H));
  b.body = median(len(H, A)) * 1.9;
  b.elbow = t.map((_, i) => S[i] && E[i] && W[i] ? angleAt(S[i], E[i], W[i]) : NaN);
  b.knee = t.map((_, i) => H[i] && K[i] && A[i] ? angleAt(H[i], K[i], A[i]) : NaN);
  b.hip = t.map((_, i) => S[i] && H[i] && K[i] ? angleAt(S[i], H[i], K[i]) : NaN);
  b.y = P => t.map((_, i) => P[i]?.y);
  b.present = frames.map(f => !!f.lm);
  // ripresa da davanti o da dietro: le due spalle ben separate (di lato quasi coincidono)
  const spread = median(frames.map(f => { const l = f.lm?.[11], r = f.lm?.[12]; return l && r && l.visibility > 0.6 && r.visibility > 0.6 ? Math.abs(l.x - r.x) * width : NaN; }));
  b.frontal = spread > 0.45 * b.torso;
  const lr = median(frames.map(f => f.lm && f.lm[11].visibility > 0.6 && f.lm[12].visibility > 0.6 ? (f.lm[11].x - f.lm[12].x) * width : NaN));
  b.fromBehind = lr < -0.12 * b.torso;
  return b;
}

// Angolo di un segmento rispetto all'orizzontale (positivo = `a` sotto `b`). Da davanti il segmento
// punta verso il telefono: conta il dislivello verticale rapportato alla sua lunghezza.
const tilt = (a, b, frontal, ref) => frontal
  ? deg(Math.asin(Math.max(-1, Math.min(1, (a.y - b.y) / ref))))
  : deg(Math.atan2(a.y - b.y, Math.abs(a.x - b.x)));

// ── velocità di risalita e RPE stimata ──────────────────────────────────────
// Velocità media della fase concentrica (m/s): corsa del punto che sale (anca, bilanciere, spalle) diviso
// il tempo. I metri si stimano dal corpo: altezza ≈ anca-caviglia × 1,9 ≈ 1,75 m, braccio
// (spalla-gomito-polso) ≈ 0,58 m: per un atleta molto alto o basso la velocità sbaglia del 10-15%.
// RPE dalle relazioni generali velocità ↔ sforzo. RPE 10 = velocità media al massimale nei powerlifter
// (Helms 2017: squat 0,23, panca 0,10, stacco 0,14 m/s); poi circa +0,07-0,08 m/s per ogni punto di RPE
// in meno (Zourdos 2016, Jukić 2020). Trazioni: velocità al massimale ~0,2 m/s (Sánchez-Moreno 2017);
// dip: pochi studi, come la panca un po' più veloce. Indicativa, non una misura: varia da atleta ad atleta.
const BODY_M = 1.75, ARM_M = 0.58;
const RPE_V = { // velocità (m/s) a RPE 10, 9, 8, 7, 6
  squat: [0.23, 0.31, 0.39, 0.47, 0.55], panca: [0.10, 0.17, 0.24, 0.31, 0.38], stacco: [0.14, 0.21, 0.28, 0.35, 0.42],
  trazioni: [0.20, 0.28, 0.36, 0.44, 0.52], dip: [0.16, 0.24, 0.32, 0.40, 0.48],
};
function effort(lift, t, R, r) {
  if (!R.meter || !R.bar || r.score == null || R.frontal) return {}; // da davanti/dai piedi il braccio sembra corto
  const ti = x => { let k = 0; for (let i = 1; i < t.length; i++) if (Math.abs(t[i] - x) < Math.abs(t[k] - x)) k = i; return k; };
  const end = r.lockT ? r.lockT[0] : r.end;
  const [a, z] = R.up === 'after' ? [r.focus, end] : [r.start, r.focus];
  if (!(Number.isFinite(a) && Number.isFinite(z) && z - a > 0.15)) return {};
  let lo = Infinity, hi = -Infinity;
  for (let i = ti(a); i <= ti(z); i++) if (Number.isFinite(R.bar[i])) { lo = Math.min(lo, R.bar[i]); hi = Math.max(hi, R.bar[i]); }
  if (!(hi > lo)) return {};
  // la corsa conta dal 10% al 90% (partenza e arrivo lenti per natura sono tempi morti)
  const dy = hi - lo, y1 = hi - 0.1 * dy, y2 = lo + 0.1 * dy;
  let i1 = -1, i2 = -1;
  for (let i = ti(a); i <= ti(z); i++) { if (i1 < 0 && R.bar[i] <= y1) i1 = i; if (i1 >= 0 && R.bar[i] <= y2) { i2 = i; break; } }
  if (i1 < 0 || i2 <= i1) return {};
  const v = (0.8 * dy / R.meter) / (t[i2] - t[i1]);
  if (!Number.isFinite(v) || v < 0.06 || v > 1.2) return {}; // fuori da ogni alzata vera: misura sbagliata
  const tab = RPE_V[lift];
  if (!tab) return { speed: v };
  let rpe;
  if (v <= tab[0]) rpe = 10; else if (v >= tab[4]) rpe = Math.max(5, 6 - (v - tab[4]) / (tab[4] - tab[3]));
  else for (let k = 0; k < 4; k++) if (v <= tab[k + 1]) { rpe = 10 - k - (v - tab[k]) / (tab[k + 1] - tab[k]); break; }
  return { speed: v, rpe: Math.round(rpe * 2) / 2 };
}

// ── verdetto e punteggio (uguale per tutte le alzate) ──────────────────────
// rep: { start, focus, end (s), key: {ok, value, m (margine, + = bene), scale, label, detail, t},
//        lock: 'ok' | 'fail' | 'cut' | 'na', orange: testo o null, notes: [] }
function score(r) {
  const m = r.key.m / r.key.scale;
  // no rep: 20-60 (più vicino al limite = più alto); valida: 90-100 (più margine = più alto), arancione −5
  if (r.verdict === 'norep') return Math.round(r.key.ok === false ? 20 + 40 * clamp01(1 + m) : r.lock === 'fail' ? 50 : 40);
  let s = r.key.ok == null ? 90 : 90 + 10 * clamp01(m);
  if (r.orange) s -= 5;
  return Math.round(Math.max(85, Math.min(100, s)));
}

function verdictOf(lift, b, reps, globalNotes, replay) {
  if (!reps.length) return null;
  const T = TIPS[lift];
  for (const [k, r] of reps.entries()) {
    r.n = k + 1;
    const keyFail = r.key.ok === false, lockFail = r.lock === 'fail';
    const extraFail = (r.extra || []).find(c => c.status === 'fail');
    if (r.unclear) r.verdict = 'unclear';
    else if (keyFail || lockFail || extraFail) r.verdict = 'norep';
    else if (r.lock === 'cut' && !r.cutOk) { r.verdict = 'unclear'; r.unclear = endMessage(lift); }
    else r.verdict = 'good';
    r.cmd = r.verdict === 'good' && !!r.orange;
    r.close = r.verdict === 'norep' && !lockFail && !extraFail && r.key.m > -0.4 * r.key.scale;
    r.borderline = r.verdict === 'good' && r.key.ok && r.key.m < 0.3 * r.key.scale;
    r.score = r.verdict === 'unclear' ? null : score(r);
    r.reason = r.verdict === 'norep' ? (keyFail ? r.key.detail : extraFail && !lockFail ? extraFail.detail : r.lockDetail) : r.verdict === 'unclear' ? r.unclear : '';
    r.tips = r.verdict === 'norep' ? [r.kip ? T.kip : r.hitch ? T.hitch : keyFail ? T.key : T.lock] : r.cmd ? [r.orangeTip || T.lock] : r.borderline && T.limit ? [T.limit] : [];
    // controlli (per l'elenco sotto il video): il punto che conta e la chiusura
    const L = { squat: 'Chiusura a gambe tese', stacco: 'Chiusura a gambe e anche tese', panca: 'Chiusura a braccia tese', dip: 'Chiusura a braccia tese', trazioni: 'Ritorno a braccia tese' }[lift];
    r.checks = [
      { id: r.key.id, label: r.key.label, status: r.key.ok == null ? 'unknown' : r.key.ok ? 'pass' : 'fail', detail: r.key.detail, t: r.key.t, value: r.key.value, close: r.close },
      ...(r.extra || []),
      r.lock === 'na' ? null : { id: 'lockout', label: L, status: r.lock === 'ok' ? (r.orange && lift === 'muscleup' ? 'cmd' : 'pass') : r.lock === 'cut' ? 'unknown' : 'fail', detail: r.lockDetail, t: r.lockT },
    ].filter(Boolean);
  }
  const judged = reps.filter(r => r.verdict !== 'unclear');
  if (!judged.length) return unclear(reps[0].unclear, lift);
  const verdict = judged.some(r => r.verdict === 'norep') ? 'norep' : 'good';
  const main = reps.find(r => r.verdict === 'norep') || reps.find(r => r.cmd) || judged[0];
  const valid = judged.filter(r => r.verdict === 'good').length;
  const warnings = [...globalNotes, ...new Set(reps.flatMap(r => r.notes || []))];
  for (const r of judged) Object.assign(r, effort(lift, b.t, replay, r));
  // ampiezza del movimento (per riconoscere a metà video una ripetizione vera da un movimento piccolo)
  for (const r of reps) if (replay.bar) {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < b.t.length; i++) if (b.t[i] >= r.start && b.t[i] <= (r.end ?? r.focus) && Number.isFinite(replay.bar[i])) { lo = Math.min(lo, replay.bar[i]); hi = Math.max(hi, replay.bar[i]); }
    if (hi > lo) r.amp = hi - lo;
  }
  const scores = judged.map(r => r.score);
  return {
    lift, name: NAMES[lift], verdict, reps, mainRep: main.n, checks: main.checks, key: main.key, tips: main.tips,
    warnings, side: b.side, missing: judged.filter(r => r.key.ok == null).length,
    command: verdict === 'good' && judged.some(r => r.cmd), borderline: verdict === 'good' && main.borderline,
    close: verdict === 'norep' && main.close,
    score: Math.round(scores.reduce((a, s) => a + s, 0) / scores.length),
    summary: `${valid} ${valid === 1 ? 'valida' : 'valide'} su ${reps.length}`,
    replay: { t: b.t, series: b.series, side: b.side, focusTs: reps.map(r => r.focus), ...replay },
  };
}
const repOut = (t, start, focus, end) => ({ start: t[start], focus: t[focus], end: end >= 0 ? t[end] : null });

// ── SQUAT ───────────────────────────────────────────────────────────────────
// Ginocchio nascosto (rack, dischi): il modello lo mette sullo stinco. Di lato la tibia non si
// accorcia: il ginocchio vero sta sulla linea caviglia → ginocchio, a una tibia dalla caviglia.
export function fixKnees(frames, width, height) {
  const P = (l, k) => ({ x: l[k].x * width, y: l[k].y * height, v: l[k].visibility ?? 0 });
  const q75 = v => { v = v.filter(Number.isFinite).sort((a, b) => a - b); return v.length >= 5 ? v[Math.floor(v.length * 0.75)] : NaN; };
  const lms = frames.filter(f => f.lm).map(f => f.lm);
  const spread = median(lms.map(l => Math.abs(l[23].x - l[24].x) * width));
  const ha = median(lms.map(l => dist(P(l, 23), P(l, 27))));
  if (!(ha > 0) || spread > 0.19 * ha) return frames;
  const ref = [0, 1].map(s => q75(lms.map(l => { const k = P(l, 25 + s), a = P(l, 27 + s); return k.v >= 0.5 && a.v >= 0.5 ? dist(k, a) : NaN; })));
  return frames.map(f => {
    if (!f.lm) return f;
    let lm = null;
    [0, 1].forEach(s => {
      const k = P(f.lm, 25 + s), a = P(f.lm, 27 + s), d = dist(k, a);
      if (!(ref[s] > 0) || a.v < 0.5 || !(d > 0.3 * ref[s]) || d >= 0.85 * ref[s]) return;
      lm = lm || f.lm.map(p => ({ ...p }));
      const r = ref[s] / d;
      lm[25 + s].x = (a.x + (k.x - a.x) * r) / width; lm[25 + s].y = (a.y + (k.y - a.y) * r) / height;
    });
    return lm ? { ...f, lm } : f;
  });
}

export function analyzeSquat(frames, width, height, cfg = RULES.squat) {
  const secondEye = !!frames.secondEye;
  frames = fixKnees(frames, width, height);
  frames.secondEye = secondEye;
  if (frames.filter(f => f.lm).length < 8) return NOT_SEEN('squat');
  const b = buildSeries(frames, width, height, 0.3);
  const { t, dt, series: { H, K, A, W, S }, visibility, hipSpread } = b;
  b.present = frames.map(f => !!f.lm);
  const lenRef = (P, Q) => pct(t.map((_, i) => P[i] && Q[i] ? dist(P[i], Q[i]) : NaN), 0.75);
  const shinRef = lenRef(K, A), thighRef = lenRef(H, K);
  const bodyLen = median(t.map((_, i) => H[i] && A[i] ? dist(H[i], A[i]) * 1.9 : NaN)) || thighRef * 3.8;
  const frontal = hipSpread > 0.15 * bodyLen;
  // di lato tibia e femore non si accorciano: un ginocchio "schiacciato" è un punto sbagliato
  for (let i = 0; i < t.length && !frontal; i++) {
    if (!K[i]) continue;
    const badThigh = H[i] && dist(H[i], K[i]) < 0.45 * thighRef;
    if ((A[i] && dist(K[i], A[i]) < 0.6 * shinRef) || badThigh) { K[i] = null; if (badThigh) H[i] = null; }
  }
  if (!(Math.min(visibility.H, visibility.K) >= 0.21)) return unclear('Non vedo bene anca, ginocchio e caviglia. Riprendi di lato, con tutto il corpo nell\'inquadratura.');
  const knee = t.map((_, i) => H[i] && K[i] && A[i] ? angleAt(H[i], K[i], A[i]) : NaN);
  // Femore: si misura sulla gamba vista meglio (coscia vicina alla sua lunghezza massima)
  const legs = [[LM.L_HIP, LM.L_KNEE], [LM.R_HIP, LM.R_KNEE]];
  const pt = (f, k) => f.lm && (f.lm[k]?.visibility ?? 0) >= 0.3 ? { x: f.lm[k].x * width, y: f.lm[k].y * height } : null;
  const legRef = legs.map(([h, k]) => pct(frames.map(f => { const a = pt(f, h), c = pt(f, k); return a && c ? dist(a, c) : NaN; }), 0.75));
  const bestLeg = frames.map(f => {
    let best = null;
    legs.forEach(([h, k], s) => { const a = pt(f, h), c = pt(f, k); if (!a || !c || !(legRef[s] > 0)) return; const r = dist(a, c) / legRef[s]; if (!best || r > best.r) best = { r, a, c }; });
    return best && best.r >= 0.6 ? deg(Math.atan2(best.a.y - best.c.y, Math.abs(best.a.x - best.c.x))) : NaN;
  });
  // correzione del punto anca: diversa per i due modelli (frames.secondEye = punti del secondo occhio)
  const hipOff = frames.secondEye ? cfg.hipOffsetSecondDeg : cfg.hipOffsetDeg;
  const femur = t.map((_, i) => !H[i] || !K[i] ? NaN
    : (frontal ? tilt(H[i], K[i], true, thighRef) : Number.isFinite(bestLeg[i]) ? bestLeg[i] : tilt(H[i], K[i], false)) + hipOff);
  const hy = t.map((_, i) => H[i]?.y);
  const standKnee = pct(knee, 0.9), standHipY = pct(hy, 0.08);
  const kneeLock = Math.min(158, standKnee - 10);
  const locked = t.map((_, i) => Number.isFinite(knee[i]) ? knee[i] >= kneeLock && hy[i] <= standHipY + 0.135 * bodyLen
    : !Number.isFinite(standKnee) && hy[i] <= standHipY + 0.045 * bodyLen);

  // ripetizioni: anca rispetto alla caviglia, in femori
  const useA = t.filter((_, i) => H[i] && A[i]).length >= 0.6 * t.filter((_, i) => H[i]).length;
  const sig = t.map((_, i) => !H[i] ? NaN : (useA ? (A[i] ? H[i].y - A[i].y : NaN) : H[i].y) / thighRef);
  let reps = countReps(t, sig, { minAmp: 0.5 }).filter(r => seenEnough(b, r)).map(r => {
    let up = -1, seenKnee = false;
    for (let i = r.bottom; i <= r.end; i++) { if (Number.isFinite(knee[i])) seenKnee = true; if (locked[i]) { up = i; break; } }
    if (up < 0 && r.up >= 0 && !seenKnee) up = r.up;
    return { ...r, up };
  });
  // fine serie: l'ultimo piegamento con i polsi alle ginocchia (visti bene) è riposo, non uno squat
  while (reps.length) {
    const r = reps[reps.length - 1];
    let lo = 0, n = 0;
    for (let i = r.fd; i <= r.end; i++) {
      const l = frames[i].lm;
      if (!l || !W[i] || !K[i] || !S?.[i] || Math.max(l[15]?.visibility ?? 0, l[16]?.visibility ?? 0) < 0.9) continue;
      n++; if (Math.abs(W[i].y - K[i].y) < Math.abs(W[i].y - S[i].y)) lo++;
    }
    if (!(n >= 5 && lo >= 0.8 * n)) break;
    reps.pop();
  }
  // un piegamento molto più alto degli altri (prendere o rimettere il bilanciere) non è uno squat
  const deepest = r => { let m = -Infinity; for (let i = r.fd; i <= r.end; i++) if (Number.isFinite(femur[i])) m = Math.max(m, femur[i]); return m; };
  if (reps.length > 1) {
    const d = reps.map(deepest), mid = pct(d, 0.5);
    reps = reps.filter((_, k) => !(d[k] < -25 && d[k] < mid - 20));
  }
  if (!reps.length) return unclear('Non ho visto uno squat: l\'anca non scende e risale. Riprendi di lato, con tutto il corpo nell\'inquadratura.');
  const COVERED = 'Nel punto più basso anca e ginocchio sono coperti (dischi, rack o altre persone). Riprendi esattamente di lato, con il telefono all\'altezza dell\'anca.';

  const out = reps.map(({ desc, fd, bottom, up, end }) => {
    let depth = -Infinity, di = bottom;
    for (const win of [0.25, 0.6]) {
      for (let i = Math.max(0, fd - 2); i <= Math.min(t.length - 1, end + 2); i++) if (Math.abs(t[i] - t[bottom]) <= win && femur[i] > depth) { depth = femur[i]; di = i; }
      if (Number.isFinite(depth)) break;
    }
    const r = { ...repOut(t, desc >= 0 ? desc : fd, di, up), keyIdx: di, notes: [] };
    const hidden = { id: 'depth', label: 'Anca sotto il ginocchio', ok: null, m: 0, scale: 1, detail: COVERED };
    if (!Number.isFinite(depth)) return { ...r, unclear: COVERED, key: hidden, lock: 'na' };
    const m = depth - cfg.depthMinDeg;
    // buca non vista (buco lungo vicino al punto più basso): una profondità "insufficiente" non vale
    if (m < 0) { let run = 0; for (let i = fd; i <= end; i++) { run = Number.isFinite(femur[i]) ? 0 : run + 1; if (run * dt > 0.3) return { ...r, unclear: COVERED, key: hidden, lock: 'na' }; } }
    r.key = {
      id: 'depth', label: 'Anca sotto il ginocchio', ok: m >= 0, value: depth, m, scale: cfg.scaleDeg, t: [t[di], t[di]],
      detail: m >= 0 ? (depth >= 0.5 ? `Femore ${fmt(depth, 0)}° sotto il parallelo: anca sotto il ginocchio.` : 'Femore al parallelo: valida, ma proprio al limite.') : depth >= 0 ? 'Femore sul parallelo: l\'anca non scende sotto il ginocchio.' : `Squat alto: femore ${fmt(-depth, 0)}° sopra il parallelo.`,
    };
    if (up >= 0) Object.assign(r, { lock: 'ok', lockDetail: 'Ginocchia distese in chiusura.', lockT: [t[up], t[up]] });
    else if (t[t.length - 1] - t[bottom] < 1.2) Object.assign(r, { lock: 'cut', lockDetail: 'Il video finisce prima della chiusura.' });
    else Object.assign(r, { lock: 'fail', lockDetail: 'Non hai chiuso l\'alzata: ginocchia non distese.' });
    r.climb = up >= 0 ? t[up] - t[bottom] : null;
    return r;
  });
  const notes = frontal ? ['Ripresa da davanti o da dietro: la profondità si misura lo stesso, ma per la massima precisione riprendi di lato, con il telefono all\'altezza dell\'anca.']
    : hipSpread > 0.09 * bodyLen ? ['La ripresa sembra di tre quarti: per misurare bene la profondità riprendi esattamente di lato.'] : [];
  return verdictOf('squat', b, out, notes, {
    metric: femur, threshold: cfg.depthMinDeg, seg: ['H', 'K'], joint: 'K', bar: hy, barLabel: 'Altezza anca', meter: bodyLen / BODY_M, up: 'after', hipOffsetDeg: hipOff,
    label: i => { const v = femur[i]; return !Number.isFinite(v) ? null : v >= 0.5 ? `FEMORE ${Math.round(v)}° SOTTO` : v >= cfg.depthMinDeg ? 'FEMORE AL PARALLELO' : `FEMORE ${Math.round(-v)}° SOPRA`; },
    metricName: 'Femore', path: { a: 'S', label: 'Traiettoria bilanciere' },
  }) || unclear(COVERED);
}

// ── PANCA ───────────────────────────────────────────────────────────────────
export function analyzeBench(frames, width, height, cfg = RULES.panca) {
  const b = prepare(frames, width, height, 'panca', ['S', 'E', 'W']);
  if (b.error) return b.error;
  // l'atleta è sdraiato (busto orizzontale, o busto cortissimo visto dai piedi/dalla testa). Se la
  // persona vista sta in piedi è lo spotter: "non riesco" → secondo occhio (8776, 8778)
  const lying = [];
  const ly = [], ends = [];
  for (const f of frames) {
    const l = f.lm; if (!l) { lying.push(NaN); continue; }
    const sx = (l[11].x + l[12].x) / 2 * width, sy = (l[11].y + l[12].y) / 2 * height, hx = (l[23].x + l[24].x) / 2 * width, hy = (l[23].y + l[24].y) / 2 * height;
    const v = Math.abs(sx - hx) / (Math.abs(sx - hx) + Math.abs(sy - hy) + 1e-6);
    ly.push(v); lying.push(v);
    ends.push(Math.abs(l[11].x - l[12].x) * width / (Math.hypot(sx - hx, sy - hy) + 1e-6));
  }
  if (ly.length && median(ly) < 0.4 && median(ends) < 0.9) return unclear('Non vedo nessuno sdraiato sulla panca. Riprendi la panca di lato, con tutto il corpo nell\'inquadratura.', 'panca');
  const { t, dt, series: { W }, arm, elbow } = b;
  let bar = b.y(W);
  // polso del lato scelto fuori dall'immagine o coperto (9282): il bilanciere si legge dall'altro
  {
    const ok = (lm, k) => lm && (lm[k]?.visibility ?? 0) >= 0.5 && lm[k].x > 0.01 && lm[k].x < 0.99 && lm[k].y > 0.01 && lm[k].y < 0.99;
    const [mine, other] = b.side === 'right' ? [16, 15] : [15, 16];
    const n = frames.filter(f => f.lm).length || 1;
    const bad = k => frames.filter(f => f.lm && !ok(f.lm, k)).length / n;
    if (bad(mine) > 0.5 && bad(other) < 0.35) bar = frames.map(f => ok(f.lm, other) ? f.lm[other].y * height : NaN);
  }
  // polso che salta per 1-3 fotogrammi e torna dov'era (il modello lo perde un attimo): non è il bilanciere
  // che scende (IMG_0290: un salto di 0,25 braccia contava come 1ª ripetizione mentre sistemava il bilanciere)
  for (let i = 1; i < bar.length; i++) for (let w = 1; w <= 3; w++) {
    const a = bar[i - 1], c = bar[i + w];
    if (!Number.isFinite(a) || !Number.isFinite(c) || Math.abs(a - c) > 0.06 * arm) continue;
    const seg = bar.slice(i, i + w);
    if (seg.every(Number.isFinite) && seg.every(v => Math.abs(v - a) > 0.15 * arm && Math.abs(v - c) > 0.15 * arm)) { for (let k = 0; k < w; k++) bar[i + k] = a + (c - a) * (k + 1) / (w + 1); break; }
  }
  const top = pct(bar, 0.08);
  const locked = t.map((_, i) => bar[i] <= top + cfg.lockArm * arm);
  const tracked = !!frames.barTracked;
  const reps = countReps(t, bar.map(y => y / arm), { minAmp: 0.18 }).filter(r => {
    let seen = 0, gap = 0, last = -1;
    for (let i = r.fd; i <= r.end; i++) if (b.present[i]) { if (last >= 0) gap = Math.max(gap, t[i] - t[last]); last = i; seen++; }
    // l'atleta perso per un attimo al petto ma presente prima e dopo (n07): la ripetizione c'è
    return seen >= Math.max(3, 0.6 * (r.end - r.fd + 1)) || (seen >= 3 && b.present[r.fd] && last >= r.end - 2 && gap <= 1.6);
  }).filter((r, k, all) => {
    // appena sdraiato: le mani che vanno al bilanciere (n24) non sono una ripetizione
    if (k !== 0 || all.length < 2) return true;
    const first = b.present.findIndex(Boolean);
    return !(first >= 0 && t[first] > 1 && t[r.desc] - t[first] < 2 && t[all[1].fd] - t[r.end] > 8);
  }).filter((r, k, all) => {
    // il bilanciere si ferma sul petto: mani che scendono più giù di tutte le altre ripetizioni hanno lasciato
    // il bilanciere (dopo averlo rimesso sui ganci, IMG_0290); vale per l'ultima, con almeno 3 ripetizioni
    if (k !== all.length - 1 || all.length < 3) return true;
    const bottoms = all.slice(0, -1).map(x => bar[x.bottom]).filter(Number.isFinite).sort((a, b) => a - b);
    return !(bottoms.length && bar[r.bottom] > bottoms[bottoms.length - 1] + 0.12 * arm); // più giù di tutte le altre
  }).filter((r, k, all) => {
    // l'ultima mentre ci si tira su a sedere (busto dritto prima e dopo, n24) non conta
    if (k !== all.length - 1) return true;
    const lyAll = median(lying.filter(Number.isFinite));
    if (!(lyAll >= 0.6)) return true;
    const after = [], before = [];
    for (let i = r.bottom; i < t.length && t[i] <= t[r.bottom] + 2; i++) if (Number.isFinite(lying[i])) after.push(lying[i]);
    for (let i = r.bottom; i >= 0 && t[i] >= t[r.bottom] - 1; i--) if (Number.isFinite(lying[i])) before.push(lying[i]);
    if (after.length >= 4 && median(after) < 0.3 * lyAll && before.length >= 3 && median(before) < 0.5 * lyAll) return false;
    // a "braccia tese" si sta già tirando su a sedere: ha lasciato il bilanciere sui ganci e le mani
    // tornano su mentre si alza (IMG_0028, 7ª finta dopo il rack). Sulla panca si chiude sdraiati.
    // (già seduto: busto quasi verticale; serve una serie di almeno 3 per non togliere una ripetizione
    // vera che finisce mentre ci si alza, 9282)
    if (all.length < 3) return true;
    const atEnd = [];
    for (let i = 0; i < t.length; i++) if (Math.abs(t[i] - t[r.end]) <= 0.3 && Number.isFinite(lying[i])) atEnd.push(lying[i]);
    return !(atEnd.length >= 2 && median(atEnd) < 0.2 * lyAll);
  }).map(r => {
    let up = -1, seenElb = false;
    // in alto = dove era il bilanciere a inizio ripetizione (a braccia tese), se la soglia generale è
    // più alta (mani di spotter o di chi si alza che salgono più del bilanciere: IMG_0028)
    const st = [];
    for (let i = r.fd; i >= 0 && t[i] >= t[r.fd] - 0.5; i--) if (Number.isFinite(bar[i])) st.push(bar[i]);
    const ref = Math.max(top, st.length ? median(st) : top);
    for (let i = r.bottom; i <= r.end; i++) { if (Number.isFinite(elbow[i])) seenElb = true; if (locked[i] || bar[i] <= ref + cfg.lockArm * arm) { up = i; break; } }
    if (up < 0 && r.up >= 0 && (!seenElb || tracked)) up = r.up;
    return { ...r, up };
  });
  if (!reps.length) return unclear('Non ho visto una panca completa: il bilanciere non scende al petto e risale. Riprendi tutta l\'alzata, fino alle braccia tese, con il telefono all\'altezza della panca.', 'panca');
  // al petto: il bilanciere scende quanto nelle altre ripetizioni della serie (il petto è lì). Il punto
  // del polso trema di ~0,1-0,3 braccia (12 dic, nessuna panca di Manuel è no rep per la discesa): no rep
  // solo se la discesa è meno del 45% delle altre.
  const ref = reps.length >= 2 ? median(reps.map(r => r.amp)) : reps[0].amp;
  const still = 0.035 * arm;
  const pauses = [];
  const out = reps.map(({ desc, fd, bottom, up, end, amp }) => {
    // fermo: tratto più lungo vicino al punto più basso in cui il bilanciere è fermo
    const near = i => Number.isFinite(bar[i]) && bar[i] >= bar[bottom] - 0.06 * arm;
    let pa = bottom, pb = bottom, lo = bar[bottom], hi = bar[bottom];
    while (pa - 1 > fd && near(pa - 1) && Math.max(hi, bar[pa - 1]) - Math.min(lo, bar[pa - 1]) <= still) { pa--; lo = Math.min(lo, bar[pa]); hi = Math.max(hi, bar[pa]); }
    while (pb + 1 <= end && near(pb + 1) && Math.max(hi, bar[pb + 1]) - Math.min(lo, bar[pb + 1]) <= still) { pb++; lo = Math.min(lo, bar[pb]); hi = Math.max(hi, bar[pb]); }
    const pause = t[pb] - t[pa] + dt;
    pauses.push({ a: t[pa], b: t[pb] + dt, dur: pause });
    const focus = nearestIdx(t, (t[pa] + t[pb]) / 2);
    const r = { ...repOut(t, desc >= 0 ? desc : fd, focus, up), keyIdx: focus, notes: [], pause };
    const m = amp / ref - cfg.chestRel;
    r.key = {
      id: 'chest', label: 'Bilanciere al petto', ok: m >= 0, value: amp / ref, m, scale: 0.4, t: [t[pa], t[pb] + dt],
      detail: m >= 0 ? 'Il bilanciere arriva al petto.' : 'Discesa corta: il bilanciere non arriva al petto.',
    };
    const okPause = pause >= cfg.pauseSec - cfg.pauseTolSec;
    if (!okPause) { r.orange = 'fermo'; r.orangeTip = TIPS.panca.pause; }
    r.extra = [{ id: 'chestHold', label: `Fermo al petto (${fmt(cfg.pauseSec, 2)} s)`, status: okPause ? 'pass' : 'cmd', t: [t[pa], t[pb] + dt],
      detail: okPause ? `Fermo di ${fmt(pause)} s al petto.` : pause < 0.25 ? 'Nessun fermo al petto: in gara aspetta il comando «press».' : `Fermo di solo ${fmt(pause)} s: in gara aspetta il «press».` }];
    if (up >= 0) Object.assign(r, { lock: 'ok', lockDetail: 'Braccia tese in chiusura.', lockT: [t[up], t[up]] });
    else if (t[t.length - 1] - t[bottom] < 1.5) Object.assign(r, { lock: 'cut', lockDetail: 'Il video finisce prima della chiusura.' });
    else Object.assign(r, { lock: 'fail', lockDetail: 'Non hai chiuso l\'alzata a braccia tese.' });
    r.climb = up >= 0 ? t[up] - t[pb] : null;
    return r;
  });
  return verdictOf('panca', b, out, [], {
    pauses, bar, barLabel: 'Altezza bilanciere', frontal: median(ends) >= 0.9, meter: arm / ARM_M, up: 'after', seg: ['E', 'W'], joint: 'E', path: { a: 'W', label: 'Traiettoria bilanciere' },
    label: i => { const p = pauses.find(q => t[i] >= q.a - 0.3 && t[i] <= q.b + 0.3); return p ? `FERMO ${fmt(p.dur)} s` : null; },
  });
}
// traiettoria a corpo libero: i piedi (app.js la sostituisce con il disco, se lo trova nell'immagine)
const feetPath = b => ({ label: 'Traiettoria dischi', pts: b.t.map((_, i) => { const { A, T } = b.series; return T[i] && A[i] ? { x: (T[i].x + A[i].x) / 2, y: (T[i].y + A[i].y) / 2 } : A[i] || T[i] || null; }) });
const nearestIdx = (t, x) => { let k = 0; for (let i = 1; i < t.length; i++) if (Math.abs(t[i] - x) < Math.abs(t[k] - x)) k = i; return k; };

// ── STACCO ──────────────────────────────────────────────────────────────────
export function analyzeDeadlift(frames, width, height, cfg = RULES.stacco) {
  const b = prepare(frames, width, height, 'stacco', ['S', 'W', 'H', 'K', 'A']);
  if (b.error) return b.error;
  const { t, series: { S, W, H, K, T, Hl }, body, knee, hip } = b;
  const n = t.length, bar = b.y(W);
  const floor = pct(bar, 0.92), top = pct(bar, 0.08);
  if (!(floor - top > 0.15 * body)) return unclear('Non ho visto uno stacco: il bilanciere non sale abbastanza. Controlla di aver caricato il video giusto.', 'stacco');
  const lockKnee = Math.min(cfg.lockKneeDeg, pct(knee, 0.9) - cfg.lockRelDeg);
  const lockHip = Math.min(cfg.lockHipDeg, pct(hip, 0.9) - cfg.lockRelDeg);
  // a terra: mani giù; oppure mani coperte dal disco (non si vedono) ma atleta piegato in partenza,
  // anca chiusa: è al bilanciere, che è a terra (prima la 1ª tirata veniva scartata come "mani prima
  // della serie" perché il bilanciere a terra non si vedeva mai)
  // (solo se l'ultima volta che le mani si sono viste erano già giù: mentre si abbassa il bilanciere
  // piegandosi non è ancora a terra, 9383)
  let lastBar = NaN;
  const onFloor = t.map((_, i) => {
    if (Number.isFinite(bar[i])) { lastBar = bar[i]; return bar[i] > floor - 0.06 * body; }
    return hip[i] < 100 && !(lastBar <= floor - 0.15 * body);
  });
  const f1 = onFloor.indexOf(true), f2 = onFloor.lastIndexOf(true);
  const lockTop = Math.max(top, pct(f2 - f1 >= 10 ? bar.map((v, i) => (i >= f1 && i <= f2 ? v : NaN)) : bar, 0.08));
  // chiusa: ginocchia e anche distese con il bilanciere in alto (8% del corpo: in una serie il punto più
  // alto cambia un po' da una tirata all'altra, con il 5% la 2ª dello stacco del 29 dic non chiudeva mai)
  const locked = t.map((_, i) => knee[i] >= lockKnee && hip[i] >= lockHip && bar[i] <= lockTop + 0.08 * body);
  const hasData = t.map((_, i) => !!(S[i] && W[i] && H[i] && K[i]));
  let reps = [];
  if (frames.barTracked) {
    // bilanciere seguito sul disco (app.js, plates.js): tirata = il disco sale da terra e ci torna
    reps = countReps(t, bar.map(y => -y / body), { minAmp: 0.1, maxGap: 1 }).map(r => {
      let lk = -1, seenLegs = false;
      for (let i = r.fd; i <= r.end; i++) { if (Number.isFinite(knee[i]) && Number.isFinite(hip[i])) seenLegs = true; if (locked[i]) { lk = i; break; } }
      if (lk < 0 && !seenLegs) lk = r.bottom;
      const low = -bar[r.desc] / body;
      let ls = r.desc;
      for (let i = r.bottom; i >= r.desc; i--) if (Number.isFinite(bar[i]) && -bar[i] / body <= low + 0.15 * r.amp) { ls = i; break; }
      let mid = 0;
      for (let i = ls; i <= r.bottom; i++) { const v = -bar[i] / body - low; if (v >= 0.2 * r.amp && v <= 0.8 * r.amp) mid++; }
      return { ls, lk, mid };
    }).filter(r => r.mid >= 2);
  } else {
    let from = hasData.indexOf(true);
    while (from >= 0 && from < n) {
      let ls = firstFrom(n, from, i => bar[i] < floor - 0.06 * body);
      if (ls < 0) break;
      const lk = firstFrom(n, ls, i => locked[i]);
      for (let i = (lk >= 0 ? lk : n - 1); i > ls; i--) if (onFloor[i]) { ls = i + 1; break; }
      // atleta visto durante la tirata (spalle, anca, ginocchio: le mani in basso le copre il disco)
      let seen = 0; const stopAt = lk >= 0 ? lk : n - 1;
      for (let i = ls; i <= stopAt; i++) if (S[i] && H[i] && K[i]) seen++;
      if (seen < Math.max(3, 0.5 * (stopAt - ls + 1))) { if (lk < 0) break; from = lk + 1; continue; }
      reps.push({ ls, lk });
      if (lk < 0) break;
      const back = firstFrom(n, lk, i => onFloor[i]);
      if (back < 0) break;
      from = back;
    }
    if (frames.skipReps) reps = reps.filter(r => !frames.skipReps.some(s => Math.abs(s - t[r.ls]) < 0.05));
    // prima e dopo la serie le mani salgono e scendono senza bilanciere: non sono tirate
    if (reps.length > 1 && reps[0].ls <= onFloor.indexOf(true)) reps.shift();
    if (reps.length > 1) {
      const r = reps[reps.length - 1];
      let f0 = r.ls - 1; while (f0 > 0 && onFloor[f0 - 1]) f0--;
      const hx = H.map(p => p?.x), endX = r.lk >= 0 ? hx[r.lk] : NaN;
      let away = false;
      if (r.lk >= 0) for (let i = r.lk; i < n && t[i] - t[r.lk] <= 2; i++) if (Math.abs(hx[i] - endX) > 0.3 * body) away = true;
      if (t[r.ls] - t[Math.max(0, f0)] < 0.6 && away) reps.pop();
    }
  }
  if (!reps.length) return unclear('Non ho visto uno stacco: il bilanciere non si stacca da terra.', 'stacco');
  // verso in cui guarda l'atleta (punta dei piedi), per dire "davanti" e "dietro" al bilanciere
  const toes = median(t.map((_, i) => T[i] && Hl[i] ? T[i].x - Hl[i].x : NaN));
  const aheadOf = i => (S[i] && W[i] ? S[i].x - W[i].x : NaN);
  const dropIn = (from, to) => {
    let lo = Infinity, start = -1;
    // solo dove le mani si vedono: coperte dal disco il modello le mette a caso e "riscende" per finta
    const seenW = i => Math.max(frames[i]?.lm?.[15]?.visibility ?? 0, frames[i]?.lm?.[16]?.visibility ?? 0) >= 0.5;
    for (let i = from; i <= to; i++) {
      if (!Number.isFinite(bar[i]) || !seenW(i)) continue;
      lo = Math.min(lo, bar[i]);
      if (bar[i] - lo > cfg.dropBody * body) { if (start < 0) start = i; if (t[i] - t[start] >= 0.1 - 1e-6) return start; } else start = -1;
    }
    return -1;
  };
  const out = reps.map(({ ls, lk }) => {
    const facing = Number.isFinite(toes) && Math.abs(toes) > 2 ? Math.sign(toes)
      : Math.sign(median(t.slice(ls, ls + 6).map((_, j) => K[ls + j] && H[ls + j] ? K[ls + j].x - H[ls + j].x : NaN)) || 1);
    const r = { ...repOut(t, ls, lk >= 0 ? lk : ls, lk), keyIdx: lk >= 0 ? lk : ls, notes: [], facing };
    let ahead = NaN;
    // spalla rispetto al bilanciere a chiusura completa: nei fotogrammi con il bilanciere in cima (entro
    // il 2% del corpo dal punto più alto, nel secondo dopo la chiusura), non mentre sta ancora salendo
    if (lk >= 0) {
      let peak = Infinity; for (let i = lk; i < n && t[i] - t[lk] <= 1; i++) if (Number.isFinite(bar[i])) peak = Math.min(peak, bar[i]);
      const v = []; for (let i = lk; i < n && t[i] - t[lk] <= 1; i++) if (bar[i] <= peak + 0.02 * body) v.push(aheadOf(i) * facing);
      ahead = median(v);
    }
    const m = (cfg.shoulderTol * body - ahead) / body;
    r.key = b.frontal || !Number.isFinite(ahead)
      ? { id: 'shoulder', label: 'Spalla dietro il bilanciere', ok: null, m: 0, scale: 0.05, detail: b.frontal ? 'Da davanti non si vede se la spalla è dietro il bilanciere: riprendi di lato.' : 'In chiusura non vedo bene spalla e bilanciere.' }
      : { id: 'shoulder', label: 'Spalla dietro il bilanciere', ok: m >= 0, value: -ahead / body, m, scale: 0.05, t: [t[lk], t[lk]],
        detail: m >= 0 ? 'In chiusura la spalla è dietro il bilanciere.' : 'In chiusura la spalla resta davanti al bilanciere.' };
    // bilanciere che riscende durante la tirata (errore grosso, visto per almeno 0,1 s)
    const drop = dropIn(ls, lk >= 0 ? lk : n - 1);
    if (drop >= 0) { r.hitch = true; r.extra = [{ id: 'noDrop', label: 'Tirata continua', status: 'fail', detail: 'Il bilanciere riscende durante la tirata.', t: [t[drop], t[drop]] }]; }
    if (lk >= 0) {
      Object.assign(r, { lock: 'ok', lockDetail: 'Ginocchia e anche distese.', lockT: [t[lk], t[lk]] });
      if (firstFrom(n, lk, i => onFloor[i]) < 0) r.notes.push('Il video finisce prima che riporti il bilanciere a terra: l\'alzata è già completa.');
      r.climb = t[lk] - t[ls];
    } else {
      let peak = ls; for (let i = ls; i < n; i++) if (bar[i] < bar[peak]) peak = i;
      Object.assign(r, t[n - 1] - t[peak] < 0.6 ? { lock: 'cut', lockDetail: 'Il video finisce prima della chiusura.' } : { lock: 'fail', lockDetail: 'Chiusura incompleta: ginocchia o anche non distese.' });
    }
    return r;
  });
  const facing = out[0].facing;
  return verdictOf('stacco', b, out, [], {
    bar, barLabel: 'Altezza bilanciere', meter: body / BODY_M, up: 'before', seg: ['S', 'H'], joint: 'S', path: { a: 'W', label: 'Traiettoria bilanciere' }, vline: 'W',
    // la spalla conta solo in chiusura (bilanciere in alto): in partenza può stare davanti (Manuel)
    label: i => { const a = aheadOf(i) * facing; return !Number.isFinite(a) || !(bar[i] <= lockTop + 0.08 * body) ? null : a > cfg.shoulderTol * body ? 'SPALLA DAVANTI' : 'SPALLA DIETRO'; },
    keyOk: i => { const a = aheadOf(i) * facing; return Number.isFinite(a) && bar[i] <= lockTop + 0.08 * body ? a <= cfg.shoulderTol * body : null; },
  });
}

// ── TRAZIONI e MUSCLE UP: le tirate ─────────────────────────────────────────
// Appeso o no dalla geometria del braccio (spalla sotto la mano di circa un braccio).
function pulls(b, above) {
  const { t, arm, elbow } = b;
  const sy = b.y(b.series.S), wy = b.y(b.series.W), hy = b.y(b.series.H);
  const rel = t.map((_, i) => sy[i] - wy[i]);
  const hangElb = Math.min(150, pct(elbow, 0.9) - 15);
  const hang = t.map((_, i) => rel[i] >= 0.72 * arm && elbow[i] >= hangElb);
  const grip = median(wy.filter((_, i) => hang[i]));
  const onBar = at => {
    if (!Number.isFinite(grip)) return true;
    let good = 0, seen = 0;
    for (let i = 0; i < t.length; i++) { if (Math.abs(t[i] - t[at]) > 0.15 || !Number.isFinite(wy[i])) continue; seen++; if (Math.abs(wy[i] - grip) <= 0.3 * arm) good++; }
    return !seen || 2 * good >= seen;
  };
  // muscle up: sopra la sbarra = spalle sopra le mani e anca vicino alla sbarra (non in piedi a terra)
  const topOf = r => {
    let best = -1;
    for (let i = r.fd; i <= r.end; i++) {
      if (!(rel[i] <= -0.1 * arm)) continue;
      if (Number.isFinite(grip) && Number.isFinite(hy[i]) && hy[i] - grip > 1.2 * arm) continue;
      if (best < 0 || rel[i] < rel[best]) best = i;
    }
    return best;
  };
  let reps = countReps(t, rel.map(r => -r / arm), { minAmp: 0.35 }).filter(r => {
    if (!seenEnough(b, r)) return false;
    let r0 = NaN; // appeso alla partenza (il punto più vicino visto, entro mezzo secondo)
    for (let d = 0; !Number.isFinite(r0) && d < t.length; d++) for (const i of [r.desc - d, r.desc + d]) if (Number.isFinite(rel[i]) && Math.abs(t[i] - t[r.desc]) <= 0.5) { r0 = rel[i]; break; }
    if (!(r0 >= 0.3 * arm)) return false;
    return above ? onBar(r.desc) && topOf(r) >= 0 : onBar(r.bottom);
  }).map(r => above ? { ...r, bottom: topOf(r) } : r);
  // trazioni, fine serie: l'ultima in cui le mani lasciano la sbarra (polsi che si spostano) non conta
  const last = reps[reps.length - 1];
  if (!above && last && Number.isFinite(wy[last.desc])) {
    const to = last.up >= 0 ? last.up : last.end;
    for (let i = last.desc; i <= to; i++) if (Math.abs(wy[i] - wy[last.desc]) > 0.4 * arm) { reps = reps.slice(0, -1); break; }
  }
  return { sy, wy, hy, rel, hang, reps };
}

export function analyzePullup(frames, width, height, cfg = RULES.trazioni) {
  const b = prepare(frames, width, height, 'trazioni', ['S', 'E', 'W']);
  if (b.error) return b.error;
  const { t, series: { S, W, M, N }, arm } = b;
  const { hang, rel, reps } = pulls(b, false);
  if (!reps.length) return unclear('Non ho visto una trazione: le spalle non salgono abbastanza. Riprendi con la sbarra nell\'inquadratura.', 'trazioni');
  // la sbarra: un po' sopra le mani; il mento si confronta con il centro, a metà tra le due mani
  const hand = id => {
    const ps = frames.filter(f => f.lm && (f.lm[id]?.visibility ?? 0) > 0.5 && f.lm[id].y < Math.min(f.lm[11].y, f.lm[12].y)).map(f => ({ x: f.lm[id].x * width, y: f.lm[id].y * height }));
    return ps.length >= 5 ? { x: median(ps.map(p => p.x)), y: median(ps.map(p => p.y)) } : null;
  };
  const hl = hand(15), hr = hand(16);
  const barY = (hl && hr ? (hl.y + hr.y) / 2 : median(b.y(W))) - cfg.barAboveWrist * arm;
  const chin = t.map((_, i) => M[i] && N[i] ? M[i].y + cfg.chinBelowMouth * Math.max(0, M[i].y - N[i].y) : N[i] ? N[i].y + 0.12 * arm : NaN);
  const margin = t.map((_, i) => (barY - chin[i]) / arm); // + = mento sopra la sbarra
  const guessed = [], guessAt = i => guessed.some(([a, c]) => t[i] >= a && t[i] <= c);
  const out = reps.map(({ desc, fd, bottom, up }, k) => {
    const nextPull = k + 1 < reps.length ? reps[k + 1].fd : t.length;
    // in alto: il punto migliore entro 0,3 s dal più alto
    let ci = -1, best = -Infinity, closest = Infinity, ri = bottom;
    for (let i = fd; i < t.length && (up < 0 || i <= up); i++) {
      if (Math.abs(t[i] - t[bottom]) > 0.3) continue;
      if (margin[i] > best) { best = margin[i]; ci = i; }
      if (rel[i] / arm < closest) { closest = rel[i] / arm; ri = i; }
    }
    const at = ci >= 0 ? ci : ri;
    const r = { ...repOut(t, desc >= 0 ? desc : fd, at, up), keyIdx: at, notes: [] };
    // Mento sopra la sbarra. Se il mento non si vede (ripresa da dietro, testa coperta) o la testa va
    // all'indietro (il modello mette naso e bocca sulla sbarra), conta la geometria del corpo: spalle
    // arrivate vicino alle mani (≤ 0,42 braccia) con la faccia alla sbarra.
    const nose = N[at] ? (barY - N[at].y) / arm : NaN;
    const unseen = b.fromBehind || !Number.isFinite(best);
    const body = closest <= cfg.guessOk && (unseen || nose >= cfg.noseOk);
    const ok = (!unseen && best >= 0) || body;
    const m = unseen ? cfg.guessOk - closest : Math.max(best, body ? 0 : -Infinity);
    r.key = {
      id: 'chin', label: 'Mento sopra la sbarra', ok, value: unseen ? -closest : best, m: Number.isFinite(m) ? m : best, scale: 0.15, t: [t[at], t[at]],
      detail: ok ? (unseen || best < 0 ? 'Il mento non si vede bene, ma le spalle arrivano alle mani: a impressione supera la sbarra.' : 'Il mento supera la sbarra.')
        : 'Il mento non supera la sbarra.',
    };
    if (ok && (unseen || best < 0)) guessed.push([t[at] - 0.45, t[at] + 0.45]);
    if (ok && (unseen || best < 0)) r.notes.push('Il mento non si vede bene (ripresa da dietro o testa all\'indietro): l\'ho giudicato dalle spalle. Per un giudizio sicuro riprendi di lato, con il telefono all\'altezza della sbarra.');
    // ritorno a braccia tese prima della tirata dopo
    const ext = up < 0 ? -1 : firstFrom(nextPull, up, i => hang[i]);
    if (up >= 0 && ext >= 0) Object.assign(r, { lock: 'ok', lockDetail: 'Ritorno giù a braccia tese.', lockT: [t[ext], t[ext]] });
    else if (up < 0 && t[t.length - 1] - t[bottom] < 1.5) Object.assign(r, { lock: 'cut', cutOk: true, lockDetail: 'Il video finisce prima del ritorno a braccia tese.' });
    else Object.assign(r, { lock: 'fail', lockDetail: up < 0 ? 'Non sei tornato giù a braccia tese.' : 'Sei tornato giù senza distendere del tutto le braccia.', lockT: up >= 0 ? [t[up], t[up]] : null });
    if (r.lock === 'cut') r.notes.push('Il video finisce prima del ritorno a braccia tese: non l\'ho potuto controllare.');
    r.climb = t[bottom] - t[fd];
    return r;
  });
  return verdictOf('trazioni', b, out, [], {
    bar: b.y(S), barLabel: 'Altezza spalle', meter: arm / ARM_M, up: 'before', seg: ['M', 'N'], joint: 'M', path: feetPath(b), hline: barY,
    point: i => Number.isFinite(chin[i]) && M[i] ? { x: M[i].x, y: chin[i] } : null,
    label: i => guessAt(i) ? 'MENTO SOPRA (DALLE SPALLE)' : !Number.isFinite(margin[i]) || b.fromBehind ? null : margin[i] >= 0 ? 'MENTO SOPRA' : 'MENTO SOTTO',
    keyOk: i => guessAt(i) ? true : Number.isFinite(margin[i]) && !b.fromBehind ? margin[i] >= 0 : null,
  });
}

export function analyzeMuscleUp(frames, width, height, cfg = RULES.muscleup) {
  const b = prepare(frames, width, height, 'muscleup', ['S', 'E', 'W']);
  if (b.error) return b.error;
  const { t, arm, elbow } = b;
  const { sy, wy, hy, hang, reps: ps } = pulls(b, true);
  if (!ps.length) return unclear('Non ho visto un muscle up: le spalle non salgono abbastanza. Riprendi con la sbarra nell\'inquadratura.', 'muscleup');
  const barY = median(wy.filter((_, i) => hang[i])) || median(wy);
  const topElb = Math.min(cfg.topElbowDeg, pct(elbow, 0.9) - cfg.topRelDeg);
  // sopra la sbarra a braccia tese (o spalle molto sopra le mani: in cima il gomito si vede male)
  const tight = t.map((_, i) => sy[i] < wy[i] - cfg.aboveBar * arm && elbow[i] >= topElb);
  const high = t.map((_, i) => sy[i] < wy[i] - cfg.highAbove * arm);
  const lockedTop = t.map((_, i) => tight[i] || (high[i] && (high[i - 1] || high[i + 1])));
  const ov = i => sy[i] < barY - cfg.aboveBar * arm && sy[i] < wy[i] - cfg.aboveBar * arm;
  const over = t.map((_, i) => ov(i) && (ov(i - 1) || ov(i + 1)));
  // in appoggio sopra la sbarra l'anca è vicina alle mani (ricadere con lo slancio la lascia lontana)
  const support = i => !Number.isFinite(hy[i]) || !Number.isFinite(wy[i]) || hy[i] - wy[i] <= cfg.supportHip * arm;
  const above = t.map((_, i) => (lockedTop[i] || over[i]) && support(i));
  // una tirata che non arriva sopra si unisce a quella subito dopo (braccia distese nella transizione)
  for (let k = 0; k < ps.length - 1;) {
    const p = ps[k], q = ps[k + 1];
    if (!above.slice(p.fd, p.end + 1).some(Boolean) && t[q.fd] - t[p.end] < 1.0) ps.splice(k, 2, { ...p, end: q.end, up: q.up }); else k++;
  }
  const hOver = t.map((_, i) => (wy[i] - sy[i]) / arm); // spalle sopra le mani, in braccia
  const [kId, aId] = b.side === 'right' ? [26, 28] : [25, 27];
  const seenLeg = i => Math.min(frames[i]?.lm?.[kId]?.visibility ?? 0, frames[i]?.lm?.[aId]?.visibility ?? 0) >= 0.5;
  const kneeBend = (from, to, desc) => {
    const ref = b.knee.slice(Math.max(0, (desc >= 0 ? desc : from) - Math.round(0.6 / b.dt)), from + 1).filter(Number.isFinite);
    const low = []; for (let i = from; i <= to; i++) if (seenLeg(i) && Number.isFinite(b.knee[i])) low.push(b.knee[i]);
    low.sort((x, y) => x - y);
    return ref.length && low.length >= 2 ? median(ref) - low[1] : NaN;
  };
  const out = ps.map(({ desc, fd, up, end }) => {
    const topIdx = firstFrom(end + 1, fd, i => above[i]);
    const lockIdx = firstFrom(end + 1, fd, i => lockedTop[i]);
    let hi = fd; for (let i = fd; i <= end; i++) if (hOver[i] > (hOver[hi] ?? -Infinity)) hi = i;
    const at = topIdx >= 0 ? (lockIdx >= 0 ? lockIdx : topIdx) : hi;
    let last = end; while (last > fd && !b.present[last]) last--;
    const r = { ...repOut(t, desc >= 0 ? desc : fd, at, up >= 0 ? up : last), keyIdx: at, notes: [] };
    const m = (hOver[at] ?? -1) - cfg.aboveBar;
    const short = topIdx < 0 && t[t.length - 1] - t[fd] < 1.2;
    r.key = {
      id: 'top', label: 'Sopra la sbarra', ok: topIdx >= 0 ? true : short ? null : false, value: hOver[at], m: topIdx >= 0 ? Math.max(m, 0) : Math.min(m, -0.01), scale: 0.3, t: [t[at], t[at]],
      detail: topIdx >= 0 ? 'Passi sopra la sbarra.' : 'Non arrivi sopra la sbarra.',
    };
    if (short) { r.unclear = endMessage('muscleup'); r.lock = 'na'; return r; }
    // braccia tese sopra la sbarra: non si controlla (Manuel, 22 dic: nei muscle up da allenamento non si stendono)
    r.lock = 'na';
    if (topIdx >= 0 && up < 0) r.notes.push('Il video finisce prima che torni giù dalla sbarra: l\'alzata è già completa.');
    // kip evidente: ginocchio piegato di molto rispetto a quando è appeso (solo errori grossi: il
    // modello sbaglia il ginocchio di 20-30° nella transizione; servono 2 fotogrammi visti bene)
    const bend = kneeBend(fd, lockIdx >= 0 ? lockIdx : end, desc);
    if (bend > cfg.kneeFailDeg) {
      r.kip = true;
      r.extra = [{ id: 'kip', label: 'Niente kip', status: 'fail', detail: `Kip: ginocchio piegato di circa ${fmt(bend, 0)}° per prendere slancio.` }];
    }
    r.climb = t[at] - t[fd];
    return r;
  });
  return verdictOf('muscleup', b, out, [], {
    bar: sy, barLabel: 'Altezza spalle', seg: ['S', 'E'], joint: 'S', path: feetPath(b), hline: barY,
    label: i => above[i] ? 'SOPRA LA SBARRA' : null, keyOk: i => above[i] ? true : null,
  });
}

// ── DIP ─────────────────────────────────────────────────────────────────────
export function analyzeDip(frames, width, height, cfg = RULES.dip) {
  const b = prepare(frames, width, height, 'dip', ['S', 'E', 'W']);
  if (b.error) return b.error;
  const { t, series: { S, E, W }, arm, elbow } = b;
  const sy = b.y(S), wy = b.y(W);
  const top = pct(sy, 0.08);
  const lockElb = Math.min(cfg.lockElbowDeg, pct(elbow, 0.9) - cfg.lockRelDeg);
  const locked = t.map((_, i) => elbow[i] >= lockElb && sy[i] <= top + (elbow[i] >= lockElb + 10 ? 0.2 : 0.1) * arm);
  let reps = countReps(t, t.map((_, i) => S[i] && W[i] ? (S[i].y - W[i].y) / arm : NaN), { minAmp: 0.25 }).filter(r => {
    if (!seenEnough(b, r)) return false;
    // nel dip le mani stanno ferme e si muovono le spalle: se i polsi si muovono di più è un'altra
    // cosa (salire sulle parallele n05, sistemarsi la cintura in piedi n06)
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
  // fine serie: l'ultima in cui le mani lasciano le parallele non conta
  const last = reps[reps.length - 1];
  if (last && Number.isFinite(wy[last.desc])) {
    const to = last.up >= 0 ? last.up : last.end;
    for (let i = last.desc; i <= to; i++) if (Math.abs(wy[i] - wy[last.desc]) > 0.4 * arm) { reps = reps.slice(0, -1); break; }
  }
  if (!reps.length) return unclear('Non ho visto un dip: le spalle non scendono abbastanza. Riprendi con le parallele nell\'inquadratura.', 'dip');
  const upper = pct(t.map((_, i) => S[i] && E[i] ? dist(S[i], E[i]) : NaN), 0.9);
  // + = spalla sotto il gomito; con i punti del secondo occhio la spalla sta più in alto (tarato sui 55 video)
  const shOff = frames.secondEye ? cfg.secondOffsetDeg : 0;
  // Gomito: con il braccio molto piegato il modello lo trascina in basso insieme alla spalla (e la spalla
  // non risulta mai sotto). Nel dip l'avambraccio resta quasi verticale: il gomito non sta più in basso del
  // polso meno la lunghezza dell'avambraccio (misurata dove si vede meglio).
  const fore = pct(t.map((_, i) => E[i] && W[i] ? dist(E[i], W[i]) : NaN), 0.75);
  const elb = i => !E[i] ? null : W[i] && Number.isFinite(fore) && E[i].y > W[i].y - 0.92 * fore ? { x: E[i].x, y: W[i].y - 0.92 * fore } : E[i];
  const ang = t.map((_, i) => S[i] && E[i] ? tilt(S[i], elb(i), b.frontal, upper) + shOff : NaN);
  const out = reps.map(({ desc, fd, bottom, up, end }) => {
    let depth = -Infinity, di = bottom;
    for (let i = fd; i <= end; i++) if (Math.abs(t[i] - t[bottom]) <= 0.3 && ang[i] > depth) { depth = ang[i]; di = i; }
    const r = { ...repOut(t, desc >= 0 ? desc : fd, di, up), keyIdx: di, notes: [] };
    if (!Number.isFinite(depth)) return { ...r, unclear: 'In basso non vedo bene spalla e gomito. Riprendi esattamente di lato.', key: { id: 'depth', label: 'Spalla sotto il gomito', ok: null, m: 0, scale: 1, detail: 'In basso non vedo bene spalla e gomito.' }, lock: 'na' };
    const m = depth - cfg.depthMinDeg;
    r.key = {
      id: 'depth', label: 'Spalla sotto il gomito', ok: m >= 0, value: depth, m, scale: cfg.scaleDeg, t: [t[di], t[di]],
      detail: m >= 0 ? 'La spalla scende sotto il gomito.' : 'Dip alto: la spalla resta sopra il gomito.',
    };
    if (up >= 0) Object.assign(r, { lock: 'ok', lockDetail: 'Braccia tese in chiusura.', lockT: [t[up], t[up]] });
    else if (t[t.length - 1] - t[bottom] < 1.2) Object.assign(r, { lock: 'cut', lockDetail: 'Il video finisce prima della chiusura.' });
    else Object.assign(r, { lock: 'fail', lockDetail: 'Non hai chiuso a braccia tese.' });
    r.climb = up >= 0 ? t[up] - t[bottom] : null;
    return r;
  });
  return verdictOf('dip', b, out, [], {
    metric: ang, threshold: cfg.depthMinDeg, seg: ['S', 'E'], joint: 'S', bar: sy, barLabel: 'Altezza spalle', path: feetPath(b), meter: arm / ARM_M, up: 'after',
    label: i => { const v = ang[i]; return !Number.isFinite(v) ? null : v >= cfg.depthMinDeg ? `SPALLA ${Math.round(v)}° SOTTO IL GOMITO` : v >= 0 ? 'SPALLA AL GOMITO' : `SPALLA ${Math.round(-v)}° SOPRA IL GOMITO`; },
  });
}

export const LIFTS = {
  squat: { name: 'Squat', analyze: analyzeSquat },
  panca: { name: 'Panca', analyze: analyzeBench },
  stacco: { name: 'Stacco', analyze: analyzeDeadlift },
  trazioni: { name: 'Trazioni', analyze: analyzePullup },
  dip: { name: 'Dip', analyze: analyzeDip },
  muscleup: { name: 'Muscle up', analyze: analyzeMuscleUp },
};
