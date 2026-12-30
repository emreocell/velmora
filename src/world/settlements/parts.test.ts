import { expect, it } from 'vitest';
import { catalogue, printCatalog } from './glb';
import { PART_SETS } from './parts';

it('katalog model dosyalarıyla aynı', async () => {
  await expect(printCatalog(await catalogue(PART_SETS))).toMatchFileSnapshot('./parts.json');
});
