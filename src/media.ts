/** Yalnız tarayıcının akıttığı dosyalar. Afiş ve kısa sesler site kökünde kalır. */
const remote = (import.meta.env.MEDYA_URL as string).trim().replace(/\/+$/, '');
export const media = (path: string): string => (remote ? remote + '/' : import.meta.env.BASE_URL) + path;

export function prepareStream(element: HTMLMediaElement): void {
  if (remote) element.crossOrigin = 'anonymous';
}

export function musicStream(path: string): HTMLAudioElement {
  const audio = new Audio();
  prepareStream(audio);
  audio.src = media(path);
  return audio;
}
