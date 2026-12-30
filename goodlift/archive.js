// ¿oodLift — archivio delle alzate (per vedere chi usa l'app e correggere gli errori).
// Copyright (C) 2026 Manuel Ferrante Coaching — AGPL-3.0-or-later (vedi LICENSE).
//
// Gratis e senza scadenza sul Google Drive di Manuel, tramite un piccolo script Google
// (archivio-drive.gs, da pubblicare una volta come "app web"):
//   - una riga in un Foglio Google per ogni alzata: data, telefono anonimo, alzata, verdetti, punteggi,
//     velocità, RPE, durata (così si vede quante persone lo usano);
//   - nella cartella "GoodLift archivio" su Drive: i punti del corpo compressi (~100-300 KB, per rifare il
//     giudizio e correggere gli errori) e una copia del video molto leggera (240 px, ~150 kbit/s:
//     ~0,5-1 MB ogni 30 s), registrata mentre il replay gira la prima volta.
// Nessuna chiave nel sito: l'indirizzo dello script accetta solo nuove alzate. Se è vuoto l'archivio è
// spento e la nota sotto ai bottoni non compare.

export const ARCHIVE_URL = 'https://script.google.com/macros/s/AKfycbxj94UYLuX8wKpNzq2pNVz3hC8nu3VjkWa4nZ-G_2gDAwRNuITy1gPbKGDylwOnRM20rg/exec'; // script "archivio-drive.gs" pubblicato da Manuel il 21 dic
export const archiveOn = () => !!ARCHIVE_URL;

// telefono anonimo: un numero a caso salvato nel telefono, per contare le persone (non chi sono)
// da dove arriva chi usa l'app (utm_source/utm_medium del link: bio, storie…), ricordato sul telefono
function source() {
  try {
    const q = new URLSearchParams(location.search), src = [q.get('utm_source'), q.get('utm_medium')].filter(Boolean).join('/');
    if (src) localStorage.setItem('goodlift-src', src.slice(0, 40));
    return localStorage.getItem('goodlift-src') || '';
  } catch { return ''; }
}
const SRC = source();

function deviceId() {
  try {
    let id = localStorage.getItem('goodlift-device');
    if (!id) { id = crypto.randomUUID(); localStorage.setItem('goodlift-device', id); }
    return id;
  } catch { return null; }
}
async function gzip(text) {
  if (!('CompressionStream' in window)) return new Blob([text]);
  return new Blob([await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()]);
}
const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(blob); });
// Lo script Google non risponde alle richieste "di controllo" dei browser: si manda come testo semplice
// e non si legge la risposta (va bene: è solo un invio).
const send = body => fetch(ARCHIVE_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) });
const r3 = x => Math.round(x * 1000) / 1000;

// Salva risultato e punti. Restituisce l'id (per agganciare poi il video), o null.
export async function saveResult({ result, raw, vw, vh, total, second }) {
  if (!archiveOn()) return null;
  try {
    const id = crypto.randomUUID();
    const reps = (result.reps || []).map(r => `${r.n}:${r.verdict === 'good' ? (r.orange ? 'O' : 'G') : r.verdict === 'norep' ? 'N' : '?'}${r.score ?? ''}${r.speed != null ? ` ${r.speed.toFixed(2)}m/s` : ''}${r.rpe != null ? ` RPE${r.rpe}` : ''}`).join(' | ');
    // punti del corpo di tutte le persone viste (per rifare la scelta dell'atleta), arrotondati
    const pts = JSON.stringify({ vw, vh, lift: result.lift, raw: raw.map(f => ({ t: r3(f.t), p: (f.poses || []).map(lm => lm.map(q => [r3(q.x), r3(q.y), Math.round((q.visibility ?? 1) * 100) / 100])) })) });
    await send({
      kind: 'alzata', id, device: deviceId(), lift: result.lift, verdict: result.verdict, score: result.score ?? '',
      reps, why: (result.reps || []).filter(r => r.verdict === 'norep').map(r => `${r.n}: ${r.reason}`).join(' | '),
      seconds: Math.round(total), secondEye: !!second, ua: navigator.userAgent.slice(0, 160), lang: navigator.language + (SRC ? ' · ' + SRC : ''),
      points: await b64(await gzip(pts)),
    });
    return id;
  } catch (e) { console.warn('archivio', e); return null; }
}

// Copia leggera del video registrata mentre il replay gira (fino alla fine del pezzo con l'alzata).
// Restituisce { draw(video), stop() }: draw va chiamato a ogni fotogramma del replay.
// Copia leggera del video (240 px, ~150 kbps) per l'archivio, con un video nascosto che riproduce il pezzo
// dell'alzata. Parte subito dopo il verdetto, da sola (prima serviva guardare il replay fino in fondo: chi chiudeva
// prima non mandava niente, gruppo Telegram 30 dic). Non durante l'analisi: lì rallentava il verdetto di ~5 s.
// Se la persona chiude o cambia app prima della fine, si manda il pezzo registrato fin lì.
// Restituisce { send(id), stop() }: send manda la copia (appena pronta) legata alla riga con quell'id.
export function videoCopy(url, range) {
  if (!archiveOn() || !url || !('MediaRecorder' in window)) return null;
  const c = document.createElement('canvas');
  if (!c.captureStream) return null;
  const type = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(m => MediaRecorder.isTypeSupported?.(m));
  if (!type) return null;
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
  v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
  document.body.appendChild(v);
  let rec = null, chunks = [], done = false, raf = 0, to = 90, cancelled = false, ready;
  const from = Math.max(0, (range?.[0] ?? 0) - 0.5), end = Number.isFinite(range?.[1]) ? range[1] + 0.5 : Infinity;
  const onHide = () => { if (document.hidden) stop(); };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', onHide);
  const blobP = new Promise(r => { ready = r; });
  const stop = (cancel = false) => {
    if (cancel) cancelled = true;
    if (done) return; done = true; cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange', onHide); window.removeEventListener('pagehide', onHide);
    try { if (rec && rec.state !== 'inactive') { rec.requestData?.(); rec.stop(); } else ready(null); } catch { ready(null); }
    try { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); } catch { /* niente */ }
  };
  const tick = () => {
    if (done) return;
    if (v.videoWidth && !v.paused) c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    if (v.ended || v.currentTime >= to) return stop();
    raf = requestAnimationFrame(tick);
  };
  v.addEventListener('loadedmetadata', async () => {
    to = Math.min(end, v.duration || Infinity, from + 90); // al massimo 90 s
    c.width = 240; c.height = Math.round(240 * v.videoHeight / v.videoWidth / 2) * 2;
    if (from > 0) try { v.currentTime = from; await new Promise(r => v.addEventListener('seeked', r, { once: true })); } catch { /* niente */ }
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    rec = new MediaRecorder(c.captureStream(15), { mimeType: type, videoBitsPerSecond: 150000 });
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => ready(cancelled ? null : new Blob(chunks, { type: type.split(';')[0] }));
    rec.start(1000);
    try { await v.play(); } catch { return stop(); }
    tick();
  }, { once: true });
  v.addEventListener('error', () => stop(), { once: true });
  v.src = url;
  return {
    stop: () => stop(true),
    async send(id) {
      const blob = await blobP;
      if (id && blob && blob.size > 2000 && blob.size < 8e6) send({ kind: 'video', id, ext: type.includes('mp4') ? 'mp4' : 'webm', data: await b64(blob) }).catch(() => {});
    },
  };
}
