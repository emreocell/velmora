/** `lab=duello&ben=1`: çekimi kendi adına kaydolsun diye ayrı ad. */
import type { Lab } from '../contracts';
import duello from './duello';

const lab: Lab = { ...duello, start: (o) => { o.query.set('ben', '1'); return duello.start(o); } };
export default lab;
