/* Écrans et actions. La logique du programme est dans programme.js, les sons dans son.js. */
import { $, esc, clone, lien, mmss, pos, lirePos, pluriel, lire, ecrire, choisirEspace, idb, dessiner } from './base.js';
import * as G from './programme.js';
import { metro, taper, decompter, carillon, signal, essai, reveiller } from './son.js';
import { adresse, artisteDe, dossier, analyser, normal } from './fichiers.js';
import { STYLES } from './batterie.js';
import { audio, video, idYT, onde } from './lecteurs.js';
import { GUITARE } from './guitare.js';
import { synchro } from './synchro.js';
import { gp, pdf, SONS, genre, GENRES, preparer, mesuresEtape } from './tablature.js';

/* Téléphone : séance, minuteurs, métronome et liens. Les fichiers du dossier (pistes, tablatures) restent sur l'ordinateur. */
const TEL = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
document.documentElement.classList.toggle('tel', TEL);

/* ---------- Données ---------- */
const REG = { metro: { temps: 4, sub: 1, accents: [2, 1, 1, 1], vol: .8, decompte: 0, batt: false, style: 'rock', casse: 0 }, accel: { on: false, pas: 5, mesures: 8 }, photos: true, decomptePiste: true, tab: { boucle: false, decompte: true, metro: false, monter: false } };
let P, E, J, R, S, photos = {};
let vue = 'seance', choix = null, compo = 0, confirme = null, hist = [], msg = '', bSem = null, bouclier = null, ajuste = false, supprime = null, erreur = '', fen = null, besoin = {}, compte = null, voir = null;
const ouverts = new Set(), temp = {};
let T = null; /* tablature ouverte par-dessus la page : {id, ctx, passage : passage gardé, menu : panneau ouvert} */
let plein = false, onglet = false, parti = false;
function garder() { if (parti) return; const ok = [ecrire('etat', E), ecrire('journal', J), ecrire('seance', R), ecrire('reglages', S)].every(Boolean); if (!ok && !plein) avis('Le navigateur refuse d’enregistrer. Télécharge une sauvegarde dans Réglages.'); plein = !ok; prevoir(); }
const auj = () => G.jour();
/* Suivi partagé : envoyé quelques secondes après un changement, jamais pendant qu'on joue. */
let tSync = null, vuSync = 0;
function prevoir(ms = 5000) { if (!synchro.cle || ME?.on) return; clearTimeout(tSync); tSync = setTimeout(async () => { tSync = null; if (await synchro.noter().catch(() => 1) && synchro.libre()) synchroniser(); }, ms); }
function synchroniser(prefere) { clearTimeout(tSync); tSync = null; vuSync = Date.now(); return synchro.faire(prefere); }
/* Mode essai. ME = {on, fin : date de sortie automatique, propose : passages à garder ou non, annonce}. Un essai travaille dans son propre espace. */
let ME = lire('mode', null, ''), rappel = null;
const garderMode = () => ecrire('mode', ME, '');
function charger() {
  choisirEspace(ME?.on); P = lire('programme', null); E = { ...G.etatNeuf(), ...lire('etat', {}) }; J = lire('journal', []); R = lire('seance', null); S = { ...clone(REG), ...lire('reglages', {}) }; S.metro = { ...REG.metro, ...S.metro }; S.tab = { ...REG.tab, ...S.tab }; T = null;
  if (P && G.alleger(P)) ecrire('programme', P);
  if (P && G.normaliser(P, E, auj())) garder(); if (P) migrerParties();
  /* Une seule fois : les chansons du programme prennent le statut « Répertoire » donné par le programme. */
  if (!E.maj) { E.maj = 1; for (const c of P?.chansons || []) delete E.chansons[c.id]; }
  /* L'ancienne case « À travailler en séance » devient « En cours ». Sans elle ni statut choisi, un morceau ajouté reste « À démarrer ». */
  for (const m of E.perso) { if (m.seance && (E.chansons[m.id]?.statut || 'neuf') === 'neuf') E.chansons[m.id] = { statut: 'cours' }; delete m.seance; if (m.statut === 'cours') m.statut = 'neuf'; }
}
const copierVers = (e, o) => ['programme', 'etat', 'journal', 'seance', 'reglages'].map(k => ecrire(k, o[k], e)).every(Boolean);
/* Avant la date de départ, l'essai est actif d'office. Ce qui existait déjà passe dans l'essai ; le vrai suivi repart à neuf. */
function essaiDepart() {
  if (!copierVers('essai.', { programme: P, etat: E, journal: J, seance: R, reglages: S })) { avis('Le navigateur refuse d’enregistrer : le mode essai n’a pas pu démarrer.'); return; }
  ME = { on: true, fin: P.debut }; garderMode();
  ecrire('etat', { ...G.etatNeuf(), boucles: E.boucles, assoc: E.assoc, auto: E.auto, sansQuestions: E.sansQuestions }, ''); ecrire('journal', [], ''); ecrire('seance', null, ''); charger();
}
function changerMode(f) {
  if (R?.fin) A.pause(); garder(); metro.arreter(); stopCompte(); audio.fermer(); video.fermer(); fermerTab(); fermerLecon(); eveil(false); charge = '';
  f(); garderMode(); charger(); for (const k in temp) delete temp[k];
  hist = []; msg = erreur = ''; compo = 0; choix = confirme = bSem = bouclier = supprime = voir = rappel = null; ajuste = false; vue = 'seance'; if (R) R.fin = null;
}
const sortirEssai = auto => changerMode(() => { const e = { ...G.etatNeuf(), ...lire('etat', {}, 'essai.') }, v = { ...G.etatNeuf(), ...lire('etat', {}, '') }, l = G.passagesChanges(e, v); ecrire('etat', { ...v, docs: { ...e.docs, ...v.docs }, tabs: { ...e.tabs, ...v.tabs }, sons: { ...e.sons, ...v.sons } }, '');
  const net = m => m && JSON.stringify({ ...m, seance: undefined, statut: undefined }), perso = e.perso.filter(m => net(m) !== net(v.perso.find(y => y.id === m.id))), ajouts = { perso, statuts: Object.fromEntries(perso.filter(m => e.chansons[m.id]).map(m => [m.id, e.chansons[m.id]])), buts: Object.fromEntries(Object.entries(e.buts).filter(([k, o]) => JSON.stringify(o) !== JSON.stringify(v.buts[k]))) }, n = l.length + ajouts.perso.length + Object.keys(ajouts.buts).length;
  ME = { on: false, propose: n ? l : null, ajouts, assoc: e.assoc, annonce: !!auto }; });
const finEssai = () => { if (!parti && ME?.on && ME.fin && auj() >= ME.fin && !(R && vue === 'jeu')) { sortirEssai(true); return true; } };
const avantDepart = () => !!P && auj() < P.debut;
let tAvis; function avis(t) { $('#avis').textContent = t; clearTimeout(tAvis); tAvis = setTimeout(() => $('#avis').textContent = '', 6000); }
const element = id => { for (const t of P.parcours) { const x = t.items.find(y => y.id === id); if (x) return t.id === P.projet?.parcours ? { ...x, parcours: t.id, titre: P.projet.nom + ', ' + x.nom, pistes: pistesProjet() } : { ...x, parcours: t.id }; } return chansons().find(x => x.id === id) || null; };
/* Morceaux du programme, puis ceux ajoutés par l'utilisateur. */
/* Le projet avance par étapes, qui partagent les mêmes fichiers et les mêmes réglages de tablature. */
const cle = id => id === 'projet' || P.parcours.find(t => t.id === P.projet?.parcours)?.items.some(y => y.id === id) ? 'projet' : id;
const duProjet = () => dossier.autour(P.projet?.artiste, P.projet?.nom).map(f => f.nom);
const brutesProjet = () => { const n = [...duProjet(), ...E.docs.projet || []]; return dossier.pistes().filter(f => n.includes(f.nom)); };
/* Une piste du projet n'apparaît qu'une fois son tempo connu et la partition calée dessus. */
const pistesProjet = () => brutesProjet().map(f => ({ f: f.nom, bpm: Math.round(E.tabs.projet?.cale?.[f.nom]?.bpm || 0) })).filter(p => p.bpm);
/* Tempo de l'étape, commun au métronome, à la tablature et à la piste. Au-dessus de l'objectif de l'étape, c'est un essai : la courbe ne le retient pas. */
let audela = {};
const tempoEtape = x => audela[x.id] ?? E.tempos[x.id] ?? Math.min(60, x.max || 60);
function retenir(id, v) { if (cle(id) !== 'projet') { E.tempos[id] = v; return; } if (v > Math.max(element(id).max || 300, E.tempos[id] || 0)) audela[id] = v; else { delete audela[id]; E.tempos[id] = v; } }
const enPreparation = new Set();
/* Même travail pour un morceau ajouté dont la piste n'annonce pas son tempo, s'il a un fichier Guitar Pro. */
async function preparerMorceau(x) {
  if (dossier.etat !== 'ok' || !x?.perso) return; const doc = docsDe(x).find(f => genre(f) === 'gp'), visee = E.buts[x.id]?.t || x.cible || 0, p = doc && x.pistes.find(q => !q.bpm && !absent(q) && E.tabs[x.id]?.cale?.[q.f]?.visee !== visee && !enPreparation.has(q.f)); if (!p) return;
  enPreparation.add(p.f); try { const r = await preparer(await dossier.fichier(doc), await dossier.fichier(dossier.trouver(p)), visee); r.visee = visee; if (r.accord < .08) r.bpm = 0; ((E.tabs[x.id] ||= {}).cale ||= {})[p.f] = r; enPreparation.delete(p.f); garder(); rendre(); } catch (e) { console.warn(e); }
}
async function preparerProjet() {
  if (dossier.etat !== 'ok' || !P?.projet) return; const doc = docsDe({ id: 'projet' }).find(f => genre(f) === 'gp'), f = doc && brutesProjet().find(y => !E.tabs.projet?.cale?.[y.nom] && !enPreparation.has(y.nom)); if (!f) return;
  enPreparation.add(f.nom); try { const r = await preparer(await dossier.fichier(doc), await dossier.fichier(f), f.bpm || P.projet.max || 90); ((E.tabs.projet ||= {}).cale ||= {})[f.nom] = r; enPreparation.delete(f.nom); garder(); rendre(); } catch (e) { console.warn(e); }
}
/* Pistes d'une chanson. Une leçon du dossier reçoit tout ce qui porte son code, même plus tard. Un morceau ajouté par une vidéo ne reçoit que les fichiers choisis à la main. */
function complete(c) {
  const code = c.boucles?.length && c.perso ? '' : c.code || analyser(c.pistes?.[0]?.f || '').code || (c.perso ? '' : c.id); if (dossier.etat !== 'ok') return { ...c, code };
  const noms = E.docs[c.id] || [], l = [...c.pistes || []], vus = new Set([...l.map(p => normal(p.f)), ...Object.values(E.assoc).map(normal)]);
  for (const f of dossier.pistes()) if ((code && f.code === code || noms.includes(f.nom)) && !vus.has(normal(f.nom))) l.push({ f: f.nom });
  return { ...c, code, noms, pistes: l.map(p => ({ f: p.f, bpm: analyser(p.f).bpm || Math.round(E.tabs[c.id]?.cale?.[p.f]?.bpm || 0) || (c.perso ? 0 : p.bpm || 0) })).sort((a, b) => a.bpm - b.bpm) };
}
const chansons = () => [...P.chansons, ...E.perso].map(complete);
const hautDe = x => Math.max(0, ...(x?.pistes || []).map(p => p.bpm)), nomPiste = p => 'Piste' + (p.bpm ? ' ' + p.bpm : '');
/* Parties d'une vidéo : des passages nommés, rattachés à un morceau ajouté ou au projet (part). jeu : la partie est le morceau joué en entier. tout : la vidéo du projet, sans découpe. */
const partsDe = id => E.boucles.filter(b => b.part === id).sort((a, b) => a.a - b.a);
const jeuDe = id => E.boucles.find(b => b.jeu === cle(id));
const duProgramme = id => !!P.projet && P.parcours.find(t => t.id === P.projet.parcours)?.items.some(y => y.boucles?.includes(id));
const proprio = b => b.part || b.tout || E.perso.find(m => m.boucles?.includes(b.id))?.id || (duProgramme(b.id) ? 'projet' : null);
const entiere = id => id === 'projet' ? E.boucles.find(b => b.tout === id) : boucle(E.perso.find(m => m.id === id)?.boucles?.[0]);
/* Fin d'une partie : celle qu'on a réglée, sinon le début de la partie suivante dans la même vidéo. */
const finDe = b => b.b ?? (b.part ? partsDe(b.part).find(y => y.v === b.v && y.a > b.a)?.a ?? null : null);
function migrerParties() {
  for (const j of E.boucles.filter(b => b.jeu && !b.part)) { const m = E.perso.find(y => y.id === j.jeu), a = m && boucle(m.boucles?.[0]); Object.assign(j, { part: j.jeu, nom: 'Morceau entier' }); if (a && j.b === a.a) j.b = null; if (a?.a) { E.boucles.push({ ...a, id: 'l' + a.id, nom: 'Leçon', part: m.id, y: m.id, b: a.b === j.a ? null : a.b }); Object.assign(a, { a: 0, b: null }); } }
  if (P?.projet && !entiere('projet')) { const v = E.boucles.find(b => b.src === 'yt' && !b.part && duProgramme(b.id))?.v; if (v) E.boucles.push({ id: 'vprojet', tout: 'projet', nom: 'Toute la vidéo', src: 'yt', v, a: 0, b: null, vit: 1 }); }
}
/* Noms proposés, numérotés quand ils servent déjà : « Couplet », puis « Couplet 2 ». */
const morceauDe = b => b.part === 'projet' ? P.projet.nom : E.perso.find(m => m.id === b.part)?.nom || '';
const NOMS = ['Morceau entier', 'Intro', 'Couplet', 'Refrain', 'Pont', 'Solo', 'Outro'];
let partie = null, aLancer = null;
const nomsLibres = id => { const l = partsDe(id).map(b => b.nom); return NOMS.filter((n, i) => i || !jeuDe(id)).map(n => { let k = 1; const t = () => k > 1 ? n + ' ' + k : n; while (l.includes(t())) k++; return t(); }); };
const nomTempo = k => k === 'dc' ? 'Doubles croches' : element(k)?.nom || k;
const boucle = id => E.boucles.find(x => x.id === id);
const bloc = () => R?.blocs[R.i];
const fini = () => R && (R.i >= R.blocs.length || bloc().type === 'bilan');
const aCote = () => !!P.seances[R?.type]?.aCote;

/* Pistes que l'on peut jouer sur cet appareil. */
const jouables = x => TEL && dossier.etat !== 'ok' ? [] : x?.pistes || [];

/* ---------- Petits morceaux d'écran ---------- */
const btn = (a, t, x = {}) => `<button data-a="${a}"${Object.entries(x).map(([k, v]) => v === false || v == null ? '' : k === 'on' ? ` aria-pressed="${!!v}"` : k === 'c' ? ` class="${v}"` : k === 'off' ? ' disabled' : ` ${/^aria|^style|^title/.test(k) ? k : 'data-' + k}="${esc(v)}"`).join('')}>${t}</button>`;
const press = (a, l, val, extra = {}) => l.map(([v, t]) => `<button data-a="${a}" data-x="${esc(v)}"${Object.entries(extra).map(([k, z]) => ` data-${k}="${esc(z)}"`).join('')} aria-pressed="${v === val}">${t}</button>`).join('');
const etape = m => m < .95 ? Math.round(m * 60) + ' s' : min(Math.round(m * 2) / 2);
const min = m => { const v = Math.round(m * 10) / 10; return v % 1 === .5 ? (v > 1 ? Math.floor(v) + ' min ' : '') + '30' + (v > 1 ? '' : ' s') : String(v).replace('.', ',') + ' min'; };
const photo = k => S.photos && photos[k];
const PLACE = { programme: '50% 42%', repertoire: '50% 50%', bilan: '50% 46%' };
const bandeau = (t, k) => photo(k) ? `<header class="ban"><h1>${t}</h1><img src="${photo(k)}" alt="" style="object-position:${PLACE[k]}"></header>` : `<h1 style="margin-top:28px">${t}</h1>`;
const CHOIX = () => `<label class="c"><input type="checkbox" data-reg="attendre" ${E.auto ? '' : 'checked'}>Attendre entre chaque bloc</label>`;
const coche = (k, t, on, titre = '') => `<label class="c"${titre ? ` title="${esc(titre)}"` : ''}><input type="checkbox" data-opt="${k}" ${on ? 'checked' : ''}>${t}</label>`;
/* Seule une fenêtre à part (appli installée ou détachée) peut être déplacée et redimensionnée par la page. */
const proprefen = () => matchMedia('(display-mode: standalone)').matches || window.name === 'guitare-appli';
const FENETRE = () => `<p class="s">Pour avoir l’appli et la leçon côte à côte, l’appli doit avoir sa propre fenêtre.</p><div class="row">${invite ? btn('installer', 'Installer l’appli') : ''}${btn('detacher', 'Ouvrir l’appli dans sa fenêtre')}</div>`;
/* En plein écran, Chrome ne peut ouvrir que des onglets : on propose alors sa vue fractionnée. */
const pleinEcran = matchMedia('(display-mode: fullscreen)');
const SEULONGLET = u => `<a class="b go" href="${esc(lien(u))}" target="_blank" rel="noopener" style="width:100%;font-size:18px;padding:0 16px">Ouvrir la leçon ↗</a><p class="s"><b>Chrome est en plein écran : la leçon s’ouvrira dans un onglet.</b> Quitte le plein écran (Ctrl + Cmd + F sur Mac) et elle se placera toute seule à droite.</p><p class="s">Pour rester en plein écran, fais un clic droit sur ce bouton et choisis l’ouverture en vue fractionnée.</p>`;
/* Le même lien, en petit, partout ailleurs que dans une séance. */
const LECON = (u, t = 'Leçon') => lien(u) ? fen === u || fen === lien(u) ? btn('fermer', 'Fermer la leçon') : btn('ouvrir', t + ' ↗', { x: u, title: TEL ? null : 'S’ouvre à droite, l’appli reste à gauche' }) : '';
const lecon = (x, t = 'Ouvrir la leçon à droite', c = 'go') => TEL && lien(x?.url) ? `<button data-a="ouvrir" data-x="${esc(x.url)}" class="${c}" style="width:100%;font-size:18px;padding:0 16px">${t.replace(' à droite', '')} ↗</button>` : lien(x?.url) ? screen.availWidth > 820 && (pleinEcran.matches || onglet) ? SEULONGLET(x.url) : `<button data-a="ouvrir" data-x="${esc(x.url)}" class="${c}" style="width:100%;font-size:18px;padding:0 16px">${fen === x.url ? 'Rouvrir la leçon à droite' : t}</button>${fen === x.url ? btn('fermer', 'Fermer la leçon', { style: 'width:100%;margin-top:8px' }) : ''}${proprefen() || screen.availWidth < 821 ? '' : `<div style="margin-top:10px">${FENETRE()}</div>`}` : '';
/* Le projet, les chansons et les leçons déjà jouées, avec leur tempo du moment et l'objectif. ids = tout ce qui compte pour ce morceau. */
let fiche = null, editer = null;
const tousMorceaux = () => [...P.projet ? [{ id: 'projet', pistes: brutesProjet().map(f => ({ f: f.nom })) }] : [], ...P.parcours.filter(t => t.id !== P.projet?.parcours).flatMap(t => t.items), ...chansons()];
/* Leçons du dossier qui ne sont encore dans aucun morceau. */
const decouvertes = () => { const t = tousMorceaux(); return dossier.lecons(new Set(t.flatMap(x => [x.id, codeDe(x)]))).sort((a, b) => a.nom.localeCompare(b.nom)); };
/* Fichiers sans morceau, à relier à la main depuis une fiche. */
const orphelins = () => { const t = tousMorceaux(), pris = new Set(t.flatMap(x => [...docsDe(x).map(f => f.nom), ...(x.pistes || []).map(p => dossier.trouver(p, E.assoc)?.nom)])); return dossier.liste.filter(f => (genre(f) || dossier.pistes().includes(f)) && !pris.has(f.nom)); };
let relier = null, lienDe = null;
function RELIER(m, x) {
  const id = cle(m.id), ch = m.perso || id === 'projet' || P.chansons.some(c => c.id === id); if (relier !== fiche || TEL) return ''; if (dossier.etat !== 'ok') return `<div style="margin-top:10px">${DOSSIER()}</div>`;
  const la = new Set([...docsDe(x).map(f => f.nom), ...(x.pistes || []).map(p => dossier.trouver(p, E.assoc)?.nom)]), libre = new Set(orphelins()), l = dossier.liste.filter(f => (genre(f) || ch && dossier.pistes().includes(f)) && !la.has(f.nom)).sort((a, b) => a.nom.localeCompare(b.nom)), op = y => y.map(f => `<option>${esc(f.nom)}</option>`).join(''), a = l.filter(f => libre.has(f)), b = l.filter(f => !libre.has(f));
  const mis = [...E.docs[id] || [], ...(E.perso.find(y => y.id === id)?.pistes || []).map(p => p.f).filter(f => x.code === '' || !analyser(f).code)];
  return `<div class="relier">${l.length ? `<select class="court large" data-relier="${esc(id)}" aria-label="Fichier à ajouter"><option value="">Choisir dans « ${esc(dossier.nom)} »</option>${op(a)}${b.length ? `<optgroup label="Déjà dans un autre morceau">${op(b)}</optgroup>` : ''}</select>` : '<p class="s">Tous les fichiers du dossier sont déjà ici.</p>'}${mis.map(n => `<div class="row"><span class="nom s">${esc(n)}</span>${btn('delier', 'Retirer', { x: n, k: id })}</div>`).join('')}</div>`;
}
const STATUTS = [['neuf', 'À démarrer'], ['cours', 'En cours'], ['revoir', 'À revoir'], ['acquis', 'Acquis'], ['repertoire', 'Répertoire']];
const statutDe = c => G.statutDe(E, c), GUITARES = { acoustique: 'Acoustique', electrique: 'Électrique' };
function morceaux(tout) {
  const finies = new Map(G.leconsFinies(P, E).map(x => [x.id, x])), l = [], pr = P.projet, but = (id, d) => E.buts[id]?.t || d || 0, haut = x => Math.max(0, ...(x.pistes || []).map(p => p.bpm));
  if (pr) { const x = G.actif(P, E, pr.parcours, auj()), ids = P.parcours.find(y => y.id === pr.parcours).items.map(y => y.id); l.push({ id: 'projet', item: x.id, ids, nom: pr.nom, artiste: pr.artiste, s: x.nom, t: Math.max(0, ...ids.map(k => E.tempos[k] || 0)), but: but('projet', pr.max) }); }
  for (const c of chansons()) l.push({ id: c.id, item: c.id, ids: [c.id], perso: c.perso, nom: c.nom, artiste: c.artiste, st: statutDe(c), g: G.guitareDe(E, c), t: E.tempos[c.id] || 0, but: but(c.id, c.cible || haut(c)) });
  for (const t of P.parcours) if (t.id !== pr?.parcours) for (const x of G.etapes(P, E, t.id)) if (!x.tampon && (!x.suite || x.s <= G.position(P, auj()))) if (x.fait || E.tempos[x.id] ? x.pistes?.length || tout : tout && (x.pistes || x.url)) l.push({ futur: !x.fait && !E.tempos[x.id], id: x.id, item: x.id, ids: [x.id], nom: x.nom, artiste: 'leçon', ...(finies.has(x.id) ? { st: statutDe(finies.get(x.id)), g: G.guitareDe(E, x) } : {}), t: E.tempos[x.id] || 0, but: but(x.id, haut(x)) });
  for (const m of l) { const du = new Set(m.ids.flatMap(k => element(k)?.boucles || [])); const main = entiere(cle(m.id)); m.passages = E.boucles.filter(b => b !== main && !b.tout && (b.part ? b.part === cle(m.id) : du.has(b.id) || m.ids.includes(b.x) || m.ids.includes(b.y))).sort((a, b) => a.part && b.part ? a.a - b.a : 0); }
  return l;
}
const statut = m => m.st ? `<select class="court" data-statut="${esc(m.id)}" aria-label="Statut de ${esc(m.nom)}">${STATUTS.map(([k, t]) => `<option value="${k}" ${k === m.st ? 'selected' : ''}>${t}</option>`).join('')}</select>` : '';
/* Repère discret pour une chanson du répertoire laissée de côté depuis plus de trois semaines. */
const delaisse = m => { const d = m.st === 'repertoire' && G.temps(J, m.ids).dernier, n = d ? G.ecart(d, auj()) : 0; return n > 21 ? 'pas jouée depuis ' + Math.floor(n / 7) + ' semaines' : ''; };
const guitare = m => m.st ? `<select class="court" data-guitare="${esc(m.id)}" aria-label="Guitare pour ${esc(m.nom)}">${m.g ? '' : '<option value="" selected>Guitare à préciser</option>'}${Object.entries(GUITARES).map(([k, t]) => `<option value="${k}" ${k === m.g ? 'selected' : ''}>${t}</option>`).join('')}</select>` : '';
/* Durée en semaines, au jour près. */
const dureeSem = s => { const j = Math.round(s * 7), w = Math.floor(j / 7), r = j % 7; return [w && pluriel(w, 'semaine'), r && pluriel(r, 'jour')].filter(Boolean).join(' et '); };
function versBut(m) {
  if (!m.but) return 'Choisis un tempo à atteindre, et une date si tu veux.'; if (!m.t) return 'Le tempo de départ sera noté à ta première séance.'; const c = G.chemin(m.t, m.but, E.buts[m.id]?.d, auj());
  if (!c.reste) return `Atteint : tu es à ${m.t}.`; if (c.sem == null) return `Tu es à ${m.t}, il reste ${c.reste} à gagner.`; if (c.sem < 0) return `Tu es à ${m.t}, il reste ${c.reste}. La date est passée : choisis-en une autre si tu veux.`;
  return `Tu es à ${m.t}, il reste ${c.reste} en ${c.sem < 1.5 ? 'une semaine' : Math.round(c.sem) + ' semaines'}, soit ${String(c.parSem).replace('.', ',')} par semaine.`;
}
/* Une seule courbe : le tempo de chaque jour joué, et l'objectif en pointillé. Survol ou toucher : la valeur du jour. */
function COURBE(c, but) {
  const W = 420, H = 190, g = 34, d = 14, h = 20, b = 24, j0 = c[0].jour, n = Math.max(1, G.ecart(j0, c.at(-1).jour)), v = c.map(p => p.t), lo = Math.floor((Math.min(...v) - 4) / 10) * 10, hi = Math.ceil((Math.max(...v, but || 0) + 2) / 10) * 10, X = p => c.length < 2 ? (g + W - d) / 2 : g + G.ecart(j0, p.jour) / n * (W - g - d), Y = t => h + (hi - t) / (hi - lo) * (H - h - b), pas = Math.ceil((hi - lo) / 40) * 10, r = []; for (let t = lo; t <= hi; t += pas) r.push(t);
  const xs = c.map(X), der = c.at(-1);
  return `<svg class="courbe" viewBox="0 0 ${W} ${H}" role="img" aria-label="Tempo de ${c[0].t} le ${esc(G.court(j0))} à ${der.t} le ${esc(G.court(der.jour))}${but ? ', objectif ' + but : ''}">${r.map(t => `<path class="gr" d="M${g} ${Y(t)}H${W - d}"/><text x="${g - 7}" y="${Y(t) + 4}" text-anchor="end">${t}</text>`).join('')}${but ? `<path class="but" d="M${g} ${Y(but)}H${W - d}"/><text x="${g + 4}" y="${Y(but) - 5}">objectif ${but}</text>` : ''}
  <text x="${c.length < 2 ? xs[0] : g}" y="${H - 5}" ${c.length < 2 ? 'text-anchor="middle"' : ''}>${esc(G.court(j0))}</text>${c.length > 1 ? `<text x="${W - d}" y="${H - 5}" text-anchor="end">${esc(G.court(der.jour))}</text>` : ''}<path class="li" d="M${c.map((p, i) => xs[i].toFixed(1) + ' ' + Y(p.t).toFixed(1)).join('L')}"/>
  ${c.map((p, i) => { const a = i ? (xs[i - 1] + xs[i]) / 2 : g, z = i < c.length - 1 ? (xs[i] + xs[i + 1]) / 2 : W - d, bas = Y(p.t) < h + 24; return `<g class="pt${i === c.length - 1 ? ' der' : ''}"><rect x="${a}" y="0" width="${Math.max(1, z - a)}" height="${H - b}"/><path d="M${xs[i]} ${h}V${H - b}"/><circle cx="${xs[i]}" cy="${Y(p.t)}" r="4.5"/><text x="${Math.max(g + 30, Math.min(W - d - 34, xs[i]))}" y="${Y(p.t) + (bas ? 20 : -11)}" text-anchor="middle">${p.t}<tspan class="jr">, ${esc(G.court(p.jour))}</tspan></text></g>`; }).join('')}</svg>`;
}
const noteBloc = k => `<label class="f note"><span>Où j’en suis</span><textarea id="n-${esc(k)}" data-note="${esc(k)}" placeholder="Pour t’en souvenir la prochaine fois">${esc(E.notes[k])}</textarea></label>`;

/* Dossier de fichiers : demandé une seule fois, puis relu à chaque ouverture. */
const DOSSIER = () => {
  const b = dossier.possible ? btn('dossier', 'Choisir mon dossier', { c: '' }) : `<label class="f"><span>Choisir mes pistes MP3</span><input type="file" id="fichiers" multiple accept="audio/*,.pdf,.gp,.gpx,.gp5,.gp4,.gp3"></label>`;
  return dossier.etat === 'permission' ? `<b>Ton dossier « ${esc(dossier.nom)} » attend ton accord</b><p>Le navigateur redemande l’autorisation de le lire. Choisis « Autoriser à chaque visite » pour ne plus avoir la question.</p><div class="row">${btn('autoriser', 'Autoriser la lecture')}${b}</div>`
    : dossier.etat === 'perdu' ? `<b>Ton dossier « ${esc(dossier.nom)} » est introuvable</b><p>Il a peut-être été déplacé ou renommé. Choisis-le à nouveau, rien n’est perdu.</p><div class="row">${b}</div>`
    : `<b>Relie ton dossier de pistes</b><p>L’appli lit les MP3 directement sur cet appareil, sans rien envoyer ni modifier.${dossier.possible ? '' : ' Dans ce navigateur, il faudra les choisir à chaque ouverture. Chrome sur ordinateur s’en souvient.'}</p><div class="row">${b}</div>`;
};
const absent = p => dossier.etat === 'ok' && !dossier.trouver(p, E.assoc);
function MANQUE(x, p, suite) {
  if (dossier.etat !== 'ok') return DOSSIER() + `<p class="s">${suite}</p>`;
  const libres = dossier.pistes().filter(f => !f.code);
  return `<b>La piste à ${p.bpm} n’est pas dans ton dossier</b><p>Télécharge-la dans les Ressources de la leçon ${esc(x.nom)}, puis range-la dans « ${esc(dossier.nom)} » sans changer son nom.</p><p class="s nom">Fichier attendu : ${esc(p.f)}</p>
  <div class="row">${LECON(x.url, 'Ouvrir la leçon')}${btn('verifier', 'C’est téléchargé, vérifier')}</div>
  ${libres.length ? `<label class="f"><span>Elle a un autre nom ?</span><select data-assoc="${esc(p.f)}"><option value="">Choisir le fichier</option>${libres.map(f => `<option>${esc(f.nom)}</option>`).join('')}</select></label>` : ''}<p class="s">${suite}</p>`;
}

/* Lecteur commun aux vidéos et aux pistes. b = {src, v|f, bpm, a, b, vit, boucle} */
/* Un pas de tempo s'arrête toujours sur le tempo du fichier au passage. 0 : y revenir. */
const pasTempo = (v, d, base) => { const n = v + d; return !d || (v - base) * (n - base) < 0 ? base : n; };
/* Le nombre ; quand il s'éloigne du tempo du fichier, un clic y revient. */
const NOMBRE = (v, base, a, u = '') => base && v !== base ? `<button class="num bpm retour" data-a="${a}" data-x="0" title="Revenir à ${base}${u}" aria-label="${v}${u}, revenir à ${base}${u}">${v}${u}<small>origine ${base}${u}</small></button>` : `<span class="num bpm">${v || '–'}${v ? u : ''}</span>`;
const tempoDe = b => b.bpm ? Math.round(b.bpm * b.vit) : null;
const etendue = b => finDe(b) != null || b.a ? `${b.part ? 'De' : 'Passage de'} ${pos(b.a)} à ${finDe(b) == null ? 'la fin' : pos(finDe(b))}` : 'Du début à la fin';
function lecteur(b, o = {}) {
  const yt = b.src === 'yt', L = yt ? video : audio, p = { f: b.f, bpm: b.bpm }, x = b.x && element(b.x);
  if (!yt && (dossier.etat !== 'ok' || absent(p))) return `<div class="pan alerte">${MANQUE(x || { nom: b.nom }, p, o.suite || 'Tes passages enregistrés sont conservés. Ils marcheront dès que la piste sera là.')}</div>`;
  besoin = yt ? { yt: b } : { mp3: b };
    return `<div class="pan">${o.titre ? `<b>${esc(o.titre)}</b>` : ''}${yt ? `<div id="yt" class="yt" data-fige style="margin-top:10px"></div>${video.erreur ? `<p role="alert">${esc(video.erreur)} <a href="https://www.youtube.com/watch?v=${esc(b.v)}&t=${Math.floor(b.a)}s" target="_blank" rel="noopener" style="color:inherit">L’ouvrir sur YouTube ↗</a></p>` : ''}`
    : `<label class="s" for="tete"><span id="tpos">0:00</span>. ${etendue(b)}</label><div class="zone"><i id="zab"></i><canvas id="zonde" data-fige width="1000" height="80"></canvas><b id="ztete"></b><input type="range" id="tete" data-r="tete" min="0" max="1000" value="0" aria-label="Position dans la piste"></div>`}
  <div class="row" style="margin-top:10px">${btn('lire', compte ? 'Décompte…' : L.joue ? 'Pause' : '▶ Lire', { c: L.joue || compte ? 'go stop' : 'go', style: 'min-height:52px;font-size:18px;padding:0 24px' })}${yt ? `${btn('vitP', '−', { x: -1, c: 'v', 'aria-label': 'Ralentir' })}${NOMBRE(Math.round(b.vit * 100), 100, 'vitP', ' %')}${btn('vitP', '+', { x: 1, c: 'v', 'aria-label': 'Accélérer' })}`
    : `${btn('tempoP', '−5', { x: -5, c: 'v', 'aria-label': 'Ralentir de 5' })}${b.bpm ? NOMBRE(tempoDe(b), b.bpm, 'tempoP') : NOMBRE(Math.round(b.vit * 100), 100, 'tempoP', ' %')}${btn('tempoP', '+5', { x: 5, c: 'v', 'aria-label': 'Accélérer de 5' })}`}${yt && crayon(b) ? '' : btn('ajuster', 'Passage ▾', { c: 'bl', 'aria-expanded': ajuste ? 'true' : 'false' })}${o.tab || ''}</div>
  ${ajuste ? `<div class="reglage" role="group" aria-label="Passage">${b.part ? `<div class="row"><b style="width:52px">Nom</b><input class="court nomp" data-nomb="${esc(b.id)}" id="np-${esc(b.id)}" value="${esc(b.nom)}" aria-label="Nom de la partie">${btn('supprB', confirme === b.id ? 'Oui, supprimer' : 'Supprimer', { x: b.id })}</div>` : ''}${[['a', 'Début'], ['b', 'Fin']].map(([k, t]) => `<div class="row" style="margin-top:6px"><b style="width:52px">${t}</b><input class="court" id="ab-${k}" data-ab="${k}" value="${(k === 'b' ? finDe(b) : b.a) == null ? '' : pos(k === 'b' ? finDe(b) : b.a)}" placeholder="fin" aria-label="${t} du passage">${[[-1, '−1 s'], [-.1, '−0,1'], [.1, '+0,1'], [1, '+1 s']].map(([d, u]) => btn('bord', u, { x: d, k, 'aria-label': t + ' ' + u })).join('')}${btn('ici', 'Ici', { k, title: 'Prend la position actuelle' })}</div>`).join('')}
  <div class="row">${coche('boucler', 'Répéter en boucle', b.boucle !== false)}${yt ? '' : coche('paliers', MONTE, b.paliers, 'Jusqu’à ' + (o.max || b.max || b.bpm)) + `<label class="c"><input type="checkbox" data-reg="decomptePiste" ${S.decomptePiste ? 'checked' : ''}>Décompte</label>`}${btn('debut', 'Au début')}${yt && crayon(b) ? btn('ajuster', 'Terminé') : ''}${o.garder ? btn('garderP', 'Garder ce passage', { k: o.garder, c: 'bl', title: 'Enregistre ce passage et ce tempo dans la fiche du morceau' }) : ''}</div></div>` : yt ? `<p class="s">${etendue(b)}</p>` : ''}${yt && proprio(b) ? PARTIES(b, proprio(b), o.parts) : ''}</div>`;
}
/* Le crayon n'apparaît que sur la partie choisie ; il remplace le bouton « Passage ». */
const crayon = b => !!proprio(b) && (!!b.part || duProgramme(b.id));
/* Les parties de la vidéo, sous le lecteur : un clic lance la partie en boucle. */
function PARTIES(b, id, l) {
  l ||= [entiere(id), ...partsDe(id)].filter(Boolean); if (partie?.id === id) return `<div class="decoupe"><p><b>Partie à ${pos(partie.a)}.</b> Comment s’appelle-t-elle ?</p><div class="row">${nomsLibres(id).map(n => btn('partieNom', n, { x: n })).join('')}</div><div class="row"><form data-f="partie" class="row"><input class="court nomp" name="n" required placeholder="Un autre nom" autocomplete="off" aria-label="Nom de la partie"><button>OK</button></form>${btn('partieNon', 'Annuler')}</div></div>`;
  return `<div class="decoupe"><div class="row">${l.length > 1 || b.part || l[0] && l[0] !== b ? l.map(y => btn('partie', (y.part || duProgramme(y.id) ? esc(nomPartie(y)) : 'Toute la vidéo') + (y.part ? `<small>${pos(y.a)}</small>` : ''), { x: y.id, on: y === b, title: etendue(y) }) + (y === b && crayon(b) ? btn('ajuster', '✎', { c: 'crayon', title: 'Modifier cette partie : nom, début, fin', 'aria-label': 'Modifier ' + nomPartie(b) }) : '')).join('') : ''}${btn('partieNeuve', '+ Nouvelle partie ici', { c: 'bl', title: 'Marque le début d’une partie à cet instant de la vidéo' })}</div>${l.length < 2 && !partsDe(id).length ? '<p class="s">Lance la vidéo. Quand l’intro ou le refrain commence, clique : la partie s’arrête toute seule où la suivante commence.</p>' : ''}</div>`;
}
/* « One », intro → Intro */
const nomPartie = b => b.part ? b.nom : (t => t.charAt(0).toUpperCase() + t.slice(1))(b.nom.replace(/^«[^»]*»\s*,\s*/, ''));
/* Façons de jouer un morceau du projet ou ajouté : seules celles qui existent s'affichent. */
function MODES(x, defaut, titre, max, aide) {
  const id = cle(x.id), pr = (x?.boucles || []).map(boucle).filter(Boolean), j = jeuDe(id), le1 = [...id === 'projet' ? pr : [], ...partsDe(id).filter(b => !b.jeu)], l = [entiere(id), ...le1].filter(Boolean), c = l.find(y => y.id === R.passage) || le1[0] || l[0], tab = boutonTab(x, 'jam');
  const o = [c && ['a', j || partsDe(id).length ? 'Apprendre' : 'Vidéo'], j && ['j', 'Jouer'], ['m', 'Métronome'], ...jouables(x).map(p => ['p:' + p.f, nomPiste(p)])].filter(Boolean), v = o.some(([k]) => k === R.mode) ? R.mode : o.some(([k]) => k === defaut) ? defaut : (o.find(([k]) => k !== 'm') || o[0])[0], f = v.startsWith('p:') && v.slice(2), le = x.perso && lien(x.url) && !idYT(x.url) ? LECON(x.url) : '';
  const haut = o.length > 1 || tab || le ? `<div class="row modes" style="margin-bottom:12px">${press('mode', o, v)}${tab}${le}</div>` : '';
  if (f) { const b = pisteB(x, f), muet = b.b && b.b <= (E.tabs[cle(x.id)]?.cale?.[f]?.entree || 0) + 1; return haut + pistes(x, f, 'En attendant, joue au métronome.') + (muet ? '<p class="s aide">La piste est muette sur ce passage : la guitare y joue seule. Prends plutôt la tablature ou le métronome.</p>' : ''); }
  if (v === 'm') return haut + metronome(x.id, max); if (v === 'j') return haut + lecteur(j, { titre: titre + ', en entier', parts: [j] });
  return `${haut}${lecteur(c, { titre: titre + (c === entiere(id) ? '' : ', ' + nomPartie(c).toLowerCase()), parts: l })}${l.length < 3 ? aide : ''}`;
}
const MONTE = '+5 après trois tours';
/* Pistes d'une leçon ou d'une chanson : on choisit le tempo de départ, on règle ensuite. */
function pisteB(x, f) {
  const p = x.pistes.find(q => q.f === f), max = Math.max(...x.pistes.map(q => q.bpm)), v = E.tabs[x.id]?.bpmP?.[f];
  if (cle(x.id) === 'projet') {
    const b = temp[f]?.x === x.id ? temp[f] : temp[f] = { src: 'mp3', f, bpm: p.bpm, x: x.id, nom: x.titre, boucle: true, max: x.max || p.bpm, a: 0, b: null }; b.vit = tempoEtape(x) / p.bpm;
    if (!b.vu) { const c = E.tabs.projet.cale[f], z = c.i && mesuresEtape(c.l, c.i, x.nom), s = v => Math.round(v * 10) / 10; b.vu = 1; if (z) { b.a = s(Math.max(0, c.t[z[2]])); b.b = c.t[z[3] + 1] ? s(c.t[z[3] + 1]) : null; } } return b;
  }
  return temp[f] ||= { src: 'mp3', f, bpm: p.bpm, x: x.id, nom: x.nom, a: 0, b: null, vit: v ? v / p.bpm : 1, boucle: false, max };
}
const pistes = (x, f, suite, tab) => { const b = pisteB(x, f); return lecteur(b, { titre: x.titre || x.nom, suite, max: b.max, garder: f, tab }); };

/* « Je joue avec » : un seul choix par morceau, partagé par le bloc et la tablature. Une piste (nom du fichier), « gp » la guitare du fichier, « prof » la vidéo du cours, « rien ». */
const avecs = () => R && vue === 'jeu' ? R.avec ||= {} : temp.avec ||= {};
function avec(x, ctx, tab) {
  const v = avecs()[ctx + x.id], pi = jouables(x).filter(p => !tab || p.bpm && !absent(p)), ok = k => k === 'prof' ? !!lien(x.url) && !x.perso : k === 'gp' || k === 'rien' ? tab && (k === 'rien' || tab === 'gp') : pi.some(p => p.f === k);
  if (v && ok(v)) return v; const piste = (pi.find(p => !absent(p)) || pi[0])?.f, sans = tab === 'gp' ? 'gp' : tab ? 'rien' : null;
  if (ctx === 'lecon' || sans && cle(x.id) === 'projet') return sans; if (R && vue === 'jeu' && bloc()?.type === 'jam' && R.type !== 'libre' && ok('prof')) return 'prof';
  return piste || sans || (ok('prof') ? 'prof' : null);
}
function AVEC(x, ctx, tab) {
  const l = [tab === 'gp' && ['gp', 'Guitare'], ...jouables(x).filter(p => !tab || p.bpm && !absent(p)).map(p => [p.f, nomPiste(p)]), lien(x.url) && !x.perso && ['prof', esc(P.prof || 'Le prof')], tab && ['rien', 'Silence']].filter(Boolean);
  return l.length > 1 ? `<div class="row seg"><span class="s">Je joue avec</span>${press('avec', l, avec(x, ctx, tab), { k: x.id, ctx })}</div>` : '';
}

/* ---------- Tablatures ---------- */
const codeDe = x => x.code != null ? x.code : x.pistes?.length ? analyser(x.pistes[0].f).code : x.id;
const docsDe = x => dossier.etat === 'ok' ? dossier.docs(codeDe(x), [...E.docs[cle(x.id)] || [], ...x.noms || [], ...cle(x.id) === 'projet' ? duProjet() : []]) : [];
const ORDRE = { jam: ['gp', 'jam', 'lecon', 'paroles'], lecon: ['gp', 'lecon', 'jam', 'paroles'] };
/* Tablature du jam pour jouer la chanson, celle de la leçon pour travailler. S'il n'y en a qu'une, elle sert aux deux. */
function docTab() { const l = docsDe(element(T.id)), g = E.tabs[cle(T.id)]?.doc?.[T.ctx]; return l.find(f => f.nom === g) || ORDRE[T.ctx].map(k => l.find(f => genre(f) === k)).find(Boolean); }
const boutonTab = (x, ctx) => x && docsDe(x).length ? btn('tab', 'Tablature', { x: x.id, k: ctx }) : '';
const memoTab = () => E.tabs[cle(T.id)] ||= {};
const moteur = () => docTab() && genre(docTab()) === 'gp' ? gp : pdf;
/* Son de la tablature Guitar Pro : celui choisi dans ses réglages, sinon selon la guitare du morceau. */
const sonDe = x => E.tabs[cle(x.id)]?.guitare || ((G.guitareDe(E, x) || (x.perso ? 'acoustique' : '')) === 'acoustique' ? 'folk' : 'claire');
function optionsTab(f) {
  const x = element(T.id), pj = cle(x.id) === 'projet', m = E.tabs[cle(T.id)] || {}, n = x.parties?.findIndex((_, i) => !(E.parties[x.id] || []).includes(i));
  const p = sourceTab(), c = p && (m.cale?.[p.f] || null), g = T.passage && boucle(T.passage), b = p && !g && pisteB(x, p.f), son = avec(x, T.ctx, genre(f) === 'gp' ? 'gp' : 'pdf');
  return { piste: p && { bpm: p.bpm, cale: c, fichier: () => dossier.fichier(dossier.trouver(p, E.assoc)), garder: v => { (memoTab().cale ||= {})[p.f] = v; garder(); if (v.accord < .15) avis('Le calage est incertain : vérifie que le curseur suit bien.'); } },
    zoom: m.zoom?.[genre(f)] || 1, bpm: pj ? g?.bpm || tempoEtape(x) : p ? m.bpmP?.[p.f] || p.bpm : m.bpm || (x.pistes?.length ? Math.min(...x.pistes.map(p => p.bpm)) : 0), duree: m.duree?.[f.nom] || dureesPiste[x.id], marques: m.marques?.[f.nom], contexte: T.ctx, guitare: sonDe(x), partie: x.parties?.[n], ...S.tab, son: son === 'gp', monter: p ? pisteB(x, p.f).paliers : S.tab.monter, max: pj ? x.max : Math.max(0, ...(x.pistes || []).map(q => q.bpm)), etape: pj && !g ? x.nom : '', mesures: g?.m, secondes: b && (b.a || b.b != null) ? [b.a, b.b] : null };
}
/* Ce qu'on entend avec la tablature : la guitare du fichier (rien pour un PDF), ou une piste MP3 du dossier. */
const sourceTab = () => { const x = element(T.id), d = docTab(), f = d && avec(x, T.ctx, genre(d) === 'gp' ? 'gp' : 'pdf'); return x.pistes?.find(p => p.f === f && !absent(p)) || null; };
/* Durée de la chanson, d'après sa piste : c'est la vitesse de défilement de départ d'un PDF. */
const dureesPiste = {};
async function mesurer(x) {
  if (dureesPiste[x.id]) return; const p = x.pistes?.find(q => !absent(q)); if (!p) return;
  const u = URL.createObjectURL(await dossier.fichier(dossier.trouver(p, E.assoc))), a = new Audio(); a.preload = 'metadata';
  await new Promise(ok => { a.onloadedmetadata = a.onerror = ok; a.src = u; }); if (a.duration > 20) dureesPiste[x.id] = Math.round(a.duration); URL.revokeObjectURL(u);
}
const MARQUES = o => `${btn('tabMarque', 'Début ici', { x: 0, c: 'bl', title: 'La chanson commence sous le trait rouge' })}${btn('tabMarque', 'Fin ici', { x: 1, c: 'bl', title: 'La chanson finit sous le trait rouge' })}${o.marques ? btn('tabMarque', 'Tout le document', { x: 2 }) : ''}`;
const fermerTab = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); document.documentElement.classList.remove('calme'); if (gp.cle) gp.fermer(); if (pdf.cle) pdf.fermer(); };
async function installerTab() {
  const f = docTab(), h = $('#feuille'); if (!f || !h) return; const m = moteur(), cle = f.nom + '|' + T.ctx + '|' + (sourceTab()?.f || ''); if (m.cle === cle && m.hote === h) return;
  (m === gp ? pdf : gp).fermer(); m.cle = cle; m.hote = h; h.innerHTML = '<p class="attente">Ouverture de la tablature…</p>'; h.dataset.genre = m.type;
  if (m === pdf) { await mesurer(element(T.id)).catch(() => {}); if (!T || m.cle !== cle) return; }
  m.installer(h, cle, () => dossier.fichier(f), optionsTab(f));
}
const reglerTab = () => { const f = T && docTab(); if (f && moteur().pret) moteur().regler(optionsTab(f)); };
/* Trois tours de boucle au même tempo : cinq de plus, sans dépasser la piste la plus rapide. */
gp.auTour = n => { if (!T || n % 3) return; const o = optionsTab(docTab()), v = Math.min(o.max || gp.tempo, gp.bpm + 5); if (o.monter && o.boucle && v > gp.bpm) { A.tabVit(v - gp.bpm); if (T.ctx === 'jam') retenir(T.id, gp.bpm); garder(); rendre(); } };
const nomMesures = m => m[0] === m[1] ? 'mesure ' + (m[0] + 1) : 'mesures ' + (m[0] + 1) + ' à ' + (m[1] + 1);
const passagesTab = id => E.boucles.filter(b => b.src === 'tab' && cle(b.x) === cle(id));
gp.auBouger = pdf.auBouger = () => { if (T) { if (gp.choisi) T.passage = null; rendre(); calmer(); } };
/* Mode jeu : plein écran, les commandes s'effacent pendant qu'on joue et reviennent dès que la souris bouge. */
let tCalme; const plein2 = () => !!document.fullscreenElement;
function calmer() { clearTimeout(tCalme); document.documentElement.classList.remove('calme'); if (T && plein2() && moteur().joue) tCalme = setTimeout(() => { if (T && plein2() && moteur().joue) document.documentElement.classList.add('calme'); }, 2200); }
document.addEventListener('pointermove', () => { if (T && plein2()) calmer(); });
document.addEventListener('fullscreenchange', () => { document.documentElement.classList.toggle('jeuplein', plein2()); calmer(); if (P && !parti) rendre(); });

/* Métronome */
const bpmDe = (k, d = 60) => audela[k] ?? E.tempos[k] ?? d;
function metronome(k, o = {}) {
  const m = S.metro, a = S.accel, bpm = o.fixe && E.tempos[k] == null ? o.fixe : bpmDe(k), max = o.max;
  besoin.metro = { k, max: max || 220, d: o.fixe };
  return `<div class="pan"><div class="row">${press('batt', [[0, 'Métronome'], [1, 'Batterie']], m.batt ? 1 : 0)}</div>${m.batt ? `<div class="row" style="margin:8px 0"><select data-m="style" class="court large" aria-label="Style de batterie">${Object.entries(STYLES).map(([k, s]) => `<option value="${k}" ${k === m.style ? 'selected' : ''}>${esc(s.n)}</option>`).join('')}</select><select data-m="casse" class="court large" aria-label="Relances">${[[0, 'Sans relance'], [4, 'Relance / 4 mesures'], [8, 'Relance / 8 mesures']].map(([v, t]) => `<option value="${v}" ${v === m.casse ? 'selected' : ''}>${t}</option>`).join('')}</select></div>` : `<div class="beats" role="group" aria-label="Accents : touche un temps pour le changer">${[...Array(m.temps)].map((_, i) => { const f = m.accents[i] ?? 1; return `<button data-a="accent" data-x="${i}" class="${['muet', '', 'fort'][f]}" aria-label="Temps ${i + 1}, ${['muet', 'normal', 'accentué'][f]}">${i + 1}</button>`; }).join('')}</div>`}
  <div class="row">${btn('metro', metro.marche ? 'Arrêter' : '▶ Lancer', { c: metro.marche ? 'go petit stop' : 'go petit' })}${btn('bpm', '−5', { c: 'v', x: -5, 'aria-label': 'Moins 5' })}${btn('bpm', '−1', { c: 'v', x: -1, 'aria-label': 'Moins 1' })}<span class="num bpm" id="bpm">${metro.marche ? metro.bpm : bpm}</span>${btn('bpm', '+1', { c: 'v', x: 1, 'aria-label': 'Plus 1' })}${btn('bpm', '+5', { c: 'v', x: 5, 'aria-label': 'Plus 5' })}</div>
  ${o.propre ? `<div class="row" style="margin-top:10px">${btn('propre', 'Passage propre ' + (R?.propre || 0) + '/3')}${btn('rate', 'Raté')}<span role="status" class="s">${esc(R?.msg)}</span></div>` : ''}
  <details id="d-metro" ${ouverts.has('d-metro') ? 'open' : ''}><summary>Réglages</summary>
  ${m.batt ? `<div class="row">${btn('tap', 'Taper le tempo')}</div>` : `<div class="row"><span class="s">Temps par mesure :</span><select class="court" data-m="temps" aria-label="Temps par mesure">${[2, 3, 4, 5, 6, 7, 8, 9, 12].map(n => `<option ${n === m.temps ? 'selected' : ''}>${n}</option>`).join('')}</select>${btn('tap', 'Taper le tempo')}</div>
  <div class="row" style="margin-top:10px"><span class="s">Subdivision :</span>${press('sub', [[1, 'Noires'], [2, 'Croches'], [3, 'Triolets'], [4, 'Doubles']], m.sub)}</div>`}
  <label class="f"><span>Volume</span><input type="range" min="5" max="100" value="${Math.round(m.vol * 100)}" data-r="vol"></label>
  <div class="row"><span class="s">Décompte :</span>${press('dec', [[0, 'Aucun'], [1, '1 mesure'], [2, '2 mesures']], m.decompte)}</div>
  <label class="c"><input type="checkbox" data-reg="accel" ${a.on ? 'checked' : ''}>Monter le tempo tout seul</label>
  ${a.on ? `<div class="row"><span>+</span><input class="court" type="number" min="1" max="20" value="${a.pas}" data-acc="pas" aria-label="Augmentation"><span>toutes les</span><input class="court" type="number" min="1" max="64" value="${a.mesures}" data-acc="mesures" aria-label="Nombre de mesures"><span>mesures${max ? ', jusqu’à ' + max : ''}</span></div>` : ''}</details></div>`;
}

/* ---------- Pages ---------- */
const ONGLETS = p => [['bilan', 'Semaine'], ['journal', 'Journal']].map(([k, t]) => `<button data-v="${k}" aria-pressed="${k === p}">${t}</button>`).join('');
const EXTRA = b => btn('extra', E.extras.includes(b.id) ? 'Dans la prochaine séance' : 'Ajouter à la prochaine séance', { x: b.id, on: E.extras.includes(b.id) });
const PASSAGES = l => `<ul>${l.filter(y => !TEL || y.src === 'yt').map(y => `<li style="align-items:center"><button class="lien" style="color:var(--ink);text-align:left" data-a="voirB" data-x="${esc(y.id)}">${esc(y.nom)}</button><span class="s">${[y.src === 'tab' ? 'tablature' + (y.bpm ? ' à ' + y.bpm : '') : y.src === 'yt' ? (y.part ? pos(y.a) + (finDe(y) == null ? ' à la fin' : ' à ' + pos(finDe(y))) : 'vidéo') : 'piste à ' + tempoDe(y), y.acquis && 'acquis', E.extras.includes(y.id) && 'prochaine séance'].filter(Boolean).join(', ')}</span></li>`).join('')}</ul>`;
/* Fin d'un bloc : rien ne se ferme. Case « Attendre » cochée, l'appli attend un geste ; décochée, elle passe à la suite après dix secondes sans musique. */
const temps = () => R.over ? '+' + mmss(Math.floor((R.extra || 0) / 1000)) : mmss(reste());
const quelqueChoseJoue = () => !!(audio.joue || compte || metro.marche || video.joue || T && moteur().joue);
const avecProf = () => { const b = bloc(), x = b?.item && element(b.item); return b?.type === 'lecon' || b?.type === 'jam' && avec(x, 'jam') === 'prof'; };
/* Exercice technique de la semaine : le tempo monte jusqu'à celui de la leçon, à tenir deux minutes. */
const TENIR = 12e4, viser = x => E.buts[x.id]?.t || x.cible || 0;
const texteTenu = x => { const c = viser(x), t = R.tenu || 0; return !c ? 'Il est donné dans la leçon ou sur sa tablature.' : t >= TENIR ? 'Deux minutes à ' + c + '. Si c’était propre, passe à la suite.' : t ? 'Tenu ' + mmss(t / 1000) + ' sur 2:00' : 'À tenir 2 minutes. Le compteur part quand le métronome y est.'; };
function TECHNIQUE(b, x) {
  const t = P.parcours.find(y => y.id === x.parcours), vus = G.etapes(P, E, t.id), libre = b.libre ??= !!x.tampon, borne = vus.findIndex(y => y.tampon), choix = vus.slice(0, borne).filter(y => !y.tampon).slice(-4);
  if (x.tampon) { b.item = choix.at(-1)?.id || b.item; x = element(b.item); }
  const c = viser(x), fait = vus.find(y => y.id === x.id)?.fait, max = c || 220, plein = R.tenu >= TENIR;
  return `${libre && choix.length > 1 ? `<div class="row" style="margin-bottom:12px">${press('tech', choix.map(y => [y.id, esc(y.court || y.nom)]), x.id)}</div>` : ''}<div class="duo">${lecon(x, 'Ouvrir la leçon à droite', '')}${boutonTab(x, 'lecon')}</div><div style="margin-top:12px">${metronome(x.id, { propre: 1, max, fixe: c ? Math.max(30, Math.round(c * .14) * 5) : 50 })}</div>
  <div class="pan" style="margin-top:12px">${x.libre && !c ? '' : `<label class="row"><b>Tempo${P.prof ? ' de ' + esc(P.prof) : ' de la leçon'}</b><input class="court" type="number" min="20" max="300" data-but="${esc(x.id)}" data-q="t" value="${c || ''}" placeholder="?" style="width:80px" aria-label="Tempo à tenir">${x.aConfirmer && !E.buts[x.id]?.t ? '<span class="s">à confirmer dans la leçon</span>' : ''}</label><p class="s" id="tenu" role="status">${fait && !libre ? '' : texteTenu(x)}</p>`}
  ${libre ? '' : fait ? `<p><b>Acquis.</b> ${(n => n.id === x.id || n.tampon ? 'La suite viendra à sa date.' : 'À la prochaine séance : ' + esc(n.nom) + '.')(G.actif(P, E, t.id, auj()))}</p>` : `<div class="row">${btn('techSuite', c ? 'Tempo tenu, leçon suivante' : 'C’est acquis, leçon suivante', { c: plein ? 'go' : '' })}</div>`}</div>${noteBloc(x.id)}`;
}
let tenu0 = 0;
function tenir(b) {
  const n = Date.now(), d = Math.min(3000, n - tenu0); tenu0 = n; if (b.type !== 'technique') return; const x = element(b.item), c = x && viser(x), av = R.tenu || 0; if (av >= TENIR) return;
  const la = c && besoin.metro?.k === x.id && metro.marche && metro.i > 0 && metro.bpm >= c; R.tenu = la ? av + d : 0;
  if (R.tenu >= TENIR) { signal(); rendre(); } else if (av || R.tenu) ecrit('#tenu', texteTenu(x));
}
/* Avant de démarrer des séries : proposer un repos plus court, ou revenir en arrière. */
function REPOS(b) {
  if (!b.cle || !b.serie || R.total - reste() * 1000 > 15e3) return ''; const k = E.repos[b.cle]?.k || 0, p = G.raccourci(P, E, J, auj(), b.cle), dit = i => G.REPOS[i] ? 'un repos de ' + G.REPOS[i] + ' s' : 'en continu, sans repos';
  return p ? `<div class="row" style="margin-top:12px"><span class="s">Deux semaines sans gêne.</span>${btn('repos', 'Essayer ' + dit(p), { x: p })}</div>` : k ? `<div class="row" style="margin-top:12px">${btn('repos', 'Revenir à ' + dit(k - 1), { x: k - 1, c: 'lien' })}</div>` : '';
}
function FINBLOC() {
  const joue = quelqueChoseJoue(), n = R.blocs[R.i + 1], suite = btn('suiv', n?.type === 'bilan' ? 'Passer au bilan' : 'Bloc suivant', { c: joue ? '' : 'go', title: 'Touche N' });
  return `<div class="row finb" role="status"><b class="crem">Bloc terminé.</b>${suite}${joue ? '' : R.dix ? btn('rester', 'Rester ici') + `<span class="s">Suite dans <span id="dix">10</span> s</span>` : bloc().serie ? '' : btn('plus', 'Encore 2 minutes', { x: 2 })}</div>`;
}
const finE = x => G.plus(G.debutSemaine(P, x.e), -1), dates = x => `Du ${esc(G.court(G.debutSemaine(P, x.s)))} au ${esc(G.court(finE(x)))}`;
const NAV = [['seance', 'Séance'], ['programme', 'Programme'], ['repertoire', 'Répertoire'], ['bilan', 'Bilan'], ['reglages', 'Réglages']];
const V = {
  accueil: () => `<section class="hero">${GUITARE}<h1>Guitare</h1><p style="max-width:34ch">Des séances guidées, un métronome, des boucles et un bilan chaque semaine.</p>
    ${TEL || synchro.cle ? SYNCHRO() : ''}<label class="b${TEL ? '' : ' go'}" style="position:relative" tabindex="0"><input type="file" id="ouvre" accept=".json,application/json" style="position:absolute;inset:0;opacity:0;cursor:pointer">Ouvrir mon programme</label><p class="s" style="max-width:38ch">Choisis ton fichier de programme ou une sauvegarde. Il reste sur cet appareil.</p>${erreur ? `<p role="alert" class="pan alerte">${esc(erreur)}</p>` : ''}</section>`,
  seance() {
    const j = auj(), id = choix && P.seances[choix] ? choix : G.prochaine(P, E, J, j), s = compo ? { nom: 'Séance de ' + compo + ' minutes' } : P.seances[id], bl = compo ? G.composer(P, E, J, j, id, compo).blocs : G.preparer(P, E, J, j, id), ph = G.phase(P, E, j), tot = bl.reduce((a, x) => a + x.min, 0), b = G.barres(P, E, J, j, id), avant = G.semaineBrute(P, j) < 0;
    const sem = G.deLaSemaine(P, J, j), nj = G.jours(sem), faits = G.combien(sem.filter(x => x.jour === j)), fait = faits >= ph.parJour, rep = G.aReprendre(J), co = P.seances[ph.aCote], w = G.semaine(P, j) + 1;
    const cf = co && J.filter(x => x.type === ph.aCote && G.lundi(x.jour) === G.lundi(j)), cfait = co && (cf.some(x => x.jour === j) || G.jours(cf) >= (co.parSemaine || 7));
    const mal = J.some(x => x.jour === j && x.confort === 2);
    return `${ESSAI()}<section class="hero${photo('accueil') ? ' ph' : ''}">${photo('accueil') ? `<img src="${photo('accueil')}" alt="">` : GUITARE}<small>${esc(G.joli(j).replace(/^./, c => c.toUpperCase()))}${avant ? '' : ', semaine ' + w}</small><h1>${compo && !R ? esc(s.nom) : avant && !R ? 'Départ le ' + esc(G.court(P.debut)) : fait && !R ? 'C’est fait' : esc(s.nom)}</h1><p style="max-width:34ch">${compo ? 'Composée avec ' + esc(bl.filter(x => !['echauffement', 'pause', 'bilan'].includes(x.type)).map(x => x.t).join(', ')) + '.' : avant ? 'Première séance : ' + esc(s.nom) + ', ' + min(tot) + '.' : fait ? 'Prochaine séance : ' + esc(s.nom) + ', ' + min(tot) + '.' : min(tot) + ', avec ' + esc(bl.filter(x => !['echauffement', 'pause', 'bilan'].includes(x.type)).slice(0, 2).map(x => x.t).join(' et ')) + '.'}</p>
    ${R ? `<button class="go" data-a="reprendre">▶ Reprendre la séance</button><p>${esc(R.nom)}, ${fini() ? 'il reste le bilan' : 'bloc ' + (R.i + 1) + ' (' + esc(bloc().t) + '), il reste ' + mmss(reste())}. ${btn('jeter', confirme === 'jeter' ? 'Oui, ne rien garder' : 'Abandonner', { style: 'margin-left:6px' })}</p>` : `<button class="go" data-a="${compo ? 'compose' : 'go'}" data-x="${compo ? 0 : esc(id)}" data-k="${esc(id)}">▶ ${avant ? 'Essayer' : fait && !compo ? 'Jouer la suivante' : 'Jouer'}</button>`}${rep ? `<p class="s" style="max-width:34ch">À reprendre : ${esc(rep)}</p>` : ''}</section>
    ${mal ? '<div class="pan alerte"><b>Tu as noté une gêne nette aujourd’hui</b><p>Laisse reposer jusqu’à demain. Si elle dure ou augmente, parles-en à un médecin ou à un kiné.</p></div>' : ''}${synchro.choix || synchro.etat === 'cle' ? `<div style="margin-top:18px">${SYNCHRO()}</div>` : ''}${invite && !proprefen() ? `<div class="pan"><b>Installe Guitare comme une appli</b><p>${TEL ? 'Elle aura son icône sur ton écran d’accueil.' : 'Elle aura son icône et sa propre fenêtre, qui se range à côté de la leçon. Ton programme et ton journal y seront déjà.'}</p><div class="row">${btn('installer', 'Installer l’appli')}</div></div>` : ''}${prevenir()}
    <div class="g2 trois"><div><h2>Au programme</h2><ol>${(R?.blocs || bl).map((x, i) => x.type === 'bilan' ? `<li><span>${esc(x.t)}</span><span class="s">${min(x.min)}</span></li>` : `<li class="lig"><button data-a="${R ? 'aller' : compo ? 'compose' : 'goBloc'}" data-x="${i}" data-k="${esc(id)}" title="${R ? 'Aller à ce bloc' : 'Commencer par ce bloc'}"><span>${esc(x.t)}</span><span class="s">${min(x.min)}</span></button></li>`).join('')}</ol><p class="s">${R ? 'C’est la séance en cours. Clique sur un bloc pour y aller.' : 'Clique sur un bloc pour commencer directement par lui.'}</p>${b.txt ? `<p class="s">${esc(b.txt)}${ph.rythme ? ' ' + esc(ph.rythme) : ''}</p>` : ''}</div>
    <div><h2>Cette semaine</h2><div class="pan"><span class="num big">${pluriel(nj, 'jour')} sur ${ph.jours}</span><div class="bar"><i style="width:${Math.min(100, nj / ph.jours * 100)}%"></i></div><p class="s">${sem.length ? min(sem.reduce((a, x) => a + x.min, 0)) + ' jouées, ' + pluriel(sem.length, 'séance') + '.' : avant ? 'Le programme commence ' + esc(G.joli(P.debut)) + '.' : 'Rien de joué pour l’instant.'}</p></div>
    ${co ? `<h2>${esc(co.nom)}</h2><div class="pan"><p>${cfait ? 'C’est fait.' : esc(co.blocs[0].t) + ', ' + min(co.blocs[0].min) + '.'}</p>${cfait || R ? '' : btn('go', 'Lancer', { x: ph.aCote })}</div>` : ''}</div>
    <div><h2>Envie d’autre chose ?</h2>${R ? '' : `<div class="row seg"><span class="s">J’ai</span>${press('duree', G.durees(P, E, J, j, id).map(m => [m, m]), compo)}<span class="s">minutes</span></div>`}<div class="row"><button data-v="repertoire">Juste un morceau</button></div><label class="f" style="margin-top:10px"><span>Autre séance</span><select data-choix ${R ? 'disabled' : ''}>${[...new Set(P.phases.flatMap(p => p.ordre))].map(k => `<option value="${esc(k)}" ${k === id ? 'selected' : ''}>${esc(P.seances[k].nom)}</option>`).join('')}</select></label></div></div>`;
  },
  jeu() {
    if (fini()) return questions();
    const b = bloc(), n = R.blocs[R.i + 1], x = b.item && element(b.item), droite = cote(b, x);
    return `${manche()}<div class="play"><div><h1>${esc(b.t)}</h1><p>${esc(b.d)}</p>${R.over ? '' : b.pas || b.serie ? '<div class="phase" id="phase"></div><p id="pas" class="s"></p>' : ''}<div class="num time${R.over ? ' crem' : ''}" id="t" role="timer">${temps()}</div>
    ${R.over ? FINBLOC() : `<div class="row" style="margin-top:14px"><button class="go${R.fin ? ' stop' : ''}" data-a="pause" style="width:auto">${R.fin ? 'Pause' : R.entame ? 'Reprendre' : 'Démarrer'}</button>${b.serie ? '' : (b.type === 'echauffement' ? [1, 2, 5] : [2, 5, 10]).map(m => btn('plus', '+' + m + ' min', { x: m })).join('')}</div>
    <div class="row" style="margin-top:12px">${btn('suiv', 'Bloc suivant', { title: 'Touche N' })}${n ? `<span class="s">Ensuite : ${esc(n.t)}</span>` : ''}</div>${REPOS(b)}`}${aCote() ? '' : CHOIX()}</div>
    <div>${droite}</div></div>`;
  },
  programme() {
    const j = auj(), w = G.position(P, j), tl = P.parcours.map(t => [t, G.etapes(P, E, t.id)]), vus = l => l.filter(x => !x.suite || x.s <= w), N = Math.ceil(Math.max(12, ...tl.map(x => vus(x[1]).at(-1)?.e || 0))) + 1, mois = []; let av = '';
    for (let i = 0; i < N; i++) { const d = G.versDate(G.debutSemaine(P, i)), m = d.toLocaleDateString('fr-FR', { month: 'long' }); if (m !== av) mois.push([i, m[0].toUpperCase() + m.slice(1)]); av = m; }
    return `${bandeau('Programme', 'programme')}<p>Chaque parcours avance à son rythme. Tu dis où tu en es, et les dates se recalculent toutes seules.</p>
    <div class="tl"><div><div class="mo">${mois.map(([i, m]) => `<span style="left:${i / N * 100}%">${m}</span>`).join('')}</div>${tl.map(([t, l]) => { const c = l.find(x => !x.fait); return `<b>${esc(t.nom)}</b><div class="tk"><span class="now" style="left:${w / N * 100}%"></span>${vus(l).filter(x => x.sem).map(x => `<button data-a="etape" data-x="${esc(x.id)}" data-k="${esc(t.id)}" class="${x.cote ? 'cote' : x.fait ? 'ok' : x === c ? 'on' : ''}" style="left:${x.s / N * 100}%;width:${x.sem / N * 100}%" title="${esc(x.nom)}. ${dates(x)}${x.cote ? ', laissée de côté' : ''}">${esc(x.court || x.nom)}</button>`).join('')}</div>`; }).join('')}</div></div>
    <div class="row" style="margin:8px 0 18px">${btn('sans', 'Semaine sans guitare : tout décaler')}${btn('defaire', 'Annuler', { off: hist.length ? null : 1 })}<span role="status">${esc(msg)}</span></div>
    <div class="g3">${tl.map(([t, l]) => { const c = l.find(x => !x.fait); return `<div class="pan" id="p-${esc(t.id)}" tabindex="-1"><small>${esc(t.nom)}</small>${c ? `<h2>${esc(c.nom)}</h2><p>${dates(c)}</p><div class="row">${c.s > w ? btn('avancer', 'Commencer dès maintenant', { x: t.id }) : btn('acquis', 'Acquis, je passe à la suite', { x: t.id }) + (G.deLecons(P, t) ? btn('laisser', 'Je laisse de côté, je passe à la suite', { x: t.id }) : '') + btn('encore', 'Pas encore, +1 semaine', { x: t.id })}</div>${c.suite || vus(l).at(-1) === c ? '' : `<p class="s" style="margin-top:10px">Fin de tout le parcours : ${esc(G.court(finE(vus(l).at(-1))))}.</p>`}` : '<h2>Parcours terminé</h2>'}</div>`; }).join('')}</div>
    ${P.suivi && !E.sansQuestions ? '<p class="s" style="margin-top:18px">Si tu vas plus vite, la limite de barrés reste la même : elle augmente avec les semaines, pas avec les leçons.</p>' : ''}
    <h2>Mes leçons</h2>${tl.filter(([t]) => t.items.some(x => x.url)).map(([t, l]) => `<ul>${vus(l).filter(x => !x.tampon).map(x => `<li id="l-${esc(x.id)}" tabindex="-1" style="align-items:center;flex-wrap:wrap"><span style="flex:1 1 240px"><b class="${x.fait && !x.cote ? 'ok' : ''}">${esc(x.nom)}</b><br><small>${esc(t.nom)}, ${x.cote ? 'laissée de côté' : x.fait || !x.sem ? 'acquis' : dates(x).replace('D', 'd')}${x.parties ? ', ' + (E.parties[x.id]?.length || 0) + ' partie' + (E.parties[x.id]?.length > 1 ? 's' : '') + ' sur ' + x.parties.length : ''}</small></span>${x.cote ? btn('revenir', 'La reprendre', { x: x.id, k: t.id }) : ''}${LECON(x.url)}</li>`).join('')}</ul>`).join('')}
    ${TEL ? '' : `<h2>Contenu des séances</h2><p class="s">Les mots entre accolades, comme {lecon}, se remplissent tout seuls. Les étapes d’un bloc s’écrivent une par ligne : minutes | titre | consigne.</p>
    ${Object.entries(P.seances).map(([k, s]) => `<details id="d-${esc(k)}" ${ouverts.has('d-' + k) ? 'open' : ''}><summary>${esc(s.nom)}</summary>${s.blocs.map((b, i) => { const at = c => `data-s="${esc(k)}" data-i="${i}" data-c="${c}"`; return `<div class="ed"><input ${at('t')} value="${esc(b.t)}" aria-label="Nom du bloc"><input ${at('min')} type="number" min="0.5" max="90" step="0.5" value="${b.min}" aria-label="Minutes" ${b.serie ? 'disabled' : ''}>${b.type === 'bilan' ? '' : `<textarea ${at('d')} aria-label="Consigne">${esc(b.d)}</textarea>`}${b.pas ? `<textarea ${at('pas')} rows="${b.pas.length + 1}" aria-label="Étapes du bloc">${esc(b.pas.map(q => q.join(' | ')).join('\n'))}</textarea>` : ''}</div>${b.type === 'bilan' || s.aCote ? '' : `<div class="row" style="margin-bottom:18px">${btn('haut', 'Monter', { x: i, k, off: i ? null : 1 })}${btn('oter', 'Retirer', { x: i, k, off: s.blocs.length < 2 ? 1 : null })}</div>`}`; }).join('')}${s.aCote ? '' : btn('ajout', 'Ajouter un bloc', { k })}</details>`).join('')}`}`;
  },
  repertoire() {
    const l = morceaux(), futur = morceaux(1).filter(m => m.futur), seuls = E.boucles.filter(b => !b.tout && !E.perso.some(m => m.boucles?.includes(b.id)) && !morceaux(1).some(m => m.passages.includes(b))), ed = editer && E.perso.find(y => y.id === editer), v = k => esc(ed?.[k] || '');
    if (editer && !ed) { const n = decouvertes(); return `<h1 style="margin-top:28px">Ajouter un morceau</h1><div class="g2" style="margin-top:14px">${TEL ? '' : `<div class="pan"><b>Trouvés dans ton dossier</b>${dossier.etat !== 'ok' ? `<div style="margin-top:10px">${DOSSIER()}</div>` : n.length ? `<ul class="trouves">${n.map(y => `<li><span class="titre"><b>${esc(y.nom)}</b><small>${[y.pistes && pluriel(y.pistes, 'piste'), y.docs && pluriel(y.docs, 'tablature')].filter(Boolean).join(', ')}</small></span>${btn('ajouterCode', 'Ajouter', { x: y.code })}</li>`).join('')}</ul>` : `<p class="s">Rien de nouveau pour l’instant. Range les fichiers d’une leçon dans « ${esc(dossier.nom)} » : elle apparaîtra ici.</p>`}</div>`}
    <div class="pan"><b>Avec un lien YouTube</b><form data-f="perso"><label class="f"><span>Lien de la vidéo</span><input name="url" placeholder="https://youtu.be/…" autocomplete="off"></label><label class="f"><span>Nom du morceau</span><input name="nom" required autocomplete="off"></label><label class="f"><span>Artiste (facultatif)</span><input name="artiste" autocomplete="off"></label><label class="f"><span>Guitare</span><select name="guitare" required><option value="">Choisir</option>${Object.entries(GUITARES).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>${TEL ? '' : '<p class="s">Tu ajouteras ensuite les fichiers de ton choix depuis sa fiche.</p>'}<button class="go" style="margin-top:8px;min-height:48px;padding:0 28px">Ajouter</button></form></div></div><div class="row" style="margin-top:14px">${btn('pasNeuf', 'Annuler')}</div>`; }
    if (editer) return `<h1 style="margin-top:28px">Modifier le morceau</h1><form data-f="perso"><div class="g2"><div><label class="f"><span>Nom</span><input name="nom" required value="${v('nom')}" autocomplete="off"></label><label class="f"><span>Artiste</span><input name="artiste" value="${v('artiste')}" autocomplete="off"></label></div>
    <div><label class="f"><span>Lien de la vidéo YouTube ou de la leçon</span><input name="url" value="${v('url')}" placeholder="https://" autocomplete="off"></label>${entiere(ed.id) ? `<label class="f"><span>Autre vidéo, où le morceau est joué en entier (facultatif)</span><input name="jeu" value="${jeuDe(ed.id) && jeuDe(ed.id).v !== entiere(ed.id).v ? 'https://youtu.be/' + esc(jeuDe(ed.id).v) : ''}" placeholder="https://youtu.be/…" autocomplete="off"></label>` : ''}<label class="f"><span>Tempo à atteindre</span><input name="cible" type="number" min="20" max="300" value="${v('cible')}" placeholder="${hautDe(element(ed.id)) || ''}"></label></div></div><div class="row" style="margin-top:14px"><button class="go" style="font-size:18px;min-height:52px;padding:0 28px">Enregistrer</button></div></form><div class="row" style="margin-top:10px">${btn('pasNeuf', 'Annuler')}</div>`;
    return `${bandeau('Répertoire', 'repertoire')}<ul class="rep" style="margin-top:14px">${l.map(m => `<li><button class="lien titre" data-a="fiche" data-x="${esc(m.id)}"><b>${esc(m.nom)}</b><small>${[m.artiste, m.s, m.st && (GUITARES[m.g]?.toLowerCase() || 'guitare à préciser'), delaisse(m)].filter(Boolean).map(esc).join(', ')}</small></button>${statut(m)}<span class="jauge"><small>${m.t ? 'Tempo ' + m.t + (m.but ? ' sur ' + m.but : '') : m.but ? 'Objectif ' + m.but : ''}</small>${m.but ? `<span class="bar"><i style="width:${Math.min(100, m.t / m.but * 100)}%"></i></span>` : ''}</span><span class="row">${btn('fiche', 'Fiche', { x: m.id })}${R ? '' : btn('morceau', 'Jouer', { x: m.item })}</span></li>`).join('')}</ul><div class="row" style="margin-top:14px">${btn('neuf', 'Ajouter un morceau')}${R ? '<span class="s">Une séance est en cours : termine-la pour lancer un morceau.</span>' : ''}</div>
    ${futur.length ? `<details id="d-futur" ${ouverts.has('d-futur') ? 'open' : ''}><summary>Leçons à venir</summary><ul class="rep">${futur.map(m => `<li><button class="lien titre" data-a="fiche" data-x="${esc(m.id)}"><b>${esc(m.nom)}</b></button>${btn('fiche', 'Fiche', { x: m.id })}</li>`).join('')}</ul></details>` : ''}
    ${seuls.some(y => !TEL || y.src === 'yt') ? `<details id="d-seuls" ${ouverts.has('d-seuls') ? 'open' : ''}><summary>Autres passages</summary>${PASSAGES(seuls)}</details>` : ''}`;
  },
  fiche() {
    const m = morceaux(1).find(y => y.id === fiche); if (!m) return V.repertoire();
    const c = G.courbe(J, m.ids), t = G.temps(J, m.ids), o = E.buts[m.id] || {}, x = element(m.item), sansLien = m.perso && x?.code && !lien(x.url);
    return `<div class="row" style="margin-top:14px"><button data-v="repertoire">← Répertoire</button></div><div class="row" style="margin-top:12px"><h1>${esc(m.nom)}</h1><span class="s" style="margin-right:auto">${[m.artiste, m.s].filter(Boolean).map(esc).join(', ')}</span>${guitare(m)}${statut(m)}${R ? '' : btn('morceau', 'Jouer', { x: m.item, c: 'go', style: 'min-height:48px;font-size:18px;padding:0 28px' })}</div>
    <div class="g2" style="margin-top:14px"><div class="pan"><b>Courbe de tempo</b>${c.length ? COURBE(c, m.but) : `<p class="s">Elle se dessine dès ta première séance sur ce morceau${ME?.on ? ' (en essai, elle reste dans l’essai)' : ''}.</p>`}${c.length > 1 ? `<details id="d-pts" ${ouverts.has('d-pts') ? 'open' : ''}><summary>Tous les tempos notés</summary><ul>${[...c].reverse().map(p => `<li><span>${esc(G.court(p.jour))}</span><span>${p.t}</span></li>`).join('')}</ul></details>` : ''}<p class="s">${t.fois ? `${min(t.min)} jouées en ${pluriel(t.fois, 'séance')}, la dernière le ${esc(G.court(t.dernier))}.` : 'Pas encore de temps joué.'}</p></div>
    <div><div class="pan"><b>Objectif</b><div class="row" style="margin-top:8px"><label>De <input class="court" type="number" min="20" max="300" data-tempo="${esc(m.item)}" value="${E.tempos[m.item] || ''}" style="width:80px" aria-label="Tempo du moment"></label><label>à <input class="court" type="number" min="20" max="300" data-but="${esc(m.id)}" data-q="t" value="${m.but || ''}" style="width:80px" aria-label="Tempo visé"></label><label>pour le <input class="court" type="date" data-but="${esc(m.id)}" data-q="d" value="${esc(o.d || '')}" style="max-width:170px"></label></div><p>${esc(versBut(m))}</p></div>
    <div class="pan"><b>${TEL ? 'Leçon' : 'Tablatures, pistes et leçon'}</b>${dossier.etat === 'ok' || TEL ? '' : `<p class="s">Ouvre ton dossier dans Réglages pour les retrouver ici.</p>`}<div class="row" style="margin-top:8px">${x ? GENRES.flatMap(([k, t]) => docsDe(x).filter(f => genre(f) === k).map(f => btn('tabOuvrir', k === 'lecon' && x.titre ? 'PDF' : t, { x: x.id, k: f.nom, ctx: k === 'lecon' ? 'lecon' : 'jam' }))).join('') : ''}${x?.pistes?.some(p => !absent(p)) && dossier.etat === 'ok' ? btn('voirP', 'Pistes MP3', { x: x.id }) : ''}${LECON(x?.url, m.perso ? idYT(x?.url || '') ? 'Ouvrir sur YouTube' : x?.code ? 'Leçon' : 'Ouvrir le lien' : 'Leçon')}${sansLien ? btn('lien', '+ Lien de la leçon', { 'aria-expanded': lienDe === fiche ? 'true' : 'false' }) : ''}${TEL ? '' : btn('fichier', relier === fiche ? 'Fermer' : '+ Ajouter un fichier', { 'aria-expanded': relier === fiche ? 'true' : 'false' })}${!docsDe(x).length && !x?.pistes?.length && !lien(x?.url) ? '<span class="s">Rien pour ce morceau.</span>' : ''}</div>${sansLien && lienDe === fiche ? `<form data-f="lien" class="row" style="margin-top:8px"><input name="url" required placeholder="Colle ici l’adresse de la leçon (facultatif)" aria-label="Lien de la leçon" autocomplete="off" style="flex:1;min-width:200px;width:auto"><button>Enregistrer</button></form>` : ''}${RELIER(m, x)}${fen && !proprefen() ? FENETRE() : ''}</div>
    <div class="pan"><b>${entiere(cle(m.id)) ? 'Vidéo et passages' : 'Mes passages'}</b>${entiere(cle(m.id)) ? `<div class="row" style="margin-top:8px">${btn('voirB', '▶ Voir la vidéo et ses parties', { x: entiere(cle(m.id)).id })}</div>` : ''}${m.passages.some(y => !TEL || y.src === 'yt') ? PASSAGES(m.passages) : TEL ? '' : '<p class="s">Garde un passage depuis une piste ou une tablature : il apparaîtra ici.</p>'}${m.perso && entiere(m.id) ? '' : `<details id="d-yt" ${ouverts.has('d-yt') ? 'open' : ''}><summary>Ajouter un passage YouTube</summary><form data-f="yt"><input type="hidden" name="x" value="${esc(m.item)}"><label class="f"><span>Adresse de la vidéo</span><input name="u" required placeholder="https://youtu.be/…" autocomplete="off"></label><label class="f"><span>Nom du passage</span><input name="n" required placeholder="Exemple : solo, première phrase" autocomplete="off"></label><button>Créer</button></form></details>`}</div>
    ${noteBloc(m.item)}${m.perso ? `<div class="row">${btn('neuf', 'Modifier', { x: m.id })}${btn('supprM', confirme === m.id ? 'Oui, supprimer' : 'Supprimer', { x: m.id })}</div>` : ''}</div></div>`;
  },
  tab() {
    const x = element(T.id), l = docsDe(x), f = docTab(), m = moteur(), o = f && optionsTab(f), src = sourceTab(), jeu = R && vue === 'jeu' && !fini(), estGP = m === gp, muet = f && ['prof', 'rien'].includes(avec(x, T.ctx, estGP ? 'gp' : 'pdf')), g = T.passage && boucle(T.passage), gardes = passagesTab(T.id);
    const docs = GENRES.flatMap(([k, t]) => { const d = l.filter(y => genre(y) === k); return d.map((y, i) => [y.nom, (k === 'lecon' && x.titre ? 'PDF' : t) + (d.length > 1 ? ' ' + (i + 1) : '')]); }), menu = (k, t, c) => btn('tabMenu', t + ' ▾', { x: k, c, 'aria-expanded': T.menu === k ? 'true' : 'false' });
    const lire = btn('tabLire', m.joue ? 'Pause' : estGP && !muet ? '▶ Jouer' : '▶ Défiler', { c: m.joue ? 'go stop' : 'go', off: m.pret ? null : 1 });
    return `<div class="tabh"><div class="row">${btn('tabFermer', jeu ? '← Séance' : '← Retour', { title: 'Échap' })}<b class="tabn">${esc(x.titre || x.nom)}</b>${docs.length > 1 ? press('tabDoc', docs.map(([v, t]) => [v, t]), f?.nom) : ''}${jeu && R.over ? FINBLOC() : ''}<span class="pousse"></span>${btn('tabPlein', plein2() ? 'Quitter le mode jeu' : 'Mode jeu', { title: 'Plein écran, touche F' })}${jeu ? `<span class="num tmin${R.over ? ' crem' : ''}" id="t" role="timer">${temps()}</span>${R.over ? '' : btn('pause', R.fin ? 'Pause minuteur' : 'Démarrer le minuteur', { c: R.fin ? 'stop' : '' })}` : ''}</div>
    ${!f ? '' : `${AVEC(x, T.ctx, estGP ? 'gp' : 'pdf')}<div class="row">${lire}${btn('tabDebut', 'Au début')}${estGP || src ? `${btn('tabVit', '−5', { x: -5, c: 'v', 'aria-label': 'Ralentir de 5' })}${NOMBRE(m.bpm || o.bpm, src?.bpm || gp.tempo, 'tabVit')}${btn('tabVit', '+5', { x: 5, c: 'v', 'aria-label': 'Accélérer de 5' })}`
      : `${btn('tabDuree', 'Plus lent', { x: 1.08, c: 'v' })}<span class="num tmin" title="Durée pour tout descendre">${mmss(o.duree || 180)}</span>${btn('tabDuree', 'Plus vite', { x: 1 / 1.08, c: 'v' })}`}${estGP ? menu('passage', g ? 'Passage : ' + esc(g.nom) : (m.choisi || m.partie === -2) && m.mesures() ? 'Passage : ' + nomMesures(m.mesures()) : 'Passage', 'bl') : o.marques ? '' : MARQUES(o)}${menu('reglages', 'Réglages')}</div>
    ${T.menu === 'passage' && estGP ? `<div class="row menu2">${m.liste.length > (src ? 1 : 0) || gardes.length ? `<select class="court large" data-tabpartie aria-label="Partie du fichier">${(m.choisi || m.partie === -2) && !g ? `<option value="" selected>${nomMesures(m.mesures() || [0, 0]).replace('m', 'M')}</option>` : ''}${src && !x.titre ? '' : `<option value="-1" ${!g && !m.choisi && m.partie < 0 ? 'selected' : ''}>Tout le fichier</option>`}${m.liste.map((s, i) => `<option value="${i}" ${!g && !m.choisi && i === m.partie ? 'selected' : ''}>${esc(s.nom)}</option>`).join('')}${gardes.length ? `<optgroup label="Mes passages">${gardes.map(b => `<option value="${esc(b.id)}" ${b === g ? 'selected' : ''}>${esc(b.nom)}</option>`).join('')}</optgroup>` : ''}</select>` : ''}${coche('tabBoucle', 'Répéter en boucle', S.tab.boucle)}${coche('tabMonter', MONTE, o.monter, o.max ? 'Jusqu’à ' + o.max : '')}${g ? `<label>Nom <input class="nomp" data-nomb="${esc(g.id)}" id="nb-${esc(g.id)}" value="${esc(g.nom)}"></label>${EXTRA(g)}${btn('supprB', confirme === g.id ? 'Oui, supprimer' : 'Supprimer', { x: g.id })}` : m.choisi ? btn('tabGarder', 'Garder ce passage', { c: 'bl' }) : '<span class="s">Glisse sur des mesures pour choisir un passage.</span>'}</div>` : ''}
    ${T.menu === 'reglages' ? `<div class="row menu2">${estGP ? coche('tabDecompte', 'Décompte', S.tab.decompte) + (src ? `<span class="s">Curseur</span>${btn('tabCale', '◀', { x: .1, title: 'Le curseur est en avance : le retarder un peu', 'aria-label': 'Retarder le curseur' })}${btn('tabCale', '▶', { x: -.1, title: 'Le curseur est en retard : l’avancer un peu', 'aria-label': 'Avancer le curseur' })}` : coche('tabMetro', 'Métronome', S.tab.metro) + `<span class="s">Son</span><select class="court" data-son aria-label="Son de la guitare">${Object.entries(SONS).map(([k, [t]]) => `<option value="${k}" ${k === o.guitare ? 'selected' : ''}>${t}</option>`).join('')}</select>`) : `${o.marques ? MARQUES(o) : ''}${src ? '' : coche('tabBoucle', 'Recommencer à la fin', S.tab.boucle)}`}<span class="s">Taille</span>${btn('tabZoom', 'A−', { x: -.1, 'aria-label': 'Réduire' })}${btn('tabZoom', 'A+', { x: .1, 'aria-label': 'Agrandir' })}</div>` : ''}`}
    ${m.erreur ? `<p role="alert">${esc(m.erreur)}</p>` : estGP && f && !m.pret ? `<p class="s" role="status">${esc(m.etape) || 'Préparation du son… ' + (m.chargement ? m.chargement + ' %' : '')}</p>` : ''}</div>${jeu ? `<b class="num coin${R.over ? ' crem' : ''}" id="t2">${temps()}</b>` : ''}${f ? '<div id="feuille" data-fige tabindex="-1"></div>' : `<div class="pan" style="margin:18px">${dossier.etat === 'ok' ? '<p>Aucune tablature de ce morceau dans ton dossier.</p>' : DOSSIER()}</div>`}`;
  },
  /* Un passage gardé ou une piste, ouverts depuis la fiche d'un morceau. */
  passage() {
    const b = bouclier?.id ? boucle(bouclier.id) : null, x = bouclier?.x && element(bouclier.x), c = x && avec(x, 'jam');
    return `<div class="row" style="margin-top:14px">${fiche ? btn('fiche', '← Fiche du morceau', { x: fiche }) : '<button data-v="repertoire">← Répertoire</button>'}</div><div class="etroit">${b ? lecteur(b, { titre: b.part ? morceauDe(b) + ', ' + b.nom.toLowerCase() : b.tout ? P.projet.nom : b.nom }) + (b.tout || b === entiere(proprio(b)) ? '' : b.part ? `<div class="row">${EXTRA(b)}${btn('acquisB', b.acquis ? 'Acquis' : 'Marquer acquis', { on: !!b.acquis, x: b.id })}</div>` : `<label class="f"><span>Nom</span><input data-nomb="${esc(b.id)}" id="nb-${esc(b.id)}" value="${esc(b.nom)}"></label><div class="row">${EXTRA(b)}${btn('acquisB', b.acquis ? 'Acquis' : 'Marquer acquis', { on: !!b.acquis, x: b.id })}${btn('supprB', confirme === b.id ? 'Oui, supprimer' : 'Supprimer', { x: b.id })}</div>`) : x ? AVEC({ ...x, url: '' }, 'jam') + (x.pistes?.some(p => p.f === c) ? pistes(x, c, '', boutonTab(x, 'jam')) : '') : '<p>Ce passage n’existe plus.</p>'}</div>`;
  },
  bilan() {
    const j = auj(), d = bSem || G.lundi(j), b = G.bilan(P, E, J, d), w = G.ecart(G.lundi(P.debut), d) / 7, mx = Math.max(30, ...b.parJour), dm = b.min - b.minAvant;
    return `${bandeau('Bilan de la semaine', 'bilan')}<div class="row">${ONGLETS('bilan')}<p class="s" style="margin-right:auto">Du ${esc(G.court(d))} au ${esc(G.court(G.plus(d, 6)))}${w >= 0 ? ', semaine ' + (w + 1) : ''}</p>${btn('bsem', 'Semaine d’avant', { x: -7 })}${btn('bsem', 'Semaine d’après', { x: 7, off: d >= G.lundi(j) ? 1 : null })}</div>
    <div class="g3" style="margin-top:16px"><div class="pan"><span class="num big">${b.jours}${b.prevus ? ' sur ' + b.prevus : ''}</span><p>${b.jours > 1 ? 'jours joués' : 'jour joué'}, ${pluriel(b.seances, 'séance')}</p></div><div class="pan"><span class="num big">${min(b.min)}</span><p>${b.minAvant ? (dm > 0 ? min(dm) + ' de plus' : dm < 0 ? min(-dm) + ' de moins' : 'autant') + ' que la semaine d’avant' : 'jouées cette semaine'}</p></div>
    ${Object.entries(b.tempos).slice(0, 1).map(([k, t]) => `<div class="pan"><span class="num big">${t.de === t.a ? t.a : t.de + ' → ' + t.a}</span><p>tempo, ${esc(nomTempo(k))}</p></div>`).join('') || '<div class="pan"><span class="num big">–</span><p>pas de tempo noté</p></div>'}</div>
    <div class="g2"><div><h2>Minutes par jour</h2><div class="joursem">${b.parJour.map((m, i) => `<div><small style="color:var(--ink)">${m ? Math.round(m) : ''}</small><i style="height:${m / mx * 100}%"></i><small>${['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'][i]}</small></div>`).join('')}</div>
    ${(() => { const l = morceaux().map(m => [m, G.temps(J, m.ids, d, G.plus(d, 6)).min]).filter(x => x[1] >= 1).sort((x, y) => y[1] - x[1]), mt = l[0]?.[1]; return l.length ? `<h2>Temps par morceau</h2><div class="tpm">${l.slice(0, 5).map(([m, n]) => `<button class="lien" data-a="fiche" data-x="${esc(m.id)}">${esc(m.nom)}</button><i><b style="width:${n / mt * 100}%"></b></i><small>${min(n)}</small>`).join('')}</div>` : ''; })()}
    <h2>À reprendre</h2>${b.reprendre.length ? `<ul>${b.reprendre.map(t => `<li><span>${esc(t)}</span></li>`).join('')}</ul>` : '<p class="s">Aucun passage noté.</p>'}${b.resiste.length ? `<p class="s">Ce qui résiste le plus : ${b.resiste.slice(0, 2).map(([r, n]) => esc(r.toLowerCase()) + ' (' + n + ' fois)').join(', ')}.</p>` : ''}</div>
    <div><h2>Et maintenant ?</h2><p>${esc(conseil(b))}</p>${morceaux().filter(m => E.buts[m.id]?.d && m.but > m.t).map(m => `<p><button class="lien" data-a="fiche" data-x="${esc(m.id)}">Objectif ${esc(m.nom)}</button> : ${esc(versBut(m))}</p>`).join('')}${P.parcours.map(t => { const c = G.actif(P, E, t.id, j), f = G.aFaire(P, E, t.id), dc = G.decalage(P, E, t.id), no = f && f.s > G.position(P, j); return c ? `<div class="pan"><small>${esc(t.nom)}, ${dc > 0 ? 'plus long que prévu de ' + dureeSem(dc) : dc < 0 ? 'en avance de ' + dureeSem(-dc) : 'à l’heure'}</small><h2>${esc(c.nom)}</h2>${c.parties ? `<p class="s">${E.parties[c.id]?.length || 0} sur ${c.parties.length} parties vues</p>` : ''}${no || !f ? `<p class="s">${f ? 'La suite commence le ' + esc(G.court(G.debutSemaine(P, f.s))) : 'Parcours terminé'}.</p>` : `<div class="row">${btn('acquis', 'Acquis, à la suite', { x: t.id })}${G.deLecons(P, t) ? btn('laisser', 'Laisser de côté', { x: t.id }) : ''}${btn('encore', 'Prolonger d’une semaine', { x: t.id })}</div>`}</div>` : ''; }).join('')}
    <div class="row" style="margin-top:14px"><button data-v="seance" class="go" style="font-size:18px;min-height:52px;padding:0 22px">On continue</button>${btn('copier', 'Copier pour Claude')}${btn('defaire', 'Annuler', { off: hist.length ? null : 1 })}</div><p role="status">${esc(msg)}</p>
    ${P.suivi && !E.sansQuestions && G.calme(P, J, j) ? `<div class="pan" style="margin-top:14px"><b>Quatre semaines sans aucune gêne</b><p>Veux-tu retirer les questions sur le confort et les barrés, avec leurs limites ?</p>${btn('questions', 'Oui, les retirer')}</div>` : ''}</div></div>`;
  },
  journal() {
    const w = {}; G.recents(J).forEach(e => (w[G.lundi(e.jour)] ??= []).push(e));
    return `<h1 style="margin-top:28px">Journal</h1><div class="row" style="margin-top:10px">${ONGLETS('journal')}</div>${supprime ? `<div class="row"><span>Séance supprimée.</span>${btn('retablir', 'Annuler')}</div>` : ''}
    ${Object.entries(w).sort((a, b) => a[0] < b[0] ? 1 : -1).map(([k, l]) => `<h2>Semaine du ${esc(G.court(k))}</h2><ul>${l.sort((a, b) => a.jour < b.jour ? 1 : a.jour > b.jour ? -1 : b.ts - a.ts).map(e => `<li><span><b>${esc(G.joli(e.jour).replace(/^./, c => c.toUpperCase()))}</b>, ${esc(e.nom)}<br><small>${[Object.entries(e.tempos || {}).map(([a, t]) => esc(nomTempo(a)) + ' à ' + t).join(', '), e.lecon ? esc(e.lecon) : '', e.resiste?.length ? 'a résisté : ' + esc(e.resiste.join(', ').toLowerCase()) : '', e.confort ? ['', 'légère gêne', 'gêne nette'][e.confort] : '', e.barre ? 'avec barrés' : ''].filter(Boolean).join('. ')}</small>${e.reprendre ? `<br><small>À reprendre : ${esc(e.reprendre)}</small>` : ''}</span><span class="row">${min(e.min)}${btn('suppr', 'Supprimer', { x: e.id })}</span></li>`).join('')}</ul>`).join('') || '<p>Ta première séance apparaîtra ici.</p>'}
    <details id="d-oubli" ${ouverts.has('d-oubli') ? 'open' : ''}><summary>Ajouter une séance oubliée</summary><form data-f="oubli"><label class="f"><span>Jour</span><input type="date" name="j" required max="${auj()}" value="${auj()}"></label><label class="f"><span>Séance</span><select name="s">${Object.entries(P.seances).map(([k, s]) => `<option value="${esc(k)}">${esc(s.nom)}</option>`).join('')}</select></label><label class="f"><span>Minutes jouées</span><input type="number" name="m" min="1" max="300" required></label><label class="f"><span>Passage à reprendre (facultatif)</span><input name="r"></label><button>Ajouter</button></form></details>`;
  },
  reglages() {
    return `<h1 style="margin-top:28px">Réglages</h1><div class="g2"><div>
    <h2>Mode essai</h2><div class="pan">${ME?.on ? `<b>Activé${ME.fin ? ' jusqu’au ' + esc(G.court(G.plus(ME.fin, -1))) : ''}</b><p>Tout fonctionne, mais rien ne compte. En sortant, tu retrouves ton vrai suivi comme tu l’as laissé.</p><div class="row">${btn('sortirEssai', 'Sortir de l’essai')}</div>` : `<p>Pour découvrir l’appli ou une nouveauté sans laisser de traces. Tu pars d’une copie de ton suivi, et tu retrouves l’original en sortant.${lire('programme', null, 'essai.') ? ' Un nouvel essai remplace le précédent.' : ''}</p><div class="row">${btn('entrerEssai', 'Commencer un essai')}${lire('programme', null, 'essai.') ? btn('reprendreEssai', 'Reprendre le dernier essai') : ''}</div>`}</div>
    ${SYNCHRO()}${TEL ? '' : `<h2>Dossier de pistes</h2><div class="pan">${dossier.etat === 'ok' ? `<b>« ${esc(dossier.nom)} »</b><p>${pluriel(dossier.pistes().length, 'piste')} trouvée${dossier.pistes().length > 1 ? 's' : ''}. ${manquants().length ? manquants().length + ' manquent pour les séances à venir.' : 'Rien ne manque pour les séances à venir.'}</p><div class="row">${btn('verifier', 'Relire le dossier')}${dossier.possible ? btn('dossier', 'Changer de dossier') : ''}</div>` : DOSSIER()}</div>`}
    <h2>Sauvegarde</h2><div class="pan"><p>${synchro.cle ? 'Ton suivi est aussi dans ton espace privé. Tu peux en garder une copie ici.' : 'Tes séances, réglages et boucles restent dans ce navigateur. Garde une copie de temps en temps, ou pour passer sur un autre appareil.'}${S.sauve ? ' Dernière copie : ' + esc(G.court(S.sauve)) + '.' : ''}${lire('programme', null, 'essai.') ? ' Elle contient ton vrai suivi et ton essai.' : ''}</p><div class="row">${btn('sauver', 'Télécharger une sauvegarde')}</div></div></div>
    <div><h2>Programme</h2><div class="pan"><b>${esc(P.nom)}</b><p>Pour le trimestre suivant ou pour reprendre une sauvegarde, ouvre le fichier ici. Un nouveau programme garde ton journal.</p><label class="f"><span>${ME?.on ? 'Ouvrir une sauvegarde ou un complément' : 'Ouvrir un programme, un complément ou une sauvegarde'}</span><input type="file" id="ouvre" accept=".json,application/json"></label>${erreur ? `<p role="alert">${esc(erreur)}</p>` : ''}${voir ? `<p><b>Cette sauvegarde remplacera ${voir.essai ? 'ton suivi et ton essai' : 'ton vrai suivi'}</b> : ${pluriel(voir.journal.length, 'séance')} au journal, contre ${lire('journal', [], '').length} maintenant${voir.essai ? (n => n ? `, et ${n} morceau${n > 1 ? 'x ajoutés' : ' ajouté'} dans l’essai` : '')(voir.essai.etat.perso?.length) : ''}.</p><div class="row">${btn('remplacer', 'Oui, remplacer')}${btn('garderIci', 'Non')}</div>` : ''}</div>
    <h2>Son et affichage</h2><div class="pan"><div class="row">${btn('essai', 'Tester le son')}</div><p class="s">Tu dois entendre quatre coups. Sinon, vérifie la sortie son de l’appareil : ampli ou casque.</p>${Object.keys(photos).length ? `<label class="c"><input type="checkbox" data-reg="photos" ${S.photos ? 'checked' : ''}>Afficher mes photos</label>` : ''}${P.suivi ? `<label class="c"><input type="checkbox" data-reg="questions" ${E.sansQuestions ? '' : 'checked'}>Questions sur le confort et les barrés</label>` : ''}</div>
    ${proprefen() || screen.availWidth < 821 ? '' : `<h2>Fenêtre de l’appli</h2><div class="pan">${FENETRE()}</div>`}${TEL ? '' : `<h2>Raccourcis</h2><p class="s">Pendant la séance. Espace : le premier appui démarre le bloc, les suivants lancent ou arrêtent la vidéo, la piste ou le métronome. Pour une leçon, le jam avec ${esc(P.prof || 'le prof')} ou une pause, ils arrêtent et relancent le minuteur. Dans une tablature, espace la lance ou l’arrête, et F ouvre le mode jeu. N : bloc suivant. Flèches : bloc précédent ou suivant. M : métronome. + et − : tempo.</p>`}</div></div>`;
  },
};
/* Suivi partagé : liaison, état et choix de départ. */
const heure = t => { const j = G.jour(t), h = new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); return (j === auj() ? 'aujourd’hui' : 'le ' + G.court(j)) + ' à ' + h; };
function SYNCHRO() {
  const y = synchro, titre = `<h2>${P ? 'Téléphone et ordinateur' : 'Retrouver mon suivi'}</h2>`;
  if (!y.cle) return `${titre}<div class="pan"><p>${P ? 'Ton programme, ton journal et tes réglages de morceaux sont partagés entre tes appareils, dans ton espace GitHub privé.' : 'Colle ta clé d’accès : ton programme et ton journal arrivent tout seuls.'}</p><form data-f="cle"><label class="f"><span>Clé d’accès GitHub</span><input name="cle" type="password" required autocomplete="off" placeholder="github_pat_…"></label><button class="go petit">Relier cet appareil</button></form>${y.message ? `<p role="alert">${esc(y.message)}</p>` : ''}</div>`;
  if (y.choix) return `${titre}<div class="pan alerte" role="alert"><b>Cet appareil a déjà un suivi</b><p>Il compte ${pluriel(y.choix.ici, 'séance')}, et le suivi partagé ${pluriel(y.choix.la, 'séance')}. Toutes les séances seront réunies. Pour les réglages qui diffèrent, lequel garder ?</p><div class="row">${btn('synchroLa', 'Le suivi partagé', { c: 'go petit' })}${btn('synchroIci', 'Celui de cet appareil')}</div></div>`;
  const t = { cours: 'Synchronisation en cours…', attente: 'La synchronisation se fera après la séance.', vide: 'Ton espace est encore vide. Relie d’abord l’appareil où se trouve ton programme, puis reviens ici.' }[y.etat] || y.message || (y.quand ? 'À jour ' + heure(y.quand) + '.' : 'Cet appareil est relié.');
  return `${titre}<div class="pan${['cle', 'fichier'].includes(y.etat) ? ' alerte' : ''}"><p role="status">${esc(t)}</p>${ME?.on ? '<p class="s">Le mode essai n’est pas partagé : seul ton vrai suivi l’est.</p>' : ''}<div class="row">${btn('synchroniser', 'Synchroniser maintenant', { off: y.etat === 'cours' ? 1 : null })}${btn('delierSync', y.etat === 'cle' ? 'Changer la clé' : 'Ne plus partager', { c: 'lien' })}</div></div>`;
}
/* Une section du manche par bloc : un clic y mène. */
/* Le manche : frettes de plus en plus serrées, repères nacrés, six cordes. Le rouge avance avec la séance, les titres sont dessous. */
const TOUCHE = (() => {
  const W = 1000, H = 48, L = 1 - 2 ** (-17 / 12), f = n => (1 - 2 ** (-n / 12)) / L * W, t = (d, w, o) => `<path d="${d}" stroke="#b9b3a8" stroke-width="${w}" opacity="${o}" vector-effect="non-scaling-stroke"/>`;
  const reperes = [3, 5, 7, 9, 12, 15].map(n => { const a = f(n - 1), b = f(n), c = (a + b) / 2, m = (b - a) * .3, e = m * .22; return `<path d="M${c - m} 13H${c + m}L${c + m - e} 35H${c - m + e}Z" fill="#d9d4c7" opacity=".85"/>`; }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${reperes}${Array.from({ length: 16 }, (_, i) => t(`M${f(i + 1)} 0V${H}`, 1.6, .6)).join('')}${[0, 1, 2, 3, 4, 5].map(i => t(`M0 ${6 + i * 7.2}H${W}`, 1.5 - i * .18, .55)).join('')}</svg>`;
})();
const manche = () => `<div class="neck" role="group" aria-label="Blocs de la séance"><div class="bois"><i id="rouge" data-fige></i>${TOUCHE}</div>${R.blocs.map((x, i) => x.type === 'bilan' ? '' : `<button data-a="aller" data-x="${i}" class="${i === R.i ? 'on' : R.vus?.includes(i) ? 'ok' : ''}" style="flex:${x.min}" title="${esc(x.t)}, ${min(x.min)}" aria-label="${esc(x.t)}${R.vus?.includes(i) && i !== R.i ? ', déjà joué' : ''}"${i === R.i ? ' aria-current="step"' : ''}><span>${i !== R.i && R.vus?.includes(i) ? '✓ ' : ''}${esc(x.t.split(' : ')[0])}</span></button>`).join('')}${fini() ? '' : '<b id="tete-m" data-fige></b>'}</div>`;
/* Titres trop serrés : celui du bloc en cours passe d'abord, puis les autres tant qu'ils ne se chevauchent pas. */
function avance(r = reste() * 1000) {
  if (!R || !$('#rouge')) return; const m = $('.neck .on'), t = $('#tete-m'); const x = m ? m.offsetLeft + m.offsetWidth * (R.over ? 1 : Math.max(0, Math.min(1, 1 - r / R.total))) + 'px' : fini() ? '100%' : 0;
  $('#rouge').style.width = x; if (t) t.style.left = x;
}
function titres() {
  const n = $('.neck'); if (!n) return; const W = n.offsetWidth, pris = [];
  for (const b of [...n.querySelectorAll('button')].sort((a, c) => c.classList.contains('on') - a.classList.contains('on') || c.offsetWidth - a.offsetWidth)) {
    const e = b.firstElementChild, l = e.offsetWidth, x = Math.max(0, Math.min(W - l, b.offsetLeft + (b.offsetWidth - l) / 2)), libre = pris.every(([a, z]) => x + l + 6 <= a || x >= z + 6);
    e.style.left = x - b.offsetLeft + 'px'; e.style.visibility = libre ? 'visible' : 'hidden'; if (libre) pris.push([x, x + l]);
  }
}
/* Barre espace, une fois le bloc démarré : la vidéo ou la piste, sinon le métronome, sinon le minuteur. */
const espaceFait = () => besoin.yt || besoin.mp3 ? 'lire' : besoin.metro ? 'metro' : 'pause';
/* Messages du mode essai sur l'accueil. */
function ESSAI() {
  if (rappel) return `<div class="pan alerte" role="alert" style="margin-top:18px"><b>Tu es encore en mode essai</b><p>Cette séance ne comptera pas dans ton journal.</p><div class="row">${btn('sortirEssai', 'Sortir de l’essai')}${btn('quandMeme', 'Jouer en essai')}</div></div>`;
  if (ME?.on || !ME?.annonce && !ME?.propose) return '';
  return `<div class="pan" role="status" style="margin-top:18px"><b>${ME.annonce ? 'Le mode essai est terminé : ton vrai suivi commence' : 'Tu es sorti du mode essai'}</b>${ME.annonce ? '<p>Ton journal est vide et ton programme est au premier jour. Ton essai reste consultable dans Réglages.</p>' : ''}${ME.propose ? `<p>Pendant l’essai, tu as ajouté ou réglé :</p><ul>${(ME.ajouts?.perso || []).map(m => `<li><span>${esc(m.nom)}</span><span class="s">morceau</span></li>`).join('')}${Object.entries(ME.ajouts?.buts || {}).map(([k, o]) => `<li><span>${esc(k === 'projet' ? P.projet.nom : (ME.ajouts.perso.find(m => m.id === k) || element(k))?.nom || k)}</span><span class="s">objectif${o.t ? ' ' + o.t : ''}${o.d ? ', ' + esc(G.court(o.d)) : ''}</span></li>`).join('')}${ME.propose.map(b => `<li><span>${esc(b.nom)}</span><span class="s">${b.src === 'tab' ? nomMesures(b.m) : pos(b.a) + ' à ' + (b.b == null ? 'la fin' : pos(b.b))}</span></li>`).join('')}</ul><div class="row" style="margin-top:12px">${btn('garderEssai', 'Tout garder')}${btn('oublierEssai', 'Non, revenir à avant')}</div>` : `<div class="row">${btn('oublierEssai', 'C’est parti')}</div>`}</div>`;
}

/* Chanson en cours dans un bloc qui en a une ou deux. */
function chansonDe(b) { const l = (b.chansons || []).map(element).filter(Boolean), i = b.pas?.length > 1 && l.length > 1 && R.chanson == null ? Math.min(R.phase || 0, l.length - 1) : 0; return l.find(y => y.id === R.chanson) || l[i]; }
/* À quel morceau revient le temps joué. */
const sujet = b => b.type === 'chanson' ? chansonDe(b)?.id : b.type === 'boucle' ? boucle(b.boucle)?.x || null : b.item || b.cle || null;

/* Jouer un morceau en entier : une piste, ou la vidéo du cours à droite. */
function jouer(x, aide, titre) {
  const c = avec(x, 'jam'), tab = boutonTab(x, 'jam'), p = jouables(x).find(q => q.f === c);
  if (p) return AVEC(x, 'jam') + pistes(x, c, 'En attendant, joue avec la vidéo de la leçon ou au métronome. Le minuteur continue normalement.', tab) + (dossier.etat !== 'ok' || absent(p) ? `<div style="margin-top:14px">${metronome(x.id)}</div>` : '');
  const v = lien(x.url) ? `<div class="pan">${lecon(x, titre)}<p class="s">${aide}</p>${tab ? `<div class="row">${tab}</div>` : ''}</div>` : '';
  return AVEC(x, 'jam') + v + (v && !x.perso && !TEL ? '' : metronome(x.id, { max: x.cible || 220 }) + (v ? '' : tab ? `<div class="row">${tab}</div>` : ''));
}
/* Partie droite d'un bloc, selon son type. */
function cote(b, x) {
  if (b.type === 'morceau') {
    return x ? MODES(x, 'a', P.projet?.nom || x.nom, { max: x.max, propre: 1 }, '<p class="s aide">Écoute, regarde les doigts, joue avec. Ensuite, passe au métronome : la vidéo se met en pause.</p>') + noteBloc(b.item) : metronome(b.item, { propre: 1 }) + noteBloc(b.item);
  }
  if (b.type === 'lecon') {
    const f = E.parties[x.id] || [], n = x.parties?.findIndex((_, i) => !f.includes(i));
    return `<div class="duo">${lecon(x)}${boutonTab(x, 'lecon')}</div>${TEL ? `<div style="margin-top:14px">${metronome(x.id)}</div>` : ''}${x.parties ? `<div class="pan" style="margin-top:14px"><b>${n < 0 ? 'Toutes les parties sont vues' : 'À travailler : ' + esc(x.parties[n])}</b><p class="s">Coche une partie quand tu l’as vue.</p><div class="parties">${x.parties.map((p, i) => `<label class="c"><input type="checkbox" data-partie="${i}" data-k="${esc(x.id)}" ${f.includes(i) ? 'checked' : ''}>${esc(p)}</label>`).join('')}</div></div>` : ''}<div class="pan" style="margin-top:14px"><b>Où en es-tu sur cette leçon ?</b><div class="row" style="margin-top:10px">${niveau(b.k)}</div></div>${noteBloc(x.id)}`;
  }
  if (b.type === 'technique') return x ? TECHNIQUE(b, x) : '';
  if (b.type === 'jam') return jouer(x, 'Choisis la partie Jam along et lance la vidéo. Le minuteur reste ici.', 'Ouvrir le jam à droite');
  if (b.type === 'chanson') {
    const l = (b.liste || b.chansons || []).map(element).filter(Boolean), c = chansonDe(b);
    return c ? `${l.length > 4 ? `<div class="row" style="margin-bottom:12px"><select class="court large" data-chanson aria-label="Chanson à jouer">${l.map(y => `<option value="${esc(y.id)}" ${y.id === c.id ? 'selected' : ''}>${esc(y.nom)}</option>`).join('')}</select></div>` : l.length > 1 ? `<div class="row" style="margin-bottom:12px">${press('chanson', l.map(y => [y.id, esc(y.nom)]), c.id)}</div>` : ''}${c.perso ? MODES(c, 'j', c.nom, { max: E.buts[c.id]?.t || c.cible || hautDe(c) || 220 }, '') : jouer(c, 'Lance la vidéo de la leçon. Le minuteur reste ici.', 'Ouvrir la leçon à droite')}${noteBloc(c.id)}` : `<div class="pan"><b>Aucune chanson ne convient à ce bloc</b><p class="s">${G.seFilmer(b) ? 'Il faut une chanson « Répertoire », ou « Acquis » depuis moins de quatre semaines et pas encore filmée' : 'Il faut une chanson « Répertoire », « En cours » ou « À revoir »'}${!G.seFilmer(b) && /acoustique/i.test(R.nom || '') ? ', jouée à la guitare acoustique' : ''}. Le statut se choisit dans le Répertoire.</p><button data-v="repertoire">Ouvrir le Répertoire</button></div>`;
  }
  if (b.type === 'boucle') { const c = boucle(b.boucle); if (TEL && c && c.src !== 'yt') return metronome(c.x || 'libre', { d: c.bpm }); if (c?.src === 'tab') return element(c.x) ? `<div class="pan"><b>${esc(c.nom)}</b><p class="s">${esc(element(c.x).nom)}, ${nomMesures(c.m)}${c.bpm ? ', à ' + c.bpm : ''}</p>${btn('voirB', '▶ Ouvrir dans la tablature', { x: c.id, c: 'go' })}</div>` : ''; return c ? lecteur(c, { titre: c.nom }) : ''; }
  if (b.type === 'exercice') return metronome(b.cle, { propre: !b.serie });
  if (b.type === 'echauffement') return metronome('echauffement', { fixe: b.clic });
  if (b.type === 'reprendre') return metronome('reprendre', { propre: 1 }) + noteBloc('reprendre');
  if (!b.type) return metronome('libre', { propre: 1 });
  return '';
}
const NIV = ['Pas encore', 'J’avance', 'Acquise'], RES = ['Le rythme', 'Les changements d’accords', 'Les grands écarts', 'Des cordes qui frisent', 'La vitesse', 'La mémoire'];
const niveau = k => press('niv', NIV.map((t, i) => [i, t]), R.rep.niv?.[k] ?? 1, { k });
const champ = (k, t, o) => `<fieldset><legend>${t}</legend><div class="row">${press('rep', o.map((x, i) => [i, x]), R.rep[k], { k })}</div></fieldset>`;
function questions() {
  const r = R.rep, mo = R.blocs.find(b => b.type === 'morceau'), le = [...new Set(R.blocs.filter(b => b.type === 'lecon').map(b => b.k))], suivi = P.suivi && !E.sansQuestions;
  return `${manche()}<h1 class="apres">Bilan de la séance</h1><p class="s">Déjà noté pour toi : ${min(Math.round(R.joue / 6e4))}${mo && E.tempos[mo.item] ? ', ' + esc(mo.t) + ' à ' + E.tempos[mo.item] : ''}.</p><div class="g2"><div>${mo ? champ('o', esc(mo.t) + ' ?', ['Je cherche encore', 'Ça vient', 'Propre au tempo']) : ''}
  ${le.map(k => `<fieldset><legend>${esc(R.blocs.find(b => b.k === k && b.type === 'lecon').t)} ?</legend><div class="row">${niveau(k)}</div></fieldset>`).join('')}
  <fieldset><legend>Qu’est-ce qui a résisté ? (facultatif)</legend><div class="row">${RES.map((x, i) => btn('resiste', x, { x: i, on: r.r.includes(i) })).join('')}</div></fieldset>
  <label class="f"><span style="font-size:19px">Un passage à reprendre ? (facultatif)</span><textarea id="rt" data-rt placeholder="Exemple : mesures 3 et 4 du refrain">${esc(r.t)}</textarea></label></div>
  <div>${suivi ? `<div class="pan"><small>Questions provisoires</small><div style="margin-top:10px">${champ('c', 'Ton confort en jouant ?', ['Aucune gêne', 'Légère gêne', 'Gêne nette'])}${champ('b', 'As-tu joué des barrés ?', ['Non', 'Un peu', 'Beaucoup'])}</div>${btn('questions', 'Ne plus me les poser')}<p class="s">L’appli te le proposera d’elle-même après quatre semaines sans gêne.</p></div>` : ''}</div></div>
  <div class="row"><button class="go" data-a="enreg">Enregistrer</button>${btn('jeter', confirme === 'jeter' ? 'Oui, ne rien garder' : 'Ne pas enregistrer', { c: 'lien' })}</div><p class="s">Tu peux enregistrer sans tout remplir : ton temps joué est gardé.</p>`;
}
const manquants = () => dossier.etat !== 'ok' ? [] : G.aVenir(P, E, auj()).flatMap(x => x.pistes.filter(absent).map(p => ({ x, p })));
function prevenir() {
  if (TEL) return '';
  if (dossier.etat !== 'ok') return `<div class="pan">${DOSSIER()}</div>`;
  const m = manquants(); if (!m.length) return '';
  const par = [...new Set(m.map(y => y.x.id))].map(id => m.filter(y => y.x.id === id));
  return `<div class="pan alerte" role="status"><b>Il manque ${pluriel(m.length, 'piste')} pour tes séances</b><p>Tu peux jouer sans.</p><ul>${par.map(l => `<li style="align-items:center;flex-wrap:wrap"><span style="flex:1 1 300px">${esc(l[0].x.nom)}${l[0].x.quand ? ', à partir du ' + esc(G.court(l[0].x.quand)) : ''}<br><small class="nom">${l.map(y => esc(y.p.f)).join('<br>')}</small></span>${LECON(l[0].x.url, 'Ouvrir la leçon')}</li>`).join('')}</ul><div class="row" style="margin-top:12px">${btn('verifier', 'C’est téléchargé, vérifier')}</div></div>`;
}
function conseil(b) {
  if (b.gene === 2) return 'Tu as noté une gêne nette cette semaine. Garde la même étape, joue moins longtemps, et parles-en à un médecin ou à un kiné si elle dure.';
  if (!b.seances) return 'Rien de joué cette semaine. Si c’était prévu, « Semaine sans guitare » dans Programme décale tout d’un coup.';
  const l = G.recents(G.deLaSemaine(P, J, b.lundi)).filter(e => e.one != null).slice(0, 3);
  if (l.length > 1 && l.every(e => e.one === 2)) return 'Ton morceau est propre au tempo plusieurs fois de suite : tu peux passer à la suite.';
  if (l.length > 1 && l.every(e => !e.one)) return 'Tu cherches encore sur ton morceau : prolonge l’étape d’une semaine, sans rien changer d’autre.';
  if (b.prevus && b.jours * 2 < b.prevus) return 'Semaine légère. Garde les mêmes étapes la semaine prochaine.';
  return 'Continue comme ça. Coche « Acquis » dès qu’une étape te paraît solide.';
}
function resume() {
  const b = G.bilan(P, E, J, bSem || auj()), L = ['Bilan guitare, semaine du ' + G.court(b.lundi), `${b.jours} jours joués${b.prevus ? ' sur ' + b.prevus : ''}, ${b.seances} séances, ${min(b.min)} (semaine d’avant : ${min(b.minAvant)})`];
  for (const [k, t] of Object.entries(b.tempos)) L.push(`Tempo ${nomTempo(k)} : ${t.de} → ${t.a}`);
  for (const t of P.parcours) { const c = G.actif(P, E, t.id, auj()); if (c) L.push(`${t.nom} : ${c.nom}${c.cote ? ' (laissée de côté)' : c.fait ? ' (acquis)' : ''}${c.parties ? `, ${E.parties[c.id]?.length || 0}/${c.parties.length} parties` : ''}, écart ${Math.round(G.decalage(P, E, t.id) * 7)} jours.${E.notes[c.id] ? ' Note : ' + E.notes[c.id] : ''}`); }
  if (b.reprendre.length) L.push('À reprendre : ' + b.reprendre.join(' ; ')); if (b.resiste.length) L.push('A résisté : ' + b.resiste.map(([r, n]) => r + ' x' + n).join(', '));
  if (b.gene >= 0) L.push('Confort, au pire : ' + ['aucune gêne', 'légère gêne', 'gêne nette'][b.gene]);
  return L.join('\n');
}

/* ---------- Dessin ---------- */
function rendre(haut) {
  if (parti) return;
  const page = !P ? 'accueil' : T ? 'tab' : R && vue === 'jeu' ? 'jeu' : vue === 'jeu' ? 'seance' : vue; besoin = {};
  dessiner($('#nav'), !P ? '' : (page === 'jeu' ? `<button class="menu" data-cle="menu" data-v="seance">← Menu</button><span class="s" data-cle="titre">${TEL ? '' : esc(R.nom) + ', '}${fini() ? TEL ? 'Bilan' : 'bilan' : (TEL ? 'Bloc ' : 'bloc ') + (R.i + 1) + ' sur ' + R.blocs.length}</span><span class="pousse"></span>${fini() ? '' : btn(aCote() ? 'jeter1' : 'stop', aCote() ? 'Arrêter' : 'Terminer la séance', { c: 'lien', cle: 'stop' })}` : NAV.map(([k, t]) => `<button data-cle="${k}" data-v="${k}" ${page === k || { fiche: 'repertoire', passage: 'repertoire', journal: 'bilan' }[page] === k ? 'aria-current="page"' : ''}>${t}</button>`).join('')));
  $('#nav').hidden = !P || !!T; document.documentElement.classList.toggle('tabu', !!T);
  dessiner($('#essai'), P && ME?.on ? `<span><b>Mode essai</b> : ${ME.fin ? 'rien ne compte avant le ' + esc(G.joli(ME.fin)) : 'rien de ce que tu fais ici ne compte'}.</span>${btn('sortirEssai', 'Sortir de l’essai', { c: 'lien' })}` : ''); $('#essai').hidden = !(P && ME?.on);
  dessiner($('#app'), `<div data-cle="${page}${page === 'jeu' ? R.i : ''}">${V[page]()}</div>`);
  if (haut) scrollTo(0, 0);
  apres(); battre(); tete(); avance(); titres();
}
/* Accorde les lecteurs avec ce qui est à l'écran : un seul son à la fois. */
let charge = '';
function apres() {
  if (T ? cle(T.id) === 'projet' : fiche === 'projet' && vue === 'fiche' || R && vue === 'jeu' && bloc()?.type === 'morceau') preparerProjet(); else { const x = T ? element(T.id) : vue === 'fiche' ? element(fiche) : R && vue === 'jeu' && bloc()?.type === 'chanson' ? chansonDe(bloc()) : null; if (x?.perso) preparerMorceau(x); }
  if (T) installerTab(); else fermerTab();
  if (!besoin.metro && metro.marche) metro.arreter();
  if (besoin.yt) { const b = besoin.yt; video.installer(b.v, b.a, finDe(b), b.vit, b.id); video.boucle = b.boucle !== false; const go = aLancer === b.id; aLancer = null; if (go) video.lancer(); } else if (video.id) video.fermer();
  const b = besoin.mp3;
  if (!b) { if (audio.cle || compte) { stopCompte(); audio.fermer(); } charge = ''; return; }
  if (audio.cle === b.f) { reglerPiste(b); tracer(b.f); return; }
  if (charge === b.f) return;
  charge = b.f; stopCompte();
  dossier.fichier(dossier.trouver(b, E.assoc)).then(f => { if (charge === b.f) return audio.charger(b.f, f); }).then(() => { if (besoin.mp3 === b) { reglerPiste(b); audio.aller(b.a); rendre(); tracer(b.f); } }).catch(() => { if (charge !== b.f) return; charge = ''; avis('Cette piste ne s’ouvre pas. Le fichier est peut-être abîmé ou déplacé.'); });
}
function reglerPiste(b) { audio.a = b.a; audio.b = b.b; audio.boucle = b.boucle !== false; audio.vitesse(b.vit); }
/* Forme de l'onde, pour repérer les passages à l'œil. */
const ondes = {};
async function tracer(f) {
  const c = $('#zonde'); if (!c || c.dataset.f === f) return; c.dataset.f = f; const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
  const o = await (ondes[f] ||= dossier.fichier(dossier.trouver({ f }, E.assoc)).then(onde).catch(() => null)); if (!o || c.dataset.f !== f) return;
  g.fillStyle = '#8d7a73'; o.forEach((v, i) => { const h = Math.max(2, v * c.height); g.fillRect(i * c.width / o.length, (c.height - h) / 2, c.width / o.length - 1, h); });
}
const stopCompte = () => { compte?.annuler(); compte = null; };
let joueAvant = false;
audio.auBouger = () => { tete(); if (audio.joue !== joueAvant) { joueAvant = audio.joue; rendre(); } };
audio.auTour = n => { const b = besoin.mp3; if (b?.paliers && b.bpm && n % 3 === 0) { const x = b.max || b.bpm; if (tempoDe(b) < x) { b.vit = Math.min(x, pasTempo(tempoDe(b), 5, b.bpm)) / b.bpm; audio.vitesse(b.vit); noterTempo(b); rendre(); } } };
video.auBouger = () => { reprendreClavier(); if (video.joue) metro.arreter(); rendre(); };
function tete() {
  if (!$('#ztete') || !audio.el) return; const d = audio.duree || 1;
  $('#ztete').style.left = audio.t / d * 100 + '%'; $('#zab').style.left = audio.a / d * 100 + '%'; $('#zab').style.width = ((audio.b ?? d) - audio.a) / d * 100 + '%';
  $('#tpos').textContent = pos(Math.floor(audio.t)) + ' sur ' + pos(Math.floor(d)); if (document.activeElement !== $('#tete') || audio.joue) $('#tete').value = audio.t / d * 1000;
}
metro.auTemps = i => { const b = document.querySelectorAll('.beats button'); b.forEach((x, k) => x.classList.toggle('on', k === i)); setTimeout(() => b[i]?.classList.remove('on'), 140); };
metro.auTempo = v => { if (besoin.metro) { E.tempos[besoin.metro.k] = v; garder(); if ($('#bpm')) $('#bpm').textContent = v; } };
const lancerMetro = () => { video.pause(); stopCompte(); audio.pause(); const { k, max, d } = besoin.metro; metro.demarrer(bpmDe(k, d || 60), S.metro, { ...S.accel, max }); };
const noterTempo = b => { if (b.x && b.bpm) { retenir(b.x, tempoDe(b)); if (cle(b.x) !== 'projet' && temp[b.f] === b) ((E.tabs[b.x] ||= {}).bpmP ||= {})[b.f] = tempoDe(b); garder(); } };

/* ---------- Déroulé de la séance ---------- */
const duree = b => (b.serie ? (b.serie.on + b.serie.off) * b.serie.n - b.serie.off : b.min * 60) * 1000;
const reste = () => R ? Math.max(0, R.fin ? R.fin - Date.now() : R.reste) / 1000 : 0;
function demarrer(type, nom, blocs, i = 0) { R = { type, nom, blocs, debut: Date.now(), i: 0, joue: 0, vus: [], restes: {}, rep: { r: [], t: '', niv: {} }, tempos0: { ...E.tempos } }; vue = 'jeu'; choix = null; compo = 0; poser(i, 1); eveil(true); }
function ajouter(b, k, d) { R.joue += d; if (k) (R.temps ||= {})[k] = (R.temps[k] || 0) + d; if (k && G.seFilmer(b)) (R.films ||= {})[k] = (R.films[k] || 0) + d; }
function compter() { const b = bloc(), r = reste() * 1000; if (R.over && b && !['pause', 'bilan'].includes(b.type)) { const d = (R.extra || 0) - (R.compte || 0), k = sujet(b); R.compte = R.extra; ajouter(b, k, d); } if (b && !['pause', 'bilan'].includes(b.type) && r < R.base) { const d = R.base - r, k = sujet(b); ajouter(b, k, d); } R.base = r; }
/* En quittant un bloc entamé, son temps restant est gardé pour quand on y revient. */
function quitter() { if (fini()) return; compter(); const r = reste() * 1000; if (R.entame && !(R.vus ||= []).includes(R.i)) R.vus.push(R.i); (R.restes ||= {})[R.i] = R.entame && r > 1000 ? [r, R.total] : null; }
function poser(i, debut) {
  metro.arreter(); stopCompte(); audio.pause(); fermerLecon(); ajuste = false; T = null;
  Object.assign(R, { i, propre: 0, msg: '', phase: null, mode: 0, chanson: null, passage: null, entame: false, fin: null, over: false, extra: 0, compte: 0, dix: null, rester: false, tenu: 0 });
  const b = bloc();
  if (!b || b.type === 'bilan') { R.reste = 0; eveil(false); if (aCote()) { J.push({ id: 's' + Date.now().toString(36), ts: Date.now(), jour: auj(), type: R.type, nom: R.nom, min: Math.max(1, Math.round(R.joue / 6e4)) }); R = null; vue = 'seance'; avis('Exercice noté.'); } garder(); rendre(1); return; }
  const g = R.restes?.[i]; R.total = g ? g[1] : duree(b); R.reste = R.base = g ? g[0] : R.total; R.entame = !!g; if (i && (E.auto && !debut || b.type === 'pause')) partir(); garder(); rendre(1);
}
function partir() { R.fin = Date.now() + R.reste; R.entame = true; }
const ecrit = (s, t) => { const e = $(s); if (e) e.textContent = t; };
function battre() {
  if (parti || !R || fini() || !$('#t')) return;
  const b = bloc(), r = reste() * 1000; tenir(b);
  if (R.fin && r <= 0) { compter(); carillon(); if (aCote()) { quitter(); poser(R.i + 1); return; } Object.assign(R, { fin: null, reste: 0, base: 0, over: true, extra: 0, compte: 0, dix: null, rester: false }); tic = calme0 = Date.now(); garder(); rendre(); return; }
  if (R.over) { depasser(); return; }
  const e = Math.max(0, R.total - r) / 1000;
  if (b.serie) {
    const s = b.serie, c = s.on + s.off, q = e % c, on = q < s.on, n = Math.min(s.n, Math.floor(e / c) + 1), mot = k => s.mots?.[k - 1] ? ' : ' + s.mots[k - 1] : ''; $('#t').textContent = mmss(r / 1000); ecrit('#t2', mmss(r / 1000));
    ecrit('#phase', on ? 'Effort ' + n + ' sur ' + s.n + mot(n) : 'Repos'); ecrit('#pas', 'Encore ' + Math.ceil(on ? s.on - q : c - q) + ' s' + (on ? n === s.n ? '' : s.off ? ', puis repos' : ', puis ' + (s.mots?.[n] || 'la suivante') : ', puis effort ' + (n + 1) + mot(n + 1)));
    const f = n + (on ? 'e' : 'r'); if (R.phase !== f) { if (R.phase && R.fin) signal(); R.phase = f; }
  } else {
    $('#t').textContent = mmss(r / 1000); ecrit('#t2', mmss(r / 1000));
    if (b.pas) { const som = b.pas.reduce((a, x) => a + x[0], 0); let v = e / (R.total / 1000) * som, k = 0; while (k < b.pas.length - 1 && v >= b.pas[k][0]) v -= b.pas[k++][0];
      ecrit('#phase', 'Étape ' + (k + 1) + ' sur ' + b.pas.length + ', ' + etape(R.total / 6e4 * b.pas[k][0] / som) + ' : ' + (b.type === 'chanson' ? b.pas[k][1] : b.pas[k][1].replace(/^\p{Lu}(?=\p{Ll}| )/u, c => c.toLowerCase()))); ecrit('#pas', b.pas[k][2]);
      if (R.phase !== k) { const av = R.phase; R.phase = k; if (av != null && R.fin) { signal(); rendre(); } } }
  }
  avance(r);
}
/* Temps en plus : il court tant que ça joue, et dix minutes au plus dans le silence, pour ne pas compter une appli oubliée. */
let tic = 0, calme0 = 0, montre = '';
function depasser() {
  const n = Date.now(), joue = quelqueChoseJoue(); if (joue) calme0 = n; if (tic && n - calme0 < 6e5) R.extra = (R.extra || 0) + Math.max(0, Math.min(65e3, n - tic)); tic = n; calme0 ||= n;
  if (E.auto && !R.rester && !joue && !avecProf()) { R.dix ??= n + 1e4; if (n >= R.dix) { quitter(); poser(R.i + 1); return; } } else R.dix = null;
  const v = [joue, !!R.dix, R.i].join(); if (v !== montre) { montre = v; rendre(); return; }
  ecrit('#t', temps()); ecrit('#t2', temps()); if (R.dix) ecrit('#dix', Math.max(0, Math.ceil((R.dix - n) / 1000)));
}
setInterval(battre, 250); setInterval(() => { if (finEssai()) rendre(1); }, 30000); setInterval(() => { if (R?.fin || R?.over) { compter(); garder(); } }, 10000);
let verrou = null;
async function eveil(on) { try { if (on) verrou = await navigator.wakeLock.request('screen'); else { await verrou?.release(); verrou = null; } } catch {} }
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (finEssai()) rendre(1); if (R?.fin || R?.over) eveil(true); battre(); } });

/* Leçon dans une fenêtre à droite, l'appli se range à gauche. */
let fenetre = null, avantTaille = null, guet = null;
function ouvrirLecon(u) {
  u = lien(u); if (!u) return;
  if (screen.availWidth < 821) { window.open(u, '_blank', 'noopener'); return; }
  const sc = window.screen, l = Math.floor(sc.availWidth / 2), g = (sc.availLeft || 0) + l;
  fenetre = window.open(u, 'lecon', `popup=yes,left=${g},top=${sc.availTop || 0},width=${l},height=${sc.availHeight}`);
  if (!fenetre) { avis('Le navigateur a bloqué la fenêtre. Autorise les fenêtres pop-up pour cette page, puis réessaie.'); return; }
  fen = u;
  if (proprefen()) { avantTaille ??= [screenX, screenY, outerWidth, outerHeight]; placer([sc.availLeft || 0, sc.availTop || 0, l, sc.availHeight]); }
  ranger(); guetter();
  /* Si cette page est cachée juste après, c'est qu'un onglet s'est ouvert à la place de la fenêtre. */
  setTimeout(() => { if (document.hidden) { onglet = true; fen = fenetre = null; ranger(); rendre(); } }, 700);
}
const placer = ([x, y, w, h]) => { try { moveTo(x, y); resizeTo(w, h); moveTo(x, y); } catch {} };
/* Leçon fermée à la main : l'appli reprend sa place. Certains sites cachent leur état, on ne s'y fie alors pas. */
function guetter() { clearInterval(guet); const f = fenetre; setTimeout(() => { if (f !== fenetre || f.closed) return; guet = setInterval(() => { if (f.closed) { clearInterval(guet); if (f === fenetre) { fermerLecon(); rendre(); } } }, 1000); }, 3000); }
function ranger() { const g = (screen.availLeft || 0) + Math.floor(screen.availWidth / 2) - window.screenX, s = !!fen && g > 340 && g < innerWidth; document.documentElement.classList.toggle('split', s); document.documentElement.style.setProperty('--gauche', g + 'px'); }
function fermerLecon() { try { fenetre?.close(); } catch {} fenetre = fen = null; clearInterval(guet); if (avantTaille) { placer(avantTaille); avantTaille = null; } ranger(); }
addEventListener('resize', () => { ranger(); avance(); titres(); }); document.fonts?.ready.then(() => titres());
pleinEcran.addEventListener('change', () => { onglet = false; if (P) rendre(); });

/* ---------- Fenêtre à part ---------- */
let invite = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); invite = e; if (P && !parti) rendre(); });
addEventListener('appinstalled', () => { invite = null; if (P && !parti) rendre(); });
/* Une seule fenêtre travaille à la fois : la dernière ouverte prend la main, sinon elles s'écraseraient. */
const canal = 'BroadcastChannel' in window ? new BroadcastChannel('guitare') : null, moi = Math.random();
canal?.addEventListener('message', e => { if (e.data !== moi && !parti) ceder(); });
function ceder() {
  if (R?.fin) A.pause(); garder(); metro.arreter(); stopCompte(); audio.fermer(); video.fermer(); fermerTab(); fermerLecon(); eveil(false); parti = true;
  dessiner($('#nav'), ''); $('#nav').hidden = $('#essai').hidden = true; dessiner($('#app'), '<div data-cle="parti"><h1 style="margin-top:28px">L’appli est ouverte dans une autre fenêtre</h1><p>Tout y est, à l’endroit où tu en étais. Tu peux fermer cet onglet.</p><button data-a="revenir">Revenir ici</button></div>');
}

/* ---------- Fichiers : programme et sauvegarde ---------- */
async function ouvrirFichier(f) {
  erreur = ''; voir = null;
  try {
    if (f.size > 4e7) throw new Error('Ce fichier est trop gros.');
    let o; try { o = JSON.parse(await f.text()); } catch { throw new Error('Ce fichier est illisible.'); }
    if (o?.genre === 'sauvegarde') { for (const x of [o, o.essai].filter(Boolean)) { G.verifier(x.programme); if (!Array.isArray(x.journal) || !x.etat) throw new Error('Cette sauvegarde est incomplète.'); } if (P) voir = o; else await reprendre(o); }
    else if (o?.genre === 'complement') {
      if (!P) throw new Error('Ouvre d’abord ton programme, puis ce complément.');
      garder(); const l = ['', 'essai.'].map(e => [e, lire('programme', null, e)]).filter(([, p]) => p).map(([e, p]) => [e, p, G.completer(p, o)]);
      if (!l.every(([e, , q]) => ecrire('programme', q, e))) { l.forEach(([e, p]) => ecrire('programme', p, e)); throw new Error('Le navigateur refuse d’enregistrer ce complément. Rien n’a changé.'); }
      charger(); vue = 'programme'; avis('« ' + String(o.nom) + ' » est ajouté à ton programme.');
    }
    else { G.verifier(o); if (ME?.on) throw new Error('Sors d’abord du mode essai pour installer un programme.'); const neuf = !ME; ME ??= { on: false }; await installer(o); garderMode(); if (neuf && !J.length && avantDepart()) essaiDepart(); avis('Programme installé.'); vue = 'seance'; }
  } catch (e) { erreur = e.message; }
  rendre(!erreur && !voir);
}
const photosDe = l => Object.fromEntries(Object.entries(l || {}).filter(([, v]) => /^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(v)));
async function installer(p) {
  const { photos: ph, boucles, ...reste } = p; G.alleger(reste); if (!ecrire('programme', reste)) throw new Error('Le navigateur refuse d’enregistrer ce programme.');
  P = reste; R = null; hist = []; photos = photosDe(ph); await idb.ecrire('photos', photos).catch(() => {});
  for (const b of boucles || []) if (!boucle(b.id)) E.boucles.push(clone(b));
  G.normaliser(P, E, auj()); garder(); navigator.storage?.persist?.().catch(() => {});
}
/* Remplace le vrai suivi, et l'essai s'il est dans la copie. En cas d'échec, tout est remis comme avant. */
async function reprendre(o) {
  const lot = x => { const { photos: _, boucles: b, ...p } = x.programme; G.alleger(p); return { programme: p, etat: { ...G.etatNeuf(), ...x.etat }, journal: x.journal, seance: null, reglages: x.reglages || {} }; };
  const tout = e => Object.fromEntries(['programme', 'etat', 'journal', 'seance', 'reglages'].map(k => [k, lire(k, null, e)])); let bon = true;
  changerMode(() => {
    const av = tout(''), ave = tout('essai.'); bon = copierVers('', lot(o)) && (!o.essai || copierVers('essai.', lot(o.essai)));
    if (bon) ME = o.essai ? o.mode || { on: false } : ME || { on: false }; else { copierVers('', av); copierVers('essai.', ave); }
  });
  if (!bon) { vue = P ? 'reglages' : vue; throw new Error('Le navigateur refuse d’enregistrer cette sauvegarde. Rien n’a changé.'); }
  photos = photosDe(o.photos); await idb.ecrire('photos', photos).catch(() => {}); navigator.storage?.persist?.().catch(() => {}); avis('Sauvegarde reprise.');
}
function telecharger(nom, texte) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texte], { type: 'application/json' })); a.download = nom; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }

/* ---------- Actions ---------- */
const photoE = () => { hist.push(JSON.stringify({ items: E.items, ordre: E.ordre || {}, dep: E.dep, decal: E.decal })); hist = hist.slice(-20); };
const courant = () => besoin.yt || besoin.mp3, L = () => besoin.yt ? video : audio;
const modif = f => { const p = clone(P); f(p); if (ecrire('programme', p)) P = p; };
const A = {
  go: x => demarrer(x, P.seances[x].nom, G.preparer(P, E, J, auj(), x)), goBloc: (i, k) => demarrer(k, P.seances[k].nom, G.preparer(P, E, J, auj(), k), +i),
  aller(i) { i = +i; if (vue === 'jeu' && i === R.i) return; vue = 'jeu'; if (i === R.i) return; quitter(); poser(i); return 1; },
  etape(x, k) { const c = $('#l-' + CSS.escape(x)) || $('#p-' + CSS.escape(k)); c?.scrollIntoView({ block: 'center', behavior: 'smooth' }); c?.focus({ preventScroll: true }); },
  sortirEssai() { sortirEssai(); }, quandMeme() { const [a, x, k] = rappel; rappel = null; A[a](x, k, 1); },
  entrerEssai() { changerMode(() => { if (!copierVers('essai.', { programme: P, etat: E, journal: J, seance: null, reglages: S })) { avis('Le navigateur refuse d’enregistrer : l’essai n’a pas pu démarrer.'); return; } ME = { on: true, fin: avantDepart() ? P.debut : null }; }); },
  reprendreEssai() { changerMode(() => { ME = { on: true, fin: avantDepart() ? P.debut : null }; }); },
  garderEssai() { for (const b of ME.propose) { const i = E.boucles.findIndex(y => y.id === b.id); i < 0 ? E.boucles.push(b) : E.boucles[i] = b; } E.assoc = { ...ME.assoc, ...E.assoc }; for (const m of ME.ajouts?.perso || []) { const i = E.perso.findIndex(y => y.id === m.id); i < 0 ? E.perso.push(m) : E.perso[i] = m; } Object.assign(E.chansons, ME.ajouts?.statuts); Object.assign(E.buts, ME.ajouts?.buts); avis('C’est gardé.'); A.oublierEssai(); }, oublierEssai() { ME = { on: false }; garderMode(); },
duree(x) { compo = compo === +x ? 0 : +x; }, compose(i, k) { const m = compo || 20, c = G.composer(P, E, J, auj(), k, m); demarrer(k, 'Séance de ' + m + ' minutes', c.blocs, +i); if (c.tient > 1) R.tient = c.tient; },
  morceau(x) { const c = chansons().find(y => y.id === x), le = !c && P.parcours.some(t => t.id !== P.projet?.parcours && t.items.some(y => y.id === x)) && element(x), one = !c && !le && Object.values(P.seances).flatMap(s => s.blocs).find(b => b.type === 'morceau'); demarrer('libre', (c || le)?.nom || P.projet.nom, [le ? { t: 'Jam : ' + le.nom, type: 'jam', item: x, min: 10, d: 'Du début à la fin, ou un passage en boucle.' } : c ? { t: c.nom, type: 'chanson', chansons: [c.id], min: 10, d: 'Du début à la fin, ou un passage en boucle.' } : { ...clone(one), t: P.projet.nom + ' : ' + element(x).nom, item: x, min: 10 }, { t: 'Bilan', type: 'bilan', min: 1 }]); },
  reprendre() { vue = 'jeu'; }, rester() { R.rester = true; R.dix = null; },
  avec(x, k, ctx) { avecs()[ctx + k] = x; if (R && vue === 'jeu' && element(k)?.pistes?.some(p => p.f === x)) R.mode = 'p:' + x; ajuste = false; const y = element(k); if (x !== 'prof') fermerLecon(); else if (T) { if (gp.joue) gp.pause(); if (pdf.joue) pdf.pause(); if (screen.availWidth > 820 && (pleinEcran.matches || onglet)) window.open(lien(y.url), '_blank', 'noopener'); else if (fen !== y.url) ouvrirLecon(y.url); } },
  pause() { if (R.over) return; reveiller(); if (R.fin) { compter(); R.reste = reste() * 1000; R.fin = null; metro.arreter(); eveil(false); } else { partir(); eveil(true); } },
  plus(x) { const m = x * 6e4; if (R.over) { compter(); Object.assign(R, { over: false, total: R.total + R.extra + m, reste: m, base: m, extra: 0, compte: 0 }); partir(); return; } R.total += m; R.base += m; if (R.fin) R.fin += m; else R.reste += m; },
  prec() { quitter(); poser(Math.max(0, R.i - 1)); return 1; }, suiv() { quitter(); poser(R.i + 1); return 1; },
  stop() { quitter(); const n = R.blocs.findIndex(b => b.type === 'bilan'); poser(n < 0 ? R.blocs.length : n); return 1; },
  jeter() { if (confirme !== 'jeter') { confirme = 'jeter'; return; } A.jeter1(); }, jeter1() { metro.arreter(); fermerLecon(); eveil(false); R = null; vue = 'seance'; },
  mode(x) { R.mode = x; ajuste = false; }, passage(x) { R.passage = x; }, chanson(x) {
    const b = bloc(), av = chansonDe(b), n = element(x), l = b.chansons, i = l.indexOf(av?.id), k = l.indexOf(x); if (!n || !av || i === k) return;
    if (b.pas?.length > 1 && R.chanson == null) { b.liste ??= [...l]; [l[i], l[k]] = [l[k], l[i]]; for (const q of b.pas) q[1] = q[1] === av.nom ? n.nom : q[1] === n.nom ? av.nom : q[1]; } else R.chanson = x;
    if (b.d) b.d = b.d.replace('Aujourd’hui : ' + av.nom, () => 'Aujourd’hui : ' + n.nom);
  },
  niv(x, k) { R.rep.niv[k] = +x; }, rep(x, k) { R.rep[k] = +x; }, resiste(x) { const r = R.rep.r, i = r.indexOf(+x); i < 0 ? r.push(+x) : r.splice(i, 1); },
  revenir: () => location.reload(),
  async installer() { const i = invite; invite = null; i.prompt(); if ((await i.userChoice).outcome === 'accepted') avis('Appli installée. Ouvre-la désormais avec son icône.'); },
  detacher() { if (R?.fin) A.pause(); garder(); const c = screen, f = window.open(location.pathname + '?fenetre', 'guitare-appli', `popup=yes,left=${c.availLeft || 0},top=${c.availTop || 0},width=${c.availWidth},height=${c.availHeight}`); if (!f) avis('Le navigateur a bloqué la fenêtre. Autorise les fenêtres pop-up pour cette page, puis réessaie.'); },
  ouvrir(x) { if (screen.availWidth > 820 && (pleinEcran.matches || onglet)) { window.open(lien(x), '_blank', 'noopener'); avis('En plein écran, Chrome ouvre la leçon dans un onglet. Quitte le plein écran (Ctrl + Cmd + F) pour l’avoir à droite.'); return; } ouvrirLecon(x); }, fermer: () => fermerLecon(),
  questions() { E.sansQuestions = !E.sansQuestions; if (E.sansQuestions) avis('Questions retirées. Tu peux les remettre dans Réglages.'); },
  tech(x) { metro.arreter(); bloc().item = x; Object.assign(R, { tenu: 0, propre: 0, msg: '' }); },
  techSuite() {
    const b = bloc(), id = element(b.item).parcours; photoE(); G.suivante(P, E, id, auj());
  },
  repos(x) {
    const b = bloc(); E.repos[b.cle] = { k: +x, depuis: auj() }; b.serie.off = G.REPOS[+x]; b.min = G.minutes(b.serie); if (R.restes) R.restes[R.i] = null; poser(R.i, 1);
  },
  enreg() {
    compter(); const r = R.rep, w = G.semaine(P, auj());
    if (R.joue < 3e4 && r.o == null && r.c == null && r.b == null && !r.r.length && !r.t.trim() && !Object.keys(r.niv).length) { A.jeter1(); avis('Moins de trente secondes jouées : rien à garder.'); return; }
    J.push({ ...noter(), one: r.o ?? null, lecon: R.blocs.filter(b => b.type === 'lecon').map(b => b.t + (r.niv[b.k] == null ? '' : ', ' + NIV[r.niv[b.k]].toLowerCase())).join('. '), resiste: r.r.map(i => RES[i]), reprendre: r.t.trim(), ...(r.c == null ? {} : { confort: r.c }), ...(r.b == null ? {} : { barre: r.b }) });
    if (Object.values(r.niv).some(n => n !== 1)) photoE(); const m = [];
    if (r.c && G.rallonger(E, auj())) m.push('Le repos entre les séries revient au cran précédent.');
    for (const [k, n] of Object.entries(r.niv)) { const c = G.aFaire(P, E, k); if (!c || c.s > G.position(P, auj())) continue; if (n === 2 && G.acquis(P, E, k, auj())) m.push(c.nom + ' : acquis, ' + (G.aFaire(P, E, k) ? 'la suite commence demain.' : 'parcours terminé.')); if (n === 0 && c.e <= w + 1) { G.encore(P, E, k); m.push(c.nom + ' : prolongée d’une semaine.'); } }
    const joues = new Set(R.blocs.map(b => b.boucle)); R = null; E.extras = E.extras.filter(k => !joues.has(k)); fermerLecon(); vue = 'seance'; avis('Séance enregistrée. ' + m.join(' ')); if (r.c === 2) return;
    const l = G.lundi(auj()); if (G.semaineBrute(P, auj()) >= 0 && !E.bilansVus[l] && G.jours(G.deLaSemaine(P, J, auj())) >= G.phase(P, E, auj()).jours && G.prochaineFinie(P, E, J, auj())) { E.bilansVus[l] = 1; vue = 'bilan'; bSem = null; }
  },
  tab(x, k) { T = { id: x, ctx: k || 'jam' }; if (String(R?.mode).startsWith('p:') && ['morceau', 'chanson'].includes(bloc()?.type)) avecs()['jam' + x] = R.mode.slice(2); }, tabOuvrir(x, k, ctx) { T = { id: x, ctx }; (memoTab().doc ||= {})[ctx] = k; }, tabFermer() { rapporter(); T = null; }, tabDoc(x) { (memoTab().doc ||= {})[T.ctx] = x; T.menu = T.passage = null; }, tabMenu(x) { T.menu = T.menu === x ? null : x; },
  tabGarder() { const m = gp.mesures(), p = sourceTab(); if (!m) return; if (p && !gp.secondes()) return avis('Ces mesures ne font pas partie de la piste. Choisis « Guitare » pour les garder.'); const b = { id: 'b' + Date.now().toString(36), src: 'tab', x: T.id, ctx: T.ctx, doc: docTab().nom, m, f: p?.f || '', bpm: gp.bpm, nom: nomMesures(m).replace('m', 'M') }; E.boucles.push(b); T.passage = b.id; S.tab.boucle = true; gp.choisirMesures(m); reglerTab(); avis('Passage gardé. Tu peux lui donner un nom.'); },
  tabLire() { const m = moteur(); if (!m.joue && m === gp && T.ctx === 'jam' && !T.passage) retenir(T.id, gp.bpm); m.lire(); }, tabDebut() { moteur().debut(); },
  tabVit(x) { const p = sourceTab(), m = moteur(), v = Math.max(20, Math.min(300, pasTempo(m.bpm || 60, +x, p?.bpm || gp.tempo || 60))); if (cle(T.id) === 'projet') { if (T.passage) boucle(T.passage).bpm = v; else retenir(T.id, v); reglerTab(); return; } if (p) (memoTab().bpmP ||= {})[p.f] = Math.min(p.bpm * 2, Math.max(p.bpm * .4, v)); else memoTab().bpm = v; if (p) pisteB(element(T.id), p.f).vit = memoTab().bpmP[p.f] / p.bpm; reglerTab(); if (T.passage) boucle(T.passage).bpm = gp.bpm; }, tabCale(x) { const c = memoTab().cale?.[sourceTab()?.f]; if (c) c.d = Math.round(((c.d || 0) + +x) * 100) / 100; reglerTab(); }, tabPlein() { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => avis('Le navigateur refuse le plein écran.')); }, tabDuree(x) { const f = docTab(), o = optionsTab(f); (memoTab().duree ||= {})[f.nom] = Math.max(20, Math.min(1800, Math.round((o.duree || 180) * x))); reglerTab(); },
  tabZoom(x) { const f = docTab(), g = genre(f), z = memoTab().zoom ||= {}; z[g] = Math.round(Math.max(.5, Math.min(2, (z[g] || 1) + +x)) * 10) / 10; reglerTab(); },
  tabMarque(x) { const f = docTab().nom, m = memoTab().marques ||= {}; if (x === '2') delete m[f]; else { const v = [...(m[f] || [0, 1])]; if (x === '0') v[0] = pdf.p; else v[1] = Math.min(1, pdf.p); if (v[1] - v[0] < .02) { avis('La fin doit être plus bas que le début.'); return; } m[f] = v; avis(x === '0' ? 'Début enregistré.' : 'Fin enregistrée.'); } reglerTab(); if (x === '2') pdf.debut(); },
  batt(x) { S.metro.batt = x === '1'; if (metro.marche) lancerMetro(); }, metro() { metro.marche ? metro.arreter() : lancerMetro(); }, bpm(x) { const { k, d } = besoin.metro, v = Math.max(30, Math.min(260, (metro.marche ? metro.bpm : bpmDe(k, d || 60)) + +x)); delete audela[k]; E.tempos[k] = v; if (metro.marche) metro.bpm = v; if (R) { R.propre = 0; R.msg = ''; } },
  partieNeuve() { const b = courant(); partie = { id: proprio(b), a: Math.round(video.t * 10) / 10, v: b.v, vit: b.vit, de: b.id }; ajuste = false; }, partieNon() { partie = null; },
  /* On reste sur le passage en cours, pour marquer la suite sans perdre sa place. */
  partieNom(x) {
    const { id, a, v, vit, de } = partie, nom = x.trim(), jeu = /^morceau entier$/i.test(nom) && !jeuDe(id), dehors = partsDe(id).find(b => b.v === v && Math.abs(b.a - a) < .3); if (!nom) return; if (dehors) return avis('Une partie commence déjà ici : ' + dehors.nom + '.');
    E.boucles.push({ id: 'b' + Date.now().toString(36), part: id, y: id === 'projet' ? G.actif(P, E, P.projet.parcours, auj()).id : id, nom, src: 'yt', v, a, b: null, vit, ...(jeu ? { jeu: id } : {}) }); partie = null; if (R && vue === 'jeu') { if (de === jeuDe(id)?.id) R.mode = 'j'; else { R.mode = 'a'; R.passage = de; } } avis(nom + ' commence à ' + pos(a) + '.');
  },
  partie(x) { partie = null; ajuste = false; metro.arreter(); if (vue === 'passage') bouclier = { id: x }; else R.passage = x; aLancer = x; },
  fichier() { relier = relier === fiche ? null : fiche; if (relier && dossier.etat === 'ok') dossier.relire().then(() => rendre()); },
  ajouterCode(x) { const l = decouvertes().find(y => y.code === x); if (!l) return; const m = { id: 'p' + Date.now().toString(36), perso: 1, code: x, nom: l.nom, artiste: '', url: '', cible: null, statut: 'neuf', pistes: [] }; E.perso.push(m); fiche = lienDe = m.id; editer = null; vue = 'fiche'; avis('Morceau ajouté avec ses fichiers, « À démarrer ». Passe-le « En cours » pour le travailler en séance.'); },
  delier(x, k) { E.docs[k] = (E.docs[k] || []).filter(n => n !== x); const m = E.perso.find(y => y.id === k); if (m) m.pistes = (m.pistes || []).filter(p => p.f !== x); },
  tap() { reveiller(); const v = taper(); if (v) { E.tempos[besoin.metro.k] = Math.max(30, Math.min(260, v)); if (metro.marche) metro.bpm = E.tempos[besoin.metro.k]; } },
  accent(x) { const a = S.metro.accents; a[x] = ((a[x] ?? 1) + 2) % 3; }, sub(x) { S.metro.sub = +x; if (metro.marche) lancerMetro(); }, dec(x) { S.metro.decompte = +x; },
  propre() { const { k, max, d } = besoin.metro, v = bpmDe(k, d || 60); if (++R.propre < 3) { R.msg = ''; return; } R.propre = 0; if (max < 220 && v >= max) R.msg = 'Tempo de l’étape atteint. Reste à ' + v + ' et soigne le son.'; else { E.tempos[k] = Math.min(max, v + 5); if (metro.marche) metro.bpm = E.tempos[k]; R.msg = 'Trois de suite : on passe à ' + E.tempos[k] + '.'; } },
  rate() { R.propre = 0; R.msg = 'On repart de zéro, au même tempo.'; },
  lire() { const b = courant(); metro.arreter(); if (compte) return stopCompte(); if (L().joue) return L().pause(); if (besoin.yt) return video.jouer(); if (!audio.el) return; noterTempo(b);
    if (S.decomptePiste && b.bpm) { const c = compte = decompter(tempoDe(b), 4); c.attendre.then(ok => { if (compte === c) compte = null; if (ok && besoin.mp3 === b) audio.jouer()?.catch(() => {}); else rendre(); }); } else audio.jouer()?.catch(() => {}); },
  debut() { L().aller(courant().a); }, ajuster() { ajuste = !ajuste; }, vitP(x) { const b = courant(); if (x === '0') { b.vit = 1; return; } const l = video.vitesses.filter(v => v <= 1.25), i = l.findIndex(v => v >= b.vit - .01); b.vit = l[Math.max(0, Math.min(l.length - 1, (i < 0 ? l.length - 1 : i) + +x))]; },
  bord(x, k) { caler(k, ((k === 'b' ? finDe(courant()) : courant().a) ?? L().duree ?? 0) + +x); }, ici(_, k) { caler(k, L().t); },
  tempoP(x) { const b = courant(); b.vit = b.bpm ? Math.max(b.bpm * .4, Math.min(b.bpm * 1.6, pasTempo(tempoDe(b), +x, b.bpm))) / b.bpm : Math.max(.4, Math.min(1.6, pasTempo(Math.round(b.vit * 100), +x, 100) / 100)); noterTempo(b); },
  garderP(_, k) { const b = temp[k], n = E.boucles.filter(y => y.f === k).length + 1; E.boucles.push({ ...clone(b), id: 'b' + Date.now().toString(36), nom: b.nom + ', passage ' + n, boucle: true }); avis('Passage gardé. Il est dans la fiche du morceau, dans Répertoire.'); },
  lien() { lienDe = lienDe === fiche ? null : fiche; }, fiche(x) { fiche = x; lienDe = null; vue = 'fiche'; }, neuf(x) { editer = x || 'neuf'; vue = 'repertoire'; if (!x && dossier.etat === 'ok') dossier.relire().then(() => rendre()); }, pasNeuf() { editer = null; }, supprM(x) { if (confirme !== x) { confirme = x; return; } const m = E.perso.find(y => y.id === x); E.perso = E.perso.filter(y => y !== m); E.boucles = E.boucles.filter(y => !m.boucles?.includes(y.id) && y.part !== x); delete E.buts[x]; delete E.docs[x]; delete E.tabs[x]; vue = 'repertoire'; avis('Morceau supprimé. Son temps joué reste dans le journal.'); },
  voirB(x) {
    const b = boucle(x); if (b?.src !== 'tab') { bouclier = { id: x }; vue = 'passage'; ajuste = false; return; } if (!element(b.x)) return avis('Le morceau de ce passage n’est plus là.'); if (dossier.etat === 'ok' && !docsDe(element(b.x)).some(f => f.nom === b.doc)) return avis('Le fichier de ce passage n’est pas dans ton dossier.');
    T = { id: b.x, ctx: b.ctx, passage: x }; (memoTab().doc ||= {})[b.ctx] = b.doc; avecs()[b.ctx + b.x] = b.f || 'gp'; S.tab.boucle = true; if (!b.bpm || cle(b.x) === 'projet') return; if (sourceTab()) (memoTab().bpmP ||= {})[b.f] = b.bpm; else memoTab().bpm = b.bpm;
  }, voirP(x) { bouclier = { x }; vue = 'passage'; ajuste = false; },
  acquisB(x) { const b = boucle(x); b.acquis = !b.acquis; }, extra(x) { E.extras = E.extras.includes(x) ? E.extras.filter(y => y !== x) : [...E.extras, x]; }, supprB(x) { if (confirme !== x) { confirme = x; return; } const E0 = boucle(x); E.boucles = E.boucles.filter(y => y.id !== x); E.extras = E.extras.filter(y => y !== x); const par = bouclier && !T && E0?.part && entiere(E0.part); bouclier = par ? { id: par.id } : null; if (R?.passage === x) R.passage = null; if (T) { T.passage = null; gp.aller(gp.partie); } else if (vue === 'passage' && !bouclier) vue = fiche ? 'fiche' : 'repertoire'; },
  laisser(x) { A.acquis(x, 0, true); }, revenir(x, k) { photoE(); const c = G.reprendre(P, E, k, x, auj()); msg = c ? c.nom + ' : c’est de nouveau la leçon du moment. Les suivantes sont décalées.' : ''; scrollTo(0, 0); },
  acquis(x, _, cote) { photoE(); const c = G.acquis(P, E, x, auj(), cote === true), f = G.aFaire(P, E, x); msg = c ? `${c.nom} : ${cote === true ? G.leconsFinies(P, E).some(y => y.id === c.id) ? 'laissée de côté, son morceau est « À revoir »' : 'laissée de côté' : 'acquis'}. ${f ? f.s > G.position(P, auj()) ? 'La suite commence le ' + G.court(G.debutSemaine(P, f.s)) + '.' : 'La suite commence à ta prochaine séance.' : 'Parcours terminé.'}` : ''; },
  encore(x) { photoE(); const c = G.encore(P, E, x, 1); msg = c ? c.nom + ' : une semaine de plus, la suite est décalée.' : ''; }, avancer(x) { photoE(); const c = G.avancer(P, E, x, auj()); msg = c ? c.nom + ' : tu peux commencer.' : ''; },
  sans() { photoE(); G.semaineSans(P, E, auj()); msg = 'Tout est décalé d’une semaine.'; }, defaire() { if (hist.length) { Object.assign(E, JSON.parse(hist.pop())); msg = 'Annulé.'; } },
  haut(x, k) { modif(p => { const b = p.seances[k].blocs; [b[x - 1], b[x]] = [b[x], b[x - 1]]; }); }, oter(x, k) { modif(p => p.seances[k].blocs.splice(x, 1)); }, ajout(_, k) { modif(p => { const b = p.seances[k].blocs, i = b.at(-1).type === 'bilan' ? b.length - 1 : b.length; b.splice(i, 0, { t: 'Nouveau bloc', min: 5, d: '' }); }); },
  bsem(x) { bSem = G.plus(bSem || G.lundi(auj()), +x); }, async copier() { try { await navigator.clipboard.writeText(resume()); avis('Bilan copié. Colle-le dans ta discussion avec Claude.'); } catch { avis('Le navigateur refuse la copie.'); } },
  suppr(x) { supprime = J.find(e => e.id === x); J = J.filter(e => e.id !== x); }, retablir() { J.push(supprime); supprime = null; },
  async dossier() { try { await dossier.choisir(); charge = ''; } catch (e) { if (e.name !== 'AbortError') avis('Ce dossier ne peut pas être lu.'); } }, async autoriser() { await dossier.autoriser().catch(() => {}); }, async verifier() { await dossier.relire(); avis(manquants().length ? 'Il manque encore ' + pluriel(manquants().length, 'piste') + '.' : 'Tout est là.'); },
  async synchroniser() { await synchroniser(); }, async synchroLa() { await synchroniser('la'); }, async synchroIci() { await synchroniser('ici'); }, async delierSync() { clearTimeout(tSync); await synchro.delier(); },
  essai: () => essai(), sauver() { garder(); const v = (k, d) => lire(k, d, ''); const lot = e => ({ programme: lire('programme', null, e), etat: { ...G.etatNeuf(), ...lire('etat', {}, e) }, journal: lire('journal', [], e), reglages: lire('reglages', {}, e) });
    telecharger('guitare-sauvegarde-' + auj() + '.json', JSON.stringify({ format: 1, genre: 'sauvegarde', ...lot(''), ...(lire('programme', null, 'essai.') ? { essai: lot('essai.'), mode: ME } : {}), photos })); S.sauve = auj(); ecrire('reglages', { ...v('reglages', {}), sauve: S.sauve }, ''); }, remplacer: () => reprendre(voir).catch(e => { erreur = e.message; }), garderIci() { voir = null; },
};
/* En quittant la tablature, le passage choisi sur une piste est rendu au lecteur du bloc. */
function rapporter() { const p = T && !T.passage && sourceTab(), z = p && moteur() === gp && gp.choisi && gp.secondes(); if (z) Object.assign(pisteB(element(T.id), p.f), { a: z[0], b: z[1], boucle: true }); }
/* Cases à cocher des lecteurs. */
const OPT = {
  boucler: v => { courant().boucle = v; }, paliers: v => { const b = courant(); b.paliers = v; if (v) b.boucle = true; }, tabBoucle: v => { S.tab.boucle = v; reglerTab(); }, tabDecompte: v => { S.tab.decompte = v; reglerTab(); }, tabMetro: v => { S.tab.metro = v; reglerTab(); },
  tabMonter: v => { const p = sourceTab(); if (p) pisteB(element(T.id), p.f).paliers = v; else S.tab.monter = v; if (v) S.tab.boucle = true; reglerTab(); },
};
/* Ce qui est noté d'office pour une séance : jour, temps joué, tempos. */
function noter() {
  const mo = R.blocs.find(b => b.type === 'morceau'), tempos = {};
  const suivis = new Set(R.blocs.flatMap(b => [b.type === 'morceau' && b.item, b.cle, ['jam', 'technique'].includes(b.type) && b.item, ...(b.type === 'chanson' ? b.chansons : [])]).filter(Boolean)); for (const k of suivis) if (E.tempos[k] && (k === mo?.item || (R.temps?.[k] || 0) >= 6e4 || E.tempos[k] !== R.tempos0[k])) tempos[k] = E.tempos[k];
  /* Une chanson jouée au moins une minute dans le bloc où l'on se filme compte comme filmée. */
  const films = Object.keys(R.films || {}).filter(k => R.films[k] >= 6e4);
  return { id: 's' + Date.now().toString(36), ts: Date.now(), jour: G.jour(R.debut), type: R.type, nom: R.nom, ...(R.tient ? { tient: R.tient } : {}), min: Math.round(R.joue / 6e4), tempos, temps: Object.fromEntries(Object.entries(R.temps || {}).filter(([, v]) => v >= 3e4).map(([k, v]) => [k, Math.round(v / 6e3) / 10])), ...(films.length ? { filmees: films } : {}) };
}
/* Après la date de départ, un essai oublié est rappelé avant de lancer une séance. */
for (const n of ['go', 'goBloc', 'compose', 'morceau']) { const f = A[n]; A[n] = (x, k, sur) => { if (ME?.on && !avantDepart() && !sur) { rappel = [n, x, k]; vue = 'seance'; scrollTo(0, 0); return; } return f(x, k); }; }
/* Le morceau joué en entier est parfois dans une autre vidéo que la leçon. */
function autreVideo(id, u) {
  const j = jeuDe(id), a = entiere(id), v = idYT(u); if (!u) { if (j && j.v !== a?.v) E.boucles = E.boucles.filter(b => b !== j); return true; } if (!v) return false; if (j?.v === v) return true;
  const n = { v, a: +(u.match(/[?&#]t=(\d+)/)?.[1] || 0), b: null, vit: 1 }; if (j) Object.assign(j, n); else E.boucles.push({ id: 'j' + Date.now().toString(36), src: 'yt', part: id, jeu: id, y: id, nom: 'Morceau entier', ...n }); return true;
}
function caler(k, v) { const b = courant(); v = Math.max(0, Math.round(v * 10) / 10); if (k === 'a') b.a = b.b != null ? Math.min(v, b.b - .5) : v; else b.b = Math.max(b.a + .5, v); if (b.b != null) b.boucle = true; }
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || b.disabled || b.form) return; const { a, v, x, k, ctx } = b.dataset;
  if (a !== 'jeter' && a !== 'supprB' && a !== 'supprM') confirme = null; if (v) rappel = null;
  if (v) { if (R?.fin && vue === 'jeu') A.pause(); fermerLecon(); T = null; vue = v; editer = null; msg = ''; bSem = null; ajuste = false; if (v !== 'journal') supprime = null; garder(); rendre(1); return; }
  if (!A[a]) return; const av = vue, r = await A[a](x, k, ctx); if (r === 1) return; garder(); rendre(av !== vue);
});
document.addEventListener('input', e => {
  const t = e.target, d = t.dataset;
  if (d.note != null) { E.notes[d.note] = t.value; garder(); } else if (d.rt != null) { R.rep.t = t.value; garder(); } else if (d.r === 'vol') { S.metro.vol = t.value / 100; garder(); } else if (d.r === 'tete') audio.aller(t.value / 1000 * audio.duree);
});
document.addEventListener('change', async e => {
  const t = e.target, d = t.dataset;
  if (t.id === 'ouvre') { const f = t.files[0]; t.value = ''; if (f) await ouvrirFichier(f); return; }
  if (t.id === 'fichiers') { dossier.recevoir(t.files); charge = ''; }
  else if (d.reg) { if (d.reg === 'accel') S.accel.on = t.checked; else if (d.reg === 'questions') E.sansQuestions = !t.checked; else if (d.reg === 'attendre') { E.auto = !t.checked; if (R) R.rester = false; } else S[d.reg] = t.checked; }
  else if (d.acc) S.accel[d.acc] = Math.max(1, Math.min(64, +t.value || 1)); else if (d.m === 'temps') { S.metro.temps = +t.value; S.metro.accents = [...Array(+t.value)].map((_, i) => i ? 1 : 2); if (metro.marche) lancerMetro(); }
  else if (d.partie != null) { const l = new Set(E.parties[d.k] || []); t.checked ? l.add(+d.partie) : l.delete(+d.partie); E.parties[d.k] = [...l]; }
  else if (d.ab) { const v = lirePos(t.value); if (v != null) caler(d.ab, v); else if (d.ab === 'b' && !t.value.trim()) courant().b = null; t.value = (z => z == null ? '' : pos(z))(d.ab === 'b' ? finDe(courant()) : courant().a); }
  else if (d.opt) OPT[d.opt](t.checked); else if (d.choix != null) choix = t.value; else if (d.tabpartie != null) { if (boucle(t.value)) { A.voirB(t.value); T.menu = 'passage'; gp.choisirMesures(boucle(t.value).m); reglerTab(); } else if (t.value) { T.passage = null; gp.aller(+t.value); } } else if (d.m === 'style' || d.m === 'casse') { S.metro[d.m] = d.m === 'casse' ? +t.value : t.value; if (metro.marche) lancerMetro(); } else if (d.relier) { if (t.value) (E.docs[d.relier] ||= []).push(t.value); }
  else if (d.assoc) { if (t.value) E.assoc[d.assoc] = t.value; } else if (d.statut) E.chansons[d.statut] = { statut: t.value, ts: Date.now() }; else if (d.guitare) { E.sons[d.guitare] = t.value; delete E.tabs[d.guitare]?.guitare; } else if (d.chanson != null) A.chanson(t.value); else if (d.son != null) { memoTab().guitare = t.value; reglerTab(); } else if (d.tempo) { const n = Math.round(+t.value); delete audela[d.tempo]; if (n >= 20 && n <= 300) E.tempos[d.tempo] = n; else if (!t.value) delete E.tempos[d.tempo]; } else if (d.but) { const o = E.buts[d.but] ||= {}; if (d.q === 'd') o.d = t.value; else o.t = +t.value >= 20 && +t.value <= 300 ? Math.round(+t.value) : null; } else if (d.nomb) { if (t.value.trim()) boucle(d.nomb).nom = t.value.trim(); }
  else if (d.c) modif(p => { const b = p.seances[d.s].blocs[d.i]; if (d.c === 'min') { const n = parseFloat(t.value); if (n >= .5 && n <= 90) { b.pas?.forEach(q => q[0] = Math.round(q[0] * n / b.min * 100) / 100); b.min = n; } t.value = b.min; } else if (d.c === 'pas') { const l = t.value.split('\n').map(z => z.split('|').map(y => y.trim())).map(([m, a, ...c]) => [parseFloat(String(m).replace(',', '.')), a || '', c.join(' | ')]).filter(q => q[0] > 0 && q[1]); if (l.length) { b.pas = l; b.min = Math.round(l.reduce((a, q) => a + q[0], 0) * 100) / 100; } } else b[d.c] = t.value.trim() || b[d.c]; });
  else return;
  garder(); rendre();
});
/* L'artiste lu dans l'adresse de la leçon, écrit comme dans un autre morceau s'il y est déjà. Celui saisi à la main n'est jamais remplacé. */
function completerArtiste(m) {
  if (m.artiste || !m.code || idYT(m.url)) return ''; const a = artisteDe(m.url, m.nom); return m.artiste = chansons().find(c => c.artiste && adresse(c.artiste) === adresse(a))?.artiste || a;
}
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, d = new FormData(f);
  if (f.dataset.f === 'cle') { const b = f.querySelector('button'); b.disabled = true; synchro.message = ''; synchro.relier(String(d.get('cle'))).catch(x => { synchro.message = x.type ? x.message : 'La liaison a échoué. Réessaie.'; }).finally(() => { b.disabled = false; rendre(); }); return; }
  if (f.dataset.f === 'perso') {
    const v = k => String(d.get(k) || '').trim(), u = v('url'), yt = idYT(u), old = E.perso.find(y => y.id === editer), cible = +v('cible') || null; if (u && !lien(u)) return avis('Cette adresse n’est pas valable. Elle doit commencer par https://');
    const m = { id: old?.id || 'p' + Date.now().toString(36), perso: 1, nom: v('nom'), artiste: v('artiste'), url: u, cible, statut: old?.statut || 'neuf', code: old?.code, pistes: old?.pistes || [], boucles: old?.boucles };
    if (yt) { const b = boucle(old?.boucles?.[0]); if (b) { if (b.v !== yt) { E.boucles = E.boucles.filter(y => y.part !== old.id || y.v !== b.v); Object.assign(b, { v: yt, a: 0, b: null }); } b.nom = m.nom; } else { const n = { id: 'b' + Date.now().toString(36), nom: m.nom, src: 'yt', v: yt, a: 0, b: null, vit: 1 }; E.boucles.push(n); m.boucles = [n.id]; } } else { E.boucles = E.boucles.filter(y => !m.boucles?.includes(y.id) && y.part !== m.id); delete m.boucles; }
    if (old && u !== (old.url || '')) completerArtiste(m); if (old) Object.assign(old, m), m.boucles || delete old.boucles; else { E.perso.push(m); if (v('guitare')) E.sons[m.id] = v('guitare'); } if (cible) (E.buts[m.id] ||= {}).t = cible; if (old && d.has('jeu') && yt && !autreVideo(m.id, v('jeu'))) avis('La seconde adresse YouTube n’est pas reconnue.'); fiche = m.id; editer = null; vue = 'fiche'; avis(old ? 'Morceau modifié.' : 'Morceau ajouté, « À démarrer ». Passe-le « En cours » pour le travailler en séance.');
  } else if (f.dataset.f === 'lien') {
    const m = E.perso.find(y => y.id === fiche), u = String(d.get('url')).trim(); if (!m) return; if (!lien(u)) return avis('Cette adresse n’est pas valable. Elle doit commencer par https://'); if (idYT(u)) return avis('C’est une vidéo YouTube. Pour l’ajouter à ce morceau, passe par « Modifier ».');
    m.url = u; lienDe = null; const a = completerArtiste(m); avis(a ? 'Lien ajouté, et artiste rempli : ' + a + '. « Modifier » permet de le corriger.' : 'Lien ajouté.');
  } else if (f.dataset.f === 'partie') { A.partieNom(d.get('n')); } else if (f.dataset.f === 'yt') { const v = idYT(d.get('u')), m = String(d.get('u')).match(/[?&#]t=(\d+)/); if (!v) return avis('Cette adresse YouTube n’est pas reconnue.'); const a = m ? +m[1] : 0, b = { id: 'b' + Date.now().toString(36), nom: d.get('n').trim(), src: 'yt', v, a, b: a + 15, vit: .75, ...(d.get('x') ? { y: d.get('x') } : {}) }; E.boucles.push(b); vue = 'passage'; bouclier = { id: b.id }; ajuste = true; }
  else { const s = d.get('s'), j = d.get('j'); if (j > auj()) return; J.push({ id: 's' + Date.now().toString(36), ts: G.versDate(j).getTime() + 72e6, jour: j, type: s, nom: P.seances[s].nom, min: +d.get('m'), reprendre: d.get('r').trim(), ajoutee: true }); avis('Séance ajoutée.'); }
  f.reset(); garder(); rendre(f.dataset.f === 'yt');
});
document.addEventListener('toggle', e => { if (e.target.id) e.target.open ? ouverts.add(e.target.id) : ouverts.delete(e.target.id); }, true);
/* À la souris, la barre espace pilote toujours la séance, même juste après un clic sur un bouton. Au clavier (Tab), elle active l'élément choisi. */
let souris = true;
for (const t of ['pointerdown', 'pointermove']) document.addEventListener(t, () => { souris = true; }, true);
/* Après un clic dans la vidéo, YouTube garde le clavier : l'appli le reprend dès que la vidéo part ou s'arrête, ou que la souris en sort. */
function reprendreClavier() { if (souris && document.activeElement?.closest?.('#yt')) { document.activeElement.blur(); window.focus(); } }
document.addEventListener('pointerover', e => { if (!e.target.closest?.('#yt')) reprendreClavier(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Tab') souris = false;
  if (parti || e.metaKey || e.ctrlKey || e.altKey || !T && (!R || vue !== 'jeu' || fini())) return;
  if (T && e.key === 'Escape' && !plein2()) { rapporter(); T = null; rendre(); return; }
  const t = e.target, texte = t.matches?.('textarea, input:not([type=checkbox], [type=range])'), controle = t.matches?.('button, a, input, select, summary');
  if (texte || (e.code === 'Space' ? controle && !souris : t.matches?.('input, select, summary'))) return;
  if (e.code === 'Space') { e.preventDefault(); if (e.repeat) return; if (controle) t.blur(); }
  if ((e.key === 'n' || e.key === 'N') && R && vue === 'jeu' && !fini()) { A.suiv(); return; }
  if (T) { if (e.key === 'f' || e.key === 'F') { A.tabPlein(); return; } if (e.code === 'Space') { { const f = docTab(), prof = f && avec(element(T.id), T.ctx, genre(f) === 'gp' ? 'gp' : 'pdf') === 'prof', enJeu = R && vue === 'jeu' && !fini(); A[enJeu && !R.over && (!R.fin || prof) ? 'pause' : 'tabLire'](); } garder(); rendre(); } return; }
  const k = { Space: R.fin || R.over ? espaceFait() : 'pause', ArrowRight: 'suiv', ArrowLeft: 'prec', KeyM: 'metro' }[e.code] || (e.key === 'm' ? 'metro' : e.key === '+' ? 'bpm' : e.key === '-' ? 'bpm' : null); if (!k) return;
  if ((k === 'metro' || k === 'bpm') && !besoin.metro) return; e.preventDefault(); if (A[k](e.key === '-' ? -5 : 5) !== 1) { garder(); rendre(); }
});

/* ---------- Ouverture ---------- */
canal?.postMessage(moi);
charger();
/* Première ouverture avec le mode essai : les essais faits avant la date de départ ne doivent pas compter. */
if (P && !ME) { if (avantDepart() || J.length && J.every(x => x.jour < P.debut)) essaiDepart(); else { ME = { on: false }; garderMode(); } }
if (R && P) { if (R.over) R.dix = null; if (R.fin) { R.reste = Math.max(0, R.fin - Date.now()); R.base = Math.min(R.base, R.reste + 10000); if (!R.reste) R.reste = R.base = 1000; R.fin = null; } } else R = null;
if (P) {
  finEssai();
  const l = G.lundi(auj()), av = G.plus(l, -7);
  if (!R) for (const [d, ok] of [[av, true], [l, new Date().getDay() === 0]]) if (ok && d >= G.lundi(P.debut) && !E.bilansVus[d] && G.deLaSemaine(P, J, d).length) { E.bilansVus[d] = 1; vue = 'bilan'; bSem = d; garder(); }
}
rendre();
/* Après un échange : le suivi a changé, tout est relu. Un appareil neuf démarre comme les autres, en essai jusqu'à la date de départ. */
Object.assign(synchro, {
  avant() { if (P && !ME?.on && !parti) garder(); },
  libre: () => !parti && !(R && vue === 'jeu') && !T && !editer && !document.activeElement?.matches('#app :is(textarea, select, input:not([type=checkbox], [type=range], [type=file], [name=cle]))'),
  dessin() { if (!parti && (vue === 'reglages' || !P || synchro.choix || synchro.etat === 'cle')) rendre(); },
  apres(neuf) {
    if (neuf) { ME = { on: false }; garderMode(); charger(); if (avantDepart() && copierVers('essai.', { programme: P, etat: E, journal: J, seance: null, reglages: S })) { ME = { on: true, fin: P.debut }; garderMode(); charger(); } vue = 'seance'; navigator.storage?.persist?.().catch(() => {}); avis('Ton suivi est arrivé.'); }
    else if (!ME?.on) { charger(); hist = []; }
    rendre(neuf);
  },
  filtrer: photosDe, apresPhotos(p) { photos = p; rendre(); },
});
const revoir = () => { if (synchro.cle && !document.hidden && Date.now() - vuSync > 6e4) synchroniser(); };
if (synchro.cle) synchroniser();
addEventListener('online', () => { vuSync = 0; revoir(); }); addEventListener('focus', revoir); setInterval(revoir, 3e5);
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (tSync) prevoir(0); } else revoir(); });
/* Sur téléphone, l'appli s'ouvre aussi sans connexion. */
if (TEL && 'serviceWorker' in navigator) navigator.serviceWorker.register('hors-ligne.js').catch(() => {});
idb.lire('photos').then(p => { if (p) { photos = p; rendre(); } });
dossier.retrouver().then(() => { if (P) rendre(); });
if (R && location.search === '?fenetre') { vue = 'jeu'; rendre(); }
