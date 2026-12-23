"""Examen con los 32 momentos marcados a mano de tu partido (no se usan para entrenar)."""
import os, sys, json, math, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from candidatos import candidatos, respuesta
from parches import parches
S = os.environ.get('IA_DIR', 'datos-ia').rstrip('/') + '/'
_cache = {}
def momentos():
    if _cache: return _cache['m']
    muestras = json.load(open(f'{S}ia/verdad/muestras.json')); verdad = json.load(open(f'{S}ia/verdad/verdad.json'))
    out = []
    for i, (v, t) in enumerate(muestras):
        cap = cv2.VideoCapture(v); cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000); ok, img = cap.read()
        if img.shape[1] != 1280: img = cv2.resize(img, (1280, 720), interpolation=cv2.INTER_AREA)
        c = candidatos(img)
        out.append((i, verdad[str(i)], c, (None, parches(img, c))))
    _cache['m'] = out; return out

def examinar(puntuar, umbral=None, mostrar=True):
    aciertos = 0; claros = 0; puestos = []; max_sin = []; max_con = []
    for i, g, c, F in momentos():
        s = puntuar(*F)
        orden = np.argsort(-s)
        if g and g[2] == 'claro':
            claros += 1
            idx = [k for k in range(len(c)) if math.hypot(c[k]["x"] - g[0], c[k]["y"] - g[1]) < 6 * (g[3] if len(g) > 3 else 2)]
            pos = int(min(np.where(np.isin(orden, idx))[0])) if idx else None
            puestos.append(pos); aciertos += pos == 0
            max_con.append(float(s[orden[0]]))
        elif g is None:
            max_sin.append(float(s[orden[0]]))
    if mostrar:
        print(f'  balón claro: {aciertos}/{claros} el primero de la lista; puestos {puestos}')
        print(f'  mejor puntuación cuando sí hay balón: {np.round(sorted(max_con),2)}')
        print(f'  mejor puntuación cuando no se ve:     {np.round(sorted(max_sin),2)}')
    return aciertos, puestos
