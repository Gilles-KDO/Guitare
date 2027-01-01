/* Suivi partagé entre les appareils, dans un dépôt GitHub privé. La clé reste sur l'appareil : ni dans les sauvegardes, ni dans l'espace partagé. */
import { lire, ecrire, idb } from './base.js';
import { etatNeuf, verifier } from './programme.js';
import { changes, dater, datesDe, fusionner, pareil, partager, recevoir } from './fusion.js';
const API = 'https://api.github.com/repos/', FICHIER = 'suivi.json', PHOTOS = 'photos.json', v = (k, d) => lire(k, d, '');
/* Le propriétaire se déduit de l'adresse de l'appli : rien de personnel dans le code. */
const DEPOT = (location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : 'essai') + '/guitare-suivi';
const en64 = s => { const o = new TextEncoder().encode(s); let r = ''; for (let i = 0; i < o.length; i += 32768) r += String.fromCharCode(...o.subarray(i, i + 32768)); return btoa(r); };
class Souci extends Error { constructor(type, m) { super(m); this.type = type; } }
async function appel(chemin, o = {}, cle = synchro.cle) {
  let r; try { r = await fetch(API + DEPOT + chemin, { cache: 'no-store', signal: AbortSignal.timeout(30000), ...o, headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + cle, ...o.headers } }); } catch { throw new Souci('reseau', 'Pas de connexion pour l’instant. Ton suivi partira tout seul dès qu’elle revient.'); }
  if (r.status === 401) throw new Souci('cle', 'GitHub ne reconnaît pas cette clé. Elle est peut-être incomplète, ou elle a expiré.');
  return r;
}
const refus = s => s === 403 || s === 404 ? new Souci('cle', 'La clé n’a pas accès à ton espace « guitare-suivi ». Vérifie le dépôt choisi et le droit « Contents : Read and write ».') : new Souci('reseau', 'GitHub ne répond pas bien (' + s + '). Nouvel essai plus tard.');
async function contenu() { const r = await appel('/contents/'); if (r.status === 404) return {}; if (!r.ok) throw refus(r.status); return Object.fromEntries((await r.json()).map(f => [f.name, f.sha])); }
async function ouvrir(sha) { const r = await appel('/git/blobs/' + sha, { headers: { Accept: 'application/vnd.github.raw+json' } }); if (!r.ok) throw refus(r.status); try { return await r.json(); } catch { throw new Souci('fichier', 'Le suivi partagé est illisible. Rien n’a été changé ici.'); } }
/* Renvoie le nouveau numéro du fichier, ou null si l'autre appareil vient d'écrire. */
async function deposer(nom, o, sha) {
  const r = await appel('/contents/' + nom, { method: 'PUT', body: JSON.stringify({ message: nom === FICHIER ? 'Suivi' : 'Photos', content: en64(JSON.stringify(o)), ...(sha ? { sha } : {}) }) });
  if (r.status === 409 || r.status === 422) return null; if (!r.ok) throw refus(r.status); return (await r.json()).content.sha;
}
const local = () => partager({ programme: v('programme', null), etat: { ...etatNeuf(), ...v('etat', {}) }, journal: v('journal', []) });
const controler = o => { if (o?.genre !== 'suivi' || !Array.isArray(o.journal) || !o.etat) throw new Souci('fichier', 'Le suivi partagé est incomplet. Rien n’a été changé ici.'); try { verifier(o.programme); } catch { throw new Souci('fichier', 'Le suivi partagé est incomplet. Rien n’a été changé ici.'); } return o; };
export const synchro = {
  cle: v('cle', ''), etat: '', message: '', quand: v('synchro', null), choix: null, enCours: null,
  /* Branchés par l'appli : avant() enregistre ce qui est à l'écran, libre() dit si l'on peut changer le suivi, apres(neuf) relit tout, dessin() met l'état à jour. */
  avant() {}, libre: () => true, filtrer: p => p, apres() {}, dessin() {},
  async relier(cle) {
    cle = cle.trim(); const r = await appel('', {}, cle); if (!r.ok) throw refus(r.status); const d = await r.json();
    if (!d.private) throw new Souci('cle', 'Cet espace est public : tout le monde verrait ton suivi. Rends le dépôt privé, puis réessaie.');
    this.cle = cle; if (!ecrire('cle', cle, '')) { this.cle = ''; throw new Souci('fichier', 'Le navigateur refuse d’enregistrer la clé.'); }
    await idb.ecrire('commun', undefined).catch(() => {}); return this.faire();
  },
  async delier() { this.cle = this.etat = this.message = ''; this.quand = this.choix = null; ecrire('cle', null, ''); ecrire('synchro', null, ''); ecrire('dates', null, ''); await idb.ecrire('commun', undefined).catch(() => {}); },
  faire(prefere) { return this.enCours ??= this.tour(prefere).finally(() => { this.enCours = null; this.dessin(); }); },
  async tour(prefere) {
    if (!this.cle) return; if (!this.libre()) { this.etat = 'attente'; return; } const cle = this.cle;
    this.etat = 'cours'; this.dessin();
    try {
      for (let n = 0; n < 4; n++) { const r = await this.passe(prefere); if (this.cle !== cle) return; if (r) { if (r === 'fait') { this.etat = 'ok'; this.message = ''; this.quand = Date.now(); ecrire('synchro', this.quand, ''); } else this.etat = r; return; } await new Promise(ok => setTimeout(ok, 800 * (n + 1))); }
      throw new Souci('reseau', 'L’autre appareil écrit en même temps. Nouvel essai plus tard.');
    } catch (e) { if (this.cle !== cle) return; this.etat = e.type || 'fichier'; this.message = e.type ? e.message : 'La synchronisation a échoué. Rien n’a été perdu ici.'; if (!e.type) console.warn(e); }
  },
  /* Dates des changements d'ici, à jour. Appelé à chaque enregistrement espacé, pour garder la bonne heure même hors connexion. */
  async noter() { if (!this.cle) return 0; const c = await idb.lire('commun'); if (!c?.suivi) return 1; const d = dater(c.suivi, local(), v('dates', {})); ecrire('dates', d, ''); return Object.keys(d).length; },
  async passe(prefere) {
    const fichiers = await contenu(), com = await idb.lire('commun'), base = com?.suivi || null, sha = fichiers[FICHIER]; this.avant();
    if (!sha && !v('programme', null)) return 'vide';
    let loin = null; if (sha) loin = sha === com?.sha ? { ...com.suivi, dates: com.dates, n: com.n } : controler(await ouvrir(sha));
    /* GitHub peut montrer un instant une version plus ancienne que la dernière envoyée : on attend la bonne. */
    if (loin && com && (loin.n || 0) < com.n) return null;
    const ici = local();
    /* Première liaison d'un appareil qui a déjà un suivi : c'est à l'utilisateur de dire lequel garder. Les séances des deux sont réunies. */
    if (loin && !base && ici.programme && !prefere) { const a = { ...loin }; delete a.dates; delete a.n; delete a.genre; delete a.format; if (!pareil(a, ici)) { this.choix = { ici: ici.journal.length, la: loin.journal.length }; return 'choix'; } }
    this.choix = null;
    const dates = base ? dater(base, ici, v('dates', {})) : {}, distant = loin && { programme: loin.programme, etat: loin.etat, journal: loin.journal };
    const commun = !loin ? ici : !ici.programme ? distant : fusionner(base, ici, distant, { ici: dates, la: loin.dates, prefere }); try { verifier(commun.programme); } catch { throw new Souci('fichier', 'Les deux suivis ne s’accordent pas. Rien n’a été changé.'); }
    let n = loin?.n || 0, num = sha, dd = loin?.dates || {};
    const envois = loin ? changes(distant, commun).map(x => x[0]) : [];
    if (!loin || envois.length) { dd = datesDe(dd, dates, envois); num = await deposer(FICHIER, { format: 1, genre: 'suivi', n: ++n, dates: dd, ...commun }, sha); if (!num) return null; }
    if (!this.cle) return 'fait';
    /* Ce qui a changé ici pendant l'échange est gardé, et partira au tour suivant. */
    this.avant(); const tard = local(), fin = pareil(tard, ici) ? commun : fusionner(ici, tard, commun, { prefere: 'ici' }), neuf = !ici.programme && !tard.programme, change = !pareil(fin, tard);
    if (change && !this.libre()) return 'attente';
    if (change) { const e = { programme: v('programme', null), etat: v('etat', null), journal: v('journal', null) }, o = recevoir(fin, e.etat); if (!['programme', 'etat', 'journal'].every(k => ecrire(k, o[k], ''))) { for (const k in e) ecrire(k, e[k], ''); throw new Souci('fichier', 'Le navigateur refuse d’enregistrer le suivi partagé.'); } }
    await idb.ecrire('commun', { sha: num, n, dates: dd, suivi: commun }); ecrire('dates', dater(commun, fin, {}), ''); if (change) this.apres(neuf);
    await this.photos(fichiers[PHOTOS], com?.photos); return 'fait';
  },
  /* Photos du programme : envoyées une fois, reprises quand elles changent. */
  async photos(sha, connu) {
    const ici = await idb.lire('photos') || {}, a = Object.keys(ici).length > 0, e = a ? JSON.stringify(ici).length : 0, memo = async s => { const c = await idb.lire('commun'); if (c) await idb.ecrire('commun', { ...c, photos: s }); };
    if (sha && sha !== connu?.sha && (!a || connu && connu.e === e)) { const p = this.filtrer(await ouvrir(sha)); await idb.ecrire('photos', p); await memo({ sha, e: JSON.stringify(p).length }); this.apresPhotos?.(p); }
    else if (a && (!sha || connu && connu.e !== e)) { const s = await deposer(PHOTOS, ici, sha); if (s) await memo({ sha: s, e }); } else await memo(sha ? { sha, e } : connu);
  },
};
