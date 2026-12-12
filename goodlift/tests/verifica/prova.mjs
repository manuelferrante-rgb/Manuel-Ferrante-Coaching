// Prova veloce senza browser: rifà il giudizio dai punti salvati (punti/<id>.raw.json.gz) e lo
// confronta con i giudizi di Manuel (verita.json). Uso: node tests/verifica/prova.mjs [alzata|id]
// MOD=altro.js per provare un altro giudice con le stesse funzioni.
import fs from 'fs';
import zlib from 'zlib';
const here = new URL('.', import.meta.url).pathname, dir = new URL('../..', import.meta.url).pathname;
const { LIFTS } = await import(dir + (process.env.MOD || 'judge.js'));
const { pickPerson } = await import(dir + 'core.js');
const { stabilize } = await import(dir + 'motion.js');
const truth = JSON.parse(fs.readFileSync(here + 'verita.json'));
const only = process.argv[2], verbose = !!process.env.V;
let ok = 0, tot = 0, unc = 0, rOk = 0, rTot = 0;
const sym = r => r.verdict === 'good' ? (r.orange ? 'O' : 'G') : r.verdict === 'norep' ? 'N' : '?';
for (const [id, lift] of fs.readFileSync(here + 'video.txt', 'utf8').trim().split('\n').map(l => l.split(' '))) {
  if (only && lift !== only && id !== only) continue;
  const f = `${here}punti/${id}.raw.json.gz`;
  if (!fs.existsSync(f)) continue;
  const d = JSON.parse(zlib.gunzipSync(fs.readFileSync(f)));
  const r = LIFTS[lift].analyze(pickPerson(stabilize(d.raw, d.shift), lift, d.vw, d.vh), d.vw, d.vh);
  const reps = r.verdict === 'unclear' ? [] : (r.reps || [{ verdict: r.verdict, orange: r.orange ?? r.command }]);
  const app = r.verdict === 'unclear' ? 'NON RIESCO' : reps.map(sym).join('');
  const tr = truth[id], n = reps.length;
  if (r.verdict === 'unclear') unc++;
  tot++; const good = n === tr.n; if (good) ok++;
  let bad = 0;
  if (good) [...app].forEach((a, k) => { const m = tr.v[k]; if (!m || m === '?') return; rTot++; if ((m === 'N') === (a === 'N')) rOk++; else bad++; });
  const extra = r.verdict === 'unclear' ? r.warnings[0].slice(0, 60) : verbose ? reps.map(x => `${x.score ?? ''}[${x.verdict === 'norep' ? x.reason.slice(0, 25) : ''}${x.unclear ? x.unclear.slice(0, 25) : ''} k=${x.key?.m?.toFixed?.(2)} ${x.lock}]`).join(' ') : '';
  console.log((good ? (bad ? ' v  ' : ' ok ') : ' NO ') + id.padEnd(22) + lift.padEnd(9) + `${tr.n} ${tr.v}`.padEnd(13) + `${n} ${app}`.padEnd(16) + extra);
}
console.log(`numero giusto ${ok}/${tot} · non riesco ${unc} · verdetti (valida/no rep) giusti ${rOk}/${rTot}`);
