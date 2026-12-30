# Vraies danses de rue pour le personnage : Dougie, Jerk et Reject relevés pose par pose sur des démonstrations filmées
# (poses_danses.npz : 23 articulations, en mètres), C-Walk animé pas à pas. Écrit danses_vraies.npz, repris par sculpte.py.
import os, sys, numpy as np
ICI = os.path.dirname(os.path.abspath(__file__)); _s = open(os.path.join(ICI, 'sculpte.py')).read().split('# ---------- volumes')[0]
_a = sys.argv; sys.argv = ['x']; exec(compile(_s.replace('os.path.abspath(__file__)', repr(os.path.join(ICI, 'x'))), 'sculpte', 'exec')); sys.argv = _a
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
                    a, b = O[d + 'ha'] + [0, -.02, 0], O[d + 'ge']; u = b - a; w = np.clip((q0 - a) @ u / (u @ u), 0, 1); v = q0 - a - w * u; l = np.linalg.norm(v); R_ = .142 + e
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
        for i, s in enumerate(L): du, df = s.bras[c]; fl = df - (df @ du) * du; av = s.Rc[:, 2] * .6 + s.Rc[:, 1] * .5; E[i] = s.Rc.T @ (fl + orth(av, du) * max(0, .30 - np.linalg.norm(fl)))
        E = lisser(E, 4); A = np.zeros(n); W = np.zeros((n, 3))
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
def perspective(X, D=4.2): k = 1 - X[..., 2:3] / D; return np.concatenate([X[..., :2] * k, X[..., 2:]], -1)
def morceau(X, dt, t0, a, b):  # rééchantillonne à 30 images/s
    from scipy.interpolate import CubicSpline
    t = t0 + np.arange(len(X)) * dt; return CubicSpline(t, X)(np.arange(a, b - 1e-6, 1 / FPS))
def enchainer(L, f):  # L : morceaux qui débordent de f images ; fondu entre chaque, boucle comprise
    out = []; w = (np.arange(1, f + 1) / (f + 1))[:, None, None]; w = w * w * (3 - 2 * w)
    for i, A in enumerate(L): Av = L[i - 1]; B = A[:len(A) - f].copy(); B[:f] = Av[len(Av) - f:] * (1 - w) + A[:f] * w; out.append(B)
    return np.concatenate(out)
def poses(X, poing, ecart=1.0, tete=.85, penche=1.0, main_tete=True, long=1.0, tourne=0., plie=1.0, cote=1.0, dy=-.10):  # ecart, penche : amplitude un peu poussée, car les jambes sont courtes et le pantalon ample
    L = []; REEL = np.array([.105, .14, .12]); TR_ = rot(Y, np.radians(tourne)); X = X @ TR_.T
    for x in X:
        g = lambda j: x[K[j]]; s = Pose(); mh, ms = (g(23) + g(24)) / 2, (g(11) + g(12)) / 2; sp = U((ms - mh) * [penche, 1, 1]); s.Rh = np.eye(3); xh = U(g(23) - g(24)); yh = orth(U(.45 * sp + .55 * Y), xh); s.Rh = np.stack([xh, yh, np.cross(xh, yh)], 1); xc = U(g(11) - g(12)); yc = orth(sp + .25 * (sp - yh), xc); s.Rc = np.stack([xc, yc, np.cross(xc, yc)], 1)
        xe = U(g(7) - g(8)); fw = orth(g(0) - (g(7) + g(8)) / 2, xe); fw = rot(xe, np.radians(-14)) @ fw; Rt = np.stack([xe, np.cross(fw, xe), fw], 1); s.Rt = slerp(s.Rc, rot(Y, -np.radians(tourne) * .9) @ Rt, tete); s.poing = dict(poing); s.et = {'L': long, 'R': long}
        for c, (a, b, d, i, p, h, k, an, ta, po) in dict(L=(11, 13, 15, 19, 17, 23, 25, 27, 29, 31), R=(12, 14, 16, 20, 18, 24, 26, 28, 30, 32)).items():
            du, df = U(g(b) - g(a)), U(g(d) - g(b)); s.bras[c] = (du, df); s.cl[c] = np.clip(np.arcsin(np.clip(du @ yc, -1, 1)) * .32, -.10, .38); dm = U((g(i) + g(p)) / 2 - g(d)); pa = U(g(i) - g(p)); s.main[c] = (dm, pa); s.df0 = getattr(s, 'df0', {}); s.df0[c] = df
            am = np.array([ecart, 1, plie]); s.jambe[c] = (U((g(k) - g(h)) * am), U((g(an) - g(k)) * am)); f = U(g(po) - g(ta)); ti = U(g(k) - g(an)); y = orth(ti, f); s.pied[c] = np.stack([np.cross(y, f), y, f], 1)
        s.ct = {}
        if main_tete:
            ce = (g(7) + g(8)) / 2 + s.Rt[:, 1] * .03
            for c, sg, d, i in (('L', 1, 15, 19), ('R', -1, 16, 20)):
                q = s.Rt.T @ (.5 * g(d) + .5 * g(i) - ce); k = np.linalg.norm(q / REEL); w = np.clip((4.9 - k) / 1.4, 0, 1); w = w * w * (3 - 2 * w) * (.80 + .20 * np.clip(3.2 - k, 0, 1)); u = U(q / REEL); sur = np.clip((2.5 - k) / .7, 0, 1); u = U(np.array([sg * max(u[0] * sg, cote), u[1] * .8 + dy + .50 * sur, np.clip(u[2], -.30 + .1 * sur, 1 - .75 * sur)])); s.ct[c] = np.r_[u * (1 + .03 * max(0, k - 1.3)) * [1.05, 1, 1], w, sur]
        L.append(s)
    return L
def coiffer(L):  # la main qui approche de la tête la rejoint vraiment, sur le côté des cheveux
    n = len(L); V = {c: lisser(np.array([s.ct[c] for s in L]), 2) for c in 'LR'}
    for i, s in enumerate(L):
        for c in 'LR':
            u, w, sur = V[c][i, :3], V[c][i, 3], V[c][i, 4]; s.poing[c] = float(np.clip(s.poing[c] + .5 * w * (1 - sur) - .3 * sur * w, .1, 1))
            if w < .02: continue
            O, G = s.fk(); t = O['tete'] + s.Rt @ (u * (TETE + .050)) - s.Rt[:, 1] * .055; t = O[c + 'po'] * (1 - w) + t * w; sg = 1 if c == 'L' else -1
            po = U(O[c + 'co'] - (O[c + 'ep'] + O[c + 'po']) / 2 + 1e-6) * (1 - w * .7) + s.Rc @ np.array([sg * 1., -.25, .05]) * w * 1.2; bras_ik(s, c, t, O, po, 1 + (.55 + .15 * sur) * w)
def lisser(V, k=3): 
    w = np.exp(-.5 * (np.arange(-k, k + 1) / (k * .55)) ** 2); w /= w.sum(); return sum(np.roll(V, i, 0) * w[i + k] for i in range(-k, k + 1))
def ancrer(L, saut=None, plat=16, glisse=1.0, parts=None):  # pieds au sol, sans glisser ; la boucle se referme
    n = len(L); Z = np.array([0, 0, 1.])
    for s in L:  # un pied presque à plat est posé à plat ; talon levé : les orteils plient
        for c in 'LR':
            f = s.pied[c] @ Z; pi = np.degrees(np.arcsin(np.clip(f[1], -1, 1))); yaw = np.arctan2(f[0], f[2]); q = np.sign(pi) * max(0, abs(pi) - plat) * 1.25; q = np.clip(q, -62, 34); s._p = getattr(s, '_p', {}); s._p[c] = (yaw, q)
    for c in 'LR':
        yaw = np.unwrap([s._p[c][0] for s in L]); q = np.array([s._p[c][1] for s in L]); yaw = yaw + 0; tr = np.round((yaw[-1] - yaw[0]) / (2 * np.pi)); cs = lisser(np.stack([np.cos(yaw), np.sin(yaw)], 1), 3); yaw = np.arctan2(cs[:, 1], cs[:, 0]); q = lisser(q, 2)
        for s, a, b in zip(L, yaw, q): s.pied[c] = rot(Y, a) @ rot(np.array([1., 0, 0]), -np.radians(b)); s.ort[c] = np.radians(np.clip(b, -55, 0)) * .85
    Os = [s.fk()[0] for s in L]; pts = [c + k for c in 'LR' for k in ('talon', 'plante', 'pointe')]; Q = np.array([[O[k] for k in pts] for O in Os]); sol = Q[..., 1].min(1); H = Q[..., 1] - sol[:, None]
    W = np.exp(-H / .010); V = np.roll(Q, -1, 0) - Q; Wm = W * np.roll(W, -1, 0) + 1e-9; v = -(V[..., [0, 2]] * Wm[..., None]).sum(1) / Wm.sum(1)[:, None]; r = np.cumsum(np.vstack([[0, 0], v[:-1]]), 0); der = r[-1] + v[-1]
    for a, b_ in parts or [(0, n)]: v[a:b_] -= v[a:b_].mean(0)  # chaque partie reste sur place
    r = np.cumsum(np.vstack([[0, 0], v[:-1]]), 0); r = lisser(r, 1); r -= (.55 * lisser(r, 26) if n > 60 else 0); r -= (r.max(0) + r.min(0)) / 2; print('   dérive retirée', (der * 100).round(1), 'cm ; amplitude', (np.ptp(r, 0) * 100).round(1), 'cm')
    hy = lisser(-sol, 1); hop = saut if saut is not None else np.zeros(n)
    for s, a, y, z in zip(L, r[:, 0], hy + hop, r[:, 1]): s.h = np.array([a, y, z])
    # verrouillage : pendant un appui, la cheville garde sa place
    Os = [s.fk() for s in L]
    for c in 'LR':
        ha = np.array([min(O[c + k][1] for k in ('talon', 'plante', 'pointe')) for O, _ in Os]); an = np.array([O[c + 'ch'] for O, _ in Os]); piv = np.array([min((O[c + k] for k in ('talon', 'plante')), key=lambda q: q[1]) for O, _ in Os]); ap = ha - hop < .030; cib = an.copy(); i0 = int(np.argmin(ap)) if not ap.all() else 0; i = 0; idx = [(i0 + k) % n for k in range(n)]
        while i < n:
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
    return L
def exporter(L):
    reperes(L); Q = [sortie(s) for s in L]; D = {k: np.array([q[k] for q in Q]) for k in Q[0]}
    for k, v in D.items():
        for i in range(1, len(v)):
            if v[i] @ v[i - 1] < 0: v[i] *= -1
        if k.startswith(('LeftHand', 'RightHand')) and k[-1].isdigit(): D[k] = v; continue
        w = lisser(v, 1) if v[0] @ v[-1] > 0 else v; D[k] = w / np.linalg.norm(w, axis=1, keepdims=True)
    et = {c: lisser(np.array([s.et[c] for s in L]), 2) for c in 'LR'}
    return D, np.array([s.h for s in L]), {c: v for c, v in et.items() if v.max() > 1.005}

# ---------- C-Walk : décomposé d'après des tutoriels (talon, bascule talon-pointe, V) ----------
def cwalk():
    b = 0.46; ev = []; PX = .135  # b : un temps ; chaque clé = (temps, pied G, pied D, bassin x, bassin y) ; pied = (x, z, lacet°, tangage°, appui)
    TA, PL = SEM['L']['talon'][2], SEM['L']['plante'][2]  # le pied tourne autour de son talon, de sa plante ou de sa cheville : ce point ne bouge pas pendant l'appui
    ry = lambda ya, z: np.array([np.sin(np.radians(ya)) * z, np.cos(np.radians(ya)) * z])
    def pied(x, z, yaw, pit=0, lev=0, zp=0.): p = np.array([x, z]) + ry(yaw, zp); return np.array([p[0], p[1], yaw, pit, lev, zp], float)  # d'après la cheville
    def pivot(p, yaw, pit, zp, lev=0): return np.array([p[0], p[1], yaw, pit, lev, zp], float)  # d'après le point d'appui
    K_ = []
    def phrase(t, sg):  # sg=+1 : le pied gauche mène
        def c(dt, me, su, bx, by, tor=0):
            a, e = me.copy(), su.copy()
            if sg < 0:
                for q in (a, e): q[0] *= -1; q[2] *= -1
            K_.append(((t + dt) * b, *((a, e) if sg > 0 else (e, a)), bx * sg, by, tor * sg))
        M = lambda zp=0., lev=0: pied(PX, 0, 14, 0, lev, zp); N_ = lambda zp=0., lev=0: pied(-PX, 0, -14, 0, lev, zp)
        # deux talons posés devant, avec retour
        for k in (0, 2):
            z = .20 if k == 0 else .19; ya = 6 if k == 0 else 26; dx = .01 if k == 0 else .055; T1 = pied(PX + dx, z, ya, 0, 0, TA)[:2]
            c(k + .00, M(), N_(), 0, -.004); c(k + .28, pied(PX + dx * .6, z * .6, ya * .7, 20, .05, TA * .6), N_(), -.035, .012, 3); c(k + .60, pivot(T1, ya, 27, TA), N_(), -.048, -.022, 7); c(k + 1.05, pivot(T1, ya, 24, TA), N_(), -.044, -.012, 6); c(k + 1.45, pied(PX + dx * .4, z * .4, ya * .6 + 5, 4, .035, TA * .4), N_(), -.018, .010, 2); c(k + 1.80, M(), N_(), -.002, .0)
        # bascules talon-plante : les deux pieds pointent d'un côté, puis de l'autre
        H = np.array([PX - .015, .045]); B = N_(PL)[:2]; c(3.62, M(0, .02), N_(PL), 0, .004)
        for i, k in enumerate((4, 5, 6)):
            s_ = 1 if i % 2 == 0 else -1; c(k + .0, pivot(H, 10 if i == 0 else 6, 16, TA, .022 if i == 0 else 0), pivot(B, -4 if i == 0 else 0, -12, PL), 0, .010)
            if s_ > 0: c(k + .42, pivot(H, 64, 22, TA), pivot(B, 48, -24, PL), -.028, -.026, -15); c(k + .68, pivot(H, 61, 20, TA), pivot(B, 45, -22, PL), -.026, -.020, -13)
            else: c(k + .42, pivot(H, -46, 22, TA), pivot(B, -56, -24, PL), .020, -.026, 14); c(k + .68, pivot(H, -43, 20, TA), pivot(B, -53, -22, PL), .018, -.020, 12)
        c(7.0, pied(PX, .03, 14, 6, .035, TA * .5), pivot(B, -14, -4, PL), 0, .014); c(7.45, M(), N_(PL), 0, -.006); c(7.75, M(TA), N_(PL), 0, 0)
        # le V : pointe ouverte sur le talon, l'autre pied suit sur la plante, retour ; d'un côté puis de l'autre
        for i, k in enumerate((8, 9, 10, 11)):
            if i % 2 == 0: q0 = (M(TA), N_(PL)); q1 = (pivot(M(TA)[:2], 74, 21, TA), pivot(N_(PL)[:2], 40, -21, PL)); s_ = 1
            else: q0 = (M(PL), N_(TA)); q1 = (pivot(M(PL)[:2], -40, -21, PL), pivot(N_(TA)[:2], -74, 21, TA)); s_ = -1
            c(k + .04, *q0, 0, .006); c(k + .40, *q1, s_ * .020, -.030, -s_ * 9); c(k + .62, *q1, s_ * .020, -.024, -s_ * 8); c(k + .94, *q0, 0, .002)
    phrase(0, 1); phrase(12, -1); T = 24 * b; n = int(round(T * FPS)); K_.sort(key=lambda k: k[0]); tk = np.array([k[0] for k in K_]); keep = np.r_[True, np.diff(tk) > 1e-3]; K2 = [k for k, o in zip(K_, keep) if o]; tk = np.array([k[0] for k in K2]); V = np.array([np.r_[k[1], k[2], k[3], k[4], k[5]] for k in K2])
    from scipy.interpolate import PchipInterpolator
    assert (np.diff(tk) > 0).all(); f = PchipInterpolator(np.r_[tk[-3:] - T, tk, tk[:3] + T], np.vstack([V[-3:], V, V[:3]])); L = []; Z = np.array([0, 0, 1.]); XX = np.array([1., 0, 0]); hb = P['Hips'][1]
    for i in range(n):
        t = i / FPS; v = f(t); s = Pose(); ph = t / b; bat = np.cos(2 * np.pi * ph); dem = np.sin(np.pi * ph); tor = np.radians(v[14]); roul = np.radians(7.5 * np.sin(np.pi * ph + .3))
        s.h = np.array([v[12] * 1.5 + .012 * np.sin(np.pi * ph), hb - .085 + v[13] - .022 * bat, -.015]); s.Rh = rot(Y, tor * .75) @ rot(Z, -roul * .5) @ rot(XX, np.radians(4)); s.Rc = rot(Y, -tor * .9) @ rot(Z, roul) @ rot(XX, np.radians(9 + 5 * bat)); s.Rt = rot(Y, -tor * .35 + np.radians(4 * dem)) @ rot(Z, roul * .5) @ rot(XX, np.radians(4 + 4.5 * bat)); s.poing = {'L': .92, 'R': .92}
        for c, sg in (('L', 1), ('R', -1)): s.cl[c] = .16 + .05 * bat + .06 * sg * np.sin(np.pi * ph + .3); s.bras[c] = (U(np.array([sg, -.3, .2])), U(np.array([-sg, .1, .5]))); s.jambe[c] = (U(np.array([sg * .3, -1, .3])), U(np.array([0, -1, -.3])))
        for c, o in (('L', 0), ('R', 6)):
            x, z, ya, pi, lev, zp = v[o:o + 6]; s.pied[c] = rot(Y, np.radians(ya)) @ rot(XX, -np.radians(pi)); s.ort[c] = np.radians(min(0, pi)) * .9
        O, G = s.fk()
        for c, o, sg in (('L', 0, 1), ('R', 6, -1)):
            x, z, ya, pi, lev, zp = v[o:o + 6]; F = s.pied[c]; of = F @ np.array([0, SEM[c]['talon'][1], zp]); bas = min((F @ SEM[c][k])[1] for k in SEM[c] if not (k == 'pointe' and pi < 0)); ch = np.array([x - of[0], lev - bas, z - .03 - of[2]]); O[c + 'ge'] = (O[c + 'ha'] + ch) / 2 + rot(Y, np.radians(ya * .55)) @ np.array([sg * .06, 0, .3]); s.jambe[c] = deux_os(O[c + 'ha'], ch, Lq(COTE[c] + 'UpLeg', COTE[c] + 'Leg'), Lq(COTE[c] + 'Leg', COTE[c] + 'Foot'), O[c + 'ge'] - (O[c + 'ha'] + ch) / 2)
            # bras : poings devant la poitrine, coudes ouverts, qui pompent en alternance
            pu = np.sin(np.pi * ph + (0 if sg > 0 else np.pi)); m = s.h + s.Rc @ np.array([sg * (.235 + .030 * bat - .02 * pu), .270 + .070 * pu + .018 * bat, .235 + .050 * pu]); bras_ik(s, c, m, O, s.Rc @ np.array([sg * 1., .16 + .22 * pu, -.12])); s.main[c] = (s.Rc @ U(np.array([-sg * .72, .22 + .25 * pu, .62])), s.Rc @ np.array([0, .9, .45]))
        degager(s); L.append(s)
    return L

if __name__ == '__main__':
    z = np.load(os.path.join(ICI, 'poses_danses.npz')); z = {k: perspective(z[k].astype(float)) for k in z.files}; S = {}
    f = 5; d = f / FPS; print('dougie'); X = enchainer([morceau(z['dougie_0'], 1 / 15, 2.40, 2.40, 3.70 + d), morceau(z['dougie_1'], 1 / 15, 20.0, 20.07, 23.87 + d)], f); S['dougie'] = ancrer(poses(X, dict(L=.55, R=.55), ecart=1.9, penche=1.35))
    f = 7; d = f / FPS; print('jerk'); RJ = [morceau(z['reject_0'], .05, 1.40, 1.45, 2.65 + d)] * 2  # le jerk, puis deux tours de reject : son pas en arrière
    X = enchainer([morceau(z['jerk_0'], 1 / 15, 2.43, 2.50, 6.40 + d)] + RJ, f); n = len(X); nj = n - 2 * (len(RJ[0]) - f); L = poses(X, dict(L=.30, R=.30), ecart=1.35, plie=1.3, penche=1.1, long=1.2, tourne=26, cote=.42, dy=-.55); hop = np.zeros(n)
    for i, s in enumerate(L):
        w = np.clip((min(i, nj - i) if i < nj else 0) / 5, 0, 1)
        for c in 'LR': s.ct[c][3] *= w
    m = n - nj; q = np.arange(m) / m; hop[nj:] = .035 * np.abs(np.sin(4 * np.pi * (q + .04))) ** 1.5 * np.clip(np.minimum(np.arange(m), m - np.arange(m)) / 4, 0, 1); S['jerk'] = ancrer(L, saut=hop, glisse=1.6, parts=[(0, nj), (nj, n)])
    print('reject'); X = enchainer(RJ[:1], f); n = len(X); S['reject'] = ancrer(poses(X, dict(L=.45, R=.45), ecart=1.35, plie=1.4, penche=1.2, long=1.18, tourne=20, main_tete=False), saut=.035 * np.abs(np.sin(2 * np.pi * (np.arange(n) / n + .08))) ** 1.5, glisse=3)
    print('cwalk'); S['cwalk'] = cwalk(); out = {}
    for k, L in S.items():
        D, h, et = exporter(L); print(' ', k, len(L), 'images', round(len(L) / FPS, 2), 's')
        for b_, v in D.items(): out[f'{k}/{b_}'] = np.round(v * 32767).astype(np.int16)
        out[f'{k}/pos'] = h.astype(np.float32)
        for c, v in et.items():  # bras qui s'allonge : les os de l'avant-bras et de la main s'écartent
            for o in ('ForeArm', 'Hand'): out[f'{k}/pos_{COTE[c]}{o}'] = (loc[ID[COTE[c] + o]][None] * v[:, None]).astype(np.float32)
    np.savez_compressed(os.path.join(ICI, 'danses_vraies.npz'), **out); print(os.path.getsize(os.path.join(ICI, 'danses_vraies.npz')) / 1e3, 'ko')
