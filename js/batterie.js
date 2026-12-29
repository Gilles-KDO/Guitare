/* Batterie : sons fabriqués ici, styles écrits en grilles. k grosse caisse, s caisse claire, b bord, c charley, o charley ouvert, r ride. Un chiffre = une case, x fort, - doux. */
const F = 44100;
export const STYLES = {
  rock: { n: 'Rock', sub: 4, k: 'x.......x.x.....', s: '....x.......x...', c: 'x.-.x.-.x.-.x.-.' },
  pop: { n: 'Pop', sub: 4, k: 'x......xx.......', s: '....x.......x...', c: '-.-.-.-.-.-.-.-.' },
  ballade: { n: 'Ballade', sub: 4, k: 'x.......x.......', b: '....x.......x...', c: '--------------- ' },
  lourd: { n: 'Hard rock', sub: 4, k: 'x.x.....x.x...x.', s: '....x.......x...', o: 'x...x...x...x...' },
  lent: { n: 'Rock lent, demi-temps', sub: 4, k: 'x.....x.........', s: '........x.......', c: 'x.-.x.-.x.-.x.-.' },
  disco: { n: 'Disco', sub: 4, k: 'x...x...x...x...', s: '....x.......x...', o: '..x...x...x...x.' },
  funk: { n: 'Funk', sub: 4, k: 'x.x...x..x....x.', s: '....x..-.-..x...', c: 'x-x-x-x-x-x-x-x-' },
  reggae: { n: 'Reggae', sub: 4, k: '........x.......', b: '........x.......', c: '..x...x...x...x.' },
  shuffle: { n: 'Blues shuffle', sub: 3, k: 'x....-x....-', s: '...x.....x..', r: 'x.-x.-x.-x.-' },
  douze: { n: 'Ballade ternaire (12/8)', sub: 3, k: 'x....xx.....', s: '...x.....x..', c: 'x--x--x--x--' },
  valse: { n: 'Valse, 3 temps', temps: 3, sub: 2, k: 'x.....', b: '..x.x.', r: 'x.-.-.' },
  bossa: { n: 'Bossa', sub: 4, k: 'x..-x..-x..-x..-', b: 'x..x..x...x..x..', c: '-.-.-.-.-.-.-.-.' },
};
const VOIX = {
  k: [.32, (t, r) => Math.sin(2 * Math.PI * (48 * t + 5.5 * (1 - Math.exp(-t * 28)))) * Math.exp(-t * 13) * 1.05],
  s: [.22, (t, r) => (.55 * r() * Math.exp(-t * 20) + .4 * Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t * 26)) * .8, .35],
  b: [.08, (t, r) => (Math.sin(2 * Math.PI * 820 * t) + .5 * Math.sin(2 * Math.PI * 1530 * t)) * Math.exp(-t * 75) * .5],
  c: [.06, (t, r) => r() * Math.exp(-t * 75) * .42, .93], o: [.35, (t, r) => r() * Math.exp(-t * 11) * .3, .93],
  r: [.5, (t, r) => (.2 * r() + .16 * Math.sin(2 * Math.PI * 3170 * t) + .12 * Math.sin(2 * Math.PI * 4310 * t)) * Math.exp(-t * 9) * .55, .8],
  t: [.35, (t, r) => Math.sin(2 * Math.PI * (105 * t + 3 * (1 - Math.exp(-t * 18)))) * Math.exp(-t * 10) * .9], z: [1.4, (t, r) => r() * Math.exp(-t * 3.2) * .34, .85],
};
const sons = {};
/* Filtre passe-haut léger (3e valeur) : sans lui, le bruit des cymbales serait sourd. */
function son(ac, v) {
  if (sons[v]?.ac === ac) return sons[v].b; const [d, f, haut] = VOIX[v], n = Math.round(F * d), b = ac.createBuffer(1, n, F), x = b.getChannelData(0); let g = 12345, p = 0, y = 0; const alea = () => (g = (g * 1103515245 + 12345) % 2147483648) / 1073741824 - 1;
  for (let i = 0; i < n; i++) { const t = i / F; let e = f(t, alea); if (haut) { y = haut * (y + e - p); p = e; e = y; } x[i] = e * Math.min(1, t / .0015) * Math.min(1, (d - t) / .01); }
  sons[v] = { ac, b }; return b;
}
export function coup(ac, sortie, v, quand, vol) { const o = ac.createBufferSource(), g = ac.createGain(); o.buffer = son(ac, v); g.gain.value = vol; o.connect(g).connect(sortie); o.start(Math.max(ac.currentTime, quand)); }
/* Ce qui sonne sur une case. casse = une mesure de relance toutes les N mesures, avec une cymbale au retour. */
export function frappes(id, mesure, pas, casse = 0) {
  const s = STYLES[id] || STYLES.rock, long = (s.temps || 4) * s.sub, l = [], relance = casse && mesure % casse === casse - 1 && pas >= long - s.sub;
  if (relance) { const q = pas - (long - s.sub); l.push([q < s.sub / 2 ? 's' : 't', .7 + .3 * q / s.sub]); if (!q) l.push(['k', .9]); return l; }
  for (const v of 'ksbcor') { const c = s[v]?.[pas]; if (c === 'x' || c === '-') l.push([v, c === 'x' ? 1 : .5]); }
  if (casse && mesure && !(mesure % casse) && !pas) l.push(['z', .9]); return l;
}
