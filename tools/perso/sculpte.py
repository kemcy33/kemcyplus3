# Sculpte le personnage Kemcy+3 (volumes mathématiques -> maillage -> squelette) et écrit monde/perso.glb.
# Le squelette et les danses viennent de monde/danses.glb, avec des membres allongés.
import json, struct, sys, os
import numpy as np
from skimage.measure import marching_cubes
import fast_simplification
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
ICI = os.path.dirname(os.path.abspath(__file__)); RAC = os.path.join(ICI, '..', '..')
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ICI, 'danses.glb')
SORTIE = sys.argv[2] if len(sys.argv) > 2 else os.path.join(RAC, 'monde', 'perso.glb')
f32 = np.float32

# ---------- squelette ----------
b = open(SRC, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); BIN = b[20 + n + 8:]
N = J['nodes']; nom = [x['name'].replace('mixamorig:', '') for x in N]; ID = {k: i for i, k in enumerate(nom)}
par = {c: i for i, x in enumerate(N) for c in x.get('children', [])}
FACT = {}
for c in ('Left', 'Right'):
    FACT.update({c + 'Leg': 1.42, c + 'Foot': 1.42, c + 'ForeArm': 1.42, c + 'Hand': 1.42, c + 'Shoulder': 1.25, c + 'Arm': 1.5, c + 'UpLeg': 1.15})
    for d in ('Thumb', 'Index', 'Middle', 'Ring'):
        for k in '123': FACT[f'{c}Hand{d}{k}'] = 1.22
FACT.update(Spine=1.35, Spine1=1.35, Spine2=1.35, Neck=1.3, Head=1.1)
loc = [np.array(x.get('translation', [0, 0, 0]), float) * FACT.get(nom[i], 1) for i, x in enumerate(N)]
rot = [np.array(x.get('rotation', [0, 0, 0, 1]), float) for x in N]
def qm(a, b):
    ax, ay, az, aw = a; bx, by, bz, bw = b
    return np.array([aw*bx+ax*bw+ay*bz-az*by, aw*by-ax*bz+ay*bw+az*bx, aw*bz+ax*by-ay*bx+az*bw, aw*bw-ax*bx-ay*by-az*bz])
def qr(q, v): t = 2 * np.cross(q[:3], v); return v + q[3] * t + np.cross(q[:3], t)
def monde(i):
    if i not in par: return loc[i], rot[i]
    p, q = monde(par[i]); return p + qr(q, loc[i]), qm(q, rot[i])
H0 = N[ID['Hips']]['translation'][1]
bas0 = 0.036; loc[ID['Hips']][1] = 0
bas = monde(ID['LeftToeBase'])[0][1]; H1 = bas0 * 1.25 - bas; loc[ID['Hips']][1] = H1; KH = H1 / H0
for c, sg in (('Left', 1), ('Right', -1)):  # pouce un peu plus écarté de l'index
    i = ID[c + 'HandThumb1']; q0 = monde(par[i])[1]; loc[i] = loc[i] + qr(q0 * [-1, -1, -1, 1], np.array([-0.012 * sg, -0.006, 0.020]))
P = {k: monde(i)[0] for k, i in ID.items()}; R = {k: monde(i)[1] for k, i in ID.items()}
print('hanches', round(H1, 3), 'tete', P['Head'].round(3), 'epaule', P['LeftArm'].round(3), 'main', P['LeftHand'].round(3), 'pied', P['LeftFoot'].round(3), P['LeftToeBase'].round(3))

# Jambes : le personnage est modelé trapu, puis ses jambes sont allongées entre la cheville et le bassin pour que les pas se lisent.
ALLONGE, Y0, Y1 = 1.17, 0.150, 0.640; HAUSSE = (Y1 - Y0) * (ALLONGE - 1)
def etirer(v): v = np.array(v, float); y = v[..., 1]; v[..., 1] = y + np.clip(y - Y0, 0, Y1 - Y0) * (ALLONGE - 1); return v
PF = {k: etirer(p) for k, p in P.items()}
def locaux():  # positions locales des os après allongement
    l = [x.copy() for x in loc]
    for i, k in enumerate(nom):
        if i in par and nom[par[i]] in PF: l[i] = qr(R[nom[par[i]]] * [-1, -1, -1, 1], PF[k] - PF[nom[par[i]]]) if k != 'Hips' else PF[k] - PF[nom[par[i]]]
    return l
locF = locaux(); KHF = PF['Hips'][1] / H0

# ---------- volumes ----------
def L(v): return np.sqrt((v * v).sum(-1))
def ell(p, c, r): q = (p - np.array(c, f32)) / np.array(r, f32); k0 = L(q); k1 = L(q / np.array(r, f32)); return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
def sph(p, c, r): return L(p - np.array(c, f32)) - r
def cone(p, a, b, ra, rb):
    a = np.array(a, f32); b = np.array(b, f32); d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1); return L(p - a - t[..., None] * d) - (ra + (rb - ra) * t)
def box(p, c, h, r=0.0): q = np.abs(p - np.array(c, f32)) - np.array(h, f32) + r; return L(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * 0.25
def smax(a, b, k): return -smin(-a, -b, k)
def trait(xy, pts, w):  # trait 2D ; w : demi-épaisseur, ou une par point
    pts = np.array(pts, f32); w = np.broadcast_to(np.array(w, f32), (len(pts),)); d = np.full(xy.shape[:-1], 9.0, f32)
    for a, b, wa, wb in zip(pts[:-1], pts[1:], w[:-1], w[1:]):
        s = b - a; t = np.clip(((xy - a) @ s) / (s @ s), 0, 1); d = np.minimum(d, L(xy - a - t[..., None] * s) - (wa + (wb - wa) * t))
    return d
def poly(xy, pts):  # polygone 2D signé
    pts = np.array(pts, f32); d = np.full(xy.shape[:-1], 1e9, f32); s = np.ones(xy.shape[:-1], f32); m = len(pts)
    for i in range(m):
        a = pts[i]; b = pts[i - 1]; e = b - a; w = xy - a; q = w - e * np.clip((w @ e) / (e @ e), 0, 1)[..., None]; d = np.minimum(d, (q * q).sum(-1))
        c1 = xy[..., 1] >= a[1]; c2 = xy[..., 1] < b[1]; c3 = e[0] * w[..., 1] > e[1] * w[..., 0]; s = np.where((c1 & c2 & c3) | (~c1 & ~c2 & ~c3), -s, s)
    return s * np.sqrt(d)
def arc(c, r, a0, a1, k=14, ry=None): t = np.radians(np.linspace(a0, a1, k)); return [(c[0] + r * np.cos(x), c[1] + (ry or r) * np.sin(x)) for x in t]
def miroir(p): q = p.copy(); q[..., 0] = np.abs(q[..., 0]); return q

# ---------- tête (repère centré, mètres) ----------
# traits.json : contours relevés point par point sur la pochette de KOBE (frange, sourcils, yeux, pupilles, bouche, nez).
E = 0.86; CT = P['Head'] + np.array([0, 0.325, 0.02]); TR = json.load(open(os.path.join(ICI, 'traits.json')))
def tl(p): return (p - CT.astype(f32)) / E
def sup(p, c, r, n):  # ellipsoïde carré : plus n est grand, plus les faces sont plates
    q = np.abs(p - np.array(c, f32)) / np.array(r, f32) + 1e-6; k = (q ** n).sum(-1) ** (1 / n); g = L(q ** (n - 1) / np.array(r, f32)) / np.maximum(k, 1e-6) ** (n - 1); return (k - 1) / np.maximum(g, 0.5)
OREILLE = (0.408, -0.205, 0.015)
def crane(p):  # front large, mâchoire très large et menton plat
    return smin(sup(p, (0, 0.0, 0), (0.405, 0.345, 0.340), 2.3), sup(p, (0, -0.150, 0.020), (0.398, 0.226, 0.320), 2.45), 0.05)
# Nez : un vrai petit coin pointu, d'après le profil de la pochette de UH UH (arête droite, pointe, petit cran, dessous court).
NEZ = [(-0.030, 0.318), (-0.062, 0.342), (-0.120, 0.374), (-0.180, 0.411), (-0.196, 0.412), (-0.212, 0.402), (-0.226, 0.397), (-0.244, 0.380), (-0.252, 0.350), (-0.258, 0.26), (-0.030, 0.26)]
def nez(p):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]; d2 = poly(np.stack([y, z], -1), NEZ); xc = np.interp(y, [-0.26, -0.19, -0.03], [0.046, 0.046, 0.034]); l = np.interp(y, [-0.255, -0.225, -0.16, -0.03], [0.034, 0.038, 0.027, 0.012]); av = np.clip((z - 0.33) / 0.085, 0, 1)
    return smax(d2, (np.abs(x - xc) - l * (1 - 0.52 * av)) * 0.92, 0.014) - 0.004
def visage(p):
    m = miroir(p); d = smin(crane(p), ell(m, OREILLE, (0.122, 0.113, 0.088)), 0.060); return smin(d, nez(p), 0.018)
def devant(f, xy, z0=0.52, z1=0.10):  # profondeur de la surface vue de face
    z = np.linspace(z0, z1, 800, dtype=f32); q = np.stack([np.full_like(z, xy[0]), np.full_like(z, xy[1]), z], -1); return float(z[np.argmax(f(q) < 0)])
def tube3(p, C, w):  # trait d'encre le long d'une courbe
    d = np.full(p.shape[:-1], 9.0, f32)
    for a, b, wa, wb in zip(C[:-1], C[1:], w[:-1], w[1:]): d = np.minimum(d, cone(p, a, b, wa, wb))
    return d
FR = np.array(TR['frange'], f32)
OUV = np.vstack([FR, [[0.235, 0.020], [0.330, 0.050], [0.372, 0.004], [0.378, -0.070], [0.440, -0.075], [0.62, -0.10], [0.62, -0.62], [-0.62, -0.62], [-0.62, -0.13], [-0.440, -0.095], [-0.398, -0.112], [-0.362, -0.075], [-0.350, -0.020], [-0.325, 0.022], [-0.235, 0.030]]]).astype(f32)
def ouverture(xy): return poly(xy, OUV)
def meches(p, d):  # pointes bouclées qui rebiquent sous les oreilles et dans la nuque
    for k, a in enumerate(np.radians([66, 84, 102, 121, 141, 161, 180, 199, 219, 239, 258, 276, 294])):
        s, c = np.sin(a), np.cos(a); r = 1 + 0.05 * (k % 2); o = np.array([s, 0, c]); t = np.array([c, 0, -s]) * (1 if k % 2 else -1) * 0.022; q = lambda e, y: np.array([0.40 * s * e, y, 0.33 * c * e - 0.015])
        A0, A1, A2, A3 = q(0.86, -0.25), q(0.94 * r, -0.345 - 0.018 * (k % 2)), q(1.05 * r, -0.402 - 0.020 * (k % 2)) + t, q(1.21 * r, -0.385 - 0.012 * (k % 2)) + t * 2.4
        e = smin(cone(p, A0, A1, 0.080, 0.062), cone(p, A1, A2, 0.062, 0.034), 0.03); e = smin(e, cone(p, A2, A3, 0.032, 0.005), 0.014); d = smin(d, e, 0.018)
    return d
def cheveux(p):
    m = miroir(p); d = smin(sup(p, (-0.006, -0.040, -0.012), (0.454, 0.408, 0.392), 2.5), sph(p, (0.140, 0.205, -0.02), 0.178), 0.06); d = smin(d, sph(p, (-0.155, 0.195, -0.02), 0.174), 0.06)
    a = np.arctan2(p[..., 0], -p[..., 2]); u = np.clip((0.26 - p[..., 1]) / 0.40, 0, 1) * np.clip((0.12 - p[..., 2]) / 0.16, 0, 1); d = d + 0.0150 * u * np.sin(a * 11 + 1.4 * np.sin(p[..., 1] * 9.0 + a * 2))
    d = smax(d, -0.315 - p[..., 1], 0.05); d = meches(p, d)
    creux = np.maximum(ouverture(p[..., :2]), np.where(p[..., 1] > -0.09, 0.02, 0.075) - p[..., 2]); d = smax(d, -creux, 0.012)
    d = smax(d, -(ell(m, OREILLE, (0.134, 0.125, 0.105))), 0.012); return d + 0.016 * np.clip(-(visage(p) + 0.001) / 0.007, 0, 1)  # sous la peau, les cheveux s'enfoncent : rien ne perce
def colle(p, region, bas, haut, k=0.010): d = crane(p); return smax(np.maximum(d - haut, bas - d), np.maximum(region, 0.04 - p[..., 2]), k)
def cont(n): return lambda p: poly(p[..., :2], TR[n])
def deux_(a, b): return lambda p: np.where(p[..., 0] < 0.03, poly(p[..., :2], TR[a]), poly(p[..., :2], TR[b]))
r_oeil, r_pup, r_sour = deux_('oeilG', 'oeilD'), deux_('pupilleG', 'pupilleD'), deux_('sourcilG', 'sourcilD')
def blanc(p): return colle(p, r_oeil(p), -0.02, 0.008, 0.005)
def pupille(p): return colle(p, r_pup(p) - 0.001, -0.01, 0.014, 0.005)
def paupiere(p): return colle(p, np.abs(r_oeil(p)) - 0.0052, -0.02, 0.012, 0.004)
def sourcil(p):  # épais, en relief, la pointe dépasse du visage
    d = crane(p); d2 = np.maximum(d, p[..., 2] * 0 - 9); z = np.maximum(d2 - 0.066, -0.02 - d2); return smax(z, np.maximum(r_sour(p) - 0.002, 0.06 - p[..., 2]), 0.018)
def sourcil_trait(p): d = crane(p); return smax(np.maximum(d - 0.056, -0.02 - d), np.maximum(r_sour(p) - 0.0085, 0.05 - p[..., 2]), 0.004)
def _courbe():  # le trait du nez tracé sur KOBE, posé sur le flanc du nez
    t = np.linspace(0, 1, len(TR['nez'])); u = np.linspace(0, 1, 28); xy = np.stack([np.interp(u, t, [q[k] for q in TR['nez']]) for k in (0, 1)], -1); w = np.array([1, 3, 4, 3, 1]) / 12; xy = np.stack([np.convolve(np.pad(xy[:, k], 2, mode='edge'), w, 'valid') for k in (0, 1)], -1); z = np.array([max(devant(visage, a), 0.345) for a in xy]); z = np.convolve(np.pad(z, 2, mode='edge'), w, 'valid'); return np.c_[xy, z + 0.0005].astype(f32)
C_NEZ = _courbe(); W_NEZ = 0.0050 * np.clip(np.minimum(np.linspace(0, 1, 28) * 5, (1 - np.linspace(0, 1, 28)) * 5) + .3, 0, 1)
def ligne_nez(p): return tube3(p, C_NEZ, W_NEZ)
def dessous_nez(p):  # la petite encoche sous le nez, visible de côté
    m = p.copy(); m[..., 0] = np.abs(p[..., 0] - 0.046); return tube3(m, np.array([(0.012, -0.249, 0.380), (0.028, -0.2505, 0.362), (0.034, -0.249, 0.336)], f32), [0.003, 0.0046, 0.003])
r_lev = cont('levre')
def bouche_sourire(p): return colle(p, np.maximum(np.abs(r_lev(p) - 0.003) - 0.0052, -9), -0.01, 0.010, 0.004)
def levre(p): return colle(p, r_lev(p) - 0.004, -0.01, 0.0065, 0.004)
CC = 0.018; CRI = arc((CC - 0.070, -0.283), 0.020, 210, 95, 5) + arc((CC + 0.080, -0.276), 0.022, 85, -30, 5) + arc((CC, -0.298), 0.080, -10, -170, 12, 0.056)
def cri(p): return colle(p, poly(p[..., :2], CRI) - 0.009, -0.01, 0.009, 0.006)
def cri_dents(p): return colle(p, np.maximum(poly(p[..., :2], CRI) + 0.001, -0.286 - p[..., 1]), -0.01, 0.017, 0.005)
def cri_langue(p): q = p[..., :2] / np.array([1.25, 1.0], f32); return colle(p, np.maximum(L(q - np.array([CC / 1.25, -0.352], f32)) - 0.036, poly(p[..., :2], CRI) + 0.002), -0.01, 0.016, 0.006)
def encre_frange(p): c = cheveux(p); return smax(np.maximum(c - 0.0035, -0.012 - c), np.maximum(np.abs(ouverture(p[..., :2])) - 0.0058, np.maximum(0.12 - p[..., 2], np.abs(p[..., 0]) - 0.30)), 0.003)
def boucle(p): m = miroir(p); return smin(cone(m, (0.370, -0.268, 0.118), (0.369, -0.335, 0.124), 0.015, 0.018), ell(m, (0.369, -0.384, 0.124), (0.046, 0.043, 0.040)), 0.008)

# ---------- corps ----------
def cote(f): return lambda p: f(miroir(p))
A, FA, MA, UL, LE, PI, OR = (P['Left' + k] for k in ('Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase')); S0, S1, S2, HI, CO = P['Spine'], P['Spine1'], P['Spine2'], P['Hips'], P['Neck']
yB = S1[1] - 0.015
def torse(p):
    d = ell(p, (0, S2[1] + 0.005, -0.012), (0.158, 0.118, 0.108)); d = smin(d, cone(p, (0, S0[1] - 0.01, -0.015), (0, S1[1] + 0.02, -0.015), 0.097, 0.108), 0.06)
    d = smin(d, ell(p, (0, HI[1] - 0.012, -0.018), (0.122, 0.082, 0.102)), 0.05); d = smin(d, cone(p, (0, S2[1] + 0.05, -0.02), CO + [0, 0.07, 0], 0.075, 0.056), 0.05)
    m = miroir(p); return smin(d, cone(m, (0.03, S2[1] + 0.085, -0.03), A + [-0.005, 0.012, 0], 0.045, 0.050), 0.05)
def bras(m):
    d = cone(m, A, FA, 0.057, 0.046); d = smin(d, ell(m, A + (FA - A) * 0.5 + [0, 0.012, 0.006], (0.072, 0.052, 0.050)), 0.03); d = smin(d, sph(m, A + [0.012, 0.004, 0], 0.064), 0.03)
    return smin(d, cone(m, FA, MA, 0.049, 0.036), 0.025)
def jambe(m):
    d = cone(m, UL + [0.004, 0.0, 0.0], LE, 0.089, 0.060); d = smin(d, ell(m, UL * 0.45 + LE * 0.55 + [0.004, 0.02, 0.018], (0.074, 0.13, 0.072)), 0.04)
    d = smin(d, cone(m, LE, PI, 0.061, 0.046), 0.03); return smin(d, ell(m, LE * 0.62 + PI * 0.38 + [0.004, 0, -0.022], (0.058, 0.095, 0.058)), 0.03)
def combi(p): m = miroir(p); y = p[..., 1]; return smax(np.maximum(np.minimum(m[..., 0] - 0.105, FA[0] - 0.03 - m[..., 0]), y * 0 - 9), smax(smin(smin(torse(p), bras(m), 0.05), jambe(m), 0.045), np.minimum(y - 0.24, 0.74 - y), 0.01), 0.006)  # rien sous le pantalon ni sous les épaules de la veste
def peau_cou(p): return cone(p, CO + [0, -0.03, 0.004], P['Head'] + [0, 0.06, 0], 0.062, 0.060)
def main(m):
    d = ell(m, MA + [0.058, 0, 0.0], (0.062, 0.031, 0.062)); d = smin(d, cone(m, MA + [-0.02, 0, 0], MA + [0.04, 0, 0], 0.036, 0.034), 0.03)
    for k in ('Index', 'Middle', 'Ring'):
        a, b, c = (P[f'LeftHand{k}{i}'] for i in '123'); e = c + (c - b) * 0.95; d = smin(d, cone(m, a - [0.012, 0, 0], b, 0.027, 0.026), 0.016); d = smin(d, cone(m, b, e, 0.026, 0.022), 0.012)
    a, b, c = (P[f'LeftHandThumb{i}'] for i in '123'); d = smin(d, cone(m, a, b, 0.029, 0.027), 0.025); return smin(d, cone(m, b, c + (c - b) * 0.8, 0.027, 0.023), 0.014)

# tenue de combat +3 : veste croisée bleue à revers en touches de piano, pantalon ample, ceinture verte, baskets.
# La cape et les pans de la ceinture ne sont pas ici : ce sont de vrais tissus simulés dans monde/tissu.js.
def coque(d, a, b): return np.maximum(d - b, a - d)
def tube(p, Y, RX, RZ, zc=-0.02):  # section ovale qui varie avec la hauteur
    y = p[..., 1]; rx, rz = np.interp(y, Y, RX), np.interp(y, Y, RZ); return (np.sqrt((p[..., 0] / rx) ** 2 + ((p[..., 2] - zc) / rz) ** 2) - 1) * np.minimum(rx, rz) * 0.92
yBas, yCe = 0.545, 0.705
def plis(p, f, k): a = np.arctan2(p[..., 0], p[..., 2] + 0.02); return np.sin(a * f + p[..., 1] * k)
def tronc(p):
    y = p[..., 1]; d = tube(p, [0.53, 0.62, 0.69, 0.74, 0.84, 0.93, 1.00, 1.05, 1.10], [0.262, 0.222, 0.163, 0.150, 0.172, 0.190, 0.165, 0.10, 0.07], [0.212, 0.182, 0.136, 0.124, 0.138, 0.142, 0.122, 0.088, 0.07])
    return d + 0.0050 * plis(p, 9, 14) * np.clip((0.68 - y) / 0.08, 0, 1) + 0.0035 * np.sin(y * 62 + np.abs(p[..., 0]) * 30) * np.clip(1 - np.abs(y - 0.775) / 0.05, 0, 1)
MC = FA + (MA - FA) * 0.44
def manche_(m):
    d = cone(m, A + [-0.035, 0.022, 0], FA, 0.080, 0.086); d = smin(d, cone(m, FA, MC, 0.086, 0.104), 0.04); x = m[..., 0]; c = np.clip(1 - np.abs(x - FA[0]) / 0.055, 0, 1); return d + 0.0045 * np.sin(x * 105 + m[..., 1] * 34) * c
def veste_d(p): m = miroir(p); return smin(tronc(p), manche_(m), 0.055)
COL = np.array([(-0.070, 0.700, 0.112), (-0.040, 0.780, 0.118), (0.006, 0.862, 0.121), (0.052, 0.940, 0.112), (0.086, 1.012, 0.066), (0.092, 1.056, 0.0), (0.060, 1.086, -0.072), (0.0, 1.096, -0.098), (-0.060, 1.086, -0.072), (-0.092, 1.056, 0.0), (-0.086, 1.012, 0.066), (-0.052, 0.940, 0.112), (-0.016, 0.880, 0.120), (0.010, 0.842, 0.116)], f32)
def ruban(p):  # le long du revers : distance au tracé, position le long, écart sur le côté
    best = np.full(p.shape[:-1], 9.0, f32); S_ = np.zeros_like(best); T_ = np.zeros_like(best); s0 = 0.0
    for k in range(len(COL) - 1):
        a, b_ = COL[k], COL[k + 1]; e = b_ - a; l = float(np.sqrt(e @ e)); e = e / l; mi = (a + b_) / 2; n = np.array([mi[0], 0.25 * abs(mi[2]), mi[2] + 0.02]); lat = np.cross(e, n); lat /= np.sqrt(lat @ lat); t = np.clip((p - a) @ e.astype(f32), 0, l); q = p - a - t[..., None] * e.astype(f32); d = L(q); g = d < best; best = np.where(g, d, best); S_ = np.where(g, s0 + t, S_); T_ = np.where(g, q @ lat.astype(f32), T_); s0 += l
    return best, S_, T_
def vcol(p):  # négatif dans l'encolure ouverte
    x, y = p[..., 0], p[..., 1]; return np.where(p[..., 2] > -0.06, np.maximum(np.abs(x) - np.interp(y, [0.86, 0.94, 1.012, 1.06], [0.0, 0.050, 0.084, 0.095]), 0.86 - y), 1.085 - y)
def fentes(p): x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]; b = 0.672 - y; return np.minimum(np.maximum(np.abs(p[..., 0] + 0.020) - 0.42 * b, -z), np.abs(z + 0.02) - 0.30 * b)
def veste(p):
    d = veste_d(p); d = np.maximum(d, -(d + 0.016)); m = miroir(p); x = m[..., 0]; d = smax(d, yBas - p[..., 1], 0.010); d = smax(d, x - MC[0], 0.010); d = smax(d, -np.where(p[..., 1] < 0.672, fentes(p), 9.0), 0.008); return smax(d, -vcol(p), 0.006)
def surf(p): return coque(veste_d(p), -0.006, 0.013)
def revers(p): b, s_, t = ruban(p); return smax(surf(p), np.maximum(b - 0.034, yCe - 0.01 - p[..., 1]), 0.008)
PT = 0.0385
def revers_noires(p):
    b, s_, t = ruban(p); k = np.floor(s_ / PT + 0.5); f = np.abs(s_ - k * PT); v_ = np.mod(k, 7); f = np.where((v_ == 2) | (v_ == 6), 9.0, f); return smax(coque(veste_d(p), 0.004, 0.0195), np.maximum(np.maximum(np.maximum(f - 0.0108, b - 0.0335), t - 0.004), yCe - p[..., 1]), 0.004)
def revers_traits(p): b, s_, t = ruban(p); f = np.abs(s_ - np.floor(s_ / PT + 0.5) * PT); return smax(coque(veste_d(p), 0.004, 0.0145), np.maximum(np.maximum(f - 0.0017, b - 0.032), yCe - p[..., 1]), 0.002)
def ourlets(p): m = miroir(p); d = veste_d(p); a = np.abs(m[..., 0] - MC[0] + 0.012) - 0.010; return smax(coque(d, -0.012, 0.0075), a, 0.006)
def bandes_m(p): x = miroir(p)[..., 0]; a = np.minimum(np.abs(x - MC[0] + 0.044), np.abs(x - MC[0] + 0.070)) - 0.0075; return smax(coque(veste_d(p), -0.004, 0.0050), a, 0.004)
def glyphe(xy, c, s):  # « +3 »
    q = (xy - np.array(c, f32)) / s; plus = np.minimum(np.maximum(np.abs(q[..., 0] + 0.62) - 0.40, np.abs(q[..., 1]) - 0.135), np.maximum(np.abs(q[..., 0] + 0.62) - 0.135, np.abs(q[..., 1]) - 0.40))
    t = trait(q, arc((0.42, 0.31), 0.29, 155, -88, 14) + arc((0.42, -0.31), 0.33, 88, -155, 16), 0.145); return np.minimum(plus, t) * s
EMB = (0.110, 0.855)
def embleme(p): return smax(np.maximum(coque(veste_d(p), -0.002, 0.011), 0.0 - p[..., 2]), glyphe(p[..., :2], EMB, 0.042), 0.004)
def ceinture(p): y = p[..., 1] - yCe - 0.010 * np.sin(p[..., 0] * 9); a = np.abs(np.abs(y) - 0.0165) - 0.0155; return smax(coque(tronc(p), -0.004, 0.0225), a, 0.010)
def noeud(p):
    d = smin(ell(p, (0.0, yCe, 0.140), (0.036, 0.030, 0.026)), cone(p, (-0.045, yCe + 0.022, 0.122), (0.045, yCe - 0.022, 0.130), 0.021, 0.021), 0.010); return smin(d, cone(p, (0.040, yCe + 0.018, 0.122), (-0.040, yCe - 0.020, 0.130), 0.019, 0.019), 0.006)
# pantalon : très large au genou, resserré à la cheville
JY = [0.150, 0.170, 0.200, 0.250, 0.340, 0.440, 0.540, 0.640, 0.720]
def pantalon(p):
    m = miroir(p); y = m[..., 1]; cx, cz = np.interp(y, [0.133, 0.411, 0.667], [0.213, 0.170, 0.100]), np.interp(y, [0.133, 0.411, 0.667], [-0.058, -0.012, -0.018]); r = np.interp(y, JY, [0.072, 0.077, 0.099, 0.113, 0.117, 0.107, 0.088, 0.072, 0.055]); X, Z = m[..., 0] - cx, m[..., 2] - cz
    a = np.arctan2(X, Z); R_ = np.sqrt(X ** 2 + Z ** 2); bas_ = np.clip((0.46 - y) / 0.2, 0, 1); d = (R_ - r) * 0.90 + 0.0085 * np.abs(np.sin(a * 2.5 + 1.2 * np.sin(y * 8 + 1) + 0.6)) * (0.35 + 0.65 * bas_) - 0.004 + 0.0035 * np.sin(y * 50 + a * 2.0) * np.clip(1 - np.abs(y - 0.215) / 0.060, 0, 1)
    d = smin(d, smax(tube(p, [0.55, 0.62, 0.70, 0.78], [0.150, 0.172, 0.150, 0.110], [0.120, 0.135, 0.118, 0.095]), 0.585 - y, 0.02), 0.04); return smax(smax(d, 0.152 - y, 0.012), y - 0.72, 0.01)
def cheville(m): c = PI + [0, 0.026, 0.004]; q = m - c.astype(f32); return smax(np.abs(np.sqrt(q[..., 0] ** 2 + q[..., 2] ** 2) - 0.070) - 0.013, np.abs(q[..., 1]) - 0.017, 0.011)
def bandage(m):  # bandes enroulées sur l'avant-bras
    a, b_ = FA + (MA - FA) * 0.30, FA + (MA - FA) * 0.97; d = cone(m, a, b_, 0.056, 0.047) - 0.0030 * np.abs(np.sin(m[..., 0] * 98 + np.arctan2(m[..., 1] - A[1], m[..., 2] - A[2]) * 0.5)); return smax(d, np.maximum(a[0] - m[..., 0], m[..., 0] - b_[0]), 0.010)
def poignet(m): c = FA + (MA - FA) * 0.94; q = m - c.astype(f32); return smax(np.abs(np.sqrt(q[..., 1] ** 2 + q[..., 2] ** 2) - 0.050) - 0.011, np.abs(q[..., 0]) - 0.011, 0.009)
# rouleau de tissu qui porte la cape, de l'épaule gauche à l'omoplate droite, et son attache
ROU = [(0.128, 0.945, 0.118), (0.158, 1.012, 0.062), (0.158, 1.052, -0.022), (0.118, 1.058, -0.108), (0.030, 1.046, -0.150), (-0.070, 1.036, -0.140), (-0.120, 1.022, -0.108)]
def rouleau(p):
    d = np.full(p.shape[:-1], 9.0, f32); rr = [0.026, 0.040, 0.046, 0.046, 0.042, 0.036, 0.020]
    for k in range(6): d = smin(d, cone(p, ROU[k], ROU[k + 1], rr[k], rr[k + 1]), 0.02)
    return d + 0.0042 * np.sin(p[..., 0] * 80 + p[..., 1] * 95 + p[..., 2] * 60)
def attache(p): return ell(p, (0.124, 0.940, 0.142), (0.027, 0.027, 0.016))
def attache_b(p): q = p - np.array([0.124, 0.940, 0.136], f32); return smax(L(q[..., :2]) - 0.037, np.abs(q[..., 2]) - 0.011, 0.009)
yCh = PI[1] + 0.012
SX = PI[0] * 0.5 + OR[0] * 0.5
def botte(m):
    d = cone(m, PI + [0, 0.13, 0], PI + [0, 0.0, 0.0], 0.066, 0.062); d = smin(d, ell(m, (SX, 0.064, PI[2] + 0.055), (0.070, 0.064, 0.132)), 0.05); d = smin(d, ell(m, (SX, 0.056, OR[2] + 0.056), (0.074, 0.054, 0.080)), 0.04); d = smax(d, 0.026 - m[..., 1], 0.012); return smax(d, m[..., 1] - yCh, 0.012)
def semelle(m): q = m.copy(); q[..., 1] = 0.05; d = smin(ell(q, (SX, 0.05, PI[2] + 0.052), (0.080, 0.062, 0.142)), ell(q, (SX, 0.05, OR[2] + 0.056), (0.082, 0.05, 0.090)), 0.04); return smax(d, np.abs(m[..., 1] - 0.018) - 0.018, 0.012)
def botte_bout(m): return smax(coque(botte(m), -0.01, 0.008), np.maximum(OR[2] + 0.056 - m[..., 2], 0.034 - m[..., 1]), 0.008)
def lacets(m):
    d = np.full(m.shape[:-1], 9.0, f32)
    for y in (0.096, 0.118, 0.140): d = np.minimum(d, np.abs(m[..., 1] - y - 0.10 * (0.04 - np.abs(m[..., 0] - SX))) - 0.0040)
    return smax(coque(botte(m), -0.004, 0.009), np.maximum(np.maximum(d, np.abs(m[..., 0] - SX) - 0.036), PI[2] + 0.02 - m[..., 2]), 0.004)

# ---------- maillage ----------
def mailler(f, lo, hi, pas, cible):
    lo = np.array(lo, float) - 3 * pas; hi = np.array(hi, float) + 3 * pas; n = np.ceil((hi - lo) / pas).astype(int) + 1
    ax = [(lo[k] + np.arange(n[k]) * pas).astype(f32) for k in range(3)]; V = np.empty(n, f32)
    for i in range(0, n[0], 24): g = np.stack(np.meshgrid(ax[0][i:i + 24], ax[1], ax[2], indexing='ij'), -1); V[i:i + 24] = f(g)
    if V.min() > 0: raise ValueError('volume vide ' + getattr(f, '__qualname__', '?') + ' ' + str(V.min()))
    v, t, _, _ = marching_cubes(V, 0.0); v = v * pas + lo; t = t[:, ::-1]
    _, co = connected_components(coo_matrix((np.ones(len(t) * 2), (np.r_[t[:, 0], t[:, 1]], np.r_[t[:, 1], t[:, 2]])), shape=(len(v),) * 2), directed=False); co = co[t[:, 0]]; nb = np.bincount(co); ok = nb[co] >= 80  # pas de miettes
    if ok.any() and not ok.all(): t = t[ok]; u, i = np.unique(t, return_inverse=True); v = v[u]; t = i.reshape(-1, 3)
    if len(t) > cible: v, t = fast_simplification.simplify(v.astype(f32), t.astype(np.int32), target_count=cible, agg=4)
    e = pas * 0.6; v = v.astype(f32); g = np.stack([f(v + np.eye(3, dtype=f32)[k] * e) - f(v - np.eye(3, dtype=f32)[k] * e) for k in range(3)], -1); g /= np.maximum(L(g), 1e-9)[:, None]
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]; nf = np.cross(b - a, c - a)
    if (nf * g[t[:, 0]]).sum() < 0: t = t[:, ::-1]
    return v, g, t.astype(np.uint32)

# ---------- poids du squelette ----------
SEG = {}
for c in ('Left', 'Right'):
    SEG.update({c + 'Arm': (c + 'Arm', c + 'ForeArm'), c + 'ForeArm': (c + 'ForeArm', c + 'Hand'), c + 'UpLeg': (c + 'UpLeg', c + 'Leg'), c + 'Leg': (c + 'Leg', c + 'Foot'), c + 'Foot': (c + 'Foot', c + 'ToeBase'), c + 'Shoulder': (c + 'Shoulder', c + 'Arm')})
SEG.update(Hips=('Hips', 'Spine'), Spine=('Spine', 'Spine1'), Spine1=('Spine1', 'Spine2'), Spine2=('Spine2', 'Neck'), Neck=('Neck', 'Head'))
def poids(v, os_, puissance=7):
    W = np.zeros((len(v), len(os_)))
    for k, o in enumerate(os_):
        a, b = SEG[o] if o in SEG else (o, None); A_ = P[a]; B_ = P[b] if b else A_ + (P[a] - P[a[:-1] + str(int(a[-1]) - 1)] if a[-1] == '3' else 0); d = B_ - A_; t = np.clip(((v - A_) @ d) / max(d @ d, 1e-9), 0, 1); W[:, k] = 1 / np.maximum(L(v - A_ - t[:, None] * d), 0.004) ** puissance
    return W / W.sum(1, keepdims=True)
def deux(v, haut, bas, y0, y1): t = np.clip((v[:, 1] - y0) / (y1 - y0), 0, 1); t = t * t * (3 - 2 * t); return np.stack([t, 1 - t], 1), [haut, bas]
def fixe(o): return lambda v: (np.ones((len(v), 1)), [o])
def symetrique(f, os_):  # os_ sans le côté ; choisit Left ou Right selon x
    def g(v):
        W = np.zeros((len(v), 2 * len(os_))); G = v[:, 0] >= 0
        for k, c in enumerate(('Left', 'Right')): m = G if c == 'Left' else ~G; W[np.ix_(m, range(k * len(os_), (k + 1) * len(os_)))] = f(v[m], [c + o for o in os_])
        return W, [c + o for c in ('Left', 'Right') for o in os_]
    return g
TOUT = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck'] + [c + o for c in ('Left', 'Right') for o in ('Shoulder', 'Arm', 'ForeArm', 'UpLeg', 'Leg', 'Foot')]
def w_combi(v):
    W = poids(v, TOUT, 6); x = v[:, 0]; G = np.array([o.startswith('Left') for o in TOUT]); D = np.array([o.startswith('Right') for o in TOUT]); f = 1 / (1 + np.exp(-x / 0.012)); W[:, G] *= f[:, None]; W[:, D] *= (1 - f)[:, None]; return W / W.sum(1, keepdims=True), TOUT
DOIGTS = ['Hand'] + [f'Hand{d}{k}' for d in ('Thumb', 'Index', 'Middle', 'Ring') for k in '123']
def w_main(v, o):
    c = o[0][:-4]; W = poids(v, o, 6); t = np.clip((np.abs(v[:, 0]) - (abs(P[c + 'HandMiddle1'][0]) - 0.02)) / 0.03, 0, 1); pc = poids(v, [q for q in o if 'Thumb' in q], 6); W = np.zeros_like(W)
    def dist(a, b, ra): d = b - a; t_ = np.clip(((v - a) @ d) / (d @ d), 0, 1); return L(v - a - t_[:, None] * d) - ra
    T1, T2, T3 = (P[c + f'HandThumb{k}'] for k in '123'); dT = np.minimum(dist(T1 * 0.6 + T2 * 0.4, T2, 0.029), dist(T2, T3 + (T3 - T2) * 0.8, 0.025)); dF = np.min([np.minimum(dist(P[c + f'Hand{d}1'] - [0.03 * np.sign(P[c + 'Hand'][0]), 0, 0], P[c + f'Hand{d}2'], 0.028), dist(P[c + f'Hand{d}2'], P[c + f'Hand{d}3'] * 1.95 - P[c + f'Hand{d}2'] * 0.95, 0.024)) for d in ('Index', 'Middle', 'Ring')], 0)
    dF = np.minimum(dF, dist(P[c + 'Hand'], P[c + 'HandMiddle1'], 0.045)); th = 1 / (1 + np.exp(np.clip((dT - dF) / 0.0045, -40, 40)))
    fi = [k for k, q in enumerate(o) if any(d in q for d in ('Index', 'Middle', 'Ring'))]; ti = [k for k, q in enumerate(o) if 'Thumb' in q]; W[:, fi] = poids(v, [o[k] for k in fi], 9) * (t * (1 - th))[:, None]; W[:, ti] = pc * th[:, None]; W[:, 0] = 1 - W.sum(1); return W
def w_botte(v, o): t = np.clip((v[:, 2] - (OR[2] - 0.012)) / 0.03, 0, 1); h = np.clip((v[:, 1] - (PI[1] + 0.02)) / 0.05, 0, 1); return np.stack([h, (1 - h) * (1 - t), (1 - h) * t], 1)
HAUT = ['Hips', 'Spine', 'Spine1', 'Spine2'] + [c + o for c in ('Left', 'Right') for o in ('Shoulder', 'Arm', 'ForeArm')]
def w_veste(v):  # buste et manches ; sous la ceinture, le bas de veste suit un peu les cuisses
    W = poids(v, HAUT, 6); G = np.array([o.startswith('Left') for o in HAUT]); D = np.array([o.startswith('Right') for o in HAUT]); f = 1 / (1 + np.exp(-v[:, 0] / 0.012)); W[:, G] *= f[:, None]; W[:, D] *= (1 - f)[:, None]
    B = np.array([o in ('Hips', 'Spine', 'Spine1', 'Spine2') for o in HAUT]); cote_ = np.clip((np.abs(v[:, 0]) - 0.10) / 0.09, 0, 1) * np.clip((v[:, 1] - 0.82) / 0.08, 0, 1); W[:, ~B] *= cote_[:, None] + 1e-6; W /= W.sum(1, keepdims=True)
    u = np.clip((0.690 - v[:, 1]) / 0.11, 0, 1) * 0.92; g = 1 / (1 + np.exp(-v[:, 0] / 0.02)); W = W * (1 - u)[:, None]; return np.concatenate([W, (u * g)[:, None], (u * (1 - g))[:, None]], 1), HAUT + ['LeftUpLeg', 'RightUpLeg']
BASP = ['Hips', 'LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg']
def w_pant(v):
    W = poids(v, BASP, 4); f = 1 / (1 + np.exp(-v[:, 0] / 0.014)); W[:, 1:3] *= f[:, None]; W[:, 3:] *= (1 - f)[:, None]; h = np.clip((v[:, 1] - 0.56) / 0.14, 0, 1); W[:, 0] = 0; W /= W.sum(1, keepdims=True); W *= (1 - h)[:, None]; W[:, 0] = h; return W, BASP

lh = lambda f: (lambda p: f(tl(p)) * E); T_lo, T_hi = CT + np.array([-0.55, -0.46, -0.45]) * E, CT + np.array([0.55, 0.46, 0.47]) * E
def zone(x0, y0, z0, x1, y1, z1): return CT + np.array([x0, y0, z0]) * E, CT + np.array([x1, y1, z1]) * E
tete = fixe('Head'); buste = lambda v: deux(v, 'Spine2', 'Spine1', S1[1] - 0.01, S2[1] - 0.01); abd = lambda v: (poids(v, ['Hips', 'Spine', 'Spine1'], 5), ['Hips', 'Spine', 'Spine1'])
ep = symetrique(lambda v, o: np.tile([0.62, 0.38], (len(v), 1)), ['Shoulder', 'Arm']); ab = symetrique(lambda v, o: np.ones((len(v), 1)), ['ForeArm']); bt = symetrique(w_botte, ['Leg', 'Foot', 'ToeBase'])
jm = symetrique(lambda v, o: poids(v, o, 6), ['UpLeg', 'Leg']); gn = symetrique(lambda v, o: np.tile([0.45, 0.55], (len(v), 1)), ['UpLeg', 'Leg']); tor = ((-0.24, HI[1] - 0.14, -0.20), (0.24, CO[1] + 0.12, 0.20)); vz = ((-MC[0] - 0.02, yBas - 0.01, -0.21), (MC[0] + 0.02, CO[1] + 0.08, 0.19)); mx = MA[0] + 0.24
bo = ((-0.32, -0.01, -0.2), (0.32, yCh + 0.03, 0.24)); gz = ((-MA[0] - 0.03, FA[1] - 0.10, FA[2] - 0.10), (MA[0] + 0.03, FA[1] + 0.10, FA[2] + 0.10)); ez = ((-A[0] - 0.16, A[1] - 0.10, A[2] - 0.13), (A[0] + 0.16, A[1] + 0.13, A[2] + 0.13))
q = float(os.environ.get('Q', 1))
# nom, couleur, volume, boîte, pas, triangles, poids
PIECES = [
 ('peau', '#f7c08c', lh(visage), (T_lo, T_hi + np.array([0, 0, 0.03])), 0.0050, 9500, tete), ('cheveux', '#4c2a0a', lh(cheveux), (T_lo - np.array([0.05, 0.05, 0.04]), T_hi + np.array([0.05, 0.02, 0.02])), 0.0056, 15000, tete),
 ('oeil', '#ffffff', lh(blanc), zone(-0.40, -0.25, 0.03, 0.42, 0.05, 0.4), 0.0036, 3200, tete), ('noir', '#120d10', lh(pupille), zone(-0.28, -0.25, 0.1, 0.32, 0.02, 0.42), 0.0034, 3000, tete),
 ('noir', '#120d10', lh(paupiere), zone(-0.40, -0.25, 0.03, 0.42, 0.05, 0.4), 0.0028, 4600, tete), ('sourcil', '#1d0c04', lh(sourcil), zone(-0.50, -0.14, 0.03, 0.52, 0.14, 0.47), 0.0040, 5000, tete),
 ('noir', '#120d10', lh(sourcil_trait), zone(-0.50, -0.15, 0.02, 0.53, 0.15, 0.47), 0.0038, 4000, tete),
 ('trait_nez', '#120d10', lh(ligne_nez), zone(0.0, -0.28, 0.25, 0.12, -0.04, 0.46), 0.0020, 900, tete), ('noir', '#120d10', lh(dessous_nez), zone(-0.01, -0.275, 0.28, 0.105, -0.225, 0.43), 0.0020, 700, tete), ('boucle', '#9cc2ff', lh(boucle), zone(-0.46, -0.46, 0.05, 0.46, -0.22, 0.20), 0.0040, 2600, tete),
 ('noir@sourire', '#120d10', lh(bouche_sourire), zone(-0.06, -0.35, 0.15, 0.14, -0.24, 0.42), 0.0022, 1400, tete), ('levre@sourire', '#8f2036', lh(levre), zone(-0.06, -0.35, 0.15, 0.14, -0.24, 0.42), 0.0024, 700, tete),
 ('gorge@cri', '#4a0d16', lh(cri), zone(-0.14, -0.40, 0.10, 0.18, -0.22, 0.42), 0.0036, 900, tete), ('oeil@cri', '#ffffff', lh(cri_dents), zone(-0.14, -0.34, 0.10, 0.18, -0.22, 0.42), 0.0030, 700, tete), ('langue@cri', '#ff5a78', lh(cri_langue), zone(-0.12, -0.42, 0.08, 0.16, -0.24, 0.42), 0.0030, 500, tete),
 ('combi', '#262a40', combi, ((-MA[0] - 0.05, 0.06, -0.2), (MA[0] + 0.05, CO[1] + 0.12, 0.2)), 0.0062, 6000, w_combi), ('peau', '#f7c08c', peau_cou, ((-0.1, CO[1] - 0.12, -0.12), (0.1, P['Head'][1] + 0.1, 0.12)), 0.0066, 500, lambda v: (poids(v, ['Spine2', 'Neck'], 6), ['Spine2', 'Neck'])),
 ('peau', '#f7c08c', cote(main), ((-mx, MA[1] - 0.09, MA[2] - 0.14), (mx, MA[1] + 0.07, MA[2] + 0.19)), 0.0052, 6500, symetrique(w_main, DOIGTS)),
 ('noir', '#120d10', lh(encre_frange), zone(-0.42, -0.10, 0.08, 0.42, 0.22, 0.46), 0.0024, 4000, tete),
 ('veste', '#2141a6', veste, vz, 0.0058, 9500, w_veste), ('ivoire', '#fbf8f0', revers, tor, 0.0046, 5000, w_veste), ('noir', '#120d10', revers_noires, tor, 0.0036, 4500, w_veste), ('noir', '#120d10', revers_traits, tor, 0.0026, 3600, w_veste),
 ('ivoire', '#fbf8f0', ourlets, vz, 0.0050, 3000, w_veste), ('raie', '#a9d6ff', bandes_m, vz, 0.0044, 3000, w_veste), ('lueur', '#7dffa6', embleme, ((0.05, 0.81, 0.02), (0.18, 0.93, 0.16)), 0.0022, 2600, w_veste),
 ('vert', '#22c767', ceinture, tor, 0.0046, 5000, fixe('Hips')), ('vert', '#22c767', noeud, ((-0.09, yCe - 0.07, 0.07), (0.09, yCe + 0.07, 0.18)), 0.0042, 1600, fixe('Hips')),
 ('toile', '#dfe3f8', pantalon, ((-0.38, 0.14, -0.24), (0.38, 0.78, 0.18)), 0.0056, 12000, w_pant), ('veste', '#2141a6', cote(cheville), bo, 0.0050, 2400, bt),
 ('ivoire', '#fbf8f0', cote(bandage), gz, 0.0044, 3400, ab), ('vert', '#22c767', cote(poignet), gz, 0.0044, 1800, ab),
 ('cape', '#161c4e', rouleau, ((-0.16, 0.90, -0.21), (0.22, 1.12, 0.17)), 0.0050, 4200, lambda v: (poids(v, ['Spine2', 'LeftShoulder'], 4), ['Spine2', 'LeftShoulder'])), ('lueur', '#7dffa6', attache, ((0.08, 0.90, 0.11), (0.17, 0.99, 0.18)), 0.0034, 500, fixe('Spine2')), ('ivoire', '#fbf8f0', attache_b, ((0.07, 0.89, 0.11), (0.18, 1.0, 0.17)), 0.0036, 700, fixe('Spine2')),
 ('ivoire', '#fbf8f0', cote(botte), bo, 0.0052, 5000, bt), ('vert', '#22c767', cote(semelle), bo, 0.0048, 3000, bt), ('raie', '#a9d6ff', cote(botte_bout), bo, 0.0046, 2400, bt), ('noir', '#120d10', cote(lacets), bo, 0.0036, 2200, bt),
]
if __name__ == '__main__':
    import time; t0 = time.time(); G = {}
    for nm, col, f, (lo, hi), pas, cible, w in PIECES:
        try: v, g, t = mailler(f, lo, hi, pas / q, int(cible))
        except (ValueError, RuntimeError) as e: print('PIECE VIDE', nm, cible, e); continue
        W, o = w(v.astype(float)); W = np.asarray(W)
        id_ = np.argsort(-W, 1)[:, :4]; ww = np.take_along_axis(W, id_, 1); k = id_.shape[1]
        if k < 4: id_ = np.pad(id_, ((0, 0), (0, 4 - k))); ww = np.pad(ww, ((0, 0), (0, 4 - k)))
        ww = ww / ww.sum(1, keepdims=True); joints = np.array([ID[x] for x in o])[id_]; joints[ww <= 0] = 0
        e = G.setdefault(nm, dict(col=col, v=[], n=[], t=[], j=[], w=[], k=0)); e['v'].append(v); e['n'].append(g); e['t'].append(t + e['k']); e['j'].append(joints); e['w'].append(ww); e['k'] += len(v)
    print('triangles', sum(len(x) for e in G.values() for x in e['t']), 'sommets', sum(e['k'] for e in G.values()), round(time.time() - t0), 's')
    # ---------- écriture du GLB ----------
    out = bytearray(); BV = []; AC = []
    def ajoute(a, comp, typ, norm=False, mm=False, cible=None):
        while len(out) % 4: out.append(0)
        BV.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': a.nbytes, **({'target': cible} if cible else {}), **({'byteStride': a.nbytes // len(a)} if cible == 34962 else {})}); out.extend(a.tobytes())
        AC.append({'bufferView': len(BV) - 1, 'componentType': comp, 'count': len(a), 'type': typ, **({'normalized': True} if norm else {}), **({'min': a.min(0).tolist() if a.ndim > 1 else [float(a.min())], 'max': a.max(0).tolist() if a.ndim > 1 else [float(a.max())]} if mm else {})}); return len(AC) - 1
    def lin(h): c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]); return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).tolist() + [1]
    nodes = [{'name': 'mixamorig:' + nom[i] if i != 46 else 'Kemcy+3', 'translation': locF[i].tolist(), 'rotation': rot[i].tolist(), **({'children': list(x['children'])} if 'children' in x else {})} for i, x in enumerate(N)]
    IB = np.zeros((46, 4, 4), f32)
    for i in range(46):
        q_ = R[nom[i]]; x, y, z, w = q_; M = np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]]); I = np.eye(4); I[:3, :3] = M.T; I[:3, 3] = -M.T @ PF[nom[i]]; IB[i] = I.T
    ib = ajoute(IB.reshape(46, 16), 5126, 'MAT4'); meshes = []; mats = []
    for nm, e in G.items():
        v = etirer(np.concatenate(e['v'])).astype(f32); g = np.concatenate(e['n']); t = np.concatenate(e['t']); j_ = np.concatenate(e['j']).astype(np.uint8); w_ = np.concatenate(e['w']); w8 = np.floor(w_ * 255).astype(int); w8[:, 0] += 255 - w8.sum(1)
        n8 = np.zeros((len(g), 4), np.int8); n8[:, :3] = np.round(g * 127)
        at = {'POSITION': ajoute(v, 5126, 'VEC3', mm=True, cible=34962), 'NORMAL': ajoute(n8, 5120, 'VEC3', True, cible=34962), 'JOINTS_0': ajoute(j_, 5121, 'VEC4', cible=34962), 'WEIGHTS_0': ajoute(w8.astype(np.uint8), 5121, 'VEC4', True, cible=34962)}
        ty = (np.uint16, 5123) if len(v) < 65536 else (np.uint32, 5125); ix = ajoute(t.reshape(-1).astype(ty[0]), ty[1], 'SCALAR', cible=34963)
        mats.append({'name': nm, 'pbrMetallicRoughness': {'baseColorFactor': lin(e['col']), 'metallicFactor': 0, 'roughnessFactor': 0.6}}); meshes.append({'name': nm, 'primitives': [{'attributes': at, 'indices': ix, 'material': len(mats) - 1}]})
        nodes.append({'name': nm, 'mesh': len(meshes) - 1, 'skin': 0}); nodes[46].setdefault('children', []).append(len(nodes) - 1)
    # danses : rotations compactées, déplacement des hanches remis à l'échelle
    def lire(i):
        a = J['accessors'][i]; bv = J['bufferViews'][a['bufferView']]; o = bv.get('byteOffset', 0) + a.get('byteOffset', 0); k = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]; assert a['componentType'] == 5126; return np.frombuffer(BIN, f32, a['count'] * k, o).reshape(a['count'], k).copy()
    anims = []; temps = {}; DV = np.load(os.path.join(ICI, 'danses_vraies.npz')); VRAIES = list(dict.fromkeys(k.split('/')[0] for k in DV.files))
    for an in J['animations']:
        ch = []; sa = []
        for c in an['channels']:
            nd, pa = c['target']['node'], c['target']['path']; s = an['samplers'][c['sampler']]; x = lire(s['output'])
            if pa == 'scale' or (pa == 'translation' and nom[nd] not in ('Hips', 'Kemcy+3')): continue
            if s['input'] not in temps: temps[s['input']] = ajoute(lire(s['input']).reshape(-1), 5126, 'SCALAR', mm=True)
            if pa == 'translation':
                if nom[nd] == 'Hips': x *= [KH ** 0.5, KHF, KH ** 0.5]
                oi = ajoute(x, 5126, 'VEC3')
            else: oi = ajoute(np.round(x * 32767).astype(np.int16), 5122, 'VEC4', True)
            sa.append({'input': temps[s['input']], 'output': oi, 'interpolation': s.get('interpolation', 'LINEAR')}); ch.append({'sampler': len(sa) - 1, 'target': {'node': nd, 'path': pa}})
        if an['name'] not in VRAIES and an['name'] in ('nod', 'hype', 'course', 'jog'): anims.append({'name': an['name'], 'samplers': sa, 'channels': ch})
    for nm in VRAIES:  # Dougie, Jerk, Reject, C-Walk : écrits par danses.py, déjà à la taille du personnage, bouclés
        ch = []; sa = []; h = DV[nm + '/pos']; m = len(h); tour = np.r_[np.arange(m), 0]; tt = ajoute((np.arange(m + 1) / 60).astype(f32), 5126, 'SCALAR', mm=True)
        for k in DV.files:
            if not k.startswith(nm + '/'): continue
            os_ = k.split('/')[1]; x = DV[k][tour]
            if os_.startswith('pos'): oi, nd, pa = ajoute(x.astype(f32), 5126, 'VEC3'), ID[os_[4:] or 'Hips'], 'translation'
            else:
                x = x.copy(); 
                if (x[-1].astype(int) @ x[-2].astype(int)) < 0: x[-1] = -x[-1]
                if np.abs(x.astype(int) - x[0]).max() < 40: x = x[[0, -1]]; ti = ajoute(np.array([0, m / 60], f32), 5126, 'SCALAR', mm=True) if (nm, 'court') not in temps else temps[(nm, 'court')]; temps[(nm, 'court')] = ti
                else: ti = tt
                oi, nd, pa = ajoute(x, 5122, 'VEC4', True), ID[os_], 'rotation'
            sa.append({'input': tt if pa == 'translation' else ti, 'output': oi, 'interpolation': 'LINEAR'}); ch.append({'sampler': len(sa) - 1, 'target': {'node': nd, 'path': pa}})
        anims.append({'name': nm, 'samplers': sa, 'channels': ch})
    while len(out) % 4: out.append(0)
    gl = {'asset': {'version': '2.0', 'generator': 'sculpte.py'}, 'scene': 0, 'scenes': [{'nodes': [46]}], 'nodes': nodes, 'meshes': meshes, 'materials': mats, 'skins': [{'joints': list(range(46)), 'inverseBindMatrices': ib, 'skeleton': 45}], 'animations': anims, 'accessors': AC, 'bufferViews': BV, 'buffers': [{'byteLength': len(out)}]}
    js = json.dumps(gl, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    with open(SORTIE, 'wb') as h: h.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + out)
    print(SORTIE, os.path.getsize(SORTIE) / 1e6, 'Mo', len(anims), 'danses')
