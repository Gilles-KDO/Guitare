import test from 'node:test'; import assert from 'node:assert/strict';
import { changes, dater, datesDe, fusionner, pareil, partager, recevoir } from '../js/fusion.js';
const c = o => JSON.parse(JSON.stringify(o)), S = '\u001f';
const B = { programme: { nom: 'T1', debut: '2027-01-04', seances: { a: { blocs: [{ t: 'x' }] } }, parcours: [{ id: 'one', items: [{ id: 'i1' }] }] }, etat: { items: {}, tempos: { a: 60 }, chansons: {}, boucles: [{ id: 'b1', a: 1 }], perso: [], extras: [], parties: {}, tabs: {} }, journal: [{ id: 's1', min: 10 }] };
const unis = (i, l, di = {}, dl = {}) => fusionner(B, i, l, { ici: di, la: dl });
test('séances jouées des deux côtés : toutes gardées', () => {
  const i = c(B), l = c(B); i.journal.push({ id: 's2' }); l.journal.push({ id: 's3' }); assert.deepEqual(unis(i, l).journal.map(x => x.id), ['s1', 's2', 's3']);
});
test('séance supprimée d’un côté : elle disparaît partout, les nouvelles restent', () => {
  const i = c(B), l = c(B); i.journal = []; l.journal.push({ id: 's3' }); assert.deepEqual(unis(i, l).journal.map(x => x.id), ['s3']);
});
test('réglages différents : les deux changements passent ; le même : le dernier gagne', () => {
  const i = c(B), l = c(B); i.etat.tempos = { a: 70, b: 80 }; l.etat.tempos = { a: 65, c: 90 }; const k = ['etat', 'tempos', 'a'].join(S);
  assert.deepEqual(unis(i, l, dater(B, i, {}, 200), { [k]: 100 }).etat.tempos, { a: 70, b: 80, c: 90 }); assert.equal(unis(i, l, dater(B, i, {}, 50), { [k]: 100 }).etat.tempos.a, 65);
});
test('leçon acquise d’un côté, prolongée toute seule de l’autre : elle reste acquise', () => {
  const i = c(B), l = c(B); i.etat.items.i1 = { sem: 3 }; l.etat.items.i1 = { sem: 2, fait: true }; assert.equal(unis(i, l, dater(B, i, {}, 9e9)).etat.items.i1.fait, true); assert.equal(fusionner(B, l, i, { la: { [['etat', 'items', 'i1'].join(S)]: 9e9 } }).etat.items.i1.fait, true);
});
test('passage modifié d’un côté, supprimé de l’autre : il est gardé', () => { const i = c(B), l = c(B); i.etat.boucles = []; l.etat.boucles[0].a = 5; assert.equal(unis(i, l).etat.boucles[0].a, 5); });
test('nouveau trimestre : il remplace l’ancien d’un bloc', () => {
  const i = c(B), l = c(B); i.programme = { nom: 'T2', debut: '2027-04-05', seances: { z: {} }, parcours: [{ id: 'deux', items: [] }] }; l.etat.tempos.a = 75; const r = unis(i, l, dater(B, i)); assert.deepEqual(r.programme, i.programme); assert.equal(r.etat.tempos.a, 75);
  l.programme.seances.a.blocs[0].t = 'y'; assert.deepEqual(unis(i, l, dater(B, i)).programme, i.programme); assert.deepEqual(unis(l, i, {}, { programme: 5 }).programme, i.programme);
});
test('même résultat dans les deux sens, et rien à refaire ensuite', () => {
  const i = c(B), l = c(B); i.etat.tempos.a = 1; l.etat.tempos.a = 2; i.etat.perso.push({ id: 'p1' }); l.etat.extras = ['b1']; const di = dater(B, i, {}, 10), dl = datesDe({}, dater(B, l, {}, 20), changes(B, l).map(x => x[0])), r = unis(i, l, di, dl), q = fusionner(B, l, i, { ici: dater(B, l, {}, 20), la: datesDe({}, di, Object.keys(di)) });
  assert.ok(pareil(r, q)); assert.ok(pareil(fusionner(r, r, r), r)); assert.equal(changes(r, q).length, 0);
});
test('sans version commune, le choix de départ tranche', () => { const i = c(B), l = c(B); i.etat.tempos.a = 1; l.etat.tempos.a = 2; i.journal = [{ id: 'x' }]; for (const [p, n] of [['ici', 1], ['la', 2]]) { const r = fusionner(null, i, l, { prefere: p }); assert.equal(r.etat.tempos.a, n); assert.equal(r.journal.length, 2); } });
test('les calages de pistes ne quittent pas l’appareil', () => { const e = c(B); e.etat.tabs = { m: { cale: { f: 1 }, bpm: 80 }, n: { cale: { g: 1 } } }; const p = partager(e); assert.deepEqual(p.etat.tabs, { m: { bpm: 80 } }); assert.deepEqual(recevoir(p, e.etat).etat.tabs, e.etat.tabs); });
