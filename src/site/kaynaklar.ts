import { visit } from '../olcum/site';
import { feedbackLinks } from './bag';
import { SOURCES } from './kaynak-metin';
import { page } from './sayfa';

page(SOURCES);
feedbackLinks();
visit();
