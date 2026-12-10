// rifà il giudizio su tutti i video dai punti salvati e confronta con la verità
import fs from 'fs';
const S = process.env.DATI || '.', dir = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const { LIFTS } = await import(dir + '/engine.js');
const { pickPerson } = await import(dir + '/core.js');
const { stabilize } = await import(dir + '/motion.js');
const truth = JSON.parse(fs.readFileSync(new URL('./verita.json', import.meta.url)));
const only = process.argv[2];
let ok = 0, tot = 0, unc = 0, rOk = 0, rTot = 0;
for (const [id, lift] of fs.readFileSync(new URL('./video.txt', import.meta.url), 'utf8').trim().split('\n').map(l => l.split(' '))) {
  if (only && lift !== only) continue;
  const d = JSON.parse(fs.readFileSync(`${S}/out/${id}.raw.json`));
  const r = LIFTS[lift].analyze(pickPerson(stabilize(d.raw, d.shift), lift, d.vw, d.vh), d.vw, d.vh);
  const reps = r.reps || (r.verdict !== 'unclear' ? [{ verdict: r.verdict, cmd: r.command }] : []);
  const app = r.verdict === 'unclear' ? 'NON RIESCO' : reps.map(x => x.verdict === 'good' ? (x.cmd ? 'O' : 'G') : x.verdict === 'norep' ? 'N' : '?').join('');
  const tr = truth[id]; const n = r.verdict === 'unclear' ? 0 : reps.length;
  if (r.verdict === 'unclear') unc++;
  tot++; const good = n === tr.n; if (good) ok++;
  if (good) [...app].forEach((a, k) => { const m = tr.v[k]; if (!m || m === '?') return; rTot++; if ((m === 'N') === (a === 'N')) rOk++; });
  console.log((good ? ' ok ' : ' NO ') + id.padEnd(22) + lift.padEnd(9) + `${tr.n} ${tr.v}`.padEnd(13) + `${n} ${app}`.padEnd(16) + (r.verdict === 'unclear' ? r.warnings[0].slice(0, 60) : ''));
}
console.log(`numero giusto ${ok}/${tot} · non riesco ${unc} · verdetti (valida/no rep) giusti ${rOk}/${rTot}`);
