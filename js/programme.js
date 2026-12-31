/* Logique du programme, sans écran : dates, parcours souples, séance du jour, bilan de la semaine.
   P = programme (fichier de l'utilisateur), E = état, J = journal, j = date du jour « 2027-01-04 ». */
import { clone } from './base.js';
export const jour = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
export const versDate = s => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
export const plus = (s, n) => { const d = versDate(s); d.setDate(d.getDate() + n); return jour(d); };
export const ecart = (a, b) => Math.round((versDate(b) - versDate(a)) / 864e5);
export const lundi = s => plus(s, -((versDate(s).getDay() + 6) % 7));
export const joli = s => versDate(s).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/ 1 /, ' 1er ');
export const court = s => versDate(s).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ');

export const semaineBrute = (P, j) => Math.floor(ecart(lundi(P.debut), j) / 7);
export const semaine = (P, j) => Math.max(0, semaineBrute(P, j));
export const debutSemaine = (P, w) => plus(lundi(P.debut), Math.round(7 * w));
/* Position dans le programme au jour près, en semaines : 2 + 3/7 = le jeudi de la troisième semaine. */
export const position = (P, j) => Math.max(0, ecart(lundi(P.debut), j)) / 7;

/* ---- Parcours : chaque élément a une durée en semaines, modifiable, et une marque « acquis ». ---- */
export function etapes(P, E, id) {
  const t = P.parcours.find(x => x.id === id); if (!t) return [];
  let s = Math.round((E.dep[id] ?? t.depart) * 7); const o = E.ordre?.[id], items = o?.length === t.items.length && t.items.every(x => o.includes(x.id)) ? o.map(k => t.items.find(x => x.id === k)) : t.items;
  return items.map(x => { const o = E.items[x.id] || {}, n = Math.round((o.sem ?? x.sem) * 7), r = { ...x, s: s / 7, e: (s + n) / 7, sem: n / 7, fait: !!o.fait, cote: !!(o.fait && o.cote) }; s += n; return r; });
}
const mettre = (E, id, o) => E.items[id] = { ...E.items[id], ...o, ...(o.fait ? { ts: Date.now() } : {}) };
/* Une semaine de rattrapage (« tampon ») disparaît dès que le parcours a pris du retard. */
const prevu = (P, E, id, k) => { const t = P.parcours.find(x => x.id === id); return t.depart + t.items.slice(0, t.items.findIndex(x => x.id === k)).reduce((a, x) => a + x.sem, 0) + E.decal; };
function absorber(P, E, id) { const n = etapes(P, E, id).find(x => x.tampon && !x.fait && x.sem); if (n && n.s > prevu(P, E, id, n.id)) mettre(E, n.id, { sem: 0, fait: true }); }
/* Rien n'est jamais considéré comme acquis tout seul : une étape non cochée se prolonge. */
export function normaliser(P, E, j) {
  const p = position(P, j); let change = false;
  for (const t of P.parcours) { let c; while ((c = etapes(P, E, t.id).find(x => !x.fait)) && c.e <= p) { change = true; if (c.tampon) { mettre(E, c.id, { fait: true }); continue; } mettre(E, c.id, { sem: c.sem + Math.floor(Math.round((p - c.e) * 7) / 7) + 1 }); absorber(P, E, t.id); } }
  return change;
}
export const aFaire = (P, E, id) => etapes(P, E, id).find(x => !x.fait) || null;
/* L'étape du jour, même cochée acquise dans la journée. */
export function actif(P, E, id, j) { const p = position(P, j), l = etapes(P, E, id); return l.find(x => x.s <= p && p < x.e) || l.find(x => !x.fait) || l.at(-1) || null; }
export const fin = (P, E, id) => etapes(P, E, id).at(-1)?.e ?? 0;
/* Étape finie : la suivante commence le lendemain. Les exercices, qui ont une semaine de rattrapage à date fixe, s'enchaînent dès la séance d'après. */
export function acquis(P, E, id, j, cote = false) {
  const c = aFaire(P, E, id), p = position(P, j); if (!c || c.s > p) return null; if (P.parcours.find(x => x.id === id).items.some(x => x.tampon)) return suivante(P, E, id, j);
  mettre(E, c.id, { sem: p + 1 / 7 - c.s, fait: true, cote }); delete E.chansons?.[c.id]; return c; }
/* Parcours faits de leçons à jouer : les seuls où une leçon peut être laissée de côté. */
export const deLecons = (P, t) => t.id !== P.projet?.parcours && t.items.some(x => x.pistes?.length);
/* Une leçon laissée de côté redevient la leçon du moment, pour sa durée d'origine. Les leçons finies gardent leurs dates, la leçon en cours vient après. */
export function reprendre(P, E, id, k, j) {
  const t = P.parcours.find(x => x.id === id), l = etapes(P, E, id), i = l.findIndex(x => x.id === k), x = l[i], p = position(P, j); if (!x?.cote) return null;
  const n = l.findIndex(y => !y.fait), c = n < 0 ? l.length : n, debut = l[c]?.s ?? l.at(-1).e, neuf = t.items.find(y => y.id === k).sem;
  if (c === i + 1) mettre(E, k, { fait: false, cote: false, sem: Math.max(neuf, p + 1 - x.s) });
  else {
    if (i) mettre(E, l[i - 1].id, { sem: l[i - 1].sem + x.sem }); else E.dep[id] = x.e;
    mettre(E, k, { fait: false, cote: false, sem: Math.max(0, p - debut) + neuf }); const o = l.map(y => y.id); o.splice(i, 1); o.splice(c - 1, 0, k); (E.ordre ||= {})[id] = o;
  }
  return x;
}
export function avancer(P, E, id, j) {
  const l = etapes(P, E, id), n = l.findIndex(x => !x.fait), d = l[n]?.s - position(P, j); if (!(d > 0)) return null;
  if (n) mettre(E, l[n - 1].id, { sem: Math.max(0, l[n - 1].sem - d) }); else E.dep[id] = l[0].s - d;
  return l[n];
}
export function encore(P, E, id, rattrape) { const c = aFaire(P, E, id); if (!c) return null; mettre(E, c.id, { sem: c.sem + 1 }); if (rattrape) absorber(P, E, id); return c; }
/* Exercice tenu : la suite commence dès la prochaine séance. La semaine de rattrapage n'est gardée que si elle tombe à sa date. */
export function suivante(P, E, id, j) {
  const c = aFaire(P, E, id), w = semaine(P, j); if (!c) return null; mettre(E, c.id, { sem: Math.max(0, w - c.s), fait: true });
  const n = aFaire(P, E, id);
  if (n?.tampon) { const p = prevu(P, E, id, n.id); if (n.s + 1 === p) mettre(E, c.id, { sem: w + 1 - c.s }); else if (n.s < p) mettre(E, n.id, { sem: 0, fait: true }); }
  return c;
}
/* Complément de programme : parcours et blocs ajoutés à un programme installé. L'ouvrir deux fois ne change rien. */
export function completer(P, c) {
  if (c?.format !== 1 || !c.parcours?.length || !Array.isArray(c.blocs)) throw new Error('Ce complément est incomplet.');
  const Q = clone(P);
  for (const t of c.parcours) { const i = Q.parcours.findIndex(x => x.id === t.id); i < 0 ? Q.parcours.push(clone(t)) : Q.parcours[i] = clone(t); }
  for (const { seance, bloc } of c.blocs) { const l = Q.seances[seance]?.blocs; if (l && !l.some(b => b.type === bloc.type && b.k === bloc.k)) l.splice(l.findIndex(b => b.type === 'echauffement') + 1, 0, clone(bloc)); }
  return verifier(Q);
}
export function semaineSans(P, E, j) {
  const p = position(P, j);
  for (const t of P.parcours) { const l = etapes(P, E, t.id), n = l.findIndex(x => !x.fait); if (n < 0) continue; if (l[n].s <= p) encore(P, E, t.id); else if (n) mettre(E, l[n - 1].id, { sem: l[n - 1].sem + 1 }); else E.dep[t.id] = l[0].s + 1; }
  E.decal++;
}
/* Écart en semaines avec le programme d'origine, hors semaines sans guitare. Positif = plus long que prévu. */
export function decalage(P, E, id) { const t = P.parcours.find(x => x.id === id); return Math.round((fin(P, E, id) - (t.depart + t.items.reduce((a, x) => a + x.sem, 0)) - E.decal) * 7) / 7; }

export function phase(P, E, j, w = semaine(P, j)) { let r = Math.max(0, w - E.decal); for (const [n, p] of P.phases.entries()) { if (r < p.sem || n === P.phases.length - 1) return { ...p, n, rang: r }; r -= p.sem; } }

/* ---- Séance du jour ---- */
const principales = (P, J) => J.filter(x => !P.seances[x.type]?.aCote);
export const deLaSemaine = (P, J, j) => principales(P, J).filter(x => lundi(x.jour) === lundi(j));
/* Une séance composée peut réunir plusieurs séances de la journée (« tient »). */
export const combien = l => l.reduce((a, x) => a + (x.tient || 1), 0);
export const jours = l => new Set(l.map(x => x.jour)).size;
export function prochaine(P, E, J, j) {
  const p = phase(P, E, j), v = deLaSemaine(P, J, j).filter(x => p.ordre.includes(x.type));
  return p.ordre[combien(p.parJour > 1 ? v.filter(x => x.jour === j) : v) % p.ordre.length];
}
/* Vrai quand la journée est complète : évite d'ouvrir le bilan entre deux blocs du même jour. */
export const prochaineFinie = (P, E, J, j) => combien(deLaSemaine(P, J, j).filter(x => x.jour === j)) >= phase(P, E, j).parJour;
export const recents = J => [...J].sort((a, b) => b.ts - a.ts);
export const aReprendre = J => recents(J).find(x => x.min > 0 && x.reprendre != null)?.reprendre || '';
export function barres(P, E, J, j, type) {
  if (!P.suivi || E.sansQuestions) return { ok: true, txt: '' };
  const p = phase(P, E, j), gene = J.some(x => x.confort === 2 && ecart(x.jour, j) >= 0 && ecart(x.jour, j) <= 7), max = gene ? Math.min(p.barre, P.phases[Math.max(0, p.n - 1)].barre) : p.barre, non = txt => ({ ok: false, txt });
  if (!max) return non('Aucun barré à cette étape.');
  if (!(p.barreDans || p.ordre).includes(type)) return non('Aucun barré dans cette séance.');
  if (J.some(x => x.jour === j && x.confort === 2)) return non('Aucun barré aujourd’hui : tu as noté une gêne nette.');
  if (J.some(x => x.jour === j && x.barre)) return non('Tu as déjà fait des barrés aujourd’hui, plus aucun d’ici demain.');
  if (J.some(x => ecart(x.jour, j) === 1 && x.barre)) return non('Aucun barré aujourd’hui : tu en as fait hier.');
  return { ok: true, txt: 'Barrés : ' + max + ' minutes au plus sur toute la séance, avec des pauses.' };
}
/* ---- Chansons proposées : le statut décide ---- */
export const statutDe = (E, c) => c && (E.chansons?.[c.id]?.statut || c.statut || 'cours');
/* Acoustique ou électrique : le choix fait dans la fiche, sinon le code du cours. Vide quand on ne sait pas. */
export const guitareDe = (E, c) => { const n = [c.code, c.id, ...(c.pistes || []).map(p => p.f), ...E.docs?.[c.id] || []].find(x => /^(PAC|PEL|SD)/.test(x || '')); return E.sons?.[c.id] || (n ? n.startsWith('PAC') ? 'acoustique' : 'electrique' : ''); };
/* Bloc où l'on se filme sur une chanson entière. */
export const seFilmer = b => b.type === 'chanson' && /film|en entier/i.test(b.t);
/* Passée en « Acquis » depuis moins de quatre semaines, et pas encore filmée depuis. */
const aValider = (E, J, c, j) => { const o = E.chansons?.[c.id] || c; return o.statut === 'acquis' && o.ts > 0 && ecart(jour(o.ts), j) < 28 && !J.some(e => e.ts >= o.ts && e.filmees?.includes(c.id)); };
/* Une leçon terminée devient un morceau « Acquis », ou « À revoir » si elle est laissée de côté, dont le statut peut ensuite changer comme les autres. Seuls les parcours de morceaux comptent : ni le projet, ni les exercices, ni les révisions. */
export const leconsFinies = (P, E) => P.parcours.filter(t => deLecons(P, t)).flatMap(t => t.items).filter(x => E.items[x.id]?.fait && !x.tampon && !/^révision/i.test(x.nom)).map(x => ({ ...x, statut: E.items[x.id].cote ? 'revoir' : 'acquis', ts: E.items[x.id].ts }));
const RANGS = ['repertoire', 'cours', 'revoir'];
/* Répertoire, puis En cours, puis À revoir, et dans chaque statut la moins récemment jouée d'abord. « À démarrer » et « Acquis » ne sont jamais proposés, sauf pour se filmer : là, les chansons acquises récemment passent en tête, suivies du répertoire, à la guitare acoustique comme à l'électrique. Les chansons déjà prises plus tôt dans la séance passent après. */
function aJouer(P, E, J, s, x, prises, j) {
  const filmee = seFilmer(x), aco = /acoustique/i.test(s.nom || ''), vu = c => Math.max(0, ...J.filter(e => e.temps?.[c.id]).map(e => e.ts || 0));
  return [...P.chansons, ...E.perso || [], ...leconsFinies(P, E)].map(c => ({ c, r: filmee && aValider(E, J, c, j) ? -1 : RANGS.indexOf(statutDe(E, c)), ok: filmee ? statutDe(E, c) === 'repertoire' || aValider(E, J, c, j) : RANGS.includes(statutDe(E, c)), v: vu(c), p: prises.has(c.id) }))
    .filter(o => o.ok && !(aco && !filmee && guitareDe(E, o.c) === 'electrique')).sort((a, b) => a.p - b.p || a.r - b.r || a.v - b.v).map(o => o.c);
}
export function preparer(P, E, J, j, type, prises = new Set()) {
  const ph = phase(P, E, j), b = barres(P, E, J, j, type), cours = {};
  for (const t of P.parcours) cours[t.id] = actif(P, E, t.id, j);
  const mots = { ...Object.fromEntries(Object.entries(cours).map(([k, x]) => [k, x?.nom || ''])) };
  const met = t => String(t ?? '').replace(/\{(\w+)\}/g, (a, k) => mots[k] ?? a);
  const bl = clone(P.seances[type].blocs).map(x => {
    if (x.type === 'chanson') {
      const c = x.fixe ? [x.fixe] : aJouer(P, E, J, P.seances[type], x, prises, j), n = Math.min(c.length, x.pas?.length > 1 ? 2 : 1); x.chansons = x.fixe ? c : c.map(y => y.id); x.chansons.slice(0, n).forEach(k => prises.add(k));
      mots.chanson = c[0]?.nom || 'au choix'; mots.chanson2 = c[1]?.nom || mots.chanson;
    }
    x.t = met(x.t); x.d = met(x.d); x.pas?.forEach(q => { q[1] = met(q[1]); q[2] = met(q[2]); });
    if (x.k) { x.item = cours[x.k]?.id; const m = ph.notes?.[x.item]; if (m && x.type !== 'jam') x.d += ' ' + m; if (x.k === 'one' && ph.debut && P.premiersJours) premiers(P, J, j, x); }
    if (x.type === 'technique' && !cours[x.k]?.tampon && !J.some(e => e.temps?.[x.item])) x.d = x.min < 4 ? 'Première fois : découvre l’exercice, très lentement.' : 'Première fois : regarde la leçon, puis joue très lentement pour comprendre l’exercice.';
    if (x.type === 'reprendre' && aReprendre(J)) x.d = 'À reprendre : ' + aReprendre(J) + '. ' + x.d;
    return reposer(E, x);
  });
  const a = ph.ajout;
  if (a && a.seance === type && (!a.siBarre || b.ok)) {
    const l = bl.find(x => x.k === a.pris && x.type === 'lecon'), r = l ? Math.min(a.max, a.n + (ph.rang * (a.parSemaine || 0)), Math.floor(l.min) - 3) : 0;
    if (r > 0) { const v = l.min, x = reposer(E, { ...clone(a.bloc), min: r, serie: { ...a.bloc.serie, n: r } }); l.min -= x.min; l.pas?.forEach(q => q[0] = q[0] * l.min / v); bl.splice(bl[1]?.type === 'technique' ? 2 : 1, 0, x); }
  }
  if (E.extras.length) { const f = bl.findIndex(x => x.type === 'bilan'); bl.splice(f < 0 ? bl.length : f, 0, ...E.extras.map(id => E.boucles.find(x => x.id === id)).filter(Boolean).map(x => ({ t: 'Boucle : ' + x.nom, type: 'boucle', boucle: x.id, min: 5, d: 'Le passage en boucle, lentement d’abord.' }))); }
  return bl;
}
/* ---- Séance composée : « j'ai 20 minutes » ---- */
const HORS = ['echauffement', 'pause', 'bilan'], total = l => l.reduce((a, x) => a + x.min, 0), court1 = x => !!x.serie || x.type === 'technique';
/* Séances du jour où puiser : la prochaine, puis les autres quand la journée en compte plusieurs. */
function sources(P, E, J, j, type) { const p = phase(P, E, j); return p.parJour > 1 ? [type, ...p.ordre.filter(x => x !== type && !J.some(y => y.jour === j && y.type === x))] : [type]; }
/* Durées proposées : jamais plus que ce que le programme prévoit pour une journée à cette étape. */
export function durees(P, E, J, j, type) {
  const p = phase(P, E, j), m = l => total(P.seances[l].blocs), max = p.parJour > 1 ? sources(P, E, J, j, type).reduce((a, x) => a + m(x), 0) : Math.max(...p.ordre.map(m));
  return [10, 20, 30, 45].filter(x => x <= max + 3);
}
/* Passages demandés d'abord, puis ce qui n'a pas été joué depuis le plus longtemps. L'ordre et les limites de la séance prévue sont gardés. */
export function composer(P, E, J, j, type, duree) {
  const src = sources(P, E, J, j, type), prises = duree > total(preparer(P, { ...E, extras: [] }, J, j, type)) + 2 ? src : [type], deja = new Set(), tout = prises.flatMap((s, i) => preparer(P, i ? { ...E, extras: [] } : E, J, j, s, deja));
  const chauffe = src.flatMap(s => P.seances[s].blocs).find(x => x.type === 'echauffement'), pause = tout.find(x => x.type === 'pause'), rep = aReprendre(J);
  const vu = x => Math.max(0, ...J.filter(e => (x.chansons || [boucleDe(E, x)?.x || x.item]).some(k => e.temps?.[k])).map(e => e.ts || 0));
  let l = tout.filter(x => !HORS.includes(x.type) && (!court1(x) || duree >= 30)); if (l.some(x => x.type !== 'chanson' || x.chansons.length)) l = l.filter(x => x.type !== 'chanson' || x.chansons.length); const places = duree < 15 ? 1 : duree < 25 ? 2 : duree < 40 ? 3 : 4;
  if (rep && places > 1 && !l.some(x => x.type === 'reprendre')) l.push({ t: 'Passage à reprendre', type: 'reprendre', min: 5, d: 'À reprendre : ' + rep });
  const demandes = l.filter(x => x.type === 'boucle' || x.type === 'reprendre' && rep).slice(0, places > 1 ? places - 1 : 1), autres = l.filter(x => x.type !== 'boucle' && !demandes.includes(x)).map((x, i) => [x, vu(x), i]).sort((a, b) => court1(a[0]) - court1(b[0]) || a[1] - b[1] || a[2] - b[2]).map(x => x[0]);
  const garde = new Set([...demandes, ...autres].slice(0, places)); l = l.filter(x => garde.has(x));
  const ech = chauffe && clone(chauffe), e = ech ? Math.min(ech.min, duree < 15 ? 2 : 3) : 0, b = duree < 15 ? 1 : 2, r = pause && duree >= 30 && l.length > 1 ? pause.min : 0, libre = duree - e - b - r, fixe = total(l.filter(court1)), poids = total(l) - fixe;
  const bas = x => x.type === 'chanson' ? 5 : 4, mins = l.map(x => court1(x) ? x.min : Math.max(bas(x), Math.floor((libre - fixe) * x.min / poids))); for (let d = libre - mins.reduce((a, x) => a + x, 0), i = 0; d; i = (i + 1) % l.length) { if (court1(l[i])) continue; if (d < 0 && mins[i] <= bas(l[i])) { if (mins.every((x, k) => x <= bas(l[k]) || court1(l[k]))) break; continue; } const n = Math.abs(d) < 1 ? d : Math.sign(d); mins[i] += n; d -= n; }
  l.forEach((x, i) => {
    if (x.type === 'chanson' && x.pas?.length > 1 && mins[i] < 12) { delete x.pas; x.t = 'Une chanson du répertoire'; x.d = 'Choisis-la et joue-la en entier.'; }
    x.pas?.forEach(q => q[0] *= mins[i] / x.min); x.min = mins[i];
  });
  if (ech) { ech.pas?.forEach(q => q[0] *= e / ech.min); ech.min = e; }
  if (r) { const i = l.findIndex(x => tout.indexOf(x) > tout.indexOf(pause)); l.splice(i < 1 ? l.length - 1 : i, 0, clone(pause)); }
  return { blocs: [ech, ...l, { t: 'Bilan', type: 'bilan', min: b, d: '' }].filter(Boolean), tient: prises.length };
}
const boucleDe = (E, x) => x.boucle && E.boucles.find(y => y.id === x.boucle);
/* Consignes particulières des tout premiers jours : premiersJours = [[nombre de jours joués avant, consigne]]. */
function premiers(P, J, j, x) {
  if (ecart(P.debut, j) >= 7) return;
  const n = new Set(J.filter(q => q.jour >= P.debut && q.jour < j).map(q => q.jour)).size, c = P.premiersJours.filter(q => n >= q[0]).at(-1);
  if (c) { delete x.pas; x.d = c[1]; }
}
/* ---- Bilan d'une semaine ---- */
export function bilan(P, E, J, j) {
  const l = deLaSemaine(P, J, j), av = deLaSemaine(P, J, plus(j, -7)), som = x => x.reduce((a, e) => a + (e.min || 0), 0), d0 = lundi(j);
  const avant = recents(principales(P, J).filter(x => x.jour < d0)), dern = recents(l), t = {};
  for (const e of [...l].sort((a, b) => a.ts - b.ts)) for (const [k, v] of Object.entries(e.tempos || {})) (t[k] ??= { de: avant.find(x => x.tempos?.[k])?.tempos[k] ?? v }).a = v;
  const res = {}; l.forEach(e => e.resiste?.forEach(r => res[r] = (res[r] || 0) + 1));
  const w = Math.max(0, Math.floor(ecart(lundi(P.debut), d0) / 7));
  return { lundi: d0, seances: l.length, jours: jours(l), prevus: d0 < lundi(P.debut) ? 0 : phase(P, E, j, w).jours, min: som(l), minAvant: som(av), parJour: [0, 1, 2, 3, 4, 5, 6].map(n => som(l.filter(e => e.jour === plus(d0, n)))), tempos: t, reprendre: [...new Set(dern.map(e => e.reprendre).filter(Boolean))], resiste: Object.entries(res).sort((a, b) => b[1] - a[1]), gene: Math.max(-1, ...l.map(e => e.confort ?? -1)) };
}
/* ---- Morceaux ---- */
/* Un point par jour : le meilleur tempo noté ce jour-là pour ces identifiants. */
export function courbe(J, ids) {
  const p = {}; for (const e of J) for (const k of ids) if (e.tempos?.[k]) p[e.jour] = Math.max(p[e.jour] || 0, e.tempos[k]);
  return Object.entries(p).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([jour, t]) => ({ jour, t }));
}
/* Minutes jouées, nombre de séances et dernier jour. Les séances d'avant cette mesure ne comptent pas. */
export function temps(J, ids, de = '', a = '9') {
  const l = J.filter(e => e.jour >= de && e.jour <= a && ids.some(k => e.temps?.[k])); return { min: l.reduce((s, e) => s + ids.reduce((x, k) => x + (e.temps[k] || 0), 0), 0), fois: l.length, dernier: l.map(e => e.jour).sort().at(-1) || '' };
}
/* Ce qu'il reste à gagner avant la date de l'objectif. */
export function chemin(t, but, date, j) { const reste = Math.max(0, but - t), sem = date ? ecart(j, date) / 7 : null; return { reste, sem, parSem: reste && sem > 0 ? Math.ceil(reste / Math.max(1, sem) * 10) / 10 : null }; }
/* Vrai après quatre semaines de réponses sans aucune gêne. */
export function calme(P, J, j) { const l = J.filter(x => x.confort != null && x.jour >= P.debut), r = l.filter(x => ecart(x.jour, j) < 28); return r.length >= 8 && r.every(x => !x.confort) && l.some(x => ecart(x.jour, j) >= 27); }

/* ---- Fichiers attendus pour les séances à venir (14 jours) ---- */
export function aVenir(P, E, j) {
  const w = position(P, j), l = [];
  for (const t of P.parcours) for (const x of etapes(P, E, t.id)) if (x.pistes?.length && !x.fait && x.s <= w + 2 && x.e > w) l.push({ ...x, quand: x.s <= w ? null : debutSemaine(P, x.s) });
  for (const x of P.chansons) if (x.pistes?.length) l.push({ ...x, quand: null });
  return l;
}
export function verifier(P) {
  const non = m => { throw new Error(m); };
  if (!P || P.format !== 1 || P.genre !== 'programme') non('Ce fichier n’est pas un programme.');
  if (!/^\d{4}-\d\d-\d\d$/.test(P.debut)) non('La date de départ est absente.');
  for (const k of ['parcours', 'phases', 'chansons']) if (!Array.isArray(P[k])) non('Il manque la partie « ' + k + ' ».');
  if (!P.phases.length) non('Il manque les phases.');
  for (const p of P.phases) for (const s of [...p.ordre, ...(p.aCote ? [p.aCote] : [])]) if (!P.seances?.[s]?.blocs?.length) non('La séance « ' + s + ' » est absente.');
  for (const t of P.parcours) if (!t.items?.length || t.items.some(x => !x.id || !(x.sem > 0))) non('Le parcours « ' + t.nom + ' » est incomplet.');
  return P;
}
/* Version 3 : les chansons acquises du programme deviennent « Répertoire », à rejouer régulièrement. */
/* Échauffements d'origine de plus de 3 minutes : ramenés à trois étapes d'une minute. Un échauffement modifié à la main n'est pas touché. */
export function alleger(P) {
  const v = P.maj || 0; if (v >= 3) return false;
  if (v < 1) chauffe3(P); if (v < 2) clarifier(P); for (const c of P.chansons || []) if (c.statut === 'acquis') c.statut = 'repertoire'; P.maj = 3; return true;
}
function chauffe3(P) {
  const l = Object.values(P.seances).flatMap(s => s.blocs).filter(b => b.type === 'echauffement'), trouve = (p, r) => p?.find(q => r.test(q[1])), chroma = l.map(b => trouve(b.pas, /^Chromatique/)).find(Boolean);
  for (const b of l) {
    const p = b.pas; if (!(b.min > 3) || !(p?.length > 3) || p.some(q => Math.abs(q[0] - b.min / p.length) > .01)) continue;
    const n = [trouve(p, /^Sans guitare/), trouve(p, /^Pression/), trouve(p, /^(Chromatique|Marteaux|Arpège)/) || chroma]; if (!n.every(Boolean)) continue;
    b.pas = n.map(q => [1, q[1], q[2]]); b.min = 3;
  }
}
/* Consignes de la leçon de solo plus claires, repos de 30 secondes. Ce qui a été réécrit à la main est gardé. */
function clarifier(P) {
  const neuf = [['Regarde', 'Choisis une seule phrase.', 'Regarde la leçon et choisis un court passage du solo, 2 à 4 mesures.'], ['Joue la phrase', 'En boucle, lentement.', 'Joue ce passage en boucle, lentement.']];
  for (const b of Object.values(P.seances).flatMap(s => s.blocs)) {
    if (b.pas?.length === 2 && neuf.every((q, i) => b.pas[i][1] === q[0] && b.pas[i][2] === q[1])) b.pas = b.pas.map((q, i) => [q[0], neuf[i][2], '']);
    if (b.cle && b.serie?.on === 60 && b.serie.off === 60) { b.serie.off = 30; b.min = minutes(b.serie); }
  }
  for (const p of P.phases || []) if (p.ajout?.bloc?.serie) p.ajout.bloc.cle ??= 'magique';
}
/* ---- Repos entre les séries : 30 secondes, puis 15, puis en continu ---- */
export const REPOS = [30, 15, 0];
export const minutes = s => Math.ceil(((s.on + s.off) * s.n - s.off) / 30) / 2;
const reposer = (E, x) => { const k = x.cle && x.serie && E.repos?.[x.cle]?.k; if (k) { x.serie.off = Math.min(x.serie.off, REPOS[k]); x.min = minutes(x.serie); } return x; };
/* Repos plus court à proposer : deux semaines et trois séances avec cet exercice, sans aucune gêne notée. null sinon. */
export function raccourci(P, E, J, j, cle) {
  const o = E.repos?.[cle] || { k: 0, depuis: '' }, l = J.filter(x => x.jour > o.depuis && x.temps?.[cle]), de = l.map(x => x.jour).sort()[0];
  if (o.k >= REPOS.length - 1 || l.length < 3 || ecart(de, j) < 14 || J.some(x => x.jour >= de && x.confort)) return null;
  return P.suivi && !E.sansQuestions && l.filter(x => x.confort === 0).length < 3 ? null : o.k + 1;
}
/* Une gêne notée : un cran de repos en plus, et deux nouvelles semaines avant de raccourcir. Vrai si un repos a changé. */
export function rallonger(E, j) { let v = false; for (const o of Object.values(E.repos ||= {})) { if (o.k) { o.k--; v = true; } o.depuis = j; } return v; }
/* Passages ajustés ou créés pendant un essai, à proposer en sortant. */
export const passagesChanges = (essai, vrai) => essai.boucles.filter(b => { const v = vrai.boucles.find(y => y.id === b.id); return !v || v.a !== b.a || v.b !== b.b || v.nom !== b.nom; });
export const etatNeuf = () => ({ items: {}, ordre: {}, dep: {}, decal: 0, tempos: {}, notes: {}, parties: {}, assoc: {}, chansons: {}, sons: {}, tabs: {}, docs: {}, perso: [], buts: {}, repos: {}, boucles: [], extras: [], bilansVus: {}, sansQuestions: false, auto: false });
