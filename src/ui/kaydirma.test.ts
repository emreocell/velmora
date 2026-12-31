import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const src = join(import.meta.dirname, '..'), sheets = readdirSync(src, { recursive: true }).map(String).filter((f) => f.endsWith('.css') && !/^site[\\/]/.test(f));

it('oyunun hiçbir ekranında kaydırma çubuğu görünmez', () => {
  expect(sheets.length).toBeGreaterThan(5);
  expect(readFileSync(join(src, 'ui/ui.css'), 'utf8')).toMatch(/^\* \{ scrollbar-width: none; \}$/m);
  for (const f of sheets) expect(readFileSync(join(src, f), 'utf8').match(/scrollbar-(color|width: (?!none))[^;]*/g), f).toBeNull();
});
