/** Doğrudan yol kapalıysa kullanılacak aktarıcının kısa ömürlü bilgisi. Alınamazsa oyun aktarıcısız sürer. */
const ADDRESS = '/hat/buz', WAIT_MS = 2500, KEEP_MS = 3 * 3600_000;
let kept: { at: number; servers: RTCIceServer[] } | undefined;

const isServer = (x: unknown): x is RTCIceServer => {
  const s = x as RTCIceServer | null;
  return !!s && Array.isArray(s.urls) && s.urls.length > 0 && s.urls.every(u => typeof u === 'string' && /^turns?:/.test(u)) && typeof s.username === 'string' && typeof s.credential === 'string';
};

export async function relays(): Promise<RTCIceServer[]> {
  if (kept && Date.now() - kept.at < KEEP_MS) return kept.servers;
  try {
    const r = await fetch(ADDRESS, { method: 'POST', signal: AbortSignal.timeout(WAIT_MS) }); if (!r.ok) return [];
    const { turn } = await r.json() as { turn?: unknown }, servers = Array.isArray(turn) ? turn.filter(isServer) : [];
    if (servers.length) kept = { at: Date.now(), servers };
    return servers;
  } catch { return []; }
}
