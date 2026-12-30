/** Ses labı: her sesi çizdirir, ölçer, tayfını gösterir; tıklayınca çalar. view=efekt|ortam|muzik|oyun|at, t = sayfa, dok=1 düzeltmeleri yazar. */
import type { Lab, RegionId } from '../contracts';
import { mixerError, renderDry, renderJourney, renderMusic, renderPlace, renderSound, renderWeather, scoreOf, stress, trimFor, type Beat } from '../audio/inspect';
import { analyse, type Report } from '../audio/measure';
import type { Mood, Section } from '../audio/music/compose';
import { SOUNDS } from '../audio/sounds';
import { PLACES } from '../audio/sounds/places';
import { renderHooves } from './nal';

interface Card { title: string; info: string; warn: boolean; buffer: AudioBuffer; image: HTMLCanvasElement; score?: Section; marks?: readonly Beat[] }
interface Grid { cols: number; rows: number }
const GRIDS: Record<string, Grid> = { efekt: { cols: 6, rows: 5 }, ortam: { cols: 3, rows: 6 }, muzik: { cols: 2, rows: 6 }, oyun: { cols: 1, rows: 2 }, at: { cols: 1, rows: 1 } };
const HEAD = 58, GAP = 10, TEXT = 34;
const INK = '#171a30', PANEL = '#20243f', GOLD = '#e3b34a', CREAM = '#ffe2a3', DIM = '#a9a6b8', RED = '#ff8a5c', TEAL = '#5fd0c4';
const RAMP = [[23, 26, 48], [58, 47, 99], [140, 62, 110], [214, 111, 74], [240, 184, 86], [255, 243, 201]] as const;
const FLOOR_DB = -96, TOP_DB = -22, LOW_HZ = 30, HIGH_HZ = 18000;
const PEAK_LIMIT = -1, TAIL_LIMIT = -55, FIRST_LIMIT = 0.02, DC_LIMIT = 0.002;

const paintSpectrum = (cols: readonly Float32Array[], rate: number): HTMLCanvasElement => {
  const H = 96; const c = document.createElement('canvas'); c.width = cols.length; c.height = H; const g = c.getContext('2d')!; const img = g.createImageData(cols.length, H); const n = cols[0]!.length;
  for (let y = 0; y < H; y++) {
    const at = (k: number): number => (LOW_HZ * (HIGH_HZ / LOW_HZ) ** (1 - k / H)) / (rate / 2) * n; const lo = Math.floor(at(y + 1)), hi = Math.max(lo + 1, Math.ceil(at(y)));
    cols.forEach((col, x) => {
      let p = 0; for (let i = lo; i < hi; i++) p = Math.max(p, col[i] ?? 0);
      const v = Math.min(0.999, Math.max(0, (10 * Math.log10(p + 1e-12) - FLOOR_DB) / (TOP_DB - FLOOR_DB))) * (RAMP.length - 1); const i = Math.floor(v), f = v - i, a = RAMP[i]!, b = RAMP[i + 1]!;
      for (let k = 0; k < 3; k++) img.data[(y * cols.length + x) * 4 + k] = a[k]! + (b[k]! - a[k]!) * f; img.data[(y * cols.length + x) * 4 + 3] = 255;
    });
  }
  g.putImageData(img, 0, 0); return c;
};
const line = (r: Report): string => `${r.peak.toFixed(1)} dBTP · ${r.loud.toFixed(1)} LUFS · ${r.rms.toFixed(0)} RMS · ${r.seconds.toFixed(1)} sn`;
const bands = (r: Report): string => r.bands.map((b) => Math.round(b * 100)).join('/');

const makeCard = (title: string, buffer: AudioBuffer, dry?: Report, columns = 200): Card => {
  const { report: r, spectrum } = analyse(buffer, columns); const edge = dry ?? r;
  const bad = [r.peak > PEAK_LIMIT && 'TEPE', dry && dry.tail > TAIL_LIMIT && 'SON', edge.first > FIRST_LIMIT && 'BAŞ', Math.abs(r.dc) > DC_LIMIT && 'DC'].filter(Boolean).join(' ');
  return { title, buffer, warn: !!bad, info: `${line(r)}|bant ${bands(r)}  dc ${(r.dc * 1e4).toFixed(1)}e-4${dry ? `  uç ${dry.head.toFixed(0)}/${dry.tail.toFixed(0)} dB` : ''} ${bad}`, image: paintSpectrum(spectrum, buffer.sampleRate) };
};

const CLOSE_UP = 0.3;
const opening = (b: AudioBuffer): AudioBuffer => {
  const out = new AudioBuffer({ length: Math.min(b.length, Math.round(CLOSE_UP * b.sampleRate)), numberOfChannels: b.numberOfChannels, sampleRate: b.sampleRate });
  for (let c = 0; c < b.numberOfChannels; c++) out.copyToChannel(b.getChannelData(c).slice(0, out.length), c);
  return out;
};

const REGIONS = Object.keys(PLACES) as RegionId[];
const JOURNEY: readonly Beat[] = [
  { at: 0, label: 'tarla' }, { at: 8, label: 'uçuş', scene: { mood: 'flight', speed: 26 }, run: (e) => { e.voices.play('fly_start'); } }, { at: 14, label: 'dönüş', scene: { turn: 1.6, speed: 40 } },
  { at: 18, label: 'iniş', scene: { mood: 'calm', speed: 0, turn: 0 }, run: (e) => { e.voices.play('fly_stop'); e.voices.play('land'); } },
  { at: 20, label: 'savaş', scene: { mood: 'combat' }, run: (e) => { e.voices.play('ink_hound_tell', { at: { x: 4, y: 0, z: -6 } }); } },
  ...[0, 0.5, 1].map((k): Beat => ({ at: 21.5 + k, label: '', run: (e) => { e.voices.play('sword_swing'); e.voices.play('sword_hit', { delay: 0.12, at: { x: 1, y: 0, z: -2 } }); } })),
  { at: 24, label: 'toplanma', run: (e) => { e.voices.play('staff_storm_cast'); e.voices.play('storm_gather', { delay: 0.5 }); } }, { at: 26.2, label: '', run: (e) => { e.voices.play('storm_hush'); e.mixer.duck(0.05, 1.1); } },
  { at: 27.35, label: 'VURUŞ', scene: { rain: 0.7 }, run: (e) => { const at = { x: 0, y: 0, z: -40 }; e.voices.play('bolt_strike', { at }); e.voices.play('staff_storm_hit', { at }); e.voices.play('ink_hound_down', { at }); } },
  { at: 35, label: 'kütüphane', scene: { mood: 'calm', region: 'rootlibrary', rain: 0 } },
];

const build = async (view: string, page: number, grid: Grid, ids: readonly string[]): Promise<Card[]> => {
  const cards: Card[] = [], size = grid.cols * grid.rows;
  if (view === 'efekt') for (const id of ids.slice(page * size, (page + 1) * size)) { const dry = await renderDry(id); const wet = await renderSound(id, dry.duration); cards.push(makeCard(id, wet, analyse(dry, 8).report, 120)); if (ids.length === 1) cards.push(makeCard(`${id}: ilk ${CLOSE_UP} sn`, opening(wet), undefined, 120), { ...makeCard(`${id}: kuru, sınırlayıcısız`, dry), warn: false }); }
  else if (view === 'ortam') {
    for (const r of REGIONS) for (const h of [13, 23]) cards.push(makeCard(`${r} ${h}:00`, await renderPlace(r, h, 24)));
    cards.push(makeCard('uçuş: hızlan, dön, süzül', await renderWeather(10, false)), makeCard('yağmur 0→1', await renderWeather(10, true)));
  } else if (view === 'muzik') {
    const list: [RegionId, Mood][] = [...REGIONS.map((r): [RegionId, Mood] => [r, 'calm']), ['goldenfield', 'flight'], ['windteeth', 'combat'], ['froststrait', 'guardian'], ['ashcrown', 'guardian'], ['observatory', 'finale']];
    for (const [r, m] of list) { const score = scoreOf(r, m); cards.push({ ...makeCard(`${r} · ${m} · ${score.notes.length} nota, sonra ${score.rest.toFixed(0)} sn sessizlik`, await renderMusic(r, m, Math.min(48, score.length + 3)), undefined, 420), score }); }
  } else if (view === 'at') { const { buffer, marks, table } = await renderHooves(); console.warn(table); cards.push({ ...makeCard('at', buffer, undefined, 900), marks }); }
  else { const j = await renderJourney(44, JOURNEY); cards.push({ ...makeCard(`oyun akışı · en çok ${j.voices} ses · işlemci %${(j.cost * 100).toFixed(1)}`, j.buffer, undefined, 900), marks: JOURNEY }); }
  return cards;
};

const drawWave = (g: CanvasRenderingContext2D, b: AudioBuffer, x: number, y: number, w: number, h: number): void => {
  const d = b.getChannelData(0), n = d.length / w; g.fillStyle = TEAL;
  for (let i = 0; i < w; i++) { let m = 0; for (let k = Math.floor(i * n); k < (i + 1) * n; k += 3) m = Math.max(m, Math.abs(d[k] ?? 0)); g.fillRect(x + i, y + h - m * h, 1, Math.max(1, m * h)); }
};
const drawScore = (g: CanvasRenderingContext2D, s: Section, seconds: number, x: number, y: number, w: number, h: number): void => {
  const color = { pluck: GOLD, flute: TEAL, strings: '#c98bd6', bell: '#dff3ff', drum: RED, bass: '#7f8bd8' };
  for (const n of s.notes) if (n.t < seconds) { g.fillStyle = color[n.inst]; g.globalAlpha = 0.35 + 0.65 * n.v; g.fillRect(x + (n.t / seconds) * w, y + h - ((n.midi - 30) / 66) * h, Math.max(2, (n.d / seconds) * w - 1), 2.5); } g.globalAlpha = 1;
};

const lab: Lab = {
  duration: 8,
  async start({ query, ctx }) {
    ctx.renderer.domElement.style.display = 'none';
    const view = query.get('view') ?? 'efekt', find = query.get('ara'), ids = Object.keys(SOUNDS).filter((id) => !find || id.includes(find)), grid = find ? { cols: 2, rows: 2 } : GRIDS[view] ?? GRIDS.efekt!;
    const pages = view === 'efekt' ? Math.max(1, Math.ceil(ids.length / (grid.cols * grid.rows))) : 1;
    const W = innerWidth, H = innerHeight, canvas = document.createElement('canvas'), scale = 2; canvas.width = W * scale; canvas.height = H * scale; canvas.style.cssText = `position:fixed;inset:0;width:${W}px;height:${H}px;cursor:pointer`; document.body.append(canvas);
    const g = canvas.getContext('2d')!; g.scale(scale, scale); const cw = (W - GAP * (grid.cols + 1)) / grid.cols, ch = (H - HEAD - GAP * grid.rows) / grid.rows; let page = 0;
    if (query.get('dok')) { const all: string[] = []; for (const id of Object.keys(SOUNDS)) all.push(`${id}: ${(await trimFor(id)).toFixed(1)}`); console.warn(`karışım ${(await mixerError()).toFixed(2)} dB; ${all.join(', ')}`); }
    const load = view === 'efekt' && query.get('yuk') !== '0' ? await stress() : null;
    const sheets = await Promise.all(Array.from({ length: pages }, (_, i) => build(view, i, grid, ids))); const flagged = sheets.flat().filter((c) => c.warn).map((c) => c.title);
    const draw = (): void => {
      g.fillStyle = INK; g.fillRect(0, 0, W, H); g.fillStyle = CREAM; g.font = '600 20px Georgia'; g.fillText(`Ses · ${view} · ${page + 1}/${pages}`, GAP, 26); g.fillStyle = DIM; g.font = '12px system-ui';
      g.fillText(`bant payı %: <60 / 60-250 / 250-2k / 2k-8k / >8k Hz · uyarı: ${flagged.join(', ') || 'yok'}`, GAP, 46);
      if (load) g.fillText(`yük: ${load.voices} ses + müzik + ortam = bir çekirdeğin %${(load.cost * 100).toFixed(1)} · bir sesi kurmak ${load.fire.toFixed(2)} ms`, W - 480, 24);
      sheets[page]!.forEach((c, i) => {
        const x = GAP + (i % grid.cols) * (cw + GAP), y = HEAD + Math.floor(i / grid.cols) * (ch + GAP); const wave = ch * 0.18, h = ch - TEXT - wave - 14; const [a, b] = c.info.split('|');
        g.fillStyle = PANEL; g.fillRect(x, y, cw, ch); g.drawImage(c.image, x, y + 16, cw, h); drawWave(g, c.buffer, x, y + 15 + h, Math.floor(cw), wave);
        if (c.score) drawScore(g, c.score, c.buffer.duration, x, y + 16, cw, h);
        for (const m of c.marks ?? []) if (m.label) { const mx = x + (m.at / c.buffer.duration) * cw; g.fillStyle = CREAM; g.fillRect(mx, y + 16, 1, h); g.fillText(m.label, mx + 4, y + 30); }
        g.fillStyle = c.warn ? RED : GOLD; g.font = '600 11px system-ui'; g.fillText(c.title, x + 5, y + 12); g.font = '10px system-ui'; g.fillStyle = CREAM; g.fillText(a!, x + 5, y + ch - 20, cw - 8); g.fillStyle = c.warn ? RED : DIM; g.fillText(b!, x + 5, y + ch - 7, cw - 8);
      });
    };
    let out: AudioContext | null = null, now: AudioBufferSourceNode | null = null;
    canvas.addEventListener('pointerdown', (e) => {
      const col = Math.floor((e.clientX - GAP) / (cw + GAP)), row = Math.floor((e.clientY - HEAD) / (ch + GAP)); if (row < 0) { page = (page + 1) % pages; draw(); return; }
      const card = sheets[page]![row * grid.cols + col]; if (!card) return; out ??= new AudioContext(); now?.stop(); now = out.createBufferSource(); now.buffer = card.buffer; now.connect(out.destination); now.start();
    });
    draw();
    return { update: (_dt, t) => { const p = Math.min(pages - 1, Math.max(0, Math.floor(t + 0.01))); if (navigator.webdriver && p !== page) { page = p; draw(); } }, reset: () => { page = 0; draw(); } };
  },
};
export default lab;
