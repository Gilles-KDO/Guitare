/* Dossier de fichiers de l'utilisateur : lecture seule, jamais envoyé ailleurs. */
import { idb } from './base.js';
const MOTIF = /^([A-Z]+_?[A-Z]?\d{3})\s*-\s*(.+?)(?:\s*-\s*(\d+)\s*bpm)?(?:\s*\(\d+\))?\.(mp3|m4a|wav|pdf|gpx?|gp[3457])$/i;
export const normal = n => n.normalize('NFC').replace(/\s*\(\d+\)(?=\.\w+$)/, '').replace(/[’`]/g, "'").toLowerCase().trim();
/* « PEL_C109 - Titre - 72bpm.mp3 » donne le code, le titre et le tempo. */
/* Un nom écrit comme dans une adresse : sans accents, apostrophes ni ponctuation. */
export const adresse = n => n.normalize('NFD').replace(/[\u0300-\u036f'’`]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/* Artiste lu dans l'adresse d'une leçon, « titre-artiste-code ». Vide dès que le titre ne correspond pas exactement, ou que la suite ne ressemble pas à un nom. */
export function artisteDe(url, titre) {
  let p; try { p = decodeURIComponent(new URL(url).pathname).split('/').filter(Boolean).at(-1) || ''; } catch { return ''; }
  const l = adresse(p).replace(/-[0-9a-f]{3}$/, '').split('-'), t = adresse(titre).replace(/-/g, ''); let n = 0, d = ''; while (n < l.length && d.length < t.length) d += l[n++];
  const a = l.slice(n); if (!t || d !== t || !a.length || a.length > 6 || a.some(m => /^(parties?|part|niveau|semaine|solo|intro|cours|lecon|jam|version|rythmique|acoustique|electrique|couplet|refrain|cover|live|de|du|des)$/.test(m))) return '';
  return a.map(m => /\d/.test(m) ? m.toUpperCase() : m[0].toUpperCase() + m.slice(1)).join(' ');
}
export function analyser(nom) {
  const m = nom.normalize('NFC').match(MOTIF);
  return { nom, ext: nom.split('.').pop().toLowerCase(), ...(m ? { code: m[1].toUpperCase(), titre: m[2], bpm: m[3] ? +m[3] : null } : {}) };
}
export const dossier = {
  etat: 'aucun', nom: '', liste: [], _h: null, possible: 'showDirectoryPicker' in globalThis,
  async retrouver() {
    if (!this.possible || !(this._h = await idb.lire('dossier'))) return;
    this.nom = this._h.name;
    try { (await this._h.queryPermission({ mode: 'read' })) === 'granted' ? await this.relire() : this.etat = 'permission'; } catch { this.etat = 'perdu'; }
  },
  async choisir() {
    const h = await showDirectoryPicker({ id: 'guitare', mode: 'read' });
    this._h = h; this.nom = h.name; await idb.ecrire('dossier', h).catch(() => {}); await this.relire();
  },
  async autoriser() {
    if (!this._h) return;
    if ((await this._h.requestPermission({ mode: 'read' })) === 'granted') await this.relire();
  },
  async relire() {
    if (!this._h) return;
    const l = [];
    const lireDossier = async (d, n) => { for await (const e of d.values()) { if (e.name.startsWith('.')) continue; if (e.kind === 'file') l.push({ ...analyser(e.name), h: e }); else if (n < 3) await lireDossier(e, n + 1); } };
    try { await lireDossier(this._h, 0); this.liste = l; this.etat = 'ok'; }
    catch (e) { this.liste = []; this.etat = e.name === 'NotAllowedError' ? 'permission' : 'perdu'; }
  },
  /* Safari et Firefox : fichiers choisis à la main, à refaire à chaque ouverture. */
  recevoir(files) { this.liste = [...files].filter(f => !f.name.startsWith('.')).map(f => ({ ...analyser(f.name), f })); this.nom = files[0]?.webkitRelativePath?.split('/')[0] || 'ta sélection'; this.etat = this.liste.length ? 'ok' : 'aucun'; },
  /* Tablatures, PDF et fiches d'une leçon, reconnus par le code au début du nom ou rattachés à la main. */
  docs(code, noms = []) { return this.liste.filter(x => /^(pdf|gp\w?)$/.test(x.ext) && (code && x.code === code || noms.includes(x.nom))); },
  /* Fichiers sans code qui portent le nom de l'artiste, et celui du morceau ou aucun autre mot : « 1U2.gp », « U2 - One (backing track).mp3 ». */
  autour(artiste, titre) {
    const mots = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean), a = mots(artiste || ''), t = mots(titre || ''); if (!a.length) return [];
    return this.liste.filter(f => { if (f.code) return false; const m = mots(f.nom.replace(/\.\w+$/, '')), i = m.findIndex((_, k) => a.every((w, z) => (z ? m[k + z] : m[k + z]?.replace(/^\d+(?=[a-z])/, '')) === w || m[k + z] === w)); if (i < 0) return false; const r = m.filter((_, k) => k < i || k >= i + a.length); return t.length && t.every(w => r.includes(w)) || !r.some(w => /^[a-z]{3,}$/.test(w)); });
  },
  /* Leçons du dossier, une par code : « Titre », 2 pistes, 4 tablatures. pris : codes déjà connus. */
  lecons(pris) {
    const m = new Map(); for (const f of this.liste) if (f.code && !pris.has(f.code)) m.set(f.code, [...m.get(f.code) || [], f]);
    return [...m].map(([code, l]) => { const s = l.filter(f => /^(mp3|m4a|wav)$/.test(f.ext)), n = l.map(f => f.titre.replace(/^(jam along|fiches? [^-]+?)\s*-\s*/i, '').trim()).sort((a, b) => a.length - b.length)[0]; return { code, nom: n, pistes: s.length, docs: l.length - s.length }; });
  },
  pistes() { return this.liste.filter(x => /^(mp3|m4a|wav)$/.test(x.ext)); },
  /* p = {f: nom attendu, bpm}. L'association faite à la main passe avant. */
  trouver(p, assoc = {}) { const n = normal(assoc[p.f] || p.f); return this.liste.find(x => normal(x.nom) === n) || null; },
  async fichier(x) { return x.f || x.h.getFile(); },
};
