import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COMMANDS } from '../core/bindings';
import { nearest, type Box } from './nav';
import { splitKeys, withoutKeys } from './keys';
import { COMMAND_TEXT, GROUPS } from './settings/text';

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.ts$/.test(e.name) && !/\.test\.ts$/.test(e.name) ? [join(dir, e.name)] : []));
const SOURCES = files('src').filter((f) => !/[\\/](labs|site)[\\/]/.test(f)).map((f) => [f.replaceAll('\\', '/'), readFileSync(f, 'utf8')] as const);
/** Ekrandaki sözler: iki dilli metinlerin dizgileri. */
const wordsOf = (source: string): string[] => [...source.matchAll(/\bt\(\s*('(?:[^'\\]|\\.)*'|`[^`]*`|"[^"]*")\s*,\s*('(?:[^'\\]|\\.)*'|`[^`]*`|"[^"]*")/g)].flatMap((m) => [m[1]!.slice(1, -1), m[2]!.slice(1, -1)]);
/** Yazılı tuş: "(E)", "[Tab]", "E'ye bas", "Press E", "Q ile". */
const FIXED = [/[([](?:[A-ZÇĞİÖŞÜ]|[1-4]|Tab|Shift|Ctrl|Space|Boşluk|(?:Sol|Sağ) tık|(?:Left|Right) click)(?:[ ,·–-]+\w+)*[)\]]/u, /(?<![\p{L}\d])(?:[A-ZÇĞİÖŞÜ]|Tab|Shift|Ctrl)(?:['’]\p{L}+)? (?:ile|tuşu|tuşuna|bas|basılı)(?!\p{L})/u, /(?:[Pp]ress|[Hh]old|[Hh]it) (?:[A-Z]|Tab|Shift|Ctrl|Space)(?![\w'])/];
/** Sabit girdi: Ctrl atanamadığı için adıyla anılır. */
const ALLOWED = /^Ctrl (?:atanamaz|cannot)/;

describe('ekrandaki tuş harfleri', () => {
  it('tarama elle yazılmış tuşu yakalar', () => {
    for (const bad of ['Konuş (E)', 'Tab basılı', "E'ye bas", 'Hold Tab', 'Press Q to swap', 'Büyüler (1 2 3)']) expect(FIXED.some((r) => r.test(bad)), bad).toBe(true);
    for (const good of ['Konuş {{key:interact}}', 'Hold on', 'Press a key', 'O ne?', 'A gust']) expect(FIXED.some((r) => r.test(good)), good).toBe(false);
  });
  it('hiçbir metin sabit tuş harfi taşımaz', () => {
    let seen = 0;
    for (const [file, source] of SOURCES) for (const text of wordsOf(source)) { seen++; if (!ALLOWED.test(text)) for (const r of FIXED) expect(r.test(text), `${file}: ${text}`).toBe(false); }
    expect(seen).toBeGreaterThan(300);
  });
  it('tuş yerleri var olan işleri gösterir', () => {
    let seen = 0;
    for (const [file, source] of SOURCES) for (const [, marks] of source.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\{\{key:([^}]*)\}\}/g)) if (!file.endsWith('core/keyNames.ts') && !file.endsWith('ui/keys.ts')) for (const c of marks!.split(' ')) { seen++; expect(COMMANDS, `${file}: ${marks}`).toContain(c); }
    expect(seen).toBeGreaterThan(30);
  });
  it('oyun tuş kodunu yalnız bağlamadan okur', () => {
    const own = /core\/(bindings|keyNames)\.ts$/;
    for (const [file, source] of SOURCES) if (!own.test(file)) expect(/['"](?:Key[A-Z]|Digit\d)['"]/.exec(source)?.[0], file).toBeUndefined();
  });
  it('dokunmatikte tuş yeri boşluğuyla birlikte kalkar', () => {
    expect(withoutKeys('Onunla konuş {{key:interact}}.')).toBe('Onunla konuş.'); expect(splitKeys('Seç {{key:fire frost}}')).toEqual(['Seç', 'fire frost', '']);
  });
  it('her işin ayarlarda bir satırı vardır', () => {
    const shown = ['fire', 'frost', 'wind', 'storm', 'seal', ...GROUPS.flatMap((g) => g.commands)]; expect([...shown].sort()).toEqual([...COMMANDS].sort()); expect(Object.keys(COMMAND_TEXT)).toHaveLength(COMMANDS.length);
  });
});

describe('serbest dizilişte gezinme', () => {
  const box = (x: number, y: number, w = 100, h = 40): Box => ({ left: x, top: y, right: x + w, bottom: y + h });
  const grid = [box(0, 0), box(200, 0), box(0, 100), box(200, 100), box(200, 200)];
  it('o yöndeki hizalı komşuya geçer, yoksa yerinde kalır', () => {
    expect(nearest(grid[0]!, grid, 'right')).toBe(1); expect(nearest(grid[0]!, grid, 'down')).toBe(2); expect(nearest(grid[4]!, grid, 'up')).toBe(3);
    expect(nearest(grid[0]!, grid, 'up')).toBe(-1); expect(nearest(grid[4]!, grid, 'left')).toBe(-1);
  });
});
