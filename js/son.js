/* Sons : carillon, et métronome avec mesure, subdivisions, accents, décompte et accélération. */
import { STYLES, frappes, coup } from './batterie.js';
let ac = null, sortie = null;
export function reveiller() {
  if (!ac || ac.state === 'closed') { ac = new (window.AudioContext || window.webkitAudioContext)(); sortie = ac.createDynamicsCompressor(); sortie.connect(ac.destination); }
  if (ac.state !== 'running') ac.resume().catch(() => {});
}
/* Timbre doux, proche d'un bloc de bois : attaque adoucie, extinction progressive. */
const F = 44100, sons = {};
function onde(f, d) {
  const k = f + '/' + d; if (sons[k]) return sons[k];
  const b = ac.createBuffer(1, Math.round(F * d), F), x = b.getChannelData(0);
  for (let i = 0; i < x.length; i++) { const t = i / F, w = 2 * Math.PI * f * t; x[i] = .9 * (Math.sin(w) + .18 * Math.sin(2 * w) * Math.exp(-t * 40)) * Math.min(1, t / .004) * Math.exp(-5 * t / d) * Math.min(1, (d - t) / .01); }
  return sons[k] = b;
}
export function note(f, quand = 0, d = .16, g = 1) {
  if (!ac) return;
  const o = ac.createBufferSource(), v = ac.createGain(); o.buffer = onde(f, d); v.gain.value = g;
  o.connect(v).connect(sortie); o.start(Math.max(ac.currentTime, quand)); return o;
}
export const carillon = () => { reveiller(); [523, 659, 784].forEach((f, i) => note(f, ac.currentTime + .05 + i * .22, .9, .7)); };
export const signal = () => { reveiller(); note(523, 0, .5, .8); note(659, ac.currentTime + .2, .7, .8); };
export const essai = () => { reveiller(); [880, 587, 587, 587].forEach((f, i) => note(f, ac.currentTime + .1 + i * .5)); };

/* r = {temps, sub, accents:[2 fort | 1 normal | 0 muet], vol, decompte} ; accel = {on, pas, mesures, max} */
export const metro = {
  marche: false, bpm: 60, r: null, auTemps: null, auTempo: null, file: [], _id: null,
  demarrer(bpm, r, accel) {
    reveiller(); this.arreter(); if (r.batt) { const s = STYLES[r.style] || STYLES.rock; r = { ...r, temps: s.temps || 4, sub: s.sub }; }
    Object.assign(this, { bpm, r, accel, marche: true, i: -(r.decompte || 0) * r.temps * r.sub, prochain: ac.currentTime + .12 });
    this._id = setInterval(() => this.planifier(), 25);
  },
  arreter() { clearInterval(this._id); this.marche = false; this.file.forEach(clearTimeout); this.file = []; },
  planifier() {
    const h = ac.currentTime; if (this.prochain < h - .5) this.prochain = h + .05;
    while (this.prochain < h + .12) {
      const { temps, sub, accents, vol } = this.r, i = this.i, compte = i < 0, k = ((i % (temps * sub)) + temps * sub) % (temps * sub), t = Math.floor(k / sub), plein = k % sub === 0;
      const a = this.accel;
      if (a?.on && i > 0 && i % (a.mesures * temps * sub) === 0 && this.bpm < a.max) { this.bpm = Math.min(a.max, this.bpm + a.pas); this.auTempo?.(this.bpm); }
      const force = compte ? 1 : accents[t] ?? 1;
      if (this.r.batt && !compte) { for (const [v, g] of frappes(this.r.style, Math.floor(i / (temps * sub)), k, this.r.casse)) coup(ac, sortie, v, this.prochain, vol * g * .7); }
      else if (plein && force) note(compte ? 1047 : force === 2 ? 880 : 587, this.prochain, .16, vol * (force === 2 ? 1 : .8));
      else if (!plein && !compte && force) note(440, this.prochain, .07, vol * .4);
      if (plein) this.file.push(setTimeout(() => this.auTemps?.(t, compte), Math.max(0, this.prochain - h) * 1000));
      if (this.file.length > 40) this.file.splice(0, 20);
      this.i++; this.prochain += 60 / this.bpm / sub;
    }
  },
};
/* Tempo tapé : moyenne des derniers intervalles. */
let taps = [];
export function taper(t = performance.now()) {
  if (taps.length && t - taps.at(-1) > 2000) taps = [];
  taps.push(t); taps = taps.slice(-6);
  return taps.length < 2 ? null : Math.round(60000 * (taps.length - 1) / (taps.at(-1) - taps[0]));
}
/* Décompte joué avant une piste ; se résout quand la musique doit partir. */
export function decompter(bpm, temps) {
  reveiller(); const d = 60 / bpm, t0 = ac.currentTime + .08; const l = [];
  for (let i = 0; i < temps; i++) l.push(note(i ? 784 : 1047, t0 + i * d));
  let fin; const p = new Promise(ok => { const id = setTimeout(() => ok(true), (temps * d + .08) * 1000); fin = () => { clearTimeout(id); l.forEach(o => { try { o.stop(); } catch {} }); ok(false); }; });
  return { attendre: p, annuler: fin };
}
