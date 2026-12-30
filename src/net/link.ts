/** Taşıyıcının ortak yüzü. Oyun hangi bağlantının altında olduğunu bilmez; iletiler sıralı metindir. */
export interface Link {
  readonly open: boolean;
  send(text: string): void;
  close(): void;
  /** Tek dinleyici: gelen ileti ve kapanış. */
  listen(on: { message(text: string): void; close(): void }): void;
}
