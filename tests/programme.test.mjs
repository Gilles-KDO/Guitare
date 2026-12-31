import test from 'node:test'; import assert from 'node:assert/strict';
import * as G from '../js/programme.js'; import { analyser, normal, artisteDe } from '../js/fichiers.js';
const P = { format: 1, genre: 'programme', debut: '2027-01-04', suivi: true, chansons: [{ id: 'c1', nom: 'Un' }, { id: 'c2', nom: 'Deux' }],
  parcours: [{ id: 'one', nom: 'A', depart: 0, items: [{ id: 'a1', nom: 'x', sem: 2 }, { id: 'a2', nom: 'y', sem: 2 }] }, { id: 'lecon', nom: 'B', depart: 2, items: [{ id: 'b1', nom: 'z', sem: 2, pistes: [{ bpm: 60, f: 'X' }] }] }],
  phases: [{ sem: 2, barre: 0, jours: 4, ordre: ['p', 'q'], parJour: 2 }, { sem: 2, barre: 5, jours: 5, ordre: ['p', 'p', 'q'], parJour: 1 }], seances: { p: { nom: 'P', blocs: [{ t: '{one}', k: 'one', min: 5, d: '' }, { t: 'Bilan', type: 'bilan', min: 2 }] }, q: { nom: 'Q', blocs: [{ t: '{lecon}', k: 'lecon', min: 5, d: '' }] } } };
test('étape non cochée : elle se prolonge, puis « acquis » lance la suite lundi', () => {
  const E = G.etatNeuf(); assert.ok(G.normaliser(P, E, '2027-01-20')); assert.equal(G.actif(P, E, 'one', '2027-01-20').id, 'a1'); assert.equal(G.decalage(P, E, 'one'), 1);
  G.acquis(P, E, 'one', '2027-01-20'); assert.equal(G.actif(P, E, 'one', '2027-01-20').id, 'a1'); assert.equal(G.actif(P, E, 'one', '2027-01-25').id, 'a2');
  assert.equal(G.acquis(P, E, 'one', '2027-01-20'), null); G.avancer(P, E, 'one', '2027-01-20'); assert.equal(G.actif(P, E, 'one', '2027-01-20').id, 'a2');
});
test('semaine sans guitare : tout glisse d’une semaine', () => {
  const E = G.etatNeuf(); G.semaineSans(P, E, '2027-01-12'); assert.equal(G.etapes(P, E, 'one')[1].s, 3); assert.equal(G.etapes(P, E, 'lecon')[0].s, 3); assert.equal(G.phase(P, E, '2027-01-19').n, 0); assert.equal(G.phase(P, E, '2027-01-26').n, 1); assert.equal(G.decalage(P, E, 'one'), 0);
});
test('ordre des séances et barrés', () => {
  const E = G.etatNeuf(), J = [{ ts: 1, jour: '2027-01-05', type: 'p', min: 9 }]; assert.equal(G.prochaine(P, E, J, '2027-01-05'), 'q'); assert.equal(G.prochaine(P, E, J, '2027-01-06'), 'p');
  assert.equal(G.barres(P, E, [], '2027-01-05', 'p').ok, false); assert.equal(G.barres(P, E, [], '2027-01-19', 'p').ok, true); assert.equal(G.barres(P, E, [{ jour: '2027-01-18', barre: 1 }], '2027-01-19', 'p').ok, false);
});
test('avant le départ', () => { const E = G.etatNeuf(); assert.equal(G.semaine(P, '2026-12-29'), 0); assert.equal(G.preparer(P, E, [], '2026-12-29', 'p')[0].t, 'x'); });
test('noms de fichiers', () => {
  assert.deepEqual([analyser('PEL_C109 - Take the long way home - 72bpm.mp3').code, analyser('PEL_C109 - Take the long way home - 72bpm.mp3').bpm], ['PEL_C109', 72]);
  assert.equal(analyser('SD111 - Knocking on Heavens Door - Guns N Roses - 53 bpm.mp3').bpm, 53); assert.equal(analyser('PEL_C110 - Triades - Hotel California - 64bpm (1).mp3').bpm, 64); assert.equal(normal('A - 64bpm (1).mp3'), 'a - 64bpm.mp3'); assert.equal(analyser('x.mp3').code, undefined);
});
test('échauffement ramené à 3 minutes, sauf s’il a été modifié', () => {
  const e = (min, l, d) => ({ type: 'echauffement', min, pas: l.map(t => [d || min / l.length, t, 'c']) }), Q = { seances: { a: { blocs: [e(5, ['Sans guitare', 'Main droite', 'Pression minimale', 'Marteaux et tirés', 'Accords ouverts'])] }, b: { blocs: [e(4, ['Sans guitare', 'Main droite', 'Pression minimale', 'Chromatique'])] }, c: { blocs: [e(5, ['Sans guitare', 'Main droite', 'Pression minimale', 'Étouffées', 'Accords'])] }, d: { blocs: [e(2, ['Sans guitare', 'Pression'])] }, f: { blocs: [e(6, ['Mon exercice', 'x', 'y', 'z'])] } } };
  assert.ok(G.alleger(Q)); const r = k => Q.seances[k].blocs[0]; assert.deepEqual(['a', 'b', 'c', 'd', 'f'].map(k => r(k).min), [3, 3, 3, 2, 6]); assert.equal(r('a').pas[2][1], 'Marteaux et tirés'); assert.equal(r('c').pas[2][1], 'Chromatique'); assert.equal(G.alleger(Q), false);
});
test('passages changés pendant un essai', () => {
  const v = { boucles: [{ id: 1, a: 0, b: 5, nom: 'x' }, { id: 2, a: 0, b: 5, nom: 'y' }] }, e = { boucles: [{ id: 1, a: 0, b: 6, nom: 'x' }, { id: 2, a: 0, b: 5, nom: 'y', vit: .5 }, { id: 3, a: 0, b: 1, nom: 'z' }] };
  assert.deepEqual(G.passagesChanges(e, v).map(b => b.id), [1, 3]);
});
test('parties d’un fichier Guitar Pro', async () => {
  const { parties, choisirPartie } = await import('../js/tablature.js'), l = parties([['Accords'], ['Rythmique 1ère Partie'], [''], ['Rythmique 2ème Partie'], ['DCV'], ['Jam Along'], ['Couplet'], ['']].map(([nom], i) => ({ i, nom })));
  assert.deepEqual(l.map(s => [s.de, s.a]), [[0, 0], [1, 2], [3, 3], [5, 7], [6, 7]]); assert.equal(choisirPartie(l, 'jam'), 3); assert.equal(choisirPartie(l, 'lecon', 'Rythmique, partie 2'), 2); assert.equal(choisirPartie(l, 'lecon', 'Introduction'), 0); assert.equal(choisirPartie(l, 'lecon', 'Jam along'), 3);
});
test('courbe, temps et objectif d’un morceau', () => {
  const J = [{ jour: '2027-01-05', tempos: { a: 60 }, temps: { a: 8.5 } }, { jour: '2027-01-04', tempos: { a: 50, b: 55 }, temps: { b: 4 } }, { jour: '2027-01-05', tempos: { a: 65 }, temps: { a: 2 } }, { jour: '2026-12-01', min: 10 }];
  assert.deepEqual(G.courbe(J, ['a', 'b']), [{ jour: '2027-01-04', t: 55 }, { jour: '2027-01-05', t: 65 }]);
  assert.deepEqual(G.temps(J, ['a']), { min: 10.5, fois: 2, dernier: '2027-01-05' });
  assert.equal(G.temps(J, ['a', 'b'], '2027-01-04', '2027-01-04').min, 4);
  assert.deepEqual(G.chemin(65, 92, '2027-02-02', '2027-01-05'), { reste: 27, sem: 4, parSem: 6.8 });
  assert.equal(G.chemin(95, 92, null, '2027-01-05').reste, 0);
});
test('séance composée : durée exacte, limites et choix', () => {
  const b = (t, type, min, k) => ({ t, type, min, d: '', ...(k ? { k } : {}) }), Q = { ...P, phases: [{ ...P.phases[0], ordre: ['m', 'n'] }, { ...P.phases[1], ordre: ['c'] }], seances: {
    m: { nom: 'M', blocs: [b('Éch', 'echauffement', 2), b('{one}', 'morceau', 8, 'one')] }, n: { nom: 'N', blocs: [{ ...b('Chanson', 'chanson', 8), fixe: 'c1' }, b('Bilan', 'bilan', 2)] },
    c: { nom: 'C', blocs: [b('Éch', 'echauffement', 3), b('{one}', 'morceau', 10, 'one'), b('{lecon}', 'lecon', 15, 'lecon'), b('Pause', 'pause', 2), b('Jam', 'jam', 10, 'lecon'), b('Bilan', 'bilan', 3)] } } };
  const E = G.etatNeuf(), j = '2027-01-19', som = l => l.reduce((a, x) => a + x.min, 0), types = r => r.blocs.map(x => x.type).join();
  assert.deepEqual(G.durees(Q, E, [], '2027-01-05', 'm'), [10, 20]); assert.deepEqual(G.durees(Q, E, [], j, 'c'), [10, 20, 30, 45]);
  for (const m of [10, 20, 30, 45]) assert.equal(som(G.composer(Q, E, [], j, 'c', m).blocs), m);
  assert.equal(types(G.composer(Q, E, [], j, 'c', 10)), 'echauffement,morceau,bilan'); assert.equal(types(G.composer(Q, E, [], j, 'c', 45)), 'echauffement,morceau,lecon,pause,jam,bilan');
  const deux = G.composer(Q, E, [], '2027-01-05', 'm', 20); assert.equal(deux.tient, 2); assert.equal(types(deux), 'echauffement,morceau,chanson,bilan'); assert.equal(som(deux.blocs), 20);
  const J = [{ ts: 5, jour: '2027-01-18', type: 'c', min: 10, temps: { a2: 8 }, reprendre: '' }]; assert.equal(types(G.composer(Q, E, J, j, 'c', 10)), 'echauffement,lecon,bilan');
  J[0].reprendre = 'mesure 3'; assert.equal(types(G.composer(Q, E, J, j, 'c', 20)), 'echauffement,lecon,reprendre,bilan');
  E.boucles = [{ id: 'z', nom: 'Z', x: 'b1' }]; E.extras = ['z']; assert.equal(G.composer(Q, E, [], j, 'c', 10).blocs[1].boucle, 'z');
  assert.equal(G.prochaineFinie(Q, E, [{ jour: '2027-01-05', type: 'm', min: 20, tient: 2 }], '2027-01-05'), true);
});
test('leçon de solo plus claire et repos de 30 secondes, sauf si réécrits', () => {
  const pas = () => [[3, 'Regarde', 'Choisis une seule phrase.'], [12, 'Joue la phrase', 'En boucle, lentement.']], dc = off => ({ type: 'exercice', cle: 'dc', min: 8, serie: { on: 60, off, n: 4 } });
  const Q = { maj: 1, seances: { a: { blocs: [{ min: 15, pas: pas() }, dc(60)] }, b: { blocs: [{ min: 15, pas: [[3, 'Regarde', 'Le mien.'], pas()[1]] }, dc(45)] } } };
  assert.ok(G.alleger(Q)); const [x, d] = Q.seances.a.blocs, [y, e] = Q.seances.b.blocs; assert.match(x.pas[0][1], /2 à 4 mesures/); assert.equal(x.pas[1][0], 12); assert.deepEqual([d.serie.off, d.min], [30, 5.5]); assert.equal(y.pas[0][2], 'Le mien.'); assert.equal(e.serie.off, 45); assert.equal(G.alleger(Q), false);
});
test('repos plus court : deux semaines sans gêne, un cran en arrière sinon', () => {
  const Q = structuredClone(P); Q.seances.q.blocs.push({ t: 'x', type: 'exercice', cle: 'dc', min: 6, serie: { on: 60, off: 30, n: 4 } });
  const s = (jour, confort = 0) => ({ jour, type: 'q', ts: 1, min: 9, temps: { dc: 4 }, confort }), E = G.etatNeuf(), J = [s('2027-01-04'), s('2027-01-08'), s('2027-01-15')], prop = (l, j) => G.raccourci(Q, E, l, j, 'dc');
  assert.equal(prop(J, '2027-01-17'), null); assert.equal(prop(J, '2027-01-18'), 1); assert.equal(prop(J.slice(1), '2027-01-25'), null); assert.equal(prop([...J, s('2027-01-16', 1)], '2027-01-18'), null); assert.equal(prop(J.map(x => ({ ...x, confort: undefined })), '2027-01-18'), null);
  E.repos.dc = { k: 1, depuis: '2027-01-18' }; assert.equal(prop(J, '2027-01-19'), null); const b = () => G.preparer(Q, E, [], '2027-01-19', 'q').at(-1); assert.deepEqual([b().serie.off, b().min], [15, 5]);
  E.repos.dc.k = 2; assert.deepEqual([b().serie.off, b().min], [0, 4]); assert.ok(G.rallonger(E, '2027-01-20')); assert.equal(E.repos.dc.k, 1); assert.equal(E.repos.dc.depuis, '2027-01-20'); assert.equal(Q.seances.q.blocs.at(-1).serie.off, 30);
});
test('exercice technique : suite immédiate, rattrapage seulement s’il sert', () => {
  const it = (id, o) => ({ id, nom: id, sem: 1, ...o }), C = { format: 1, genre: 'complement', nom: 'T', parcours: [{ id: 'technique', nom: 'T', depart: 0, items: [it('t1'), it('t2'), it('tr', { tampon: true }), it('t3'), it('t4', { suite: true })] }], blocs: [{ seance: 'p', bloc: { t: 'Technique : {technique}', type: 'technique', k: 'technique', min: 4.5, d: 'x' } }] };
  const Q = G.completer(P, C), act = (E, j) => G.actif(Q, E, 'technique', j).id; assert.equal(P.parcours.length, 2); assert.equal(G.completer(Q, C).seances.p.blocs.length, 3); assert.equal(Q.seances.p.blocs[0].min, 4.5);
  let E = G.etatNeuf(); assert.equal(act(E, '2027-01-05'), 't1'); assert.equal(G.suivante(Q, E, 'technique', '2027-01-05').id, 't1'); assert.equal(act(E, '2027-01-05'), 't2'); G.suivante(Q, E, 'technique', '2027-01-06'); assert.equal(act(E, '2027-01-06'), 't3');
  E = G.etatNeuf(); G.suivante(Q, E, 'technique', '2027-01-08'); G.normaliser(Q, E, '2027-01-12'); G.suivante(Q, E, 'technique', '2027-01-12'); assert.equal(act(E, '2027-01-12'), 't2'); assert.equal(act(E, '2027-01-18'), 'tr'); G.normaliser(Q, E, '2027-01-25'); assert.equal(act(E, '2027-01-25'), 't3');
  E = G.etatNeuf(); G.normaliser(Q, E, '2027-01-12'); assert.equal(act(E, '2027-01-12'), 't1'); assert.equal(G.etapes(Q, E, 'technique').find(x => x.id === 'tr').sem, 0); assert.equal(G.preparer(Q, E, [], '2027-01-12', 'p')[0].t, 'Technique : t1');
});

test('les chansons proposées dépendent de leur statut et de la guitare', () => {
  const x = (t, o = {}) => ({ t, type: 'chanson', min: 5, d: '{chanson}', ...o }), Q = { ...P, chansons: [{ id: 'PAC_1', nom: 'A', statut: 'repertoire' }, { id: 'PAC_2', nom: 'B', statut: 'repertoire' }, { id: 'PEL_3', nom: 'C', statut: 'repertoire' }], seances: { ...P.seances, aco: { nom: 'Acoustique et chant', blocs: [x('Deux chansons', { min: 20, pas: [[10, '{chanson}', ''], [10, '{chanson2}', '']] }), x('Une chanson en entier, filmée')] }, co: { nom: 'Courte', blocs: [x('Une chanson')] }, fx: { nom: 'Fixe', blocs: [x('F', { fixe: 'PAC_1' })] } } };
  const E = { ...G.etatNeuf(), perso: [{ id: 'p1', nom: 'D', statut: 'neuf' }] }, J = [{ jour: '2027-01-04', ts: 5, type: 'co', min: 5, temps: { PAC_1: 5 } }], l = s => G.preparer(Q, E, J, '2027-01-05', s);
  assert.deepEqual(l('co')[0].chansons, ['PAC_2', 'PEL_3', 'PAC_1']); assert.equal(l('co')[0].d, 'B');
  assert.deepEqual(l('aco')[0].pas.map(q => q[1]), ['B', 'A']); assert.deepEqual(l('aco')[1].chansons, ['PEL_3', 'PAC_2', 'PAC_1']);
  E.chansons = { p1: { statut: 'cours' }, PAC_1: { statut: 'revoir' }, PEL_3: { statut: 'neuf' } }; E.sons = { p1: 'acoustique' };
  assert.deepEqual(l('co')[0].chansons, ['PAC_2', 'p1', 'PAC_1']); assert.deepEqual(l('aco')[0].pas.map(q => q[1]), ['B', 'D']); assert.deepEqual(l('aco')[1].chansons, ['PAC_2']);
  E.chansons.PAC_1 = { statut: 'acquis' }; assert.deepEqual(l('co')[0].chansons, ['PAC_2', 'p1']);
  E.sons.p1 = 'electrique'; assert.ok(!l('aco')[0].chansons.includes('p1'));
  E.chansons = Object.fromEntries(['PAC_1', 'PAC_2', 'PEL_3'].map(k => [k, { statut: 'neuf' }])); assert.deepEqual(l('co')[0].chansons, []); assert.deepEqual(l('fx')[0].chansons, ['PAC_1']);
});

test('artiste lu dans l’adresse de la leçon', () => {
  const u = s => 'https://exemple.fr/courses/module-8bf/' + s;
  assert.equal(artisteDe(u('let-it-be-the-beatles-f92'), 'Let it be'), 'The Beatles'); assert.equal(artisteDe(u('jai-demande-a-la-lune-indochine-f43/?a=1'), 'J’ai demandé à la lune'), 'Indochine'); assert.equal(artisteDe(u('song-2-u2-1ab'), 'Song 2'), 'U2');
  assert.equal(artisteDe(u('creep-radio-head-club-0c1'), 'Creep'), 'Radio Head Club');
  for (const [a, t] of [['creep-0c1', 'Creep'], ['singin-in-the-rain-gene-kelly-f1a', 'Singing in the rain'], ['creep-partie-2-f1a', 'Creep'], ['', 'One'], ['ones-u2-f1a', 'One']]) assert.equal(artisteDe(u(a), t), '');
  assert.equal(artisteDe('rien', 'One'), '');
});

test('les chansons acquises du programme deviennent « Répertoire », une seule fois', () => {
  const Q = { maj: 2, seances: {}, chansons: [{ id: 'a', statut: 'acquis' }, { id: 'b', statut: 'revoir' }] }; assert.ok(G.alleger(Q)); assert.deepEqual(Q.chansons.map(c => c.statut), ['repertoire', 'revoir']);
  Q.chansons[0].statut = 'acquis'; assert.equal(G.alleger(Q), false); assert.equal(Q.chansons[0].statut, 'acquis');
});

test('se filmer : les chansons acquises récemment d’abord, puis le répertoire', () => {
  const Q = { ...P, chansons: ['a', 'b', 'c', 'd'].map(id => ({ id, nom: id, statut: 'repertoire' })), seances: { ...P.seances, f: { nom: 'F', blocs: [{ t: 'Une chanson en entier, filmée', type: 'chanson', min: 5, d: '' }] }, co: { nom: 'C', blocs: [{ t: 'Une chanson', type: 'chanson', min: 5, d: '' }] } } }, t = j => new Date(j + 'T12:00:00').getTime();
  const E = { ...G.etatNeuf(), chansons: { b: { statut: 'acquis', ts: t('2027-01-10') }, c: { statut: 'acquis' }, d: { statut: 'revoir' } } }, l = (s, j, J = []) => G.preparer(Q, E, J, j, s)[0].chansons;
  assert.deepEqual(l('f', '2027-01-12'), ['b', 'a']); assert.deepEqual(l('co', '2027-01-12'), ['a', 'd']); assert.deepEqual(l('f', '2027-02-06'), ['b', 'a']); assert.deepEqual(l('f', '2027-02-07'), ['a']);
  const e = (j, o) => [{ jour: j, ts: t(j), type: 'f', min: 5, temps: { b: 5 }, ...o }]; assert.deepEqual(l('f', '2027-01-15', e('2027-01-14', { filmees: ['b'] })), ['a']); assert.deepEqual(l('f', '2027-01-15', e('2027-01-14')), ['b', 'a']); assert.deepEqual(l('f', '2027-01-15', e('2027-01-09', { filmees: ['b'] })), ['b', 'a']);
});

test('se filmer : une leçon électrique terminée est proposée, même en séance acoustique', () => {
  const Q = { ...P, chansons: [{ id: 'PAC_1', nom: 'A', statut: 'repertoire' }], parcours: [{ id: 'l', nom: 'L', depart: 0, items: [{ id: 'PEL_1', nom: 'X', sem: 1, pistes: [{ f: 'PEL_1 - X - 60bpm.mp3', bpm: 60 }] }, { id: 'PEL_2', nom: 'Révisions', sem: 1 }, { id: 'PEL_3', nom: 'Z', sem: 1 }] }], seances: { ...P.seances, aco: { nom: 'Acoustique et chant', blocs: [{ t: 'Une chanson', type: 'chanson', min: 5, d: '' }, { t: 'Une chanson en entier, filmée', type: 'chanson', min: 5, d: '' }] } } };
  const j = G.jour(), E = { ...G.etatNeuf(), items: { PEL_1: { fait: true, ts: Date.now() }, PEL_2: { fait: true, ts: Date.now() } } }, l = () => G.preparer(Q, E, [], j, 'aco').map(b => b.chansons);
  assert.deepEqual(l(), [['PAC_1'], ['PEL_1', 'PAC_1']]); E.chansons.PEL_1 = { statut: 'revoir', ts: Date.now() }; assert.deepEqual(l(), [['PAC_1'], ['PAC_1']]);
});

test('laisser une leçon de côté, puis la reprendre', () => {
  const it = (id, sem) => ({ id, nom: id, sem, pistes: [{ f: id, bpm: 60 }] }), Q = { ...P, chansons: [], parcours: [{ id: 'l', nom: 'L', depart: 0, items: [it('a', 2), it('b', 2), it('c', 3)] }] }, E = G.etatNeuf(), d = w => G.debutSemaine(Q, w), l = () => G.etapes(Q, E, 'l').map(x => [x.id, Math.round(x.s * 7), Math.round(x.e * 7), x.cote ? 'cote' : x.fait]);
  G.acquis(Q, E, 'l', d(1), true); assert.deepEqual(l(), [['a', 0, 8, 'cote'], ['b', 8, 22, false], ['c', 22, 43, false]]); assert.equal(G.leconsFinies(Q, E)[0].statut, 'revoir');
  const E1 = structuredClone(E); G.reprendre(Q, E, 'l', 'a', d(1)); assert.deepEqual(l()[0], ['a', 0, 14, false]);
  Object.assign(E, E1); G.acquis(Q, E, 'l', d(3)); G.reprendre(Q, E, 'l', 'a', d(5)); assert.deepEqual(l(), [['b', 8, 22, true], ['a', 22, 49, false], ['c', 49, 70, false]]); assert.equal(G.normaliser(Q, E, d(5)), false); assert.equal(G.leconsFinies(Q, E).length, 1);
  G.acquis(Q, E, 'l', d(6)); assert.equal(G.leconsFinies(Q, E).at(-1).statut, 'acquis'); assert.equal(G.aFaire(Q, E, 'l').id, 'c');
  const F = G.etatNeuf(); G.acquis(Q, F, 'l', d(0), true); G.reprendre(Q, F, 'l', 'a', d(2)); assert.deepEqual(G.etapes(Q, F, 'l').map(x => [x.id, x.s, x.e]), [['a', 0, 3], ['b', 3, 5], ['c', 5, 8]]);
});

test('leçon finie : la suite commence le lendemain, et la limite de barrés suit le calendrier', () => {
  const it = (id, sem) => ({ id, nom: id, sem }), Q = { ...P, parcours: [{ id: 'l', nom: 'L', depart: 0, items: [it('a', 3), it('b', 2)] }] }, E = G.etatNeuf(), j = '2027-01-13', ph = d => G.phase(Q, E, d).n, av = ph('2027-01-20');
  G.acquis(Q, E, 'l', j); assert.equal(G.actif(Q, E, 'l', j).id, 'a'); assert.equal(G.actif(Q, E, 'l', '2027-01-14').id, 'b'); const b = G.etapes(Q, E, 'l')[1]; assert.equal(G.debutSemaine(Q, b.s), '2027-01-14'); assert.equal(G.debutSemaine(Q, b.e), '2027-01-28');
  assert.equal(G.acquis(Q, E, 'l', j), null); assert.equal(ph('2027-01-20'), av); assert.equal(Math.round(G.decalage(Q, E, 'l') * 7), -11);
  assert.equal(G.normaliser(Q, E, '2027-01-27'), false); assert.equal(G.normaliser(Q, E, '2027-01-28'), true); assert.equal(G.debutSemaine(Q, G.etapes(Q, E, 'l')[1].e), '2027-02-04');
  for (let k = 0; k < 40; k++) { const F = G.etatNeuf(), d = G.plus('2027-01-04', k); G.normaliser(Q, F, d); G.acquis(Q, F, 'l', d); assert.equal(G.actif(Q, F, 'l', d).id, 'a'); assert.equal(G.actif(Q, F, 'l', G.plus(d, 1)).id, 'b'); assert.equal(G.normaliser(Q, F, d), false); }
});
