// uso: node run.cjs <id> <lift>  → out/<id>.json (risultato) + out/<id>.raw.json (pose)
const { chromium } = require('playwright');
const fs = require('fs');
const [id, lift] = process.argv.slice(2);
const S = process.env.DATI || '.'; // cartella con webm/<id>.webm, risultati in out2/
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: 420, height: 860 } });
  p.on('pageerror', e => console.error('pageerror', e.message));
  await p.goto(`http://localhost:8933/goodlift/?debug&delegate=CPU&lift=${lift}${process.env.QS || ""}`);
  await p.waitForFunction(() => window.__goodlift);
  const T = Date.now();
  await p.setInputFiles('#file', `${S}/webm/${id}.webm`);
  await p.waitForFunction(() => (window.__goodlift.result && !window.__goodlift.live) || document.getElementById('scan-error')?.textContent, null, { timeout: 900000, polling: 1000 });
  const out = await p.evaluate(() => {
    const s = window.__goodlift, r = s.result?.result;
    return { err: document.getElementById('scan-error')?.textContent, vsub: document.getElementById('vsub')?.textContent,
      verdict: r?.verdict, lift: r?.lift, summary: r?.summary, warnings: r?.warnings,
      reps: (r?.reps || []).map(x => ({ n: x.n, verdict: x.verdict, reason: x.reason, cmd: x.cmd, borderline: x.borderline, score: x.score, speed: x.speed, rpe: x.rpe, start: x.start, focus: x.focus, end: x.end, checks: (x.checks || []).map(c => ({ id: c.id, status: c.status, detail: c.detail, value: c.value })) })),
      checks: (r?.checks || []).map(c => ({ id: c.id, status: c.status, detail: c.detail })),
      second: s.second && { why: s.second.why, used: s.second.used, verdict: s.second.verdict }, timing: s.timing };
  });
  out.secs = (Date.now() - T) / 1000;
  fs.writeFileSync(`${S}/out2/${id}.json`, JSON.stringify(out, null, 1));
  const raw = await p.evaluate(() => JSON.stringify({ raw: window.__goodlift.raw.map(f => ({ t: f.t, poses: f.poses })), shift: window.__goodlift.last?.prep?.shift, second: !!window.__goodlift.second?.used, vw: window.__goodlift.last?.vw, vh: window.__goodlift.last?.vh }));
  fs.writeFileSync(`${S}/out2/${id}.raw.json`, raw);
  console.log(id, lift, out.verdict, out.reps.length, out.vsub, out.secs + 's');
  await b.close();
})().catch(e => { console.error(id, 'ERR', e.message); process.exit(1); });
