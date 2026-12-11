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

// Cerca un buco nei dati di anca/ginocchio tra discesa e salita e stima l'angolo del femore
// nel punto più basso con una parabola sui fotogrammi visibili subito prima e subito dopo
// (l'angolo del femore cambia in modo regolare e in buca si ferma: forma a "cupola").
export function hiddenBottom({ t, femur, from, to }) {
  const ok = i => Number.isFinite(femur[i]);
  let a = -1, b = -1;
  for (let i = from; i <= to; i++) {
    if (!ok(i)) { if (a < 0) a = i; b = i; } else if (a >= 0) break;
  }
  if (a <= 0 || b >= t.length - 1 || !ok(a - 1) || !ok(b + 1)) return null;
  if (t[b] - t[a] > 1.2) return null;
  const pts = [];
  let before = 0, after = 0;
  for (let i = 0; i < t.length; i++) {
    if (!ok(i)) continue;
    if (i < a && t[a] - t[i] <= 0.35) { pts.push([t[i], femur[i]]); before++; }
    if (i > b && t[i] - t[b] <= 0.35) { pts.push([t[i], femur[i]]); after++; }
  }
  if (before < 2 || after < 2) return null;
  // minimi quadrati per f = c0 + c1·u + c2·u², con u centrato sul buco
  const tc = (t[a] + t[b]) / 2;
  const M = Array.from({ length: 3 }, () => [0, 0, 0, 0]);
  for (const [ti, f] of pts) {
    const u = ti - tc, row = [1, u, u * u];
    for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) M[r][c] += row[r] * row[c]; M[r][3] += row[r] * f; }
  }
  for (let r = 0; r < 3; r++) {
    let piv = r; for (let q = r + 1; q < 3; q++) if (Math.abs(M[q][r]) > Math.abs(M[piv][r])) piv = q;
    [M[r], M[piv]] = [M[piv], M[r]];
    if (Math.abs(M[r][r]) < 1e-12) return null;
    for (let q = 0; q < 3; q++) if (q !== r) { const k = M[q][r] / M[r][r]; for (let c = r; c < 4; c++) M[q][c] -= k * M[r][c]; }
  }
  const c0 = M[0][3] / M[0][0], c1 = M[1][3] / M[1][1], c2 = M[2][3] / M[2][2];
  if (!(c2 < 0)) return null; // deve essere una cupola
  const u = Math.max(t[a] - tc, Math.min(t[b] - tc, -c1 / (2 * c2)));
  const edge = Math.max(femur[a - 1], femur[b + 1]);
  const est = Math.min(c0 + c1 * u + c2 * u * u, edge + 30); // non inventare più di 30°
  let idx = a; for (let i = a; i <= b; i++) if (Math.abs(t[i] - tc - u) < Math.abs(t[idx] - tc - u)) idx = i;
  return { femur: est, idx };
}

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
      if (frames[B.s].t - frames[A.e].t > 1) return false;
      const a = A.items.get(A.e), b = B.items.get(B.s);
      return Math.hypot(a.cx - b.cx, a.cy - b.cy) < 0.8 * sz;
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
// → [{ desc, fd, bottom, up, end }] come findReps: desc = partenza, bottom = punto più lontano,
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

// Trova tutte le ripetizioni: discesa (downAt) → punto più profondo → ritorno in posizione (locked).
// Valido per tutte le alzate: per trazioni e muscle up "giù" vuol dire "su" (lontano dalla partenza).
// isReal(rep) scarta i falsi allarmi: per esempio la persona che esce dall'inquadratura
// dopo l'ultima ripetizione, o il video che continua senza nessuno.
// level(i) (facoltativo): quanto è "giù" nel fotogramma i (più grande = più giù), t: i tempi.
// Servono a riconoscere la fine serie: l'ultima "ripetizione" che scende e non prova più a risalire
// mentre il video continua (si scende dalle parallele, si lascia il bilanciere) non è una ripetizione.
export function findReps(n, downAt, locked, deeper, isReal = () => true, level = null, t = null) {
  const reps = [];
  let from = 0, prevUp = -1;
  while (from < n) {
    let fd = -1;
    for (let i = from; i < n; i++) if (downAt(i)) { fd = i; break; }
    if (fd < 0) break;
    let up = -1;
    for (let i = fd; i < n; i++) if (locked[i]) { up = i; break; }
    const end = up >= 0 ? up : n - 1;
    let bottom = fd;
    for (let i = fd; i <= end; i++) if (deeper(i, bottom)) bottom = i;
    let desc = -1;
    for (let i = fd; i > prevUp; i--) if (locked[i]) { desc = i; break; }
    reps.push({ desc, fd, bottom, up, end });
    if (up < 0) break;
    prevUp = up; from = up + 1;
  }
  // il video parte nel punto più profondo di una ripetizione già in corso: quel pezzo non si giudica
  if (reps.length > 1 && reps[0].desc < 0 && reps[0].bottom - reps[0].fd <= 2) reps.shift();
  const pushed = ({ desc, fd, bottom, up }) => {
    if (up >= 0 || !level || !t || t[n - 1] - t[bottom] < 1.0) return true; // chiusa, o il video finisce subito
    const from = desc >= 0 ? desc : fd, drop = level(bottom) - level(from);
    if (!(drop > 0)) return true;
    let high = level(bottom);
    for (let i = bottom + 1; i < n; i++) { const v = level(i); if (Number.isFinite(v)) high = Math.min(high, v); }
    return level(bottom) - high >= 0.3 * drop; // ha provato a risalire: è una ripetizione (magari no rep)
  };
  return reps.filter(r => pushed(r) && isReal(r));
}

// Mette insieme il verdetto. Una ripetizione: come in gara. Più ripetizioni: ognuna ha il suo
// verdetto e il riepilogo dice quali sono valide.
// Consigli: cosa sistemare (no rep) o cosa migliorare (valida ma al limite).
const TIPS = {
  noDrop: 'Spingi in modo continuo: se rallenti va bene, ma non tornare mai indietro.',
  depth: {
    squat: 'Scendi di più: il femore deve rompere il parallelo, con l\'anca chiaramente sotto il ginocchio.',
    panca: 'Porta il bilanciere fino al petto, con il gomito almeno all\'altezza della spalla.',
    dip: 'Scendi di più: la spalla deve andare chiaramente sotto il gomito.',
  },
  chestHold: 'Comando «press»: al petto fermati finché il giudice non lo dà (quasi un secondo), senza rimbalzare.',
  downCmd: 'Comando «giù»: in chiusura resta fermo finché il giudice non lo dà, poi riporta il bilanciere a terra.',
  butt: 'Tieni il sedere incollato alla panca: spingi con le gambe senza alzare il bacino.',
  feet: 'Tieni i piedi piantati a terra per tutta l\'alzata.',
  lockout: {
    squat: 'Chiudi completamente: ginocchia distese in alto.',
    stacco: 'Chiudi completamente: ginocchia e anche distese.',
    panca: 'Chiudi completamente: braccia tese in alto.',
    dip: 'Chiudi completamente: braccia tese in alto.',
    trazioni: 'Torna giù fino a braccia completamente tese.',
  },
  shoulder: 'In chiusura porta le spalle indietro, dietro il bilanciere.',
  kip: 'Parti da fermo: niente movimento delle spalle per prendere slancio.',
  legs: 'Tieni le gambe ferme o muovile piano, senza calci.',
  chin: 'Tira più in alto: il mento deve superare chiaramente la sbarra.',
  knee: 'Tieni le ginocchia tese per tutta l\'alzata.',
  snap: 'Muoviti in modo fluido, senza scatti dell\'anca.',
  top: 'Arriva sopra la sbarra e distendi completamente le braccia.',
};
const tipFor = (lift, c) => { const v = TIPS[c.id]; return typeof v === 'object' ? v[lift] : v; };

// Video tagliato prima della fine: quella ripetizione non si può giudicare (non è "valida").
const END = {
  squat: 'gambe tese', stacco: 'gambe e anche tese', panca: 'braccia tese', dip: 'braccia tese',
  trazioni: 'braccia tese in basso', muscleup: 'braccia tese sopra la sbarra',
};
export const endMessage = lift => `Il video finisce prima della fine dell'alzata: riprendi tutta l'alzata, fino a ${END[lift] || 'chiusura completa'}.`;

export function assemble(lift, b, reps, globalWarnings, overlay) {
  for (const [k, r] of reps.entries()) {
    r.n = k + 1;
    // Finisce prima della chiusura: non si giudica. Restano no rep solo gli errori veri già visti
    // (non il fermo o la discesa, che il taglio del video può falsare).
    // Nelle trazioni la parte che conta (salita, mento sopra la sbarra) è già vista: se manca solo
    // il ritorno a braccia tese, l'alzata resta valida con una nota (deciso con Manuel).
    const cut = !r.unclear && r.checks.some(c => c.status === 'unknown' && /^Il video finisce prima/.test(c.detail) && !(lift === 'trazioni' && c.id === 'lockout'));
    if (cut && !r.checks.some(c => c.status === 'fail' && !['chestHold', 'noDrop'].includes(c.id))) r.unclear = endMessage(lift);
    r.verdict = r.unclear ? 'unclear' : r.checks.some(c => c.status === 'fail') ? 'norep' : 'good';
    // comandi del giudice (fermo al petto prima del "press", chiusura prima del "giù"): da soli
    // non rendono la ripetizione no rep qui, ma in gara sì → valida in arancione, "occhio ai comandi"
    r.cmd = r.verdict === 'good' && r.checks.some(c => c.status === 'cmd');
    r.missing = r.unclear ? 0 : r.checks.filter(c => c.status === 'unknown').length;
    r.reason = r.verdict === 'norep' ? r.checks.find(c => c.status === 'fail').detail : r.verdict === 'unclear' ? r.unclear : '';
  }
  const judged = reps.filter(r => r.verdict !== 'unclear');
  if (!judged.length) return unclear(reps[0].unclear, lift);
  const main = reps.length > 1 ? (reps.find(r => r.verdict === 'norep') || reps.find(r => r.cmd) || judged[0]) : reps[0];
  const verdict = judged.some(r => r.verdict === 'norep') ? 'norep' : 'good';
  const warnings = [...globalWarnings, ...new Set(reps.flatMap(r => r.warnings || []))];
  const missing = judged.reduce((a, r) => a + r.missing, 0);
  if (verdict === 'good' && missing) {
    const what = [...new Set(judged.flatMap(r => r.checks.filter(c => c.status === 'unknown').map(c => c.label.toLowerCase())))];
    const ends = judged.flatMap(r => r.checks.filter(c => c.status === 'unknown' && /^Il video finisce prima/.test(c.detail)).map(c => c.detail));
    if (ends.length) warnings.push(`${ends[0].replace(/\.$/, '')}: non l'ho potuto controllare. Tutto il resto è valido.`);
    else warnings.push(`Non si vede bene, quindi non l'ho potuto controllare: ${what.join(', ')}. Tutto il resto è valido.`);
  }
  const valid = judged.filter(r => r.verdict === 'good').length;
  // al limite: valida, ma da migliorare
  for (const r of reps) {
    for (const c of r.checks) if (c.status === 'pass' && /^Al limite/.test(c.detail)) c.borderline = true;
    const tc = r.verdict === 'norep' ? r.checks.filter(c => c.status === 'fail') : r.checks.filter(c => c.borderline || c.status === 'cmd');
    r.tips = [...new Set(tc.map(c => tipFor(lift, c)).filter(Boolean))];
  }
  const tips = main.tips;
  return {
    lift, verdict, missing, checks: main.checks, warnings, side: b.side, key: main.key,
    borderline: verdict === 'good' && main.checks.some(c => c.borderline), tips,
    command: verdict === 'good' && judged.some(r => r.cmd),
    // no rep per poco: tutto quello che è sbagliato lo è di pochissimo
    close: verdict === 'norep' && main.checks.filter(c => c.status === 'fail').every(c => c.close),
    reps: reps.length > 1 ? reps : null, mainRep: main.n,
    summary: reps.length > 1 ? `${valid} ${valid === 1 ? 'valida' : 'valide'} su ${reps.length}` : null,
    replay: { t: b.t, series: b.series, ...overlay, focusTs: reps.map(r => r.key.focus) },
  };
}

// ── Riconoscere l'alzata dal video (niente bottoni da scegliere) ──
// Per ogni tipo di alzata si sceglie la persona come se fosse quella alzata (pickPerson usa il
// contesto: sdraiato in panca, appeso a trazioni e muscle up…) e si guarda la sua postura:
// sdraiato → panca; appeso con le mani sopra la testa → trazioni o muscle up (muscle up se passa
// sopra la sbarra a braccia tese); in piedi con le mani alle spalle e le ginocchia che si piegano →
// squat; mani vicino alle ginocchia → stacco; in appoggio con le mani all'anca e i gomiti che si
// piegano → dip. `ask`: alzata alternativa da proporre quando c'è un dubbio (es. "Era un muscle up?").
export function detectLift(frames, width = 1, height = 1) {
  const look = lift => {
    const fs = [];
    for (const f of pickPerson(frames, lift, width, height)) {
      const lm = f.lm; if (!lm) continue;
      const v = i => lm[i]?.visibility ?? 0;
      const L = v(11) + v(13) + v(15) + v(23) >= v(12) + v(14) + v(16) + v(24) ? 0 : 1;
      if (v(11 + L) < 0.3 || v(15 + L) < 0.05 || v(23 + L) < 0.2) continue; // i polsi sulla sbarra si vedono poco
      const P = i => ({ x: lm[i + L].x * width, y: lm[i + L].y * height });
      const S = P(11), E = P(13), W = P(15), H = P(23), K = P(25), A = P(27);
      const torso = dist(S, H);
      fs.push({ S, E, W, H, K, A, torso, arm: dist(S, E) + dist(E, W), elb: angleAt(S, E, W), knee: v(25 + L) > 0.3 && v(27 + L) > 0.3 ? angleAt(H, K, A) : NaN,
        lying: Math.abs(S.x - H.x) > 1.3 * Math.abs(S.y - H.y) || Math.abs(lm[11].x - lm[12].x) * width > 1.3 * torso });
    }
    const arm = median(fs.map(f => f.arm)) || 1, torso = median(fs.map(f => f.torso)) || 1;
    // l'atleta è chi fa il movimento dell'alzata: un giudice o uno spotter fermo non la fa.
    // Si misura quanto si sposta in verticale il punto che si muove in quell'alzata.
    const span = key => { const v = fs.map(f => f[key].y).sort((a, b) => a - b); return v.length > 4 ? v[Math.floor(0.9 * (v.length - 1))] - v[Math.floor(0.1 * (v.length - 1))] : 0; };
    const need = { squat: [['H'], 0.25], panca: [['W'], 0.25], stacco: [['W', 'H'], 0.15], trazioni: [['S'], 0.3], muscleup: [['S'], 0.3], dip: [['S'], 0.2] }[lift];
    const moves = Math.max(...need[0].map(span)) >= need[1] * arm;
    const frac = cond => fs.length && moves ? fs.filter(cond).length / fs.length : 0;
    return { fs, arm, torso, frac, n: fs.length, moves };
  };
  const pan = look('panca'), pull = look('trazioni'), mu = look('muscleup'), sq = look('squat'), dp = look('dip'), st = look('stacco');
  // panca: sdraiato. Vista dai piedi il busto sembra dritto, ma la persona sembra "seduta" per tutto il
  // video (coscia più orizzontale che verticale, anca sotto le spalle)
  const lying = pan.frac(f => f.lying);
  const seated = pan.frac(f => !f.lying && f.H.y > f.S.y && Math.abs(f.K.x - f.H.x) > Math.abs(f.K.y - f.H.y) && Math.abs(f.K.y - f.H.y) < 0.8 * pan.torso);
  // appeso: mani sopra le spalle
  const up = pull.frac(f => !f.lying && f.W.y < f.S.y - 0.15 * pull.arm);
  // muscle up: appeso e poi spalle sopra le mani a braccia tese
  // (basta poco sotto le mani: nel dip le spalle non scendono mai sotto le mani)
  // (e con le mani ancora sulla sbarra: chi è sceso e sta in piedi ha le spalle sopra le mani, ma le
  // mani sono in basso, lungo i fianchi)
  // (bent: spalle ben sopra le mani alla sbarra anche a braccia piegate, es. muscle up col kip ripreso
  // di lato: nelle trazioni le spalle non passano mai le mani)
  let hung = 0, above = 0, bent = 0;
  const hungW = mu.fs.filter(f => f.W.y < f.S.y).map(f => f.W.y).sort((a, b) => a - b);
  const barY = hungW.length ? hungW[hungW.length >> 1] : NaN;
  for (const f of mu.moves ? mu.fs : []) {
    if (f.W.y < f.S.y) hung++;
    else if (hung && Math.abs(f.W.y - barY) < 0.5 * mu.arm) {
      if (f.S.y < f.W.y - 0.15 * mu.arm && f.elb > 140) above++;
      if (f.S.y < f.W.y - 0.3 * mu.arm) bent++;
    }
  }
  const kneeMin = a => Math.min(...a.fs.map(f => f.knee).filter(Number.isFinite));
  // ginocchia che si piegano molto (squat): non è un'alzata alla sbarra (lì le gambe restano tese)
  const squat = sq.frac(f => !f.lying && Math.abs(f.W.y - f.S.y) < 0.45 * sq.arm) * (kneeMin(sq) < 125 ? 1 : 0.3);
  const kneesBend = kneeMin(sq) < 110 && kneeMin(mu) < 110 && squat >= 0.15;
  const low = st.frac(f => !f.lying && f.W.y > f.K.y - 0.3 * st.torso && f.elb > 140);
  const dipBent = dp.frac(f => !f.lying && f.elb < 120 && f.W.y > f.S.y + 0.3 * dp.arm && f.W.y < f.H.y + 0.2 * dp.torso);
  // a testa in giù (spalle sotto l'anca, non sdraiato): il modello ha capovolto la persona (es. trazioni
  // zavorrate con il disco tra le gambe). I suoi punti non valgono: serve il secondo occhio (app.js)
  const flipped = sq.fs.length ? sq.fs.filter(f => !f.lying && f.S.y > f.H.y + 0.3 * sq.torso).length / sq.fs.length : 0;
  const scores = { lying, seated, up, hung, above, bent, squat, low, dipBent, kneesBend, n: mu.fs.length, flipped };
  // In ordine: appeso (trazioni / muscle up), sdraiato (panca), poi in piedi o in appoggio
  // (squat, stacco, dip: si confrontano tra loro). La classifica serve se la prima non torna (engine.js).
  // "seduto" (panca vista dai piedi) vale solo se non c'è chiaramente uno squat
  const lies = lying >= 0.35 || (seated >= 0.6 && squat < 0.3);
  if (lies) scores.flipped = 0; // panca vista dalla testa: il busto può sembrare capovolto
  const hanging = (up >= 0.2 || (hung >= 3 && hung >= 0.1 * mu.fs.length)) && !(kneesBend && up < 0.5) && !(lies && up < 0.5);
  const rank = [];
  // (appeso in almeno il 10% dei fotogrammi: uno stacco con qualche fotogramma sbagliato non basta;
  // il kip del muscle up porta il corpo quasi orizzontale, non è "sdraiato" se le mani salgono sopra le spalle)
  const isMU = (!lies && hung >= 2 && hung >= 0.1 * mu.fs.length && above >= 2 && !kneesBend) || (((up >= 0.25 && bent >= 4) || (up >= 0.1 && bent >= 8)) && squat < 0.4);
  if (hanging || isMU) rank.push(isMU ? ['muscleup', 3] : ['trazioni', 3]);
  if (lies) rank.push(['panca', 2.5]);
  // ginocchia che si piegano molto con le mani alle spalle: è uno squat, non un dip (nel dip le gambe
  // restano come sono)
  const rest = [['squat', squat / 0.4 * (kneesBend ? 3 : 1)], ['stacco', low / 0.08], ['dip', dipBent / 0.08 * (kneesBend ? 0.3 : 1)]].sort((a, b) => b[1] - a[1]);
  rank.push(...rest);
  if (!hanging && !isMU) rank.push(['trazioni', up / 0.2], ['muscleup', 0]);
  if (!lies) rank.push(['panca', Math.max(lying / 0.35, seated / 0.6)]);
  // spalle chiaramente sopra le mani ma senza chiusura sopra la sbarra: forse un muscle up non riuscito
  // (nelle trazioni le spalle arrivano al massimo all'altezza delle mani, nel muscle up un braccio sopra)
  const pw = pull.fs.filter(f => f.W.y < f.S.y).map(f => f.W.y).sort((a, b) => a - b), pBar = pw.length ? pw[pw.length >> 1] : NaN;
  const top = Math.min(...pull.fs.filter(f => !f.lying && Math.abs(f.W.y - pBar) < 0.5 * pull.arm).map(f => (f.S.y - f.W.y) / pull.arm));
  scores.top = top;
  // sicuro? servono prove forti per l'alzata scelta; se no si chiede conferma (app.js)
  const strong = { panca: lying >= 0.5 || (seated >= 0.75 && squat < 0.2), muscleup: hung >= 3 && (above >= 5 || bent >= 8), trazioni: up >= 0.4,
    squat: squat >= 0.6, stacco: low >= 0.15, dip: dipBent >= 0.2 }[rank[0][0]];
  return { lift: rank[0][0], rank, scores, sure: !!strong, ask: rank[0][0] === 'trazioni' && top < -0.25 ? 'muscleup' : null };
}
