// Le personnage : rendu dessiné (aplats + trait d'encre comme les covers), poses, aura.
import * as T from 'three';

const degrade = (() => { const t = new T.DataTexture(new Uint8Array([118, 118, 178, 255, 255, 255]), 6, 1, T.RedFormat); t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; return t; })();
export const uAura = { value: 0 };
const TRAIT = { peau: 1, cheveux: 1, combi: 1, veste: 1, toile: 1.5, cape: 0.9, ivoire: 0.6, boucle: 0.9, vert: 0.6 };
const LISSE = { boucle: 1 };

// aplats, liseré de lumière et teinte de l'aura : la même recette pour le corps et pour les tissus
const recette = (m, k, dedans) => {
  m.onBeforeCompile = (s) => {
    s.uniforms.uAura = uAura; if (dedans) s.uniforms.mDedans = { value: dedans };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uAura;' + (dedans ? 'uniform sampler2D mDedans;' : ''));
    if (dedans) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb = gl_FrontFacing ? texture2D(map, vMapUv).rgb : texture2D(mDedans, vMapUv).rgb;');
    if (m.map) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * .34;');
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
          vec3 vV = normalize(vViewPosition); float fr = 1. - max(dot(normal, vV), 0.);
          vec3 hv = normalize(vV + normalize(vec3(.35, .8, .45)));
          outgoingLight += (diffuseColor.rgb * 1.2 + .12) * ${k.toFixed(2)} * smoothstep(.965, .972, dot(normal, hv));
          outgoingLight += diffuseColor.rgb * .28 * smoothstep(.62, .68, fr) * smoothstep(-.2, .5, normal.y);
          ${m.map ? 'outgoingLight = min(outgoingLight, diffuseColor.rgb * 1.4 + .04);' : ''}
          outgoingLight = mix(outgoingLight, vec3(.10, 1., .36), uAura * smoothstep(.50, .78, fr) * .85);
          #include <opaque_fragment>`);
  }; m.customProgramCacheKey = () => 'toon' + k + (m.map ? 'm' : '') + (dedans ? 'd' : ''); return m;
};
export const toon = (map, dedans) => recette(new T.MeshToonMaterial({ map, gradientMap: degrade, side: T.DoubleSide }), 0, dedans);
// Le trait dessiné sur le nez ne vaut que de face : de trois quarts et de profil, c'est le contour du vrai nez qui prend le relais.
function traitDeFace(o) {
  const m = o.material = new T.MeshBasicMaterial({ color: '#17101a', transparent: true, depthWrite: false, fog: false }), i = o.skeleton.bones.findIndex((b) => /Head$/.test(b.name)), M = new T.Matrix4(), p = new T.Vector3();
  o.onBeforeRender = (r, s, cam) => { M.multiplyMatrices(o.skeleton.bones[i].matrixWorld, o.skeleton.boneInverses[i]).invert(); p.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(M); const a = Math.atan2(p.x - 0.04, p.z); m.opacity = (1 - T.MathUtils.smoothstep(a, 0.10, 0.26)) * T.MathUtils.smoothstep(a, -1.0, -0.6); };
}
export function habiller(racine) {
  const encre = [], vis = { sourire: [], cri: [] }, objets = []; racine.traverse((o) => { if (o.isMesh) objets.push(o); });
  for (const o of objets) {
    const [nom, face] = o.name.split('@'), c = o.material.color.clone(); o.castShadow = /^(peau|cheveux|combi|veste|toile|cape|ivoire)$/.test(nom); o.receiveShadow = false; o.frustumCulled = false;
    if (nom === 'lueur') o.material = new T.MeshBasicMaterial({ color: '#8dffb0' });
    else {
o.material = recette(new T.MeshToonMaterial({ color: c, gradientMap: degrade, emissive: c, emissiveIntensity: nom === 'peau' ? 0.42 : 0.34 }), LISSE[nom] || 0);
    }
    if (face) { vis[face].push(o); }
    if (nom === 'trait_nez') traitDeFace(o);
    const e = TRAIT[nom]; if (e && !face) {
      const m = new T.MeshBasicMaterial({ color: '#17101a', side: T.BackSide, fog: false });
      m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>').replace('#include <begin_vertex>', `vec3 transformed = position + normalize(normal) * ${(0.0062 * e).toFixed(4)};`); }; m.customProgramCacheKey = () => 'encre' + e;
      const q = new T.SkinnedMesh(o.geometry, m); q.bind(o.skeleton, o.bindMatrix); q.frustumCulled = false; q.castShadow = false; encre.push(q); o.parent.add(q);
    }
  }
  const visage = (n) => { for (const [k, L] of Object.entries(vis)) L.forEach((o) => { o.visible = k === n; }); }; visage('sourire');
  return { visage, encre };
}

// ---------- poses de combat, posées par-dessus les danses ----------
// Directions dans le repère du personnage : x = sa gauche, y = haut, z = devant. L = gauche, R = droite (miroir si absent).
const v = (x, y, z) => new T.Vector3(x, y, z).normalize();
const POSES = {
  atterrit: { L: { Arm: v(0.72, 0.30, -0.62), ForeArm: v(0.62, 0.52, -0.58), UpLeg: v(0.42, -0.10, 0.90), Leg: v(0.05, -1, -0.12) }, R: { Arm: v(-0.35, -0.93, 0.30), ForeArm: v(-0.02, -1, 0.10), UpLeg: v(-0.42, -0.86, 0.10), Leg: v(-0.10, -0.12, -1) }, dos: 0.62, tete: -0.02, poing: 1 },
  charge: { L: { Arm: v(0.80, -0.58, -0.22), ForeArm: v(0.36, 0.30, 0.88), UpLeg: v(0.52, -0.80, 0.28), Leg: v(0.16, -0.95, -0.30) }, dos: -0.10, tete: -0.22, poing: 1 },
  boule: { L: { Arm: v(0.80, 0.60, 0.10), ForeArm: v(0.16, 0.98, 0.06), UpLeg: v(0.34, -0.94, 0.08), Leg: v(0.12, -0.99, -0.12) }, dos: -0.10, tete: -0.30, poing: 0 },
  lance: { L: { Arm: v(0.42, 0.10, 0.90), ForeArm: v(-0.05, 0.05, 1), UpLeg: v(0.30, -0.72, 0.62), Leg: v(0.05, -0.97, -0.26) }, R: { Arm: v(-0.42, 0.10, 0.90), ForeArm: v(0.05, 0.05, 1), UpLeg: v(-0.26, -0.86, -0.44), Leg: v(-0.08, -0.86, -0.50) }, dos: 0.28, tete: 0.02, poing: 0 },
  rafale: { L: { Arm: v(0.75, -0.55, -0.40), ForeArm: v(0.30, 0.25, 0.90), UpLeg: v(0.34, -0.86, 0.36), Leg: v(0.08, -0.97, -0.20) }, R: { Arm: v(-0.30, 0.02, 0.95), ForeArm: v(0.02, 0.06, 1), UpLeg: v(-0.32, -0.92, -0.20), Leg: v(-0.08, -0.95, -0.30) }, dos: 0.10, tete: 0, poing: 0 },
  fier: { L: { Arm: v(0.84, -0.50, -0.20), ForeArm: v(-0.50, -0.72, 0.46), UpLeg: v(0.26, -0.96, 0.02), Leg: v(0.10, -0.99, -0.02) }, dos: -0.05, tete: 0.03, poing: 1 },
  // il présente un choix : le bras du côté montré se tend, l'autre poing reste sur la hanche
  montre: { L: { Arm: v(0.95, 0.10, 0.34), ForeArm: v(0.93, 0.34, 0.18), UpLeg: v(0.28, -0.95, 0.06), Leg: v(0.10, -0.99, -0.02) }, R: { Arm: v(-0.84, -0.50, -0.20), ForeArm: v(0.50, -0.72, 0.46), UpLeg: v(-0.22, -0.97, 0.02), Leg: v(-0.08, -0.99, -0.02) }, dos: -0.04, tete: 0, poing: 0 },
  plane: { L: { Arm: v(0.72, -0.66, -0.20), ForeArm: v(0.50, -0.80, 0.32), UpLeg: v(0.16, -0.90, 0.40), Leg: v(0.04, -0.72, -0.70) }, R: { Arm: v(-0.72, -0.66, -0.20), ForeArm: v(-0.50, -0.80, 0.32), UpLeg: v(-0.12, -0.99, 0), Leg: v(-0.04, -0.98, -0.18) }, dos: 0, tete: 0, poing: 1, libre: 1 },
  fonce: { L: { Arm: v(0.42, -0.90, -0.12), ForeArm: v(0.30, -0.95, -0.06), UpLeg: v(0.10, -0.98, 0.10), Leg: v(0.02, -0.99, -0.14) }, R: { Arm: v(-0.35, 0.90, 0.40), ForeArm: v(-0.02, 0.98, 0.18), UpLeg: v(-0.10, -0.99, 0), Leg: v(-0.02, -0.97, -0.24) }, dos: 0, tete: -0.85, poing: 1, libre: 1 },
};
const miroir = (m) => Object.fromEntries(Object.entries(m).map(([k, d]) => [k, new T.Vector3(-d.x, d.y, d.z)]));
POSES.montreG = { ...POSES.montre, L: miroir(POSES.montre.R), R: miroir(POSES.montre.L) };
for (const p of Object.values(POSES)) if (!p.R) p.R = miroir(p.L);
// gestes du haut du corps seulement : il tire ou charge sa boule sans arrêter de courir
const GESTES = {
  tirG: { L: { Arm: v(0.16, 0.04, 0.98), ForeArm: v(-0.03, 0.05, 1) }, R: { Arm: v(-0.72, -0.60, -0.36), ForeArm: v(-0.20, 0.10, 0.97) }, poing: { L: 0, R: 1 } },
  boule: { L: { Arm: v(0.80, 0.60, 0.10), ForeArm: v(0.16, 0.98, 0.06) }, R: { Arm: v(-0.80, 0.60, 0.10), ForeArm: v(-0.16, 0.98, 0.06) }, poing: { L: 0, R: 0 }, droit: true },
  lance: { L: { Arm: v(0.34, 0.10, 0.93), ForeArm: v(-0.05, 0.05, 1) }, R: { Arm: v(-0.34, 0.10, 0.93), ForeArm: v(0.05, 0.05, 1) }, poing: { L: 0, R: 0 } },
};
GESTES.tirD = { L: miroir(GESTES.tirG.R), R: miroir(GESTES.tirG.L), poing: { L: 1, R: 0 } };
const ENF = { Arm: 'ForeArm', ForeArm: 'Hand', UpLeg: 'Leg', Leg: 'Foot', Foot: 'ToeBase' }, PIED = v(0, -0.66, 0.75);
const qa = new T.Quaternion(), qb = new T.Quaternion(), qc = new T.Quaternion(), qp = new T.Quaternion(), qg = new T.Quaternion(), va = new T.Vector3(), vb = new T.Vector3(), vd = new T.Vector3(), ID = new T.Quaternion(), EX = new T.Vector3(1, 0, 0), EY = new T.Vector3(0, 1, 0);
export class Squelette {
  constructor(racine) {
    this.r = racine; this.os = {}; racine.traverse((o) => { if (/^mixamorig/.test(o.name)) this.os[o.name.replace(/^mixamorig:?/, '')] = o; });
    this.w = {}; this.but = null; this.vit = 8; this.doigts = Object.keys(this.os).filter((k) => /Hand\w+\d/.test(k)); this.ouvert = {}; this.ferme = {}; this.doigts.forEach((k) => { this.ouvert[k] = this.os[k].quaternion.clone(); });
    this.hy = this.os.Hips.position.y; this.gn = null; this.gb = null; this.gw = 0; this.gv = 10; this.torsion = 0; this.hausse = 0; this.pied = this.haut('LeftFoot'); this.orteil = this.haut('LeftToeBase'); this.sol = 0;
  }
  haut(k) { const o = this.os[k]; o.updateWorldMatrix(true, false); return va.setFromMatrixPosition(o.matrixWorld).y - this.r.getWorldPosition(vb).y; }
  saisirPoing() { this.doigts.forEach((k) => { this.ferme[k] = this.os[k].quaternion.clone(); }); }
  pose(n, vit = 8, net = false) { this.but = n; this.vit = vit; if (net) { this.w = {}; if (n) this.w[n] = 1; } }
  geste(n, vit = 12) { this.gb = n; this.gv = vit; if (n) this.gn = n; }
  // le buste se tourne vers ce qu'il vise pendant que les jambes suivent la course
  tordre() { if (Math.abs(this.torsion) < 0.004) return; for (const o of ['Spine', 'Spine1', 'Spine2']) this.os[o].quaternion.multiply(qa.setFromAxisAngle(EY, this.torsion / 3)); }
  appliquerGeste(dt) {
    this.gw += ((this.gb ? 1 : 0) - this.gw) * (1 - Math.exp(-dt * this.gv)); if (!this.gn || this.gw < 0.004) return; const g = GESTES[this.gn], w = this.gw;
    this.r.parent.updateMatrixWorld(true); this.r.parent.getWorldQuaternion(qg).multiply(qa.setFromAxisAngle(EY, this.torsion)); if (!g.droit) qg.multiply(qa.setFromAxisAngle(EX, -this.hausse));
    for (const c of ['Left', 'Right']) { this.os[c + 'Shoulder'].updateWorldMatrix(true, false); for (const o of ['Arm', 'ForeArm']) this.viser(c + o, vd.copy(g[c[0]][o]).applyQuaternion(qg), w); const D = g.poing[c[0]] && this.ferme[this.doigts[0]] ? this.ferme : this.ouvert; for (const f of this.doigts) if (f.startsWith(c)) this.os[f].quaternion.slerp(D[f], w); }
  }
  viser(n, dir, w) { const b = this.os[n], e = this.os[n.replace(/(Left|Right)(\w+)/, (_, c, k) => c + ENF[k])]; b.updateWorldMatrix(true, false); e.updateWorldMatrix(false, false); va.setFromMatrixPosition(b.matrixWorld); vb.setFromMatrixPosition(e.matrixWorld).sub(va).normalize(); qa.setFromUnitVectors(vb, dir); b.getWorldQuaternion(qb); b.parent.getWorldQuaternion(qc).invert(); qa.multiply(qb).premultiply(qc); b.quaternion.slerp(qa, w); }
  // la tête suit le regard du visiteur, par-dessus l'animation en cours
  regard(y, p) { for (const [n, k] of [['Neck', 0.35], ['Head', 0.65]]) this.os[n].quaternion.multiply(qa.setFromAxisAngle(EY, y * k)).multiply(qb.setFromAxisAngle(EX, p * k)); }
  main(c, o) { return o.setFromMatrixPosition(this.os[c + 'Hand'].matrixWorld); }
  appliquer(dt) {
    this.tordre(); const tot = this.appliquerPose(dt); this.appliquerGeste(dt); return tot;
  }
  appliquerPose(dt) {
    const k = 1 - Math.exp(-dt * this.vit); if (this.but && !this.w[this.but]) this.w[this.but] = 0; let act = false, libre = 0;
    for (const n of Object.keys(this.w)) { this.w[n] += ((n === this.but ? 1 : 0) - this.w[n]) * k; if (n !== this.but && this.w[n] < 0.004) delete this.w[n]; else act = true; }
    this.r.position.y = 0; if (!act) return 0; this.r.parent.updateMatrixWorld(true); this.r.parent.getWorldQuaternion(qp);
    const noms = Object.keys(this.w).sort((a, b) => (a === this.but) - (b === this.but)); let tot = 0;
    for (const n of noms) {
      const p = POSES[n], w = this.w[n]; if (w < 0.004) continue; tot = Math.max(tot, w); libre = libre * (1 - w) + (p.libre || 0) * w;
      const H = this.os.Hips; H.quaternion.slerp(ID, w); H.position.lerp(vd.set(0, this.hy, H.position.z * 0.3), w);
      for (const s of ['Spine', 'Spine1', 'Spine2']) this.os[s].quaternion.slerp(qa.setFromAxisAngle(EX, p.dos / 3), w);
      this.os.Neck.quaternion.slerp(qa.setFromAxisAngle(EX, (p.tete - p.dos) * 0.4), w); this.os.Head.quaternion.slerp(qa.setFromAxisAngle(EX, (p.tete - p.dos) * 0.6), w);
      for (const c of ['Left', 'Right']) { const m = p[c[0]]; this.os[c + 'Shoulder'].updateWorldMatrix(true, false); for (const o of ['Arm', 'ForeArm', 'UpLeg', 'Leg']) this.viser(c + o, vd.copy(m[o]).applyQuaternion(qp), w); if (!p.libre) this.viser(c + 'Foot', vd.copy(PIED).applyQuaternion(qp), w * (n === 'atterrit' && c === 'Right' ? 0 : 1)); }
      const D = p.poing && this.ferme[this.doigts[0]] ? this.ferme : this.ouvert; for (const f of this.doigts) this.os[f].quaternion.slerp(D[f], w);
    }
    // pieds (ou genou) au sol
    this.r.updateMatrixWorld(true); const y0 = this.r.getWorldPosition(vb).y, y = (o) => va.setFromMatrixPosition(this.os[o].matrixWorld).y - y0;
    const bas = Math.min(y('LeftFoot') - this.pied, y('RightFoot') - this.pied, y('LeftToeBase') - this.orteil, y('RightToeBase') - this.orteil, y('LeftLeg') - 0.075, y('RightLeg') - 0.075); this.r.position.y = -bas * tot * (1 - libre); return tot;
  }
}

// ---------- aura ----------
const BRUIT = `float h(vec2 p){p=fract(p*vec2(.1031,.103));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}`;
const panneau = (w, h, frag, u, ordre) => { const m = new T.Mesh(new T.PlaneGeometry(w, h).translate(0, h / 2, 0), new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, side: T.DoubleSide, uniforms: u, vertexShader: 'varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 q;uniform float uT,uF;' + BRUIT + frag })); m.renderOrder = ordre; m.frustumCulled = false; return m; };
export class Aura {
  constructor(S, uT) {
    this.g = new T.Group(); S.add(this.g); this.f = 0; this.but = 0; const u = { uT, uF: { value: 0 } }; this.u = u;
    // flamme : langues montantes découpées en aplats, comme un dessin animé
    const flamme = `float forme(vec2 p,float e){float H=(1.6+1.25*uF)*e;float y=(p.y+.10)/H;float k=n(vec2(p.x*2.6+7.,p.y*1.15-uT*4.2));float k2=n(vec2(p.x*6.5,p.y*2.6-uT*7.5));
      float l=(.44+.34*uF)*e*pow(max(sin(3.1416*clamp(pow(clamp(y,0.,1.),.62),0.,1.)),0.),.72);l*=.70+.62*k+.20*k2;float pic=1.-smoothstep(.55,1.05,y+.42*(k-.5)+.18*(k2-.5)+abs(p.x)*.35/e);return min((l-abs(p.x))*3.2,pic*1.2-.12);}`;
    this.a = panneau(5, 5, flamme + `void main(){float a=forme(q,1.18),b=forme(q,.98),c=forme(q,.78);if(a<=0.||uF<.01)discard;vec3 k=vec3(.03,.62,.20);float o=.78;if(b>0.){k=vec3(.13,.95,.36);o=.80;}if(c>0.){k=vec3(.74,1.,.70);o=.50;}
      gl_FragColor=vec4(k,o*smoothstep(0.,.04,a)*min(1.,uF*3.));}`, u, 3);
    this.b = panneau(3.4, 5, `void main(){float x=q.x*9.;float c=floor(x);float s=h(vec2(c,3.));float y=q.y*.42-uT*(1.6+2.2*s)+s*9.;float t=fract(y);float l=smoothstep(.0,.06,t)*smoothstep(.34,.10,t)*step(.60,h(vec2(c,floor(y))));float w=smoothstep(.5,.30,abs(fract(x)-.5)*(1.+2.*(1.-t)));float m=smoothstep(1.55,.6,abs(q.x))*smoothstep(4.2,1.8,q.y);
      gl_FragColor=vec4(.78,1.,.80,l*w*m*.85*uF);}`, u, 6);
    this.g.add(this.a, this.b);
    // disque d'énergie au sol
    this.d = new T.Mesh(new T.PlaneGeometry(7, 7).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: u, vertexShader: 'varying vec2 q;void main(){q=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 q;uniform float uT,uF;' + BRUIT + 'void main(){float r=length(q),a=atan(q.y,q.x);float k=n(vec2(a*3.,r*2.-uT*5.))*.5+n(vec2(a*7.+4.,r*4.-uT*8.))*.3;float o=smoothstep(3.3,.3,r)*step(.40,k+.35*(1.-r/3.))*uF;gl_FragColor=vec4(.12,.95,.36,o*.55);}' })); this.d.position.y = 0.05; this.d.renderOrder = 2; this.g.add(this.d);
    // éclairs
    this.nE = 7; this.nS = 9; const p = new Float32Array(this.nE * this.nS * 18); this.eg = new T.BufferGeometry(); this.eg.setAttribute('position', new T.BufferAttribute(p, 3)); this.e = new T.Mesh(this.eg, new T.MeshBasicMaterial({ color: '#e9ffe9', side: T.DoubleSide, fog: false, depthWrite: false, transparent: true })); this.e.frustumCulled = false; this.e.renderOrder = 7; S.add(this.e); this.tE = 0;
    // cailloux qui se soulèvent
    this.nC = 34; this.c = new T.InstancedMesh(new T.DodecahedronGeometry(0.07, 0), new T.MeshToonMaterial({ color: '#c9915a', gradientMap: degrade }), this.nC); this.c.frustumCulled = false; this.c.castShadow = true; S.add(this.c); this.cc = Array.from({ length: this.nC }, (_, i) => ({ a: i * 2.4, r: 0.8 + (i * 0.618 % 1) * 1.7, p: i * 0.37 % 1, s: 0.5 + (i * 0.77 % 1) * 1.3 }));
    this.l = new T.PointLight('#38ff78', 0, 14, 1.6); S.add(this.l); this.M = new T.Matrix4(); this.Q = new T.Quaternion(); this.V = new T.Vector3(); this.W = new T.Vector3(); this.X = new T.Vector3(); this.E = new T.Euler(); this.cailloux = 0;
  }
  maj(dt, t, P, cam, sol) {
    this.f += (this.but - this.f) * (1 - Math.exp(-dt * (this.but > this.f ? 7 : 4))); const f = this.f < 0.004 ? 0 : this.f; this.u.uF.value = f; uAura.value = Math.min(1, f * 1.1); this.g.visible = f > 0; this.g.position.copy(P);
    const y = Math.atan2(cam.position.x - P.x, cam.position.z - P.z); this.a.rotation.y = this.b.rotation.y = y; this.a.position.set(-Math.sin(y) * 0.10, 0, -Math.cos(y) * 0.10); this.b.position.set(Math.sin(y) * 0.62, 0, Math.cos(y) * 0.62); this.d.visible = sol; this.d.position.y = 0.05 - P.y;
    this.l.position.set(P.x, P.y + 0.7, P.z - 0.9); this.l.intensity = f * (5.5 + 1.2 * Math.sin(t * 31) + 0.9 * Math.sin(t * 47));
    this.e.visible = f > 0.55; if (this.e.visible && (this.tE -= dt) < 0) {
      this.tE = 0.055 + Math.random() * 0.05; const p = this.eg.attributes.position; let i = 0; const cx = Math.cos(y), cz = -Math.sin(y); // axe droite de l'écran
      for (let k = 0; k < this.nE; k++) { const on = Math.random() < (f - 0.4) * 1.1, a = Math.random() * 6.28, r = 0.55 + Math.random() * 0.5; let x = Math.cos(a) * r, h = 0.2 + Math.random() * 1.7, da = (Math.random() - 0.5) * 2.4; for (let s = 0; s < this.nS; s++) { const nx = x + Math.cos(a + da) * 0.12 + (Math.random() - 0.5) * 0.18, nh = h + Math.sin(a + da) * 0.12 + (Math.random() - 0.5) * 0.18, w = on ? 0.020 * (1 - s / this.nS) + 0.004 : 0, w2 = on ? 0.020 * (1 - (s + 1) / this.nS) + 0.004 : 0, z = 0.75; const pt = (u, vv) => { p.setXYZ(i++, P.x + cx * u + Math.sin(y) * z, P.y + vv, P.z + cz * u + Math.cos(y) * z); }; const L = Math.hypot(nx - x, nh - h) || 1, ox = -(nh - h) / L, oy = (nx - x) / L; pt(x + ox * w, h + oy * w); pt(x - ox * w, h - oy * w); pt(nx + ox * w2, nh + oy * w2); pt(nx + ox * w2, nh + oy * w2); pt(x - ox * w, h - oy * w); pt(nx - ox * w2, nh - oy * w2); x = nx; h = nh; } }
      p.needsUpdate = true; }
    this.cailloux += ((f > 0.8 && sol ? 1 : 0) - this.cailloux) * (1 - Math.exp(-dt * 2.5)); this.c.visible = this.cailloux > 0.02; if (this.c.visible) { this.cc.forEach((c, i) => { const u = (t * 0.28 * (0.6 + c.s * 0.4) + c.p) % 1; this.M.compose(this.V.set(P.x + Math.cos(c.a + t * 0.3) * c.r, 0.05 + u * 2.6 * this.cailloux, P.z + Math.sin(c.a + t * 0.3) * c.r), this.Q.setFromEuler(this.E.set(t * c.s + i, t * 1.3 + i, 0)), this.W.setScalar(c.s * this.cailloux * Math.min(1, u * 8, (1 - u) * 5))); this.c.setMatrixAt(i, this.M); }); this.c.instanceMatrix.needsUpdate = true; }
  }
}

// ---------- boule d'énergie, comète, explosions ----------
const matBoule = (uT) => new T.ShaderMaterial({ transparent: true, depthWrite: true, fog: false, uniforms: { uT, uA: { value: 1 } }, vertexShader: 'varying vec3 m,w,o;void main(){m=normalize(normalMatrix*normal);o=position;vec4 p=modelViewMatrix*vec4(position,1.);w=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 m,w,o;uniform float uT,uA;' + BRUIT + `void main(){vec3 d=normalize(o);float f=max(dot(normalize(m),normalize(w)),0.);float a=atan(d.z,d.x);float k=n(vec2(a*2.+uT*1.7,d.y*4.-uT*2.4))*.6+n(vec2(a*4.-uT*2.2,d.y*7.+uT*1.5))*.4;
  vec3 c=vec3(.04,.66,.22);if(f+.35*(k-.5)>.34)c=vec3(.16,.95,.38);if(f+.45*(k-.5)>.62)c=vec3(.62,1.,.62);if(f+.40*(k-.5)>.86)c=vec3(.96,1.,.92);gl_FragColor=vec4(c,uA);}` });
const halo = (uT) => new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uT, uA: { value: 1 } }, vertexShader: 'varying vec2 q;void main(){q=position.xy;vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);float s=length(modelMatrix[0].xyz);gl_Position=projectionMatrix*(c+vec4(position.xy*s,0.,0.));}', fragmentShader: 'varying vec2 q;uniform float uT,uA;' + BRUIT + 'void main(){float r=length(q),a=atan(q.y,q.x);float k=n(vec2(a*5./3.1416*2.,uT*3.))*.5+n(vec2(a*11./3.1416*2.+5.,uT*5.))*.5;float e=.62+.36*k;float o=step(r,e)*.42+smoothstep(1.,.4,r)*.42;gl_FragColor=vec4(.10,.95,.34,o*uA);}' }));
export class Boule {
  constructor(S, uT) { this.g = new T.Group(); this.m = new T.Mesh(new T.SphereGeometry(1, 48, 32), matBoule(uT)); this.h = halo(uT); this.h.scale.setScalar(2.1); this.h.renderOrder = 4; this.m.renderOrder = 5; this.g.add(this.m, this.h); this.g.visible = false; S.add(this.g); this.r = 0;
    this.nP = 60; this.p = new T.InstancedMesh(new T.SphereGeometry(0.11, 8, 6), new T.MeshBasicMaterial({ color: '#7dffa0', fog: false }), this.nP); this.p.frustumCulled = false; this.p.visible = false; S.add(this.p); this.pp = []; this.M = new T.Matrix4(); this.Q = new T.Quaternion(); this.W = new T.Vector3(); this.V = new T.Vector3(); this.V2 = new T.Vector3(); this.Z = new T.Vector3(0, 0, 1); }
  // les lumières arrivent de toutes les îles et entrent dans la boule
  aspirer(dt, sources, c, force) { if (force > 0 && this.pp.length < this.nP && Math.random() < dt * 46 * force) { const s = sources[Math.floor(Math.random() * sources.length)]; this.pp.push({ a: s.clone().add(new T.Vector3((Math.random() - 0.5) * 6, Math.random() * 2, (Math.random() - 0.5) * 6)), t: 0, d: 0.9 + Math.random() * 0.7, h: 5 + Math.random() * 9 }); }
    this.p.visible = this.pp.length > 0; for (let i = this.pp.length - 1; i >= 0; i--) { const q = this.pp[i]; q.t += dt / q.d; if (q.t >= 1) this.pp.splice(i, 1); } const at = (q, t, o) => { const e = t * t; return o.lerpVectors(q.a, c, e).setY(q.a.y + (c.y - q.a.y) * e + q.h * 4 * e * (1 - e) * 0.6); };
    for (let i = 0; i < this.nP; i++) { const q = this.pp[i]; if (q) { at(q, q.t, this.V); at(q, Math.max(0, q.t - 0.05), this.V2).sub(this.V).negate(); const l = this.V2.length(); this.Q.setFromUnitVectors(this.Z, this.V2.normalize()); this.M.compose(this.V, this.Q, this.W.set(1, 1, 1 + l * 6)); } else this.M.makeScale(0, 0, 0); this.p.setMatrixAt(i, this.M); } this.p.instanceMatrix.needsUpdate = true; }
  taille(r) { this.r = r; this.g.scale.setScalar(Math.max(r, 0.001)); this.g.visible = r > 0.01; }
}
export class Comete {
  constructor(S, uT) { this.g = new T.Group(); this.m = new T.Mesh(new T.SphereGeometry(0.8, 24, 16), matBoule(uT)); const q = new T.ConeGeometry(0.95, 13, 28, 10, true); q.rotateX(-Math.PI / 2); q.translate(0, 0, -6.6); this.q = new T.Mesh(q, new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, side: T.DoubleSide, uniforms: { uT }, vertexShader: 'varying vec3 o;void main(){o=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 o;uniform float uT;' + BRUIT + 'void main(){float l=clamp(-o.z/13.,0.,1.);float a=atan(o.y,o.x);float k=n(vec2(a*3.,o.z*.6+uT*14.))*.6+n(vec2(a*7.,o.z*1.5+uT*22.))*.4;float s=k-l*.85;if(s<.05)discard;vec3 c=vec3(.05,.72,.24);if(s>.22)c=vec3(.20,.98,.42);if(s>.42)c=vec3(.85,1.,.82);gl_FragColor=vec4(c,.85);}' })); this.h = halo(uT); this.h.scale.setScalar(2.4); this.g.add(this.q, this.m, this.h); this.q.renderOrder = 4; this.m.renderOrder = 5; this.g.visible = false; S.add(this.g); }
}
export class Boum {
  constructor(S, uT) {
    this.g = new T.Group(); S.add(this.g); this.t = 9; this.e = 1; this.g.visible = false; const u = { uT, uK: { value: 0 } }; this.u = u;
    this.s = new T.Mesh(new T.SphereGeometry(1, 40, 28), new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, side: T.DoubleSide, uniforms: u, vertexShader: 'varying vec3 o,m,w;void main(){o=position;m=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);w=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 o,m,w;uniform float uT,uK;' + BRUIT + 'void main(){vec3 d=normalize(o);float a=atan(d.z,d.x);float k=n(vec2(a*3.,d.y*4.))*.6+n(vec2(a*7.+3.,d.y*9.))*.4;if(k<uK*1.35-.42)discard;float f=abs(dot(normalize(m),normalize(w)));vec3 c=mix(vec3(1.),mix(vec3(.10,.90,.32),vec3(.85,1.,.80),step(.55,f+k*.3)),smoothstep(.02,.28,uK));gl_FragColor=vec4(c,.92*(1.-smoothstep(.75,1.,uK)));}' })); this.s.renderOrder = 8;
    this.a = new T.Mesh(new T.RingGeometry(0.86, 1, 72).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#d9ffe0', transparent: true, side: T.DoubleSide, depthWrite: false, fog: false })); this.a.renderOrder = 6; this.g.add(this.s, this.a);
    this.n = 46; this.d = new T.InstancedMesh(new T.DodecahedronGeometry(1, 0), new T.MeshToonMaterial({ gradientMap: degrade }), this.n); this.d.frustumCulled = false; this.d.castShadow = true; const c = new T.Color(); this.dd = Array.from({ length: this.n }, (_, i) => { this.d.setColorAt(i, c.set(['#c98c5a', '#7ccf4c', '#a9744a', '#e2a667'][i % 4])); return { p: new T.Vector3(), v: new T.Vector3(), s: 1, r: Math.random() * 6 }; }); this.d.visible = false; S.add(this.d);
    this.nf = 26; this.f = new T.InstancedMesh(new T.SphereGeometry(1, 12, 9), new T.MeshToonMaterial({ color: '#f4fff6', gradientMap: degrade }), this.nf); this.f.frustumCulled = false; this.f.visible = false; S.add(this.f); this.ff = Array.from({ length: this.nf }, () => ({ p: new T.Vector3(), v: new T.Vector3(), s: 1 })); this.M = new T.Matrix4(); this.Q = new T.Quaternion(); this.E = new T.Euler(); this.W = new T.Vector3(); this.grav = 14;
  }
  feu(P, e, morceaux = 1, sol = false, dome = true) { this.t = 0; this.dome = dome; this.e = e; this.g.position.copy(P); this.g.visible = true; this.sol = sol; this.d.visible = morceaux > 0; this.f.visible = true; this.dd.forEach((q) => { const a = Math.random() * 6.28, u = Math.random(); q.p.copy(P).add(this.W.set(Math.cos(a) * e * 0.3 * u, 0.1, Math.sin(a) * e * 0.3 * u)); q.v.set(Math.cos(a) * (1.2 + Math.random() * 2.4) * e * 0.8, (2.4 + Math.random() * 3.4) * Math.sqrt(e) * 1.25, Math.sin(a) * (1.2 + Math.random() * 2.4) * e * 0.8); q.s = (0.03 + Math.random() * 0.07) * e * morceaux; }); this.ff.forEach((q, i) => { const a = i / this.nf * 6.28 + Math.random() * 0.4, r = 1.6 + Math.random() * 1.4; q.p.copy(P).add(this.W.set(Math.cos(a) * e * 0.35, 0, Math.sin(a) * e * 0.35)).setY(P.y + (sol ? 0.05 : (Math.random() - 0.5) * e * 0.6)); q.v.set(Math.cos(a) * r * e * 0.95, sol ? 0.4 + Math.random() * 0.5 : (Math.random() - 0.4) * 1.6 * e, Math.sin(a) * r * e * 0.95); q.s = (0.05 + Math.random() * 0.07) * e; }); }
  maj(dt) {
    if (this.t > 3) { this.g.visible = this.d.visible = this.f.visible = false; return; } this.t += dt; const k = Math.min(1, this.t / 0.75), o = 1 - (1 - k) ** 3; this.u.uK.value = k; this.s.visible = k < 1 && this.dome; this.s.scale.setScalar(this.e * (0.35 + 0.95 * o)); const q = Math.min(1, this.t / 0.9); this.a.visible = q < 1; this.a.scale.setScalar(this.e * (0.4 + 3.4 * (1 - (1 - q) ** 2.4))); this.a.position.y = this.sol ? 0.07 : 0; this.a.material.opacity = (1 - q) * 0.95;
    this.dd.forEach((p, i) => { p.v.y -= this.grav * dt; p.p.addScaledVector(p.v, dt); if (this.sol && p.p.y < 0.05 && p.v.y < 0) { p.p.y = 0.05; p.v.y *= -0.35; p.v.x *= 0.6; p.v.z *= 0.6; } this.M.compose(p.p, this.Q.setFromEuler(this.E.set(p.r + this.t * 4, p.r * 2 + this.t * 3, 0)), this.W.setScalar(p.s * Math.min(1, (3 - this.t) * 2))); this.d.setMatrixAt(i, this.M); }); this.d.instanceMatrix.needsUpdate = true;
    this.ff.forEach((p, i) => { p.v.multiplyScalar(Math.exp(-dt * 3.2)); p.p.addScaledVector(p.v, dt); const u = Math.min(1, this.t / 1.15); this.M.compose(p.p, this.Q.identity(), this.W.setScalar(p.s * Math.min(1, this.t * 9) * (1 + u) * (1 - u * u))); this.f.setMatrixAt(i, this.M); }); this.f.instanceMatrix.needsUpdate = true; if (this.t > 1.15) this.f.visible = false;
  }
}
