import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

test('the server opens this month and last month only, and today’s printable only', { skip: spawnSync('php', ['-v']).status !== 0 && 'needs PHP' }, async () => {
  const box = mkdtempSync(path.join(tmpdir(), 'daily-'));
  const list = ['2027-02-28', '2027-03-01', '2027-03-31', '2027-04-30', '2027-05-01'].map((date, i) => ({ date, fit: 'F' + i, print: { id: 'P' + i, title: 'P' } }));
  writeFileSync(path.join(box, 'days.json'), JSON.stringify(list));
  for (const [k, e, l] of [['art', 'webp', 'F'], ['mask', 'png', 'F'], ['print', 'pdf', 'P']]) { mkdirSync(path.join(box, k)); for (let i = 0; i < 5; i++) writeFileSync(path.join(box, k, `${l}${i}.${e}`), k + i); }
  const php = spawn('php', ['-S', '127.0.0.1:8123', '-t', 'src/daily'], { env: { ...process.env, DAILY_DIR: box, DAILY_TODAY: '2027-04-30' }, stdio: 'ignore' });
  try {
    const get = async (q) => { for (let i = 0; ; i++) try { const r = await fetch('http://127.0.0.1:8123/' + q); return [r.status, await r.text(), r.headers]; } catch (e) { if (i > 40) throw e; await new Promise((ok) => setTimeout(ok, 100)); } };
    const seen = JSON.parse((await get('days.php'))[1]);
    assert.deepEqual(seen.days.map((d) => [d.fit, d.print?.id]), [['F1', undefined], ['F2', undefined], ['F3', 'P3']]);
    const status = async (id, kind) => (await get(`file.php?id=${id}&kind=${kind}`))[0];
    assert.deepEqual(await Promise.all([0, 1, 2, 3, 4].map((i) => status('F' + i, 'art'))), [404, 200, 200, 200, 404]);
    assert.deepEqual(await Promise.all([0, 1, 2, 3, 4].map((i) => status('P' + i, 'print'))), [404, 404, 404, 200, 404]);
    assert.equal(await status('F4', 'mask'), 404);
    assert.match((await get('file.php?id=P3&kind=print'))[2].get('content-disposition'), /Fits-That-Wow-2027-04-30\.pdf/);
    for (const q of ['file.php', 'file.php?id=../days&kind=art', 'file.php?id[]=F1&kind=art', 'file.php?id=F1&kind=../days', 'file.php?id=F1%0A&kind=art']) assert.equal((await get(q))[0], 404, q);
  } finally { php.kill(); rmSync(box, { recursive: true }); }
});
