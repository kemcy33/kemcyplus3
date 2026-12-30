// Vrais tissus : la cape et les pans de la ceinture. Une grille de points reliés, poussée par le vent, le vol et l'aura.
import * as T from 'three';
import { toon } from './heros.js';

const ENCRE = '#120d10', ARC = ['#ff5f6d', '#ff9f43', '#ffd93d', '#4fd66b', '#3fa9ff', '#7b6bff', '#ff6fc5'];
const image = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
const bord = (c, w, h, e, coul) => { c.strokeStyle = coul; c.lineWidth = e * 2; c.strokeRect(0, 0, w, h); };
const plus3 = (c, x, y, t) => { c.font = `900 ${t}px "Big Shoulders Display", Impact, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = t * 0.10; c.strokeStyle = ENCRE; c.strokeText('+3', x, y); c.fillStyle = '#fbf8f0'; c.fillText('+3', x, y); };
const dehors = () => image(768, 1024, (c, w, h) => { c.fillStyle = '#1b2360'; c.fillRect(0, 0, w, h); c.fillStyle = '#5f86e0'; for (let x = 24; x < w; x += 64) c.fillRect(x, 0, 9, h); plus3(c, w * 0.5, h * 0.46, 430); c.fillStyle = '#22c767'; c.fillRect(0, h - 74, w, 46); bord(c, w, h, 15, ENCRE); });
const dedans = () => image(768, 1024, (c, w, h) => { ARC.forEach((k, i) => { c.fillStyle = k; c.fillRect(i * w / 7, 0, w / 7 + 1, h); }); c.fillStyle = 'rgba(18,13,16,.55)'; for (let i = 1; i < 7; i++) c.fillRect(i * w / 7 - 2, 0, 4, h); bord(c, w, h, 15, ENCRE); });
const pan = () => image(96, 512, (c, w, h) => { c.fillStyle = '#22c767'; c.fillRect(0, 0, w, h); c.fillStyle = '#fbf8f0'; c.fillRect(0, h - 96, w, 12); c.fillRect(0, h - 72, w, 12); bord(c, w, h, 9, ENCRE); });

// un morceau : points d'attache (repère du corps au repos, un os chacun), longueur de chaque colonne, largeur en bas
class Morceau {
  constructor(sk, o) {
    this.nx = o.attaches.length; this.ny = o.rangs; const n = this.n = this.nx * this.ny; this.p = new Float32Array(n * 3); this.q = new Float32Array(n * 3); this.at = o.attaches.map((a) => { const i = sk.bones.findIndex((b) => b.name.endsWith(a.os)); return { b: sk.bones[i], l: new T.Vector3(a.p[0], a.p[1] + 0.17 * Math.min(0.49, Math.max(0, a.p[1] - 0.15)), a.p[2]).applyMatrix4(sk.boneInverses[i]) }; });
    this.w = o.poids || 1; const uv = new Float32Array(n * 2), id = [], L = this.L = []; const lien = (a, b, d, k) => L.push(a, b, d, k);
    for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++) {
      const k = j * this.nx + i, v = j / (this.ny - 1), u = i / (this.nx - 1); uv.set([o.envers ? 1 - u : u, 1 - v], k * 2); const h = o.long(u) / (this.ny - 1), l = T.MathUtils.lerp(o.haut, o.bas, v ** 0.8) / (this.nx - 1);
      if (j) lien(k - this.nx, k, h, 1); if (i && j) lien(k - 1, k, l, 1); if (i && j) { lien(k - this.nx - 1, k, Math.hypot(h, l), 0.5); lien(k - this.nx, k - 1, Math.hypot(h, l), 0.5); } if (j > 1) lien(k - 2 * this.nx, k, 2 * h, o.raide ?? 0.25); if (i > 1 && j) lien(k - 2, k, 2 * l, 0.2);
      if (i && j) id.push(k - this.nx - 1, k - 1, k - this.nx, k - this.nx, k - 1, k);
    }
    const g = this.g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.p, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(id); this.m = new T.Mesh(g, toon(o.dehors, o.dedans)); this.m.frustumCulled = false; this.m.castShadow = true; this.o = o; this.neuf = true;
  }
  poser(dir) { const { p, q, nx, ny } = this; for (let i = 0; i < nx; i++) { V.copy(this.at[i].l).applyMatrix4(this.at[i].b.matrixWorld); for (let j = 0; j < ny; j++) { const k = (j * nx + i) * 3, s = this.o.long(i / (nx - 1)) * j / (ny - 1); p[k] = V.x + dir.x * s * 0.35; p[k + 1] = V.y - s * 0.94; p[k + 2] = V.z + dir.z * s * 0.35; } } q.set(p); this.neuf = false; }
  decaler(d) { for (const a of [this.p, this.q]) for (let i = 0; i < a.length; i += 3) { a[i] += d.x; a[i + 1] += d.y; a[i + 2] += d.z; } }
  pas(h, fx, fy, fz, t, corps, sol) {
    const { p, q, nx, n, L } = this, fr = Math.exp(-h * 1.7), hh = h * h;
    for (let k = nx; k < n; k++) { const i = k * 3, j = (k / nx) | 0, a = Math.sin(t * 5.2 + p[i] * 5 + j * 0.75) * 0.5 + Math.sin(t * 8.3 + p[i + 2] * 7 - j * 0.9 + (k % nx) * 0.5) * 0.5, m = 1 + 0.75 * a; for (let c = 0; c < 3; c++) { const v = (p[i + c] - q[i + c]) * fr; q[i + c] = p[i + c]; p[i + c] += v + (c === 0 ? fx * m : c === 1 ? fy + Math.abs(fx + fz) * 0.10 * a : fz * m) * hh; } }
    for (let e = 0; e < nx; e++) { V.copy(this.at[e].l).applyMatrix4(this.at[e].b.matrixWorld); p[e * 3] = V.x; p[e * 3 + 1] = V.y; p[e * 3 + 2] = V.z; }
    for (let it = 0; it < 7; it++) { for (let e = 0; e < L.length; e += 4) { const a = L[e] * 3, b = L[e + 1] * 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], l = Math.sqrt(x * x + y * y + z * z) || 1e-6, wa = L[e] < nx ? 0 : 1, wb = L[e + 1] < nx ? 0 : 1; if (!(wa + wb)) continue; const s = (l - L[e + 2]) / l * L[e + 3] / (wa + wb); p[a] += x * s * wa; p[a + 1] += y * s * wa; p[a + 2] += z * s * wa; p[b] -= x * s * wb; p[b + 1] -= y * s * wb; p[b + 2] -= z * s * wb; }
      if (it % 2 === 0) for (let k = nx; k < n; k++) { const i = k * 3; for (const c of corps) { const ax = p[i] - c.a.x, ay = p[i + 1] - c.a.y, az = p[i + 2] - c.a.z, u = Math.min(1, Math.max(0, (ax * c.d.x + ay * c.d.y + az * c.d.z) / c.dd)), x = ax - c.d.x * u, y = ay - c.d.y * u, z = az - c.d.z * u, l2 = x * x + y * y + z * z; if (l2 < c.r * c.r && l2 > 1e-9) { const s = c.r / Math.sqrt(l2) - 1; p[i] += x * s; p[i + 1] += y * s; p[i + 2] += z * s; } } if (p[i + 1] < sol) { p[i + 1] = sol; q[i] += (p[i] - q[i]) * 0.3; q[i + 2] += (p[i + 2] - q[i + 2]) * 0.3; } } }
  }
  finir() { this.g.attributes.position.needsUpdate = true; this.g.computeVertexNormals(); }
}
const V = new T.Vector3(), D = new T.Vector3(), VEL = new T.Vector3(), DOS = new T.Vector3();
const CORPS = [['Hips', 'Spine2', 0.172, 0.172], ['LeftUpLeg', 'LeftLeg', 0.135], ['RightUpLeg', 'RightLeg', 0.135], ['LeftLeg', 'LeftFoot', 0.150], ['RightLeg', 'RightFoot', 0.150], ['LeftArm', 'LeftForeArm', 0.105], ['LeftForeArm', 'LeftHand', 0.105], ['RightArm', 'RightForeArm', 0.105], ['RightForeArm', 'RightHand', 0.105]];
export class Tissus {
  constructor(S, racine) {
    let sk; racine.traverse((o) => { if (o.isSkinnedMesh && !sk) sk = o.skeleton; }); this.os = Object.fromEntries(sk.bones.map((b) => [b.name.replace(/^mixamorig:?/, ''), b])); const E = 'LeftShoulder', B = 'Spine2';
    const ligne = [[0.176, 1.045, 0.018, E], [0.182, 1.058, -0.028, E], [0.172, 1.062, -0.072, B], [0.148, 1.062, -0.112, B], [0.116, 1.060, -0.146, B], [0.078, 1.054, -0.170, B], [0.036, 1.048, -0.184, B], [-0.008, 1.044, -0.186, B], [-0.050, 1.038, -0.178, B], [-0.088, 1.030, -0.160, B], [-0.120, 1.020, -0.134, B]];
    this.L = [new Morceau(sk, { attaches: ligne.map(([x, y, z, os]) => ({ os, p: [x, y, z] })), rangs: 15, long: (u) => 1.07 - 0.20 * u * u, haut: 0.44, bas: 1.12, dehors: dehors(), dedans: dedans(), envers: false }),
      ...[[-1, 0.40], [1, 0.33]].map(([s, l]) => new Morceau(sk, { attaches: [{ os: 'Hips', p: [s * 0.016 - 0.021, 0.693, 0.158] }, { os: 'Hips', p: [s * 0.016 + 0.021, 0.693, 0.158] }], rangs: 9, long: () => l, haut: 0.042, bas: 0.050, dehors: pan(), dedans: null, raide: 0.6, lourd: 1 }))];
    for (const m of this.L) S.add(m.m); this.av = null; this.t = 0; this.corps = [...CORPS.map(([a, b, r]) => ({ o: this.os[a], e: this.os[b], r, a: new T.Vector3(), d: new T.Vector3(), dd: 1 })), { tete: true, o: this.os.Head, r: 0.375, a: new T.Vector3(), d: new T.Vector3(0, 0.001, 0), dd: 1 }];
  }
  montrer(v) { for (const m of this.L) m.m.visible = v; if (!v) this.av = null; }
  // vent : direction du souffle ; f : force de l'aura, qui soulève tout
  maj(dt, P, vent, f, sol) {
    if (!this.L[0].m.visible || dt <= 0) return; this.t += dt;
    for (const c of this.corps) { c.a.setFromMatrixPosition(c.o.matrixWorld); if (c.tete) { c.a.copy(V.set(0, 0.325, 0.02).applyMatrix4(c.o.matrixWorld)); c.d.set(0, 0.001, 0); } else c.d.setFromMatrixPosition(c.e.matrixWorld).sub(c.a); c.dd = Math.max(c.d.lengthSq(), 1e-8); }
    if (!this.av) { this.av = P.clone(); for (const m of this.L) m.neuf = true; } D.subVectors(P, this.av); this.av.copy(P); const saut = D.length() > 1.6; VEL.lerp(V.copy(D).divideScalar(dt), saut ? 0 : Math.min(1, dt * 14)); if (saut) VEL.set(0, 0, 0); const vl = VEL.length(), k = vl > 7 ? 7 / vl : 1;
    for (const m of this.L) { if (m.neuf) m.poser(vent); else m.decaler(D); }
    DOS.setFromMatrixColumn(this.os.Spine2.matrixWorld, 2).setY(0).normalize().negate(); // l'aura gonfle la cape vers l'arrière
    const n = Math.min(5, Math.max(1, Math.ceil(dt * 80))), h = dt / n, raf = 0.75 + 0.45 * Math.sin(this.t * 0.9) + 0.25 * Math.sin(this.t * 2.3);
    for (const m of this.L) { const l = m.o.lourd ? 0.55 : 1, fx = (vent.x * raf * 4.6 - VEL.x * k * 3.0) * l, fz = (vent.z * raf * 4.6 - VEL.z * k * 3.0) * l, fy = -7.5 + (vent.y * raf * 4.6 - VEL.y * k * 1.6) * l + f * 7.4 * l * (0.85 + 0.3 * Math.sin(this.t * 13)), ex = DOS.x * f * 15 * l, ez = DOS.z * f * 15 * l; for (let i = 0; i < n; i++) m.pas(h, fx + ex, fy, fz + ez, this.t + i * h, this.corps, sol); m.finir(); }
  }
}
