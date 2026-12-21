// ¿oodLift — strumenti comuni a tutte le alzate.
// Copyright (C) 2026 Manuel Ferrante Coaching — AGPL-3.0-or-later (vedi LICENSE).
//
// Serie di punti dai landmark MediaPipe, fermi, ricostruzione dei pezzi coperti.
// Non dipende dal DOM: si può testare anche in Node.

export const LM = {
  NOSE: 0, L_EAR: 7, R_EAR: 8,
  L_SHOULDER: 11, R_SHOULDER: 12, L_ELBOW: 13, R_ELBOW: 14, L_WRIST: 15, R_WRIST: 16,
  L_MOUTH: 9, R_MOUTH: 10,
  L_HIP: 23, R_HIP: 24, L_KNEE: 25, R_KNEE: 26, L_ANKLE: 27, R_ANKLE: 28, L_HEEL: 29, R_HEEL: 30, L_FOOT: 31, R_FOOT: 32,
};

export const deg = r => r * 180 / Math.PI;

export function angleAt(a, b, c) {
  const v1x = a.x - b.x, v1y = a.y - b.y, v2x = c.x - b.x, v2y = c.y - b.y;
  const n = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (!n) return NaN;
  return deg(Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / n))));
}

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const median = arr => {
  const s = arr.filter(Number.isFinite).sort((a, b) => a - b);
  if (!s.length) return NaN;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// Riempie i buchi (null) interpolando, se il buco è breve.
export function fillGaps(values, times, maxGapSec = 0.2) {
  const out = values.slice();
  let i = 0;
  while (i < out.length) {
    if (out[i] != null) { i++; continue; }
    let j = i;
    while (j < out.length && out[j] == null) j++;
    const prev = i - 1, next = j;
    if (prev >= 0 && next < out.length && times[next] - times[prev] <= maxGapSec) {
      for (let k = i; k < j; k++) {
        const f = (times[k] - times[prev]) / (times[next] - times[prev]);
        out[k] = { x: out[prev].x + (out[next].x - out[prev].x) * f, y: out[prev].y + (out[next].y - out[prev].y) * f };
      }
    }
    i = j;
  }
  return out;
}

// Media mobile centrata (si può fare perché l'analisi è in differita). La finestra resta
// simmetrica anche ai bordi dei buchi, altrimenti i picchi (la buca) verrebbero schiacciati.
export function smooth(points, halfWin) {
  return points.map((p, i) => {
    if (!p) return null;
    let k = 0;
    while (k < halfWin && points[i - k - 1] && points[i + k + 1]) k++;
    let sx = 0, sy = 0;
    for (let j = i - k; j <= i + k; j++) { sx += points[j].x; sy += points[j].y; }
    return { x: sx / (2 * k + 1), y: sy / (2 * k + 1) };
  });
}

// Converte i frame grezzi in serie di punti (in pixel) per il lato del corpo più visibile.
// Un punto fuori dall'immagine il modello lo inventa (9282: polso fuori dal bordo che "scende"
// mentre il bilanciere sale): non conta.
const inFrame = p => !!p && p.x > -0.02 && p.x < 1.02 && p.y > -0.02 && p.y < 1.02;

export function buildSeries(frames, width, height, minVis) {
  const sides = {
    left: { S: LM.L_SHOULDER, E: LM.L_ELBOW, W: LM.L_WRIST, H: LM.L_HIP, K: LM.L_KNEE, A: LM.L_ANKLE },
    right: { S: LM.R_SHOULDER, E: LM.R_ELBOW, W: LM.R_WRIST, H: LM.R_HIP, K: LM.R_KNEE, A: LM.R_ANKLE },
  };
  // punti in più (non usati per scegliere il lato): naso, bocca, punta e tallone del piede
  const extra = {
    left: { N: LM.NOSE, M: LM.L_MOUTH, T: LM.L_FOOT, Hl: LM.L_HEEL },
    right: { N: LM.NOSE, M: LM.R_MOUTH, T: LM.R_FOOT, Hl: LM.R_HEEL },
  };
  const visSum = side => frames.reduce((acc, f) => {
    if (!f.lm) return acc;
    const ids = Object.values(sides[side]);
    return acc + ids.reduce((a, id) => a + (inFrame(f.lm[id]) ? f.lm[id].visibility ?? 0 : 0), 0) / ids.length;
  }, 0);
  const side = visSum('left') >= visSum('right') ? 'left' : 'right';
  const ids = sides[side];
  const t = frames.map(f => f.t);
  const dt = median(t.slice(1).map((v, i) => v - t[i])) || 1 / 20;
  const halfWin = Math.max(1, Math.round(0.08 / dt));

  const series = {};
  const visibility = {};
  for (const [key, id] of Object.entries({ ...ids, ...extra[side] })) {
    const raw = frames.map(f => {
      const p = f.lm?.[id];
      if (!p || (p.visibility ?? 1) < minVis || !inFrame(p)) return null;
      return { x: p.x * width, y: p.y * height };
    });
    series[key] = smooth(fillGaps(raw, t), halfWin);
    visibility[key] = median(frames.filter(f => f.lm).map(f => f.lm[id]?.visibility ?? 0)); // solo dove c'è l'atleta
  }

  // Quanto è "laterale" la ripresa: di profilo le due anche quasi coincidono. Le spalle no,
  // perché nello squat sono coperte dal bilanciere e il modello le sparpaglia.
  const hipSpread = median(frames.map(f => {
    const l = f.lm?.[LM.L_HIP], r = f.lm?.[LM.R_HIP];
    return l && r && l.visibility > 0.7 && r.visibility > 0.7 ? Math.abs(l.x - r.x) * width : NaN;
  }));
  return { t, dt, side, series, visibility, hipSpread };
}

export const fmt = (n, d = 1) => n.toFixed(d).replace('.', ',');

export function unclear(message, lift = 'squat') {
  return { lift, verdict: 'unclear', checks: [], warnings: [message], key: null, replay: null };
}


// A volte il modello trova la stessa persona due volte (scheletri quasi sovrapposti): si tiene il migliore.
function dedupe(cs) {
  const out = [];
  for (const c of [...cs].sort((a, b) => b.score - a.score)) {
    // stessa persona: quasi nello stesso punto e della stessa grandezza (chi passa davanti è più grande)
    const same = o => Math.hypot(o.cx - c.cx, o.cy - c.cy) < 0.2 * Math.min(o.size, c.size) && Math.max(o.size, c.size) < 1.25 * Math.min(o.size, c.size);
    if (!out.some(same)) out.push(c);
  }
  return out;
}
// Quante persone diverse ci sono in un fotogramma (per decidere se serve cercarne più di una).
export function countPeople(poses, width = 1, height = 1) {
  const cs = poses.map(lm => {
    const pts = [11, 12, 23, 24, 25, 26].map(i => lm[i]).filter(p => (p.visibility ?? 1) > 0.3);
    if (pts.length < 3) return null;
    const xs = pts.map(p => p.x * width), ys = pts.map(p => p.y * height);
    return { score: pts.length, size: Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)),
      cx: xs.reduce((a, v) => a + v, 0) / xs.length, cy: ys.reduce((a, v) => a + v, 0) / ys.length };
  }).filter(Boolean);
  return dedupe(cs).length;
}

// In palestra spesso nell'inquadratura c'è più di una persona (giudici, spotter, chi passa).
// Il modello ne trova fino a 3 per fotogramma; qui si sceglie l'atleta e lo si segue nel tempo.
// L'atleta non è per forza il più grande o il più vicino al telefono (un giudice davanti lo è):
// è quello che fa l'alzata. Si collegano le persone da un fotogramma all'altro in "tracce" e si
// sceglie la traccia che si muove di più su e giù, con la postura giusta (sdraiato in panca,
// appeso con le mani sopra la testa a trazioni e muscle up).
// frames: [{ t, poses: [lm, …] }] → [{ t, lm }]
export function pickPerson(frames, lift, width = 1, height = 1) {
  if (!frames.some(f => f.poses)) return frames;
  const KEY = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
  const info = lm => {
    const vis = KEY.reduce((a, i) => a + (lm[i]?.visibility ?? 0), 0) / KEY.length;
    const pts = KEY.map(i => lm[i]).filter(p => (p.visibility ?? 1) > 0.3);
    if (pts.length < 4) return null;
    const xs = pts.map(p => p.x * width), ys = pts.map(p => p.y * height);
    const size = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const sx = (lm[11].x + lm[12].x) / 2 * width, sy = (lm[11].y + lm[12].y) / 2 * height;
    const hx = (lm[23].x + lm[24].x) / 2 * width, hy = (lm[23].y + lm[24].y) / 2 * height;
    const wy = (lm[15].y + lm[16].y) / 2 * height;
    const lying = Math.abs(sx - hx) / (Math.abs(sx - hx) + Math.abs(sy - hy) + 1e-6); // 1 = busto orizzontale
    // sdraiato visto dai piedi o dalla testa: il busto sembra cortissimo rispetto alle spalle
    const shoulderW = Math.abs(lm[11].x - lm[12].x) * width, torsoLen = Math.hypot(sx - hx, sy - hy);
    const lyingEnd = shoulderW > 1.3 * torsoLen;
    let pose = lift === 'panca' ? (lying > 0.6 || lyingEnd ? 2 : 0.4) : (lying < 0.75 ? 1 : 0.5);
    // appeso alla sbarra (o sopra): mani all'altezza delle spalle o più in alto
    const hanging = (lift === 'trazioni' || lift === 'muscleup') && wy < sy + 0.05 * size;
    if (hanging) pose *= 2.5;
    // il punto che fa l'alzata: le mani in panca e stacco, il busto nelle altre
    const my = lift === 'panca' || lift === 'stacco' ? wy : (sy + hy) / 2;
    const wvis = Math.min(lm[15]?.visibility ?? 0, lm[16]?.visibility ?? 0) >= 0.5 || Math.max(lm[15]?.visibility ?? 0, lm[16]?.visibility ?? 0) >= 0.7;
    return { lm, score: size * vis * pose, size, cx: (sx + hx) / 2, cy: (sy + hy) / 2, my, wy, wvis, hanging, armsUp: wy < sy - 0.15 * size };
  };
  const cands = frames.map(f => dedupe((f.poses || (f.lm ? [f.lm] : [])).map(info).filter(Boolean)));
  // Poster, foto, manichini: il modello li vede come persone, ma sono IDENTICI in tutti i fotogrammi
  // (una persona vera, anche un giudice fermo, muove sempre un po' testa, mani, busto). Se la stessa
  // figura, ferma al pixel, compare in gran parte del video, si scarta (se c'è qualcun altro).
  {
    const all = cands.flat();
    const sig = c => [0, 11, 12, 15, 16, 23, 24].map(k => [c.lm[k].x * width, c.lm[k].y * height]);
    const same = (a, b) => { const A = sig(a), B = sig(b); return A.every(([x, y], k) => Math.hypot(x - B[k][0], y - B[k][1]) < 0.06 * Math.min(a.size, b.size)); };
    const withPeople = cands.filter(cs => cs.length).length;
    const ghosts = new Set();
    for (const c of all) {
      if (ghosts.has(c)) continue;
      const twins = all.filter(o => o !== c && same(c, o));
      if (!(twins.length + 1 >= 0.4 * withPeople && twins.length >= 6)) continue;
      // un atleta fermo tra una ripetizione e l'altra è "identico" per tanti fotogrammi, ma negli altri
      // sta lì vicino in un'altra posizione (accosciato, piegato). Il poster invece non c'è e basta.
      const group = new Set([c, ...twins]);
      let occupied = 0, framesWith = 0;
      for (const cs of cands) {
        if (!cs.length || cs.some(o => group.has(o))) continue;
        framesWith++;
        if (cs.some(o => Math.hypot(o.cx - c.cx, o.cy - c.cy) < 0.5 * c.size)) occupied++;
      }
      if (occupied > 0.25 * framesWith && occupied >= 3) continue;
      group.forEach(o => ghosts.add(o));
    }
    if (ghosts.size && ghosts.size < all.length) for (let i = 0; i < cands.length; i++) cands[i] = cands[i].filter(c => !ghosts.has(c));
  }
  // Contesto: a trazioni e muscle up l'atleta ha le mani sulla sbarra, che sta ferma. Dove sta la
  // sbarra lo dicono le mani di chi è appeso; poi conta chi ha le mani lì, anche quando è già
  // sopra la sbarra (muscle up: spalle sopra le mani) e non è più "appeso".
  if (lift === 'trazioni' || lift === 'muscleup') {
    // solo chi ha le mani chiaramente sopra la testa (non un giudice con le mani al petto)
    const hw = cands.flat().filter(c => c.armsUp).map(c => c.wy).sort((a, b) => a - b);
    if (hw.length >= 3) {
      const barY = hw[hw.length >> 1];
      for (const c of cands.flat()) if (!c.hanging && Math.abs(c.wy - barY) < 0.12 * c.size) c.score *= 2.5;
    }
  }
  // tracce: ogni persona si collega a quella più vicina del fotogramma prima (anche con buchi brevi)
  const tracks = [];
  cands.forEach((cs, i) => {
    // coppie persona-traccia dalla più vicina alla più lontana: chi passa davanti all'atleta
    // non gli "ruba" la traccia
    const pairs = [];
    cs.forEach(c => tracks.forEach(tr => {
      if (i - tr.lastI > 12) return;
      // conta anche dove stanno le mani: uno spotter proprio dietro l'atleta ha il busto nello
      // stesso punto, ma le mani da un'altra parte
      // (solo se le mani si vedono bene: coperte dai dischi il modello le "inventa")
      const d = Math.hypot(c.cx - tr.last.cx, c.cy - tr.last.cy) + (c.wvis || tr.last.wvis ? Math.abs(c.wy - tr.last.wy) : 0);
      if (d < 0.6 * tr.last.size) pairs.push({ c, tr, d });
    }));
    pairs.sort((a, b) => a.d - b.d);
    const doneC = new Set(), doneT = new Set();
    for (const { c, tr } of pairs) {
      if (doneC.has(c) || doneT.has(tr)) continue;
      tr.items.set(i, c); tr.next = c; doneC.add(c); doneT.add(tr);
    }
    for (const tr of doneT) { tr.last = tr.next; tr.lastI = i; }
    for (const c of cs) if (!doneC.has(c)) tracks.push({ items: new Map([[i, c]]), last: c, lastI: i });
  });
  if (!tracks.length) return frames.map(f => ({ t: f.t, lm: null }));
  const med = arr => { const v = arr.slice().sort((a, b) => a - b); return v[v.length >> 1]; };
  // L'atleta come catena di pezzi di traccia. Movimenti veloci (muscle up), qualcuno davanti o dietro,
  // il modello che vede l'atleta "doppio" spezzano la traccia. Due pezzi sono la stessa persona se uno
  // prende il testimone dall'altro: comincia poco dopo (entro 1 s) dove l'altro è finito, oppure i due
  // si sovrappongono per un po' stando nello stesso punto (spalle e anca). Tra tutte le catene possibili
  // si sceglie quella che fa di più l'alzata (punteggio: postura, visibilità, movimento su e giù).
  const span = tr => { const ks = [...tr.items.keys()]; return [Math.min(...ks), Math.max(...ks)]; };
  for (const tr of tracks) { [tr.s, tr.e] = span(tr); tr.size = med([...tr.items.values()].map(c => c.size)); }
  const P = (lm, a, b) => [(lm[a].x + lm[b].x) / 2 * width, (lm[a].y + lm[b].y) / 2 * height];
  const body = (c, o) => Math.max(...[[11, 12], [23, 24]].map(([a, b]) => { const p = P(c.lm, a, b), q = P(o.lm, a, b); return Math.hypot(p[0] - q[0], p[1] - q[1]); }));
  const follows = (A, B) => {
    if (!(B.s > A.s && B.e > A.e)) return false;
    const sz = Math.max(A.size, B.size);
    if (B.s > A.e) { // uno dopo l'altro
      const gap = frames[B.s].t - frames[A.e].t, a = A.items.get(A.e), b = B.items.get(B.s);
      const d = Math.hypot(a.cx - b.cx, a.cy - b.cy);
      // entro 1 s poco più in là; fino a 3 s solo se riappare quasi nello stesso punto (l'atleta alla
      // sbarra o al bilanciere non si sposta: il modello l'ha perso per un attimo. Spalle, anca e mani
      // ognuna al suo posto: uno spotter vicino ha il centro nello stesso punto, ma non la stessa posa)
      return gap <= 1 ? d < 0.8 * sz : gap <= 3 && body(a, b) < 0.25 * sz && Math.abs(a.wy - b.wy) < 0.25 * sz;
    }
    // sovrapposti: nello stesso punto per quasi tutta la sovrapposizione
    const both = [...B.items.keys()].filter(k => k <= A.e && A.items.has(k));
    if (!both.length) return false;
    // passaggio di testimone: in qualche fotogramma della sovrapposizione stanno nello stesso punto
    // (spalle e anca), e B non è nata molto prima della fine di A (due persone vicine per tanto tempo no)
    const d = both.map(k => body(A.items.get(k), B.items.get(k)));
    const close = d.filter(x => x < 0.35 * sz).length;
    return close >= Math.max(1, 0.3 * both.length) || d[d.length - 1] < 0.35 * sz; // o il testimone passa alla fine di A
  };
  const value = items => {
    const cs = [...items.values()];
    const ys = cs.map(c => c.my).sort((a, b) => a - b);
    const range = ys[Math.floor(0.95 * (ys.length - 1))] - ys[Math.floor(0.05 * (ys.length - 1))];
    const size = med(cs.map(c => c.size));
    return cs.reduce((a, c) => a + c.score, 0) * (1 + 4 * Math.min(1, range / size));
  };
  const own = tr => [...tr.items.values()].reduce((a, c) => a + c.score, 0);
  // programmazione dinamica: per ogni pezzo, la catena migliore che finisce con lui
  const order = [...tracks].sort((a, b) => a.s - b.s);
  for (const B of order) {
    B.best = own(B); B.prev = null;
    for (const A of order) {
      if (A === B || A.s >= B.s || !follows(A, B)) continue;
      const add = [...B.items].reduce((a, [k, c]) => a + (k > A.e ? c.score : 0), 0);
      if (A.best + add > B.best) { B.best = A.best + add; B.prev = A; }
    }
  }
  const chainOf = B => { const ch = []; for (let x = B; x; x = x.prev) ch.unshift(x); const items = new Map(); for (const x of ch) for (const [k, c] of x.items) if (!items.has(k) || k > (ch[ch.indexOf(x) - 1]?.e ?? -1)) items.set(k, c); return items; };
  let bestItems = null, bestV = -Infinity;
  for (const B of order) { const items = chainOf(B); const v = value(items); if (v > bestV) { bestV = v; bestItems = items; } }
  const best = { items: bestItems };
  // Buchi brevi nella traccia scelta (≤ 0,5 s): il modello vedeva l'atleta, ma il pezzo è finito in
  // un'altra traccia (9503: 6ª trazione persa in alto). Si riprende chi sta dove l'atleta era un
  // attimo prima e dove sarà un attimo dopo.
  const keys = [...best.items.keys()].sort((a, b) => a - b);
  for (let n = 1; n < keys.length; n++) {
    const a = keys[n - 1], z = keys[n];
    if (z - a < 3 || frames[z].t - frames[a].t > 0.5) continue;   // almeno 2 fotogrammi persi di fila
    const A = best.items.get(a), Z = best.items.get(z);
    for (let i = a + 1; i < z; i++) {
      const f = (frames[i].t - frames[a].t) / (frames[z].t - frames[a].t);
      // spalle e anca ognuna al suo posto (non basta il centro: una posa capovolta ha lo stesso centro)
      const P = (lm, j, k) => [(lm[j].x + lm[k].x) / 2 * width, (lm[j].y + lm[k].y) / 2 * height];
      const at = (j, k) => { const p = P(A.lm, j, k), q = P(Z.lm, j, k); return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, Math.hypot(q[0] - p[0], q[1] - p[1])]; };
      const S = at(11, 12), Hh = at(23, 24), tol = 0.12 * Math.max(A.size, Z.size);
      let pick = null, pd = Infinity;
      for (const c of cands[i]) {
        const s2 = P(c.lm, 11, 12), h2 = P(c.lm, 23, 24);
        const d = Math.max(Math.hypot(s2[0] - S[0], s2[1] - S[1]) - 0.5 * S[2], Math.hypot(h2[0] - Hh[0], h2[1] - Hh[1]) - 0.5 * Hh[2]);
        if (d < tol && d < pd) { pick = c; pd = d; }
      }
      if (pick) best.items.set(i, pick);
    }
  }
  return frames.map((f, i) => ({ t: f.t, lm: best.items.get(i)?.lm ?? null }));
}

// Conta le ripetizioni su un solo segnale v (più grande = più lontano dalla partenza: anca più giù
// nello squat, bilanciere più giù in panca, spalle più su a trazioni), misurato in lunghezze del corpo
// (femori, braccia), così vale a qualsiasi distanza dal telefono. Ripetizione = andata e ritorno:
// dalla partenza si allontana almeno di minAmp e torna indietro. Le ripetizioni molto più piccole delle
// altre della serie (prendere il bilanciere, riappoggiarlo, aggiustarsi) non contano.
// → [{ desc, fd, bottom, up, end }]: desc = partenza, bottom = punto più lontano,
//   up = tornato indietro (-1 se il video finisce prima), end = dove comincia la successiva.
export function countReps(t, v, { minAmp, rel = 0.45, maxGap = Infinity } = {}) {
  const n = t.length;
  // buchi brevi (≤ 0,6 s) riempiti in linea retta, poi una media su 5 fotogrammi
  const f = v.map(x => (Number.isFinite(x) ? x : NaN));
  for (let i = 0; i < n; i++) {
    if (Number.isFinite(f[i])) continue;
    let j = i; while (j < n && !Number.isFinite(f[j])) j++;
    if (i > 0 && j < n && t[j] - t[i - 1] <= 0.6) for (let k = i; k < j; k++) f[k] = f[i - 1] + (f[j] - f[i - 1]) * (t[k] - t[i - 1]) / (t[j] - t[i - 1]);
    i = j;
  }
  // salti di pochi fotogrammi (il modello sbaglia un punto per un attimo): valore di mezzo su 5, poi media su 3
  const m5 = f.map((_, i) => { if (!Number.isFinite(f[i])) return NaN; const w = []; for (let k = i - 2; k <= i + 2; k++) if (Number.isFinite(f[k])) w.push(f[k]); w.sort((x, y) => x - y); return w[w.length >> 1]; });
  const s = m5.map((_, i) => { let a = 0, c = 0; for (let k = i - 1; k <= i + 1; k++) if (Number.isFinite(m5[k])) { a += m5[k]; c++; } return Number.isFinite(m5[i]) && c ? a / c : NaN; });
  // punti di svolta (zig-zag): un minimo o un massimo conta solo se poi il segnale torna indietro di R
  const R = 0.5 * minAmp, turns = [];
  let dir = 0, hi = -1, lo = -1, ext = -1;
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(s[i])) continue;
    if (hi < 0) { hi = lo = i; continue; }
    if (dir === 0) {
      if (s[i] > s[hi]) hi = i;
      if (s[i] < s[lo]) lo = i;
      if (s[hi] - s[lo] >= R) { if (hi > lo) { turns.push({ i: lo, low: true }); dir = 1; ext = hi; } else { turns.push({ i: hi, low: false }); dir = -1; ext = lo; } }
    } else if (dir === 1) {
      if (s[i] > s[ext]) ext = i; else if (s[ext] - s[i] >= R) { turns.push({ i: ext, low: false }); dir = -1; ext = i; }
    } else if (s[i] < s[ext]) ext = i; else if (s[i] - s[ext] >= R) { turns.push({ i: ext, low: true }); dir = 1; ext = i; }
  }
  if (dir !== 0) turns.push({ i: ext, low: dir === -1 });
  // ripetizioni: partenza (minimo) → punto più lontano → ritorno vicino alla partenza (almeno il 70%
  // del cammino). Un ritorno a metà che poi riparte resta nella stessa ripetizione (es. il bilanciere
  // che si ferma e riscende: lo giudica il controllo "nessuna discesa").
  let reps = [];
  for (let k = 0; k < turns.length; k++) {
    if (!turns[k].low) continue;
    const a = turns[k];
    let top = -1, z = null, j = k + 1;
    for (; j < turns.length; j++) {
      const p = turns[j];
      if (!p.low) { if (top < 0 || s[p.i] > s[top]) top = p.i; continue; }
      if (top >= 0 && s[p.i] <= s[a.i] + 0.3 * (s[top] - s[a.i])) { z = p; break; }
    }
    if (top < 0) break;
    // un picco proprio alla fine del video (l'atleta rimette il bilanciere o scende: il modello sbaglia
    // i punti) non è il punto più lontano: si prende quello vero, prima
    let lastSeen = n - 1; while (lastSeen > 0 && !Number.isFinite(s[lastSeen])) lastSeen--;
    if (!z && t[lastSeen] - t[top] <= 0.5) {
      let alt = -1;
      for (let q = k + 1; q < turns.length; q++) { const p = turns[q]; if (!p.low && p.i < top && s[p.i] >= s[a.i] + 0.5 * (s[top] - s[a.i]) && (alt < 0 || s[p.i] > s[alt])) alt = p.i; }
      if (alt >= 0) top = alt;
    }
    const amp = s[top] - s[a.i];
    // (maxGap: la salita deve essersi vista, senza buchi più lunghi di così tra partenza e punto più lontano)
    let fd0 = a.i; for (let i = top; i >= a.i; i--) if (Number.isFinite(s[i]) && s[i] < s[a.i] + 0.25 * amp) { fd0 = i; break; } // ultima partenza prima del punto più lontano
    let gap = 0; for (let i = fd0, last = fd0; i <= top; i++) if (Number.isFinite(v[i])) { gap = Math.max(gap, t[i] - t[last]); last = i; }
    if (amp >= minAmp && gap <= maxGap) {
      let up = -1;
      if (z) for (let i = top; i <= z.i; i++) if (Number.isFinite(s[i]) && s[i] <= s[top] - 0.5 * amp) { up = i; break; }
      let fd = a.i; for (let i = a.i; i <= top; i++) if (Number.isFinite(s[i]) && s[i] >= s[a.i] + 0.25 * amp) { fd = i; break; }
      let end = z ? z.i : n - 1;
      if (!z) while (end > top && !Number.isFinite(v[end])) end--; // video che continua senza l'atleta
      reps.push({ desc: a.i, fd, bottom: top, up, end, amp });
    }
    if (!z) break;
    k = turns.indexOf(z) - 1; // si riparte dal ritorno
  }
  if (reps.length >= 2) {
    const amps = reps.map(r => r.amp).sort((x, y) => x - y), med = amps[amps.length >> 1];
    reps = reps.filter(r => r.amp >= rel * med);
  }
  // Fine serie: l'ultima "ripetizione" non torna indietro e il video continua (si rimette il bilanciere,
  // si scende dalla sbarra, si va via). Conta solo se sembra un'alzata fallita: ampia come le altre e
  // con l'atleta ancora lì per almeno un secondo.
  const last = reps[reps.length - 1];
  // ritmo: l'ultima che scende molto più piano delle altre (ci si piega per riposarsi) non conta
  if (last && reps.length >= 2) {
    const desc = r => t[r.bottom] - t[r.fd];
    const others = reps.slice(0, -1).map(desc).sort((x, y) => x - y);
    if (desc(last) > 2.5 * others[others.length >> 1] + 0.5) { reps.pop(); return reps; }
  }
  if (last && last.up < 0) {
    const closed = reps.filter(r => r.up >= 0).map(r => r.amp).sort((x, y) => x - y);
    const ref = closed.length ? (closed[(closed.length - 1) >> 1] + closed[closed.length >> 1]) / 2 : minAmp;
    let seen = 0; for (let i = last.bottom; i < n; i++) if (Number.isFinite(v[i])) seen++;
    const stays = t[n - 1] - t[last.bottom] <= 1.5 || seen * ((t[n - 1] - t[0]) / Math.max(1, n - 1)) >= 1;
    // …e con il ritmo delle altre: scendere piano piano per appoggiarsi non è una ripetizione
    const desc = r => t[r.bottom] - t[r.fd];
    const others = reps.slice(0, -1).map(desc).sort((x, y) => x - y), slow = false;
    if (!(last.amp >= 0.8 * ref && stays) || slow) reps.pop();
  }
  return reps;
}
