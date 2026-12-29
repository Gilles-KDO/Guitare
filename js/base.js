/* Petits outils communs : échappement, stockage, dessin de l'écran. */
export const $ = s => document.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clone = o => JSON.parse(JSON.stringify(o));
/* Seules les adresses web sont acceptées dans les liens venus d'un fichier. */
export const lien = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
export const mmss = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
/* Position fine dans une vidéo ou une piste : 5:45,2 */
export const pos = s => { const d = Math.round(Math.max(0, s) * 10); return Math.floor(d / 600) + ':' + String(Math.floor(d % 600 / 10)).padStart(2, '0') + (d % 10 ? ',' + d % 10 : ''); };
export const lirePos = t => { const m = String(t).trim().replace(',', '.').match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/); return m ? (+m[1] || 0) * 60 + +m[2] : null; };
export const pluriel = (n, m) => n + ' ' + m + (n > 1 ? 's' : '');

/* Deux espaces séparés : le vrai suivi (« ») et le mode essai (« essai. »). Rien ne passe de l'un à l'autre tout seul. */
let espace = '';
export const choisirEspace = essai => { espace = essai ? 'essai.' : ''; };
export const lire = (k, d, e = espace) => { try { return JSON.parse(localStorage.getItem('guitare.' + e + k)) ?? d; } catch { return d; } };
export const ecrire = (k, v, e = espace) => { try { v == null ? localStorage.removeItem('guitare.' + e + k) : localStorage.setItem('guitare.' + e + k, JSON.stringify(v)); return true; } catch { return false; } };

/* IndexedDB : photos et accès au dossier, trop gros ou trop particuliers pour localStorage. */
let base;
const ouvrir = () => base ??= new Promise((ok, non) => {
  const r = indexedDB.open('guitare', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('v');
  r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error);
});
const tx = async (mode, f) => { const b = await ouvrir(); return new Promise((ok, non) => { const t = b.transaction('v', mode), r = f(t.objectStore('v')); t.oncomplete = () => ok(r.result); t.onerror = () => non(t.error); }); };
export const idb = {
  lire: k => tx('readonly', s => s.get(k)).catch(() => undefined),
  ecrire: (k, v) => tx('readwrite', s => v === undefined ? s.delete(k) : s.put(v, k)),
};

/* Met à jour l'écran sans recréer ce qui n'a pas changé : la vidéo continue de jouer et la saisie en cours est gardée. */
export function dessiner(cible, html) {
  const t = document.createElement('template'); t.innerHTML = html;
  fondre(cible, t.content);
}
const cle = n => n.nodeType === 1 ? n.id || n.dataset.cle || '' : '';
function fondre(vieux, neuf) {
  let v = vieux.firstChild;
  for (const n of [...neuf.childNodes]) {
    const k = cle(n);
    if (k && v && cle(v) !== k) { let x = v; while (x && cle(x) !== k) x = x.nextSibling; if (x) while (v !== x) { const s = v.nextSibling; v.remove(); v = s; } }
    if (v && v.nodeType === n.nodeType && v.nodeName === n.nodeName && cle(v) === k) {
      if (n.nodeType !== 1) { if (v.nodeValue !== n.nodeValue) v.nodeValue = n.nodeValue; }
      else if (!v.hasAttribute('data-fige')) {
        for (const a of [...v.attributes]) if (!n.hasAttribute(a.name) && !(a.name === 'open' && v.nodeName === 'DETAILS')) v.removeAttribute(a.name);
        for (const a of n.attributes) if (v.getAttribute(a.name) !== a.value) v.setAttribute(a.name, a.value);
        const actif = v === document.activeElement;
        if (v.nodeName === 'INPUT') { if (v.type === 'checkbox') v.checked = n.checked; else if (!actif && v.type !== 'file' && v.value !== n.value) v.value = n.value; }
        else if (v.nodeName === 'TEXTAREA') { if (!actif && v.value !== n.value) v.value = n.value; }
        else fondre(v, n);
        if (v.nodeName === 'SELECT' && !actif && v.value !== n.value) v.value = n.value;
      }
      v = v.nextSibling;
    } else vieux.insertBefore(n, v);
  }
  while (v) { const s = v.nextSibling; v.remove(); v = s; }
}
