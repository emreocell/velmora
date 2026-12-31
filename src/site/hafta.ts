import { GAME } from '../config';
import { guardianName } from '../game/foe';
import type { List } from '../hafta/hat';
import { challenge, closes, PORTRAIT, weekOf } from '../hafta/kural';
import { readList } from '../hafta/liste';
import { countdown, RULE, WORDS } from '../hafta/metin';
import { rankings } from '../hafta/sira';
import { visit } from '../olcum/site';
import { language, say } from './metin';
import { page } from './sayfa';

visit();
page({
  ad: WORDS.title.en + ' · ' + GAME.name, baslik: WORDS.title.en, kalan: WORDS.left.en, oyna: 'Play',
  tanim: 'A new guardian and a new rule every Monday. Fight solo and earn a place in the top 50.',
  liste: 'Top 50', gecen: 'Last week’s top three', aciklama: 'Fight solo. Your fastest time counts.',
  donus: 'The guardian and the rule change every Monday at midnight in Istanbul.',
});

const find = (id: string) => document.getElementById(id)!;
let offset = 0, week = weekOf(Date.now()), list: List | null = null;
function show(): void {
  const { kind, rule } = challenge(week), last = challenge(week - 1);
  document.querySelector('h1')!.textContent = say(guardianName(kind)!);
  document.querySelector('img')!.src = import.meta.env.BASE_URL + 'site/anime/boss-' + PORTRAIT[kind] + '.avif';
  find('kural').textContent = say(RULE[rule]);
  find('once').textContent = say(guardianName(last.kind)!) + ' · ' + say(RULE[last.rule]);
  document.querySelector<HTMLAnchorElement>('.oyna')!.href = import.meta.env.BASE_URL + 'oyun?hafta&dil=' + language();
  rankings(find('bu'), language(), list?.top);
  rankings(find('gecen'), language(), list?.previous);
  tick();
}
async function refresh(): Promise<void> {
  list = await readList();
  if (list) offset = list.now - Date.now();
  week = weekOf(Date.now() + offset);
  show();
}
function tick(): void {
  const now = Date.now() + offset;
  if (week !== weekOf(now)) {
    list = null; week = weekOf(now); show(); void refresh(); return;
  }
  find('saat').textContent = countdown(closes(week) - now, language());
}
find('dil').addEventListener('click', show);
show(); void refresh();
window.setInterval(tick, 1000);
