# Vraies danses de rue : chaque pas est relevé sur une démonstration filmée, à toutes les images de la vidéo (24 à 30 par seconde),
# avec 133 points par image (corps, pieds, mains) remis en 3D. poses_danses.npz : 23 articulations en mètres, et l'instant de chaque image.
# Écrit danses_vraies.npz (60 images par seconde), repris par sculpte.py.
import os, sys, numpy as np
ICI = os.path.dirname(os.path.abspath(__file__)); _s = open(os.path.join(ICI, 'sculpte.py')).read().split('# ---------- volumes')[0]
_a = sys.argv; sys.argv = ['x']; exec(compile(_s.replace('os.path.abspath(__file__)', repr(os.path.join(ICI, 'x'))), 'sculpte', 'exec')); sys.argv = _a; P = PF; loc = locF  # le squelette aux jambes allongées
FPS = 30; Y = np.array([0, 1., 0]); U = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def orth(v, d): return U(v - (v * d).sum(-1, keepdims=True) * d)
def mat(q): x, y, z, w = q; return np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])
def quat(M):
    t = np.trace(M); 
    if t > 0: s = np.sqrt(t + 1) * 2; return np.array([(M[2, 1] - M[1, 2]) / s, (M[0, 2] - M[2, 0]) / s, (M[1, 0] - M[0, 1]) / s, s / 4])
    i = int(np.argmax(np.diag(M))); j, k = (i + 1) % 3, (i + 2) % 3; s = np.sqrt(1 + M[i, i] - M[j, j] - M[k, k]) * 2; q = np.zeros(4); q[i] = s / 4; q[j] = (M[j, i] + M[i, j]) / s; q[k] = (M[k, i] + M[i, k]) / s; q[3] = (M[k, j] - M[j, k]) / s; return q
def slerp(A, B, t):
    a, b = quat(A), quat(B); c = a @ b
    if c < 0: b, c = -b, -c
    if c > .9995: q = a + (b - a) * t
    else: th = np.arccos(c); q = (np.sin((1 - t) * th) * a + np.sin(t * th) * b) / np.sin(th)
    return mat(q / np.linalg.norm(q))
def rot(ax, a): ax = ax / np.linalg.norm(ax); s = np.sin(a / 2); return mat(np.r_[ax * s, np.cos(a / 2)])
def base(d, e): d = U(d); e = orth(e, d); return np.stack([d, e, np.cross(d, e)], 1)
G0 = {k: mat(R[k]) for k in R}; Lq = lambda a, b: float(np.linalg.norm(P[b] - P[a])); COTE = {'L': 'Left', 'R': 'Right'}
def suivre(os_, d0, e0, d, e): return base(d, e) @ base(np.array(d0, float), np.array(e0, float)).T @ G0[os_]  # tourne l'os du repère de repos vers le repère voulu
# semelle au repos, par rapport à la cheville
SEM = {c: {k: np.array(v) - [0, P[COTE[c] + 'Foot'][1], P[COTE[c] + 'Foot'][2]] for k, v in dict(talon=(0, 0, -0.135), plante=(0, 0, 0.055), pointe=(0, 0, 0.150)).items()} for c in 'LR'}
ORT = {c: P[COTE[c] + 'ToeBase'] - P[COTE[c] + 'Foot'] for c in 'LR'}
class Pose:  # tout est décrit par des directions ; fk() donne les positions, sortie() les rotations locales
    def __init__(s): s.h = np.zeros(3); s.Rh = np.eye(3); s.Rc = np.eye(3); s.Rt = np.eye(3); s.cl = {'L': 0., 'R': 0.}; s.bras = {}; s.jambe = {}; s.pied = {}; s.ort = {'L': 0., 'R': 0.}; s.main = {}; s.poing = {'L': .4, 'R': .4}; s.et = {'L': 1., 'R': 1.}; s.appui = {}
    def tronc(s):
        G = {'Hips': s.Rh @ G0['Hips']}
        for k, n in enumerate(('Spine', 'Spine1', 'Spine2')): G[n] = slerp(s.Rh, s.Rc, (k + 1) / 3) @ G0[n]
        G['Neck'] = slerp(s.Rc, s.Rt, .45) @ G0['Neck']; G['Head'] = s.Rt @ G0['Head']
        for c, sg in (('L', 1), ('R', -1)): G[COTE[c] + 'Shoulder'] = s.Rc @ rot(np.array([0, 0, 1.]), sg * s.cl[c]) @ G0[COTE[c] + 'Shoulder']
        return G
    def pos(s, G, n): 
        ch = [n]
        while nom[par.get(ID[ch[-1]], -1)] != 'Kemcy+3' and ch[-1] != 'Hips': ch.append(nom[par[ID[ch[-1]]]])
        p = s.h.copy()
        for a, b in zip(ch[::-1][:-1], ch[::-1][1:]): p = p + G[a] @ loc[ID[b]]
        return p
    def fk(s):
        G = s.tronc(); O = {}
        for c in 'LR':
            C = COTE[c]; a = s.pos(G, C + 'Arm'); du, df = s.bras[c]; b = a + du * Lq(C + 'Arm', C + 'ForeArm') * s.et[c]; O[c + 'ep'], O[c + 'co'], O[c + 'po'] = a, b, b + df * Lq(C + 'ForeArm', C + 'Hand') * s.et[c]
            a = s.pos(G, C + 'UpLeg'); du, df = s.jambe[c]; b = a + du * Lq(C + 'UpLeg', C + 'Leg'); O[c + 'ha'], O[c + 'ge'], O[c + 'ch'] = a, b, b + df * Lq(C + 'Leg', C + 'Foot')
            F = s.pied[c]
            for k, v in SEM[c].items(): O[c + k] = O[c + 'ch'] + F @ v
            if abs(s.ort[c]) > 1e-4: j = ORT[c]; O[c + 'pointe'] = O[c + 'ch'] + F @ (j + rot(np.array([1., 0, 0]), s.ort[c]) @ (SEM[c]['pointe'] - j))
        O['tete'] = s.pos(G, 'Head') + s.Rt @ np.array([0, .325, .02]); return O, G
def deux_os(a, t, l1, l2, pole):  # deux segments vers une cible, coude ou genou du côté du pôle
    d = t - a; D = np.clip(np.linalg.norm(d), abs(l1 - l2) + 1e-3, (l1 + l2) * .9995); d = U(d); x = (l1 * l1 - l2 * l2 + D * D) / (2 * D); h = np.sqrt(max(l1 * l1 - x * x, 0)); k = a + d * x + orth(pole, d) * h; e = a + d * D; return U(k - a), U(e - k)
def jambe_ik(s, c, t, O, G):
    C = COTE[c]; s.jambe[c] = deux_os(O[c + 'ha'], t, Lq(C + 'UpLeg', C + 'Leg'), Lq(C + 'Leg', C + 'Foot'), O[c + 'ge'] - (O[c + 'ha'] + O[c + 'ch']) / 2 + .02 * (s.pied[c] @ np.array([0, 0, 1.]) + s.Rh[:, 2]))
def bras_ik(s, c, t, O, pole=None, etire=1.0):  # etire : allongement permis (la tête est grande, le bras court), comme dans un dessin animé
    C = COTE[c]; a, b = Lq(C + 'Arm', C + 'ForeArm'), Lq(C + 'ForeArm', C + 'Hand'); s.et[c] = float(np.clip(np.linalg.norm(t - O[c + 'ep']) / ((a + b) * .97), min(s.et[c], etire) if etire > 1 else 1, max(etire, s.et[c]))); a *= s.et[c]; b *= s.et[c]
    s.bras[c] = deux_os(O[c + 'ep'], t, a, b, pole if pole is not None else O[c + 'co'] - (O[c + 'ep'] + O[c + 'po']) / 2 - .01 * s.Rc[:, 2])
TETE = np.array([.440, .372, .362])
def degager(s):  # la main et l'avant-bras restent hors de la tête, du buste, du bassin et du pantalon
    for _ in range(4):
        O, G = s.fk()
        for c in 'LR':
            p = O[c + 'po']; m = p + s.bras[c][1] * .075; t = p.copy()
            for q0 in (m, p, (p + O[c + 'co']) / 2):
                q = s.Rt.T @ (q0 - O['tete']); rr = TETE + (.035 if q0 is not m else .045); k = np.linalg.norm(q / rr)
                if k < 1: t = t + (s.Rt @ (q / max(k, .2) - q)) * .8
            for q0, e in ((m, .035), (p, .03), ((p + O[c + 'co']) / 2, .035)):
                H = (q0 - s.h) @ s.Rc[:, 1]
                if -.16 < H < .40:
                    q = s.Rc.T @ (q0 - s.h); k = np.hypot(q[0] / (.185 + e), (q[2] + .01) / (.140 + e))
                    if k < 1: t = t + s.Rc @ (np.array([q[0], 0, q[2] + .01]) * (1 / max(k, .25) - 1))
                for d in 'LR':  # cuisses, dans le pantalon ample
                    a, b = O[d + 'ha'] + [0, -.02, 0], O[d + 'ge']; u = b - a; w = np.clip((q0 - a) @ u / (u @ u), 0, 1); v = q0 - a - w * u; l = np.linalg.norm(v); R_ = .130 + e
                    if l < R_: v = v + s.Rc[:, 0] * (.02 if c == 'L' else -.02); t = t + v / np.linalg.norm(v) * (R_ - l)
            if np.linalg.norm(t - p) > 1e-4: bras_ik(s, c, t, O)
FERME = None
def doigts():
    global FERME
    A = [a for a in J['animations'] if a['name'] == 'nod'][0]
    def lire(i): a = J['accessors'][i]; bv = J['bufferViews'][a['bufferView']]; o = bv.get('byteOffset', 0) + a.get('byteOffset', 0); k = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]; return np.frombuffer(BIN, np.float32, a['count'] * k, o).reshape(a['count'], k)
    FERME = {}
    for c in A['channels']:
        if c['target']['path'] == 'rotation' and 'Hand' in nom[c['target']['node']] and nom[c['target']['node']][-1].isdigit(): s = A['samplers'][c['sampler']]; t = lire(s['input']).ravel(); FERME[nom[c['target']['node']]] = lire(s['output'])[np.argmin(abs(t - .6))].astype(float)
doigts()
def vers(a, b):  # plus petite rotation qui amène a sur b
    v = np.cross(a, b); n = np.linalg.norm(v); return np.eye(3) if n < 1e-6 else rot(v, np.arctan2(n, a @ b))
def reperes(L):  # sens du coude et rotation des paumes, suivis dans le temps pour que rien ne se retourne
    n = len(L)
    for c, sg in (('L', 1), ('R', -1)):
        E = np.zeros((n, 3))
        for i, s in enumerate(L): du, df = s.bras[c]; fl = df - (df @ du) * du; E[i] = s.Rc.T @ fl + vers(-Y, s.Rc.T @ du) @ np.array([0, 0, 1.]) * max(0, .60 - np.linalg.norm(fl))
        E = lisser(E, 8); A = np.zeros(n); W = np.zeros((n, 3))
        for i, s in enumerate(L):  # poignet : au plus 45 degrés de cassure, dans le repère de l'avant-bras
            df = s.bras[c][1]; T_ = vers(s.df0[c], df) if hasattr(s, 'df0') else np.eye(3); dm, pm = s.main.get(c, (df, None)); dm = T_ @ dm; pm = None if pm is None else T_ @ pm; s.main[c] = (dm, pm); k = np.cross(df, dm); a = np.arctan2(np.linalg.norm(k), df @ dm); W[i] = s.Rc.T @ (k / max(np.linalg.norm(k), 1e-6) * .8 * np.tanh(a * .55 / .8))
        W = lisser(W, 3)
        for i, s in enumerate(L):
            du, df = s.bras[c]; e = orth(s.Rc @ E[i], du); h = np.cross(du, e); s.coude = getattr(s, 'coude', {}); s.coude[c] = e; ef = orth(np.cross(h, df), df); dm, pm = s.main[c]; w = s.Rc @ W[i]; a = np.linalg.norm(w); dm = rot(w, a) @ df if a > 1e-5 else df; s.dm = getattr(s, 'dm', {}); s.dm[c] = dm
            if pm is not None: a0 = orth(ef, dm); p0 = orth(pm, dm); A[i] = np.arctan2(np.cross(a0, p0) @ dm, a0 @ p0)
        A = np.unwrap(np.r_[A, A, A])[n:2 * n]; A = A - 2 * np.pi * np.round(np.median(A) / (2 * np.pi)); A = lisser(1.25 * np.tanh(A * .6 / 1.25), 5)
        for s, a in zip(L, A): s.paume = getattr(s, 'paume', {}); s.paume[c] = a
def sortie(s):
    G = s.tronc()
    for c, sg in (('L', 1), ('R', -1)):
        C = COTE[c]; du, df = s.bras[c]; e = s.coude[c]; h = np.cross(du, e); X = np.array([sg, 0, 0.]); Z = np.array([0, 0, 1.])
        G[C + 'Arm'] = suivre(C + 'Arm', X, Z, du, e); ef = orth(np.cross(h, df), df); dm = s.dm[c]; a = s.paume[c]; G[C + 'ForeArm'] = suivre(C + 'ForeArm', X, Z, df, rot(df, a * .5) @ ef); G[C + 'Hand'] = suivre(C + 'Hand', X, Z, dm, rot(dm, a) @ orth(ef, dm))
        du, df = s.jambe[c]; r1, r2 = U(P[C + 'Leg'] - P[C + 'UpLeg']), U(P[C + 'Foot'] - P[C + 'Leg']); fl = df - (df @ du) * du; pf = -(s.pied[c] @ Z); k = np.linalg.norm(fl); e = U(fl) * min(1, k / .30) + orth(pf, du) * max(0, 1 - k / .30); e = orth(e, du); h = np.cross(du, e)
        G[C + 'UpLeg'] = suivre(C + 'UpLeg', r1, -Z, du, e); G[C + 'Leg'] = suivre(C + 'Leg', r2, -Z, df, .5 * np.cross(h, df) + .5 * orth(pf, df)); G[C + 'Foot'] = s.pied[c] @ G0[C + 'Foot']; G[C + 'ToeBase'] = s.pied[c] @ rot(np.array([1., 0, 0]), s.ort[c]) @ G0[C + 'ToeBase']
    Q = {}
    for n, i in ID.items():
        if n not in G: continue
        p = nom[par[i]]; Q[n] = quat((G[p] if p in G else np.eye(3)).T @ G[n])
    for n, f in FERME.items():
        a = np.array(N[ID[n]].get('rotation', [0, 0, 0, 1]), float); w = s.poing['L' if n.startswith('Left') else 'R']; b = f if a @ f > 0 else -f; q = a + (b - a) * w; Q[n] = q / np.linalg.norm(q)
    return Q

# ---------- relevé vidéo -> poses ----------
Jt = [0, 7, 8, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32]; K = {j: i for i, j in enumerate(Jt)}
def morceau(n, a, b, vit=1.):  # rééchantillonne à 30 images/s entre deux instants de la vidéo ; vit : vitesse de lecture
    from scipy.interpolate import CubicSpline
    return CubicSpline(Z_[n + '_t'], Z_[n].astype(float))(np.arange(a, b - 1e-6, vit / FPS))
def trajet(n, a, b, v=1., tour=0., hop=1.):  # trajet du bassin mesuré dans l'image (tour : rotation ajoutée, en degrés) et hauteur des sauts, bouclés
    from scipy.interpolate import CubicSpline
    q = np.arange(a, b - 1e-6, v / FPS); P_ = CubicSpline(Z_[n + '_t'], Z_[n + '_p'].astype(float))(q); m = len(q); u = np.arange(m) / m
    fin_ = CubicSpline(Z_[n + '_t'], Z_[n + '_p'].astype(float))(b); x = P_[:, 0] - (fin_[0] - P_[0, 0]) * u; x = lisser((x - x.mean())[:, None], 2)[:, 0]; y = lisser(np.clip(P_[:, 1] - .012, 0, .12)[:, None], 1)[:, 0] * hop; t = np.radians(tour)
    return dict(piste=np.stack([np.cos(t) * x, -np.sin(t) * x], 1) * .9, saut=y)
def lacet(X): h = X[:, K[23]] - X[:, K[24]] + .8 * (X[:, K[11]] - X[:, K[12]]); a = np.unwrap(np.arctan2(-h[:, 2], h[:, 0])); return a
def orienter(X, garde=1., base=0.):  # garde : part de la rotation du corps que l'on conserve ; base : angle ajouté, en degrés
    a = lacet(X); k = 9; w = np.hanning(2 * k + 3)[1:-1]; w /= w.sum(); l = np.convolve(np.pad(a, k, mode='edge'), w, 'valid'); d = (garde - 1) * l + np.radians(base); c, s_ = np.cos(d)[:, None], np.sin(d)[:, None]; Y_ = X.copy(); Y_[..., 0] = c * X[..., 0] + s_ * X[..., 2]; Y_[..., 2] = -s_ * X[..., 0] + c * X[..., 2]; return Y_
def enchainer(L, f):  # L : morceaux qui débordent de f images ; fondu entre chaque, boucle comprise
    out = []; w = (np.arange(1, f + 1) / (f + 1))[:, None, None]; w = w * w * (3 - 2 * w)
    for i, A in enumerate(L): Av = L[i - 1]; B = A[:len(A) - f].copy(); B[:f] = Av[len(Av) - f:] * (1 - w) + A[:f] * w; out.append(B)
    return np.concatenate(out)
def poses(X, poing, ecart=1.0, tete=.85, penche=1.0, main_tete=True, long=1.0, plie=1.0, cote=1.0, dy=-.10, regard=.9, creux=0., coude=0., lunettes=False, large=1., devant=''):  # ecart, penche : amplitude un peu poussée, car les jambes sont courtes et le pantalon ample
    L = []; REEL = np.array([.105, .14, .12])
    for x in X:
        g = lambda j: x[K[j]]; s = Pose(); mh, ms = (g(23) + g(24)) / 2, (g(11) + g(12)) / 2; sp = U((ms - mh) * [penche, 1, 1]); s.Rh = np.eye(3); xh = U(g(23) - g(24)); yh = orth(U(.45 * sp + .55 * Y), xh); s.Rh = np.stack([xh, yh, np.cross(xh, yh)], 1); xc = U(g(11) - g(12)); yc = orth(sp + .25 * (sp - yh), xc); s.Rc = np.stack([xc, yc, np.cross(xc, yc)], 1)
        xe = U(g(7) - g(8)); fw = orth(g(0) - (g(7) + g(8)) / 2, xe); fw = rot(xe, np.radians(creux)) @ fw; Rt = np.stack([xe, np.cross(fw, xe), fw], 1); ya = np.arctan2(fw[0], fw[2]); Rt = rot(Y, (regard - 1) * ya) @ Rt; an = np.degrees(np.arccos(np.clip((np.trace(s.Rc.T @ Rt) - 1) / 2, -1, 1))); s.Rt = slerp(s.Rc, Rt, min(tete, 34 * np.tanh(an * tete / 34) / max(an, 1e-3)));  # grosse tête : elle ne se couche pas sur l'épaule
        s.poing = dict(poing); s.et = {'L': long, 'R': long}
        for c, (a, b, d, i, p, h, k, an, ta, po) in dict(L=(11, 13, 15, 19, 17, 23, 25, 27, 29, 31), R=(12, 14, 16, 20, 18, 24, 26, 28, 30, 32)).items():
            ab = np.array([large, 1, 1]); du, df = U((g(b) - g(a)) * ab), U((g(d) - g(b)) * ab); du = U(du + yc * coude); s.bras[c] = (du, df); s.cl[c] = np.clip(np.arcsin(np.clip(du @ yc, -1, 1)) * .32, -.10, .38); dm = U((g(i) + g(p)) / 2 - g(d)); pa = U(g(i) - g(p)); s.main[c] = (dm, pa); s.df0 = getattr(s, 'df0', {}); s.df0[c] = df
            am = np.array([ecart, 1, plie]); s.jambe[c] = (U((g(k) - g(h)) * am), U((g(an) - g(k)) * am)); f = U(g(po) - g(ta)); ti = U(g(k) - g(an)); y = orth(ti, f); s.pied[c] = np.stack([np.cross(y, f), y, f], 1)
        s.ct = {}
        if main_tete:
            ce = (g(7) + g(8)) / 2 + s.Rt[:, 1] * .03
            for c, sg, d, i in (('L', 1, 15, 19), ('R', -1, 16, 20)):
                q = s.Rt.T @ (.5 * g(d) + .5 * g(i) - ce); k = np.linalg.norm(q / REEL); w = np.clip((4.9 - k) / 1.4, 0, 1); w = w * w * (3 - 2 * w) * (.80 + .20 * np.clip(3.2 - k, 0, 1)); u = U(q / REEL); sur = np.clip((2.5 - k) / .7, 0, 1); u = U(np.array([sg * max(u[0] * sg, cote), u[1] * .8 + dy + .50 * sur, np.clip(u[2], -.30 + .1 * sur, 1 - .75 * sur)]));
                if c in devant: u, sur, k = U(np.array([sg * .34, -.40, .82])), 0., 1.  # main devant la bouche
                if lunettes: u, sur, k = U(np.array([sg * .50, -.20, .84])), 0., 1.
                s.ct[c] = np.r_[u * (1 + .03 * max(0, k - 1.3)) * [1.05, 1, 1], w, sur]
        L.append(s)
    return L
def coiffer(L):  # la main qui approche de la tête la rejoint vraiment, sur le côté des cheveux
    n = len(L); V = {c: lisser(np.array([s.ct[c] for s in L]), 2) for c in 'LR'}
    for i, s in enumerate(L):
        for c in 'LR':
            u, w, sur = V[c][i, :3], V[c][i, 3], V[c][i, 4]; s.poing[c] = float(np.clip(s.poing[c] + .5 * w * (1 - sur) - .3 * sur * w, .1, 1))
            if w < .02: continue
            O, G = s.fk(); t = O['tete'] + s.Rt @ (u * (TETE + .022)) - s.Rt[:, 1] * .055; t = O[c + 'po'] * (1 - w) + t * w; sg = 1 if c == 'L' else -1
            po = U(O[c + 'co'] - (O[c + 'ep'] + O[c + 'po']) / 2 + 1e-6) * (1 - w * .7) + s.Rc @ np.array([sg * 1., -.25, .05]) * w * 1.2; bras_ik(s, c, t, O, po, 1 + (.58 + .15 * sur) * w)
def lisser(V, k=3): 
    w = np.exp(-.5 * (np.arange(-k, k + 1) / (k * .55)) ** 2); w /= w.sum(); return sum(np.roll(V, i, 0) * w[i + k] for i in range(-k, k + 1))
def ancrer(L, saut=None, plat=8, glisse=1.0, parts=None, piste=None):  # pieds au sol, sans glisser ; la boucle se referme
    n = len(L); Z = np.array([0, 0, 1.])
    for s in L:  # un pied presque à plat est posé à plat ; talon levé : les orteils plient
        for c in 'LR':
            f = s.pied[c] @ Z; pi = np.degrees(np.arcsin(np.clip(f[1], -1, 1))); yaw = np.arctan2(f[0], f[2]); q = np.sign(pi) * max(0, abs(pi) - plat) * 1.15; q = np.clip(q, -62, 34); s._p = getattr(s, '_p', {}); s._p[c] = (yaw, q)
    for c in 'LR':
        yaw = np.unwrap([s._p[c][0] for s in L]); q = np.array([s._p[c][1] for s in L]); yaw = yaw + 0; tr = np.round((yaw[-1] - yaw[0]) / (2 * np.pi)); cs = lisser(np.stack([np.cos(yaw), np.sin(yaw)], 1), 3); yaw = np.arctan2(cs[:, 1], cs[:, 0]); q = lisser(q, 2)
        for s, a, b in zip(L, yaw, q): s.pied[c] = rot(Y, a) @ rot(np.array([1., 0, 0]), -np.radians(b)); s.ort[c] = np.radians(np.clip(b, -55, 0)) * .85
    Os = [s.fk()[0] for s in L]; pts = [c + k for c in 'LR' for k in ('talon', 'plante', 'pointe')]; Q = np.array([[O[k] for k in pts] for O in Os]); sol = Q[..., 1].min(1); H = Q[..., 1] - sol[:, None]
    W = np.exp(-H / .010); V = np.roll(Q, -1, 0) - Q; Wm = W * np.roll(W, -1, 0) + 1e-9; v = -(V[..., [0, 2]] * Wm[..., None]).sum(1) / Wm.sum(1)[:, None]; r = np.cumsum(np.vstack([[0, 0], v[:-1]]), 0); der = r[-1] + v[-1]
    for a, b_ in parts or [(0, n)]: v[a:b_] -= v[a:b_].mean(0)  # chaque partie reste sur place
    r = np.cumsum(np.vstack([[0, 0], v[:-1]]), 0); r = lisser(r, 1); r -= (.55 * lisser(r, 26) if n > 60 else 0); r -= (r.max(0) + r.min(0)) / 2; r = r if piste is None else piste[:n]; print('   dérive retirée', (der * 100).round(1), 'cm ; amplitude', (np.ptp(r, 0) * 100).round(1), 'cm')
    hy = lisser(-sol, 1); hop = saut if saut is not None else np.zeros(n)
    for s, a, y, z in zip(L, r[:, 0], hy + hop, r[:, 1]): s.h = np.array([a, y, z])
    # verrouillage : pendant un appui, la cheville garde sa place
    Os = [s.fk() for s in L]
    for c in 'LR':
        ha = np.array([min(O[c + k][1] for k in ('talon', 'plante', 'pointe')) for O, _ in Os]); an = np.array([O[c + 'ch'] for O, _ in Os]); piv = np.array([min((O[c + k] for k in ('talon', 'plante')), key=lambda q: q[1]) for O, _ in Os]); ap = (ha - hop < .030) & (glisse > 0); cib = an.copy(); i0 = int(np.argmin(ap)) if not ap.all() else 0; i = 0; idx = [(i0 + k) % n for k in range(n)]
        while i < n and ap.any():
            if not ap[idx[i]]: i += 1; continue
            j = i
            while j + 1 < n and ap[idx[j + 1]] and np.linalg.norm((piv[idx[j + 1]] - piv[idx[i:j + 1]].mean(0))[[0, 2]]) < .085 * glisse: j += 1
            I = idx[i:j + 1]
            if len(I) >= 3:
                m = piv[I].mean(0)
                for q, k in enumerate(I): w = min(1, (q + 1) / 2.5, (len(I) - q) / 2.5); d = (m - piv[k]) * [1, 0, 1]; cib[k] = cib[k] + d * w; cib[k, 1] -= ha[k] * w
            i = j + 1
        cib[:, 1] += np.maximum(0, -(ha + (cib[:, 1] - an[:, 1]))); cib = .5 * cib + .5 * lisser(cib, 1)
        for s, (O, G), t in zip(L, Os, cib): jambe_ik(s, c, t, O, G)
    if L[0].ct: coiffer(L)
    for s in L: degager(s)
    Os = [s.fk()[0] for s in L]  # les corrections ne doivent pas faire sauter la main d'une image à l'autre
    for c in 'LR':
        W, E_ = (lisser(np.array([s.Rc.T @ (O[c + k] - s.h) for s, O in zip(L, Os)]), 3) for k in ('po', 'co'))
        for s, O, w, e in zip(L, Os, W, E_): t = s.h + s.Rc @ w; bras_ik(s, c, t, O, s.h + s.Rc @ e - (O[c + 'ep'] + t) / 2 + 1e-5, max(1.0001, s.et[c]))
    return L
def exporter(L):
    reperes(L); Q = [sortie(s) for s in L]; D = {k: np.array([q[k] for q in Q]) for k in Q[0]}
    for k, v in D.items():
        for i in range(1, len(v)):
            if v[i] @ v[i - 1] < 0: v[i] *= -1
        if k.startswith(('LeftHand', 'RightHand')) and k[-1].isdigit(): D[k] = v; continue
        w = lisser(v, 1) if v[0] @ v[-1] > 0 else v; D[k] = w / np.linalg.norm(w, axis=1, keepdims=True)
        if 'Arm' in k or k.endswith('Hand'):  # un bras qui passe derrière le dos ne claque pas d'une image à l'autre
            for _ in range(12):
                w = D[k]; vi = 2 * np.degrees(np.arccos(np.clip(np.abs((w * np.roll(w, -1, 0)).sum(1)), 0, 1))) * FPS
                if vi.max() < 1300: break
                z = w.copy(); z[-1] = z[-1] if z[0] @ z[-1] >= 0 else z[-1]; m = np.clip(lisser((vi > 900).astype(float)[:, None], 4) * 3, 0, 1); q = lisser(z, 3) if z[0] @ z[-1] >= 0 else z; w = z * (1 - m) + q * m; D[k] = w / np.linalg.norm(w, axis=1, keepdims=True)
    et = {c: lisser(np.array([s.et[c] for s in L]), 2) for c in 'LR'}
    return D, np.array([s.h for s in L]), {c: v for c, v in et.items() if v.max() > 1.005}

def fin(v, rotation=True):  # 30 -> 60 images par seconde, courbe lisse et bouclée
    from scipy.interpolate import CubicSpline
    n = len(v); w = v.copy()
    if rotation:
        for i in range(1, n):
            if w[i] @ w[i - 1] < 0: w[i] = -w[i]
    f = w[0] if not rotation or w[0] @ w[-1] >= 0 else -w[0]; m = 6; av = w[-m:] if not rotation or w[0] @ w[-1] >= 0 else -w[-m:]; ap = w[:m] if not rotation or w[0] @ w[-1] >= 0 else -w[:m]
    c = CubicSpline(np.arange(-m, n + m), np.concatenate([av, w, ap])); x = c(np.arange(2 * n) / 2); return x / np.linalg.norm(x, axis=1, keepdims=True) if rotation else x

if __name__ == '__main__':
    Z_ = np.load(os.path.join(ICI, 'poses_danses.npz')); S = {}; T_ = lambda n, a, b, f, v=1.: morceau(n, a, b + v * f / FPS, v)
    seul = sys.argv[1].split(',') if len(sys.argv) > 1 else ['cwalk', 'jerk', 'dougie', 'griddy', 'running', 'sturdy', 'floss', 'milly', 'reject', 'shuffle', 'woah', 'moonwalk']
    if 'cwalk' in seul: print('cwalk'); f = 7; X = enchainer([orienter(T_('cwalk_0', 9.98, 15.00, f), 1., 0)], f); S['cwalk'] = ancrer(poses(X, dict(L=1., R=1.), ecart=1.3, penche=1.2, long=1.22, main_tete=False, coude=.85), glisse=.8)
    if 'jerk' in seul:
        print('jerk'); f = 6; X = enchainer([orienter(T_('jerk_0', 120.93, 123.93, f), 1., 22)], f); n = len(X); S['jerk'] = ancrer(poses(X, dict(L=.8, R=.8), ecart=1.3, plie=1.2, penche=1.2, long=1.2, main_tete=False), glisse=1.2, piste=trajet('jerk_0', 120.93, 123.93, tour=22)['piste'])
    if 'dougie' in seul: print('dougie'); f = 5; X = enchainer([T_('dougie_0', 2.42, 3.72, f), T_('dougie_1', 20.09, 23.89, f)], f); S['dougie'] = ancrer(poses(X, dict(L=.55, R=.55), ecart=1.6, penche=1.3))
    if 'griddy' in seul:
        print('griddy'); f = 8; X = enchainer([orienter(T_('griddy_0', 152.95, 155.88, f), .42, 0)], f); L = poses(X, dict(L=.3, R=.3), ecart=1.25, plie=1.15, penche=1.1, long=1.15, lunettes=True); S['griddy'] = ancrer(L, glisse=1.2)
    if 'running' in seul: print('running'); f = 5; X = enchainer([orienter(T_('running_0', 130.90, 132.24, f), 1., 30)], f); S['running'] = ancrer(poses(X, dict(L=.9, R=.9), ecart=1.25, plie=1.7, penche=1.2, long=1.18, main_tete=False), glisse=2.)
    if 'sturdy' in seul: print('sturdy'); f = 5; X = enchainer([T_('sturdy_0', 258.183, 259.85, f)], f); S['sturdy'] = ancrer(poses(X, dict(L=.4, R=.4), ecart=1.4, plie=1.1, penche=1.3, long=1.18, main_tete=False))
    if 'floss' in seul: print('floss'); f = 5; X = enchainer([T_('floss_0', 121.817, 124.033, f)], f); S['floss'] = ancrer(poses(X, dict(L=.95, R=.95), ecart=1.35, penche=1.45, long=1.38, main_tete=False))
    if 'milly' in seul: print('milly'); f = 8; X = enchainer([T_('milly_0', 417.591, 420.707, f)], f); S['milly'] = ancrer(poses(X, dict(L=.15, R=.15), ecart=1.4, plie=1.4, penche=1.5, long=1.38, large=1.35, main_tete=False))
    if 'reject' in seul: print('reject'); f = 7; X = enchainer([orienter(T_('reject_0', 323.658, 327.524, f), .5, 26)], f); S['reject'] = ancrer(poses(X, dict(L=.35, R=.35), ecart=1.18, plie=1.12, penche=1.15, long=1.22, main_tete=False), glisse=.8, **trajet('reject_0', 323.658, 327.524, tour=-20))
    if 'shuffle' in seul: print('shuffle'); f = 7; X = enchainer([T_('shuffle_0', 616.700, 622.000, f)], f); S['shuffle'] = ancrer(poses(X, dict(L=.8, R=.8), ecart=1.2, plie=1.25, penche=1.2, long=1.24, main_tete=False), glisse=1.4, saut=trajet('shuffle_0', 616.700, 622.000)['saut'])
    if 'woah' in seul: print('woah'); f = 7; X = enchainer([T_('woahb_0', 7.07, 8.70, f), T_('woaha_0', 38.42, 40.38, f)], f); S['woah'] = ancrer(poses(X, dict(L=.55, R=.45), ecart=1.4, plie=1.25, penche=1.6, long=1.36, large=1.25, cote=.6, dy=-.1, devant='L'))
    if 'moonwalk' in seul: print('moonwalk'); f = 8; X = enchainer([orienter(T_('moonwalk_0', 203.858, 210.208, f, 1.5), .5, 34)], f); S['moonwalk'] = ancrer(poses(X, dict(L=.6, R=.6), ecart=1.18, plie=1.12, penche=1.12, long=1.2, main_tete=False), glisse=0, piste=trajet('moonwalk_0', 203.858, 210.208, 1.5, -20)['piste'])
    out = {} if len(seul) > 1 else dict(np.load(os.path.join(ICI, 'danses_vraies.npz')))
    for k, L in S.items():
        for q in [q for q in out if q.startswith(k + '/')]: del out[q]
        D, h, et = exporter(L); print(' ', k, len(L), 'images', round(len(L) / FPS, 2), 's')
        for b_, v in D.items(): out[f'{k}/{b_}'] = np.round(fin(v) * 32767).astype(np.int16)
        out[f'{k}/pos'] = fin(h, False).astype(np.float32)
        for c, v in et.items():  # bras qui s'allonge : les os de l'avant-bras et de la main s'écartent
            for o in ('ForeArm', 'Hand'): out[f'{k}/pos_{COTE[c]}{o}'] = (loc[ID[COTE[c] + o]][None] * fin(v[:, None], False)).astype(np.float32)
    np.savez_compressed(os.path.join(ICI, 'danses_vraies.npz'), **out); print(os.path.getsize(os.path.join(ICI, 'danses_vraies.npz')) / 1e3, 'ko')
