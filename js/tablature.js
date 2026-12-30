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

/* Piste MP3 qui accompagne une tablature. */
class Piste {
  async charger(f) { this.url = URL.createObjectURL(f); const e = this.el = new Audio(this.url); e.preservesPitch = true; await new Promise((ok, non) => { e.addEventListener('loadedmetadata', ok, { once: true }); e.addEventListener('error', () => non(new Error('piste illisible')), { once: true }); }); return this; }
  get joue() { return !this.el.paused; }
  fermer() { this.el?.pause(); if (this.url) URL.revokeObjectURL(this.url); this.el = this.url = null; }
}
/* Instant de chaque mesure du jam dans la piste. Calculé une fois par fichier, puis gardé. */
async function calage(at, score, settings, fichier, bpm, visee) {
  const m = new at.midi.MidiFile(), g = new at.midi.MidiFileGenerator(score, settings, new at.midi.AlphaSynthMidiFileHandler(m)); g.generate();
  const l = barresJam(score, g.tickLookup), t0 = l[0].start, notes = m.events.filter(e => e.type === 0x90 && e.tick >= t0).map(e => [(e.tick - t0) / 960, e.noteKey, 1]);
  const oct = await fichier.arrayBuffer(), d = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(oct), x = Float32Array.from(d.getChannelData(0)); if (d.numberOfChannels > 1) { const y = d.getChannelData(1); for (let i = 0; i < x.length; i++) x[i] = (x[i] + y[i]) / 2; }
  const w = new Worker(new URL('./caler.js', import.meta.url), { type: 'module' });
  try { return await new Promise((ok, non) => { w.onmessage = e => e.data.erreur ? non(new Error(e.data.erreur)) : ok(e.data); w.onerror = () => non(new Error('calage')); w.postMessage([x, notes, l.map(b => (b.start - t0) / 960), (l.at(-1).end - t0) / 960, bpm, visee], [x.buffer]); }); } finally { w.terminate(); }
}
/* Piste sans tempo dans son nom : on le mesure, on la cale sur la partition, et l'on garde les mesures jouées avec leurs parties. */
export async function preparer(doc, son, visee) {
  const at = await import('../vendor/alphatab/alphaTab.min.mjs'), settings = new at.Settings(), score = at.importer.ScoreLoader.loadScoreFromBytes(new Uint8Array(await doc.arrayBuffer()), settings);
  const m = new at.midi.MidiFile(), g = new at.midi.MidiFileGenerator(score, settings, new at.midi.AlphaSynthMidiFileHandler(m)); g.generate();
  return { ...await calage(at, score, settings, son, null, visee || score.tempo), i: barresJam(score, g.tickLookup).map(b => b.masterBar.index), l: parties(nommees(score)) };
}
/* Mesures d'une étape, d'après son nom : « intro et couplet 1 », « refrain 1 », « première moitié ». l : parties, i : mesures dans l'ordre joué.
   Rend [première, dernière, rang de la première, rang de la dernière], reprises comprises. */
const MOTS = [/intro/i, /couplet|verse/i, /refrain|chorus/i, /instru|interlude/i, /pont|bridge/i, /solo/i];
export function mesuresEtape(l, i, nom = '') {
  const v = MOTS.filter(m => m.test(nom)).map(m => l.find(s => m.test(s.nom))).filter(Boolean);
  if (/moitié/i.test(nom)) v.push({ de: 0, a: l.find(s => MOTS[3].test(s.nom))?.a ?? l[Math.floor((l.length - 1) / 2)]?.a });
  if (!v.length || v.some(s => s.a == null)) return null; const de = Math.min(...v.map(s => s.de)), a = Math.max(...v.map(s => s.a)), n = i.indexOf(de), z = i.findIndex((b, k) => k > n && b > a);
  return n < 0 ? null : [de, a, n, (z < 0 ? i.length : z) - 1];
}
function barresJam(score, c) { const p = parties(nommees(score)), j = p.find(s => /jam\s*along/i.test(s.nom)); return c.masterBars.filter(b => b.masterBar.index >= (j?.de || 0)); }
const nommees = s => s.masterBars.map((m, i) => ({ i, nom: m.section && (m.section.text || m.section.marker) }));

let _b; const banque = () => _b ||= fetch(V + 'guitares/guitares.sf3').then(r => { if (!r.ok) throw new Error('banque de guitares'); return r.arrayBuffer(); }).then(b => new Uint8Array(b)).catch(e => { _b = null; throw e; });
/* Sons proposés, avec leur programme MIDI. Les guitares enregistrées (vendor/guitares) prennent la place des programmes 25 et 27 de la banque d'origine. */
export const SONS = { folk: ['Folk', 25], claire: ['Électrique claire', 27], saturee: ['Électrique saturée', 29] };
/* Donne aux pistes de guitare le son choisi, et gratte les accords : les cordes partent l'une après l'autre, vers le bas sur le temps, vers le haut à contretemps. */
export function guitares(m, score, son) {
  const prog = (SONS[son] || SONS.folk)[1], c = new Set(score.tracks.filter(t => !t.staves[0].isPercussion && t.staves[0].tuning?.length >= 6).flatMap(t => [t.playbackInfo.primaryChannel, t.playbackInfo.secondaryChannel])), l = {};
  for (const e of m.events) {
    if (!c.has(e.channel)) continue;
    if (e.type === 0xC0) e.program = prog; else if (e.type === 0xB0 && e.controller === 0) e.value = 0; else if (e.type === 0x90 && e.noteVelocity) (l[e.channel + '|' + e.tick] ||= []).push(e);
  }
  for (const a of Object.values(l)) { if (a.length < 3) continue; const haut = a[0].tick % 960 >= 400 && a[0].tick % 960 <= 560; a.sort((x, y) => haut ? y.noteKey - x.noteKey : x.noteKey - y.noteKey).forEach((e, i) => { e.tick += i * (haut ? 9 : 13); if (haut) e.noteVelocity = Math.round(e.noteVelocity * .85); }); }
  const rang = new Map(m.events.map((e, i) => [e, i])); m.events.sort((x, y) => x.tick - y.tick || rang.get(x) - rang.get(y));
}
export const gp = {
  type: 'gp', api: null, cle: null, hote: null, pret: false, joue: false, liste: [], partie: -1, choisi: false, tempo: 0, bpm: 0, erreur: '', auBouger: null, chargement: 0,
  async installer(h, cle, fichier, o) {
    this.fermer(); this.hote = h; this.cle = cle; const moi = this._n = (this._n || 0) + 1, ici = () => this._n === moi && this.cle === cle;
    try {
      const [at, oct, son] = await Promise.all([import('../vendor/alphatab/alphaTab.min.mjs'), fichier().then(f => f.arrayBuffer()), o.piste?.fichier()]); if (!ici()) return;
      const place = document.createElement('div'); h.replaceChildren(place); h.scrollTop = 0;
      const api = this.api = new at.AlphaTabApi(place, {
        core: { fontDirectory: V + 'alphatab/font/' }, display: { scale: o.zoom || 1, layoutMode: 'page' },
        player: { playerMode: o.piste ? 'enabledExternalMedia' : 'enabledSynthesizer', soundFont: o.piste ? null : V + 'alphatab/soundfont/default.sf3', scrollElement: h, scrollMode: 'continuous', scrollOffsetY: -30 },
      });
      api.error.on(e => { if (!ici() || this.pret) return; console.warn(e); this.erreur = 'Ce fichier Guitar Pro ne s’ouvre pas.'; this.auBouger?.(); });
      api.scoreLoaded.on(s => { if (!ici()) return; this.score = s; this.tempo = o.piste?.bpm || Math.round(s.tempo); this.liste = parties(nommees(s)); if (o.piste) { const j = this.liste.findIndex(x => /jam\s*along/i.test(x.nom)); if (j > 0) this.liste = this.liste.slice(j); } this.partie = choisirPartie(this.liste, o.contexte, o.partie); this.bpm = o.bpm || this.tempo; });
      if (!o.piste) { this.son = o.guitare || 'folk'; let ajoutee = false; api.midiLoad.on(m => { try { guitares(m, api.score, this.son); } catch (e) { console.warn(e); } }); api.soundFontLoaded.on(async () => { if (ajoutee) return; ajoutee = true; try { const b = await banque(); if (ici()) api.loadSoundFont(b, true); } catch (e) { console.warn(e); } }); }
      api.playerReady.on(() => { if (!ici() || this.pret) return; this.pret = true; this.regler(o); const m = o.mesures || (o.secondes && this.t ? this.barresDe(...o.secondes) : o.etape && mesuresEtape(this.liste, api.tickCache.masterBars.map(b => b.masterBar.index), o.etape)); if (!m) this.aller(this.partie); else { this.choisirMesures(m); this.choisi = !o.mesures; const k = this.liste.findIndex(s => s.de === m[0] && s.a === m[1]); this.partie = k < 0 ? -2 : k; } this.auBouger?.(); });
      api.soundFontLoad.on(e => { if (ici()) { const p = e.total ? Math.round(e.loaded / e.total * 100) : 0; if (p !== this.chargement) { this.chargement = p; this.auBouger?.(); } } });
      api.playerStateChanged.on(e => { if (!ici()) return; const j = e.state === 1; if (j !== this.joue) { this.joue = j; this.auBouger?.(); } });
      /* Un clic place le curseur, un glissé choisit des mesures : c'est alors ce passage qui joue. */
      api.playbackRangeChanged.on(e => { if (!ici()) return; const r = api.playbackRange, c = !!r && !!this._r && !this._soi && (r.startTick !== this._r[0] || r.endTick !== this._r[1]); if (c) this._m = null; h.classList.toggle('choisi', c || !!this._m); if (c !== this.choisi) { this.choisi = c; this.auBouger?.(); } });
      /* Un tour de boucle : la position revient au début du passage. */
      let av = 0; api.playerPositionChanged.on(e => { if (!ici()) return; const n = e.currentTick, r = api.playbackRange, d = r ? r.startTick : 0, f = r ? r.endTick : e.endTick; if (this.joue && api.isLooping && n < av && av > f - 2400 && n < d + 2400) this.auTour?.(++this.tours); av = n; });
      api.postRenderFinished.on(() => { if (ici() && this.pret) setTimeout(() => { if (!this.choisi) this.surligner(); if (!this.joue) this.api?.scrollToCursor(); }, 80); });
      if (!o.piste) { api.load(new Uint8Array(oct)); return; }
      const score = at.importer.ScoreLoader.loadScoreFromBytes(new Uint8Array(oct), api.settings), piste = new Piste();
      let t = o.piste.cale?.t; if (!t) { this.etape = 'Calage de la tablature sur la piste…'; this.auBouger?.(); const r = await calage(at, score, api.settings, son, o.piste.bpm); if (!ici()) return; t = r.t; o.piste.garder({ t, accord: r.accord }); }
      await piste.charger(son); if (!ici()) { piste.fermer(); return; } this.piste = piste; this.decal = o.piste.cale?.d || 0; this.t0 = t[0];
      this.t = t; const el = piste.el, vus = {}, c = new at.midi.MidiFile(), g = new at.midi.MidiFileGenerator(score, api.settings, new at.midi.AlphaSynthMidiFileHandler(c)); g.generate();
      this.barres = barresJam(score, g.tickLookup); score.applyFlatSyncPoints(this.barres.map((b, i) => { const n = b.masterBar.index, k = vus[n] = (vus[n] ?? -1) + 1; return { barIndex: n, barPosition: 0, barOccurence: k, millisecondOffset: t[i] * 1000 }; }));
      const dire = () => { if (this.piste !== piste || !api.player?.output) return; const x = el.currentTime - this.decal; if (x >= this.t0) api.player.output.updatePosition(x * 1000); }, suivre = () => { dire(); if (this.piste === piste && !el.paused) setTimeout(suivre, 40); };
      const h1 = { get backingTrackDuration() { return el.duration * 1000; }, get playbackRate() { return el.playbackRate; }, set playbackRate(v) { el.playbackRate = Math.max(.25, Math.min(2, v)); }, get masterVolume() { return el.volume; }, set masterVolume(v) { el.volume = Math.max(0, Math.min(1, v)); },
        seekTo: ms => { el.currentTime = Math.max(0, ms / 1000 + this.decal); }, play: () => { if (this.dec && Math.abs(el.currentTime - this.decal - this.t0) < .25) el.currentTime = Math.max(0, this.t0 + this.decal - 8 * 60 / o.piste.bpm); el.play().then(suivre).catch(() => api.pause()); }, pause: () => el.pause() };
      el.addEventListener('ended', () => { if (this.piste === piste) api.pause(); });
      const brancher = () => { if (api.player?.output && 'handler' in api.player.output) api.player.output.handler = h1; }; brancher(); api.midiLoaded.on(brancher);
      this.etape = ''; api.renderScore(score, [0]);
    } catch (e) { if (ici()) { console.warn(e); this.erreur = 'La tablature ne s’ouvre pas. Le fichier est peut-être abîmé ou déplacé.'; this.auBouger?.(); } }
  },
  regler(o) {
    const a = this.api; if (!a) return; if (o.bpm) this.bpm = o.bpm;
    this.tours = 0; a.playbackSpeed = this.bpm / (this.tempo || this.bpm); a.isLooping = !!o.boucle; this.dec = o.decompte; if (this.piste) this.decal = o.piste?.cale?.d || 0;
    if (!this.piste && o.guitare && o.guitare !== this.son) { this.son = o.guitare; let charge = false; const p = a.playbackRange, t = a.tickPosition, joue = a.playerState === 1, off = a.midiLoaded.on(() => { if (!charge) return; off(); a.playbackRange = p; a.tickPosition = t; if (joue) a.play(); }); a.pause(); charge = true; a.loadMidiForScore(); }
    if (!this.piste) { a.countInVolume = o.decompte ? 1 : 0; a.metronomeVolume = o.metro ? .8 : 0; }
    if (this.score && !this.piste) a.changeTrackVolume(this.score.tracks, o.son === false ? 0 : 1);
    if (o.zoom && a.settings.display.scale !== o.zoom) { a.settings.display.scale = o.zoom; a.updateSettings(); a.render(); }
  },
  bornes(i) { const c = this.api?.tickCache, s = this.liste[i], m = this.score?.masterBars; if (!c || !m) return null; const f = c.masterBars; if (!s) return this.barres?.length ? [this.barres[0].start, this.barres.at(-1).end] : [0, f.at(-1).end]; const de = c.getMasterBarStart(m[s.de]), fin = f.filter(x => x.masterBar.index >= s.de && x.masterBar.index <= s.a).at(-1); return [de, fin.end]; },
  aller(i) { this.partie = i; const b = this.bornes(i); if (!b) return; this._r = b; this.api.playbackRange = i < 0 ? null : { startTick: b[0], endTick: b[1] }; this.api.tickPosition = b[0]; this.choisi = false; this._m = null; this.tours = 0; this.api.clearPlaybackRangeHighlight?.(); this.hote.classList.remove('choisi'); setTimeout(() => this.api?.scrollToCursor(), 60); },
  /* Mesures du passage en cours : première, dernière (comptées depuis 0), et rang dans l'ordre joué, car une reprise repasse par les mêmes mesures. */
  mesures() { const r = this.api?.playbackRange, l = this.api?.tickCache?.masterBars; if (!r || !l) return null; const n = l.findIndex(b => b.end > r.startTick), x = l.filter(b => b.end > r.startTick && b.start < r.endTick).map(b => b.masterBar.index); return x.length ? [Math.min(...x), Math.max(...x), n] : null; },
  choisirMesures([de, a, n, z]) { const l = this.api?.tickCache?.masterBars; if (!l) return; const i = l[n]?.masterBar.index === de ? n : l.findIndex(b => b.masterBar.index === de), j = l[z]?.masterBar.index === a ? z : l.findIndex((b, k) => k >= i && b.masterBar.index === a); if (i < 0 || j < 0) return; this._soi = true; this._r = [l[i].start, l[j].end]; this.api.playbackRange = { startTick: l[i].start, endTick: l[j].end }; this.api.tickPosition = l[i].start; this._soi = false; this.choisi = false; this.tours = 0; this.hote.classList.add('choisi'); this._m = [de, a]; this.surligner(); setTimeout(() => this.api?.scrollToCursor(), 60); },
  surligner() { if (!this._m || !this.api?.highlightPlaybackRange) return; const t = this.api.tracks?.[0] || this.score.tracks[0], b = i => t.staves[0].bars[i].voices[0].beats, x = b(this._m[0])[0], y = b(this._m[1]).at(-1); if (x && y) this.api.highlightPlaybackRange(x, y); },
  /* Correspondance entre mesures et secondes de la piste. */
  secondes() { const r = this.api?.playbackRange; if (!r || !this.t) return null; const i = this.barres.findIndex(b => b.end > r.startTick), j = this.barres.findLastIndex(b => b.start < r.endTick), f = v => Math.round((v + this.decal) * 10) / 10; return i < 0 || j < i ? null : [Math.max(0, f(this.t[i])), this.t[j + 1] ? f(this.t[j + 1]) : null]; },
  barresDe(a, b) { const t = this.t, d = this.decal, i = Math.max(0, t.findLastIndex(v => v + d <= a + .4)), j = b == null ? t.length - 1 : Math.max(i, t.findLastIndex(v => v + d < b - .4)); const n = this.api.tickCache.masterBars.findIndex(b => b.start === this.barres[i].start); return [this.barres[i].masterBar.index, this.barres[j].masterBar.index, n, n + j - i]; },
  debut() { const r = this.api?.playbackRange; if (this.api) { this.api.tickPosition = r ? r.startTick : this.bornes(-1)?.[0] || 0; setTimeout(() => this.api?.scrollToCursor(), 60); } },
  lire() { if (this.pret) this.api.playPause(); },
  pause() { if (this.joue) this.api.pause(); },
  fermer() { this._n = (this._n || 0) + 1; this.piste?.fermer(); try { this.api?.destroy(); } catch {} this.hote?.replaceChildren(); Object.assign(this, { piste: null, t: null, _m: null, barres: null, tours: 0, etape: '', api: null, cle: null, hote: null, score: null, pret: false, joue: false, liste: [], partie: -1, choisi: false, erreur: '', chargement: 0 }); },
};

export const pdf = {
  type: 'pdf', cle: null, hote: null, doc: null, pret: false, joue: false, erreur: '', auBouger: null, p: 0, duree: 180, marques: [0, 1], zoom: 1,
  async installer(h, cle, fichier, o) {
    this.fermer(); this.hote = h; this.cle = cle; const moi = this._n = (this._n || 0) + 1, ici = () => this._n === moi && this.cle === cle;
    this.regler(o); this.p = this.marques[0];
    try {
      const [lib, oct, son] = await Promise.all([import('../vendor/pdfjs/pdf.min.mjs'), fichier().then(f => f.arrayBuffer()), o.piste?.fichier()]); if (!ici()) return;
      if (son) { const p = await new Piste().charger(son); if (!ici()) { p.fermer(); return; } this.piste = p; p.el.addEventListener('ended', () => this.pause()); this.regler(o); }
      lib.GlobalWorkerOptions.workerSrc = V + 'pdfjs/pdf.worker.min.mjs';
      const d = await lib.getDocument({ data: new Uint8Array(oct), standardFontDataUrl: V + 'pdfjs/standard_fonts/', wasmUrl: V + 'pdfjs/wasm/' }).promise; if (!ici()) { d.destroy(); return; }
      this.doc = d; this.pages = await Promise.all([...Array(d.numPages)].map((_, i) => d.getPage(i + 1))); if (!ici()) return;
      this.pret = true; this._ro = new ResizeObserver(() => { clearTimeout(this._rt); this._rt = setTimeout(() => ici() && this.peindre(), 150); }); this._ro.observe(h); h.onscroll = () => { if (ici() && !this.joue && this.pret && Math.abs(h.scrollTop - this._s) > 2) this.relire(); };
      h.onclick = e => { const r = h.firstChild?.getBoundingClientRect(); if (!ici() || !r) return; this.p = Math.max(0, Math.min(1, (e.clientY - r.top) / this.total)); this._s = h.scrollTop; this.trait(); if (this.piste) this._e = this.p - this.place(); }; this.peindre(); this.auBouger?.();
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
  /* Défiler à la main déplace la page sous le repère ; un clic pose le repère où l'on veut. Aux deux bouts, le repère descend plus vite pour atteindre toute la page. */
  get _h1() { const h = this.hote, H = h.clientHeight; return [H * .33, H * .67, h.scrollHeight - H]; },
  yDe(s) { const [a, b, M] = this._h1, t = this.total; return M < a + b ? s / Math.max(1, M) * t : s < a ? 2 * s : s > M - b ? t - 2 * (M - s) : s + a; },
  sDe(y) { const [a, b, M] = this._h1, t = this.total; return M < a + b ? y / t * M : y < 2 * a ? y / 2 : y > t - 2 * b ? M - (t - y) / 2 : y - a; },
  trait() { const r = this.hote?.querySelector('.repere'); if (r) r.style.top = this.p * this.total + 'px'; },
  placer() { const h = this.hote; if (!h) return; h.scrollTop = Math.max(0, this.sDe(this.p * this.total)); this._s = h.scrollTop; this.trait(); },
  relire() { this._s = this.hote.scrollTop; this.p = Math.max(0, Math.min(1, this.yDe(this._s) / this.total)); this.trait(); },
  regler(o) { this.duree = o.duree || 180; this.marques = o.marques || [0, 1]; if (o.zoom && o.zoom !== this.zoom) { this.zoom = o.zoom; if (this.pret) this.peindre(); } this.boucle = o.boucle; if (this.piste) { this.bpm = o.bpm || o.piste.bpm; this.piste.el.playbackRate = Math.max(.25, Math.min(2, this.bpm / o.piste.bpm)); } },
  lire() { if (this.joue) return this.pause(); if (!this.pret) return; if (Math.abs(this.hote.scrollTop - this._s) > 4) this.relire(); if (this.p < this.marques[0] - .001 || this.p >= this.marques[1] - .002) this.p = this.marques[0]; if (this.piste) { const e = this.piste.el; if (e.ended || e.duration - e.currentTime < 1) e.currentTime = 0; this._e = this.p - this.place(); e.play().catch(() => this.pause()); } this.joue = true; this._h = performance.now(); this.auBouger?.(); requestAnimationFrame(() => this.pas()); },
  pas() {
    if (!this.joue) return; const n = performance.now(), dt = Math.min(500, n - this._h) / 1000, [a, b] = this.marques; this._h = n;
    if (Math.abs(this.hote.scrollTop - this._s) > 4) { this.relire(); if (this.piste) this._e = this.p - this.place(); } else if (this.piste) this.p = this.place() + this._e; else this.p += dt / this.duree * (b - a);
    if (this.piste) { this.p = Math.min(b, this.p); this.placer(); requestAnimationFrame(() => this.pas()); return; }
    if (this.p >= b) { if (this.boucle) this.p = a; else { this.p = b; this.placer(); return this.pause(); } }
    this.placer(); requestAnimationFrame(() => this.pas());
  },
  /* Avec une piste, la page avance au rythme de la musique, du début à la fin marqués. */
  place() { const e = this.piste.el, [a, b] = this.marques; return a + e.currentTime / e.duration * (b - a); },
  debut() { this.p = this.marques[0]; if (this.piste) { this.piste.el.currentTime = 0; this._e = 0; } this.placer(); },
  pause() { if (this.joue) { this.piste?.el.pause(); this.joue = false; this.auBouger?.(); } },
  fermer() { this._n = (this._n || 0) + 1; this._ro?.disconnect(); if (this.hote) this.hote.onscroll = this.hote.onclick = null; this.joue = false; this.piste?.fermer(); this.piste = null; try { this.doc?.destroy(); } catch {} this.hote?.replaceChildren(); Object.assign(this, { cle: null, hote: null, doc: null, pages: null, pret: false, erreur: '', _larg: 0 }); },
};
