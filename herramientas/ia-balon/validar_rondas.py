"""Validación cruzada por rondas de revisión: entrena sin una ronda y examina con ella."""
import os, sys, json, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from candidatos import candidatos
from parches import parches
import red_balon as RB
S = os.environ.get('IA_DIR', 'datos-ia').rstrip('/') + '/'
RONDAS = ['ia/activo', 'ia/activo/r2', 'ia/activo/r3', 'ia/activo/r4']

def revisados_por_ronda():
    P, Y, R = [], [], []
    for ri, ronda in enumerate(RONDAS):
        reg = json.load(open(f'{S}{ronda}/registro.json')); et = json.load(open(f'{S}{ronda}/etiquetas.json'))
        bal, dud = set(et['balon']), set(et['dudoso'])
        por_img = {}
        for i, r in enumerate(reg): por_img.setdefault((r['video'], r['t']), []).append((i, r))
        for (v, t), items in por_img.items():
            cap = cv2.VideoCapture(v); cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000); ok, img = cap.read()
            if img.shape[1] != 1280: img = cv2.resize(img, (1280, 720))
            c = candidatos(img, max_n=150)
            for i, r in items:
                if i in dud: continue
                k = min(range(len(c)), key=lambda j: abs(c[j]['x'] - r['x']) + abs(c[j]['y'] - r['y']))
                P.append(parches(img, [c[k]])[0]); Y.append(int(i in bal)); R.append(ri)
    return np.array(P), np.array(Y, np.int8), np.array(R)

def medir(s, y, u=0.8):
    tp = int(((s > u) & (y == 1)).sum()); fp = int(((s > u) & (y == 0)).sum()); fn = int(((s <= u) & (y == 1)).sum())
    orden = np.argsort(-s); ys = y[orden]
    # AUC por rangos
    pos = y == 1; rk = np.argsort(np.argsort(s)) + 1
    auc = (rk[pos].sum() - pos.sum() * (pos.sum() + 1) / 2) / (pos.sum() * (~pos).sum())
    return tp, fp, fn, auc

if __name__ == '__main__':
    import os
    cache = f'{S}ia/datos/revisados_rondas.npz'
    if os.path.exists(cache):
        z = np.load(cache); Pr, Yr, Rr = z['P'], z['Y'], z['R']
    else:
        Pr, Yr, Rr = revisados_por_ronda(); np.savez_compressed(cache, P=Pr, Y=Yr, R=Rr)
    d = np.load(f'{S}ia/datos/balon_entreno.npz')
    Pb, Yb, Ob = d['P'], d['Y'].astype(np.int8), d['origen']
    variantes = sys.argv[1:] or ['cerca', 'contexto']
    for var in variantes:
        canales = 3 if var == 'cerca' else 6
        tot = np.zeros(3, int); aucs = []
        for f in range(len(RONDAS)):
            tr = Rr != f
            P = np.concatenate([Pb, Pr[tr]])[..., :canales]; Y = np.concatenate([Yb, Yr[tr]])
            peso = np.concatenate([np.where(Ob == 'dario', 2.0, 1.0), np.where(Yr[tr] == 1, 6.0, 4.0)])
            RB_c1 = RB.iniciar
            def iniciar(semilla=0, _c=canales):
                p = RB_c1(semilla)
                import jax
                p['c1'] = jax.random.normal(jax.random.PRNGKey(semilla + 7), (3, 3, _c, RB.CANALES[0])) * np.sqrt(2 / (9 * _c))
                return p
            RB.iniciar = iniciar
            p = RB.entrenar(P, Y, peso, epocas=8)
            RB.iniciar = RB_c1
            s = RB.puntuar(p, Pr[~tr][..., :canales])
            tp, fp, fn, auc = medir(s, Yr[~tr]); tot += (tp, fp, fn); aucs.append(auc)
            print(f'  {var} ronda {f + 1}: balones {int(Yr[~tr].sum())}, trampas {int((Yr[~tr] == 0).sum())} → con >0,8: aciertos {tp}, falsos {fp}, se le escapan {fn}; AUC {auc:.3f}', flush=True)
        tp, fp, fn = tot
        print(f'{var}: precisión {tp / max(tp + fp, 1):.2f}, encuentra {tp / max(tp + fn, 1):.2f}, AUC media {np.mean(aucs):.3f}', flush=True)
