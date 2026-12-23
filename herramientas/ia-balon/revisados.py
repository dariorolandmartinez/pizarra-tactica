"""Parches de los recortes revisados a mano en las rondas de enseñanza (balón = 1; dudosos fuera)."""
import os, sys, json, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from candidatos import candidatos
from parches import parches
S = os.environ.get('IA_DIR', 'datos-ia').rstrip('/') + '/'
RONDAS = ['ia/activo', 'ia/activo/r2', 'ia/activo/r3', 'ia/activo/r4']

def revisados(rondas=RONDAS):
    P, Y, R = [], [], []
    for ri, ronda in enumerate(rondas):
        reg = json.load(open(f'{S}{ronda}/registro.json')); et = json.load(open(f'{S}{ronda}/etiquetas.json'))
        bal, dud = set(et['balon']), set(et['dudoso'])
        por_img = {}
        for i, r in enumerate(reg): por_img.setdefault((r['video'], r['t']), []).append((i, r))
        for (v, t), items in por_img.items():
            cap = cv2.VideoCapture(v); cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000); ok, img = cap.read()
            if img.shape[1] != 1280: img = cv2.resize(img, (1280, 720), interpolation=cv2.INTER_AREA)
            c = candidatos(img)
            for i, r in items:
                if i in dud or not c: continue
                k = min(range(len(c)), key=lambda j: abs(c[j]['x'] - r['x']) + abs(c[j]['y'] - r['y']))
                if abs(c[k]['x'] - r['x']) + abs(c[k]['y'] - r['y']) > 12: continue
                P.append(parches(img, [c[k]])[0]); Y.append(int(i in bal)); R.append(ri)
    return np.array(P, np.float16), np.array(Y, np.int8), np.array(R)

if __name__ == '__main__':
    P, Y, R = revisados()
    np.savez_compressed(f'{S}ia/datos/revisados.npz', P=P, Y=Y, R=R)
    print('revisados', len(Y), 'balones', int(Y.sum()))
