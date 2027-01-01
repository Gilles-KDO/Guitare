/* Réunit le suivi de deux appareils. base = dernière version commune, ici = cet appareil, la = l'espace partagé. Sans écran ni réseau, testé. */
const objet = x => !!x && typeof x === 'object' && !Array.isArray(x);
/* Même contenu, quel que soit l'ordre des clés. Une clé vide (undefined) compte comme absente. */
export function pareil(a, b) {
  if (a === b) return true; if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => pareil(x, b[i]));
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every(k => pareil(a[k], b[k]));
}
const liste = x => Array.isArray(x) && x.every(y => objet(y) && y.id != null), parId = l => Object.fromEntries((l || []).map(x => [x.id, x]));
/* Ce qui forme un tout : une leçon, un statut, un objectif, un passage ou une séance ne se mélangent pas à moitié. */
const entier = c => c.length === 3 && c[0] === 'etat' && ['items', 'chansons', 'buts', 'repos', 'boucles', 'perso'].includes(c[1]) || c.length === 2 && c[0] === 'journal';
const SEP = '\u001f', chemin = c => c.join(SEP);
const descend = (b, i, l, c) => { if (entier(c)) return ''; const v = [b, i, l].filter(x => x !== undefined); return v.length && v.every(objet) ? 'objet' : v.length && v.every(liste) ? 'liste' : ''; };
/* Chemins modifiés ici depuis la dernière version commune, avec leur valeur. */
export function changes(b, i, c = [], r = []) {
  if (pareil(b, i)) return r; const g = descend(b, i, undefined, c);
  if (!g) { r.push([chemin(c), i]); return r; }
  const [x, y] = g === 'liste' ? [parId(b), parId(i)] : [b || {}, i || {}];
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) changes(x[k], y[k], [...c, k], r);
  return r;
}
const empreinte = v => { const s = JSON.stringify(v) ?? ''; let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h + '.' + s.length; };
/* Note l'heure de chaque changement fait ici, pour savoir lequel est le dernier. */
export function dater(b, i, dates, t = Date.now()) {
  const d = {}; for (const [k, v] of changes(b, i)) { const e = empreinte(v); d[k] = dates?.[k]?.[1] === e ? dates[k] : [t, e]; } return d;
}
/* Les deux ont changé la même chose : le dernier changement gagne. Une leçon finie ou reprise passe avant une simple prolongation automatique. */
function choisir(b, i, l, c, o) {
  if (c[0] === 'etat' && c[1] === 'items' && c.length === 3) { const a = !!i?.fait !== !!b?.fait, z = !!l?.fait !== !!b?.fait; if (a !== z) return a ? i : l; }
  if (c[0] === 'journal' || c[1] === 'perso' || c[1] === 'boucles') { if (i === undefined) return l; if (l === undefined) return i; }
  const k = chemin(c), a = o.ici?.[k]?.[0] || 0, z = o.la?.[k] || 0; return a === z ? o.prefere === 'ici' ? i : l : a > z ? i : l;
}
function unir(b, i, l, c, o) {
  if (pareil(i, l) || pareil(b, l)) return i; if (pareil(b, i)) return l;
  const g = descend(b, i, l, c); if (!g || i === undefined || l === undefined) return choisir(b, i, l, c, o);
  const [x, y, z] = g === 'liste' ? [b, i, l].map(parId) : [b || {}, i, l], r = {};
  const cles = [...new Set([...(g === 'liste' ? i.map(q => String(q.id)) : Object.keys(y)), ...(g === 'liste' ? l.map(q => String(q.id)) : Object.keys(z))])];
  for (const k of cles) { const v = unir(x[k], y[k], z[k], [...c, k], o); if (v !== undefined) r[k] = v; }
  return g === 'liste' ? cles.filter(k => k in r).map(k => r[k]) : r;
}
/* Un autre programme (nouveau trimestre) remplace l'ancien d'un bloc : deux programmes ne se mélangent pas. */
const autre = (a, b) => !!a && !!b && (a.nom !== b.nom || a.debut !== b.debut);
/* o.ici = dates d'ici (voir dater), o.la = dates de l'espace partagé, o.prefere = « ici » ou « la » quand rien ne permet de trancher. */
export function fusionner(base, ici, la, o = {}) {
  const b = base || {}; if (!autre(ici.programme, la.programme)) return unir(b, ici, la, [], o);
  const { programme: p, ...i } = ici, { programme: q, ...l } = la, { programme: a, ...z } = b, t = d => Math.max(0, ...Object.entries(d || {}).filter(([k]) => k.split(SEP)[0] === 'programme').map(([, v]) => Array.isArray(v) ? v[0] : v));
  const d1 = t(o.ici), d2 = t(o.la), garde = pareil(a, q) ? p : pareil(a, p) ? q : d1 === d2 ? o.prefere === 'ici' ? p : q : d1 > d2 ? p : q;
  return { ...unir(z, i, l, [], o), programme: garde };
}
/* Dates à publier : celles de l'espace partagé, puis celles d'ici quand la valeur d'ici a gagné. */
export function datesDe(avant, ici, retenus) { const d = { ...avant }; for (const k of retenus) if (ici[k]) d[k] = ici[k][0]; return d; }
/* Les calages des pistes se recalculent à partir des fichiers de chaque appareil : ils restent chez lui. */
export function partager({ programme, etat, journal }) {
  const tabs = {}; for (const [k, v] of Object.entries(etat?.tabs || {})) { const { cale, ...r } = v; if (Object.keys(r).length) tabs[k] = r; }
  return JSON.parse(JSON.stringify({ programme, etat: { ...etat, tabs }, journal: journal || [] }));
}
export function recevoir(commun, etatIci) {
  const o = JSON.parse(JSON.stringify(commun)); o.etat.tabs ||= {}; for (const [k, v] of Object.entries(etatIci?.tabs || {})) if (v.cale) (o.etat.tabs[k] ||= {}).cale = v.cale; return o;
}
