# Sculpte le personnage Kemcy+3 (volumes mathématiques -> maillage -> squelette) et écrit monde/perso.glb.
# Le squelette et les danses viennent de monde/danses.glb, avec des membres allongés.
import json, struct, sys, os
import numpy as np
from skimage.measure import marching_cubes
import fast_simplification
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

# ---------- tête (repère centré, mètres) : relevée sur les covers ----------
E = 0.86; CT = P['Head'] + np.array([0, 0.30, 0.02])
def tl(p): return (p - CT.astype(f32)) / E
def crane(p):
    d = ell(p, (0, 0.03, 0), (0.392, 0.335, 0.345)); d = smin(d, ell(p, (0, -0.13, 0.035), (0.345, 0.215, 0.30)), 0.10); return d
def visage(p):
    m = miroir(p); d = crane(p); d = smin(d, sph(m, (0.40, -0.155, 0.04), 0.112), 0.035)
    nez = smin(cone(p, (0, 0.0, 0.325), (0.012, -0.10, 0.352), 0.014, 0.034), sph(p, (0.016, -0.112, 0.358), 0.036), 0.03); return smin(d, nez, 0.045)
def frange(xy):  # ligne de la frange : trois bosses de peau entre les boucles, comme sur les covers (négatif = peau)
    x = np.abs(xy[..., 0]); y = xy[..., 1]; q = np.stack([x, y], -1)
    base = y - (0.092 - 0.30 * np.maximum(x - 0.24, 0) ** 1.0 * 0.55)
    d = smin(base, L(q - np.array([0, 0.155], f32)) - 0.058, 0.012); d = smin(d, L(q - np.array([0.165, 0.105], f32)) - 0.046, 0.012)
    d = smax(d, -(L(q - np.array([0.086, 0.098], f32)) - 0.036), 0.008); d = smax(d, -(L(q - np.array([0.245, 0.075], f32)) - 0.034), 0.008)
    return d
def cheveux(p):
    m = miroir(p); c = crane(p); haut = smin(c - 0.048, ell(p, (0, 0.10, -0.03), (0.405, 0.325, 0.37)), 0.06)
    nuque = ell(p, (0, -0.16, -0.14), (0.355, 0.235, 0.225)); d = smin(haut, nuque, 0.10)
    coupe = np.maximum(frange(p[..., :2]), -(p[..., 2] - (0.02 + 0.10 * np.clip((p[..., 1] - 0.0) / 0.15, 0, 1))))
    d = smax(d, -coupe, 0.022)
    d = smax(d, -(sph(m, (0.40, -0.155, 0.04), 0.122)), 0.015)
    # mèches bouclées sous les joues
    for (x, y, z, r, s) in [(0.235, -0.335, 0.0, 0.050, 1), (0.315, -0.315, -0.05, 0.052, 1), (0.36, -0.27, -0.13, 0.055, 1), (0.13, -0.355, -0.10, 0.055, 1), (0.0, -0.37, -0.20, 0.06, 1), (0.24, -0.34, -0.20, 0.06, 1)]:
        d = smin(d, cone(m, (x * 0.9, y + 0.09, z - 0.02), (x, y, z), r, r * 0.62), 0.03); d = smin(d, cone(m, (x, y, z), (x + 0.045, y - 0.012, z + 0.018), r * 0.62, 0.018), 0.012); d = smin(d, cone(m, (x + 0.045, y - 0.012, z + 0.018), (x + 0.058, y + 0.022, z + 0.022), 0.018, 0.011), 0.008)
    return d
def colle(p, region, bas, haut, k=0.010): return smax(np.maximum(crane(p) - haut, bas - crane(p)), np.maximum(region, 0.04 - p[..., 2]), k)
SOURCIL = [(0.035, -0.052), (0.045, 0.012), (0.17, 0.062), (0.33, 0.098), (0.365, 0.062), (0.335, 0.055), (0.30, 0.03), (0.17, -0.004)]
def oeil2(p): m = miroir(p)[..., :2]; q = (m - np.array([0.182, -0.075], f32)) / np.array([0.128, 0.092], f32); return np.maximum((L(q) - 1) * 0.095, poly(m, [(0.0, -0.30), (0.0, -0.04), (0.17, 0.02), (0.40, 0.075), (0.45, -0.30)]))
def blanc(p): return colle(p, oeil2(p), -0.02, 0.012)
def pupille(p): m = miroir(p)[..., :2]; r = np.maximum(L(m - np.array([0.150, -0.072], f32)) - 0.079, oeil2(p) + 0.004); return colle(p, r, -0.01, 0.020, 0.008)
def paupiere(p): return colle(p, np.maximum(np.abs(oeil2(p) - 0.004) - 0.0065, -9), -0.02, 0.015, 0.006)
def sourcil(p): return colle(p, poly(miroir(p)[..., :2], SOURCIL) - 0.007, -0.02, 0.060, 0.026)
def ligne_nez(p): d = visage(p); return smax(np.maximum(d - 0.006, -0.012 - d), np.maximum(trait(p[..., :2], [(-0.028, -0.01), (-0.024, -0.045), (-0.012, -0.072), (-0.022, -0.10), (-0.026, -0.125), (-0.008, -0.143), (0.014, -0.146)], [0.002, 0.0045, 0.005, 0.005, 0.0055, 0.005, 0.002]), 0.2 - p[..., 2]), 0.004)
def bouche_sourire(p): return colle(p, trait(p[..., :2], [(-0.055, -0.205), (-0.02, -0.215), (0.03, -0.212), (0.075, -0.192), (0.092, -0.176)], [0.004, 0.0075, 0.0085, 0.007, 0.003]), -0.01, 0.010, 0.005)
def levre(p): return colle(p, poly(p[..., :2], [(-0.045, -0.207), (0.0, -0.204), (0.06, -0.196), (0.055, -0.222), (0.01, -0.236), (-0.03, -0.226)]) - 0.004, -0.01, 0.0075, 0.005)
CRI = arc((-0.078, -0.192), 0.026, 210, 95, 5) + arc((0.078, -0.192), 0.026, 85, -30, 5) + arc((0, -0.225), 0.078, -15, -165, 12, 0.082)
def cri(p): return colle(p, poly(p[..., :2], CRI) - 0.009, -0.01, 0.009, 0.006)
def cri_dents(p): return colle(p, np.maximum(poly(p[..., :2], CRI) + 0.001, -0.197 - p[..., 1]), -0.01, 0.017, 0.006)
def cri_langue(p): q = p[..., :2] / np.array([1.25, 1.0], f32); return colle(p, np.maximum(L(q - np.array([0, -0.285], f32)) - 0.045, poly(p[..., :2], CRI) + 0.002), -0.01, 0.016, 0.006)
def spirale(c, r0, r1, a0, a1, k=22): t = np.linspace(0, 1, k); a = np.radians(a0 + (a1 - a0) * t); q = r0 + (r1 - r0) * t; return [(c[0] + u * np.cos(v), c[1] + u * np.sin(v)) for u, v in zip(q, a)]
def encre_boucles(p):
    m = miroir(p)[..., :2]; d = np.minimum(trait(m, spirale((0.086, 0.100), 0.027, 0.004, 100, -330), 0.0042), trait(m, spirale((0.245, 0.077), 0.025, 0.004, 100, -330), 0.0042)); c = cheveux(p); return smax(np.maximum(c - 0.0045, -0.01 - c), np.maximum(d, 0.1 - p[..., 2]), 0.003)
def boucle(p): m = miroir(p); return smin(sph(m, (0.392, -0.262, 0.115), 0.022), cone(m, (0.392, -0.275, 0.115), (0.392, -0.335, 0.115), 0.013, 0.027), 0.012)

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
def combi(p): m = miroir(p); return smin(smin(torse(p), bras(m), 0.05), jambe(m), 0.045)
def peau_cou(p): return cone(p, CO + [0, -0.03, 0.004], P['Head'] + [0, 0.06, 0], 0.062, 0.060)
def main(m):
    d = ell(m, MA + [0.058, 0, 0.0], (0.062, 0.031, 0.062)); d = smin(d, cone(m, MA + [-0.02, 0, 0], MA + [0.04, 0, 0], 0.036, 0.034), 0.03)
    for k in ('Index', 'Middle', 'Ring'):
        a, b, c = (P[f'LeftHand{k}{i}'] for i in '123'); e = c + (c - b) * 0.95; d = smin(d, cone(m, a - [0.012, 0, 0], b, 0.027, 0.026), 0.016); d = smin(d, cone(m, b, e, 0.026, 0.022), 0.012)
    a, b, c = (P[f'LeftHandThumb{i}'] for i in '123'); d = smin(d, cone(m, a, b, 0.029, 0.027), 0.025); return smin(d, cone(m, b, c + (c - b) * 0.8, 0.027, 0.023), 0.014)

# armure +3 : plastron rayé comme le maillot de KOBE, épaulière piano, épaulière à lames, bottes montantes
def plast(p): return torse(p) - 0.024
def bord_pl(p):  # négatif dans la découpe du plastron
    m = miroir(p); x = m[..., 0]; bas_ = (yB - 0.035 + 0.10 * np.maximum(x - 0.02, 0) * 1.0) - p[..., 1]; haut = p[..., 1] - (S2[1] + 0.112 - 0.5 * np.maximum(0.105 - x, 0) * np.where(p[..., 2] > -0.02, 1.0, 0.25))
    em = -(np.sqrt((m[..., 1] - A[1] + 0.012) ** 2 + (m[..., 2] - A[2]) ** 2 + np.maximum(0, 0.150 - x) ** 2 * 3) - 0.082); return smax(smax(bas_, haut, 0.02), em, 0.02)
def coque(d, a, b): return np.maximum(d - b, a - d)
def plastron(p): return smax(coque(torse(p), 0.004, 0.026), bord_pl(p), 0.010)
GL = 0.36
def glyphe(xy, c, s):  # « +3 »
    q = (xy - np.array(c, f32)) / s; plus = np.minimum(np.maximum(np.abs(q[..., 0] + 0.62) - 0.40, np.abs(q[..., 1]) - 0.135), np.maximum(np.abs(q[..., 0] + 0.62) - 0.135, np.abs(q[..., 1]) - 0.40))
    t = trait(q, arc((0.42, 0.31), 0.29, 155, -88, 14) + arc((0.42, -0.31), 0.33, 88, -155, 16), 0.145); return np.minimum(plus, t) * s
EMB = (0.004, S2[1] + 0.012)
def embleme(p): return smax(np.maximum(coque(torse(p), 0.01, 0.036), 0.0 - p[..., 2]), glyphe(p[..., :2], EMB, 0.072), 0.005)
def rayures(p):
    x = p[..., 0]; r = np.abs(np.mod(x + 0.0185, 0.037) - 0.0185) - 0.0052; av = -(glyphe(p[..., :2], EMB, 0.072) - 0.013); av = np.where(p[..., 2] > 0, av, -9); return smax(coque(torse(p), 0.01, 0.0285), np.maximum(np.maximum(r, av), bord_pl(p) + 0.013), 0.003)
def liseré(p): return smax(coque(torse(p), 0.004, 0.034), np.abs(bord_pl(p) + 0.004) - 0.0085, 0.008)
def abdos(p):
    y = p[..., 1]; h = 0.040; k = np.mod(y - HI[1] - 0.03, h) - h / 2; g = np.abs(k) - h * 0.40; return smax(coque(torse(p), 0.0, 0.013), np.maximum(np.maximum(g, y - yB + 0.0), HI[1] + 0.03 - y), 0.008)
def ceinture(p): y = p[..., 1] - HI[1] - 0.012 + 0.10 * np.abs(p[..., 2]) * 0; return smax(coque(torse(p), 0.0, 0.026), np.abs(y) - 0.022, 0.012)
def gemme(p): return ell(p, (0, HI[1] + 0.012, 0.118), (0.036, 0.030, 0.020))
def boucle_c(p): return smax(ell(p, (0, HI[1] + 0.012, 0.104), (0.052, 0.044, 0.022)), 0.0 - p[..., 2], 0.01)
def pans(p):  # pans de tissu sur les hanches
    m = miroir(p); u = np.clip((HI[1] - m[..., 1]) / 0.20, 0, 1); a = np.arctan2(m[..., 0], m[..., 2]); r = np.sqrt((m[..., 0] / 1.12) ** 2 + (m[..., 2] + 0.018) ** 2); ep = np.abs(r - (0.112 + 0.050 * u + 0.006 * np.sin(a * 11) * u)) - 0.0075
    lon = np.where(a > 1.9, 0.24, 0.165) ; sec = np.maximum(0.50 - a, -9); vert = np.maximum(m[..., 1] - HI[1] - 0.012, HI[1] - lon * np.clip((a - 0.25) / 0.8, 0.45, 1) - m[..., 1]); return smax(np.maximum(ep, sec * 0.12), vert, 0.010)
CE = A + np.array([0.020, 0.012, 0.0])
def dome(p, s, r, e): q = p.copy(); q[..., 0] = q[..., 0] * s; d = ell(q, CE, r); return q, np.maximum(d - e, -0.014 - d)
RP = (0.108, 0.094, 0.104)
def coupe_ep(q): return np.maximum((CE[1] - 0.012 - 0.35 * (q[..., 0] - CE[0])) - q[..., 1], (CE[0] - 0.072) - q[..., 0])
def ep_piano(p): q, d = dome(p, 1, RP, 0.006); return smax(d, coupe_ep(q), 0.012)
def az(q): v = q - CE.astype(f32); a = np.arctan2(v[..., 2], v[..., 0] + 0.02); h = np.arctan2(v[..., 1] / RP[1], np.sqrt(((v[..., 0]) / RP[0]) ** 2 + (v[..., 2] / RP[2]) ** 2)); return v, a, h
PAS = np.pi / 7
def ep_noires(p):
    q, d = dome(p, 1, RP, 0.018); v, a, h = az(q); k = np.floor(a / PAS + 0.5); f = np.abs(a - k * PAS); ray = np.sqrt(v[..., 0] ** 2 + v[..., 2] ** 2); vide = np.mod(k + 7, 7); r = np.where((vide == 2) | (vide == 6), 9.0, f * ray - 0.0105)
    return smax(d, np.maximum(np.maximum(r, (0.62 - h) * 0.09), np.maximum((h - 1.22) * 0.09, coupe_ep(q) + 0.012)), 0.006)
def ep_fentes(p):
    q, d = dome(p, 1, RP, 0.0085); v, a, h = az(q); f = np.abs(a - np.floor(a / PAS + 0.5) * PAS); ray = np.sqrt(v[..., 0] ** 2 + v[..., 2] ** 2); return smax(d, np.maximum(np.maximum(f * ray - 0.0022, (h - 1.25) * 0.09), coupe_ep(q) + 0.004), 0.002)
RB = (0.106, 0.100, 0.106)
def ep_lisse(p): q, d = dome(p, -1, RB, 0.006); return smax(d, coupe_ep(q), 0.012)
def ep_nervures(p):  # trois bandes en relief, comme des lames superposées
    q, d = dome(p, -1, RB, 0.017); v = q - CE.astype(f32); h = np.arctan2(v[..., 1] / RB[1], np.sqrt((v[..., 0] / RB[0]) ** 2 + (v[..., 2] / RB[2]) ** 2)); r = np.minimum(np.minimum(np.abs(h - 0.22), np.abs(h - 0.60)), np.abs(h - 0.98)) - 0.085; return smax(d, np.maximum(r * 0.095, coupe_ep(q) + 0.010), 0.006)
def ep_gemme(p): q = p.copy(); q[..., 0] = -q[..., 0]; return ell(q, CE + np.array([0.004, RB[1] + 0.002, 0.0]), (0.026, 0.014, 0.026))
def ep_lisere(p):
    s = np.where(p[..., 0] > 0, 1, -1); q = p.copy(); q[..., 0] = np.abs(q[..., 0]); d = np.where(p[..., 0] > 0, ell(q, CE, RP), ell(q, CE, RB)); return smax(np.maximum(d - 0.013, -0.018 - d), np.abs(coupe_ep(q) + 0.003) - 0.009, 0.007)
def gant(m):
    a = FA + (MA - FA) * 0.12; b_ = FA + (MA - FA) * 0.92; d = cone(m, a, b_, 0.066, 0.052); d = smax(d, np.maximum(a[0] - 0.0 - m[..., 0], m[..., 0] - b_[0] - 0.012), 0.014); return np.maximum(d, -(cone(m, FA, MA, 0.040, 0.030)))
def gant_bord(m): c = FA + (MA - FA) * 0.12; q = m - c.astype(f32); return smax(np.abs(np.sqrt(q[..., 1] ** 2 + q[..., 2] ** 2) - 0.064) - 0.013, np.abs(q[..., 0]) - 0.012, 0.010)
def gant_plaque(m): c = FA + (MA - FA) * 0.55; return smax(cone(m, FA + (MA - FA) * 0.12, FA + (MA - FA) * 0.92, 0.077, 0.063), np.maximum(np.maximum(np.abs(m[..., 0] - c[0]) - 0.055, c[1] + 0.022 - m[..., 1]), -(cone(m, FA, MA, 0.050, 0.045))), 0.012)
def gant_gemme(m): c = FA + (MA - FA) * 0.55; return ell(m, c + [0, 0.066, 0], (0.021, 0.013, 0.021))
def genou(m): return smax(ell(m, LE + [0.004, 0.012, 0.030], (0.066, 0.078, 0.060)), 0.012 + LE[2] - m[..., 2], 0.012)
def genou_bord(m): return smax(coque(ell(m, LE + [0.004, 0.012, 0.030], (0.066, 0.078, 0.060)), -0.006, 0.007), np.abs(0.016 + LE[2] - m[..., 2]) - 0.009, 0.007)
def genou_gem(m): return smax(ell(m, LE + [0.004, 0.012, 0.030], (0.068, 0.080, 0.064)), np.maximum(np.abs(m[..., 0] - LE[0] - 0.004) + np.abs(m[..., 1] - LE[1] - 0.012) * 0.7 - 0.026, LE[2] + 0.03 - m[..., 2]), 0.006)
def bande(m):
    d = jambe(m); a = UL + [0.09, 0, 0]; return smax(coque(d, -0.004, 0.0055), np.maximum(np.maximum(np.abs(m[..., 2] - (UL[2] + 0.004)) - 0.013, UL[0] + 0.02 + (UL[1] - m[..., 1]) * 0.18 - m[..., 0]), np.maximum(m[..., 1] - UL[1] - 0.03, 0.27 - m[..., 1])), 0.004)
yCh = PI[1] + 0.135
SX = PI[0] * 0.5 + OR[0] * 0.5
def botte(m):
    d = cone(m, PI + [0, 0.13, 0], PI + [0, 0.0, 0.0], 0.068, 0.060); d = smin(d, ell(m, (SX, 0.062, PI[2] + 0.055), (0.066, 0.062, 0.128)), 0.05); d = smin(d, ell(m, (SX, 0.052, OR[2] + 0.052), (0.068, 0.050, 0.075)), 0.04); d = smax(d, 0.026 - m[..., 1], 0.012); return smax(d, m[..., 1] - yCh, 0.012)
def semelle(m): q = m.copy(); q[..., 1] = 0.05; d = smin(ell(q, (SX, 0.05, PI[2] + 0.052), (0.074, 0.062, 0.136)), ell(q, (SX, 0.05, OR[2] + 0.052), (0.075, 0.05, 0.083)), 0.04); return smax(d, np.abs(m[..., 1] - 0.017) - 0.017, 0.012)
def botte_bout(m): return smax(coque(botte(m), -0.01, 0.008), np.maximum(OR[2] + 0.052 - m[..., 2], 0.034 - m[..., 1]), 0.008)
def botte_bord(m): q = m - (PI + [0, 0, 0]).astype(f32); return smax(np.abs(np.sqrt(q[..., 0] ** 2 + q[..., 2] ** 2) - 0.066) - 0.014, np.abs(m[..., 1] - yCh + 0.004) - 0.015, 0.012)
def lacets(m):
    d = np.full(m.shape[:-1], 9.0, f32)
    for y in (0.098, 0.124, 0.150, 0.176): d = np.minimum(d, np.abs(m[..., 1] - y - 0.10 * (0.04 - np.abs(m[..., 0] - SX))) - 0.0055)
    return smax(coque(botte(m), -0.004, 0.009), np.maximum(np.maximum(d, np.abs(m[..., 0] - SX) - 0.036), PI[2] + 0.02 - m[..., 2]), 0.004)

# ---------- maillage ----------
def mailler(f, lo, hi, pas, cible):
    lo = np.array(lo, float) - 3 * pas; hi = np.array(hi, float) + 3 * pas; n = np.ceil((hi - lo) / pas).astype(int) + 1
    ax = [(lo[k] + np.arange(n[k]) * pas).astype(f32) for k in range(3)]; V = np.empty(n, f32)
    for i in range(0, n[0], 24): g = np.stack(np.meshgrid(ax[0][i:i + 24], ax[1], ax[2], indexing='ij'), -1); V[i:i + 24] = f(g)
    v, t, _, _ = marching_cubes(V, 0.0); v = v * pas + lo; t = t[:, ::-1]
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
def w_pans(v):
    f = 1 / (1 + np.exp(-v[:, 0] / 0.02)); u = np.clip((HI[1] - v[:, 1]) / 0.16, 0, 1) * 0.55 * np.clip((v[:, 2] + 0.10) / 0.12, 0, 1); return np.stack([1 - u, u * f, u * (1 - f)], 1), ['Hips', 'LeftUpLeg', 'RightUpLeg']

lh = lambda f: (lambda p: f(tl(p)) * E); T_lo, T_hi = CT + np.array([-0.55, -0.46, -0.45]) * E, CT + np.array([0.55, 0.46, 0.47]) * E
def zone(x0, y0, z0, x1, y1, z1): return CT + np.array([x0, y0, z0]) * E, CT + np.array([x1, y1, z1]) * E
tete = fixe('Head'); buste = lambda v: deux(v, 'Spine2', 'Spine1', S1[1] - 0.01, S2[1] - 0.01); abd = lambda v: (poids(v, ['Hips', 'Spine', 'Spine1'], 5), ['Hips', 'Spine', 'Spine1'])
ep = symetrique(lambda v, o: np.tile([0.62, 0.38], (len(v), 1)), ['Shoulder', 'Arm']); ab = symetrique(lambda v, o: np.ones((len(v), 1)), ['ForeArm']); bt = symetrique(w_botte, ['Leg', 'Foot', 'ToeBase'])
jm = symetrique(lambda v, o: poids(v, o, 6), ['UpLeg', 'Leg']); gn = symetrique(lambda v, o: np.tile([0.45, 0.55], (len(v), 1)), ['UpLeg', 'Leg']); tor = ((-0.24, HI[1] - 0.12, -0.18), (0.24, CO[1] + 0.12, 0.18)); mx = MA[0] + 0.24
bo = ((-0.32, -0.01, -0.2), (0.32, yCh + 0.03, 0.24)); gz = ((-MA[0] - 0.03, FA[1] - 0.10, FA[2] - 0.10), (MA[0] + 0.03, FA[1] + 0.10, FA[2] + 0.10)); ez = ((-A[0] - 0.16, A[1] - 0.10, A[2] - 0.13), (A[0] + 0.16, A[1] + 0.13, A[2] + 0.13))
q = float(os.environ.get('Q', 1))
# nom, couleur, volume, boîte, pas, triangles, poids
PIECES = [
 ('peau', '#f7bd86', lh(visage), (T_lo, T_hi), 0.0062, 6000, tete), ('cheveux', '#5a3013', lh(cheveux), (T_lo, T_hi), 0.0056, 12000, tete),
 ('oeil', '#ffffff', lh(blanc), zone(-0.36, -0.2, 0.05, 0.36, 0.05, 0.4), 0.0040, 2600, tete), ('noir', '#120d10', lh(pupille), zone(-0.30, -0.2, 0.1, 0.30, 0.05, 0.42), 0.0038, 2200, tete),
 ('noir', '#120d10', lh(paupiere), zone(-0.36, -0.2, 0.05, 0.36, 0.06, 0.4), 0.0034, 3600, tete), ('noir', '#120d10', lh(sourcil), zone(-0.42, -0.1, 0.0, 0.42, 0.14, 0.45), 0.0042, 3000, tete),
 ('noir', '#120d10', lh(ligne_nez), zone(-0.06, -0.17, 0.25, 0.05, 0.02, 0.45), 0.0024, 900, tete), ('boucle', '#7fb6ff', lh(boucle), zone(-0.46, -0.40, 0.05, 0.46, -0.22, 0.18), 0.0040, 1200, tete),
 ('noir@sourire', '#120d10', lh(bouche_sourire), zone(-0.1, -0.26, 0.2, 0.13, -0.14, 0.42), 0.0026, 700, tete), ('levre@sourire', '#c1283a', lh(levre), zone(-0.1, -0.27, 0.2, 0.13, -0.14, 0.42), 0.0026, 600, tete),
 ('gorge@cri', '#4a0d16', lh(cri), zone(-0.16, -0.36, 0.15, 0.16, -0.12, 0.42), 0.0036, 900, tete), ('oeil@cri', '#ffffff', lh(cri_dents), zone(-0.16, -0.24, 0.15, 0.16, -0.12, 0.42), 0.0030, 700, tete), ('langue@cri', '#ff5a78', lh(cri_langue), zone(-0.12, -0.36, 0.15, 0.12, -0.20, 0.42), 0.0030, 500, tete),
 ('combi', '#262a40', combi, ((-MA[0] - 0.05, 0.06, -0.2), (MA[0] + 0.05, CO[1] + 0.12, 0.2)), 0.0062, 11000, w_combi), ('peau', '#f7bd86', peau_cou, ((-0.1, CO[1] - 0.12, -0.12), (0.1, P['Head'][1] + 0.1, 0.12)), 0.0066, 500, lambda v: (poids(v, ['Spine2', 'Neck'], 6), ['Spine2', 'Neck'])),
 ('peau', '#f7bd86', cote(main), ((-mx, MA[1] - 0.09, MA[2] - 0.14), (mx, MA[1] + 0.07, MA[2] + 0.19)), 0.0052, 6500, symetrique(w_main, DOIGTS)),
 ('plastron', '#1d2f8f', plastron, tor, 0.0046, 5000, buste), ('raie', '#8fc4ff', rayures, tor, 0.0032, 7000, buste), ('vert', '#22c767', liseré, tor, 0.0038, 4200, buste), ('lueur', '#7dffa6', embleme, ((-0.12, S2[1] - 0.06, 0), (0.12, S2[1] + 0.08, 0.16)), 0.0024, 3600, buste),
 ('acier', '#4b5272', abdos, tor, 0.0042, 5000, abd), ('ceinture', '#ff7f32', ceinture, tor, 0.0048, 2200, fixe('Hips')), ('acier', '#4b5272', boucle_c, ((-0.07, HI[1] - 0.05, 0.05), (0.07, HI[1] + 0.07, 0.14)), 0.0040, 500, fixe('Hips')), ('lueur', '#7dffa6', gemme, ((-0.05, HI[1] - 0.03, 0.09), (0.05, HI[1] + 0.06, 0.15)), 0.0034, 400, fixe('Hips')),
 ('plastron', '#1d2f8f', cote(genou), ((-0.32, LE[1] - 0.1, -0.06), (0.32, LE[1] + 0.12, 0.13)), 0.0050, 2200, gn), ('vert', '#22c767', cote(genou_bord), ((-0.32, LE[1] - 0.1, -0.06), (0.32, LE[1] + 0.12, 0.13)), 0.0042, 2000, gn), ('raie', '#8fc4ff', cote(genou_gem), ((-0.32, LE[1] - 0.06, 0.0), (0.32, LE[1] + 0.08, 0.13)), 0.0038, 900, gn), ('vert', '#22c767', cote(bande), ((-0.34, 0.25, -0.1), (0.34, UL[1] + 0.05, 0.1)), 0.0040, 2600, jm),
 ('noir', '#120d10', lh(encre_boucles), zone(-0.30, 0.04, 0.2, 0.30, 0.15, 0.46), 0.0024, 2600, tete),
 ('tissu', '#159a4e', pans, ((-0.24, HI[1] - 0.27, -0.21), (0.24, HI[1] + 0.03, 0.2)), 0.0050, 5000, w_pans),
 ('ivoire', '#fbf8f0', ep_piano, ez, 0.0046, 3200, ep), ('noir', '#120d10', ep_noires, ez, 0.0038, 2200, ep), ('noir', '#120d10', ep_fentes, ez, 0.0030, 2600, ep), ('plastron', '#1d2f8f', ep_lisse, ez, 0.0046, 3200, ep), ('raie', '#8fc4ff', ep_nervures, ez, 0.0036, 3400, ep), ('lueur', '#7dffa6', ep_gemme, ez, 0.0032, 500, ep), ('vert', '#22c767', ep_lisere, ez, 0.0040, 3000, ep),
 ('plastron', '#1d2f8f', cote(gant), gz, 0.0046, 3600, ab), ('vert', '#22c767', cote(gant_bord), gz, 0.0044, 1800, ab), ('raie', '#8fc4ff', cote(gant_plaque), gz, 0.0044, 1800, ab), ('lueur', '#7dffa6', cote(gant_gemme), gz, 0.0040, 500, ab),
 ('plastron', '#1d2f8f', cote(botte), bo, 0.0052, 6000, bt), ('ceinture', '#ff7f32', cote(semelle), bo, 0.0048, 3000, bt), ('raie', '#8fc4ff', cote(botte_bout), bo, 0.0046, 2400, bt), ('vert', '#22c767', cote(botte_bord), bo, 0.0048, 2000, bt), ('ivoire', '#fbf8f0', cote(lacets), bo, 0.0036, 2600, bt),
]
if __name__ == '__main__':
    import time; t0 = time.time(); G = {}
    for nm, col, f, (lo, hi), pas, cible, w in PIECES:
        if ('ep_piano' in getattr(f, '__name__', '')) or f in (ep_noires, ep_fentes): lo = np.array(lo); lo[0] = 0.02
        if f in (ep_lisse, ep_nervures, ep_gemme): hi = np.array(hi); hi[0] = -0.02
        v, g, t = mailler(f, lo, hi, pas / q, int(cible)); W, o = w(v.astype(float)); W = np.asarray(W)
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
    nodes = [{'name': 'mixamorig:' + nom[i] if i != 46 else 'Kemcy+3', 'translation': loc[i].tolist(), 'rotation': rot[i].tolist(), **({'children': list(x['children'])} if 'children' in x else {})} for i, x in enumerate(N)]
    IB = np.zeros((46, 4, 4), f32)
    for i in range(46):
        q_ = R[nom[i]]; x, y, z, w = q_; M = np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]]); I = np.eye(4); I[:3, :3] = M.T; I[:3, 3] = -M.T @ P[nom[i]]; IB[i] = I.T
    ib = ajoute(IB.reshape(46, 16), 5126, 'MAT4'); meshes = []; mats = []
    for nm, e in G.items():
        v = np.concatenate(e['v']).astype(f32); g = np.concatenate(e['n']); t = np.concatenate(e['t']); j_ = np.concatenate(e['j']).astype(np.uint8); w_ = np.concatenate(e['w']); w8 = np.floor(w_ * 255).astype(int); w8[:, 0] += 255 - w8.sum(1)
        n8 = np.zeros((len(g), 4), np.int8); n8[:, :3] = np.round(g * 127)
        at = {'POSITION': ajoute(v, 5126, 'VEC3', mm=True, cible=34962), 'NORMAL': ajoute(n8, 5120, 'VEC3', True, cible=34962), 'JOINTS_0': ajoute(j_, 5121, 'VEC4', cible=34962), 'WEIGHTS_0': ajoute(w8.astype(np.uint8), 5121, 'VEC4', True, cible=34962)}
        ty = (np.uint16, 5123) if len(v) < 65536 else (np.uint32, 5125); ix = ajoute(t.reshape(-1).astype(ty[0]), ty[1], 'SCALAR', cible=34963)
        mats.append({'name': nm, 'pbrMetallicRoughness': {'baseColorFactor': lin(e['col']), 'metallicFactor': 0, 'roughnessFactor': 0.6}}); meshes.append({'name': nm, 'primitives': [{'attributes': at, 'indices': ix, 'material': len(mats) - 1}]})
        nodes.append({'name': nm, 'mesh': len(meshes) - 1, 'skin': 0}); nodes[46].setdefault('children', []).append(len(nodes) - 1)
    # danses : rotations compactées, déplacement des hanches remis à l'échelle
    def lire(i):
        a = J['accessors'][i]; bv = J['bufferViews'][a['bufferView']]; o = bv.get('byteOffset', 0) + a.get('byteOffset', 0); k = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]; assert a['componentType'] == 5126; return np.frombuffer(BIN, f32, a['count'] * k, o).reshape(a['count'], k).copy()
    anims = []; temps = {}
    for an in J['animations']:
        ch = []; sa = []
        for c in an['channels']:
            nd, pa = c['target']['node'], c['target']['path']; s = an['samplers'][c['sampler']]; x = lire(s['output'])
            if pa == 'scale' or (pa == 'translation' and nom[nd] not in ('Hips', 'Kemcy+3')): continue
            if s['input'] not in temps: temps[s['input']] = ajoute(lire(s['input']).reshape(-1), 5126, 'SCALAR', mm=True)
            if pa == 'translation':
                if nom[nd] == 'Hips': x *= [KH ** 0.5, KH, KH ** 0.5]
                oi = ajoute(x, 5126, 'VEC3')
            else: oi = ajoute(np.round(x * 32767).astype(np.int16), 5122, 'VEC4', True)
            sa.append({'input': temps[s['input']], 'output': oi, 'interpolation': s.get('interpolation', 'LINEAR')}); ch.append({'sampler': len(sa) - 1, 'target': {'node': nd, 'path': pa}})
        anims.append({'name': an['name'], 'samplers': sa, 'channels': ch})
    while len(out) % 4: out.append(0)
    gl = {'asset': {'version': '2.0', 'generator': 'sculpte.py'}, 'scene': 0, 'scenes': [{'nodes': [46]}], 'nodes': nodes, 'meshes': meshes, 'materials': mats, 'skins': [{'joints': list(range(46)), 'inverseBindMatrices': ib, 'skeleton': 45}], 'animations': anims, 'accessors': AC, 'bufferViews': BV, 'buffers': [{'byteLength': len(out)}]}
    js = json.dumps(gl, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    with open(SORTIE, 'wb') as h: h.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + out)
    print(SORTIE, os.path.getsize(SORTIE) / 1e6, 'Mo', len(anims), 'danses')
