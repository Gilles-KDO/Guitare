/* Lecteurs : piste audio et vidéo YouTube, avec boucle entre deux points et vitesse. */
import { $ } from './base.js';

export const audio = {
  el: null, cle: null, a: 0, b: null, boucle: false, tours: 0, auTour: null, auBouger: null, _url: null,
  async charger(cle, fichier) {
    if (this.cle === cle) return;
    this.fermer(); this.cle = cle;
    this._url = URL.createObjectURL(fichier);
    const e = this.el = new Audio(this._url); e.preservesPitch = true; e.webkitPreservesPitch = true;
    e.addEventListener('ended', () => { if (this.boucle) { e.currentTime = this.a; e.play(); this.tour(); } else this.auBouger?.(); });
    e.addEventListener('play', () => this.suivre()); e.addEventListener('pause', () => this.auBouger?.());
    await new Promise((ok, non) => { e.addEventListener('loadedmetadata', ok, { once: true }); e.addEventListener('error', () => non(new Error('illisible')), { once: true }); }).catch(x => { this.fermer(); throw x; });
  },
  tour() { this.tours++; this.auTour?.(this.tours); },
  suivre() {
    const e = this.el; if (!e || e.paused) return;
    if (this.boucle && this.b != null && e.currentTime >= this.b) { e.currentTime = this.a; this.tour(); }
    this.auBouger?.(); setTimeout(() => this.suivre(), 40);
  },
  get joue() { return !!this.el && !this.el.paused; },
  get t() { return this.el?.currentTime || 0; }, get duree() { return this.el?.duration || 0; },
  vitesse(v) { if (this.el) this.el.playbackRate = Math.max(.25, Math.min(2, v)); },
  jouer() { if (!this.el) return; if (this.boucle && (this.t < this.a || this.b != null && this.t >= this.b)) this.el.currentTime = this.a; return this.el.play(); },
  pause() { this.el?.pause(); },
  aller(t) { if (this.el) { this.el.currentTime = Math.max(0, Math.min(this.duree, t)); this.auBouger?.(); } },
  fermer() { this.el?.pause(); if (this._url) URL.revokeObjectURL(this._url); Object.assign(this, { el: null, cle: null, _url: null, a: 0, b: null, boucle: false, tours: 0 }); },
};

/* 250 hauteurs entre 0 et 1, du début à la fin de la piste. */
export async function onde(f, n = 250) {
  const d = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(await f.arrayBuffer()), x = d.getChannelData(0), p = Math.floor(x.length / n), l = [...Array(n)].map((_, i) => { let s = 0; for (let k = i * p; k < (i + 1) * p; k += 4) s += x[k] * x[k]; return Math.sqrt(s / (p / 4)); }), m = Math.max(...l) || 1;
  return l.map(v => Math.sqrt(v / m));
}
export const idYT = u => { const m = String(u).match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/) || String(u).match(/^([\w-]{11})$/); return m ? m[1] : null; };
let api;
const chargerAPI = () => api ??= new Promise((ok, non) => {
  if (window.YT?.Player) return ok();
  window.onYouTubeIframeAPIReady = ok;
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { api = null; non(new Error('YouTube injoignable')); }; document.head.append(s);
});
const ERR = { 2: 'L’adresse de la vidéo n’est pas valable.', 5: 'La vidéo ne peut pas être lue ici.', 100: 'La vidéo est introuvable ou privée.', 101: 'L’auteur refuse la lecture hors de YouTube.', 150: 'L’auteur refuse la lecture hors de YouTube.', 153: 'YouTube refuse la lecture depuis cette page.' };
export const video = {
  p: null, id: null, hote: null, pret: false, a: 0, b: null, boucle: true, v: 1, erreur: '', auBouger: null, _id: null, vitesses: [.5, .75, 1],
  /* L'emplacement #yt est figé : il n'est jamais redessiné tant qu'il reste à l'écran. */
  /* qui : le passage demandé. Un autre passage de la même vidéo la remet en place, à l'arrêt. */
  async installer(id, a, b, v, qui) {
    const h = $('#yt'); if (!h) return; const autre = this.qui !== qui; this.qui = qui;
    this.a = a; this.b = b; this.v = v;
    if (this.hote === h && this.id === id) { if (this.pret) { this.p.setPlaybackRate(v); if (autre) { this.p.pauseVideo(); this.p.seekTo(a, true); } } return; }
    this.fermer(); this.hote = h; this.id = id; this.erreur = '';
    const place = document.createElement('div'); h.replaceChildren(place);
    try { await chargerAPI(); } catch (e) { if (this.hote === h) { this.erreur = 'YouTube est injoignable. Vérifie ta connexion.'; this.hote = null; this.auBouger?.(); } return; }
    if (this.hote !== h || this.id !== id) return;
    this.p = new YT.Player(place, { videoId: id, host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%', playerVars: { start: Math.floor(a), playsinline: 1, rel: 0, origin: location.origin },
      events: { onReady: () => { if (this.hote !== h || this.id !== id) return; this.pret = true; const l = this.p.getAvailablePlaybackRates?.(); if (l?.length) this.vitesses = l.filter(x => x >= .25 && x <= 1.5); this.p.setPlaybackRate(this.v); if (this.vite) { this.vite = false; this.lancer(); } this.auBouger?.(); },
        onStateChange: e => { if (this.hote !== h || !this.p) return; clearInterval(this._id); if (e.data === 1) { this.p.setPlaybackRate(this.v); this._id = setInterval(() => this.suivre(), 100); } if (e.data === 0 && this.boucle) this.jouer(); this.auBouger?.(); },
        onError: e => { if (this.hote !== h) return; this.erreur = ERR[e.data] || 'La vidéo ne peut pas être lue ici.'; this.auBouger?.(); } } });
  },
  suivre() { if (this.boucle && this.b != null && this.t >= this.b) this.p.seekTo(this.a, true); },
  get t() { return this.pret ? this.p.getCurrentTime() || 0 : 0; },
  get joue() { return this.pret && [1, 3].includes(this.p.getPlayerState()); },
  jouer() { if (!this.pret) return; if (this.boucle && (this.t < this.a - .3 || this.b != null && this.t >= this.b)) this.p.seekTo(this.a, true); this.p.playVideo(); },
  /* Du début du passage, dès que la vidéo est prête. */
  lancer() { if (!this.pret) { this.vite = true; return; } this.p.seekTo(this.a, true); this.p.playVideo(); },
  pause() { if (this.pret) this.p.pauseVideo(); },
  aller(t) { if (this.pret) this.p.seekTo(t, true); },
  fermer() { clearInterval(this._id); try { this.p?.destroy(); } catch {} Object.assign(this, { p: null, id: null, hote: null, pret: false, vite: false }); },
};
