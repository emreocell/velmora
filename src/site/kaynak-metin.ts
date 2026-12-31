/** Kaynak ve 404 sayfalarının İngilizcesi; Türkçesi kendi HTML'lerindedir. */
import { GAME } from '../config';

export const SOURCES: Record<string, string> = {
  ad: `Credits: ${GAME.name}`, tanim: 'Ready-made parts used in the game: the horse model, motion libraries, typefaces and code libraries, their authors and licences.',
  baslik: 'Credits', giris: 'Everything in the game that is someone else\'s work is listed here. Anything not on the list was made for this game.',
  at: 'The horse you ride. Modified: body simplified and reproportioned, textures repainted from scratch, skeleton reduced to 56 bones, mane, tail and tack added; gallop and trot transferred to the new skeleton, the other movements derived from them.',
  hareket1: 'Body motion in the hero\'s walk, jog, full sprint, side and back steps, jump, landing, roll and swimming clips.',
  hareket2: 'Body motion in three sword strikes, the fall onto the back and getting up. Neither library\'s model nor files are in the game; the clips needed were transferred to the hero\'s skeleton and combined with hand-written poses.',
  yazi: 'Typefaces', yaziSoz: 'Each belongs to its own project authors.',
  kod: 'Code libraries', kodUc: '(rendering),', kodAg: '(one-on-one connection). Each belongs to its own authors.',
  gizli: 'Privacy', gizliNe: 'To improve the site and game, we use a random browser ID to measure referral source, country, device and GPU family, performance, errors, settings, input type, progress, combat, matches and films watched. We group deaths into 32-metre squares. We keep records for 90 days and anonymous daily totals indefinitely. We never include IP addresses in statistics.',
  gizliKapat: 'Turn off Send play statistics in the game settings to opt out. We also honour DNT and GPC.',
  sohbet: 'Room chat only goes to the players in that room. We do not keep the messages.',
  bildirim: 'Feedback is optional. In-game reports include your position, view, quest and technical details. We only send screenshots with your permission and keep them for 60 days. Your message also reaches us by email, with any name and email you give us on the site for a reply. We delete the copy on our site after 180 days.',
};
export const MISSING: Record<string, string> = { ad: `Page not found: ${GAME.name}`, tanim: 'There is no page at this address.', baslik: 'This road leads nowhere.', giris: 'The address may have changed or been mistyped.', don: 'Back to the home page' };
