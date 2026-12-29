// ¿oodLift — trova e segue il disco (o la punta del bilanciere) nell'immagine.
// Copyright (C) 2026 Manuel Ferrante Coaching — AGPL-3.0-or-later (vedi LICENSE).
//
// Visto di lato, un disco è un cerchio e il suo centro è la punta del bilanciere (o il punto
// in cui la cintura regge i dischi). Si cerca il cerchio con la trasformata di Hough sui bordi
// dell'immagine (in piccolo, in scala di grigi) vicino a dove ce lo aspettiamo, e poi lo si
// segue da un fotogramma all'altro cercando solo lì intorno. Niente DOM: si testa in Node.

const median = v => { const s = v.slice().sort((a, b) => a - b); return s[s.length >> 1]; };

// Bordi: gradiente di Sobel; si tengono i pixel con gradiente forte (anche come mappa, per il controllo).
function edges(gray, w, h) {
  const out = [];
  let sum = 0, n = 0;
  const mag = new Float32Array(w * h), gxs = new Float32Array(w * h), gys = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx = -gray[i - w - 1] - 2 * gray[i - 1] - gray[i + w - 1] + gray[i - w + 1] + 2 * gray[i + 1] + gray[i + w + 1];
      const gy = -gray[i - w - 1] - 2 * gray[i - w] - gray[i - w + 1] + gray[i + w - 1] + 2 * gray[i + w] + gray[i + w + 1];
      const m = Math.hypot(gx, gy);
      mag[i] = m; gxs[i] = gx; gys[i] = gy; sum += m; n++;
    }
  }
  const thr = Math.max(60, 2.2 * sum / n);
  const on = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (mag[i] > thr) { out.push({ x, y, dx: gxs[i] / mag[i], dy: gys[i] / mag[i] }); on[i] = 1; }
  }
  out.on = on; out.gx = gxs; out.gy = gys; out.mag = mag;
  return out;
}

// Quanta circonferenza si vede davvero: su 64 punti del cerchio, in quanti c'è un bordo (entro 2 pixel)
// con il gradiente nella direzione del raggio. 1 = cerchio intero, 0,5 = metà coperta (braccia, gambe).
// (Prima il punteggio contava i voti di Hough: anche un cerchio disegnato perfetto prendeva 0,11 e il
// disco non veniva mai trovato.)
function coverage(E, w, h, cx, cy, r, ry = r) {
  let hit = 0;
  for (let k = 0; k < 64; k++) {
    const a = k * Math.PI / 32, ux = Math.cos(a), uy = Math.sin(a);
    for (let d = -2; d <= 2; d++) {
      const x = Math.round(cx + (r + d) * ux), y = Math.round(cy + (ry + d) * uy);
      if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) continue;
      const i = y * w + x;
      if (E.on[i] && Math.abs(E.gx[i] * ux + E.gy[i] * uy) >= 0.7 * E.mag[i]) { hit++; break; }
    }
  }
  return hit / 64;
}

// Miglior cerchio con centro dentro `area` ({x, y, r}) e raggio tra rMin e rMax.
// Hough per i candidati (i 3 migliori per ogni raggio), poi score = frazione di circonferenza vista.
// Vince chi si vede di più, con un premio alla grandezza (√r): i cerchietti piccoli (punta del
// bilanciere, faretti) si vedono "interi" facilmente, il disco è il cerchio grande.
export function findCircle(gray, w, h, area, rMin, rMax, E = edges(gray, w, h), reject = null) {
  const rs = [];
  for (let r = Math.max(4, Math.round(rMin)); r <= Math.round(rMax); r += r < 20 ? 1 : 2) rs.push(r);
  if (!rs.length) return null;
  const x0 = Math.max(0, Math.floor(area.x - area.r)), x1 = Math.min(w - 1, Math.ceil(area.x + area.r));
  const y0 = Math.max(0, Math.floor(area.y - area.r)), y1 = Math.min(h - 1, Math.ceil(area.y + area.r));
  const aw = x1 - x0 + 1, ah = y1 - y0 + 1;
  if (aw < 5 || ah < 5) return null;
  const acc = rs.map(() => new Float32Array(aw * ah));
  const r2 = area.r * area.r;
  for (const e of E) {
    for (let k = 0; k < rs.length; k++) {
      const r = rs[k];
      for (const s of [1, -1]) { // il disco può essere più chiaro o più scuro dello sfondo
        const cx = Math.round(e.x + s * e.dx * r), cy = Math.round(e.y + s * e.dy * r);
        if (cx < x0 || cx > x1 || cy < y0 || cy > y1) continue;
        if ((cx - area.x) ** 2 + (cy - area.y) ** 2 > r2) continue;
        acc[k][(cy - y0) * aw + (cx - x0)] += 1;
      }
    }
  }
  const cands = [];
  for (let k = 0; k < rs.length; k++) {
    const a = acc[k], r = rs[k], top = [];
    for (let y = 2; y < ah - 2; y++) for (let x = 2; x < aw - 2; x++) {
      let v = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) v += a[(y + dy) * aw + x + dx];
      if (v > 0 && (top.length < 3 || v > top[2].v)) { top.push({ x: x + x0, y: y + y0, r, v }); top.sort((p, q) => q.v - p.v); top.length = Math.min(3, top.length); }
    }
    cands.push(...top);
  }
  let best = null, bv = -1;
  for (const c of cands) {
    if (reject && reject(c)) continue;
    const score = coverage(E, w, h, c.x, c.y, c.r), v = score * Math.sqrt(c.r);
    if (v > bv) { bv = v; best = { x: c.x, y: c.y, r: c.r, ry: c.r, score }; }
  }
  return best && refine(E, w, h, best);
}

// Visto di sbieco il disco è un ovale (più alto che largo): un cerchio ci sta sia in alto sia in basso e
// il centro "salta". Attorno al cerchio trovato si provano ovali verticali e si tiene quello che combacia
// meglio con il bordo: il centro dell'ovale è il centro vero del disco (la punta del bilanciere).
function refine(E, w, h, c) {
  let best = c;
  for (let q = 1; q <= 1.41; q += 0.08) for (let rx = Math.round(0.8 * c.r); rx <= Math.round(1.05 * c.r); rx++) {
    const ry = rx * q;
    for (let dy = -Math.round(0.4 * c.r); dy <= Math.round(0.4 * c.r); dy++) for (let dx = -2; dx <= 2; dx++) {
      const sc = coverage(E, w, h, c.x + dx, c.y + dy, rx, ry);
      if (sc > best.score + 0.02 || (sc >= best.score - 0.005 && sc > best.score && ry > best.ry)) best = { x: c.x + dx, y: c.y + dy, r: rx, ry, score: sc };
    }
  }
  return best;
}

// Segue il bilanciere (il disco) partendo dalle mani dell'atleta: il disco sta sul bilanciere, quindi
// vicino alle mani; la sua grandezza non cambia. frames: [{ gray, seed: {x, y} | null }] (seed = polso
// dell'atleta visto bene, nella scala dei grigi); body = lunghezza del corpo nella stessa scala.
// Restituisce per fotogramma il centro {x, y, r, score} o null (non trovato: non si inventa).
export function trackBar(frames, w, h, body, { minScore = 0.45 } = {}) {
  const out = frames.map(() => null);
  if (!frames.length || !(body > 0)) return out;
  // 1) quale disco: i cerchi migliori vicino alle mani su una trentina di fotogrammi sparsi, raggruppati
  //    per posizione orizzontale e grandezza (il bilanciere sale e scende in verticale, il disco non
  //    cambia grandezza). Vince il gruppo più numeroso tra quelli che si muovono su e giù: un cerchio
  //    fermo sullo sfondo o un disco per terra non è il bilanciere.
  const idx = frames.map((f, i) => i).filter(i => frames[i].seed && frames[i].gray);
  if (idx.length < 5) return out;
  const step = Math.max(1, Math.floor(idx.length / 30)), found = [];
  for (let k = 0; k < idx.length; k += step) {
    const f = frames[idx[k]];
    const c = findCircle(f.gray, w, h, { x: f.seed.x, y: f.seed.y, r: 0.6 * body }, 0.06 * body, 0.4 * body);
    if (c && c.score >= minScore) found.push({ ...c, i: idx[k] });
  }
  if (found.length < 3) return out;
  let pick = null;
  for (const c of found) {
    const g = found.filter(o => Math.abs(o.r - c.r) <= 0.15 * c.r && Math.abs(o.x - c.x) <= 0.5 * c.r);
    const ys = g.map(o => o.y), moves = Math.max(...ys) - Math.min(...ys) >= 0.12 * body;
    const v = g.length * (moves ? 2 : 1);
    if (!pick || v > pick.v) pick = { v, n: g.length, r: median(g.map(o => o.r)), x: median(g.map(o => o.x)) };
  }
  if (pick.n < 3) return out;
  const r0 = pick.r, x0 = pick.x;
  const rMin = 0.88 * r0, rMax = 1.12 * r0;
  // 2) in ogni fotogramma: vicino al disco di prima (si muove poco tra un fotogramma e l'altro) o, se
  //    perso, vicino alle mani. Il disco deve stare all'altezza delle mani (entro un raggio e mezzo):
  //    così non ci si aggancia a un disco fermo per terra o sulla rastrelliera.
  const near = (c, seed) => !seed || Math.abs(c.y - seed.y) <= 1.5 * r0 + 0.25 * body;
  const pass = (from, to, step) => {
    let prev = null;
    for (let i = from; i !== to; i += step) {
      const f = frames[i]; if (!f.gray) continue;
      const E = edges(f.gray, w, h);
      let c = null;
      if (prev) c = findCircle(f.gray, w, h, { x: prev.x, y: prev.y, r: Math.max(4, 0.6 * r0) }, rMin, rMax, E);
      if ((!c || c.score < minScore || Math.abs(c.x - x0) > 0.5 * r0) && f.seed) c = findCircle(f.gray, w, h, { x: x0, y: f.seed.y, r: 0.6 * body }, rMin, rMax, E);
      if (c && c.score >= minScore && near(c, f.seed) && Math.abs(c.x - x0) <= 0.5 * r0) {
        if (!out[i] || c.score > out[i].score) out[i] = c;
        prev = c;
      } else if (prev && f.seed && Math.abs(prev.y - f.seed.y) > 3 * r0) prev = null; // perso: si riparte dalle mani
    }
  };
  pass(0, frames.length, 1);
  return out;
}

// Segue il disco in tutti i fotogrammi.
// frames: [{ gray, seed: {x, y} | null }], w, h nella scala dei grigi; body = lunghezza del corpo
// (stessa scala) per stimare la grandezza del disco. Restituisce un centro (o null) per fotogramma.
export function trackPlate(frames, w, h, body, { minScore = 0.33 } = {}) {
  const out = frames.map(() => null);
  if (!frames.length || !(body > 0)) return out;
  // 1) primo aggancio: il cerchio più netto vicino a dove ce lo aspettiamo, provato su una dozzina
  //    di fotogrammi sparsi (uno solo potrebbe essere mosso o coperto)
  let start = -1, found = null;
  const cand = frames.map((f, i) => i).filter(i => frames[i].seed && frames[i].gray);
  const stepK = Math.max(1, Math.floor(cand.length / 12));
  for (let k = 0; k < cand.length; k += stepK) {
    const i = cand[k], f = frames[i];
    const c = findCircle(f.gray, w, h, { x: f.seed.x, y: f.seed.y, r: 0.45 * body }, 0.07 * body, 0.24 * body);
    if (c && c.score >= minScore && (!found || c.score > found.score)) { start = i; found = c; }
  }
  if (start < 0) return out;
  out[start] = found;
  // 2) avanti e indietro: si cerca solo vicino al centro e al raggio di prima
  const follow = (from, to, step) => {
    let prev = found, miss = 0;
    for (let i = from + step; i !== to; i += step) {
      const f = frames[i];
      if (!f.gray) continue;
      const c = findCircle(f.gray, w, h, { x: prev.x, y: prev.y, r: Math.max(6, 0.35 * prev.r) }, prev.r * 0.85, prev.r * 1.15);
      if (c && c.score >= minScore * 0.8) { out[i] = c; prev = c; miss = 0; } else if (++miss > 6) break;
    }
  };
  follow(start, frames.length, 1);
  follow(start, -1, -1);
  return out;
}

// Disco appeso alla cintura (trazioni, dip, muscle up zavorrati). Si cerca il cerchio vicino alle ginocchia,
// ma non sulla coscia: il bordo dei pantaloncini (chiari su sfondo scuro) è un cerchio perfetto e prima la
// traiettoria seguiva la coscia (IMG_9999). Il disco pende dalla cintura: il suo centro non sta sulla linea
// anca→ginocchio e il cerchio non contiene né l'anca né metà coscia. Si cerca in ogni fotogramma (niente
// inseguimento che scivola su altri cerchi) e si tengono i centri a distanza coerente dal ginocchio.
// frames: [{ gray, knee, hip }] nella scala dei grigi. Restituisce un centro (o null) per fotogramma.
export function trackBelt(frames, w, h, body, { minScore = 0.45 } = {}) {
  const out = frames.map(() => null);
  if (!frames.length || !(body > 0)) return out;
  const segD = (p, a, b) => { const vx = b.x - a.x, vy = b.y - a.y, L = vx * vx + vy * vy || 1; const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / L)); return Math.hypot(p.x - a.x - t * vx, p.y - a.y - t * vy); };
  const raw = frames.map(f => {
    if (!f.gray || !f.knee || !f.hip) return null;
    const k = f.knee, hp = f.hip, mid = { x: (k.x + hp.x) / 2, y: (k.y + hp.y) / 2 };
    const reject = c => segD(c, hp, k) < 0.5 * c.r || Math.hypot(c.x - mid.x, c.y - mid.y) < c.r || Math.hypot(c.x - hp.x, c.y - hp.y) < c.r;
    const c = findCircle(f.gray, w, h, { x: k.x, y: k.y + 0.1 * body, r: 0.35 * body }, 0.08 * body, 0.25 * body, undefined, reject);
    return c && c.score >= minScore ? { ...c, ox: c.x - k.x, oy: c.y - k.y } : null;
  });
  const ok = raw.filter(Boolean);
  if (ok.length < 5) return out;
  // il disco oscilla poco rispetto al ginocchio: via i cerchi lontani dalla posizione tipica
  const mx = median(ok.map(c => c.ox)), my = median(ok.map(c => c.oy));
  raw.forEach((c, i) => { if (c && Math.hypot(c.ox - mx, c.oy - my) <= 0.15 * body) out[i] = c; });
  return out;
}

// Segue un pezzo d'immagine (es. bilanciere, mani e disco in panca) da un fotogramma all'altro con la
// correlazione normalizzata: regge anche un disco visto di sbieco (un'ovale, non un cerchio).
// frames: [{ gray }]; start: indice del fotogramma di partenza; box: {x, y, w, h} in quel fotogramma
// (scala dei grigi). Restituisce il centro del pezzo (o null) per fotogramma.
export function trackPatch(frames, w, h, start, box, { search = 0.6, minScore = 0.5 } = {}) {
  const out = frames.map(() => null);
  const g0 = frames[start]?.gray; if (!g0) return out;
  const bw = Math.round(box.w), bh = Math.round(box.h);
  const bx = Math.round(box.x - bw / 2), by = Math.round(box.y - bh / 2);
  if (bx < 0 || by < 0 || bx + bw > w || by + bh > h || bw < 6 || bh < 6) return out;
  // modello (a passo 2 per andare veloce)
  const pts = [];
  for (let y = 0; y < bh; y += 2) for (let x = 0; x < bw; x += 2) pts.push([x, y, g0[(by + y) * w + bx + x]]);
  const m0 = pts.reduce((a, p) => a + p[2], 0) / pts.length;
  const s0 = Math.sqrt(pts.reduce((a, p) => a + (p[2] - m0) ** 2, 0)) || 1;
  const score = (g, x0, y0) => {
    let sum = 0, sq = 0, cross = 0;
    for (const [x, y, v] of pts) { const u = g[(y0 + y) * w + x0 + x]; sum += u; sq += u * u; cross += u * (v - m0); }
    const n = pts.length, varU = sq - sum * sum / n;
    return varU > 0 ? cross / (Math.sqrt(varU) * s0) : 0;
  };
  const rx = Math.round(search * 0.3 * bw), ry = Math.round(search * bh);
  const follow = step => {
    let px = bx, py = by;
    for (let i = start; i >= 0 && i < frames.length; i += step) {
      const g = frames[i].gray; if (!g) continue;
      let best = -1, bxx = px, byy = py;
      for (let y = Math.max(0, py - ry); y <= Math.min(h - bh, py + ry); y++)
        for (let x = Math.max(0, px - rx); x <= Math.min(w - bw, px + rx); x++) {
          const s = score(g, x, y); if (s > best) { best = s; bxx = x; byy = y; }
        }
      if (best >= minScore) { out[i] = { x: bxx + bw / 2, y: byy + bh / 2, score: best }; px = bxx; py = byy; }
    }
  };
  follow(1); follow(-1);
  return out;
}

// Stacco: si segue il disco nell'immagine (trackBar, partendo dalle mani dell'atleta) e
// l'altezza del bilanciere si prende da lui: le mani il modello le vede male (6139: 1 tirata su 5 dai
// polsi, 5 su 5 dal disco). Gambe e spalla restano giudicate sul corpo.
export function barFromPlate(clean, gray, gw, gh, vw, vh, shift) {
  const sc = gw / vw;
  const sh = i => shift?.[i] ? { x: shift[i].dx * vw, y: shift[i].dy * vh } : { x: 0, y: 0 };
  const vis = (l, k) => l[k]?.visibility ?? 0;
  const lens = clean.filter(f => f.lm).map(f => Math.hypot((f.lm[23].x - f.lm[27].x) * vw, (f.lm[23].y - f.lm[27].y) * vh) * 1.9).sort((a, b) => a - b);
  if (!lens.length) return null;
  const body = lens[lens.length >> 1] * sc;
  const seeds = clean.map((f, i) => {
    const l = f.lm; if (!l) return null;
    const k = vis(l, 15) >= vis(l, 16) ? 15 : 16; if (vis(l, k) < 0.5) return null;
    return { x: (l[k].x * vw + sh(i).x) * sc, y: (l[k].y * vh + sh(i).y) * sc };
  });
  const tr = trackBar(gray.map((g, i) => ({ gray: g, seed: seeds[i] })), gw, gh, body);
  if (tr.filter(Boolean).length < 0.4 * clean.length) return null;
  const py = i => tr[i] ? tr[i].y / sc - sh(i).y : NaN; // pixel del video, punti stabilizzati
  const offs = clean.map((f, i) => f.lm && Math.max(vis(f.lm, 15), vis(f.lm, 16)) > 0.6 && Number.isFinite(py(i)) ? Math.min(f.lm[15].y, f.lm[16].y) * vh - py(i) : NaN).filter(Number.isFinite).sort((a, b) => a - b);
  const off = offs.length ? offs[offs.length >> 1] : 0;
  const filled = clean.map((f, i) => {
    if (!f.lm) return f;
    const lm = f.lm.map(p => ({ ...p }));
    for (const k of [15, 16]) lm[k] = Number.isFinite(py(i)) ? { ...lm[k], y: (py(i) + off) / vh, visibility: Math.max(0.9, lm[k].visibility ?? 0) } : { ...lm[k], visibility: 0 };
    if (f.lm.orig) Object.defineProperty(lm, 'orig', { value: f.lm.orig });
    return { ...f, lm };
  });
  filled.barTracked = true;
  return { filled, found: tr.filter(Boolean).length, plateY: clean.map((_, i) => py(i)), body: body / sc, tr, gray, gw, gh, shY: clean.map((_, i) => sh(i).y * sc) };
}

// Il disco è rimasto a terra tra i fotogrammi i0 e i1? Dove l'inseguimento l'ha perso (lo cerca vicino
// alle mani, che salgono quando l'atleta si rialza senza bilanciere) lo si ricerca nell'ultimo punto
// in cui era. Restituisce quanti fotogrammi, in quanti si vede e di quanto sale (pixel dei grigi).
export function plateStayed(B, i0, i1) {
  const { tr, gray, gw, gh } = B; let last = null, n = 0;
  for (let i = i0; i >= 0; i--) if (tr[i]) { last = tr[i]; break; }
  // dove sta il disco quando il bilanciere è a terra (i cerchi seguiti più in basso): se l'ultimo visto era
  // a metà discesa, il disco appoggiato si cerca lì (9383: si rialza a mani vuote)
  const all = tr.filter(Boolean), maxY = all.length ? Math.max(...all.map(c => c.y)) : NaN;
  const low = all.filter(c => c.y >= maxY - 0.15 * c.r), mid = v => v.slice().sort((a, b) => a - b)[v.length >> 1];
  const ground = low.length ? { x: mid(low.map(c => c.x)), y: mid(low.map(c => c.y)), r: mid(low.map(c => c.r)) } : null;
  const ys = [];
  for (let i = i0; i <= i1; i++) {
    if (!gray[i]) continue; n++;
    let c = tr[i];
    for (const ref of [last, ground]) {
      if (c || !ref) continue;
      const f = findCircle(gray[i], gw, gh, { x: ref.x, y: ref.y, r: Math.max(4, 0.3 * ref.r) }, 0.88 * ref.r, 1.12 * ref.r);
      if (f && f.score >= 0.45) c = f;
    }
    if (c) { ys.push(c.y - (B.shY?.[i] || 0)); last = c; } // telefono mosso: si toglie lo spostamento
  }
  // quanto sale rispetto all'inizio (y piccola = più in alto), robusto ai cerchi ritrovati un po' spostati
  const srt = ys.slice().sort((a, b) => a - b), q = srt[Math.floor(0.1 * (srt.length - 1))];
  const first = ys.slice(0, 3).sort((a, b) => a - b)[Math.min(1, ys.length - 1)];
  // e deve stare dove appoggia il bilanciere, non su un cerchio fermo altrove (st3: un disco sullo sfondo)
  const med = srt[srt.length >> 1], gy = ground ? ground.y - (B.shY?.[tr.indexOf(low[0])] || 0) : NaN;
  return { n, seen: ys.length, rise: ys.length ? first - q : NaN, atGround: Number.isFinite(gy) && Math.abs(med - gy) <= 0.6 * ground.r };
}

// Panca ripresa dai piedi o dalla testa: il bilanciere è una linea orizzontale lunga tra le due mani
// (il disco si vede poco o niente). Si prende la fascia d'immagine tra le mani e si cerca, fotogramma per
// fotogramma, quanto si è spostata in su o in giù (correlazione del profilo verticale, mediato su tante
// colonne: regge anche se un pezzo è coperto). frames: [{ gray, hands: {xl, xr, y} | null }] (mani
// dell'atleta viste bene, scala dei grigi); arm = lunghezza del braccio nella stessa scala.
// Restituisce per fotogramma { y, score } (y = altezza del bilanciere) o null.
export function trackBarLine(frames, w, h, arm, { minScore = 0.6 } = {}) {
  const out = frames.map(() => null);
  // fotogramma di partenza: mani ben separate (vista dai piedi/testa) e bilanciere in alto (braccia tese)
  const ok = frames.map((f, i) => f.gray && f.hands && f.hands.xr - f.hands.xl > 0.8 * arm ? i : -1).filter(i => i >= 0);
  if (ok.length < 5) return out;
  const ys = ok.map(i => frames[i].hands.y).sort((a, b) => a - b), high = ys[Math.floor(0.2 * (ys.length - 1))];
  const st = ok.find(i => frames[i].hands.y <= high);
  const { xl, xr } = frames[st].hands;
  const x0 = Math.max(0, Math.round(xl + 0.15 * (xr - xl))), x1 = Math.min(w - 1, Math.round(xr - 0.15 * (xr - xl)));
  if (x1 - x0 < 6) return out;
  const half = Math.max(4, Math.round(0.12 * arm)), range = Math.round(0.9 * arm);
  const prof = (g, yc) => {
    if (yc - half < 0 || yc + half >= h) return null;
    const p = [];
    for (let y = yc - half; y <= yc + half; y++) { let s = 0; for (let x = x0; x <= x1; x++) s += g[y * w + x]; p.push(s / (x1 - x0 + 1)); }
    const m = p.reduce((a, v) => a + v, 0) / p.length; let n = 0;
    for (let k = 0; k < p.length; k++) { p[k] -= m; n += p[k] * p[k]; }
    n = Math.sqrt(n); return n > 1e-6 ? p.map(v => v / n) : null;
  };
  const y0 = Math.round(frames[st].hands.y);
  const tpl = prof(frames[st].gray, y0); if (!tpl) return out;
  const pass = (from, to, step) => {
    let prev = y0;
    for (let i = from; i !== to; i += step) {
      const g = frames[i].gray; if (!g) continue;
      let best = -2, by = prev;
      // il bilanciere è nelle mani: lo si cerca vicino alle mani (una barra ferma del rack alla stessa
      // altezza del bilanciere a braccia tese non si muove con loro); mani non viste: vicino a prima
      const hy = frames[i].hands ? Math.round(frames[i].hands.y) : null;
      const lo = hy != null ? hy - 0.3 * arm : prev - range / 2, hi = hy != null ? hy + 0.3 * arm : prev + range / 2;
      for (let y = Math.round(lo); y <= Math.round(hi); y++) {
        const p = prof(g, Math.round(y)); if (!p) continue;
        let s = 0; for (let k = 0; k < p.length; k++) s += p[k] * tpl[k];
        if (s > best) { best = s; by = Math.round(y); }
      }
      if (best >= minScore) { if (!out[i] || best > out[i].score) out[i] = { y: by, score: best }; prev = by; }
    }
  };
  pass(st, frames.length, 1); pass(st, -1, -1);
  return out;
}

// Panca vista dai piedi o dalla testa: l'altezza del bilanciere si prende dalla linea del bilanciere tra le
// mani (trackBarLine). Si usa solo se le mani si vedono ben separate quasi sempre (vista di traverso) e la
// linea si trova quasi ovunque; altrimenti null (si tengono i polsi).
export function barFromLine(clean, gray, gw, gh, vw, vh, shift) {
  const sc = gw / vw;
  const sh = i => shift?.[i] ? { x: shift[i].dx * vw, y: shift[i].dy * vh } : { x: 0, y: 0 };
  const lms = clean.filter(f => f.lm).map(f => f.lm);
  if (lms.length < 10) return null;
  const arms = lms.map(l => Math.hypot((l[11].x - l[13].x) * vw, (l[11].y - l[13].y) * vh) + Math.hypot((l[13].x - l[15].x) * vw, (l[13].y - l[15].y) * vh)).sort((a, b) => a - b);
  const arm = arms[arms.length >> 1] * sc;
  const hands = clean.map((f, i) => {
    const l = f.lm; if (!l || Math.min(l[15].visibility ?? 0, l[16].visibility ?? 0) < 0.5) return null;
    const a = (l[15].x * vw + sh(i).x) * sc, b = (l[16].x * vw + sh(i).x) * sc;
    return { xl: Math.min(a, b), xr: Math.max(a, b), y: ((l[15].y + l[16].y) / 2 * vh + sh(i).y) * sc };
  });
  const sep = hands.filter(h => h && h.xr - h.xl > 0.8 * arm).length / lms.length;
  if (sep < 0.9) return null;
  const tr = trackBarLine(gray.map((g, i) => ({ gray: g, hands: hands[i] })), gw, gh, arm);
  const found = tr.filter(Boolean).length;
  if (found < 0.8 * clean.length) return null;
  const filled = clean.map((f, i) => {
    if (!f.lm) return f;
    const lm = f.lm.map(p => ({ ...p }));
    const y = tr[i] ? (tr[i].y / sc - sh(i).y) / vh : NaN;
    for (const k of [15, 16]) lm[k] = Number.isFinite(y) ? { ...lm[k], y, visibility: Math.max(0.9, lm[k].visibility ?? 0) } : { ...lm[k], visibility: 0 };
    if (f.lm.orig) Object.defineProperty(lm, 'orig', { value: f.lm.orig });
    return { ...f, lm };
  });
  filled.barTracked = true;
  return { filled, found, sep };
}
