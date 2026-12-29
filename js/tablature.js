/* Tablatures : Guitar Pro (alphaTab, avec son et curseur) et PDF (pdf.js, qui défile). Les deux moteurs ne se chargent qu'à la première ouverture. */
const V = new URL('../vendor/', import.meta.url).href;
export const GENRES = [['gp', 'Guitar Pro'], ['jam', 'PDF, chanson'], ['lecon', 'PDF, leçon'], ['paroles', 'Paroles']];
export const genre = f => /^gp/.test(f.ext) ? 'gp' : f.ext !== 'pdf' ? null : /jam\s*along/i.test(f.nom) ? 'jam' : /paroles/i.test(f.nom) ? 'paroles' : 'lecon';

/* Parties d'un fichier Guitar Pro. Le jam along va jusqu'à la fin : ses couplets et refrains en font partie. */
export function parties(barres) {
  const l = barres.filter(b => b.nom).map(b => ({ nom: b.nom.trim(), de: b.i })), n = barres.length, jam = l.findIndex(s => /jam\s*along/i.test(s.nom));
  return l.map((s, k) => ({ ...s, a: k === jam ? n - 1 : (l[k + 1]?.de ?? n) - 1 })).filter(s => s.nom.length > 3 || s.a > s.de);
}
/* La partie à ouvrir : le jam pour jouer la chanson, sinon celle qui ressemble le plus à la partie de leçon en cours. */
export function choisirPartie(l, contexte, partie = '') {
  const jam = l.findIndex(s => /jam\s*along/i.test(s.nom)); if (contexte === 'jam' || /jam/i.test(partie)) return jam;
  const mots = partie.toLowerCase().match(/[a-zà-ÿ]{4,}/g) || [], num = partie.match(/\d/)?.[0], c = l.map((s, i) => [i, s.nom.toLowerCase()]).filter(([, t]) => mots.some(m => m !== 'partie' && t.includes(m)));
  return (c.find(([, t]) => num && t.includes(num)) || c[0])?.[0] ?? (l.length ? 0 : -1);
}

export const gp = {
  type: 'gp', api: null, cle: null, hote: null, pret: false, joue: false, liste: [], partie: -1, choisi: false, tempo: 0, bpm: 0, erreur: '', auBouger: null, chargement: 0,
  async installer(h, cle, fichier, o) {
    this.fermer(); this.hote = h; this.cle = cle; const moi = this._n = (this._n || 0) + 1, ici = () => this._n === moi && this.cle === cle;
    try {
      const [at, oct] = await Promise.all([import('../vendor/alphatab/alphaTab.min.mjs'), fichier().then(f => f.arrayBuffer())]); if (!ici()) return;
      const place = document.createElement('div'); h.replaceChildren(place); h.scrollTop = 0;
      const api = this.api = new at.AlphaTabApi(place, {
        core: { fontDirectory: V + 'alphatab/font/' }, display: { scale: o.zoom || 1, layoutMode: 'page' },
        player: { playerMode: 'enabledSynthesizer', soundFont: V + 'alphatab/soundfont/default.sf3', scrollElement: h, scrollMode: 'continuous', scrollOffsetY: -30 },
      });
      api.error.on(e => { if (!ici() || this.pret) return; console.warn(e); this.erreur = 'Ce fichier Guitar Pro ne s’ouvre pas.'; this.auBouger?.(); });
      api.scoreLoaded.on(s => { if (!ici()) return; this.score = s; this.tempo = Math.round(s.tempo); this.liste = parties(s.masterBars.map((m, i) => ({ i, nom: m.section && (m.section.text || m.section.marker) }))); this.partie = choisirPartie(this.liste, o.contexte, o.partie); this.bpm = o.bpm || this.tempo; });
      api.playerReady.on(() => { if (!ici() || this.pret) return; this.pret = true; this.regler(o); this.aller(this.partie); this.auBouger?.(); });
      api.soundFontLoad.on(e => { if (ici()) { const p = e.total ? Math.round(e.loaded / e.total * 100) : 0; if (p !== this.chargement) { this.chargement = p; this.auBouger?.(); } } });
      api.playerStateChanged.on(e => { if (!ici()) return; const j = e.state === 1; if (j !== this.joue) { this.joue = j; this.auBouger?.(); } });
      /* Un clic place le curseur, un glissé choisit des mesures : c'est alors ce passage qui joue. */
      api.playbackRangeChanged.on(e => { if (!ici()) return; const r = e.playbackRange, c = !!r && !!this._r && (r.startTick !== this._r[0] || r.endTick !== this._r[1]); h.classList.toggle('choisi', c); if (c !== this.choisi) { this.choisi = c; this.auBouger?.(); } });
      api.load(new Uint8Array(oct));
    } catch (e) { if (ici()) { console.warn(e); this.erreur = 'La tablature ne s’ouvre pas. Le fichier est peut-être abîmé ou déplacé.'; this.auBouger?.(); } }
  },
  regler(o) {
    const a = this.api; if (!a) return; if (o.bpm) this.bpm = o.bpm;
    a.playbackSpeed = this.bpm / (this.tempo || this.bpm); a.isLooping = !!o.boucle; a.countInVolume = o.decompte ? 1 : 0; a.metronomeVolume = o.metro ? .8 : 0;
    if (this.score) a.changeTrackVolume(this.score.tracks, o.son === false ? 0 : 1);
    if (o.zoom && a.settings.display.scale !== o.zoom) { a.settings.display.scale = o.zoom; a.updateSettings(); a.render(); }
  },
  bornes(i) { const c = this.api?.tickCache, s = this.liste[i], m = this.score?.masterBars; if (!c || !m) return null; const f = c.masterBars; if (!s) return [0, f.at(-1).end]; const de = c.getMasterBarStart(m[s.de]), fin = f.filter(x => x.masterBar.index >= s.de && x.masterBar.index <= s.a).at(-1); return [de, fin.end]; },
  aller(i) { this.partie = i; const b = this.bornes(i); if (!b) return; this._r = b; this.api.playbackRange = i < 0 ? null : { startTick: b[0], endTick: b[1] }; this.api.tickPosition = b[0]; this.choisi = false; this.hote.classList.remove('choisi'); setTimeout(() => this.api?.scrollToCursor(), 60); },
  debut() { const r = this.api?.playbackRange; if (this.api) { this.api.tickPosition = r ? r.startTick : 0; setTimeout(() => this.api?.scrollToCursor(), 60); } },
  lire() { if (this.pret) this.api.playPause(); },
  pause() { if (this.joue) this.api.pause(); },
  fermer() { this._n = (this._n || 0) + 1; try { this.api?.destroy(); } catch {} this.hote?.replaceChildren(); Object.assign(this, { api: null, cle: null, hote: null, score: null, pret: false, joue: false, liste: [], partie: -1, choisi: false, erreur: '', chargement: 0 }); },
};

export const pdf = {
  type: 'pdf', cle: null, hote: null, doc: null, pret: false, joue: false, erreur: '', auBouger: null, p: 0, duree: 180, marques: [0, 1], zoom: 1,
  async installer(h, cle, fichier, o) {
    this.fermer(); this.hote = h; this.cle = cle; const moi = this._n = (this._n || 0) + 1, ici = () => this._n === moi && this.cle === cle;
    this.regler(o); this.p = this.marques[0];
    try {
      const [lib, oct] = await Promise.all([import('../vendor/pdfjs/pdf.min.mjs'), fichier().then(f => f.arrayBuffer())]); if (!ici()) return;
      lib.GlobalWorkerOptions.workerSrc = V + 'pdfjs/pdf.worker.min.mjs';
      const d = await lib.getDocument({ data: new Uint8Array(oct), standardFontDataUrl: V + 'pdfjs/standard_fonts/', wasmUrl: V + 'pdfjs/wasm/' }).promise; if (!ici()) { d.destroy(); return; }
      this.doc = d; this.pages = await Promise.all([...Array(d.numPages)].map((_, i) => d.getPage(i + 1))); if (!ici()) return;
      this.pret = true; this._ro = new ResizeObserver(() => { clearTimeout(this._rt); this._rt = setTimeout(() => ici() && this.peindre(), 150); }); this._ro.observe(h); this.peindre(); this.auBouger?.();
    } catch (e) { if (ici()) { console.warn(e); this.erreur = 'La tablature ne s’ouvre pas. Le fichier est peut-être abîmé ou déplacé.'; this.auBouger?.(); } }
  },
  async peindre() {
    const h = this.hote, larg = Math.round(Math.min(h.clientWidth - 24, 1000) * this.zoom); if (!this.pages || larg < 50 || larg === this._larg) return; this._larg = larg;
    const t = this._t = (this._t || 0) + 1, dpr = Math.min(2, devicePixelRatio || 1), l = document.createElement('div'); l.className = 'pages';
    const toiles = this.pages.map(p => { const v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: larg / v0.width * dpr }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; c.style.width = larg + 'px'; l.append(c); return [p, v, c]; });
    const r = document.createElement('i'); r.className = 'repere'; l.append(r); h.replaceChildren(l); this.placer();
    for (const [p, v, c] of toiles) { if (this._t !== t) return; await p.render({ canvas: c, viewport: v }).promise.catch(() => {}); }
  },
  get total() { return this.hote?.firstChild?.offsetHeight || 1; },
  /* p = place dans le document, de 0 à 1. Le repère reste au tiers de l'écran pendant que la page monte. */
  placer() { const h = this.hote; if (!h) return; const y = this.p * this.total; h.scrollTop = this._s = Math.max(0, Math.min(h.scrollHeight - h.clientHeight, y - h.clientHeight * .33)); const r = h.querySelector('.repere'); if (r) r.style.top = y + 'px'; },
  relire() { const h = this.hote; this.p = Math.max(0, Math.min(1, (h.scrollTop + (h.scrollTop < 2 ? 0 : h.clientHeight * .33)) / this.total)); },
  regler(o) { this.duree = o.duree || 180; this.marques = o.marques || [0, 1]; if (o.zoom && o.zoom !== this.zoom) { this.zoom = o.zoom; if (this.pret) this.peindre(); } this.boucle = o.boucle; },
  lire() { if (this.joue) return this.pause(); if (!this.pret) return; if (Math.abs(this.hote.scrollTop - this._s) > 4) this.relire(); if (this.p < this.marques[0] - .001 || this.p >= this.marques[1] - .002) this.p = this.marques[0]; this.joue = true; this._h = performance.now(); this.auBouger?.(); requestAnimationFrame(() => this.pas()); },
  pas() {
    if (!this.joue) return; const n = performance.now(), dt = Math.min(500, n - this._h) / 1000, [a, b] = this.marques; this._h = n;
    if (Math.abs(this.hote.scrollTop - this._s) > 4) this.relire(); else this.p += dt / this.duree * (b - a);
    if (this.p >= b) { if (this.boucle) this.p = a; else { this.p = b; this.placer(); return this.pause(); } }
    this.placer(); requestAnimationFrame(() => this.pas());
  },
  debut() { this.p = this.marques[0]; this.placer(); },
  pause() { if (this.joue) { this.joue = false; this.auBouger?.(); } },
  fermer() { this._n = (this._n || 0) + 1; this._ro?.disconnect(); this.joue = false; try { this.doc?.destroy(); } catch {} this.hote?.replaceChildren(); Object.assign(this, { cle: null, hote: null, doc: null, pages: null, pret: false, erreur: '', _larg: 0 }); },
};
