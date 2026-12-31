import { connect } from '../bildir/form';
import { visit } from '../olcum/site';
import { language } from './metin';
import { page } from './sayfa';

visit();
page({
  title: 'Feedback · ' + document.querySelector('.logo')!.textContent, about: 'What did you enjoy? Where did you get stuck? Tell us about a problem or share an idea.',
  head: 'Feedback', kind: 'What would you like to share?', complaint: 'Complaint', idea: 'Suggestion', bug: 'Bug', like: 'I liked it',
  message: 'Your message', name: 'Name (optional)', email: 'Email (optional)', send: 'Send', more: 'Privacy',
  privacy: 'We only use your name and email to reply. Your message also reaches us by email. We delete the copy on our site after 180 days.',
});
const form = document.querySelector('form')!, message = form.querySelector('textarea')!;
const count = () => { document.getElementById('sayac')!.textContent = message.value.length + ' / 600'; };
message.oninput = count;
connect(form, language, () => {
  const data = new FormData(form);
  return { kaynak: 'site', tur: data.get('tur'), ad: String(data.get('ad')).trim() || undefined, eposta: data.get('eposta') || undefined };
}, count);
