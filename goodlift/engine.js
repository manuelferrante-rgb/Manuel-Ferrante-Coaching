// ¿oodLift — motore di giudizio delle alzate.
// Copyright (C) 2026 Manuel Ferrante Coaching — AGPL-3.0-or-later (vedi LICENSE).
//
// Lavora su una sequenza di pose (landmark MediaPipe, coordinate normalizzate 0–1)
// e restituisce il verdetto con i controlli effettuati. Non dipende dal DOM:
// si può testare anche in Node.

import { LM, deg, angleAt, dist, median, buildSeries, hiddenBottom, unclear, countReps, assemble, detectLift, pickPerson } from './core.js';
import { analyzeBench, analyzeDeadlift, analyzePullup, analyzeDip, analyzeMuscleUp } from './lifts.js';
export { LM };

// Soglie dello squat. Sono il punto da tarare con i video reali.
export const SQUAT = {
  lockoutKneeDeg: 158,     // ginocchio "teso" (se il video mostra la persona più dritta di così)
  lockoutRelDeg: 10,       // …oppure entro 10° dalla posizione più dritta vista nel video
  lockoutHipDropRatio: 0.045, // in piedi: anca entro il 4,5% del corpo dalla sua posizione più alta
  squattingKneeDeg: 125,   // sotto quest'angolo sei "in squat" (usato dai comandi vocali live)
  squatDropRatio: 0.12,    // sei "in squat" quando l'anca è scesa del 12% della lunghezza del corpo
  barDropMinSec: 0.15,     // la discesa in salita conta solo se dura almeno così (filtra il rumore, 7650)
  // Profondità, misurata sulla linea anca–ginocchio di MediaPipe: giudizio severo, come in gara.
  depthMinDeg: 1,          // severo: il femore deve rompere il parallelo (anca sotto il ginocchio)
  // Il punto "anca" del modello non è il centro dell'articolazione: sta più in alto, verso il bordo del
  // bacino (~14% del femore). Il femore misurato risulta quindi ~8° più alto del vero. Misurato sui video
  // di Manuel (41 ripetizioni con il suo verdetto, 12 dic): senza correzione 21/41 d'accordo, con 8° 34/41.
  hipOffsetDeg: 8,
  depthBorderlineDeg: 4,   // nei primi 4° oltre la soglia è "al limite"
  barDropRatio: 0.03,      // discesa tollerata in salita (~5 cm su un corpo di 1,7 m: sotto è tremolio del modello)
  minVisibility: 0.3,
};

// Ginocchio nascosto (dal rack, dai dischi, dall'altra gamba): il modello lo "tira" verso la caviglia
// e lo mette sullo stinco, così tibia e femore sembrano più corti e lo squat sembra alto (9448, 9450).
// Di lato la tibia non cambia lunghezza e la direzione dello stinco (caviglia → parte visibile) è
// giusta: il ginocchio vero sta su quella linea, a una tibia di distanza dalla caviglia.
export function fixKnees(frames, width, height) {
  const P = (l, k) => ({ x: l[k].x * width, y: l[k].y * height, v: l[k].visibility ?? 0 });
  const q75 = v => { v = v.filter(Number.isFinite).sort((a, b) => a - b); return v.length >= 5 ? v[Math.floor(v.length * 0.75)] : NaN; };
  const lms = frames.filter(f => f.lm).map(f => f.lm);
  const spread = median(lms.map(l => Math.abs(l[23].x - l[24].x) * width));
  const ha = median(lms.map(l => dist(P(l, 23), P(l, 27))));
  if (!(ha > 0) || spread > 0.1 * 1.9 * ha) return frames;   // solo di lato: di tre quarti la tibia si accorcia davvero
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
    return lm ? { ...f, lm, kneeFixed: true } : f;
  });
}

export function analyzeSquat(frames, width, height, cfg = SQUAT) {
  frames = fixKnees(frames, width, height);
  const valid = frames.filter(f => f.lm);
  if (valid.length < 8) {
    return unclear('Non ti vedo nel video. Riprendi tutto il corpo, di lato, con il telefono fermo.');
  }
  const b = buildSeries(frames, width, height, cfg.minVisibility);
  const { t, dt, series, visibility, hipSpread } = b;
  const { H, K, A, W, S } = series;

  // Punti impossibili: di profilo tibia e femore non si accorciano. Se il modello "schiaccia"
  // il ginocchio sulla caviglia o sull'anca (succede quando i dischi coprono le gambe),
  // quei fotogrammi si buttano e la buca si ricostruisce dal movimento prima e dopo.
  const lenRef = (P, Q) => { const v = t.map((_, i) => P[i] && Q[i] ? dist(P[i], Q[i]) : NaN).filter(Number.isFinite).sort((x, y) => x - y); return v.length ? v[Math.floor(v.length * 0.75)] : NaN; };
  const shinRef = lenRef(K, A), thighRef = lenRef(H, K);
  // Ripresa da davanti o da dietro: le due anche sono ben separate. Si giudica lo stesso.
  const bodyLen0 = median(t.map((_, i) => H[i] && A[i] ? dist(H[i], A[i]) * 1.9 : NaN)) || thighRef * 3.8;
  const frontal = hipSpread > 0.15 * bodyLen0;
  // da davanti il femore in buca punta verso il telefono e sembra corto: è normale, non un errore
  for (let i = 0; i < t.length && !frontal; i++) {
    if (!K[i]) continue;
    const badShin = A[i] && dist(K[i], A[i]) < 0.6 * shinRef;
    const badThigh = H[i] && dist(H[i], K[i]) < 0.45 * thighRef;
    if (badShin || badThigh) { K[i] = null; if (badThigh) H[i] = null; }
  }

  // per la profondità servono anca e ginocchio; la caviglia no (se manca, si fa senza)
  const lowerBodyVis = Math.min(visibility.H, visibility.K);
  if (!(lowerBodyVis >= cfg.minVisibility * 0.7)) {
    return unclear('Non vedo bene anca, ginocchio e caviglia. Riprendi di lato, con tutto il corpo nell\'inquadratura.');
  }

  // Lunghezza del corpo (riferimento per tutte le distanze): anca-caviglia è la misura più stabile,
  // perché nello squat busto e spalle sono spesso coperti dai dischi.
  const bodyLen = median(t.map((_, i) => H[i] && A[i] ? dist(H[i], A[i]) * 1.9 : NaN)) || thighRef * 3.8;
  const kneeAng = t.map((_, i) => H[i] && K[i] && A[i] ? angleAt(H[i], K[i], A[i]) : NaN);
  // Femore rispetto all'orizzontale: positivo = anca sotto il ginocchio.
  // Di lato si misura l'angolo direttamente. Da davanti il femore in buca punta verso il telefono:
  // conta solo quanto l'anca sta sopra o sotto il ginocchio (in verticale si vede da ogni lato),
  // rapportato alla lunghezza del femore (misurata da in piedi).
  // Di lato si usa, fotogramma per fotogramma, la gamba con il femore "intero": il femore non cambia
  // lunghezza, quindi se in un fotogramma una coscia sembra molto più corta del solito il modello l'ha
  // messa male (gamba lontana, coperta dal rack o dai dischi) e si misura sull'altra.
  const legs = [[LM.L_HIP, LM.L_KNEE], [LM.R_HIP, LM.R_KNEE]];
  const pt = (f, k) => f.lm && (f.lm[k]?.visibility ?? 0) >= cfg.minVisibility ? { x: f.lm[k].x * width, y: f.lm[k].y * height } : null;
  const legRef = legs.map(([h, k]) => { const v = frames.map(f => { const a = pt(f, h), b = pt(f, k); return a && b ? dist(a, b) : NaN; }).filter(Number.isFinite).sort((x, y) => x - y); return v.length ? v[Math.floor(v.length * 0.75)] : NaN; });
  const bestLeg = frames.map(f => {
    let best = null;
    legs.forEach(([h, k], s) => { const a = pt(f, h), b = pt(f, k); if (!a || !b || !(legRef[s] > 0)) return; const r = dist(a, b) / legRef[s]; if (!best || r > best.r) best = { r, a, b }; });
    return best && best.r >= 0.6 ? deg(Math.atan2(best.a.y - best.b.y, Math.abs(best.a.x - best.b.x))) : NaN;
  });
  const femur0 = t.map((_, i) => !H[i] || !K[i] ? NaN : frontal
    ? deg(Math.asin(Math.max(-1, Math.min(1, (H[i].y - K[i].y) / thighRef))))
    : Number.isFinite(bestLeg[i]) ? bestLeg[i] : deg(Math.atan2(H[i].y - K[i].y, Math.abs(H[i].x - K[i].x))));
  const femur = femur0.map(f => f + cfg.hipOffsetDeg); // angolo vero del femore (punto anca corretto)
  // Il bilanciere sta sulla schiena e sale e scende con l'anca, che a differenza delle spalle
  // non viene coperta dai dischi. Se l'anca scende durante la salita, è sceso anche il bilanciere.
  const bar = t.map((_, i) => H[i]?.y);

  // "In piedi" è relativo alla persona del video: il modello può sbagliare l'angolo del ginocchio
  // di qualche grado in modo costante, quindi si confronta con la sua posizione più dritta.
  const pct = (arr, p) => { const s = arr.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
  const standKnee = pct(kneeAng, 0.9);
  const standHipY = pct(bar, 0.08);
  const kneeLock = Math.min(cfg.lockoutKneeDeg, standKnee - cfg.lockoutRelDeg);
  // caviglia non vista: in piedi = anca tornata alla sua altezza più alta
  // In piedi = ginocchio disteso e anca vicina alla posizione più alta. Tra una ripetizione e l'altra
  // non ci si rimette sempre alla stessa altezza (piedi spostati, bilanciere che scivola): con il
  // ginocchio disteso basta l'anca entro il triplo della tolleranza.
  const locked = t.map((_, i) => Number.isFinite(kneeAng[i])
    ? kneeAng[i] >= kneeLock && bar[i] <= standHipY + 3 * cfg.lockoutHipDropRatio * bodyLen
    : !Number.isFinite(standKnee) && bar[i] <= standHipY + cfg.lockoutHipDropRatio * bodyLen);
  const hasData = kneeAng.map(Number.isFinite);

  // Ripetizioni: andata e ritorno dell'anca, misurata rispetto alla caviglia (così il telefono in mano
  // non conta) e in lunghezze di femore. Uno squat vero scende di almeno mezzo femore.
  const useA = t.filter((_, i) => H[i] && A[i]).length >= 0.6 * t.filter((_, i) => H[i]).length;
  const sig = t.map((_, i) => !H[i] ? NaN : (useA ? (A[i] ? H[i].y - A[i].y : NaN) : H[i].y) / thighRef);
  let reps = countReps(t, sig, { minAmp: 0.5 }).filter(({ fd, end }) => {
    let seen = 0; for (let i = fd; i <= end; i++) if (frames[i].lm) seen++;
    return seen >= Math.max(3, 0.6 * (end - fd + 1)); // l'atleta c'è davvero
  }).map(r => {
    // chiusura: gambe tese tra il punto più basso e la ripetizione dopo (se le ginocchia si vedono)
    let up = -1, seenKnee = false;
    for (let i = r.bottom; i <= r.end; i++) { if (Number.isFinite(kneeAng[i])) seenKnee = true; if (locked[i]) { up = i; break; } }
    if (up < 0 && r.up >= 0 && !seenKnee) up = r.up; // ginocchia non viste: basta la risalita
    return { ...r, up };
  });
  // Fine serie: con il bilanciere sulla schiena i polsi stanno all'altezza delle spalle. Se nell'ultimo
  // piegamento i polsi, visti con sicurezza in tanti fotogrammi in buca, stanno alle ginocchia, il
  // bilanciere non c'è più: ci si riposa piegati (mani sulle ginocchia). Il modello a volte mette i polsi
  // in basso per un paio di fotogrammi anche con il bilanciere (7648): ne servono almeno 5, quasi tutti giù.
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
  // Geometria: in uno squat il femore arriva vicino al parallelo. Un piegamento in cui resta molto più
  // alto di quello degli altri squat della serie (prendere o rimettere il bilanciere, piegarsi a fine
  // serie) non è uno squat.
  if (reps.length > 1) {
    const deepest = r => { let m = -Infinity; for (let i = r.fd; i <= r.end; i++) if (Number.isFinite(femur[i])) m = Math.max(m, femur[i]); return m; };
    const d = reps.map(deepest), ok = d.filter(Number.isFinite).sort((a, b) => a - b), mid = ok[ok.length >> 1];
    for (let k = reps.length - 1; k >= 0; k--) if (d[k] < -25 && d[k] < mid - 20) reps.splice(k, 1);
  }
  if (!reps.length) {
    // l'anca scende e sale ma le ginocchia "non si piegano": il modello non vede bene le gambe
    const hy = bar.filter(Number.isFinite).sort((a, b) => a - b);
    if (hy.length && hy[Math.floor(0.95 * (hy.length - 1))] - hy[Math.floor(0.05 * (hy.length - 1))] > 0.08 * bodyLen) {
      return unclear('Vedo che scendi e risali, ma dischi, rack o barre di sicurezza coprono anca e ginocchio e non riesco a vedere la profondità. Riprendi un po\' più da lontano, con tutto il corpo (anche la testa) nell\'inquadratura.');
    }
    return unclear('Non ho visto uno squat: le ginocchia non si piegano abbastanza. Controlla di aver caricato il video giusto.');
  }
  const COVERED = 'Nel punto più basso anca e ginocchio sono coperti (dischi, rack o altre persone). Riprendi esattamente di lato, con il telefono all\'altezza dell\'anca.';

  const judged = reps.map(({ desc: descStart, fd: firstDown, bottom, up: upIdx, end: repEnd }) => {
    const checks = [], warnings = [];

    // 1) Profondità: anca sotto il ginocchio.
    let depth = -Infinity, depthIdx = bottom;
    for (const win of [0.25, 0.6]) {
      for (let i = Math.max(0, firstDown - 2); i <= Math.min(t.length - 1, repEnd + 2); i++) {
        if (Math.abs(t[i] - t[bottom]) <= win && Number.isFinite(femur[i]) && femur[i] > depth) { depth = femur[i]; depthIdx = i; }
      }
      if (Number.isFinite(depth)) break;
    }
    // Buca coperta (dischi, rack, altre persone): se manca un pezzo di traiettoria vicino al punto
    // più basso, si ricostruisce dalla dinamica (l'angolo del femore cambia in modo regolare).
    let estimated = false;
    const hidden = hiddenBottom({ t, femur, from: firstDown, to: repEnd });
    if (hidden && (!Number.isFinite(depth) || hidden.femur > depth)) {
      depth = hidden.femur; depthIdx = hidden.idx; estimated = true;
      warnings.push('In buca anca e ginocchio erano coperti: la profondità è ricostruita dal movimento prima e dopo.');
    }
    const key = { start: descStart >= 0 ? t[descStart] : t[firstDown], focus: t[depthIdx], end: upIdx >= 0 ? t[upIdx] : null };
    // Senza la profondità non c'è giudizio possibile: è l'unico controllo che non si può "dare per buono".
    if (!Number.isFinite(depth)) return { unclear: COVERED, checks, warnings, key };
    const over = depth - cfg.depthMinDeg; // gradi oltre la soglia (positivo = abbastanza profondo)
    // Se in buca manca un pezzo lungo che non si è potuto ricostruire, una profondità "insufficiente"
    // misurata più in alto non vuol dire niente: il punto più basso non l'abbiamo visto.
    if (over < 0 && !estimated) {
      let run = 0;
      for (let i = firstDown; i <= repEnd; i++) {
        run = Number.isFinite(femur[i]) ? 0 : run + 1;
        if (run * dt > 0.3) return { unclear: COVERED, checks, warnings, key };
      }
    }
    if (over >= 0) {
      checks.push({
        id: 'depth', label: 'Profondità: anca sotto il ginocchio', status: 'pass',
        detail: over < cfg.depthBorderlineDeg ? 'Al limite: il femore rompe appena il parallelo.' : 'Il femore rompe il parallelo: anca sotto il ginocchio.',
        t: [t[depthIdx], t[depthIdx]], value: depth,
      });
      if (over < cfg.depthBorderlineDeg) warnings.push('Profondità al limite: un giudice severo potrebbe darla no rep.');
    } else {
      checks.push({ id: 'depth', label: 'Profondità: anca sotto il ginocchio', status: 'fail', close: -over < cfg.depthBorderlineDeg, detail: 'Squat alto: il femore non rompe il parallelo, l\'anca non scende sotto il ginocchio.', t: [t[depthIdx], t[depthIdx]], value: depth });
    }

    // 2) Nessuna discesa del bilanciere durante la salita (deve durare almeno barDropMinSec).
    let runMin = Infinity, dropIdx = -1, runStart = -1;
    for (let i = bottom; i <= repEnd && dropIdx < 0; i++) {
      if (!Number.isFinite(bar[i])) continue;
      runMin = Math.min(runMin, bar[i]);
      if (bar[i] - runMin > cfg.barDropRatio * bodyLen) {
        if (runStart < 0) runStart = i;
        if (t[i] - t[runStart] >= cfg.barDropMinSec - 1e-6) dropIdx = runStart;
      } else runStart = -1;
    }
    checks.push(dropIdx >= 0
      ? { id: 'noDrop', label: 'Salita senza discese del bilanciere', status: 'fail', detail: 'Il bilanciere è sceso durante la salita.', t: [t[dropIdx], t[dropIdx]] }
      : { id: 'noDrop', label: 'Salita senza discese del bilanciere', status: 'pass', detail: 'Salita continua.' });

    // 3) Chiusura a gambe tese (il comando "rack" non si giudica: niente fermo richiesto).
    if (upIdx < 0) {
      checks.push(t[t.length - 1] - t[bottom] < 1.2 && H[t.length - 1] && H[t.length - 1].y < H[bottom].y
        ? { id: 'lockout', label: 'Chiusura a gambe tese', status: 'unknown', detail: 'Il video finisce prima della chiusura.' }
        : { id: 'lockout', label: 'Chiusura a gambe tese', status: 'fail', detail: 'Non hai chiuso l\'alzata: ginocchia non distese.' });
    } else {
      checks.push({ id: 'lockout', label: 'Chiusura a gambe tese', status: 'pass', detail: 'Ginocchia distese in chiusura.', t: [t[upIdx], t[upIdx]] });
    }
    return { checks, warnings, key };
  });

  const warnings = [];
  if (frontal) warnings.push('Ripresa da davanti o da dietro: la profondità si misura lo stesso, ma per la massima precisione riprendi di lato, con il telefono all\'altezza dell\'anca.');
  else if (hipSpread > 0.09 * bodyLen) warnings.push('La ripresa sembra di tre quarti: per misurare bene la profondità riprendi esattamente di lato.');
  return assemble('squat', b, judged, warnings, {
    femur, bar, bodyLen,
    path: { a: 'S', label: 'Traiettoria bilanciere' },
    trail: 'H',
    focus: {
      a: 'H', b: 'K',
      // niente linee di riferimento: conta il femore (anca–ginocchio) e il suo angolo col parallelo
      label: i => {
        const f = femur[i], o = f - cfg.depthMinDeg;
        if (!Number.isFinite(f)) return null;
        if (o >= cfg.depthBorderlineDeg) return [`FEMORE ${Math.round(f)}° SOTTO IL PARALLELO`, false];
        if (o >= 0) return [`AL LIMITE: ${Math.max(1, Math.round(f))}° SOTTO IL PARALLELO`, false];
        return f >= 0 ? ['FEMORE SUL PARALLELO', true] : [`FEMORE ${Math.max(1, Math.round(-f))}° SOPRA IL PARALLELO`, true];
      },
    },
    dropText: 'IL BILANCIERE SCENDE',
  });
}

export const LIFTS = {
  squat: { name: 'Squat', analyze: analyzeSquat, ready: true },
  panca: { name: 'Panca', analyze: analyzeBench, ready: true },
  stacco: { name: 'Stacco', analyze: analyzeDeadlift, ready: true },
  trazioni: { name: 'Trazioni', analyze: analyzePullup, ready: true },
  dip: { name: 'Dip', analyze: analyzeDip, ready: true },
  muscleup: { name: 'Muscle up', analyze: analyzeMuscleUp, ready: true },
};

// Riconosce l'alzata: la più probabile dalla postura (detectLift). Se il giudice di quell'alzata non
// trova niente ("non riesco") si prova la seconda candidata, se è comunque plausibile.
export function recognize(frames, width, height) {
  const d = detectLift(frames, width, height);
  // prove forti per la prima (es. squat chiaro): se il suo giudice dice "non riesco" (anca coperta dai
  // dischi) non si passa a un'altra alzata, si lascia "non riesco" così parte il secondo occhio
  const plausible = d.sure ? d.rank.slice(0, 1) : d.rank.filter(([, s], k) => k === 0 || s >= 0.3);
  for (const [lift] of plausible.slice(0, 4)) {
    const r = LIFTS[lift].analyze(pickPerson(frames, lift, width, height), width, height);
    if (r.verdict !== 'unclear') return { ...d, lift, ask: lift === d.lift ? d.ask : null, sure: lift === d.lift && d.sure };
  }
  return d;
}
