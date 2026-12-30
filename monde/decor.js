// Le décor : ciel, arc-en-ciel, arène, piano, îles. Tout est construit ici, sans image.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const $ = (s) => document.querySelector(s);
const toile = $('#monde-toile');
const D = JSON.parse($('#monde-data').textContent);
const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
const tactile = matchMedia('(pointer: coarse)').matches;
const borne = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mel = (a, b, u) => a + (b - a) * u;
const hasard = ((s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; })(33);
// ---------- plan du monde ----------
export const R_ARENE = 10.4, R_CENTRE = 12.6, R_ILE = 5.6, DIST = 30, DEMI_ROUTE = 1.55;
const ARC = ['#ff5d5d', '#ff9f43', '#ffe45e', '#5fdc7a', '#4fb4ff', '#b07cff', '#ff7ac0'];
export const iles = D.iles.map((r, i, L) => {
  const a = (52 + (256 / (L.length - 1)) * i) * Math.PI / 180;
  return { ...r, a, x: Math.sin(a) * DIST, z: -Math.cos(a) * DIST, dx: Math.sin(a), dz: -Math.cos(a) };
});
// distance signée au sol praticable (négatif = dessus)
export const bord = (x, z) => {
  let d = Math.hypot(x, z) - R_CENTRE;
  for (const s of iles) {
    d = Math.min(d, Math.hypot(x - s.x, z - s.z) - R_ILE);
    const l = borne(x * s.dx + z * s.dz, R_CENTRE - 2, DIST - R_ILE + 2);
    d = Math.min(d, Math.hypot(x - s.dx * l, z - s.dz * l) - DEMI_ROUTE);
  }
  return d;
};

// ---------- rendu ----------
export const R = new T.WebGLRenderer({ canvas: toile, antialias: true, powerPreference: 'high-performance' });
export let finesse = Math.min(devicePixelRatio || 1, tactile ? 1.6 : 2);
R.setPixelRatio(finesse);
R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
R.toneMapping = T.NoToneMapping;
export const S = new T.Scene(), cam = new T.PerspectiveCamera(42, 1, 0.1, 400);
S.fog = new T.Fog('#c3d3fb', 55, 170);
export const uT = { value: 0 }, uNuit = { value: 0 }, uRouge = { value: 0 };
const mat = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.75, ...o });
const poser = (g, m, x = 0, y = 0, z = 0, par = S, ombre = true) => { const q = new T.Mesh(g, m); q.position.set(x, y, z); q.castShadow = ombre; q.receiveShadow = true; par.add(q); return q; };
export const dessin = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };

// ciel : bleu, lilas, nuages roses
const CIEL = `varying vec3 v;uniform float uT,uNuit,uRouge;
float h(vec2 p){p=fract(p*vec2(.1031,.103));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return n(p)*.5+n(p*2.1+3.)*.27+n(p*4.3+7.)*.15+n(p*8.7)*.08;}
void main(){vec3 d=normalize(v);float y=d.y;vec3 c=mix(vec3(.80,.86,1.),vec3(.36,.58,.93),smoothstep(-.05,.65,y));
c=mix(c,vec3(.86,.72,.97),smoothstep(.02,-.55,y));
vec2 q=d.xz/(abs(y)+.32);float a=fb(q*1.5+uT*.006),b=fb(q*2.4-uT*.004+9.);
c=mix(c,vec3(.98,.80,.94),smoothstep(.46,.72,b)*.75);c=mix(c,vec3(1.),smoothstep(.50,.70,a)*.85);
c=mix(c,vec3(.05,.12,.20)+c*vec3(.16,.30,.34)*smoothstep(.55,1.,c.g),uNuit*.92);
float o=smoothstep(.40,.72,fb(q*1.9+uT*.02));c=mix(c,mix(vec3(.36,.05,.14),vec3(.10,.02,.09),smoothstep(-.05,.55,y))+vec3(.50,.09,.13)*o*(1.-smoothstep(.0,.9,y)),uRouge);
gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}`;
export const ciel = new T.Mesh(new T.SphereGeometry(300, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { uT, uNuit, uRouge }, vertexShader: 'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: CIEL.replace('gl_FragColor=vec4(c,1.);', 'gl_FragColor=vec4(pow(c,vec3(2.2)),1.);') }));
ciel.renderOrder = -10; S.add(ciel);
{ // reflets : une petite pièce aux couleurs du ciel
  const E = new T.Scene(); E.add(new T.Mesh(new T.SphereGeometry(20, 24, 16), ciel.material));
  const sol = new T.Mesh(new T.CircleGeometry(20, 24), new T.MeshBasicMaterial({ color: '#b9a183' })); sol.rotation.x = -Math.PI / 2; sol.position.y = -4; E.add(sol);
  S.environment = new T.PMREMGenerator(R).fromScene(E, 0.03, 0.1, 100).texture; S.environmentIntensity = 0.85;
}
export const soleil = new T.DirectionalLight('#fff3dc', 2.3); soleil.castShadow = true;
soleil.shadow.mapSize.setScalar(tactile ? 1024 : 2048);
Object.assign(soleil.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 60 });
soleil.shadow.bias = -0.0005; soleil.shadow.normalBias = 0.03; S.add(soleil, soleil.target);
export const SOL = new T.Vector3(11, 19, 13);

// arc-en-ciel
{ const m = new T.Group(); ARC.forEach((c, i) => { const g = new T.TorusGeometry(84 - i * 2.6, 1.32, 6, 96, Math.PI), n = g.attributes.position, k = new T.Color(c), a = new Float32Array(n.count * 4); for (let q = 0; q < n.count; q++) a.set([k.r, k.g, k.b, borne((n.getY(q) / 84 - 0.06) / 0.34)], q * 4); g.setAttribute('color', new T.BufferAttribute(a, 4)); m.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6, fog: false, depthWrite: false }))); }); m.position.set(6, -22, -120); m.scale.z = 0.05; S.add(m); } // ses pieds se fondent dans le ciel

export const reduire = () => { finesse = Math.max(0.85, finesse * 0.82); };

// ---------- îles ----------
const herbe = mat('#7ccf4c', { roughness: 0.95 }), terre = mat('#c98c5a', { roughness: 1 });
const ileau = (x, z, r, y = 0, dessus = herbe) => {
  const G = new T.Group(); G.position.set(x, y, z); S.add(G);
  const p = [[0, 0], [r - 0.35, 0], [r - 0.08, -0.12], [r, -0.42], [r - 0.12, -0.85]].map((q) => new T.Vector2(...q));
  const h = new T.LatheGeometry(p.reverse(), 48); poser(h, dessus, 0, 0, 0, G, false);
  const q = [[r - 0.2, -0.7], [r - 0.7, -1.7], [r * 0.72, -2.7], [r * 0.45, -4.4], [r * 0.2, -5.6], [0, -6.1]].map((w) => new T.Vector2(...w)), g = new T.LatheGeometry(q.reverse(), 22), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getZ(i), P.getX(i)), k = 1 + 0.07 * Math.sin(a * 5 + x) + 0.05 * Math.sin(a * 9 + P.getY(i) * 2); P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); }
  g.computeVertexNormals(); poser(g, terre, 0, 0, 0, G, false); return G;
};
ileau(0, 0, R_CENTRE + 0.25); iles.forEach((s) => ileau(s.x, s.z, R_ILE + 0.2));

// ---------- l'arène : dalles claires, bande arc-en-ciel, emblème +3, lignes qui s'allument avec l'aura ----------
const arene = dessin(2048, 2048, (c, w) => {
  const u = w / (R_ARENE * 2), m = w / 2, anneau = (r0, r1, n, cols, dec = 0) => { for (let i = 0; i < n; i++) { const a = (i + dec) / n * Math.PI * 2, b = (i + 1 + dec) / n * Math.PI * 2; c.beginPath(); c.arc(m, m, r1 * u, a, b); c.arc(m, m, r0 * u, b, a, true); c.closePath(); c.fillStyle = cols[i % cols.length]; c.fill(); } };
  c.fillStyle = '#e4e4f8'; c.fillRect(0, 0, w, w); anneau(7.15, 10.5, 28, ['#eceafb', '#d5d8f4']); anneau(3.6, 6.35, 20, ['#e2e2f9', '#f3f1fd'], 0.5); anneau(6.35, 7.15, 56, ARC);
  c.strokeStyle = '#141b47'; c.lineWidth = 0.1 * u; for (const r of [3.6, 6.35, 7.15]) { c.beginPath(); c.arc(m, m, r * u, 0, 7); c.stroke(); }
  c.strokeStyle = 'rgba(20,27,71,.18)'; c.lineWidth = 0.05 * u; for (let i = 0; i < 28; i++) { const a = i / 28 * 6.2832; c.beginPath(); c.moveTo(m + Math.cos(a) * 7.2 * u, m + Math.sin(a) * 7.2 * u); c.lineTo(m + Math.cos(a) * 10.4 * u, m + Math.sin(a) * 10.4 * u); c.stroke(); } c.beginPath(); c.arc(m, m, 8.8 * u, 0, 7); c.stroke();
  c.fillStyle = '#141b47'; c.beginPath(); c.arc(m, m, 3.55 * u, 0, 7); c.fill(); c.strokeStyle = '#ffffff'; c.lineWidth = 0.1 * u; c.beginPath(); c.arc(m, m, 3.2 * u, 0, 7); c.stroke();
});
const emblemeSol = (c, w, coul) => { const u = w / (R_ARENE * 2); c.fillStyle = coul; c.font = `900 ${4.1 * u}px "Big Shoulders Display"`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('+3', w / 2, w / 2 + 0.55 * u); };
const lignes = dessin(1024, 1024, (c, w) => { const u = w / (R_ARENE * 2), m = w / 2; c.strokeStyle = '#fff'; c.lineWidth = 0.13 * u; for (const r of [3.4, 6.35, 7.15, 10.1]) { c.beginPath(); c.arc(m, m, r * u, 0, 7); c.stroke(); } c.lineWidth = 0.09 * u; for (let i = 0; i < 20; i++) { const a = (i + 0.5) / 20 * 6.2832; c.beginPath(); c.moveTo(m + Math.cos(a) * 3.6 * u, m + Math.sin(a) * 3.6 * u); c.lineTo(m + Math.cos(a) * 6.3 * u, m + Math.sin(a) * 6.3 * u); c.stroke(); } for (let i = 0; i < 28; i += 2) { const a = i / 28 * 6.2832; c.beginPath(); c.moveTo(m + Math.cos(a) * 7.2 * u, m + Math.sin(a) * 7.2 * u); c.lineTo(m + Math.cos(a) * 10 * u, m + Math.sin(a) * 10 * u); c.stroke(); } });
export const uSol = { value: 0 };
{ const g = new T.CircleGeometry(R_ARENE, 72); g.rotateX(-Math.PI / 2); poser(g, new T.MeshStandardMaterial({ map: arene, roughness: 0.38 }), 0, 0.03, 0, S, false);
  const l = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { m: { value: lignes }, uF: uSol, uT }, vertexShader: 'varying vec2 u;varying vec2 q;void main(){u=uv;q=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u,q;uniform sampler2D m;uniform float uF,uT;void main(){float r=length(q);float o=.45+.55*smoothstep(.35,1.,sin(r*1.5-uT*7.));gl_FragColor=vec4(mix(vec3(.08,.80,.30),vec3(.62,1.,.66),o),texture2D(m,u).a*uF*o*1.2);}' })); l.position.y = 0.038; l.renderOrder = 1; S.add(l); }
// l'emblème attend que la police soit chargée
export const ecrireEmbleme = () => { const c = arene.image.getContext('2d'); emblemeSol(c, 2048, '#ffffff'); arene.needsUpdate = true; const d = lignes.image.getContext('2d'); d.save(); emblemeSol(d, 1024, '#ffffff'); d.restore(); lignes.needsUpdate = true; };

// ---------- touches de piano : l'anneau et les routes ----------
export const touches = []; const NA = 98;
for (let i = 0; i < NA; i++) touches.push({ a: (i + 0.5) / NA * Math.PI * 2, r: (R_ARENE + R_CENTRE) / 2, anneau: true });
iles.forEach((s, k) => { const n = 26, d0 = R_CENTRE - 0.1, d1 = DIST - R_ILE + 0.35; s.k0 = touches.length; s.nk = n; s.d0 = d0; s.pas = (d1 - d0) / n; for (let i = 0; i < n; i++) touches.push({ ile: k, i, d: d0 + (i + 0.5) * s.pas }); });
export const blanc = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.2 }), touches.length);
const noirs = [], M4 = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), W = new T.Vector3(), Y = new T.Vector3(0, 1, 0);
touches.forEach((t, i) => {
  if (t.anneau) { t.x = Math.sin(t.a) * t.r; t.z = -Math.cos(t.a) * t.r; t.ry = -t.a; t.s = [Math.PI * 2 * t.r / NA - 0.035, 0.34, R_CENTRE - R_ARENE - 0.06]; if ([0, 1, 3, 4, 5].includes(i % 7)) noirs.push([(i + 1) / NA * Math.PI * 2]); } else { const s = iles[t.ile]; t.x = s.dx * t.d; t.z = s.dz * t.d; t.ry = -s.a; t.s = [DEMI_ROUTE * 2 + 0.2, 0.34, s.pas - 0.045]; if ([0, 1, 3, 4, 5].includes(t.i % 7) && t.i < s.nk - 1) for (const c of [-1, 1]) noirs.push([s, t.d + s.pas / 2, c]); }
  t.e = 0; t.c = new T.Color(ARC[i % 7]); blanc.setColorAt(i, new T.Color('#fff'));
});
export const placer = (i) => { const t = touches[i]; M4.compose(V.set(t.x, -0.1 - t.e * 0.09, t.z), Q.setFromAxisAngle(Y, t.ry), W.set(...t.s)); blanc.setMatrixAt(i, M4); blanc.setColorAt(i, C1.set('#ffffff').lerp(t.c, t.e)); };
const C1 = new T.Color(); touches.forEach((_, i) => placer(i)); blanc.receiveShadow = true; blanc.frustumCulled = false; S.add(blanc);
{ const g = new T.BoxGeometry(1, 1, 1), m = new T.InstancedMesh(g, new T.MeshPhysicalMaterial({ color: '#10121c', roughness: 0.25, clearcoat: 0.8 }), noirs.length);
  noirs.forEach((n, i) => { if (n.length === 1) { const r = R_CENTRE - 0.55; M4.compose(V.set(Math.sin(n[0]) * r, 0.1, -Math.cos(n[0]) * r), Q.setFromAxisAngle(Y, -n[0]), W.set(0.4, 0.14, 1.05)); } else { const [s, d, c] = n, l = 0.72, o = c * (DEMI_ROUTE + 0.1 - l / 2); M4.compose(V.set(s.dx * d - s.dz * o, 0.1, s.dz * d + s.dx * o), Q.setFromAxisAngle(Y, -s.a), W.set(l, 0.14, 0.26)); } m.setMatrixAt(i, M4); });
  m.castShadow = m.receiveShadow = true; m.frustumCulled = false; S.add(m);
  // dessous des routes
  iles.forEach((s) => { const l = DIST - R_ILE - R_CENTRE + 1.2, q = poser(new T.BoxGeometry(DEMI_ROUTE * 2, 0.5, l), mat('#141b47', { roughness: 0.4 }), s.dx * (R_CENTRE + l / 2 - 0.6), -0.55, s.dz * (R_CENTRE + l / 2 - 0.6), S, false); q.rotation.y = -s.a; }); }
export const toucheSous = (x, z) => {
  const r = Math.hypot(x, z); if (r < R_ARENE) return -1;
  if (r < R_CENTRE) { let a = Math.atan2(x, -z); if (a < 0) a += Math.PI * 2; return Math.floor(a / (Math.PI * 2) * NA) % NA; }
  for (const s of iles) { const l = x * s.dx + z * s.dz, o = Math.abs(-x * s.dz + z * s.dx); if (o < DEMI_ROUTE + 0.2 && l > s.d0 && l < s.d0 + s.nk * s.pas) return s.k0 + Math.floor((l - s.d0) / s.pas); }
  return -1;
};

// ---------- le grand clavier qui ondule au fond ----------
const NV = 31, OUV = 0.74, RV = 21, vB = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.2, clearcoat: 0.7, clearcoatRoughness: 0.2 }), NV), vN = [];
for (let i = 0; i < NV - 1; i++) if ([0, 1, 3, 4, 5].includes(i % 7)) vN.push(i + 0.5);
const vK = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshPhysicalMaterial({ color: '#10121c', roughness: 0.22, clearcoat: 0.8 }), vN.length); for (const m of [vB, vK]) { m.frustumCulled = false; m.castShadow = false; S.add(m); }
const qA = new T.Quaternion(), qB = new T.Quaternion(), qC = new T.Quaternion(), AX = new T.Vector3(1, 0, 0), AZ = new T.Vector3(0, 0, 1), Cv = new T.Color(), Cb = new T.Color('#ffffff');
const poseTouche = (i, t, f, s, avance, haut) => { const u = (i + 0.5) / NV * 2 - 1, h = (x) => 0.4 + 1.9 * x * x + (0.75 + 0.5 * f) * Math.sin(x * 4.2 + t * (0.8 + f * 1.4)), a = u * OUV, y = h(u), p = Math.atan((h(u + 0.03) - h(u - 0.03)) / (0.06 * OUV * RV)); Q.setFromAxisAngle(Y, -a).multiply(qB.setFromAxisAngle(AZ, p)).multiply(qC.setFromAxisAngle(AX, 0.52)); V.set(0, haut, avance).applyQuaternion(Q); V.x += Math.sin(a) * RV; V.y += y; V.z += -Math.cos(a) * RV; return M4.compose(V, Q, s); };
const sB = new T.Vector3(OUV * 2 * RV / NV - 0.05, 0.5, 5.2), sN = new T.Vector3(0.52, 0.3, 3.1);
export const onduler = (t, f) => { for (let i = 0; i < NV; i++) { const e = Math.max(0, Math.sin(i * 0.55 - t * 3.4)) ** 3 * (0.10 + 0.9 * f); vB.setMatrixAt(i, poseTouche(i, t, f, sB, 0, -e * 0.22)); vB.setColorAt(i, Cv.set(ARC[i % 7]).lerp(Cb, 1 - e)); } vN.forEach((k, i) => vK.setMatrixAt(i, poseTouche(k, t, f, sN, -1.05, 0.36))); vB.instanceMatrix.needsUpdate = vK.instanceMatrix.needsUpdate = true; vB.instanceColor.needsUpdate = true; };
onduler(0, 0);

const bloc = (w, h, d, c, x, y, z, par, o) => poser(new T.BoxGeometry(w, h, d), mat(c, o), x, y, z, par);
const boule = (r, c, x, y, z, par, o) => poser(new T.SphereGeometry(r, 20, 14), mat(c, o), x, y, z, par);
const arbre = (x, z, e, par, c = '#58b944') => { const G = new T.Group(); G.position.set(x, 0, z); G.scale.setScalar(e); par.add(G); poser(new T.CylinderGeometry(0.13, 0.2, 1.2, 8), mat('#9a6a43'), 0, 0.6, 0, G); [[0, 1.75, 0, 0.8], [0.5, 1.45, 0.2, 0.5], [-0.5, 1.5, -0.1, 0.55], [0.05, 2.3, 0, 0.5]].forEach(([a, b, d, r]) => boule(r, c, a, b, d, G, { roughness: 1 })); };
const etoile = (r, h) => { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832 + Math.PI / 2, q = i % 2 ? r * 0.48 : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: h, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }); g.translate(0, 0, -h / 2); return g; };
const tournants = [];
// repère local de chaque île : +z regarde l'arène et la caméra ; le personnage se tient vers z = 1
const agrandir = (G, x, z, e, ry = 0) => { const g = new T.Group(); g.position.set(x, 0, z); g.scale.setScalar(e); g.rotation.y = ry; G.add(g); return g; };
const DECORS = {
  uh_uh(G) {
    for (const [x, z, h] of [[-3.4, -1.5, 3.6], [3.7, 0.4, 3]]) { const c = new T.CatmullRomCurve3([new T.Vector3(x, 0, z), new T.Vector3(x + 0.15, h * 0.5, z), new T.Vector3(x + 0.55, h, z)]); poser(new T.TubeGeometry(c, 10, 0.13, 8), mat('#b98aa8'), 0, 0, 0, G); for (let i = 0; i < 7; i++) { const g = new T.SphereGeometry(1, 10, 6); g.scale(0.95, 0.05, 0.24); g.translate(0.85, 0, 0); g.rotateZ(-0.42); g.rotateY(i / 7 * 6.2832); poser(g, mat('#2fbf8f'), x + 0.55, h, z, G); } }
    const V_ = agrandir(G, -1.9, -2.3, 1.55, 0.95); const rose = { roughness: 0.25, metalness: 0.15 };
    bloc(1.25, 0.34, 2.7, '#ff6fbf', 0, 0.48, 0, V_, rose); bloc(1.05, 0.3, 1.15, '#2a1030', 0, 0.78, -0.1, V_, { roughness: 0.1 }); bloc(1.0, 0.06, 1.0, '#ff6fbf', 0, 0.96, -0.1, V_, rose);
    for (const a of [-1, 1]) { for (const z of [-0.85, 0.85]) { const g = new T.CylinderGeometry(0.29, 0.29, 0.2, 18); g.rotateZ(Math.PI / 2); poser(g, mat('#17131c'), a * 0.58, 0.29, z, V_); } const q = new T.CylinderGeometry(0.12, 0.12, 0.05, 14); q.rotateX(Math.PI / 2); poser(q, mat('#ff2f62', { emissive: '#ff2f62', emissiveIntensity: 0.4 }), a * 0.4, 0.52, 1.36, V_, false); }
  },
  gyoza(G0) {
    const G = agrandir(G0, 0.4, -2.3, 1.25);
    const B = '#d9a95c'; const c = new T.CylinderGeometry(1.35, 1.3, 0.62, 36); poser(c, mat(B), -2.9, 0.31, 0.9, G); for (const y of [0.08, 0.56]) { const t = new T.TorusGeometry(1.36, 0.07, 8, 40); t.rotateX(Math.PI / 2); poser(t, mat('#b98238'), -2.9, y, 0.9, G); }
    const gy = new T.SphereGeometry(0.5, 32, 22), p = gy.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const u = Math.max(0, y * 2); x *= 1.25; z *= 1 - 0.75 * u * u; y = y * 0.9 - x * x * 0.2; if (u > 0.35) z += Math.sin(x * 24) * 0.05; p.setXYZ(i, x, Math.max(y, -0.33), z); } gy.computeVertexNormals();
    for (const [x, y, z, r, e] of [[-3.3, 0.9, 0.6, 0.4, 1], [-2.4, 0.9, 0.8, -0.6, 1], [-2.9, 0.92, 1.5, 0.1, 1], [3, 0.55, 1.3, -0.5, 1.6]]) { const m = poser(gy, mat('#f7dfb6', { roughness: 0.5 }), x, y, z, G); m.rotation.y = r; m.scale.setScalar(e); if (e > 1) for (const s of [-1, 1]) boule(0.055, '#1c1210', s * 0.2 + x, y + 0.02, z + 0.62, G, { roughness: 0.1 }); }
    for (const s of [0, 0.22]) { const g = new T.CylinderGeometry(0.05, 0.075, 4.4, 8); const m = poser(g, mat('#d13b2e', { roughness: 0.3 }), 3.6 + s, 2, -0.6, G); m.rotation.z = -0.3 - s * 0.4; }
  },
  sorry(G0) {
    const G = agrandir(G0, 0.6, -2.4, 1.25);
    const cs = ['#ff2fd0', '#29e6ff', '#ffe92e', '#2fe04a', '#ff3b3b', '#3a5bff'];
    for (let i = 0; i < 15; i++) { const x = (i % 5) * 0.62 - 4.2, y = Math.floor(i / 5) * 0.62; if (hasard() < 0.18 && y > 0) continue; bloc(0.58, 0.58, 0.58, cs[(i * 5 + (y > 0 ? 2 : 0)) % 6], x, y + 0.29, 0.9 + hasard() * 0.1, G, { roughness: 0.4 }); }
    [[3.4, 0.45, 1.3], [3.9, 0.45, 0.4], [3, 0.4, 0.5], [3.45, 1.1, 0.8]].forEach(([x, y, z], i) => { const m = boule(0.45, cs[i], x, y, z, G, { roughness: 0.15 }); m.scale.y = 0.72; });
  },
  cross(G) {
for (let i = 0; i < 16; i++) for (let j = 0; j < 5; j++) { const q = i / 15, m = bloc(0.86, 0.1, 0.86, ARC[(i * 2 + j * 3) % 7], (j - 2) * 0.88 + Math.sin(q * 3) * 2.4, 0.06 + q * q * 7.5, -1.4 - i * 0.86, G, { roughness: 0.3 }); m.rotation.x = q * 0.85; }
    for (const [x, y, z, r] of [[3.4, 1, 1, 0.7], [-3.1, 2.3, -0.6, 0.6], [4, 2.2, -0.6, 0.45]]) { const m = poser(etoile(r, 0.18), mat('#3cf08e', { emissive: '#18a85a', emissiveIntensity: 0.5, roughness: 0.25 }), x, y, z, G); tournants.push(m); }
    for (const [x, h] of [[-3.75, 0.7], [-3.05, 1.05], [-2.35, 0.45]]) bloc(0.7, h, 0.7, '#ffb52e', x, h / 2, -1.5, G);
  },
  game_over(G0) {
    const G = agrandir(G0, 1.2, -2.2, 1.3);
    const cs = ['#fff2a0', '#ffd12e', '#ff9a1f', '#ff5a1f', '#c92a12']; for (let i = 0; i < 90; i++) { const a = hasard() * 6.28, r = Math.pow(hasard(), 0.7) * 1.25, h = hasard() * 2.3, k = borne((r + h * 0.35) / 1.9, 0, 0.99); bloc(0.34, 0.34, 0.34, cs[Math.floor(k * 5)], Math.round((-3 + Math.cos(a) * r * (1 - h * 0.25)) / 0.34) * 0.34, Math.round((0.2 + h) / 0.34) * 0.34, Math.round((0.5 + Math.sin(a) * r * (1 - h * 0.25)) / 0.34) * 0.34, G, { emissive: cs[Math.floor(k * 5)], emissiveIntensity: 0.25 }); }
    const coeur = ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000']; for (const [k, X] of [[0, 2.7], [1, 3.6], [2, 4.5]]) { const H = new T.Group(); H.position.set(X, 1 + k * 0.35, 1 - k * 0.7); G.add(H); const g = []; coeur.forEach((l, j) => [...l].forEach((c, i) => { if (c === '1') { const b = new T.BoxGeometry(0.115, 0.115, 0.2); b.translate((i - 3) * 0.115, (3 - j) * 0.115, 0); g.push(b); } })); poser(mergeGeometries(g), mat('#ff2f4d', { roughness: 0.3 }), 0, 0, 0, H); tournants.push(H); }
  },
  electron(G) {
    for (const s of [-1, 1]) { const E = new T.Group(); E.position.set(s * 3.3, 0, 0.3); E.rotation.y = -s * 0.35; G.add(E); bloc(1.25, 2.7, 0.95, '#8d93a6', 0, 1.35, 0, E, { roughness: 0.4 }); for (const [y, r] of [[0.72, 0.46], [1.68, 0.36], [2.34, 0.18]]) { const g = new T.CylinderGeometry(r, r * 0.7, 0.12, 24); g.rotateX(Math.PI / 2); const m = poser(g, mat('#23263a', { roughness: 0.3 }), 0, y, 0.5, E, false); m.userData.pulse = 1; hp.push(m); boule(r * 0.35, '#c9d2ee', 0, y, 0.55, E, { metalness: 0.7, roughness: 0.2 }); } }
    const P = new T.Group(); P.position.set(-1.1, 4.55, -1.7); G.add(P); P.position.set(0, 2.9, -4.6); P.scale.setScalar(2); bloc(0.95, 0.32, 0.3, '#27c24b', -0.75, 0, 0, P, { roughness: 0.2 }); bloc(0.32, 0.95, 0.3, '#27c24b', -0.75, 0, 0, P, { roughness: 0.2 }); for (const [y, k] of [[0.33, 1], [-0.33, -1]]) { const t = new T.TorusGeometry(0.33, 0.15, 12, 28, Math.PI * 1.28); const m = poser(t, mat('#ff4f9e', { roughness: 0.2 }), 0.62, y, 0, P); m.rotation.z = k > 0 ? -Math.PI * 0.5 : -Math.PI * 0.78; }
  },
  xan_nie(G0) {
    const G = agrandir(G0, 0.3, -2.2, 1.3);
    const L = new T.Group(); L.position.set(-3.1, 0, 1); L.rotation.y = 0.4; G.add(L); bloc(1.05, 1.5, 1.05, '#ffffff', 0, 0.75, 0, L, { roughness: 0.5 }); bloc(1.07, 0.5, 1.07, '#2b7fd0', 0, 0.45, 0, L, { roughness: 0.5 }); const t = new T.CylinderGeometry(0.02, 0.74, 0.6, 4); t.rotateY(Math.PI / 4); poser(t, mat('#ffffff'), 0, 1.8, 0, L); bloc(1.05, 0.22, 0.06, '#ffffff', 0, 2.15, 0, L);
    const f = new T.CylinderGeometry(1.3, 1.45, 0.06, 28); poser(f, mat('#ffffff', { roughness: 0.15 }), -2.3, 0.03, 1.7, G, false);
    const s = new T.Shape(); [[0, 0], [0, -1.6], [0.38, -1.25], [0.62, -1.85], [0.9, -1.72], [0.66, -1.15], [1.15, -1.12]].forEach((p, i) => s[i ? 'lineTo' : 'moveTo'](...p)); const g = new T.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false }); const m = poser(g, mat('#ffffff'), 2.9, 2.5, 0.6, G); m.scale.setScalar(1.1); const g2 = g.clone(); const n = poser(g2, mat('#10121c'), 2.84, 2.6, 0.5, G); n.scale.setScalar(1.22);
  },
};
const hp = [];
iles.forEach((s) => { const G = new T.Group(); G.position.set(s.x, 0, s.z); G.rotation.y = Math.atan2(-s.dx, -s.dz); S.add(G); DECORS[s.slug]?.(G); arbre(-4.5, -1.2, 0.85, G); arbre(4.6, -1.0, 0.95, G, '#6fcb4b'); });

// îlots et nuages au loin
export const loin = [];
for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28 + 0.26, r = 50 + hasard() * 22, e = 3 + hasard() * 2.6, G = ileau(Math.sin(a) * r, Math.cos(a) * r, e, -3 + hasard() * 11); const n = 1 + Math.floor(hasard() * 3); for (let k = 0; k < n; k++) arbre((hasard() - 0.5) * e, (hasard() - 0.5) * e, 1.1 + hasard() * 0.8, G, k % 2 ? '#58b944' : '#6fcb4b'); loin.push({ G, e, t: 0, vif: true }); }
{ const g = new T.SphereGeometry(1, 14, 10), n = 110, m = new T.InstancedMesh(g, new T.MeshLambertMaterial({ color: '#ffffff', emissive: '#b9c6f7', emissiveIntensity: 0.55 }), n); let k = 0; for (let c = 0; c < 22; c++) { const a = c / 22 * 6.28, r = 36 + hasard() * 55, y = -14 - hasard() * 8, e = 3 + hasard() * 4; for (let j = 0; j < 5; j++) { M4.compose(V.set(Math.sin(a) * r + (j - 2) * e * 0.8, y + (j % 2) * e * 0.35, Math.cos(a) * r + (hasard() - 0.5) * e), Q.identity(), W.set(e, e * 0.62, e * (0.7 + hasard() * 0.3))); m.setMatrixAt(k++, M4); } } m.frustumCulled = false; S.add(m); }
{ // touffes d'herbe et fleurs des îles
  const b = []; for (let i = 0; i < 4; i++) { const g = new T.ConeGeometry(0.035, 0.3, 3); g.translate(0, 0.14, 0); g.rotateZ((hasard() - 0.5) * 0.9); g.rotateY(i * 1.6); b.push(g); } const L = []; iles.forEach((s) => { for (let i = 0; i < 46; i++) { const a = hasard() * 6.28, r = Math.sqrt(hasard()) * (R_ILE - 0.4); if (Math.abs(-Math.cos(a - s.a)) > 0.9 && r < 5) continue; L.push([s.x + Math.sin(a) * r, s.z + Math.cos(a) * r]); } });
  const m = new T.InstancedMesh(mergeGeometries(b), mat('#5cb53a', { roughness: 1 }), L.length); L.forEach(([x, z], i) => { M4.compose(V.set(x, 0, z), Q.setFromAxisAngle(Y, hasard() * 6), W.setScalar(0.8 + hasard() * 0.8)); m.setMatrixAt(i, M4); }); m.receiveShadow = true; m.frustumCulled = false; S.add(m); }

// ---------- bulles de savon, une note dedans ----------
const mBulle = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT }, vertexShader: 'varying vec3 n,w;varying float o;void main(){n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);w=normalize(-p.xyz);o=modelMatrix[3].x;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 n,w;varying float o;uniform float uT;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(w))),2.);vec3 c=.72+.28*cos(6.28*(f*1.4+n.y*.35+uT*.08+o)+vec3(0.,2.1,4.2));float s=smoothstep(.93,.98,dot(normalize(n),normalize(vec3(-.45,.7,.55))));gl_FragColor=vec4(c+s,.10+f*.75+s*.8);}' });
const mNote = mat('#dfe6f7', { metalness: 1, roughness: 0.16 });
const gNote = (() => { const t = (x) => { const e = new T.SphereGeometry(0.11, 14, 10); e.scale(1.25, 0.85, 0.7); e.rotateZ(0.35); e.translate(x, -0.16, 0); const b = new T.BoxGeometry(0.035, 0.42, 0.05); b.translate(x + 0.11, 0.05, 0); return [e.toNonIndexed(), b.toNonIndexed()]; }; const h = new T.BoxGeometry(0.36, 0.085, 0.05); h.rotateZ(0.12); h.translate(0.115, 0.25, 0); return mergeGeometries([...t(-0.17), ...t(0.17), h.toNonIndexed()]); })();
export const bulles = []; const gB = new T.SphereGeometry(0.46, 24, 16);
const bulle = (x, z) => { const G = new T.Group(); G.position.set(x, 1.05, z); const b = new T.Mesh(gB, mBulle); G.add(b); const n = new T.Mesh(gNote, mNote); n.castShadow = true; G.add(n); S.add(G); bulles.push({ G, n, x, z, p: hasard() * 6, la: true }); };
iles.forEach((s) => { bulle(s.dx * 17, s.dz * 17); bulle(s.dx * 21.5, s.dz * 21.5); bulle(s.x - s.dz * 2.6 - s.dx * 1.2, s.z + s.dx * 2.6 - s.dz * 1.2); });
export const libres = Array.from({ length: 26 }, () => { const b = new T.Mesh(gB, mBulle); b.scale.setScalar(b.userData.e = 0.6 + hasard() * 2.4); b.position.set((hasard() - 0.5) * 70, -8 + hasard() * 26, (hasard() - 0.5) * 70); b.userData.v = 0.25 + hasard() * 0.4; S.add(b); return b; });

// confettis
const NC = 160, conf = new T.InstancedMesh(new T.PlaneGeometry(0.13, 0.2), new T.MeshBasicMaterial({ side: T.DoubleSide }), NC); conf.frustumCulled = false; conf.visible = false; const cf = Array.from({ length: NC }, () => ({ p: new T.Vector3(), v: new T.Vector3(), r: hasard() * 6 })); cf.forEach((_, i) => conf.setColorAt(i, C1.set(ARC[i % 7]))); S.add(conf); let tConf = 9;
export const fete = (p) => { tConf = 0; conf.visible = true; cf.forEach((c) => { c.p.copy(p); const a = Math.random() * 6.28, r = 1 + Math.random() * 3.4; c.v.set(Math.cos(a) * r, 2.5 + Math.random() * 4.5, Math.sin(a) * r); }); };

export const majDecor = (dt, t, f, calme) => {
  let chg = false; touches.forEach((k, i) => { if (k.e > 0) { k.e = Math.max(0, k.e - dt * 1.5); placer(i); chg = true; } }); if (chg) { blanc.instanceMatrix.needsUpdate = true; blanc.instanceColor.needsUpdate = true; }
  onduler(calme ? 0 : t, f); uSol.value = f;
  if (!calme) for (const b of libres) { b.position.y += b.userData.v * dt; b.position.x += Math.sin(t * 0.4 + b.position.z) * 0.12 * dt; if (b.position.y > 20) b.position.y = -9; const u = borne((b.position.distanceTo(cam.position) - 6 - b.userData.e * 2) / 5); b.scale.setScalar(Math.max(0.001, b.userData.e * u)); b.visible = u > 0; } // jamais une bulle collée à la caméra
  tournants.forEach((q, i) => { q.rotation.y = Math.sin(t * 0.9 + i) * 0.5; }); hp.forEach((m, i) => { const k = 1 + 0.06 * Math.max(0, Math.sin(t * 8.5 + (i % 3))); m.scale.set(k, k, 1); });
  if (tConf < 2.6) { tConf += dt; cf.forEach((c, i) => { c.v.y -= 7 * dt; c.v.multiplyScalar(1 - dt * 0.9); c.p.addScaledVector(c.v, dt); M4.compose(c.p, Q.setFromEuler(eul.set(t * 5 + c.r, c.r, t * 4 + c.r * 2)), W.setScalar(borne((2.6 - tConf) * 1.5))); conf.setMatrixAt(i, M4); }); conf.instanceMatrix.needsUpdate = true; } else conf.visible = false;
};
const eul = new T.Euler();
