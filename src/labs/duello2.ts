/** `lab=duello&ben=2`: aynı maçın öteki ekranı, kendi adıyla. */
import type { Lab } from '../contracts';
import duello from './duello';

const lab: Lab = { ...duello, start: (o) => { o.query.set('ben', '2'); return duello.start(o); } };
export default lab;
