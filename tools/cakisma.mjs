// node tools/cakisma.mjs [--test] · Ekran kartı gerekmez.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';

function test({ inspect, shotAt }) {
  for (const q of ['yer=1,,3', 'yer=1,2', 'yer=1,2,Infinity', 'uzak=-1', 'saat=24', 'aci=x']) {
    assert.throws(() => shotAt(new URLSearchParams(q)), /Geçersiz/);
  }
  const box = { x: 0, z: 0, bottom: 0, top: 1, halfX: 2, halfZ: 0.3, yaw: Math.PI / 2 };
  const wall = { name: 'duvar', kind: 'part', shapes: [box, box] };
  const barrel = (x, bottom = 0) => ({ name: 'fıçı', kind: 'part', shapes: [{ x, z: 1, bottom, top: bottom + 1, radius: 0.5 }] });
  const check = (...items) => inspect(items, { heightAt: () => 0 });
  assert.equal(check(wall, barrel(0.72)).length, 0);
  assert.equal(check(wall, barrel(0.25))[0].depth, 0.55);
  assert.equal(check(wall, barrel(0.25)).length, 1);
  assert.equal(check(wall, barrel(0, 1)).length, 0);
  assert.equal(check(wall, { ...wall, shapes: [{ ...box, x: 1 }] }).length, 0);
  assert.equal(check(barrel(0), barrel(0.5))[0].depth, 0.5);
  assert.equal(check({ ...barrel(0), kind: 'npc', hours: 1n }, { ...barrel(0), kind: 'npc', hours: 2n }).length, 0);
  assert.equal(check({ ...barrel(0), kind: 'npc', hours: 1n }, { ...barrel(0), kind: 'npc', hours: 1n << 24n }).length, 0);
  assert.equal(check({ ...barrel(0), name: 'bolge/ashcrown/bazalt-1' }, { ...barrel(0), name: 'bolge/ashcrown/bazalt-2' }).length, 0);
  assert.equal(check({ ...barrel(0), name: 'koy/duvar', held: true }, { ...barrel(0.6), name: 'koy/fici' }).length, 0);
  assert.equal(check({ ...barrel(0), kind: 'rock' }, { ...barrel(0), kind: 'rock' }).length, 1);
  assert.equal(check({ ...barrel(0, 1), base: 1 })[0].type, 'havada');
  assert.equal(check({ ...barrel(0, -0.65), base: -0.65 })[0].type, 'gömülü');
  assert.equal(check({ ...barrel(0, -0.06), base: -0.06 }).length, 0);
}

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true }, logLevel: 'error' });
try {
  const lab = await vite.ssrLoadModule('/src/labs/cakisma.ts');
  test(lab);
  const data = async (name) => new Uint8Array(await readFile(new URL('../public/world/' + name, import.meta.url))).buffer;
  const report = await lab.scan(await data('yukseklik.bin'), await data('haritalar.bin'));
  const high = report.findings.filter((f) => f.confidence === 'yüksek');
  if (process.argv.includes('--test')) {
    assert.deepEqual(high, [], 'Yüksek güvenli çakışma var');
    const crates = report.findings.filter((f) => f.a === 'koy/sandik' && f.b === f.a && Math.hypot(f.x - 11, f.z - 524) < 3);
    assert.deepEqual(crates, [], 'Atölyenin önündeki sandıklar birbirine giriyor');
    const poplar = report.findings.filter((f) => f.b === 'ağaç/poplar' && Math.hypot(f.x - 14.4, f.z - 556) < 3);
    assert.deepEqual(poplar, [], 'Kavak sundurmanın içinden geçiyor');
    assert.equal(report.queries.length, 12);
    for (const q of report.queries) lab.shotAt(new URLSearchParams(q));
    console.log('Çakışma sınamaları geçti.');
  } else {
    await mkdir('shots', { recursive: true });
    await writeFile('shots/cakisma.json', JSON.stringify(report, null, 2) + '\n');
    const rows = report.findings.map((f) => `${f.region} (${f.x}, ${f.z})  ${f.a} / ${f.b}  ${f.type}  ${f.depth.toFixed(2)} m  ${f.confidence}`);
    const commands = report.queries.map((q, i) => `node tools/shot.mjs --lab cakisma --query "${q}" --t 0 --size 1920x1080 --q high --out shots/cakisma-${i + 1}`);
    const total = Object.values(report.counts).reduce((n, count) => n + count, 0);
    const medium = report.findings.filter((f) => f.confidence === 'orta').length;
    const summary = `${total} nesne ve durak, ${rows.length} aday (${high.length} yüksek, ${medium} orta, ${rows.length - high.length - medium} düşük)`;
    const known = report.known.map((f) => `${f.region} (${f.x}, ${f.z})  ${f.depth.toFixed(2)} m  ${f.reason}`);
    const list = [summary, 'Bölge (x, z)  Nesneler  Durum  Derinlik  Güven', ...rows, '', 'Bilinen birleşimler', ...known, '', 'Öncelikli çekimler', ...commands].join('\n');
    await writeFile('shots/cakisma.txt', list + '\n');
    console.log(list);
  }
} finally { await vite.close(); }
