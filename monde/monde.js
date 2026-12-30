// KEMCY+3 : le monde de KOBE. Terrain de basket flottant, anneau de piano, une île par son.
// Tout le décor est construit ici ; seul le personnage (perso.glb, avec ses danses) est chargé. Ses pouvoirs sont dans heros.js.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { habiller, Squelette, Aura, Boule, Comete, Boum } from './heros.js';

const $ = (s) => document.querySelector(s);
const boite = $('#monde'), toile = $('#monde-toile');
const D = JSON.parse($('#monde-data').textContent);
const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
const tactile = matchMedia('(pointer: coarse)').matches;
const borne = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mel = (a, b, u) => a + (b - a) * u;
const hasard = ((s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; })(33);
const lire = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const garder = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

// ---------- plan du monde ----------
const R_PARQUET = 10.4, R_CENTRE = 12.6, R_ILE = 5.6, DIST = 30, DEMI_ROUTE = 1.55;
const PANIER = new T.Vector3(0, 2.75, -7.6), TROIS = 6.4;
const ARC = ['#ff5d5d', '#ff9f43', '#ffe45e', '#5fdc7a', '#4fb4ff', '#b07cff', '#ff7ac0'];
const iles = D.iles.map((r, i, L) => {
  const a = (52 + (256 / (L.length - 1)) * i) * Math.PI / 180;
  return { ...r, a, x: Math.sin(a) * DIST, z: -Math.cos(a) * DIST, dx: Math.sin(a), dz: -Math.cos(a) };
});
// distance signée au sol praticable (négatif = dessus)
const bord = (x, z) => {
  let d = Math.hypot(x, z) - R_CENTRE;
  for (const s of iles) {
    d = Math.min(d, Math.hypot(x - s.x, z - s.z) - R_ILE);
    const l = borne(x * s.dx + z * s.dz, R_CENTRE - 2, DIST - R_ILE + 2);
    d = Math.min(d, Math.hypot(x - s.dx * l, z - s.dz * l) - DEMI_ROUTE);
  }
  return d;
};

// ---------- rendu ----------
const R = new T.WebGLRenderer({ canvas: toile, antialias: true, powerPreference: 'high-performance' });
let finesse = Math.min(devicePixelRatio || 1, tactile ? 1.6 : 2);
R.setPixelRatio(finesse);
R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
R.toneMapping = T.NoToneMapping;
const S = new T.Scene(), cam = new T.PerspectiveCamera(42, 1, 0.1, 400);
S.fog = new T.Fog('#c3d3fb', 55, 170);
const uT = { value: 0 }, uNuit = { value: 0 };
const mat = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.75, ...o });
const poser = (g, m, x = 0, y = 0, z = 0, par = S, ombre = true) => { const q = new T.Mesh(g, m); q.position.set(x, y, z); q.castShadow = ombre; q.receiveShadow = true; par.add(q); return q; };
const dessin = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };

// ciel de la cover : bleu, lilas, nuages roses, trame d'écran très légère
const CIEL = `varying vec3 v;uniform float uT,uNuit;
float h(vec2 p){p=fract(p*vec2(.1031,.103));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return n(p)*.5+n(p*2.1+3.)*.27+n(p*4.3+7.)*.15+n(p*8.7)*.08;}
void main(){vec3 d=normalize(v);float y=d.y;vec3 c=mix(vec3(.80,.86,1.),vec3(.36,.58,.93),smoothstep(-.05,.65,y));
c=mix(c,vec3(.86,.72,.97),smoothstep(.02,-.55,y));
vec2 q=d.xz/(abs(y)+.32);float a=fb(q*1.5+uT*.006),b=fb(q*2.4-uT*.004+9.);
c=mix(c,vec3(.98,.80,.94),smoothstep(.46,.72,b)*.75);c=mix(c,vec3(1.),smoothstep(.50,.70,a)*.85);
c=mix(c,vec3(.05,.12,.20)+c*vec3(.16,.30,.34)*smoothstep(.55,1.,c.g),uNuit*.92);
gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}`;
const ciel = new T.Mesh(new T.SphereGeometry(300, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { uT, uNuit }, vertexShader: 'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: CIEL.replace('gl_FragColor=vec4(c,1.);', 'gl_FragColor=vec4(pow(c,vec3(2.2)),1.);') }));
ciel.renderOrder = -10; S.add(ciel);
{ // reflets : une petite pièce aux couleurs du ciel
  const E = new T.Scene(); E.add(new T.Mesh(new T.SphereGeometry(20, 24, 16), ciel.material));
  const sol = new T.Mesh(new T.CircleGeometry(20, 24), new T.MeshBasicMaterial({ color: '#b9a183' })); sol.rotation.x = -Math.PI / 2; sol.position.y = -4; E.add(sol);
  S.environment = new T.PMREMGenerator(R).fromScene(E, 0.03, 0.1, 100).texture; S.environmentIntensity = 0.85;
}
const soleil = new T.DirectionalLight('#fff3dc', 2.3); soleil.castShadow = true;
soleil.shadow.mapSize.setScalar(tactile ? 1024 : 2048);
Object.assign(soleil.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 60 });
soleil.shadow.bias = -0.0005; soleil.shadow.normalBias = 0.03; S.add(soleil, soleil.target);
const SOL = new T.Vector3(11, 19, 13);

// arc-en-ciel
{ const m = new T.Group(); ARC.forEach((c, i) => { const t = new T.Mesh(new T.TorusGeometry(84 - i * 2.6, 1.32, 6, 72, Math.PI), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, fog: false, depthWrite: false })); m.add(t); }); m.position.set(6, -22, -120); m.scale.z = 0.05; S.add(m); }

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

// parquet et lignes du terrain
const parquet = dessin(2048, 2048, (c, w) => {
  const u = w / (R_PARQUET * 2), X = (x) => w / 2 + x * u; c.fillStyle = '#e2a667'; c.fillRect(0, 0, w, w);
  const l = 0.42 * u; for (let x = 0, k = 0; x < w; x += l, k++) for (let y = -hasard() * 300; y < w;) { const h = 300 + hasard() * 330; c.fillStyle = `hsl(${29 + hasard() * 4} ${62 + hasard() * 8}% ${60 + hasard() * 8}%)`; c.fillRect(x, y, l - 1.5, h - 2); y += h; }
  const ligne = '#ffffff', nuit = '#141b47';
  c.fillStyle = nuit; c.fillRect(X(-2), X(-10.4), 4 * u, 6 * u); // raquette
  c.strokeStyle = ligne; c.lineWidth = 0.12 * u; c.strokeRect(X(-2), X(-10.6), 4 * u, 6.2 * u);
  c.beginPath(); c.arc(X(0), X(-4.4), 1.55 * u, 0, 7); c.stroke();
  c.lineWidth = 0.2 * u; c.beginPath(); c.arc(X(0), X(PANIER.z), TROIS * u, 0, 7); c.stroke();
  c.save(); c.translate(X(0), X(4.6)); c.fillStyle = nuit; c.beginPath(); c.arc(0, 0, 3 * u, 0, 7); c.fill(); c.lineWidth = 0.12 * u; c.beginPath(); c.arc(0, 0, 2.75 * u, 0, 7); c.stroke();
  c.fillStyle = '#fff'; c.font = `900 ${3.5 * u}px "Big Shoulders Display"`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('+3', 0, 0.2 * u); c.restore();
});
{ const g = new T.CircleGeometry(R_PARQUET, 72); g.rotateX(-Math.PI / 2); poser(g, new T.MeshStandardMaterial({ map: parquet, roughness: 0.42 }), 0, 0.03, 0, S, false); }

// ---------- touches de piano : l'anneau et les routes ----------
const touches = []; const NA = 98;
for (let i = 0; i < NA; i++) touches.push({ a: (i + 0.5) / NA * Math.PI * 2, r: (R_PARQUET + R_CENTRE) / 2, anneau: true });
iles.forEach((s, k) => { const n = 26, d0 = R_CENTRE - 0.1, d1 = DIST - R_ILE + 0.35; s.k0 = touches.length; s.nk = n; s.d0 = d0; s.pas = (d1 - d0) / n; for (let i = 0; i < n; i++) touches.push({ ile: k, i, d: d0 + (i + 0.5) * s.pas }); });
const blanc = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.2 }), touches.length);
const noirs = [], M4 = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), W = new T.Vector3(), Y = new T.Vector3(0, 1, 0);
touches.forEach((t, i) => {
  if (t.anneau) { t.x = Math.sin(t.a) * t.r; t.z = -Math.cos(t.a) * t.r; t.ry = -t.a; t.s = [Math.PI * 2 * t.r / NA - 0.035, 0.34, R_CENTRE - R_PARQUET - 0.06]; if ([0, 1, 3, 4, 5].includes(i % 7)) noirs.push([(i + 1) / NA * Math.PI * 2]); } else { const s = iles[t.ile]; t.x = s.dx * t.d; t.z = s.dz * t.d; t.ry = -s.a; t.s = [DEMI_ROUTE * 2 + 0.2, 0.34, s.pas - 0.045]; if ([0, 1, 3, 4, 5].includes(t.i % 7) && t.i < s.nk - 1) for (const c of [-1, 1]) noirs.push([s, t.d + s.pas / 2, c]); }
  t.e = 0; t.c = new T.Color(ARC[i % 7]); blanc.setColorAt(i, new T.Color('#fff'));
});
const placer = (i) => { const t = touches[i]; M4.compose(V.set(t.x, -0.1 - t.e * 0.09, t.z), Q.setFromAxisAngle(Y, t.ry), W.set(...t.s)); blanc.setMatrixAt(i, M4); blanc.setColorAt(i, C1.set('#ffffff').lerp(t.c, t.e)); };
const C1 = new T.Color(); touches.forEach((_, i) => placer(i)); blanc.receiveShadow = true; blanc.frustumCulled = false; S.add(blanc);
{ const g = new T.BoxGeometry(1, 1, 1), m = new T.InstancedMesh(g, new T.MeshPhysicalMaterial({ color: '#10121c', roughness: 0.25, clearcoat: 0.8 }), noirs.length);
  noirs.forEach((n, i) => { if (n.length === 1) { const r = R_CENTRE - 0.55; M4.compose(V.set(Math.sin(n[0]) * r, 0.1, -Math.cos(n[0]) * r), Q.setFromAxisAngle(Y, -n[0]), W.set(0.4, 0.14, 1.05)); } else { const [s, d, c] = n, l = 0.72, o = c * (DEMI_ROUTE + 0.1 - l / 2); M4.compose(V.set(s.dx * d - s.dz * o, 0.1, s.dz * d + s.dx * o), Q.setFromAxisAngle(Y, -s.a), W.set(l, 0.14, 0.26)); } m.setMatrixAt(i, M4); });
  m.castShadow = m.receiveShadow = true; m.frustumCulled = false; S.add(m);
  // dessous des routes
  iles.forEach((s) => { const l = DIST - R_ILE - R_CENTRE + 1.2, q = poser(new T.BoxGeometry(DEMI_ROUTE * 2, 0.5, l), mat('#141b47', { roughness: 0.4 }), s.dx * (R_CENTRE + l / 2 - 0.6), -0.55, s.dz * (R_CENTRE + l / 2 - 0.6), S, false); q.rotation.y = -s.a; }); }
const toucheSous = (x, z) => {
  const r = Math.hypot(x, z); if (r < R_PARQUET) return -1;
  if (r < R_CENTRE) { let a = Math.atan2(x, -z); if (a < 0) a += Math.PI * 2; return Math.floor(a / (Math.PI * 2) * NA) % NA; }
  for (const s of iles) { const l = x * s.dx + z * s.dz, o = Math.abs(-x * s.dz + z * s.dx); if (o < DEMI_ROUTE + 0.2 && l > s.d0 && l < s.d0 + s.nk * s.pas) return s.k0 + Math.floor((l - s.d0) / s.pas); }
  return -1;
};

// ---------- le panier ----------
const filet = [];
{ const G = new T.Group(); S.add(G);
  const chrome = mat('#e9eefc', { metalness: 0.9, roughness: 0.18 }), rouge = mat('#ff5a3c', { roughness: 0.35 });
  const f = new T.Shape(); const w = 1.25, h = 0.95, r = 0.38; f.moveTo(-w + r, -h); f.lineTo(w - r, -h); f.quadraticCurveTo(w, -h, w, -h + r); f.lineTo(w, h - r * 0.6); f.quadraticCurveTo(w * 0.5, h + 0.3, 0, h + 0.3); f.quadraticCurveTo(-w * 0.5, h + 0.3, -w, h - r * 0.6); f.lineTo(-w, -h + r); f.quadraticCurveTo(-w, -h, -w + r, -h);
  const mk = (e, d, m, z) => { const g = new T.ExtrudeGeometry(f, { depth: d, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.04, bevelSegments: 3, curveSegments: 16 }); g.scale(e, e, 1); return poser(g, m, 0, PANIER.y + 0.72, z, G); };
  mk(1.07, 0.1, rouge, PANIER.z - 0.78); mk(1, 0.12, mat('#ffffff', { roughness: 0.25 }), PANIER.z - 0.74);
  const c = [[0, 0.42, 1.05, 0.08], [0, -0.32, 1.05, 0.08], [-0.49, 0.05, 0.08, 0.8], [0.49, 0.05, 0.08, 0.8]]; c.forEach(([x, y, a, b]) => poser(new T.BoxGeometry(a, b, 0.04), rouge, x, PANIER.y + 0.72 + y, PANIER.z - 0.56, G, false));
  const cer = new T.TorusGeometry(0.46, 0.035, 10, 36); cer.rotateX(Math.PI / 2); poser(cer, rouge, 0, PANIER.y, PANIER.z, G);
  poser(new T.BoxGeometry(0.3, 0.1, 0.18), rouge, 0, PANIER.y - 0.02, PANIER.z - 0.53, G);
  const pied = new T.CatmullRomCurve3([[0, 0, -2.3], [0, 1.4, -2.3], [0, 2.7, -2.1], [0, 3.4, -0.85]].map((p) => new T.Vector3(p[0], p[1], PANIER.z + p[2]))); poser(new T.TubeGeometry(pied, 24, 0.12, 10), chrome, 0, 0, 0, G);
  const n = 14, P = []; const pt = (i, k) => { const a = (i + (k % 2) / 2) / n * 6.2832, q = 0.45 - 0.05 * k + 0.012 * k * k * 0.5; return [Math.sin(a) * q, -k * 0.155, Math.cos(a) * q]; };
  for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) for (const o of [0, k % 2 ? 1 : -1]) P.push(...pt(i, k), ...pt(i + (o === 0 ? 0 : o), k + 1));
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); const l = new T.LineSegments(g, new T.LineBasicMaterial({ color: '#ffffff' })); l.position.copy(PANIER); G.add(l); filet.push(l); }

// ---------- covers, panneaux et décors ----------
const TL = new T.TextureLoader(), cibles = [];
const cover = (src, w, x, y, z, ry, cadre = '#141b47') => {
  const G = new T.Group(); G.position.set(x, y, z); G.rotation.y = ry; S.add(G);
  poser(new T.BoxGeometry(w + 0.24, w + 0.24, 0.16), mat(cadre, { roughness: 0.35 }), 0, w / 2, 0, G);
  const m = new T.MeshBasicMaterial({ color: '#dfe6fb' }), p = poser(new T.PlaneGeometry(w, w), m, 0, w / 2, 0.085, G, false);
  TL.load(src, (t) => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; m.map = t; m.color.set('#ffffff'); m.needsUpdate = true; });
  G.plan = p; return G;
};
{ // l'écran KOBE derrière le panier
  ileau(0, -21.5, 6.2, -0.6);
  const G = cover(D.active.cover, 7.4, 0, 0.55, -20.5, 0, '#ffffff'); G.plan.userData.ile = -1; cibles.push(G.plan);
  // cadre en touches de piano, comme la cover
  const b = [], n = []; for (let i = 0; i < 24; i++) for (const y of [-0.62, 7.44]) { const g = new T.BoxGeometry(0.37, 0.72, 0.3); g.translate(-4.42 + i * 0.384, y + 0.36, 0); b.push(g); if ([0, 1, 3, 4, 5].includes(i % 7) && i < 23) { const k = new T.BoxGeometry(0.22, 0.42, 0.14); k.translate(-4.23 + i * 0.384, y + (y > 0 ? 0.52 : 0.52), 0.2); n.push(k); } }
  poser(mergeGeometries(b), mat('#ffffff', { roughness: 0.25 }), 0, 0, 0, G); poser(mergeGeometries(n), mat('#10121c', { roughness: 0.25 }), 0, 0, 0, G);
}
const nom3d = (txt, coul = '#fff') => { const t = dessin(1024, 256, (c) => { c.font = '900 210px "Big Shoulders Display"'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 38; c.strokeStyle = '#141b47'; c.strokeText(txt, 512, 142, 960); c.fillStyle = coul; c.fillText(txt, 512, 142, 960); }); const s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); s.scale.set(5.2, 1.3, 1); return s; };
const bloc = (w, h, d, c, x, y, z, par, o) => poser(new T.BoxGeometry(w, h, d), mat(c, o), x, y, z, par);
const boule = (r, c, x, y, z, par, o) => poser(new T.SphereGeometry(r, 20, 14), mat(c, o), x, y, z, par);
const arbre = (x, z, e, par, c = '#58b944') => { const G = new T.Group(); G.position.set(x, 0, z); G.scale.setScalar(e); par.add(G); poser(new T.CylinderGeometry(0.13, 0.2, 1.2, 8), mat('#9a6a43'), 0, 0.6, 0, G); [[0, 1.75, 0, 0.8], [0.5, 1.45, 0.2, 0.5], [-0.5, 1.5, -0.1, 0.55], [0.05, 2.3, 0, 0.5]].forEach(([a, b, d, r]) => boule(r, c, a, b, d, G, { roughness: 1 })); };
const etoile = (r, h) => { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832 + Math.PI / 2, q = i % 2 ? r * 0.48 : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: h, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }); g.translate(0, 0, -h / 2); return g; };
const tournants = [];
// repère local de chaque île : +z regarde le terrain, le panneau est au fond
const DECORS = {
  uh_uh(G) {
    for (const [x, z, h] of [[-3.4, -1.5, 3.6], [3.7, 0.4, 3]]) { const c = new T.CatmullRomCurve3([new T.Vector3(x, 0, z), new T.Vector3(x + 0.15, h * 0.5, z), new T.Vector3(x + 0.55, h, z)]); poser(new T.TubeGeometry(c, 10, 0.13, 8), mat('#b98aa8'), 0, 0, 0, G); for (let i = 0; i < 7; i++) { const g = new T.SphereGeometry(1, 10, 6); g.scale(0.95, 0.05, 0.24); g.translate(0.85, 0, 0); g.rotateZ(-0.42); g.rotateY(i / 7 * 6.2832); poser(g, mat('#2fbf8f'), x + 0.55, h, z, G); } }
    const V_ = new T.Group(); V_.position.set(-3, 0, 1.9); V_.rotation.y = 0.55; G.add(V_); const rose = { roughness: 0.25, metalness: 0.15 };
    bloc(1.25, 0.34, 2.7, '#ff6fbf', 0, 0.48, 0, V_, rose); bloc(1.05, 0.3, 1.15, '#2a1030', 0, 0.78, -0.1, V_, { roughness: 0.1 }); bloc(1.0, 0.06, 1.0, '#ff6fbf', 0, 0.96, -0.1, V_, rose);
    for (const a of [-1, 1]) { for (const z of [-0.85, 0.85]) { const g = new T.CylinderGeometry(0.29, 0.29, 0.2, 18); g.rotateZ(Math.PI / 2); poser(g, mat('#17131c'), a * 0.58, 0.29, z, V_); } const q = new T.CylinderGeometry(0.12, 0.12, 0.05, 14); q.rotateX(Math.PI / 2); poser(q, mat('#ff2f62', { emissive: '#ff2f62', emissiveIntensity: 0.4 }), a * 0.4, 0.52, 1.36, V_, false); }
  },
  gyoza(G) {
    const B = '#d9a95c'; const c = new T.CylinderGeometry(1.35, 1.3, 0.62, 36); poser(c, mat(B), -2.9, 0.31, 0.9, G); for (const y of [0.08, 0.56]) { const t = new T.TorusGeometry(1.36, 0.07, 8, 40); t.rotateX(Math.PI / 2); poser(t, mat('#b98238'), -2.9, y, 0.9, G); }
    const gy = new T.SphereGeometry(0.5, 32, 22), p = gy.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const u = Math.max(0, y * 2); x *= 1.25; z *= 1 - 0.75 * u * u; y = y * 0.9 - x * x * 0.2; if (u > 0.35) z += Math.sin(x * 24) * 0.05; p.setXYZ(i, x, Math.max(y, -0.33), z); } gy.computeVertexNormals();
    for (const [x, y, z, r, e] of [[-3.3, 0.9, 0.6, 0.4, 1], [-2.4, 0.9, 0.8, -0.6, 1], [-2.9, 0.92, 1.5, 0.1, 1], [3, 0.55, 1.3, -0.5, 1.6]]) { const m = poser(gy, mat('#f7dfb6', { roughness: 0.5 }), x, y, z, G); m.rotation.y = r; m.scale.setScalar(e); if (e > 1) for (const s of [-1, 1]) boule(0.055, '#1c1210', s * 0.2 + x, y + 0.02, z + 0.62, G, { roughness: 0.1 }); }
    for (const s of [0, 0.22]) { const g = new T.CylinderGeometry(0.05, 0.075, 4.4, 8); const m = poser(g, mat('#d13b2e', { roughness: 0.3 }), 3.6 + s, 2, -0.6, G); m.rotation.z = -0.3 - s * 0.4; }
  },
  sorry(G) {
    const cs = ['#ff2fd0', '#29e6ff', '#ffe92e', '#2fe04a', '#ff3b3b', '#3a5bff'];
    for (let i = 0; i < 15; i++) { const x = (i % 5) * 0.62 - 4.2, y = Math.floor(i / 5) * 0.62; if (hasard() < 0.18 && y > 0) continue; bloc(0.58, 0.58, 0.58, cs[(i * 5 + (y > 0 ? 2 : 0)) % 6], x, y + 0.29, 0.9 + hasard() * 0.1, G, { roughness: 0.4 }); }
    [[3.4, 0.45, 1.3], [3.9, 0.45, 0.4], [3, 0.4, 0.5], [3.45, 1.1, 0.8]].forEach(([x, y, z], i) => { const m = boule(0.45, cs[i], x, y, z, G, { roughness: 0.15 }); m.scale.y = 0.72; });
  },
  cross(G) {
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) bloc(0.62, 0.08, 0.62, ARC[(i * 2 + j * 3) % 7], -4 + j * 0.64, 0.05, 2.1 - i * 0.64, G, { roughness: 0.3 });
    for (const [x, y, z, r] of [[3.4, 1, 1, 0.7], [-3.1, 2.3, -0.6, 0.6], [4, 2.2, -0.6, 0.45]]) { const m = poser(etoile(r, 0.18), mat('#3cf08e', { emissive: '#18a85a', emissiveIntensity: 0.5, roughness: 0.25 }), x, y, z, G); tournants.push(m); }
    for (const [x, h] of [[-3.75, 0.7], [-3.05, 1.05], [-2.35, 0.45]]) bloc(0.7, h, 0.7, '#ffb52e', x, h / 2, -1.5, G);
  },
  game_over(G) {
    const cs = ['#fff2a0', '#ffd12e', '#ff9a1f', '#ff5a1f', '#c92a12']; for (let i = 0; i < 90; i++) { const a = hasard() * 6.28, r = Math.pow(hasard(), 0.7) * 1.25, h = hasard() * 2.3, k = borne((r + h * 0.35) / 1.9, 0, 0.99); bloc(0.34, 0.34, 0.34, cs[Math.floor(k * 5)], Math.round((-3 + Math.cos(a) * r * (1 - h * 0.25)) / 0.34) * 0.34, Math.round((0.2 + h) / 0.34) * 0.34, Math.round((0.5 + Math.sin(a) * r * (1 - h * 0.25)) / 0.34) * 0.34, G, { emissive: cs[Math.floor(k * 5)], emissiveIntensity: 0.25 }); }
    const coeur = ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000']; for (const [k, X] of [[0, 2.7], [1, 3.6], [2, 4.5]]) { const H = new T.Group(); H.position.set(X, 1 + k * 0.35, 1 - k * 0.7); G.add(H); const g = []; coeur.forEach((l, j) => [...l].forEach((c, i) => { if (c === '1') { const b = new T.BoxGeometry(0.115, 0.115, 0.2); b.translate((i - 3) * 0.115, (3 - j) * 0.115, 0); g.push(b); } })); poser(mergeGeometries(g), mat('#ff2f4d', { roughness: 0.3 }), 0, 0, 0, H); tournants.push(H); }
  },
  electron(G) {
    for (const s of [-1, 1]) { const E = new T.Group(); E.position.set(s * 3.3, 0, 0.3); E.rotation.y = -s * 0.35; G.add(E); bloc(1.25, 2.7, 0.95, '#8d93a6', 0, 1.35, 0, E, { roughness: 0.4 }); for (const [y, r] of [[0.72, 0.46], [1.68, 0.36], [2.34, 0.18]]) { const g = new T.CylinderGeometry(r, r * 0.7, 0.12, 24); g.rotateX(Math.PI / 2); const m = poser(g, mat('#23263a', { roughness: 0.3 }), 0, y, 0.5, E, false); m.userData.pulse = 1; hp.push(m); boule(r * 0.35, '#c9d2ee', 0, y, 0.55, E, { metalness: 0.7, roughness: 0.2 }); } }
    const P = new T.Group(); P.position.set(-1.1, 4.55, -1.7); G.add(P); bloc(0.95, 0.32, 0.3, '#27c24b', 0, 0, 0, P, { roughness: 0.2 }); bloc(0.32, 0.95, 0.3, '#27c24b', 0, 0, 0, P, { roughness: 0.2 });
  },
  xan_nie(G) {
    const L = new T.Group(); L.position.set(-3.1, 0, 1); L.rotation.y = 0.4; G.add(L); bloc(1.05, 1.5, 1.05, '#ffffff', 0, 0.75, 0, L, { roughness: 0.5 }); bloc(1.07, 0.5, 1.07, '#2b7fd0', 0, 0.45, 0, L, { roughness: 0.5 }); const t = new T.CylinderGeometry(0.02, 0.74, 0.6, 4); t.rotateY(Math.PI / 4); poser(t, mat('#ffffff'), 0, 1.8, 0, L); bloc(1.05, 0.22, 0.06, '#ffffff', 0, 2.15, 0, L);
    const f = new T.CylinderGeometry(1.3, 1.45, 0.06, 28); poser(f, mat('#ffffff', { roughness: 0.15 }), -2.3, 0.03, 1.7, G, false);
    const s = new T.Shape(); [[0, 0], [0, -1.6], [0.38, -1.25], [0.62, -1.85], [0.9, -1.72], [0.66, -1.15], [1.15, -1.12]].forEach((p, i) => s[i ? 'lineTo' : 'moveTo'](...p)); const g = new T.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false }); const m = poser(g, mat('#ffffff'), 2.9, 2.5, 0.6, G); m.scale.setScalar(1.1); const g2 = g.clone(); const n = poser(g2, mat('#10121c'), 2.84, 2.6, 0.5, G); n.scale.setScalar(1.22);
  },
};
const hp = [];
iles.forEach((s, k) => {
  const G = new T.Group(); G.position.set(s.x, 0, s.z); G.rotation.y = Math.atan2(-s.dx, -s.dz); S.add(G);
  const p = cover(s.cover, 3.1, s.x + s.dx * 2.7, 0.55, s.z + s.dz * 2.7, G.rotation.y); p.plan.userData.ile = k; cibles.push(p.plan);
  poser(new T.BoxGeometry(2.6, 0.5, 0.7), mat('#ffffff', { roughness: 0.3 }), 0, 0.2, -2.7, G);
  const n = nom3d(s.titre); n.position.set(s.x + s.dx * 2.7, 4.75, s.z + s.dz * 2.7); S.add(n); s.nom = n;
  DECORS[s.slug]?.(G); arbre(-4.4, -2.1, 0.8, G); arbre(4.5, -1.9, 0.95, G, '#6fcb4b');
});

{ // le bœuf de Kobe et la guitare, de part et d'autre de l'écran
  ileau(-14.5, -19.5, 4.2, -0.9); ileau(14.5, -19.5, 4.2, -0.9);
  const viande = dessin(512, 512, (c, w) => { c.fillStyle = '#d63a4a'; c.fillRect(0, 0, w, w); c.lineCap = 'round'; for (let i = 0; i < 60; i++) { let x = hasard() * w, y = hasard() * w, a = hasard() * 6.28; c.strokeStyle = `rgba(255,${214 + hasard() * 30 | 0},${205 + hasard() * 30 | 0},${0.55 + hasard() * 0.4})`; c.lineWidth = 2 + hasard() * 5; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 6; k++) { a += (hasard() - 0.5) * 1.5; x += Math.cos(a) * 24; y += Math.sin(a) * 24; c.lineTo(x, y); } c.stroke(); } });
  viande.wrapS = viande.wrapT = T.RepeatWrapping; viande.repeat.set(0.28, 0.28);
  const f = new T.Shape(); f.moveTo(-1.9, -0.3); f.bezierCurveTo(-2.1, 1.2, -0.9, 1.7, 0.1, 1.25); f.bezierCurveTo(1.1, 0.85, 2.2, 1.2, 2.2, 0.1); f.bezierCurveTo(2.2, -1.1, 1, -1.3, 0, -1.25); f.bezierCurveTo(-1, -1.2, -1.8, -1.2, -1.9, -0.3);
  const st = new T.Group(); st.position.set(-14.5, 1.7, -18.6); st.rotation.set(-0.5, 0.45, 0); S.add(st);
  const ex = (d, b, e) => { const g = new T.ExtrudeGeometry(f, { depth: d, bevelSize: b, bevelThickness: 0.1, bevelSegments: 4, curveSegments: 24 }); g.scale(e, e, 1); return g; };
  poser(ex(0.5, 0.16, 1.04), mat('#fff0e2', { roughness: 0.45 }), 0, 0, -0.08, st); poser(ex(0.56, 0.02, 0.94), new T.MeshStandardMaterial({ map: viande, roughness: 0.35 }), 0, 0, 0, st);
  poser(new T.BoxGeometry(5.4, 3.9, 0.3), mat('#b5773f', { roughness: 0.7 }), 0, 0, -0.5, st); poser(new T.BoxGeometry(3, 1.4, 1.6), mat('#8f5a2c'), -14.5, -0.3, -19.7, S);
  const g = new T.Shape(); [[0, 1.1], [0.5, 0.75], [1.7, 1.75], [1.15, 0.2], [2.1, -1.5], [0.75, -0.75], [0, -1.95], [-0.75, -0.75], [-1.9, -1.75], [-1.15, 0.15], [-1.7, 1.45], [-0.5, 0.75]].forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p));
  const gu = new T.Group(); gu.position.set(14.5, 1.55, -18.9); gu.rotation.set(-0.08, -0.4, -0.28); S.add(gu); const no = mat('#2c2e3c', { roughness: 0.3, metalness: 0.35 });
  poser(new T.ExtrudeGeometry(g, { depth: 0.3, bevelSize: 0.08, bevelThickness: 0.06, bevelSegments: 3 }), no, 0, 0, 0, gu); bloc(0.34, 3.1, 0.16, '#5a3a2a', 0, 2.4, 0.3, gu); bloc(0.56, 0.75, 0.16, '#2c2e3c', 0, 4.2, 0.3, gu); bloc(0.7, 0.28, 0.1, '#e9eefc', 0, -0.35, 0.4, gu, { metalness: 0.8, roughness: 0.2 });
  for (let i = -2; i < 3; i++) bloc(0.012, 4.6, 0.012, '#ffffff', i * 0.055, 1.9, 0.44, gu, { metalness: 0.6 });
}
// îlots et nuages au loin
const loin = [];
for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28 + 0.26, r = 50 + hasard() * 22, e = 3 + hasard() * 2.6, G = ileau(Math.sin(a) * r, Math.cos(a) * r, e, -3 + hasard() * 11); const n = 1 + Math.floor(hasard() * 3); for (let k = 0; k < n; k++) arbre((hasard() - 0.5) * e, (hasard() - 0.5) * e, 1.1 + hasard() * 0.8, G, k % 2 ? '#58b944' : '#6fcb4b'); loin.push({ G, e, t: 0, vif: true }); }
{ const g = new T.SphereGeometry(1, 14, 10), n = 110, m = new T.InstancedMesh(g, new T.MeshLambertMaterial({ color: '#ffffff', emissive: '#b9c6f7', emissiveIntensity: 0.55 }), n); let k = 0; for (let c = 0; c < 22; c++) { const a = c / 22 * 6.28, r = 36 + hasard() * 55, y = -14 - hasard() * 8, e = 3 + hasard() * 4; for (let j = 0; j < 5; j++) { M4.compose(V.set(Math.sin(a) * r + (j - 2) * e * 0.8, y + (j % 2) * e * 0.35, Math.cos(a) * r + (hasard() - 0.5) * e), Q.identity(), W.set(e, e * 0.62, e * (0.7 + hasard() * 0.3))); m.setMatrixAt(k++, M4); } } m.frustumCulled = false; S.add(m); }
{ // touffes d'herbe et fleurs des îles
  const b = []; for (let i = 0; i < 4; i++) { const g = new T.ConeGeometry(0.035, 0.3, 3); g.translate(0, 0.14, 0); g.rotateZ((hasard() - 0.5) * 0.9); g.rotateY(i * 1.6); b.push(g); } const L = []; iles.forEach((s) => { for (let i = 0; i < 46; i++) { const a = hasard() * 6.28, r = Math.sqrt(hasard()) * (R_ILE - 0.4); if (Math.abs(-Math.cos(a - s.a)) > 0.9 && r < 5) continue; L.push([s.x + Math.sin(a) * r, s.z + Math.cos(a) * r]); } });
  const m = new T.InstancedMesh(mergeGeometries(b), mat('#5cb53a', { roughness: 1 }), L.length); L.forEach(([x, z], i) => { M4.compose(V.set(x, 0, z), Q.setFromAxisAngle(Y, hasard() * 6), W.setScalar(0.8 + hasard() * 0.8)); m.setMatrixAt(i, M4); }); m.receiveShadow = true; m.frustumCulled = false; S.add(m); }

// ---------- bulles de savon, une note dedans ----------
const mBulle = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT }, vertexShader: 'varying vec3 n,w;varying float o;void main(){n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);w=normalize(-p.xyz);o=modelMatrix[3].x;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 n,w;varying float o;uniform float uT;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(w))),2.);vec3 c=.72+.28*cos(6.28*(f*1.4+n.y*.35+uT*.08+o)+vec3(0.,2.1,4.2));float s=smoothstep(.93,.98,dot(normalize(n),normalize(vec3(-.45,.7,.55))));gl_FragColor=vec4(c+s,.10+f*.75+s*.8);}' });
const mNote = mat('#dfe6f7', { metalness: 1, roughness: 0.16 });
const gNote = (() => { const t = (x) => { const e = new T.SphereGeometry(0.11, 14, 10); e.scale(1.25, 0.85, 0.7); e.rotateZ(0.35); e.translate(x, -0.16, 0); const b = new T.BoxGeometry(0.035, 0.42, 0.05); b.translate(x + 0.11, 0.05, 0); return [e.toNonIndexed(), b.toNonIndexed()]; }; const h = new T.BoxGeometry(0.36, 0.085, 0.05); h.rotateZ(0.12); h.translate(0.115, 0.25, 0); return mergeGeometries([...t(-0.17), ...t(0.17), h.toNonIndexed()]); })();
const bulles = []; const gB = new T.SphereGeometry(0.46, 24, 16);
const bulle = (x, z) => { const G = new T.Group(); G.position.set(x, 1.05, z); const b = new T.Mesh(gB, mBulle); G.add(b); const n = new T.Mesh(gNote, mNote); n.castShadow = true; G.add(n); S.add(G); bulles.push({ G, n, x, z, p: hasard() * 6, la: true }); };
iles.forEach((s) => { bulle(s.dx * 17, s.dz * 17); bulle(s.dx * 21.5, s.dz * 21.5); bulle(s.x - s.dz * 2.6 - s.dx * 1.2, s.z + s.dx * 2.6 - s.dz * 1.2); });
const va = new T.Vector3();
const libres = Array.from({ length: 26 }, () => { const b = new T.Mesh(gB, mBulle); b.scale.setScalar(0.6 + hasard() * 3); b.position.set((hasard() - 0.5) * 70, -8 + hasard() * 26, (hasard() - 0.5) * 70); b.userData.v = 0.25 + hasard() * 0.4; S.add(b); return b; });

// confettis
const NC = 160, conf = new T.InstancedMesh(new T.PlaneGeometry(0.13, 0.2), new T.MeshBasicMaterial({ side: T.DoubleSide }), NC); conf.frustumCulled = false; conf.visible = false; const cf = Array.from({ length: NC }, () => ({ p: new T.Vector3(), v: new T.Vector3(), r: hasard() * 6 })); cf.forEach((_, i) => conf.setColorAt(i, C1.set(ARC[i % 7]))); S.add(conf); let tConf = 9;
const fete = (p) => { tConf = 0; conf.visible = true; cf.forEach((c) => { c.p.copy(p); const a = Math.random() * 6.28, r = 1 + Math.random() * 3.4; c.v.set(Math.cos(a) * r, 2.5 + Math.random() * 4.5, Math.sin(a) * r); }); };
const plus3 = nom3d('+3', '#ffe45e'); plus3.scale.set(8, 2, 1); plus3.visible = false; S.add(plus3); let tPlus = 9;

// ---------- son : petites notes de piano fabriquées dans la page ----------
let AC = null, muet = lire('kemcy_son') === 'non', sortie;
const reveil = () => { if (AC) { AC.resume?.(); return; } const K = window.AudioContext || window.webkitAudioContext; if (!K) return; AC = new K(); sortie = AC.createGain(); sortie.gain.value = muet ? 0 : 0.5; sortie.connect(AC.destination); };
const GAMME = [0, 3, 5, 7, 10];
const note = (i, vol = 0.32) => { if (!AC) return; const s = 57 + GAMME[((i % 5) + 5) % 5] + 12 * (Math.floor(i / 5) % 3), f = 440 * 2 ** ((s - 69) / 12), t = AC.currentTime, g = AC.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + 1.1); g.connect(sortie); [[1, 'triangle', 1], [2, 'sine', 0.35], [3, 'sine', 0.12]].forEach(([k, type, v]) => { const o = AC.createOscillator(), q = AC.createGain(); o.type = type; o.frequency.value = f * k; q.gain.value = v; o.connect(q); q.connect(g); o.start(t); o.stop(t + 1.15); }); };
const choc = (f = 110, d = 0.12, v = 0.4) => { if (!AC) return; const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(f * 1.7, t); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(g); g.connect(sortie); o.start(t); o.stop(t + d + 0.02); };
const souffle = () => { if (!AC) return; const n = AC.sampleRate * 0.35, b = AC.createBuffer(1, n, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2; const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); f.type = 'bandpass'; f.frequency.value = 3200; g.gain.value = 0.5; s.buffer = b; s.connect(f); f.connect(g); g.connect(sortie); s.start(); };

const bruit = (n = 2) => { const b = AC.createBuffer(1, AC.sampleRate * n, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
const explosion = (v = 1, d = 1.4) => { if (!AC) return; const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(26, t + d * 0.7); g.gain.setValueAtTime(0.9 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(g); g.connect(sortie); o.start(t); o.stop(t + d); const s = AC.createBufferSource(), f = AC.createBiquadFilter(), q = AC.createGain(); s.buffer = bruit(d); f.type = 'lowpass'; f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(120, t + d); q.gain.setValueAtTime(0.7 * v, t); q.gain.exponentialRampToValueAtTime(0.001, t + d); s.connect(f); f.connect(q); q.connect(sortie); s.start(); };
const siffle = (a, b, d, v = 0.25) => { if (!AC) return; const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(), f = AC.createBiquadFilter(); o.type = 'sawtooth'; f.type = 'bandpass'; f.Q.value = 5; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + d); f.frequency.setValueAtTime(a * 2, t); f.frequency.exponentialRampToValueAtTime(b * 2, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + d * 0.15); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(f); f.connect(g); g.connect(sortie); o.start(t); o.stop(t + d); };
let ronfle = null; // souffle continu de l'aura et de la boule
const sonAura = (f, b) => { if (!AC) return; if (!ronfle) { const s = AC.createBufferSource(), bp = AC.createBiquadFilter(), g = AC.createGain(), o = AC.createOscillator(), o2 = AC.createOscillator(), lp = AC.createBiquadFilter(), g2 = AC.createGain(); s.buffer = bruit(3); s.loop = true; bp.type = 'bandpass'; bp.Q.value = 0.8; g.gain.value = 0; s.connect(bp); bp.connect(g); g.connect(sortie); o.type = o2.type = 'sawtooth'; lp.type = 'lowpass'; lp.frequency.value = 420; g2.gain.value = 0; o.connect(lp); o2.connect(lp); lp.connect(g2); g2.connect(sortie); s.start(); o.start(); o2.start(); ronfle = { bp, g, o, o2, g2, lp }; } const t = AC.currentTime, h = 55 + b * 90; ronfle.g.gain.setTargetAtTime(f * 0.16 + b * 0.1, t, 0.08); ronfle.bp.frequency.setTargetAtTime(500 + 700 * f + 900 * b + Math.sin(uT.value * 23) * 160, t, 0.05); ronfle.g2.gain.setTargetAtTime(f * 0.05 + b * 0.13, t, 0.1); ronfle.o.frequency.setTargetAtTime(h, t, 0.1); ronfle.o2.frequency.setTargetAtTime(h * 1.508, t, 0.1); ronfle.lp.frequency.setTargetAtTime(380 + b * 900, t, 0.1); };

// ---------- personnage ----------
const perso = new T.Group(); S.add(perso); perso.position.set(0, 0, 5.2);
const pivot = new T.Group(), cale = new T.Group(); pivot.position.y = 0.8; cale.position.y = -0.8; pivot.add(cale); perso.add(pivot); pivot.visible = false;
let mixer = null, clips = {}, courant = null, heros = null, K = null;
const DANSES = ['griddy', 'flow', 'shuffle', 'plus3', 'floss', 'sturdy', 'woah', 'jerk', 'charleston', 'orange', 'scuba', 'moulin'];
const NOMS = { griddy: 'Griddy', flow: 'Flow', shuffle: 'Shuffle', plus3: '+3', floss: 'Floss', sturdy: 'Sturdy', woah: 'Woah', jerk: 'Jerk', charleston: 'Charleston', orange: 'Orange', scuba: 'Scuba', moulin: 'Moulin' };
const jouer = (n, f = 0.2) => { const a = clips[n]; if (!a || a === courant) return; a.reset().setEffectiveWeight(1).fadeIn(f).play(); courant?.fadeOut(f); courant = a; };
const charge = $('#monde-charge');
async function venir() {
  const L = new GLTFLoader(); charge.hidden = false;
  const a = await L.loadAsync(D.perso, (e) => { charge.textContent = `Kemcy+3 arrive… ${(e.loaded / 1e6).toFixed(1)} Mo`; });
  heros = habiller(a.scene); cale.add(a.scene); mixer = new T.AnimationMixer(a.scene); for (const c of a.animations) clips[c.name] = mixer.clipAction(c);
  K = new Squelette(a.scene); clips.nod.play(); mixer.setTime(0.6); K.saisirPoing(); mixer.stopAllAction(); mixer.setTime(0); repos();
  charge.hidden = true; boite.classList.add('pret'); if (calme) { pivot.visible = true; K.pose('fier', 9, true); aura.but = 0.4; } else arrivee();
}
const repos = () => jouer('nod', 0.25);
const visage = (n) => heros?.visage(n);

// ---------- pouvoirs ----------
const aura = new Aura(S, uT), orbe = new Boule(S, uT), comete = new Comete(S, uT), gros = new Boum(S, uT), petit = new Boum(S, uT);
const eclair = $('#monde-eclair'); const flash = (o = 0.9) => { eclair.style.transition = 'none'; eclair.style.opacity = calme ? 0 : o; void eclair.offsetWidth; eclair.style.transition = 'opacity .55s ease-out'; eclair.style.opacity = 0; };
const fissures = (() => { const t = dessin(512, 512, (c, w) => { c.clearRect(0, 0, w, w); c.translate(w / 2, w / 2); const g = c.createRadialGradient(0, 0, 8, 0, 0, 120); g.addColorStop(0, 'rgba(30,14,8,.85)'); g.addColorStop(1, 'rgba(30,14,8,0)'); c.fillStyle = g; c.fillRect(-w, -w, 2 * w, 2 * w); c.strokeStyle = '#2a140c'; c.lineCap = 'round'; const br = (x, y, a, l, e) => { for (let k = 0; k < l; k++) { const nx = x + Math.cos(a) * 17, ny = y + Math.sin(a) * 17; c.lineWidth = e * (1 - k / l) + 0.8; c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke(); x = nx; y = ny; a += (hasard() - 0.5) * 0.9; if (hasard() < 0.28 && l - k > 2) br(x, y, a + (hasard() < 0.5 ? 0.8 : -0.8), (l - k) * 0.6 | 0, e * 0.6); } }; for (let i = 0; i < 11; i++) br(0, 0, i / 11 * 6.28 + hasard() * 0.4, 9 + hasard() * 5 | 0, 9); }); const m = new T.Mesh(new T.PlaneGeometry(5.4, 5.4).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0 })); m.position.y = 0.045; m.renderOrder = 1; S.add(m); return m; })();
const DEPART = new T.Vector3(-13, 27, -34); let seq = null, secousse = 0, nuitBut = 0, tFis = 99, auraOn = false, tb = -1, lancer = null, tPose = 0;
// l'arrivée : comète verte, impact, puis l'aura explose
function arrivee() { if (!K) return; seq = { t: 0, pas: 0 }; danse = null; jauge = -1; E.jauge.hidden = true; tb = -1; vol.on = false; auraOn = false; majAura(); vit = 0; vy = 0; sol = true; if (mode === 'jeu') perso.position.set(0, 0, 5.2); perso.position.y = 0; pivot.visible = false; pivot.rotation.x = 0; cap = mode === 'jeu' ? yaw : 0; aura.but = aura.f = 0; siffle(1500, 160, 1.7, 0.22); }
const finArrivee = () => { seq = null; K.pose(null, 5); visage('sourire'); aura.but = auraOn ? 0.6 : 0; nuitBut = 0; danse = null; tDanse = 0; suite = 0; };
const impact = (P, e) => { gros.feu(V.copy(P).setY(P.y + 0.1), e, 1, true); secousse = 1; explosion(1); if (Math.hypot(P.x, P.z) < R_PARQUET) { fissures.position.set(P.x, 0.045, P.z); tFis = 0; } };
function jouerArrivee(dt) {
  const s = (seq.t += dt), P = perso.position; const passe = (k) => seq.pas < k && (seq.pas = k);
  if (s < 1.6) { nuitBut = 1; const u = borne((s - 0.35) / 1.25); comete.g.visible = u > 0; comete.g.position.lerpVectors(DEPART, V.set(P.x, 0.6, P.z), u ** 1.35); comete.g.lookAt(P.x, 0.6, P.z); return; }
  if (passe(1)) { comete.g.visible = false; pivot.visible = true; impact(P, 2.7); flash(); K.pose('atterrit', 30, true); aura.but = 0.45; aura.f = 0.6; visage('sourire'); }
  if (s > 2.75 && passe(2)) { K.pose('charge', 6); siffle(90, 620, 1.2, 0.2); }
  if (s > 3.15 && passe(3)) { visage('cri'); aura.but = 1; secousse = 0.75; explosion(0.55, 1); petit.feu(V.set(P.x, 0.1, P.z), 1.7, 0.6, true, false); flash(0.35); }
  if (s > 3.2 && s < 5.5) secousse = Math.max(secousse, 0.36);
  if (s > 5.5 && passe(4)) { K.pose('fier', 7); visage('sourire'); aura.but = 0.55; nuitBut = 0; }
  if (s > 7.6) finArrivee();
}
const majAura = () => { E.bAura.setAttribute('aria-pressed', String(auraOn)); E.bSaut.textContent = auraOn ? 'Voler' : 'Sauter'; };
const basculer = () => { if (mode !== 'jeu' || !K || seq?.pas < 2) return; if (seq) finArrivee(); auraOn = !auraOn; aura.but = auraOn ? 1 : 0; majAura(); if (auraOn) { danse = null; K.pose('charge', 12); tPose = 0.75; visage('cri'); secousse = 0.55; explosion(0.45, 0.9); petit.feu(V.copy(perso.position).setY(perso.position.y + 0.1), 1.5, sol ? 0.5 : 0, sol, false); siffle(120, 700, 0.6, 0.2); dire('Aura !', 'petit'); } E.aide.classList.add('vu'); };
const tenirBoule = () => { if (mode !== 'jeu' || !K || lancer || tb >= 0 || seq?.pas < 2) return; if (seq) finArrivee(); danse = null; jauge = -1; E.jauge.hidden = true; tb = 0; };
const devant = (o) => o.set(-Math.sin(yaw), 0, -Math.cos(yaw));
const lacherBoule = () => {
  if (tb < 0) return; const t = tb; tb = -1; cap = yaw + Math.PI; E.aide.classList.add('vu');
  if (t < 0.3) { K.pose('rafale', 26); tPose = 0.42; const L = tirs.filter((q) => !q.m.visible); if (L.length < 3) return; const vy0 = borne(-pitch * 0.5 + 0.17, -0.3, 0.45); aura.but = Math.max(aura.but, 0.6);
    for (const k of [-1, 0, 1]) { const b = L[k + 1], a = yaw - k * 0.2; b.v.set(-Math.sin(a), vy0, -Math.cos(a)).multiplyScalar(24); b.m.position.copy(perso.position).addScaledVector(b.v, 0.03).add(V.set(Math.cos(yaw) * (0.35 + k * 0.45), 0.95, -Math.sin(yaw) * (0.35 + k * 0.45))); b.m.lookAt(V.copy(b.m.position).add(b.v)); b.m.visible = true; b.t = 0; b.chef = k === 0; } secousse = 0.35; siffle(900, 220, 0.25, 0.22); return; }
  // grosse boule : elle vise l'île lointaine la plus en face de la caméra
  const d = devant(new T.Vector3()), P = perso.position; let but = null, best = 0.5; for (const q of loin) { if (!q.vif) continue; V.copy(q.G.position).sub(P).setY(0).normalize(); const c = V.dot(d); if (c > best) { best = c; but = q; } }
  const a = but ? but.G.position.clone().add(new T.Vector3(0, -0.5, 0)) : P.clone().addScaledVector(d, 58).setY(P.y + 2); lancer = { de: orbe.g.position.clone(), a, but, t: 0, d: borne(orbe.g.position.distanceTo(a) / 36, 0.9, 1.8), r: orbe.r, attend: 0.16 }; K.pose('lance', 22); visage('cri'); tPose = 0.9; siffle(700, 90, 1.4, 0.3); secousse = 0.4;
};
const tirs = Array.from({ length: 9 }, () => { const m = new T.Mesh(orbe.m.geometry, orbe.m.material); m.scale.set(0.3, 0.3, 0.95); m.visible = false; S.add(m); return { m, v: new T.Vector3(), t: 0 }; });
const sources = iles.map((s) => new T.Vector3(s.x, 1, s.z)).concat(loin.map((q) => q.G.position));
function majPouvoirs(dt) {
  const P = perso.position; let force = 0;
  if (tb >= 0) { tb += dt; cap += angle(cap, yaw + Math.PI) * Math.min(1, dt * 12); if (tb > 0.3) { const u = borne((tb - 0.3) / 3.2), r = 0.18 + 1.75 * (1 - (1 - u) ** 1.6); K.pose('boule', 10); visage('cri'); tPose = 0.2; aura.but = 0.85; nuitBut = 0.9; force = 1; orbe.taille(r * (1 + 0.025 * Math.sin(tv * 26))); orbe.g.position.set(P.x, P.y + 1.95 + r * 1.12, P.z); secousse = Math.max(secousse, 0.12 + 0.2 * u); } }
  else if (lancer) { if ((lancer.attend -= dt) > 0) orbe.g.position.addScaledVector(devant(V), dt * 3); else { lancer.t += dt / lancer.d; const u = borne(lancer.t); orbe.g.position.lerpVectors(lancer.de, lancer.a, u ** 1.5); if (u >= 1) { gros.feu(lancer.a, 4.5 + lancer.r * 4.5, 1.1, false); secousse = 1; explosion(1, 2); flash(0.55); nuitBut = 0; if (lancer.but) { const q = lancer.but; q.vif = false; q.t = 0; q.G.visible = false; pts += 3; if (pts > record) { record = pts; garder('kemcy_record', record); } compte(); dire('+3 !', 'trois'); } else dire('Boum !', 'petit'); lancer = null; orbe.taille(0); if (mode === 'jeu') aura.but = auraOn ? 0.6 : 0; } } }
  else if (orbe.r > 0) orbe.taille(0);
  orbe.aspirer(dt, sources, orbe.g.position, force);
  if (tPose > 0 && (tPose -= dt) <= 0 && !seq) { K.pose(null, 7); visage('sourire'); if (!lancer) aura.but = auraOn ? 0.6 : 0; }
  for (const b of tirs) if (b.m.visible) { b.t += dt; b.m.position.addScaledVector(b.v, dt); const touche = b.m.position.y < 0.15 && bord(b.m.position.x, b.m.position.z) < 0; if (b.t > 1.0 || touche) { b.m.visible = false; if (b.chef) { petit.feu(b.m.position, 2.6, touche ? 0.6 : 0, touche); explosion(0.45, 0.7); secousse = Math.max(secousse, 0.35); } } }
  for (const q of loin) if (!q.vif) { q.t += dt; if (q.t > 11) { q.G.visible = true; const u = borne((q.t - 11) / 0.7) - 1; q.G.scale.setScalar(Math.max(0.01, 1 + 2.2 * u * u * u + 1.2 * u * u)); if (u >= 0) { q.vif = true; q.G.scale.setScalar(1); } } }
  if (tFis < 12) { tFis += dt; fissures.material.opacity = borne((11 - tFis) / 3) * 0.9; }
  uNuit.value += (nuitBut - uNuit.value) * (1 - Math.exp(-dt * (nuitBut > uNuit.value ? 3.2 : 2))); const n = uNuit.value; soleil.intensity = 2.3 * (1 - 0.62 * n); S.environmentIntensity = 0.85 * (1 - 0.58 * n); S.fog.color.copy(JOUR).lerp(NUIT, n); boite.classList.toggle('nuit', n > 0.4);
  aura.maj(dt, tv, P, cam, P.y < 0.3 && bord(P.x, P.z) < 0.2); gros.maj(dt); petit.maj(dt); sonAura(aura.f, tb > 0.3 ? borne((tb - 0.3) / 3.2) : lancer ? 0.7 : 0); secousse *= Math.exp(-dt * 3.4);
}
const JOUR = new T.Color('#c3d3fb'), NUIT = new T.Color('#1d3a55');

// ---------- ballon ----------
const RB = 0.24; const ballon = new T.Mesh(new T.SphereGeometry(RB, 32, 22), new T.MeshStandardMaterial({ roughness: 0.6, map: dessin(1024, 512, (c, w, h) => { c.fillStyle = '#f0762b'; c.fillRect(0, 0, w, h); for (let i = 0; i < 5000; i++) { c.fillStyle = hasard() < 0.5 ? '#ff8c40' : '#dd6620'; c.fillRect(hasard() * w, hasard() * h, 3, 3); } c.strokeStyle = '#21130c'; c.lineWidth = 11; c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w, h / 2); for (const x of [0, 0.5, 1]) { c.moveTo(x * w, 0); c.lineTo(x * w, h); } c.stroke(); for (const x of [0.25, 0.75]) { c.beginPath(); c.ellipse(x * w, h / 2, w * 0.13, h * 0.36, 0, 0, 7); c.stroke(); } }) })); ballon.castShadow = true; S.add(ballon);
const vol = { on: false, v: new T.Vector3(), t: 0, dedans: false, pts: 0, passe: false, touche: false };
let pts = 0, serie = 0, record = +(lire('kemcy_record') || 0), notes = 0;

// ---------- commandes ----------
let mode = 'vitrine', yaw = 0, pitch = 0.2, vit = 0, cap = 0, vy = 0, sol = true, danse = null, tDanse = 0, jauge = -1, dernier = -1, iDanse = 0;
const appui = new Set(), joy = { x: 0, y: 0, id: null };
const TC = { KeyW: 'h', KeyZ: 'h', ArrowUp: 'h', KeyS: 'b', ArrowDown: 'b', KeyA: 'g', KeyQ: 'g', ArrowLeft: 'g', KeyD: 'd', ArrowRight: 'd', ShiftLeft: 'vite', ShiftRight: 'vite' };
const E = { bJouer: $('#monde-jouer'), bQuit: $('#monde-quitter'), bTir: $('#monde-tir'), bDanse: $('#monde-danse'), bSaut: $('#monde-saut'), bAura: $('#monde-aura'), bBoule: $('#monde-boule'), bArr: $('#monde-arrivee'), bRevoir: $('#monde-revoir'), bSon: $('#monde-son'), bCarte: $('#monde-carte'), liste: $('#monde-liste'), pts: $('#monde-pts'), notes: $('#monde-notes'), jauge: $('#monde-jauge'), cri: $('#monde-cri'), fiche: $('#monde-fiche'), aide: $('#monde-aide'), joy: $('#monde-joy') };
const dire = (t, c = '') => { E.cri.textContent = t; E.cri.className = c; void E.cri.offsetWidth; E.cri.classList.add('on'); };
const compte = () => { E.pts.textContent = pts; E.notes.textContent = `${notes}/${bulles.length}`; $('#monde-record').textContent = record; };
let suite = 0, haut3 = false; // suite : enchaînement de la vitrine ; haut3 : bouton Voler tenu
const danser = (n) => { if (!mixer || seq || tb >= 0) return; K.pose(null, 9); tPose = 0; danse = n || DANSES[iDanse++ % DANSES.length]; tDanse = 0; jouer(danse); if (mode === 'jeu') dire(NOMS[danse] || danse, 'petit'); };
const sauter = () => { if (seq?.pas >= 2) finArrivee(); if (sol && mode === 'jeu' && !seq && tb < 0) { vy = auraOn ? 8 : 6.4; sol = false; danse = null; choc(220, 0.1, 0.2); } };
const surTerrain = () => Math.hypot(perso.position.x, perso.position.z) < R_CENTRE;
const charger = () => { if (mode !== 'jeu' || vol.on || jauge >= 0 || !surTerrain() || !sol || seq || tb >= 0) return; danse = null; jauge = 0; E.jauge.hidden = false; const i = ideal(); E.jauge.style.setProperty('--ideal', i); };
const dPanier = () => Math.hypot(perso.position.x - PANIER.x, perso.position.z - PANIER.z);
const ideal = () => borne(0.3 + dPanier() * 0.032, 0.34, 0.92);
const tirer = () => {
  if (jauge < 0) return; const p = Math.abs(((jauge + 1) % 2) - 1), e = p - ideal(); jauge = -1; E.jauge.hidden = true;
  const d = dPanier(), dir = va.set(PANIER.x - perso.position.x, 0, PANIER.z - perso.position.z).normalize(); ballon.position.set(perso.position.x + dir.x * 0.3, perso.position.y + 2.05, perso.position.z + dir.z * 0.3);
  vol.dedans = Math.abs(e) < 0.062; const T_ = 0.85 + d * 0.045, rate = vol.dedans ? e * 1.6 : Math.sign(e) * mel(0.44, 2.6, borne((Math.abs(e) - 0.062) / 0.3)), cx = PANIER.x + dir.x * rate, cz = PANIER.z + dir.z * rate;
  vol.v.set((cx - ballon.position.x) / T_, (PANIER.y - ballon.position.y + 0.5 * 11 * T_ * T_) / T_, (cz - ballon.position.z) / T_); vol.on = true; vol.t = 0; vol.T = T_; vol.passe = false; vol.pts = d > TROIS ? 3 : 2; choc(300, 0.09, 0.2); E.aide.classList.add('vu');
};
const marque = () => {
  pts += vol.pts; serie++; if (pts > record) { record = pts; garder('kemcy_record', record); } compte(); souffle(); fete(V.copy(PANIER)); [0, 2, 4].forEach((k, i) => setTimeout(() => note(5 + k + serie, 0.3), i * 90));
  if (vol.pts === 3) { plus3.position.copy(PANIER).add(W.set(0, 1, 0.8)); plus3.visible = true; tPlus = 0; dire(serie > 2 ? `+3 · ${serie} de suite` : '+3 !', 'trois'); } else dire(serie > 2 ? `+2 · ${serie} de suite` : '+2');
};
const entrer = () => { if (mode === 'jeu' || !K) return; reveil(); if (seq) finArrivee(); pivot.visible = true; comete.g.visible = false; perso.position.y = 0; mode = 'jeu'; danse = null; K.pose(null, 6); aura.but = 0; majAura(); setTimeout(() => E.aide.classList.add('vu'), 16000); repos(); visage('sourire'); boite.classList.add('jeu'); document.documentElement.classList.add('monde-ouvert'); boite.scrollIntoView(); yaw = 0; pitch = 0.16; cap = Math.PI; boite.focus({ preventScroll: true }); compte(); taille(); };
const sortir = () => { if (mode !== 'jeu') return; mode = 'vitrine'; boite.classList.remove('jeu'); document.documentElement.classList.remove('monde-ouvert'); E.liste.hidden = true; E.fiche.hidden = true; ficheDe = null; jauge = -1; E.jauge.hidden = true; vol.on = false; if (seq) finArrivee(); tb = -1; lancer = null; orbe.taille(0); auraOn = false; majAura(); aura.but = 0; nuitBut = 0; K.pose(null, 6); visage('sourire'); haut3 = false; pivot.visible = true; pivot.rotation.x = 0; vy = 0; sol = true; danse = null; tDanse = 0; suite = 0; perso.position.set(0, 0, 5.2); appui.clear(); joy.x = joy.y = 0; E.bJouer.focus({ preventScroll: true }); taille(); };
E.bJouer.onclick = entrer; E.bQuit.onclick = sortir; E.bDanse.onclick = () => danser(); E.bAura.onclick = basculer; E.bArr.onclick = () => arrivee(); E.bRevoir.onclick = () => { reveil(); arrivee(); };
E.bSaut.addEventListener('pointerdown', (e) => { e.preventDefault(); E.bSaut.setPointerCapture(e.pointerId); haut3 = true; sauter(); }); for (const n of ['pointerup', 'pointercancel']) E.bSaut.addEventListener(n, () => { haut3 = false; }); E.bSaut.addEventListener('click', (e) => { if (e.detail === 0) sauter(); });
const tenir = (b, charger, tirer) => { b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); charger(); }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, tirer); b.addEventListener('contextmenu', (e) => e.preventDefault()); b.addEventListener('keydown', (e) => { if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) { e.preventDefault(); e.stopPropagation(); charger(); } }); b.addEventListener('keyup', (e) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); e.stopPropagation(); tirer(); } }); }; tenir(E.bTir, charger, tirer); tenir(E.bBoule, tenirBoule, lacherBoule);
const majSon = () => { E.bSon.setAttribute('aria-pressed', String(!muet)); E.bSon.textContent = muet ? 'Son coupé' : 'Son'; }; majSon();
E.bSon.onclick = () => { muet = !muet; garder('kemcy_son', muet ? 'non' : 'oui'); reveil(); if (sortie) sortie.gain.value = muet ? 0 : 0.5; majSon(); };
const aller = (k) => { if (seq) { if (seq.pas < 1) { comete.g.visible = false; pivot.visible = true; } finArrivee(); } tb = -1; vy = 0; sol = true; pivot.rotation.x = 0; perso.position.y = 0; E.liste.hidden = true; E.bCarte.setAttribute('aria-expanded', 'false'); vol.on = false; danse = null; if (k < 0) { perso.position.set(0, 0, 5.2); yaw = 0; cap = Math.PI; } else { const s = iles[k]; perso.position.set(s.x - s.dx * 2.4, 0, s.z - s.dz * 2.4); yaw = Math.atan2(-s.dx, -s.dz); cap = yaw + Math.PI; } pitch = 0.12; recale = true; choc(520, 0.2, 0.2); };
boite.tabIndex = -1; $('.hud3').addEventListener('click', (e) => { if (e.detail > 0 && mode === 'jeu') boite.focus({ preventScroll: true }); }); // la barre d'espace reste au personnage
E.bCarte.onclick = () => { E.liste.hidden = !E.liste.hidden; E.bCarte.setAttribute('aria-expanded', String(!E.liste.hidden)); };
E.liste.addEventListener('click', (e) => { const b = e.target.closest('button[data-ile]'); if (b) aller(+b.dataset.ile); });
addEventListener('keydown', (e) => { if (mode !== 'jeu' || e.metaKey || e.ctrlKey || e.altKey) return; const boutonActif = document.activeElement?.closest?.('a,button'); if (e.code === 'Escape') return sortir(); if (TC[e.code]) { appui.add(TC[e.code]); e.preventDefault(); } else if (e.code === 'Space') { if (boutonActif && boutonActif !== E.bQuit) return; e.preventDefault(); haut3 = true; if (!e.repeat) sauter(); } else if (e.code === 'KeyR' && !e.repeat) basculer(); else if (e.code === 'KeyG' && !e.repeat) tenirBoule(); else if (e.code === 'KeyT' && !e.repeat) arrivee(); else if (e.code === 'KeyE' && !e.repeat) charger(); else if (e.code === 'KeyF' && !e.repeat) danser(); });
addEventListener('keyup', (e) => { if (TC[e.code]) appui.delete(TC[e.code]); if (e.code === 'KeyE') tirer(); if (e.code === 'KeyG') lacherBoule(); if (e.code === 'Space') haut3 = false; }); addEventListener('blur', () => { appui.clear(); haut3 = false; });
// doigt gauche : marcher ; doigt droit ou souris : tourner la caméra ; toucher une cover : y aller
const doigts = new Map(), rayon = new T.Raycaster(), pt2 = new T.Vector2();
toile.addEventListener('pointerdown', (e) => { if (mode !== 'jeu') return; toile.setPointerCapture(e.pointerId); const r = toile.getBoundingClientRect(), g = e.pointerType !== 'mouse' && e.clientX - r.left < r.width * 0.5 && joy.id === null; if (g) { joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; E.joy.style.cssText = `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px`; E.joy.classList.add('on'); } doigts.set(e.pointerId, { x: e.clientX, y: e.clientY, d: 0, t: performance.now(), g }); });
toile.addEventListener('pointermove', (e) => { const f = doigts.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; f.d += Math.abs(dx) + Math.abs(dy); if (f.g) { let x = (e.clientX - joy.ox) / 52, y = (e.clientY - joy.oy) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } joy.x = x; joy.y = y; E.joy.style.setProperty('--x', x * 34 + 'px'); E.joy.style.setProperty('--y', y * 34 + 'px'); } else { yaw -= dx * 0.0052; pitch = borne(pitch + dy * 0.0035, -0.12, 0.95); } });
const lacher = (e) => { const f = doigts.get(e.pointerId); if (!f) return; doigts.delete(e.pointerId); if (f.g) { joy.id = null; joy.x = joy.y = 0; E.joy.classList.remove('on'); E.joy.style.setProperty('--x', '0px'); E.joy.style.setProperty('--y', '0px'); } if (e.type === 'pointerup' && f.d < 8 && performance.now() - f.t < 350) { const r = toile.getBoundingClientRect(); pt2.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); rayon.setFromCamera(pt2, cam); const h = rayon.intersectObjects(cibles)[0]; if (h) { const k = h.object.userData.ile; if (k >= 0) aller(k); else montrer(D.active); } } };
toile.addEventListener('pointerup', lacher); toile.addEventListener('pointercancel', lacher);

// ---------- fiche d'un son ----------
let ficheDe = null;
const montrer = (s) => { if (ficheDe === s) return; ficheDe = s; if (!s) { E.fiche.hidden = true; return; } const im = E.fiche.querySelector('img'), a = E.fiche.querySelector('a'); im.src = s.cover; E.fiche.querySelector('strong').textContent = s.titre; E.fiche.querySelector('span').textContent = s.date; a.href = s.url; a.dataset.release = s.slug; a.setAttribute('aria-label', `Écouter ${s.titre} sur Spotify`); E.fiche.hidden = false; };

// ---------- boucle ----------
const camP = new T.Vector3(0, 2, 12), camC = new T.Vector3(0, 1, 5); let recale = true, LW = 1, LH = 1;
const taille = () => { const r = toile.getBoundingClientRect(); LW = Math.max(1, r.width); LH = Math.max(1, r.height); R.setPixelRatio(finesse); R.setSize(LW, LH, false); cam.aspect = LW / LH; cam.fov = cam.aspect < 0.8 ? 54 : 42; cam.updateProjectionMatrix(); recale = true; };
new ResizeObserver(() => { taille(); R.render(S, cam); }).observe(toile);
let visible = true; new IntersectionObserver((e) => { visible = e[0].isIntersecting; }).observe(boite);
let tv = 0, lent = 0, nImg = 0, pas = 0;
const angle = (a, b) => { let d = (b - a) % 6.28319; if (d > Math.PI) d -= 6.28319; if (d < -Math.PI) d += 6.28319; return d; };
function etape(dt) {
  uT.value += dt; tv += dt; const P = perso.position;
  if (mode === 'jeu') {
    let x = (appui.has('d') ? 1 : 0) - (appui.has('g') ? 1 : 0) + joy.x, y = (appui.has('b') ? 1 : 0) - (appui.has('h') ? 1 : 0) + joy.y; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    if (seq) { if (l > 0.2 && seq.pas >= 2) finArrivee(); else x = y = 0; }
    const f = seq ? 0 : Math.min(1, l), fige = jauge >= 0 || tb > 0.3 || (lancer && lancer.t <= 0), air = !sol && auraOn, veut = fige ? 0 : f * (joy.id !== null ? (f > 0.75 ? 6.4 : 3.2) : appui.has('vite') ? 7.6 : 5.2) * (air ? 1.9 : auraOn ? 1.45 : 1); vit += (veut - vit) * Math.min(1, dt * (air ? 3.5 : 9));
    if (f > 0.08 && !fige) { const a = Math.atan2(x, y) + yaw; cap += angle(cap, a) * Math.min(1, dt * (air ? 6 : 11)); danse = null; }
    if (vit > 0.05) { const nx = P.x + Math.sin(cap) * vit * dt, nz = P.z + Math.cos(cap) * vit * dt; const libre = (a, b) => (P.y > 0.25 || auraOn && !sol ? Math.hypot(a, b) < 78 : bord(a, b) < -0.3) && (P.y > 3 || Math.hypot(a, b - PANIER.z + 2.3) > 0.45); if (libre(nx, nz)) { P.x = nx; P.z = nz; } else if (libre(nx, P.z)) P.x = nx; else if (libre(P.x, nz)) P.z = nz; }
    if (!sol) {
      if (auraOn) { const but = haut3 ? 6.5 : P.y > 0.6 ? -1.3 : -3; vy += (but - vy) * Math.min(1, dt * 4.5); if (P.y > 19 && vy > 0) vy = 0; } else vy -= 17 * dt;
      P.y += vy * dt; const dessus = bord(P.x, P.z) < -0.05;
      if (P.y <= 0 && P.y > -1.2 && dessus) { const fort = vy < -9.5; P.y = 0; vy = 0; sol = true; dernier = -1; if (fort) { K.pose('atterrit', 30); tPose = 0.55; impact(P, 1.7); secousse = 0.7; } else choc(90, 0.12, 0.3); }
      else if (P.y < -16) { P.set(0, 0, 5.2); vit = 0; vy = 0; sol = true; yaw = 0; pitch = 0.16; recale = true; arrivee(); }
    }
    { const penche = air && vit > 3 ? borne((vit - 3) / 7) * 1.12 : 0; pivot.rotation.x += (penche - pivot.rotation.x) * Math.min(1, dt * 6); if (air && tPose <= 0 && tb < 0 && !lancer) { K.pose(penche > 0.35 ? 'fonce' : 'plane', 7); enVol = true; } else if (enVol && !air) { enVol = false; if (tPose <= 0) K.pose(null, 9); } }
    if (sol) { const k = toucheSous(P.x, P.z); if (k !== dernier) { dernier = k; if (k >= 0) { touches[k].e = 1; note(k % 15); } } }
    if (jauge >= 0) { jauge += dt * 0.95; K.pose('boule', 12); tPose = 0.35; const v = Math.abs(((jauge + 1) % 2) - 1); E.jauge.style.setProperty('--v', v); cap += angle(cap, Math.atan2(PANIER.x - P.x, PANIER.z - P.z)) * Math.min(1, dt * 12); }
    if (danse) { tDanse += dt; if (tDanse > 6) danse = null; }
    if (mixer) { if (danse) jouer(danse); else if (!sol) jouer('hype', 0.12); else if (vit > 4.2) { jouer('course', 0.15); clips.course.timeScale = vit / 5.4; } else if (vit > 0.5) { jouer('jog', 0.15); clips.jog.timeScale = borne(vit / 3.2, 0.6, 1.4); } else repos(); }
    const s = iles.find((q) => Math.hypot(P.x - q.x, P.z - q.z) < R_ILE + 0.4); montrer(s || (surTerrain() ? (ficheDe === D.active ? D.active : null) : null));
    E.bTir.disabled = !surTerrain();
  } else { // vitrine : deux danses face au visiteur, puis il fait monter son aura
    vit = 0; if (!seq) cap += angle(cap, 0) * Math.min(1, dt * 6);
    if (mixer && !calme && !seq) { tDanse += dt; if (suite % 3 < 2) { if (!danse) { danse = DANSES[iDanse++ % DANSES.length]; tDanse = 0; } jouer(danse, 0.3); if (tDanse > 5.9) { danse = null; suite++; tDanse = 0; } } else { if (tDanse < 0.1) { repos(); K.pose('charge', 6); } if (tDanse > 0.5 && tDanse < 3.4) { if (aura.but < 1) { aura.but = 1; visage('cri'); nuitBut = 0.75; petit.feu(V.set(P.x, 0.1, P.z), 1.6, 0.5, true, false); secousse = 0.5; } } if (tDanse > 3.6) { aura.but = 0; nuitBut = 0; visage('sourire'); K.pose('fier', 6); } if (tDanse > 5) { K.pose(null, 6); suite++; tDanse = 0; } } } }
  if (seq) jouerArrivee(dt); majPouvoirs(dt);
  perso.rotation.y = cap; if (mixer) { mixer.update(dt); K.appliquer(dt); }

  // ballon
  if (vol.on) {
    vol.t += dt; vol.v.y -= 11 * dt; ballon.position.addScaledVector(vol.v, dt); ballon.rotation.x -= dt * 7; const B = ballon.position;
    if (!vol.passe && vol.v.y < 0 && B.y <= PANIER.y + (vol.dedans ? 0 : RB * 0.6) && vol.t > 0.4) { vol.passe = true; if (vol.dedans) { B.x = PANIER.x; B.z = PANIER.z; vol.v.set(0, -2.6, 0.2); marque(); tFilet = 0; } else { serie = 0; const h = Math.hypot(B.x - PANIER.x, B.z - PANIER.z); if (h < 1.1) { choc(170, 0.16, 0.5); const n = va.set(B.x - PANIER.x, 0, B.z - PANIER.z).normalize(); vol.v.set(n.x * 2.6 + (Math.random() - 0.5), 3.1, Math.abs(n.z) * 2.6 + 0.8); dire('Cercle…', 'petit'); } else dire('Raté', 'petit'); } }
    if (B.y < RB && vol.v.y < 0 && bord(B.x, B.z) < 0) { B.y = RB; vol.v.y *= -0.62; vol.v.x *= 0.8; vol.v.z *= 0.8; if (vol.v.y > 0.8) choc(95, 0.1, 0.35); }
    if (vol.t > vol.T + 1.5 || B.y < -9) vol.on = false;
  } else { const c = Math.cos(cap), s = Math.sin(cap); if (jauge >= 0) ballon.position.lerp(V.set(P.x + s * 0.12, P.y + 2.05, P.z + c * 0.12), Math.min(1, dt * 14)); else if (seq || tb > 0.3 || !sol || tPose > 0.05) ballon.position.lerp(V.set(P.x + c * 1.5, sol || P.y < 0.5 ? RB : P.y - 0.2, P.z - s * 1.5 + 0.2), Math.min(1, dt * 7)); else { const u = tv * (vit > 0.5 ? 2.6 : 1.7) % 1, h = 4 * u * (1 - u), by = danse && mode === 'jeu' ? RB : RB + 0.58 * h, r = danse ? 1 : 0.62, fr = danse ? 0.35 : 0.22; if (u < pas && mode === 'jeu' && !danse) choc(80, 0.07, 0.16); pas = u; ballon.position.lerp(V.set(P.x - c * r + s * fr, P.y + by, P.z + s * r + c * fr), Math.min(1, dt * 22)); ballon.rotation.x += dt * (2 + vit); } }
  if (tFilet < 1) { tFilet += dt * 1.6; const k = Math.sin(Math.min(1, tFilet) * Math.PI * 3) * (1 - Math.min(1, tFilet)); filet[0].scale.set(1 - k * 0.25, 1 + k * 0.35, 1 - k * 0.25); }

  // touches, bulles, décors
  let chg = false; touches.forEach((t, i) => { if (t.e > 0) { t.e = Math.max(0, t.e - dt * 1.5); placer(i); chg = true; } }); if (chg) { blanc.instanceMatrix.needsUpdate = true; blanc.instanceColor.needsUpdate = true; }
  for (const b of bulles) { if (!b.la) continue; b.G.position.y = 1.05 + 0.14 * Math.sin(tv * 1.5 + b.p); b.n.rotation.y += dt * 1.4; if (mode === 'jeu' && Math.hypot(P.x - b.x, P.z - b.z) < 0.95 && P.y < 1.9) { b.la = false; b.G.visible = false; notes++; compte(); note(6 + notes, 0.34); choc(900, 0.07, 0.15); fete(b.G.position); if (notes === bulles.length) { dire('Toutes les notes !', 'trois'); danser('final'); } } }
  if (!calme) for (const b of libres) { b.position.y += b.userData.v * dt; b.position.x += Math.sin(tv * 0.4 + b.position.z) * 0.12 * dt; if (b.position.y > 20) b.position.y = -9; }
  tournants.forEach((t, i) => { t.rotation.y = Math.sin(tv * 0.9 + i) * 0.5; }); hp.forEach((m, i) => { const k = 1 + 0.06 * Math.max(0, Math.sin(tv * 8.5 + (i % 3))); m.scale.set(k, k, 1); });
  if (tConf < 2.6) { tConf += dt; cf.forEach((c, i) => { c.v.y -= 7 * dt; c.v.multiplyScalar(1 - dt * 0.9); c.p.addScaledVector(c.v, dt); M4.compose(c.p, Q.setFromEuler(eul.set(tv * 5 + c.r, c.r, tv * 4 + c.r * 2)), W.setScalar(borne((2.6 - tConf) * 1.5))); conf.setMatrixAt(i, M4); }); conf.instanceMatrix.needsUpdate = true; } else conf.visible = false;
  if (tPlus < 1.6) { tPlus += dt; const k = Math.min(1, tPlus * 5); plus3.scale.set(8 * k, 2 * k, 1); plus3.position.y += dt * 0.9; plus3.material.opacity = borne((1.6 - tPlus) * 2); } else plus3.visible = false;

  iles.forEach((s) => { s.nom.visible = mode === 'jeu'; });

  // caméra
  const v = Math.min(1, dt * (recale ? 1e6 : 7));
  if (mode === 'jeu') { const po = cam.aspect < 0.8, tir = jauge >= 0 || (vol.on && vol.t < vol.T + 0.5); if (tir) yaw += angle(yaw, Math.atan2(P.x - PANIER.x, P.z - PANIER.z)) * Math.min(1, dt * 5); const bl = tb > 0.3 ? orbe.r : lancer ? lancer.r * (1 - borne(lancer.t * 1.4)) : 0; recul += ((bl * 4.6 + (auraOn && !sol ? 1.6 : 0) + (seq && seq.t < 1.6 ? 2.2 : 0)) - recul) * Math.min(1, dt * 4); const d = (po ? 6.2 : 5.6) + (tir ? 1 : 0) + recul, cp = Math.cos(pitch); V.set(P.x + Math.sin(yaw) * d * cp, P.y * 0.94 + 1.3 + Math.sin(pitch) * d, P.z + Math.cos(yaw) * d * cp); W.set(P.x, P.y * 0.94 + (po ? 0.95 : 1.9) + (tir ? 0.35 : 0) + bl * (po ? 0.75 : 0.95) + (seq && seq.t < 1.6 ? 1.6 : 0), P.z); }
  else { const o = calme ? 0 : Math.sin(tv * 0.22) * 0.16, po = cam.aspect < 0.8, large = cam.aspect > 1.15; if (po) { V.set(Math.sin(o) * 6.6, 1.5, 5.2 + 6.6); W.set(0, 0.1, 5.2); } else { V.set(Math.sin(o) * 5.2 - (large ? 0.9 : 0), 1.25, 5.2 + 5.3); W.set(large ? -1.35 : 0, 1.32, 5.2); } }
  if (mode !== 'jeu' && seq) { if (seq.t < 1.6) W.y += 0.9; else if (seq.t > 2.6 && seq.t < 5.6) { V.lerp(W, 0.17); V.y -= 0.35; } }
  camP.lerp(V, v); camC.lerp(W, Math.min(1, v * 1.6)); recale = false; cam.position.copy(camP); if (cam.position.y < 0.35) cam.position.y = 0.35; if (secousse > 0.02 && !calme) { const q = secousse * secousse * 0.22; cam.position.x += (Math.random() - 0.5) * q; cam.position.y += (Math.random() - 0.5) * q; } cam.lookAt(camC); ciel.position.copy(cam.position);
  soleil.target.position.set(P.x, 0, P.z - 3); soleil.position.copy(soleil.target.position).add(SOL);
}
let tFilet = 9, enVol = false, recul = 0; const eul = new T.Euler();
let avant = performance.now();
const boucle = (t) => {
  requestAnimationFrame(boucle); const dt = Math.min(0.05, (t - avant) / 1000); avant = t; if (!visible || document.hidden || dt <= 0) return;
  etape(dt); R.render(S, cam);
  nImg++; lent = lent * 0.95 + dt * 0.05; if (nImg % 90 === 0 && lent > 0.03 && finesse > 0.9) { finesse = Math.max(0.85, finesse * 0.82); taille(); recale = false; R.render(S, cam); }
};
// les touches et le panier restent cohérents même quand la page se recharge
await Promise.race([document.fonts.load('900 80px "Big Shoulders Display"', '+3 KOBE'), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
parquet.needsUpdate = true;
{ const c = parquet.image.getContext('2d'), u = 2048 / (R_PARQUET * 2); c.save(); c.translate(1024, 1024 + 4.6 * u); c.fillStyle = '#141b47'; c.beginPath(); c.arc(0, 0, 2.6 * u, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = `900 ${3.5 * u}px "Big Shoulders Display"`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('+3', 0, 0.2 * u); c.restore(); }
iles.forEach((s) => { const n = nom3d(s.titre); n.position.copy(s.nom.position); S.remove(s.nom); S.add(n); s.nom = n; });
taille(); compte(); boite.classList.add('charge'); requestAnimationFrame(boucle);
E.bJouer.disabled = false;
// secours : si le personnage ne vient pas, on garde le terrain et on le dit
venir().catch((e) => { console.error(e); charge.textContent = 'Le personnage n’a pas pu se charger. Recharge la page.'; charge.hidden = false; });
if (location.hash === '#test') window.MONDE = { etape, R, S, cam, perso, iles, aller, entrer, charger, tirer, danser, arrivee, basculer, tenirBoule, lacherBoule, loin, aura, orbe, V, haut(b) { haut3 = b; if (b) sauter(); }, marche(k, b) { b ? appui.add(k) : appui.delete(k); }, set yaw(v) { yaw = v; }, set jauge(v) { jauge = v; }, ideal, get etat() { return { pts, notes, mode, danse, jauge, vol, sol, seq: seq?.t, auraOn, tb, y: perso.position.y, info: R.info.render }; } };
