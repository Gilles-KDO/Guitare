/* Cale une piste MP3 sur une partition : à quel instant de la piste commence chaque mesure.
   Certaines pistes suivent le tempo vivant du disque, un simple décalage ne suffit donc pas.
   Méthode : hauteurs et attaques des notes de chaque côté, puis meilleur chemin entre les deux (DTW par bande). */
export const FE = 8000; /* échantillons par seconde attendus */
const PAS = .05, N = 2048, B = 24;
function fft(re, im) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let l = 2; l <= n; l <<= 1) { const a = -2 * Math.PI / l, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < n; i += l) { let r = 1, q = 0; for (let k = 0, h = l >> 1; k < h; k++) { const u = i + k, v = u + h, x = re[v] * r - im[v] * q, y = re[v] * q + im[v] * r; re[v] = re[u] - x; im[v] = im[u] - y; re[u] += x; im[u] += y; const t = r * wr - q * wi; q = r * wi + q * wr; r = t; } } }
}
/* Traits : 12 hauteurs, puis 12 attaques par hauteur ; chaque moitié est ramenée à la même force. */
function finir(H, n) {
  const F = new Float32Array(n * B);
  for (let i = 0; i < n; i++) {
    let s = 0, a = 0; const o = new Float32Array(12);
    for (let c = 0; c < 12; c++) { s += H[i * 12 + c] ** 2; o[c] = i ? Math.max(0, H[i * 12 + c] - H[(i - 1) * 12 + c]) : 0; a += o[c] ** 2; }
    s = Math.sqrt(s); a = Math.sqrt(a); const f = s > 1e-3 ? 1 / s : 0;
    for (let c = 0; c < 12; c++) { F[i * B + c] = H[i * 12 + c] * f; F[i * B + 12 + c] = o[c]; }
  }
  /* attaques : relatives au niveau local, pour qu'un passage doux compte autant qu'un passage fort */
  const f = new Float32Array(n); for (let i = 0; i < n; i++) { let m = 0; for (let c = 0; c < 12; c++) m += F[i * B + 12 + c] ** 2; f[i] = Math.sqrt(m); }
  for (let i = 0; i < n; i++) { let m = 1e-4; for (let k = Math.max(0, i - 20); k < Math.min(n, i + 21); k++) m = Math.max(m, f[k]); for (let c = 0; c < 12; c++) F[i * B + 12 + c] /= m; }
  return F;
}
function traitsAudio(x) {
  const h = Math.round(FE * PAS), n = Math.floor(x.length / h), H = new Float32Array(n * 12), w = Float32Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / N)), pc = Int8Array.from({ length: N / 2 }, (_, k) => { const f = k * FE / N; return f < 75 || f > 1300 ? -1 : ((Math.round(12 * Math.log2(f / 440)) + 69) % 12 + 12) % 12; }), re = new Float32Array(N), im = new Float32Array(N);
  for (let i = 0; i < n; i++) { const d = i * h - N / 4; for (let k = 0; k < N; k++) { re[k] = (x[d + k] || 0) * w[k]; im[k] = 0; } fft(re, im); for (let k = 1; k < N / 2; k++) if (pc[k] >= 0) H[i * 12 + pc[k]] += Math.sqrt(re[k] * re[k] + im[k] * im[k]); }
  /* Trop faible pour porter des notes (décompte, clic seul) : on n'en tire rien, et le calage y suit le tempo annoncé. */
  const e = Float32Array.from({ length: n }, (_, i) => { let m = 0; for (let c = 0; c < 12; c++) m += H[i * 12 + c]; return m; }), seuil = [...e].sort((a, b) => a - b)[Math.floor(n * .7)] * .12;
  const muet = new Uint8Array(n);
  for (let i = 0; i < n; i++) { let m = 0, q = 0; for (let k = Math.max(0, i - 6); k < Math.min(n, i + 7); k++) { m += e[k]; q++; } const vide = m / q < seuil; muet[i] = vide ? 1 : 0; for (let c = 0; c < 12; c++) H[i * 12 + c] = vide ? 0 : Math.log1p(H[i * 12 + c]); }
  return [finir(H, n), n, muet];
}
function traitsNotes(notes, duree) {
  const n = Math.ceil(duree / PAS), H = new Float32Array(n * 12);
  for (const [t, k, d] of notes) { const i0 = Math.round(t / PAS), l = Math.max(2, Math.min(30, Math.round(d / PAS))); for (let i = 0; i < l && i0 + i < n; i++) for (const [q, g] of [[0, 1], [7, .25]]) { const c = i0 * 12 + i * 12 + (k + q) % 12; H[c] = Math.max(H[c], g * Math.exp(-i * PAS / .8)); } }
  return [finir(H, n), n];
}
/* Tempo d'une piste qui ne l'annonce pas, cherché autour du tempo du morceau, et instant de son premier temps : la grille régulière qui tombe le mieux sur les attaques. */
export function cadence(x, visee) {
  const h = 80, n = Math.floor(x.length / h), e = new Float32Array(n), f = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = i * h + 1; k < (i + 1) * h; k++) { const d = x[k] - x[k - 1]; s += d * d; } e[i] = Math.log1p(s * 300); }
  for (let i = 2; i < n; i++) f[i] = Math.max(0, e[i] - (e[i - 1] + e[i - 2]) / 2); let m = 0; for (let i = 0; i < n; i++) m += f[i] / n; for (let i = 0; i < n; i++) f[i] -= m;
  /* Force de la fréquence du temps, avec ses deux premières harmoniques. */
  const force = b => { let t = 0; const F = []; for (const q of [1, 2]) { const w = 2 * Math.PI * b * q / 6000; let r = 0, u = 0; for (let i = 0; i < n; i++) if (f[i] > 0) { r += f[i] * Math.cos(w * i); u += f[i] * Math.sin(w * i); } F.push([r, u]); t += Math.hypot(r, u); } return [t, F]; };
  let bon = visee, v = 0; for (const [de, a, pas] of [[visee * .85, visee * 1.15, .1], [-.12, .12, .01]]) { const c = de < 0 ? bon : 0; for (let b = c + de; b <= c + a; b += pas) { const t = force(b)[0]; if (t > v) { v = t; bon = b; } } }
  const P = 6000 / bon; let p0 = 0, s0 = -1e9; for (let p = 0; p < P; p += .5) { let s = 0; for (let t = p; t < n; t += P) s += f[Math.round(t)] || 0; if (s > s0) { s0 = s; p0 = p; } }
  return { bpm: Math.round(bon * 100) / 100, phase: p0 / 100 };
}
/* x : son mono à FE ; notes : [[temps, hauteur, durée]] et mesures : [temps de début], en temps musicaux ; bpm : tempo annoncé de la piste.
   visee : à défaut de tempo annoncé, le tempo autour duquel le chercher ; la piste est alors tenue pour régulière, jouée au clic.
   Rend { t : instant de chaque mesure en secondes, accord : ressemblance de 0 à 1 }. */
export function caler(x, notes, mesures, fin, bpm, visee) {
  const g = bpm ? null : cadence(x, visee); if (g) bpm = g.bpm; if (!notes.length) return { bpm };
  const s = 60 / bpm, [A, na, muet] = traitsAudio(x), [S, ns] = traitsNotes(notes.map(([t, k, d]) => [t * s, k, d * s]), fin * s);
  const cout = (i, j) => { let a = 0, b = 0; for (let c = 0; c < 12; c++) { a += S[i * B + c] * A[j * B + c]; b += S[i * B + 12 + c] * A[j * B + 12 + c]; } return 1 - a + .8 * (1 - b); };
  /* Grille régulière : il reste à trouver sur quel temps commence la partition. */
  if (g) {
    /* Hauteurs moyennes par demi-mesure, chacune comparée à son niveau habituel : ce qui change d'un accord à l'autre compte, le reste s'efface. */
    const q = 2 * s, bloc = (F, n, t0, k) => Float32Array.from({ length: k * 12 }, (_, z) => { const u = Math.floor(z / 12), i = Math.round((t0 + u * q) / PAS), j = Math.round((t0 + (u + 1) * q) / PAS); let m = 0; for (let y = Math.max(0, i); y < Math.min(n, j); y++) m += F[y * B + z % 12]; return m / (j - i); });
    const relatif = (H, k) => { const plein = Array.from({ length: k }, (_, u) => H.subarray(u * 12, u * 12 + 12).some(e => e > .02)), w = plein.filter(Boolean).length || 1; for (let c = 0; c < 12; c++) { let m = 0; for (let u = 0; u < k; u++) if (plein[u]) m += H[u * 12 + c] / w; for (let u = 0; u < k; u++) H[u * 12 + c] = plein[u] ? H[u * 12 + c] - m : 0; } return H; };
    const K = Math.floor(fin * s / q), N1 = relatif(bloc(S, ns, 0, K), K); let o = 0, v = -9;
    for (let d = g.phase - s; d < 25; d += s) {
      if (d < -.2) continue; const A1 = relatif(bloc(A, na, d, K), K); let r = 0;
      for (let u = 0; u < K; u++) { let x1 = 0, x2 = 0, y = 0; for (let c = 0; c < 12; c++) { const a = N1[u * 12 + c], e = A1[u * 12 + c]; y += a * e; x1 += a * a; x2 += e * e; } r += x1 && x2 ? y / Math.sqrt(x1 * x2) : 0; }
      if (r / K > v) { v = r / K; o = d; }
    }
    return { t: mesures.map(m => Math.round((o + m * s) * 1000) / 1000), accord: Math.max(0, v), bpm, entree: Math.max(0, muet.indexOf(0)) * PAS };
  }
  /* La piste commence souvent par deux mesures de décompte : départ libre dans les 25 premières secondes. La bande suit la diagonale. */
  const L = Math.round(45 / PAS), D0 = -Math.round(20 / PAS), W = 2 * L, G = new Float32Array(ns * W).fill(1e9), P = new Uint8Array(ns * W), at = (i, j) => { const k = j - i - D0; return k >= 0 && k < W ? i * W + k : -1; };
  const attendu = 8 * s / PAS;
  for (let j = 0; j < Math.min(na, 25 / PAS); j++) { const k = at(0, j); if (k >= 0) G[k] = cout(0, j) + Math.min(150, Math.abs(j - attendu) * .5); }
  for (let i = 1; i < ns; i++) for (let k = 0; k < W; k++) {
    const j = i + D0 + k; if (j < 1 || j >= na) continue; const c = cout(i, j), e = muet[j] ? 1.2 : .6; let b = 1e9, q = 0, u;
    if ((u = at(i - 1, j - 1)) >= 0 && G[u] < b) { b = G[u] + c; q = 1; }
    if (j > 1 && (u = at(i - 1, j - 2)) >= 0 && G[u] + 1.15 * c + e < b) { b = G[u] + 1.15 * c + e; q = 2; }
    if (i > 1 && (u = at(i - 2, j - 1)) >= 0 && G[u] + 1.85 * c + e < b) { b = G[u] + 1.85 * c + e; q = 3; }
    const m = i * W + k; G[m] = b; P[m] = q;
  }
  /* Fin libre : la piste peut s'arrêter avant la partition, ou finir par un silence. */
  let bi = 0, bj = 0, bv = 1e9; for (let i = Math.floor(ns * .75); i < ns; i++) for (let k = 0; k < W; k++) { const j = i + D0 + k; if (j < 0 || j >= na || i < ns - 1 && j < na - 1) continue; const v = G[i * W + k] / (i + 1); if (v < bv) { bv = v; bi = i; bj = j; } }
  const ou = new Float32Array(ns).fill(NaN); let i = bi, j = bj, som = 0, nb = 0;
  for (;;) { ou[i] = j; som += cout(i, j); nb++; const q = P[at(i, j)]; if (q === 1) { i--; j--; } else if (q === 2) { i--; j -= 2; } else if (q === 3) { ou[i - 1] = j - .5; i -= 2; j--; } else break; }
  /* Instant de chaque mesure : droite ajustée sur le chemin autour d'elle, ce qui efface les hésitations locales. */
  const V = 4 * s / PAS, t = mesures.map(m => { const c = m * s / PAS; let n = 0, sx = 0, sy = 0, xx = 0, xy = 0; for (let k = Math.max(0, Math.round(c - V)); k <= Math.min(bi, c + V); k++) if (!isNaN(ou[k])) { const x = k - c; n++; sx += x; sy += ou[k]; xx += x * x; xy += x * ou[k]; } if (n < 10) return null; const p = (n * xy - sx * sy) / (n * xx - sx * sx || 1); return (sy - p * sx) / n * PAS; });
  /* Décompte de deux mesures, le cas courant : le premier temps est alors connu exactement. */
  if (t[0] != null && Math.abs(t[0] - 8 * s) < .8) { const e = 8 * s - t[0] - .06; for (let k = 0; k < Math.min(4, t.length); k++) if (t[k] != null) t[k] += e * (1 - k / 4); }
  let der = null; const pente = 4 * s; for (let k = 0; k < t.length; k++) { if (t[k] == null) t[k] = der == null ? 0 : der + (k ? (mesures[k] - mesures[k - 1]) * s : 0); if (der != null && t[k] <= der) t[k] = der + .1; der = t[k]; }
  return { t: t.map(v => Math.round((v + .06) * 1000) / 1000), accord: Math.max(0, 1 - som / nb / 1.8) };
}
/* Dans un travailleur, pour ne pas figer l'écran pendant le calcul. */
if (typeof WorkerGlobalScope !== 'undefined') self.onmessage = e => { try { self.postMessage(caler(...e.data)); } catch (x) { self.postMessage({ erreur: x.message }); } };
