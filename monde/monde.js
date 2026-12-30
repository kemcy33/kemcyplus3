// KEMCY+3 : un seul écran. On suit le personnage, et les choix flottent de chaque côté de lui.
// decor.js construit le monde, heros.js habille et anime le personnage, sons.js fabrique les sons.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { habiller, Squelette, Aura, Boule, Comete, Boum } from './heros.js';
import { R, S, cam, finesse, reduire, uT, uNuit, uRouge, ciel, soleil, SOL, dessin, R_ARENE, R_ILE, iles, bord, touches, toucheSous, loin, bulles, fete, majDecor, ecrireEmbleme } from './decor.js';
import { Tissus } from './tissu.js';
import { reveil, note, choc, explosion, siffle, sonAura, muet, couper, musique } from './sons.js';
import { Boss } from './boss.js';

const $ = (s) => document.querySelector(s), D = JSON.parse($('#monde-data').textContent);
const boite = $('#monde'), toile = $('#monde-toile'), calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
const borne = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mel = (a, b, u) => a + (b - a) * u, doux = (u) => u * u * (3 - 2 * u);
const angle = (a, b) => { let d = (b - a) % 6.28319; if (d > Math.PI) d -= 6.28319; if (d < -Math.PI) d += 6.28319; return d; };
const V = new T.Vector3(), W = new T.Vector3(), H = new T.Vector3();

// ---------- où il peut aller ----------
const DECOR = { uh_uh: 'Palmiers', gyoza: 'Raviolis', sorry: 'Cubes', cross: 'Escalier', game_over: 'Volcan', electron: 'Sono', xan_nie: 'Lait' };
const LIEUX = [{ nom: 'Arène', p: new T.Vector3(0, 0, 5.2), face: 0 }, ...iles.map((s) => ({ nom: DECOR[s.slug] || s.slug, p: new T.Vector3(s.x - s.dx * 1.2, 0, s.z - s.dz * 1.2), face: Math.atan2(-s.dx, -s.dz) }))];
// chaque menu a sa place dans l'arène : changer de menu, c'est le suivre un peu plus loin
const COIN = { accueil: new T.Vector3(0, 0, 5.2), pouvoirs: new T.Vector3(0, 0, -1.2), danses: new T.Vector3(0, 0, 2.2) };

// ---------- personnage ----------
const perso = new T.Group(), pivot = new T.Group(), cale = new T.Group(); S.add(perso); perso.position.copy(LIEUX[0].p); pivot.position.y = 0.8; cale.position.y = -0.8; pivot.add(cale); perso.add(pivot); pivot.visible = false;
const P = perso.position; let mixer = null, clips = {}, courant = null, heros = null, K = null, tissus = null; const vent = new T.Vector3();
const DANSES = ['cwalk', 'jerk', 'dougie', 'griddy', 'running', 'sturdy', 'floss', 'headbang', 'mosh', 'woah', 'plus3', 'epaules'];
const NOMS = { cwalk: 'C-Walk', jerk: 'Jerk', dougie: 'Dougie', griddy: 'Griddy', running: 'Running Man', sturdy: 'Sturdy', floss: 'Floss', headbang: 'Headbang', mosh: 'Mosh', woah: 'Woah', plus3: '+3', epaules: 'Épaules' };
const jouer = (n, f = 0.2) => { const a = clips[n]; if (!a || a === courant) return; a.reset().setEffectiveWeight(1).fadeIn(f).play(); courant?.fadeOut(f); courant = a; };
// une danse se joue toujours jusqu'au bout de sa phrase : une ou plusieurs boucles entières
const phrase = (n) => { const d = clips[n]?.getClip().duration || 5.6; return Math.max(1, Math.round(5.6 / d)) * d - 0.2; };
const repos = () => jouer('nod', 0.25), visage = (n) => heros?.visage(n);
const charge = $('#monde-charge');
async function venir() {
  const L = new GLTFLoader(); charge.hidden = false;
  const a = await L.loadAsync(D.perso, (e) => { charge.textContent = `Kemcy+3 arrive… ${(e.loaded / 1e6).toFixed(1)} Mo`; });
  heros = habiller(a.scene); cale.add(a.scene); mixer = new T.AnimationMixer(a.scene); for (const c of a.animations) clips[c.name] = mixer.clipAction(c);
  K = new Squelette(a.scene); tissus = new Tissus(S, a.scene); clips.nod.play(); mixer.setTime(0.6); K.saisirPoing(); mixer.stopAllAction(); mixer.setTime(0); repos();
  charge.hidden = true; boite.classList.add('pret'); if (calme) { pivot.visible = true; K.pose('fier', 9, true); montrer(); } else arrivee();
}

// ---------- état ----------
let mode = 'menu', menu = 'accueil', lieu = 0, trajet = null, acte = null, seq = null, danse = null, tDanse = 0, iDanse = 0, survol = null, tVie = 0, tour = 0;
let cap = 0, vit = 0, vy = 0, sol = true, yaw = 0, pitch = 0.16, auraOn = false, haut = false, descend = false, enVol = false, dernier = -1, notes = 0;
let secousse = 0, nuitBut = 0, tFis = 99, tb = -1, lancer = null, tPose = 0, tv = 0;
const face = () => (menu === 'accueil' || menu === 'explorer' ? LIEUX[lieu].face : 0);

// ---------- pouvoirs ----------
const aura = new Aura(S, uT), orbe = new Boule(S, uT), comete = new Comete(S, uT), gros = new Boum(S, uT), petit = new Boum(S, uT);
const eclair = $('#monde-eclair'), flash = (o = 0.9) => { eclair.style.transition = 'none'; eclair.style.opacity = calme ? 0 : o; void eclair.offsetWidth; eclair.style.transition = 'opacity .55s ease-out'; eclair.style.opacity = 0; };
const hasard = ((s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; })(77);
const fissures = (() => { const t = dessin(512, 512, (c, w) => { c.clearRect(0, 0, w, w); c.translate(w / 2, w / 2); const g = c.createRadialGradient(0, 0, 8, 0, 0, 120); g.addColorStop(0, 'rgba(20,27,71,.8)'); g.addColorStop(1, 'rgba(20,27,71,0)'); c.fillStyle = g; c.fillRect(-w, -w, 2 * w, 2 * w); c.strokeStyle = '#10163c'; c.lineCap = 'round'; const br = (x, y, a, l, e) => { for (let k = 0; k < l; k++) { const nx = x + Math.cos(a) * 17, ny = y + Math.sin(a) * 17; c.lineWidth = e * (1 - k / l) + 0.8; c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke(); x = nx; y = ny; a += (hasard() - 0.5) * 0.9; if (hasard() < 0.28 && l - k > 2) br(x, y, a + (hasard() < 0.5 ? 0.8 : -0.8), (l - k) * 0.6 | 0, e * 0.6); } }; for (let i = 0; i < 11; i++) br(0, 0, i / 11 * 6.28 + hasard() * 0.4, 9 + hasard() * 5 | 0, 9); }); const m = new T.Mesh(new T.PlaneGeometry(5.4, 5.4).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0 })); m.position.y = 0.045; m.renderOrder = 1; S.add(m); return m; })();
const impact = (e, fort = 1) => { gros.feu(V.copy(P).setY(P.y + 0.1), e, fort, true); secousse = Math.max(secousse, fort); explosion(fort); if (Math.hypot(P.x, P.z) < R_ARENE - 1) { fissures.position.set(P.x, 0.045, P.z); tFis = 0; } };
const poserAu = () => { P.y = 0; pivot.rotation.x = 0; pivot.visible = true; vy = 0; sol = true; };

// un pouvoir en vitrine : une suite de gestes datés ; les choix s'effacent pendant l'action et reviennent à l'instant « retour »
const lancerActe = (pas, retour, d, suivi) => { const f = document.activeElement; aRendre = f?.matches?.('.choix:focus-visible') ? f : null; calmer(); cacher(); acte = { t: 0, i: 0, pas: [...pas, [retour, montrer]].sort((a, b) => a[0] - b[0]), d, suivi }; }; let aRendre = null;
const calmer = () => { if (seq) finArrivee(); acte = null; danse = null; tb = -1; pivot.visible = true; pivot.rotation.x = 0; comete.g.visible = false; if (!trajet && mode === 'menu') P.y = 0; aura.but = 0; nuitBut = 0; tPose = 0; tVie = 0; K?.pose(null, 7); visage('sourire'); };
function majActe(dt) { const a = acte; if (!a) return; a.t += dt; while (acte === a && a.i < a.pas.length && a.t >= a.pas[a.i][0]) a.pas[a.i++][1](); if (acte !== a) return; a.suivi?.(a.t); if (a.t >= a.d) { acte = null; tVie = 0; pivot.rotation.x = 0; aura.but = 0; nuitBut = 0; K.pose(null, 6); visage('sourire'); } }

const DEPART = new T.Vector3(-13, 27, -34);
function arrivee() { if (!K) return; acte = null; trajet = null; danse = null; tb = -1; lancer = null; orbe.taille(0); seq = { t: 0, pas: 0 }; auraOn = false; majAura(); vit = vy = 0; sol = true; if (mode === 'jeu') { P.copy(LIEUX[0].p); cap = yaw; } P.y = 0; pivot.visible = false; pivot.rotation.x = 0; aura.but = aura.f = 0; siffle(1500, 160, 1.7, 0.22); }
const finArrivee = () => { if (seq && seq.pas < 1) { comete.g.visible = false; pivot.visible = true; } seq = null; K.pose(null, 5); visage('sourire'); aura.but = auraOn ? 0.6 : 0; nuitBut = 0; danse = null; tVie = 0; montrer(); };
function jouerArrivee(dt) {
  const s = (seq.t += dt), passe = (k) => seq.pas < k && (seq.pas = k);
  if (s < 1.6) { nuitBut = 1; const u = borne((s - 0.35) / 1.25); comete.g.visible = u > 0; comete.g.position.copy(P).add(DEPART).lerp(V.set(P.x, 0.6, P.z), u ** 1.35); comete.g.lookAt(P.x, 0.6, P.z); return; }
  if (passe(1)) { comete.g.visible = false; pivot.visible = true; impact(2.7); flash(); K.pose('atterrit', 30, true); aura.but = 0.45; aura.f = 0.6; visage('sourire'); }
  if (s > 2.55 && passe(2)) { K.pose('charge', 6); siffle(90, 620, 1.2, 0.2); }
  if (s > 2.95 && passe(3)) { hurler(); montrer(); } // l'explosion de l'aura fait sortir les choix
  if (s > 3 && s < 4.8) secousse = Math.max(secousse, 0.34);
  if (s > 4.8 && passe(4)) { K.pose('fier', 7); visage('sourire'); aura.but = 0.5; nuitBut = 0; }
  if (s > 6.8) finArrivee();
}
const hurler = () => { visage('cri'); aura.but = 1; secousse = 0.75; explosion(0.55, 1); petit.feu(V.set(P.x, P.y + 0.1, P.z), 1.7, 0.6, true, false); flash(0.35); };

const vers = (x, z) => { const a = face(); return V.set(COIN.pouvoirs.x + x * Math.cos(a) + z * Math.sin(a), 0, COIN.pouvoirs.z - x * Math.sin(a) + z * Math.cos(a)); };
const POUVOIRS = {
  transfo() { lancerActe([[0, () => { K.pose('charge', 8); siffle(90, 620, 1.1, 0.2); nuitBut = 1; aura.but = 0.35; }], [0.8, hurler], [3.4, () => { K.pose('fier', 7); visage('sourire'); aura.but = 0.7; nuitBut = 0; fete(V.copy(P).setY(1.6)); }]], 3.5, 6.2, (t) => { if (t > 0.8 && t < 3.3) secousse = Math.max(secousse, 0.34); }); },
  vol() {
    const n = calme ? 0 : 1; lancerActe([[0, () => { K.pose('charge', 12); aura.but = 0.9; }], [0.4, () => { K.pose('fonce', 9); visage('cri'); petit.feu(V.copy(P).setY(0.1), 1.8, 0.7, true, false); explosion(0.5, 0.9); siffle(160, 900, 0.9, 0.22); secousse = 0.6; }], [4.6, () => { poserAu(); P.copy(COIN.pouvoirs); impact(1.7, 0.7); K.pose('atterrit', 30); visage('sourire'); aura.but = 0.4; }], [5.3, () => K.pose('fier', 7)]], 4.9, 6.8, (t) => {
      if (t < 0.4 || t >= 4.6) return; const u = (t - 0.4) / 4.2, a = doux(u) * Math.PI * 4 * n, r = 3.4 * Math.sin(Math.min(1, u * 3, (1 - u) * 3) * Math.PI / 2), h = 3.6 * Math.sin(Math.PI * u ** 0.8) + 0.5 * Math.sin(a * 1.5) * Math.sin(Math.PI * u);
      vers(Math.sin(a) * r, (Math.cos(a) - 1) * r); H.subVectors(V, P); P.set(V.x, Math.max(0, h), V.z); if (u > 0.93) { K.pose('plane', 10); pivot.rotation.x *= 0.8; } else { if (Math.hypot(H.x, H.z) > 0.01) cap += angle(cap, Math.atan2(H.x, H.z)) * 0.3; pivot.rotation.x += (1.0 * Math.min(1, u * 6) - pivot.rotation.x) * 0.15; }
    });
  },
  comete() { calmer(); cacher(); arrivee(); },
  boule() { lancerActe([[0, () => { tb = 0.3; }], [2.9, () => { yaw = rig.a; lacherBoule(); }]], 5.3, 6.6, (t) => { if (t > 2.9 && t < 3.1) aura.but = 0.8; }); },
  rafale() { const tir = (s) => () => { yaw = rig.a; triple(s); }; lancerActe([[0, () => { aura.but = 0.6; yaw = rig.a; }], [0.25, tir(-1)], [0.75, tir(1)], [1.25, () => { acte.dos = true; tir(0)(); }], [2.2, () => { acte.dos = false; K.pose('fier', 7); visage('sourire'); aura.but = 0.35; }]], 2.4, 3.8); },
  eclair() {
    const saute = (x, z, fin) => () => { if (!calme) { const o = P.clone().setY(0.9); petit.feu(o, 0.75, 0, false); P.copy(vers(x, z)); pivot.visible = true; siffle(1800, 300, 0.16, 0.2); choc(240, 0.08, 0.3); flash(0.16); } K.pose(fin ? 'fier' : ['charge', 'rafale', 'montre'][acte.i % 3], 30, true); visage(fin ? 'sourire' : 'cri'); };
    lancerActe([[0, () => { K.pose('charge', 20); aura.but = 0.7; }], [0.3, saute(-2.6, -1.4)], [0.62, saute(2.7, -2.2)], [0.94, saute(-1.5, 1.6)], [1.26, saute(1.6, 1.3)], [1.58, saute(0, -4)], [1.95, saute(0, 0, true)], [2, () => { hurler(); visage('sourire'); aura.but = 0.6; }]], 2.1, 3.8);
  },
};

// boule géante : on la charge au-dessus de la tête, on la lâche vers l'îlot d'en face
const devant = (o) => o.set(-Math.sin(yaw), 0, -Math.cos(yaw));
const tirs = Array.from({ length: 9 }, () => { const m = new T.Mesh(orbe.m.geometry, orbe.m.material); m.scale.set(0.3, 0.3, 0.95); m.visible = false; S.add(m); return { m, v: new T.Vector3(), t: 0 }; });
const triple = (s) => { const duel = enDuel() && s === 0 ? boss.cible.clone().sub(P).add(V.set(0, -0.95, 0)).normalize() : null; cap = duel ? Math.atan2(duel.x, duel.z) : yaw + (s === 0 ? Math.PI : s * 0.25); K.pose('rafale', 26); visage('cri'); tPose = mode === 'jeu' ? 0.42 : 0; const L = tirs.filter((q) => !q.m.visible); if (L.length < 3) return; aura.but = Math.max(aura.but, 0.6); const vy0 = mode === 'jeu' ? borne(-pitch * 0.5 + 0.17, -0.3, 0.45) : 0.12;
  for (const k of [-1, 0, 1]) { const b = L[k + 1], a = s === 0 ? yaw - k * 0.2 : yaw + Math.PI + s * (0.34 + 0.16 * (k + 1)); b.v.set(-Math.sin(a), s === 0 ? vy0 : 0.05 * k, -Math.cos(a)).multiplyScalar(s === 0 ? 24 : 15); if (duel) b.v.copy(duel).applyAxisAngle(V.set(0, 1, 0), k * 0.16).multiplyScalar(26); b.m.position.copy(P).addScaledVector(b.v, 0.03).add(V.set(Math.cos(yaw) * (0.3 + k * 0.4) * (s || 1), 0.95, -Math.sin(yaw) * (0.3 + k * 0.4) * (s || 1))); b.m.lookAt(V.copy(b.m.position).add(b.v)); b.m.visible = true; b.t = 0; b.chef = s === 0; } secousse = 0.35; siffle(900, 220, 0.25, 0.22); };
const tenirBoule = () => { if (!K || lancer || tb >= 0 || seq) return; danse = null; tb = 0; };
const lacherBoule = () => {
  if (tb < 0) return; const t = tb; tb = -1; if (t < 0.3) return triple(0); cap = yaw + Math.PI;
  if (enDuel()) { const a = boss.cible.clone(); cap = Math.atan2(a.x - P.x, a.z - P.z); lancer = { de: orbe.g.position.clone(), a, but: null, duel: true, t: 0, d: borne(orbe.g.position.distanceTo(a) / 22, 0.35, 0.9), r: orbe.r, attend: 0.12 }; K.pose('lance', 22); visage('cri'); tPose = 0.7; siffle(700, 90, 0.9, 0.3); secousse = 0.4; return; }
  const d = devant(new T.Vector3()); let but = null, best = 0.5; for (const q of loin) { if (!q.vif) continue; V.copy(q.G.position).sub(P).setY(0).normalize(); const c = V.dot(d); if (c > best) { best = c; but = q; } }
  const a = but ? but.G.position.clone().add(new T.Vector3(0, -0.5, 0)) : P.clone().addScaledVector(d, 58).setY(P.y + 2); lancer = { de: orbe.g.position.clone(), a, but, t: 0, d: borne(orbe.g.position.distanceTo(a) / 36, 0.9, 1.8), r: orbe.r, attend: 0.16 }; K.pose('lance', 22); visage('cri'); tPose = 0.9; siffle(700, 90, 1.4, 0.3); secousse = 0.4;
};
const sources = iles.map((s) => new T.Vector3(s.x, 1, s.z)).concat(loin.map((q) => q.G.position)), JOUR = new T.Color('#c3d3fb'), NUIT = new T.Color('#1d3a55'), SANG = new T.Color('#4a1532');
function majPouvoirs(dt) {
  let force = 0;
  if (tb >= 0) { tb += dt; if (mode === 'jeu') cap += angle(cap, yaw + Math.PI) * Math.min(1, dt * 12); if (tb > 0.3) { const u = borne((tb - 0.3) / (mode === 'jeu' ? 3.2 : 2.6)), r = 0.18 + 1.75 * (1 - (1 - u) ** 1.6); K.pose('boule', 10); visage('cri'); tPose = 0.2; aura.but = 0.85; nuitBut = 0.9; force = 1; orbe.taille(r * (1 + 0.025 * Math.sin(tv * 26))); orbe.g.position.set(P.x, P.y + 1.95 + r * 1.12, P.z); secousse = Math.max(secousse, 0.12 + 0.2 * u); } }
  else if (lancer) { if ((lancer.attend -= dt) > 0) orbe.g.position.addScaledVector(devant(V), dt * 3); else { lancer.t += dt / lancer.d; const u = borne(lancer.t); if (lancer.duel && boss.actif) lancer.a.copy(boss.cible); orbe.g.position.lerpVectors(lancer.de, lancer.a, u ** 1.5); orbe.g.position.y += Math.sin(Math.PI * u) * (lancer.duel ? 1.2 : 5); if (u >= 1) { gros.feu(lancer.a, (lancer.duel ? 1.6 : 4.5) + lancer.r * (lancer.duel ? 1.5 : 4.5), lancer.duel ? 0.5 : 1.1, false); if (lancer.duel) boss.toucher(0.03 + 0.04 * lancer.r); secousse = 1; explosion(1, 2); flash(0.55); nuitBut = 0; if (lancer.but) { const q = lancer.but; q.vif = false; q.t = 0; q.G.visible = false; } lancer = null; orbe.taille(0); if (mode === 'jeu') { aura.but = auraOn ? 0.6 : 0; if (!enDuel()) dire('Boum !'); } } } }
  else if (orbe.r > 0) orbe.taille(0);
  orbe.aspirer(dt, sources, orbe.g.position, force);
  if (tPose > 0 && (tPose -= dt) <= 0 && !seq) { K.pose(acte ? 'fier' : null, 7); visage('sourire'); if (!lancer) aura.but = auraOn ? 0.6 : 0; }
  for (const b of tirs) if (b.m.visible) { b.t += dt; if (enDuel() && b.chef && toucheBoss(b, dt)) continue; b.m.position.addScaledVector(b.v, dt); const touche = b.m.position.y < 0.15 && bord(b.m.position.x, b.m.position.z) < 0; if (b.t > 1.0 || touche) { b.m.visible = false; if (b.chef) { petit.feu(b.m.position, 2.6, touche ? 0.6 : 0, touche); explosion(0.45, 0.7); secousse = Math.max(secousse, 0.35); } } }
  for (const q of loin) if (!q.vif) { q.t += dt; if (q.t > 11) { q.G.visible = true; const u = borne((q.t - 11) / 0.7) - 1; q.G.scale.setScalar(Math.max(0.01, 1 + 2.2 * u * u * u + 1.2 * u * u)); if (u >= 0) { q.vif = true; q.G.scale.setScalar(1); } } }
  if (tFis < 12) { tFis += dt; fissures.material.opacity = borne((7 - tFis) / 3) * 0.9; }
  const nb = combat && combat !== 'gagne' ? 0.94 : nuitBut; uRouge.value += ((combat && combat !== 'gagne' ? 1 : 0) - uRouge.value) * (1 - Math.exp(-dt * 2)); uNuit.value += (nb - uNuit.value) * (1 - Math.exp(-dt * (nb > uNuit.value ? 3.2 : 2))); const n = uNuit.value; soleil.intensity = 2.3 * (1 - 0.62 * n); S.environmentIntensity = 0.85 * (1 - 0.58 * n); S.fog.color.copy(JOUR).lerp(NUIT, n).lerp(SANG, uRouge.value * 0.9); boite.classList.toggle('nuit', n > 0.4);
  aura.maj(dt, tv, P, cam, P.y < 0.3 && bord(P.x, P.z) < 0.2); gros.maj(dt); petit.maj(dt); booms.forEach((b) => b.maj(dt)); sonAura(aura.f, tb > 0.3 ? borne((tb - 0.3) / 3.2) : lancer ? 0.7 : 0, tv); secousse *= Math.exp(-dt * 3.4);
}

// ---------- déplacements suivis par la caméra ----------
// petit trajet : un salto ; grand trajet : décollage, vol, atterrissage
function aller(p, f, fin) {
  const y = P.y; calmer(); P.y = y; const l = Math.hypot(p.x - P.x, p.z - P.z); if (l < 0.3 && P.y < 0.1) { fin?.(); return; }
  if (calme) { P.copy(p); P.y = 0; recale = true; fin?.(); return; }
  if (l < 9) { trajet = { type: 'saut', t: 0, d: 0.5 + l * 0.055, de: P.clone(), a: p.clone(), f, fin, sens: Math.sign((p.x - P.x) * Math.sin(f) + (p.z - P.z) * Math.cos(f)) || 1, h: 1.1 + l * 0.12 }; choc(200, 0.1, 0.3); siffle(300, 800, 0.4, 0.12); return; }
  cacher(); trajet = { type: 'vol', t: 0, d: 0.42 + 1.15 + l / 24, de: P.clone(), a: p.clone(), f, fin, l, parti: false, cote: Math.sign(angle(rig.a, Math.atan2(P.x - p.x, P.z - p.z))) || 1 }; K.pose('charge', 14); aura.but = 0.9;
}
function majTrajet(dt) {
  const j = trajet; if (!j) return; j.t += dt;
  if (j.type === 'saut') { const u = borne(j.t / j.d); P.lerpVectors(j.de, j.a, u).setY(mel(j.de.y, 0, u) + 4 * j.h * u * (1 - u)); pivot.rotation.x = j.sens * Math.PI * 2 * doux(u); jouer('hype', 0.1); cap += angle(cap, j.f) * Math.min(1, dt * 8); if (u >= 1) { trajet = null; poserAu(); petit.feu(V.copy(P).setY(0.08), 0.9, 0.25, true, false); choc(80, 0.16, 0.5); secousse = 0.4; K.pose('atterrit', 30); tPose = 0.4; repos(); allumer(); j.fin?.(); } return; }
  if (j.t < 0.42) { cap += angle(cap, Math.atan2(j.a.x - j.de.x, j.a.z - j.de.z)) * Math.min(1, dt * 9); return; }
  if (!j.parti) { j.parti = true; K.pose('fonce', 10); visage('cri'); petit.feu(V.copy(P).setY(0.1), 1.9, 0.7, true, false); explosion(0.5, 0.9); siffle(160, 1000, j.d, 0.2); secousse = 0.6; aura.but = 1; }
  const u = borne((j.t - 0.42) / (j.d - 0.42)), e = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2, h = 2.4 + j.l * 0.09; V.copy(P); P.lerpVectors(j.de, j.a, e).setY(mel(j.de.y, 0, e) + h * Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.8); H.subVectors(P, V); if (Math.hypot(H.x, H.z) > 0.004) cap += angle(cap, Math.atan2(H.x, H.z)) * Math.min(1, dt * 10);
  pivot.rotation.x += ((u > 0.86 ? 0 : 1.18) - pivot.rotation.x) * Math.min(1, dt * 8); if (u > 0.86) K.pose('atterrit', 14); if (u < 0.9 && Math.random() < 0.5) aura.f = Math.max(aura.f, 0.7);
  if (u >= 1) { trajet = null; poserAu(); impact(1.5, 0.75); K.pose('atterrit', 30); tPose = 0.75; visage('sourire'); aura.but = 0; allumer(); j.fin?.(); }
}
const allumer = () => { const k = toucheSous(P.x, P.z); [0, 1, 2, 3, 4].forEach((i) => setTimeout(() => note(5 + i, 0.16), i * 45)); if (k >= 0) touches[k].e = 1; };

// ---------- les choix, de chaque côté de lui ----------
const nav = $('#choix'), cotes = [...nav.querySelectorAll('ul')], bas = $('#monde-bas'), bRetour = $('#monde-retour'), bSuite = $('#monde-suite'), points = $('#monde-points'), lien = [...document.querySelectorAll('#monde-lien path')], aide = $('#monde-geste');
let pageDanse = 0;
const voisin = (k) => (lieu + k + LIEUX.length) % LIEUX.length;
const apercu = (n) => () => { K.pose(n, 9); };
const MENUS = {
  accueil: () => [[{ nom: 'Pouvoirs', voir() { K.pose('charge', 9); aura.but = 0.55; }, faire: () => ouvrir('pouvoirs') }, { nom: 'Danses', voir: () => danser(DANSES[iDanse++ % 6]), faire: () => ouvrir('danses') }], [{ nom: 'Explorer', faire: () => ouvrir('explorer') }, { nom: 'Jouer', faire: () => entrer() }]],
  pouvoirs: () => [[{ nom: 'Transfo', voir: apercu('charge'), faire: POUVOIRS.transfo }, { nom: 'Vol', faire: POUVOIRS.vol }, { nom: 'Comète', faire: POUVOIRS.comete }], [{ nom: 'Boule', faire: POUVOIRS.boule }, { nom: 'Rafale', faire: POUVOIRS.rafale }, { nom: 'Éclair', faire: POUVOIRS.eclair }]],
  danses: () => { const L = DANSES.slice(pageDanse * 6, pageDanse * 6 + 6).map((d) => ({ nom: NOMS[d], voir: () => danser(d), faire: () => { danser(d); fete(V.copy(P).setY(1.7)); } })); return [L.slice(0, 3), L.slice(3)]; },
  explorer: () => [[{ nom: LIEUX[voisin(-1)].nom, fleche: 'g', faire: () => voyager(-1) }], [{ nom: LIEUX[voisin(1)].nom, fleche: 'd', faire: () => voyager(1) }]],
};
const fleche = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 2.5 21 12 5 21.5z"/></svg>';
function remplir(garde) {
  survol = null; nav.dataset.menu = menu; const [g, d] = MENUS[menu]();
  [g, d].forEach((L, c) => { cotes[c].replaceChildren(...L.map((x, i) => { const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.className = 'choix'; b.innerHTML = `<span>${x.fleche === 'g' ? fleche : ''}<b></b>${x.fleche === 'd' ? fleche : ''}</span>`; b.querySelector('b').textContent = x.nom; b.style.setProperty('--i', i); if (x.fleche) b.setAttribute('aria-label', `Aller à : ${x.nom}`); li.append(b);
    const s = { b, x, cote: c ? 1 : -1 }; b.onpointerenter = (e) => { if (e.pointerType !== 'touch') viser(s); }; b.onpointerleave = () => viser(null); b.onfocus = () => { if (b.matches(':focus-visible')) viser(s); }; b.onblur = () => viser(null);
    b.onclick = () => { reveil(); if (trajet || !K) return; viser(s, true); b.classList.add('pris'); note(8 + i * 2 + c, 0.3); choc(320, 0.08, 0.25); setTimeout(() => { b.classList.remove('pris'); x.faire(); if (menu === 'pouvoirs' || menu === 'danses') viser(null, true); }, calme ? 0 : 130); }; return li; })); });
  bRetour.hidden = menu === 'accueil'; bSuite.hidden = menu !== 'danses'; points.hidden = menu !== 'explorer'; aide.hidden = menu !== 'accueil' || vuGeste;
  points.querySelectorAll('button').forEach((b, i) => { if (i === lieu) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  if (garde) aRendre = cotes[0].querySelector('button'); // rendu quand les choix reviennent à l'écran
}
let vuGeste = false;
const montrer = () => { if (mode === 'menu') { mesure = true; boite.classList.add('ouvert'); if (aRendre?.isConnected) aRendre.focus({ focusVisible: true }); aRendre = null; } }, cacher = () => { boite.classList.remove('ouvert'); viser(null, true); };
// quand on vise un choix, il se tourne vers lui et un éclair part de sa main
function viser(s, muetGeste) {
  if (s === survol) return; survol?.b.classList.remove('vise'); const avant = survol; survol = s; s?.b.classList.add('vise');
  if (muetGeste || acte || trajet || seq || !K) return; tVie = 0;
  if (s) { note(s.cote > 0 ? 9 : 7, 0.12); danse = null; if (s.x.voir) s.x.voir(); else { aura.but = 0.12; K.pose(s.cote > 0 ? 'montre' : 'montreG', 10); } }
  else if (avant) { danse = menu === 'danses' ? danse : null; K.pose(null, 6); aura.but = 0; }
}
const auClavier = () => nav.contains(document.activeElement) || bas.contains(document.activeElement);
function ouvrir(m, garde = auClavier()) {
  if (trajet) return; menu = m; boite.dataset.menu = m; orbite = 0;
  if (m === 'explorer') return voyager(1);
  const p = COIN[m], loinDe = Math.hypot(P.x - p.x, P.z - p.z) > 9; lieu = 0; if (loinDe) { aller(p, 0, () => { remplir(garde); montrer(); }); return; }
  boite.classList.remove('ouvert'); aller(p, 0, () => { remplir(garde); montrer(); if (m === 'danses') danser(DANSES[pageDanse * 6]); });
}
function voyager(k, net) { if (trajet || mode !== 'menu') return; const garde = auClavier(); lieu = net ? k : voisin(k); menu = 'explorer'; boite.dataset.menu = menu; vuGeste = true; orbite = 0; aller(LIEUX[lieu].p, LIEUX[lieu].face, () => { remplir(garde); montrer(); }); points.querySelectorAll('button').forEach((b, i) => { if (i === lieu) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }); }
LIEUX.forEach((l, i) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', l.nom); b.onclick = () => { reveil(); if (i !== lieu) voyager(i, true); }; points.append(b); });
bRetour.onclick = () => { reveil(); ouvrir('accueil', document.activeElement === bRetour && bRetour.matches(':focus-visible')); }; bSuite.onclick = () => { reveil(); pageDanse = (pageDanse + 1) % Math.ceil(DANSES.length / 6); remplir(); danser(DANSES[pageDanse * 6]); };
const danser = (n) => { if (!mixer || seq || tb >= 0 || trajet) return; acte = null; K.pose(null, 9); tPose = 0; aura.but = auraOn ? 0.6 : 0; danse = n || DANSES[iDanse++ % DANSES.length]; tDanse = 0; jouer(danse); if (mode === 'jeu') dire(NOMS[danse] || danse); };

// ---------- partie libre ----------
const E = { bas: $('#monde-descendre'), danse: $('#monde-danse'), saut: $('#monde-saut'), aura: $('#monde-aura'), boule: $('#monde-boule'), notes: $('#monde-notes'), cri: $('#monde-cri'), aide: $('#monde-aide'), joy: $('#monde-joy'), son: $('#monde-son') };
const appui = new Set(), joy = { x: 0, y: 0, id: null }, TC = { KeyW: 'h', KeyZ: 'h', ArrowUp: 'h', KeyS: 'b', ArrowDown: 'b', KeyA: 'g', KeyQ: 'g', ArrowLeft: 'g', KeyD: 'd', ArrowRight: 'd', ShiftLeft: 'vite', ShiftRight: 'vite' }, DESC = ['KeyC', 'KeyX', 'PageDown'];
const dire = (t) => { E.cri.textContent = t; E.cri.className = ''; void E.cri.offsetWidth; E.cri.classList.add('on'); };
const compte = () => { E.notes.textContent = `${notes}/${bulles.length}`; };
const majAura = () => { E.aura.setAttribute('aria-pressed', String(auraOn)); E.saut.textContent = auraOn ? 'Monter' : 'Sauter'; E.bas.hidden = !auraOn; if (!auraOn) descend = false; };
const basculer = () => { if (mode !== 'jeu' || !K || seq?.pas < 2) return; if (seq) finArrivee(); auraOn = !auraOn; aura.but = auraOn ? 1 : 0; majAura(); if (auraOn) { danse = null; K.pose('charge', 12); tPose = 0.75; visage('cri'); secousse = 0.55; explosion(0.45, 0.9); petit.feu(V.copy(P).setY(P.y + 0.1), 1.5, sol ? 0.5 : 0, sol, false); siffle(120, 700, 0.6, 0.2); } E.aide.classList.add('vu'); };
const sauter = () => { if (seq?.pas >= 2) finArrivee(); if (sol && mode === 'jeu' && !seq && tb < 0) { vy = auraOn ? 8 : 6.4; sol = false; danse = null; choc(220, 0.1, 0.2); } };
function entrer() { if (mode === 'jeu' || !K) return; reveil(); calmer(); cacher(); mode = 'jeu'; boite.classList.add('jeu'); yaw = face(); pitch = 0.16; cap = yaw + Math.PI; majAura(); compte(); repos(); E.aide.classList.remove('vu'); setTimeout(() => E.aide.classList.add('vu'), 14000); boite.focus({ preventScroll: true }); }
function sortir() { if (mode !== 'jeu') return; finirDuel(); descend = false; if (seq) finArrivee(); tb = -1; lancer = null; orbe.taille(0); auraOn = false; majAura(); haut = false; appui.clear(); joy.x = joy.y = 0; mode = 'menu'; boite.classList.remove('jeu'); vit = 0; menu = 'accueil'; boite.dataset.menu = menu; lieu = 0; const y = P.y; calmer(); P.y = y > 0 ? y : 0; sol = true; aller(COIN.accueil, 0, () => { remplir(); montrer(); }); }
$('#monde-quitter').onclick = sortir; E.danse.onclick = () => danser(); E.aura.onclick = basculer;
E.saut.addEventListener('pointerdown', (e) => { e.preventDefault(); E.saut.setPointerCapture(e.pointerId); haut = true; sauter(); }); for (const n of ['pointerup', 'pointercancel']) E.saut.addEventListener(n, () => { haut = false; }); E.saut.addEventListener('click', (e) => { if (e.detail === 0) sauter(); });
E.bas.addEventListener('pointerdown', (e) => { e.preventDefault(); E.bas.setPointerCapture(e.pointerId); descend = true; }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) E.bas.addEventListener(n, () => { descend = false; }); E.bas.addEventListener('contextmenu', (e) => e.preventDefault()); E.bas.addEventListener('keydown', (e) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); e.stopPropagation(); descend = true; } }); E.bas.addEventListener('keyup', () => { descend = false; });
{ const b = E.boule; b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); tenirBoule(); }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, lacherBoule); b.addEventListener('contextmenu', (e) => e.preventDefault()); b.addEventListener('keydown', (e) => { if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) { e.preventDefault(); e.stopPropagation(); tenirBoule(); } }); b.addEventListener('keyup', (e) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); e.stopPropagation(); lacherBoule(); } }); }
const majSon = () => { E.son.setAttribute('aria-pressed', String(!muet)); E.son.textContent = muet ? 'Son coupé' : 'Son'; }; majSon(); E.son.onclick = () => { couper(); majSon(); };
boite.tabIndex = -1; $('.hud').addEventListener('click', (e) => { if (e.detail > 0 && mode === 'jeu') boite.focus({ preventScroll: true }); }); // la barre d'espace reste au personnage


// ---------- le combat final : quand toutes les notes sont ramassées ----------
let combat = null, coeurs = 5, invu = 0, tDefi = -1, tDuel = 0, tFin = -1, cine = 0, tLibre = 9; const elan = new T.Vector3(), VIES = 5;
const booms = [0, 1, 2].map(() => new Boum(S, uT)); let iBoom = 0;
const X = { duel: $('#monde-duel'), vie: $('#duel-vie'), lent: $('#duel-lent'), barre: $('#duel-barre'), coeurs: $('#duel-coeurs'), fin: $('#duel-fin'), titre: $('#duel-titre'), texte: $('#duel-texte'), encore: $('#duel-encore'), suite: $('#duel-suite'), aide: $('#duel-aide') };
const boss = new Boss(S, { P, R: R_ARENE + 0.1, dire: (t) => dire(t), secouer: (x) => { secousse = Math.max(secousse, x); }, boum: (p, e, grand) => { if (grand) gros.feu(p, e, 1.3, false); else booms[iBoom++ % 3].feu(p, e, 0.45, p.y < 0.6, false); }, blesser: (d, f) => blesser(d, f), debut: () => { combat = 'lutte'; X.aide.classList.remove('vu'); setTimeout(() => X.aide.classList.add('vu'), 9000); K.pose(null, 7); visage('sourire'); }, gagne: () => victoire() });
const enDuel = () => combat === 'lutte' && boss.etat === 'combat';
// quand il s'énerve, un cœur tombe dans l'arène
const soin = (() => { const f = new T.Shape(); f.moveTo(0, -0.42); f.bezierCurveTo(-0.95, 0.2, -0.45, 0.78, 0, 0.34); f.bezierCurveTo(0.45, 0.78, 0.95, 0.2, 0, -0.42); const g = new T.ExtrudeGeometry(f, { depth: 0.16, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 3 }); g.translate(0, 0, -0.08); const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: '#2be36f', fog: false })), e = new T.Mesh(g, new T.MeshBasicMaterial({ color: '#10240f', side: T.BackSide, fog: false })); e.scale.setScalar(1.16); m.add(e); m.visible = false; S.add(m); return m; })(); let phaseVue = 1, secours = 0; // un cœur tombe à chaque changement de phase, et une fois par phase quand il n'en reste que deux
const majSoin = (dt) => { if (boss.phase > phaseVue || (coeurs <= 2 && secours < boss.phase && !soin.visible)) { if (boss.phase > phaseVue) phaseVue = boss.phase; else secours = boss.phase; const a = Math.atan2(P.x, P.z) + 2.2; soin.position.set(Math.sin(a) * 5.4, 6, Math.cos(a) * 5.4 + 1); soin.visible = true; } if (!soin.visible) return; soin.position.y += (1 + 0.12 * Math.sin(tv * 3) - soin.position.y) * Math.min(1, dt * 2.5); soin.rotation.y += dt * 2.4; if (Math.hypot(P.x - soin.position.x, P.z - soin.position.z) < 1.1 && P.y < 2.2) { soin.visible = false; coeurs = Math.min(VIES, coeurs + 1); majCoeurs(); [6, 8, 10].forEach((n, i) => setTimeout(() => note(n, 0.3), i * 70)); petit.feu(V.copy(P).setY(P.y + 1), 1.1, 0, false); dire('+1 cœur'); } };
const coeurSvg = '<svg viewBox="0 0 24 22" aria-hidden="true"><path d="M12 20.5 2.8 11.4a5.6 5.6 0 0 1 0-7.9 5.6 5.6 0 0 1 7.9 0L12 4.8l1.3-1.3a5.6 5.6 0 0 1 7.9 7.9z"/></svg>';
const majCoeurs = () => { X.coeurs.innerHTML = Array.from({ length: VIES }, (_, i) => `<i class="${i < coeurs ? 'plein' : ''}">${coeurSvg}</i>`).join(''); X.coeurs.setAttribute('aria-label', `Ta vie : ${coeurs} sur ${VIES}`); };
function defier() {
  if (mode !== 'jeu' || !K) return; if (seq) finArrivee(); tDefi = -1; tFin = -1; combat = 'arrive'; coeurs = VIES; invu = 0; tDuel = 0; phaseVue = 1; secours = 0; soin.visible = false; danse = null; tb = -1; lancer = null; orbe.taille(0); auraOn = false; haut = descend = false; appui.clear(); joy.x = joy.y = 0; majAura(); elan.set(0, 0, 0); X.fin.hidden = true; X.duel.hidden = X.coeurs.hidden = false; X.aide.classList.add('vu'); E.aide.classList.add('vu'); boite.classList.add('duel'); majCoeurs(); X.vie.style.width = X.lent.style.width = '0%';
  if (Math.hypot(P.x, P.z) > R_ARENE - 1 || P.z < 1) { flash(0.8); siffle(1600, 200, 0.4, 0.2); petit.feu(V.copy(P).setY(P.y + 0.9), 1.2, 0, false); P.set(0, 0, 5.4); recale = true; } P.y = 0; vy = vit = 0; sol = true; pivot.rotation.x = 0; pivot.visible = true; yaw = 0; pitch = 0.17; cap = Math.PI; K.pose('charge', 6); visage('cri'); boss.entrer(); musique(1);
}
function finirDuel() { if (!combat && tDefi < 0) return; tDefi = -1; tFin = -1; combat = null; cine = 0; soin.visible = false; boss.ranger(); musique(0); X.duel.hidden = X.coeurs.hidden = X.fin.hidden = true; X.aide.classList.add('vu'); boite.classList.remove('duel'); pivot.visible = true; elan.set(0, 0, 0); invu = 0; if (coeurs <= 0) K.pose(null, 6); if (notes === bulles.length) { notes = 0; compte(); for (const b of bulles) b.la = true; } }
function blesser(d, f = 1) {
  if (combat !== 'lutte' || invu > 0 || boss.etat !== 'combat') return; coeurs--; invu = 1.9; majCoeurs(); if (tb >= 0) { tb = -1; orbe.taille(0); } danse = null; d.y = 0; if (d.lengthSq() < 0.001) d.set(0, 0, 1); elan.copy(d).normalize().multiplyScalar(9 * f); vy = 4.6; sol = false; secousse = 0.9; choc(120, 0.2, 0.6); siffle(620, 140, 0.35, 0.3); visage('cri'); boite.classList.remove('coup'); void boite.offsetWidth; boite.classList.add('coup'); navigator.vibrate?.(60);
  if (coeurs <= 0) { combat = 'perdu'; tFin = 1.5; auraOn = false; majAura(); aura.but = 0; boss.etat = 'gagne'; boss.t = 0; boss.vider(); K.pose('atterrit', 9); dire('K.O.'); musique(0); siffle(420, 50, 1.6, 0.35); }
}
function victoire() { combat = 'gagne'; soin.visible = false; tFin = 2.4; auraOn = false; majAura(); aura.but = 0.5; K.pose(null, 6); visage('sourire'); danser('dougie'); dire('Victoire !'); musique(0); X.duel.hidden = true; fete(V.copy(P).setY(2)); [0, 2, 4, 5, 7, 9, 10].forEach((n, i) => setTimeout(() => note(5 + n, 0.3), i * 90)); }
const ouvrirFin = () => { const g = combat === 'gagne', s = Math.round(tDuel); X.titre.textContent = g ? 'Moins Trois est K.O.' : 'Il t’a eu'; X.texte.textContent = g ? `Battu en ${s >= 60 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`}, avec ${coeurs} cœur${coeurs > 1 ? 's' : ''} sur ${VIES}.` : boss.vie < 0.34 ? 'Il ne lui restait presque rien.' : 'Saute les ondes et frappe quand sa gueule reste ouverte.'; X.encore.textContent = g ? 'Rejouer le combat' : 'Revanche'; X.suite.textContent = g ? 'Continuer' : 'Abandonner'; X.fin.hidden = false; X.fin.focus({ preventScroll: true }); setTimeout(() => { if (document.activeElement === X.fin) X.encore.focus({ preventScroll: true }); }, 1200); if (g) fete(V.copy(P).setY(2)); };
X.encore.onclick = () => { boite.focus({ preventScroll: true }); defier(); }; X.suite.onclick = () => { finirDuel(); aura.but = 0; danse = null; visage('sourire'); boite.focus({ preventScroll: true }); };
// une boule d'énergie file vers lui, et casse les fausses notes au passage
const toucheBoss = (b, dt) => {
  for (const n of boss.notes) if (n.m.visible && n.m.position.distanceTo(b.m.position) < 0.95) { n.m.visible = b.m.visible = false; petit.feu(n.m.position, 0.9, 0, false); note(12, 0.2); return true; }
  const c = boss.cible, l = b.v.length(); V.copy(c).sub(b.m.position); const d = V.length(); if (d < 2.3) { b.m.visible = false; petit.feu(b.m.position, 1.3, 0, false); boss.toucher(0.0024); return true; } b.v.lerp(V.multiplyScalar(l / d), Math.min(1, dt * 7)).setLength(l); b.m.lookAt(H.copy(b.m.position).add(b.v)); return false;
};
function majDuel(dt) {
  if (tDefi > 0 && (tDefi -= dt) <= 0) defier(); if (!combat) { cine = 0; return; } tLibre += dt; if (combat === 'lutte' && boss.etat === 'combat') tDuel += dt;
  cine += ((combat === 'arrive' && boss.t > 0.2 && boss.t < 4.6 ? 1 : 0) - cine) * Math.min(1, dt * 4.5); invu = Math.max(0, invu - dt); if (combat === 'lutte') { pivot.visible = invu <= 0 || Math.floor(invu * 14) % 2 === 0; if (invu <= 0.9 && invu + dt > 0.9) visage('sourire'); } else pivot.visible = true;
  if (combat === 'lutte' && tLibre > 1.1 && !calme) { const b = boss.pos, l = Math.hypot(P.x - b.x, P.z - b.z); if (l > 2.5) yaw += angle(yaw, Math.atan2(P.x - b.x, P.z - b.z)) * Math.min(1, dt * 2.6); pitch += (0.19 - pitch) * Math.min(1, dt * 1.5); }
  boss.maj(dt, tv); const v = combat === 'arrive' ? borne((boss.t - 3.9) / 1.2) : boss.vie; X.vie.style.width = v * 100 + '%'; const l = parseFloat(X.lent.style.width) / 100 || 0; X.lent.style.width = (v > l ? v : l + (v - l) * Math.min(1, dt * 1.8)) * 100 + '%'; X.barre.setAttribute('aria-valuenow', Math.round(boss.vie * 100)); X.duel.classList.toggle('ouvert', boss.essouffle === true); if (combat === 'lutte') { musique(boss.phase); majSoin(dt); }
  if (combat === 'gagne') { cap += angle(cap, yaw) * Math.min(1, dt * 6); pitch += (0.06 - pitch) * Math.min(1, dt * 2); }
  if (tFin > 0 && (tFin -= dt) <= 0) ouvrirFin();
}

// ---------- clavier, molette, doigt ----------
const colonne = (c) => [...cotes[c].querySelectorAll('button')];
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; const actif = document.activeElement?.closest?.('a,button');
  if (mode === 'jeu') { if (e.code === 'Escape') return sortir(); if (TC[e.code]) { appui.add(TC[e.code]); e.preventDefault(); } else if (e.code === 'Space') { if (actif) return; e.preventDefault(); haut = true; if (!e.repeat) sauter(); } else if (DESC.includes(e.code)) { e.preventDefault(); descend = true; } else if (e.repeat) return; else if (e.code === 'KeyR') basculer(); else if (e.code === 'KeyG') tenirBoule(); else if (e.code === 'KeyT') { if (!combat) arrivee(); } else if (e.code === 'KeyF') danser(); return; }
  if (seq && ['Escape', 'Enter', 'Space'].includes(e.code)) { e.preventDefault(); return finArrivee(); }
  if (e.code === 'Escape') { if (menu !== 'accueil') bRetour.click(); return; }
  const h = { ArrowLeft: -1, ArrowRight: 1 }[e.code], v = { ArrowUp: -1, ArrowDown: 1 }[e.code]; if (!h && !v) return; e.preventDefault(); if (trajet) return;
  if (menu === 'explorer') return voyager(h || v);
  const c = [0, 1].find((k) => colonne(k).includes(actif)), i = c === undefined ? 0 : colonne(c).indexOf(actif); if (h) { const L = colonne(h > 0 ? 1 : 0); L[Math.min(i, L.length - 1)]?.focus(); } else { const L = colonne(c ?? 0); L[c === undefined ? 0 : (i + v + L.length) % L.length]?.focus(); }
});
boite.addEventListener('click', (e) => { if (mode === 'jeu' && e.detail > 0 && e.target.closest('button') && !X.fin.contains(e.target)) boite.focus({ preventScroll: true }); }); // après un clic à la souris, Espace fait sauter le personnage et n'appuie plus sur le bouton
addEventListener('keyup', (e) => { if (TC[e.code]) appui.delete(TC[e.code]); if (e.code === 'KeyG' && mode === 'jeu') lacherBoule(); if (e.code === 'Space') haut = false; if (DESC.includes(e.code)) descend = false; }); addEventListener('blur', () => { appui.clear(); haut = descend = false; });
// faire défiler : il s'envole vers le lieu suivant ; dans les danses, il change de danse
let roue = 0, tRoue = 0; const defiler = (k) => { reveil(); if (mode !== 'menu' || trajet || !K) return; if (seq) return finArrivee(); if (menu === 'danses') return danser(DANSES[(DANSES.indexOf(danse) + k + DANSES.length) % DANSES.length]); if (menu !== 'pouvoirs') voyager(k); };
boite.addEventListener('wheel', (e) => { e.preventDefault(); const t = performance.now(); if (mode === 'jeu') { return; } if (t - tRoue > 260) roue = 0; tRoue = t; if (trajet) { roue = 0; return; } roue += e.deltaMode ? e.deltaY * 24 : e.deltaY; if (Math.abs(roue) > 70) { const k = Math.sign(roue); roue = 0; defiler(k); } }, { passive: false });
let orbite = 0, tOrbite = 9; const doigts = new Map(), souris = { x: 0, y: 0 };
addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; souris.x = e.clientX / innerWidth * 2 - 1; souris.y = e.clientY / innerHeight * 2 - 1; });
toile.addEventListener('pointerdown', (e) => { reveil(); toile.setPointerCapture(e.pointerId); const g = mode === 'jeu' && e.pointerType !== 'mouse' && e.clientX < LW * 0.5 && joy.id === null; if (g) { joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; E.joy.style.cssText = `left:${e.clientX}px;top:${e.clientY}px`; E.joy.classList.add('on'); } doigts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, d: 0, t: performance.now(), g }); });
toile.addEventListener('pointermove', (e) => { const f = doigts.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; f.d += Math.abs(dx) + Math.abs(dy); if (f.g) { let x = (e.clientX - joy.ox) / 52, y = (e.clientY - joy.oy) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } joy.x = x; joy.y = y; E.joy.style.setProperty('--x', x * 34 + 'px'); E.joy.style.setProperty('--y', y * 34 + 'px'); } else if (mode === 'jeu') { tLibre = 0; yaw -= dx * 0.0052; pitch = borne(pitch + dy * 0.0035, -0.12, 0.95); } else { orbite -= dx * 0.008; tOrbite = 0; if (e.pointerType === 'touch') { souris.x = borne((e.clientX / LW) * 2 - 1, -1, 1); souris.y = 0; } } });
const lacher = (e) => { const f = doigts.get(e.pointerId); if (!f) return; doigts.delete(e.pointerId); if (f.g) { joy.id = null; joy.x = joy.y = 0; E.joy.classList.remove('on'); E.joy.style.setProperty('--x', '0px'); E.joy.style.setProperty('--y', '0px'); } if (e.type !== 'pointerup' || mode === 'jeu') return; const dx = f.x - f.x0, dy = f.y - f.y0; if (e.pointerType !== 'mouse' && Math.abs(dy) > 46 && Math.abs(dy) > 1.4 * Math.abs(dx)) return defiler(dy < 0 ? 1 : -1); if (f.d < 9) { if (seq) return finArrivee(); if (acte && !boite.classList.contains('ouvert')) { calmer(); P.copy(COIN[menu] || LIEUX[lieu].p); if (menu === 'explorer') P.copy(LIEUX[lieu].p); return montrer(); } if (!trajet && !acte && Math.abs(e.clientX - ecran.x) < ecran.m * 0.5 && Math.abs(e.clientY - ecran.y) < ecran.m) surprise(); } };
toile.addEventListener('pointerup', lacher); toile.addEventListener('pointercancel', lacher);
let iSur = 0; const surprise = () => { const n = iSur++ % 3; if (n === 1) danser(); else lancerActe([[0, () => { K.pose('charge', 14); hurler(); }], [1.1, () => { K.pose('fier', 7); visage('sourire'); aura.but = 0.4; }]], 1.2, 2.6); }; // on le touche : il réagit

// ---------- caméra : elle tourne autour de lui et ne le quitte jamais ----------
const rig = { a: 0, p: 0.03, d: 6, hp: 1.1, hl: 1, c: P.clone() }; let recale = true, LW = 1, LH = 1, recul = 0, mesure = true;
const taille = () => { LW = Math.max(1, toile.clientWidth); LH = Math.max(1, toile.clientHeight); R.setPixelRatio(finesse); R.setSize(LW, LH, false); cam.aspect = LW / LH; cam.fov = cam.aspect < 0.8 ? 50 : 40; cam.updateProjectionMatrix(); mesure = true; };
new ResizeObserver(() => { taille(); if (pret) R.render(S, cam); }).observe(toile);
const CADRE = { accueil: [4.45, 0.02, 0.95], pouvoirs: [5.5, -0.02, 1.1], danses: [4.9, 0.0, 0.92], explorer: [5.4, 0.1, 1.05] };
function majCamera(dt) {
  const po = cam.aspect < 0.8, bl = tb > 0.3 ? orbe.r : lancer ? lancer.r * (1 - borne(lancer.t * 1.4)) : 0; recul += (bl * (po ? 3.6 : 4.2) - recul) * Math.min(1, dt * 4); let a, p, d, hp, hl, ka = 4.5, kd = 3.4, kc = 11;
  if (mode === 'jeu') { a = yaw; p = pitch; d = (po ? 6.4 : 5.7) + (combat ? 1.7 : 0) + recul + (auraOn && !sol ? 1.6 : 0) + (seq && seq.t < 1.6 ? 2.2 : 0); hp = 1.3; hl = (po ? 1.1 : 1.8) + bl * 0.9 + (combat === 'gagne' ? 0.75 : 0) + (seq && seq.t < 1.6 ? 1.6 : 0); ka = 14; kc = 14; if (!pivot.visible) kc = 20; }
  else if (trajet?.type === 'vol') { a = Math.atan2(trajet.de.x - trajet.a.x, trajet.de.z - trajet.a.z) - trajet.cote * 0.5; p = 0.16; d = po ? 7 : 6.2; hp = 1; hl = 0.95; ka = 2.6; kc = po ? 16 : 11; const u = trajet.t / trajet.d; if (u > 0.72) { a = trajet.f; ka = 2.4; } }
  else { const [cd, cp, ch] = CADRE[menu]; if (tOrbite > 1.6) orbite *= Math.exp(-dt * 1.6); a = face() + orbite + (calme ? 0 : Math.sin(tv * 0.25) * 0.09 + souris.x * 0.12); p = cp + (calme ? 0 : souris.y * 0.035); d = cd * (po ? 1.24 : 1) + recul; hp = 1.15; hl = ch + bl * (po ? 0.62 : 0.72); ka = tOrbite < 0.4 ? 14 : 3.8;
    if (acte && P.y > 0.3) { d += 2; hl = 1.0; kc = po ? 9 : 5.5; }
    if (seq) { ka = 9; if (seq.t < 1.6) { d += 1.6; hl += 1.1; kd = 9; } else if (seq.t > 2.4 && seq.t < 4.8) { d *= 0.86; p -= 0.03; kd = 5; } } }
  const k = (q) => (recale ? 1 : 1 - Math.exp(-dt * q)); rig.a += angle(rig.a, a) * k(ka); rig.p += (p - rig.p) * k(ka); rig.d += (d - rig.d) * k(kd); rig.hp += (hp - rig.hp) * k(kd); rig.hl += (hl - rig.hl) * k(kd * 1.4); rig.c.lerp(W.set(P.x, P.y * 0.96, P.z), k(kc)); recale = false;
  const c = Math.cos(rig.p); cam.position.set(rig.c.x + Math.sin(rig.a) * rig.d * c, Math.max(0.3, rig.c.y + rig.hp + Math.sin(rig.p) * rig.d), rig.c.z + Math.cos(rig.a) * rig.d * c);
  if (secousse > 0.02 && !calme) { const q = secousse * secousse * 0.2; cam.position.x += (Math.random() - 0.5) * q; cam.position.y += (Math.random() - 0.5) * q; } H.set(rig.c.x, rig.c.y + rig.hl, rig.c.z); if (cine > 0.001) { const u = doux(cine), b = boss.g.position; cam.position.lerp(W.set(Math.sin(tv * 0.3) * 1.2 + 4.2, 2.1, po ? 9.5 : 6.4), u); H.lerp(W.set(b.x, Math.min(b.y, 4.2) + 0.3, b.z), u); } cam.lookAt(H); cam.updateMatrixWorld(); ciel.position.copy(cam.position);
  soleil.target.position.set(P.x, 0, P.z - 3 * Math.cos(rig.a)); soleil.position.copy(soleil.target.position).add(SOL);
}
// les choix suivent sa position à l'écran, avec un petit retard
const ecran = { x: 0, y: 0, m: 200, e: 0, vx: 0 }, dims = [[0, 0], [0, 0]]; let tLien = 0;
function majChoix(dt) {
  if (mode !== 'menu') return; H.set(P.x, P.y + 0.92, P.z).project(cam); const x = (H.x + 1) / 2 * LW, y = (1 - H.y) / 2 * LH, dist = cam.position.distanceTo(W.set(P.x, P.y + 0.92, P.z)), m = LH / (2 * Math.tan(cam.fov * Math.PI / 360) * dist), k = calme ? 1 : 1 - Math.exp(-dt * 9), po = LW < 720;
  const x0 = ecran.x; ecran.x += (x - ecran.x) * k; ecran.y += (y - ecran.y) * k; ecran.m += (m - ecran.m) * k; ecran.vx += ((ecran.x - x0) / Math.max(dt, 0.001) - ecran.vx) * 0.2; const e = 0.05 * aura.f + orbe.r * 0.16; ecran.e += (e - ecran.e) * k; if (dt === 0) return;
  if (mesure) { cotes.forEach((u, c) => { dims[c] = [u.offsetWidth, u.offsetHeight]; }); mesure = false; }
  const demi = ecran.m * ((po ? 0.40 : 0.64) + ecran.e) + (po ? 4 : LW * 0.022), pen = borne(ecran.vx / 900, -0.12, 0.12) * 57;
  cotes.forEach((u, c) => { const s = c ? 1 : -1, [w, h] = dims[c]; let X = ecran.x + s * demi - (c ? 0 : w); X = borne(X, po ? 10 : 24, LW - w - (po ? 10 : 24)); const flot = calme ? 0 : Math.sin(tv * 1.1 + c * 2) * (po ? 3 : 6), Y = borne(ecran.y - h * 0.5 + (po ? LH * 0.02 : 0) + flot, 74, LH - h - 84); u.style.transform = `translate3d(${X.toFixed(1)}px,${Y.toFixed(1)}px,0) perspective(700px) rotateY(${(s * -(po ? 10 : 17) + pen + souris.x * -5).toFixed(2)}deg)`; });
  // éclair entre sa main et le choix visé
  tLien -= dt; if (!survol || acte || trajet || seq) { if (lien[0].getAttribute('d')) lien.forEach((q) => q.setAttribute('d', '')); } else if (tLien < 0) { tLien = 0.05; const r = survol.b.getBoundingClientRect(), s = survol.cote; let best = null; for (const c of ['Left', 'Right']) { K.main(c, H).project(cam); const hx = (H.x + 1) / 2 * LW, hy = (1 - H.y) / 2 * LH; if (!best || s * hx > s * best[0]) best = [hx, hy]; } const bx = s > 0 ? r.left - 2 : r.right + 2, by = r.top + r.height / 2, n = 9, z = []; for (let i = 0; i <= n; i++) { const u = i / n, j = Math.sin(Math.PI * u) * 13; z.push(`${(mel(best[0], bx, u) + (Math.random() - 0.5) * j).toFixed(1)} ${(mel(best[1], by, u) + (Math.random() - 0.5) * j * 2).toFixed(1)}`); } const d = s * (bx - best[0]) > 8 ? 'M' + z.join('L') : ''; lien.forEach((q) => q.setAttribute('d', d)); }
}

// ---------- boucle ----------
let regY = 0, regP = 0, leve = 0;
function etape(dt) {
  uT.value += dt; tv += dt; tOrbite += dt;
  if (mode === 'jeu') majJeu(dt); else majMenu(dt);
  if (seq) jouerArrivee(dt); majPouvoirs(dt); perso.rotation.y = cap;
  if (mixer) { mixer.update(dt); K.appliquer(dt); const suit = mode === 'menu' && !seq && !trajet && P.y < 0.1 && !calme, vy_ = suit ? borne(angle(cap, rig.a) + (survol ? survol.cote * 0.3 : souris.x * 0.55), -0.75, 0.75) * (danse ? 0.4 : 1) : 0, vp = suit ? borne(souris.y * 0.22 + 0.02, -0.2, 0.26) * (danse ? 0.3 : 1) : 0; regY += (vy_ - regY) * Math.min(1, dt * 7); regP += (vp - regP) * Math.min(1, dt * 7); leve += ((courant === clips.nod && !K.but ? -0.46 : 0) - leve) * Math.min(1, dt * 6); K.regard(regY, regP + leve); } // au repos il garde la tête haute
  // le vent vient de la gauche de l'écran et souffle un peu vers le fond
  if (tissus) { tissus.montrer(pivot.visible); if (pivot.visible) { perso.updateMatrixWorld(true); const c = Math.cos(rig.a), s = Math.sin(rig.a), q = calme ? 0.4 : 1; vent.set((c * 1.5 - s * 0.7) * q, 0.12, (-s * 1.5 - c * 0.7) * q); tissus.maj(dt, P, vent, aura.f, bord(P.x, P.z) < 0.2 && P.y > -0.5 ? 0.03 : -99); } }
  for (const b of bulles) { if (!b.la) continue; b.G.visible = mode === 'jeu' || Math.hypot(P.x - b.x, P.z - b.z) > 9; b.G.position.y = 1.05 + 0.14 * Math.sin(tv * 1.5 + b.p); b.n.rotation.y += dt * 1.4; if (Math.hypot(P.x - b.x, P.z - b.z) < 0.95 && P.y < 1.9 && mode === 'jeu') { b.la = false; b.G.visible = false; notes++; compte(); note(6 + notes, 0.34); choc(900, 0.07, 0.15); fete(b.G.position); if (notes === bulles.length) { danser('final'); dire('Toutes les notes !'); tDefi = 2.2; } } }
  majDecor(dt, tv, aura.f, calme); majCamera(dt); majChoix(dt);
}
function majMenu(dt) {
  if (trajet) return majTrajet(dt); if (acte) majActe(dt); if (!mixer || seq || trajet) return;
  if (!acte) {
    cap += angle(cap, face() + (survol && !survol.x.voir ? survol.cote * 0.32 : 0) + (danse ? 0 : orbite * 0.5)) * Math.min(1, dt * 7);
    // laissé tranquille, il s'occupe : il hoche la tête, danse, puis fait monter son aura
    if (danse) { tDanse += dt; if (tDanse > (menu === 'danses' ? 1e9 : phrase(danse)) && !survol) { danse = null; tVie = 0; tour++; } } else if (!survol && !calme) { tVie += dt; if (tVie > 6.5 && tb < 0 && !lancer) { if (tour % 3 === 2 && menu !== 'explorer') { tour++; POUVOIRS.transfo(); } else danser(); } }
  } else if (P.y < 0.1 && !lancer && !(tb >= 0) && tPose <= 0 && !acte.dos) cap += angle(cap, rig.a) * Math.min(1, dt * 7);
  if (danse) jouer(danse, 0.25); else repos();
}
function majJeu(dt) {
  if (combat && combat !== 'lutte') { majDuel(dt); vit = 0; if (!sol && combat !== 'arrive') { vy -= 17 * dt; P.y = Math.max(0, P.y + vy * dt); if (P.y <= 0) { sol = true; vy = 0; } } if (mixer) { if (danse) jouer(danse); else repos(); } return; }
  majDuel(dt);
  let x = (appui.has('d') ? 1 : 0) - (appui.has('g') ? 1 : 0) + joy.x, y = (appui.has('b') ? 1 : 0) - (appui.has('h') ? 1 : 0) + joy.y; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  if (seq) { if (l > 0.2 && seq.pas >= 2) finArrivee(); else x = y = 0; }
  const f = seq ? 0 : Math.min(1, l), fige = tb > 0.3 || (lancer && lancer.t <= 0), air = !sol && auraOn, veut = fige ? 0 : f * (joy.id !== null ? (f > 0.75 ? 6.4 : 3.2) : appui.has('vite') ? 7.6 : 5.2) * (air ? 1.9 : auraOn ? 1.45 : 1); vit += (veut - vit) * Math.min(1, dt * (air ? 3.5 : 9));
  if (f > 0.08 && !fige) { cap += angle(cap, Math.atan2(x, y) + yaw) * Math.min(1, dt * (air ? 6 : 11)); danse = null; }
  if (vit > 0.05) { const nx = P.x + Math.sin(cap) * vit * dt, nz = P.z + Math.cos(cap) * vit * dt, libre = (a, b) => (combat ? Math.hypot(a, b) < R_ARENE - 0.7 : P.y > 0.25 || auraOn && !sol ? Math.hypot(a, b) < 78 : bord(a, b) < -0.3); if (libre(nx, nz)) { P.x = nx; P.z = nz; } else if (libre(nx, P.z)) P.x = nx; else if (libre(P.x, nz)) P.z = nz; }
  if (elan.lengthSq() > 0.01) { const nx = P.x + elan.x * dt, nz = P.z + elan.z * dt; if (Math.hypot(nx, nz) < R_ARENE - 0.7) { P.x = nx; P.z = nz; } elan.multiplyScalar(Math.exp(-dt * 5)); }
  if (!sol) {
    if (auraOn) { const but = haut && descend ? 0 : haut ? 6.5 : descend ? -8.5 : P.y > 0.6 ? 0 : -3; /* il garde sa hauteur tant qu'on ne lui demande rien */ vy += (but - vy) * Math.min(1, dt * 4.5); if (P.y > (combat ? 6 : 19) && vy > 0) vy = 0; } else vy -= 17 * dt;
    P.y += vy * dt; if (P.y <= 0 && P.y > -1.2 && bord(P.x, P.z) < -0.05) { const fort = vy < -9.5; P.y = 0; vy = 0; sol = true; dernier = -1; if (fort) { K.pose('atterrit', 30); tPose = 0.55; impact(1.7, 0.7); } else choc(90, 0.12, 0.3); } else if (P.y < -16) { yaw = 0; pitch = 0.16; arrivee(); recale = true; }
  }
  const penche = air && vit > 3 ? borne((vit - 3) / 7) * 1.12 : 0; pivot.rotation.x += (penche - pivot.rotation.x) * Math.min(1, dt * 6); if (air && tPose <= 0 && tb < 0 && !lancer) { K.pose(penche > 0.35 ? 'fonce' : 'plane', 7); enVol = true; } else if (enVol && !air) { enVol = false; if (tPose <= 0) K.pose(null, 9); }
  if (sol) { const k = toucheSous(P.x, P.z); if (k !== dernier) { dernier = k; if (k >= 0) { touches[k].e = 1; note(k % 15); } } }
  if (danse) { tDanse += dt; if (tDanse > phrase(danse)) danse = null; }
  if (mixer) { if (danse) jouer(danse); else if (!sol) jouer('hype', 0.12); else if (vit > 4.2) { jouer('course', 0.15); clips.course.timeScale = vit / 5.4; } else if (vit > 0.5) { jouer('jog', 0.15); clips.jog.timeScale = borne(vit / 3.2, 0.6, 1.4); } else repos(); }
}
let avant = performance.now(), lent = 0, nImg = 0, pret = false;
const boucle = (t) => { requestAnimationFrame(boucle); const dt = Math.min(0.05, (t - avant) / 1000); avant = t; if (document.hidden || dt <= 0) return; etape(dt); R.render(S, cam); nImg++; lent = lent * 0.95 + dt * 0.05; if (nImg % 90 === 0 && lent > 0.03 && finesse > 0.9) { reduire(); taille(); R.render(S, cam); } };
await Promise.race([document.fonts.load('900 80px "Big Shoulders Display"', '+3 Éà'), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
ecrireEmbleme(); taille(); compte(); remplir(); majCamera(0); pret = true; boite.classList.add('charge'); boite.dataset.menu = menu; requestAnimationFrame(boucle);
venir().catch((e) => { console.error(e); charge.textContent = 'Le personnage n’a pas pu se charger. Recharge la page.'; charge.hidden = false; });
if (location.hash === '#test') window.MONDE = { boss, soin, defier, blesser, bas: (v) => { descend = v; }, get duel() { return { combat, coeurs, invu, tDuel, vie: boss.vie, etat: boss.etat, act: boss.act?.n, phase: boss.phase }; }, tous() { bulles.forEach((b) => { b.la = false; b.G.visible = false; }); const b = bulles[0]; b.la = true; notes = bulles.length - 1; P.set(b.x, 0, b.z); }, etape, R, S, cam, perso, LIEUX, POUVOIRS, ouvrir, voyager, entrer, sortir, danser, arrivee, basculer, tenirBoule, lacherBoule, loin, aura, orbe, rig, viserN(c, i) { const b = colonne(c)[i]; b.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' })); }, viserRien() { viser(null); }, haut(b) { haut = b; if (b) sauter(); }, marche(k, b) { b ? appui.add(k) : appui.delete(k); }, get etat() { return { mode, menu, lieu, notes, danse, sol, seq: seq?.t, acte: acte?.t, trajet: trajet?.t, auraOn, tb, p: P.toArray().map((q) => +q.toFixed(2)), tri: R.info.render.triangles, img: R.info.render.calls }; } };
