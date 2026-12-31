import { isId } from '../olcum/schema';
import { MIN_TIME } from './schema';
import type { Lang } from '../contracts';

const status = {
  tr: { wait: 'Gönderiliyor…', ok: 'Mesajın ulaştı. Teşekkürler!', error: 'Gönderilemedi. Lütfen yeniden dene.', empty: 'Lütfen bir mesaj yaz.' },
  en: { wait: 'Sending…', ok: 'Thanks! We got your message.', error: 'Couldn’t send your message. Please try again.', empty: 'Please enter a message.' },
};
const URL = '/hat/bildirim', request: RequestInit = {
  method: 'POST', mode: 'same-origin', credentials: 'omit', referrerPolicy: 'origin', redirect: 'error',
};
async function begin() {
  try {
    const result = await fetch(URL+'/basla',{ ...request, signal: AbortSignal.timeout(10000) });
    if (!result.ok) return null;
    const { form } = await result.json();
    return isId(form) ? { form, ready: performance.now()+MIN_TIME } : null;
  } catch { return null; }
}
export async function deliver(data: object, ticket: string): Promise<boolean> {
  try {
    const r = await fetch(URL,{ ...request, headers: { 'x-form': ticket }, body: JSON.stringify(data), signal: AbortSignal.timeout(20000) });
    return r.status === 204;
  } catch { return false; }
}

/** Yalnız başarılı gönderim yazıyı temizler. */
export function connect(form: HTMLFormElement, language: () => Lang, fields: () => object, sent?: () => void) {
  const send = form.querySelector<HTMLButtonElement>('[type=submit]')!, message = form.querySelector('textarea')!;
  const info = form.querySelector<HTMLElement>('[role=status]')!, trap = form.querySelector<HTMLInputElement>('[name=web]')!;
  let ticket: ReturnType<typeof begin> | null = null, busy = false;
  form.addEventListener('focusin', () => { if (!busy) ticket ??= begin(); });
  form.onsubmit = async e => {
    e.preventDefault();
    if (busy || send.disabled) return;
    if (!message.value.trim()) { info.textContent = status[language()].empty; message.focus(); return; }
    const data = { ...fields(), metin: message.value, web: trap.value };
    busy = send.disabled = true; form.inert = true;
    info.textContent = status[language()].wait;
    const key = await (ticket ?? begin());
    ticket = null;
    if (key && performance.now() < key.ready) await new Promise(done => setTimeout(done,Math.ceil(key.ready-performance.now())));
    const ok = key && await deliver(data,key.form);
    form.inert = busy = send.disabled = false;
    info.textContent = status[language()][ok ? 'ok' : 'error'];
    if (ok) { form.reset(); sent?.(); }
    else { ticket = begin(); send.focus(); }
  };
  return () => { if (!busy) info.textContent = ''; };
}
